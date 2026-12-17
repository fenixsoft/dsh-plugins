/**
 * fenix-dsh-session-resume Host 半：dsh 重启后会话自动恢复插件（纯 host）。
 *
 * - 插件形态：默认导出 cordis 插件服务类（对齐 fenix-dsh-session-grouper
 *   先例），loader 条目按包名装载，config 键 `enabled` / `settleDelayMs` /
 *   `staggerMs` / `maxIdleMs` 可省略（缺省见 resolveSettings）。
 * - `static inject = ['workspaceRegistry', 'sessionPersistence']`：真机装载
 *   缝（缺声明时插件 fiber 的 store 链上服务未在位，cordis 代理构造期即抛
 *   cannot get property … without inject → loader「1 entry did not activate」，
 *   grouper 0.2.0-rc.2 实锤）。恢复通道消费的 `sessionController` 不进
 *   static inject——经 `ctx.inject(['sessionController'], cb)` 可用性回调
 *   晚绑（官方 dsh-schedule 插件同款姿势 lib/index.js:2117）：sessionController
 *   与本插件的装载顺序无保证，晚绑才不产生装载环。
 * - 前台活跃判定消费的 `agents` 服务同样不进 static inject，且 MUST 在
 *   `ctx.inject(['agents'], cb)` 作用域内解析并把服务对象（普通引用）捕获进
 *   实例字段（bindLiveAgents）：调度器回调链（settle/错峰 setTimeout）执行时
 *   无 inject 作用域，届时再解引用 `ctx.<非 static inject 属性>` 会被 cordis
 *   代理抛 cannot get property … without inject → 宿主 fatal load failure
 *   （0.2.2-rc.5 验证实例 BUG-01 实证）。
 * - `enabled=false`：完全不扫描不恢复（仅记一条关闭日志）。
 * - 启动后 `settleDelayMs` 执行一次启动扫描（scanPendingResumes）→ 待恢复
 *   清单按活跃新→旧错峰恢复（startResumeSchedule，间隔 staggerMs）。
 * - 服务缝漂移（workspaceRegistry/sessionPersistence 缺失或形态不符）→
 *   显式错误停用（不启动扫描），MUST NOT 静默降级。
 * - 返回/卸载语义：构造内挂 ctx.effect 停止调度；`stop()` 供测试显式停止。
 */
import { Service } from '@deepseek-ai/cordis'
import type { Context } from '@deepseek-ai/cordis'
import type {
  DshAgentsService,
  DshSessionController,
  DshSessionPersistence,
  DshWorkspaceRegistry,
  ResumeAgent,
  ResumeScanItem,
  SessionId,
} from '../types/seam.js'
import { createDefaultResumeMessage, DEFAULT_MAX_IDLE_MS, scanPendingResumes } from './resumeScan.js'
import type { ScanLogger } from './resumeScan.js'
import { startResumeSchedule } from './resume.js'
import type { ResumeScheduleHandle } from './resume.js'

/** 本插件注册为 cordis 服务的名字（诊断/日志定位用）。 */
export const SERVICE_NAME = 'fenix-dsh-session-resume'
export { DEFAULT_MAX_IDLE_MS }

/** 配置输入（loader config 原始形态）。 */
export interface ResumeConfigInput {
  readonly enabled?: boolean
  readonly settleDelayMs?: number
  readonly staggerMs?: number
  readonly maxIdleMs?: number
}

export interface ResumeSettings {
  readonly enabled: boolean
  readonly settleDelayMs: number
  readonly staggerMs: number
  readonly maxIdleMs: number
}

export const DEFAULT_SETTLE_DELAY_MS = 15_000
export const DEFAULT_STAGGER_MS = 30_000

/** 配置解析（宽松缺省 + 形状防御；非法输入落缺省）。 */
export function resolveSettings(config: ResumeConfigInput | null | undefined): ResumeSettings {
  const enabled = typeof config?.enabled === 'boolean' ? config.enabled : true
  const settleDelayMs =
    typeof config?.settleDelayMs === 'number' && Number.isFinite(config.settleDelayMs) && config.settleDelayMs >= 0
      ? config.settleDelayMs
      : DEFAULT_SETTLE_DELAY_MS
  const staggerMs =
    typeof config?.staggerMs === 'number' && Number.isFinite(config.staggerMs) && config.staggerMs >= 0
      ? config.staggerMs
      : DEFAULT_STAGGER_MS
  // `0` 是合法值（关闭时间窗口），故条件是 >= 0 而非 > 0。
  const maxIdleMs =
    typeof config?.maxIdleMs === 'number' && Number.isFinite(config.maxIdleMs) && config.maxIdleMs >= 0
      ? config.maxIdleMs
      : DEFAULT_MAX_IDLE_MS
  return { enabled, settleDelayMs, staggerMs, maxIdleMs }
}

/**
 * Host 插件：装载即校验服务缝与配置，稳定延迟后执行一次启动扫描与错峰恢复。
 */
export default class FenixSessionResume extends Service {
  /**
   * cordis 依赖注入声明（真机装载契约；理由见文件头注释与
   * tests/resumeContract.test.ts 守卫）。
   */
  static readonly inject = ['workspaceRegistry', 'sessionPersistence']

  private scheduleHandle: ResumeScheduleHandle | undefined
  private settleTimer: ReturnType<typeof setTimeout> | undefined
  private stopped = false
  private readonly settings: ResumeSettings
  /** 每次启动的恢复记账（每会话至多一次；插件生命周期 = 一次 dsh 启动）。 */
  private readonly resumedThisBoot = new Set<SessionId>()
  /** 晚绑的恢复通道（sessionController 可用性回调装配；缺失时显式失败）。 */
  private resolveAgentImpl: ((sessionId: SessionId) => Promise<ResumeAgent>) | undefined
  /**
   * agents 服务普通引用（inject 作用域内捕获；MUST NOT 在定时器回调链里
   * 解引用 ctx 代理——BUG-01 根因，见 bindLiveAgents 注释）。
   */
  private liveAgentsRef: DshAgentsService | undefined
  private isActiveImpl: ((sessionId: SessionId) => boolean) | undefined

  constructor(ctx: Context, config?: ResumeConfigInput | null) {
    super(ctx, SERVICE_NAME)
    this.settings = resolveSettings(config)
    this.bindSessionController()
    this.bindLiveAgents()

    if (!this.settings.enabled) {
      this.logInfo('fenix-dsh-session-resume: enabled=false，停用（零扫描、零发送）')
      return
    }
    const seam = this.checkServiceSeam()
    if (!seam.ok) {
      this.logError(`fenix-dsh-session-resume: 服务缝校验失败，显式停用扫描：${seam.reason}`)
      return
    }
    // 插件卸载（loader 条目移除 / fiber 卸载）时停止稳定延迟与错峰调度。
    this.ctx.effect(() => () => this.stop(), `${SERVICE_NAME}: resume schedule`)
    this.scheduleSettle(this.settings.settleDelayMs)
  }

  /** 晚绑 sessionController 恢复通道（官方 dsh-schedule 同款 ctx.inject 姿势）。 */
  private bindSessionController(): void {
    try {
      this.ctx.inject(['sessionController'], (webCtx: Context) => {
        const controller = (webCtx as Context & { sessionController?: DshSessionController }).sessionController
        if (controller === undefined || typeof controller.resolveAgent !== 'function') {
          this.logWarn('fenix-dsh-session-resume: sessionController 缺少 resolveAgent 通道，恢复发送将失败（缝漂移？）')
          return
        }
        this.resolveAgentImpl = async (sessionId) => {
          const resolved = await controller.resolveAgent(sessionId)
          if ('error' in resolved) {
            throw resolved.error instanceof Error ? resolved.error : new Error(String(resolved.error))
          }
          return resolved.agent
        }
        // 注意：此处 MUST NOT 解引用 ctx 上 static inject 之外的任何服务
        // （含闭包内延迟读取）——本回调产出的闭包在定时器回调链里执行
        // （无 inject 作用域），见 bindLiveAgents 注释。
      })
    } catch (error) {
      this.logWarn(`fenix-dsh-session-resume: sessionController 晚绑失败（恢复通道不可用）：${String(error)}`)
    }
  }

  /**
   * 前台活跃判定源晚绑：`agents` 服务在 inject 作用域内解析并把服务对象
   * （普通引用）捕获进 `liveAgentsRef`。
   *
   * 为什么 MUST 捕获引用而不是回调内/回调外读 ctx：本插件调度链
   * （settle setTimeout → runStartupResume → 错峰 timer → runOne →
   * isActiveSession）全部运行在无 inject 作用域的定时器回调里，届时对
   * cordis ctx 代理解引用非 static inject 属性会抛
   * `cannot get property "agents" without inject`——dsh 把该异常按 fatal
   * load failure 处理、整进程退出（0.2.2-rc.5 验证实例 BUG-01 实证，
   * 8 场景连锁失败根因；cordis ReflectService.handler.get 只放行
   * static inject 名单与 inject 回调作用域）。捕获的是服务对象本身，
   * 之后 `liveAgentsRef.get(sessionId)` 不再触 ctx 代理。
   *
   * 降级语义：`agents` 未装载（晚绑未到达）或形态漂移（无 get 通道）时
   * `isActiveImpl` 保持 undefined → 调度器 isActiveSession 恒 false，
   * 前台活跃预检降级为 runOne 发送前 agent.status 校验（resolveAgent 对
   * 运行中会话返回 live agent——控制器并发 resume 去重，lib/index.js:200-201
   * `const live = this.liveAgent(sessionId)`，跳过语义不丢）。
   */
  private bindLiveAgents(): void {
    try {
      this.ctx.inject(['agents'], (agentsCtx: Context) => {
        const agents = (agentsCtx as Context & { agents?: DshAgentsService }).agents
        if (agents === undefined || typeof agents.get !== 'function') {
          this.logWarn('fenix-dsh-session-resume: agents 服务形态不符（无 get 通道），前台活跃预检降级为发送前 status 校验')
          return
        }
        this.liveAgentsRef = agents
        // 前台活跃判定：Agent 已被其它入口拉起（live）且运行中。控制器
        // resolveAgent 会把冷会话拉起（idle），只有真正运行中的回合才是
        // 「前台活跃」——恢复发送前由调度器再校验一次 agent.status。
        this.isActiveImpl = (sessionId) => {
          const live = this.liveAgentsRef?.get(sessionId)
          return live !== undefined && live.status === 'running'
        }
      })
    } catch (error) {
      this.logWarn(`fenix-dsh-session-resume: agents 晚绑失败（前台活跃预检降级）：${String(error)}`)
    }
  }

  /** 服务缝存在性与形态校验（list/open 通道必须可用）。 */
  private checkServiceSeam(): { ok: true } | { ok: false; reason: string } {
    const registry: DshWorkspaceRegistry | undefined = this.ctx.workspaceRegistry
    if (registry === undefined || typeof registry.list !== 'function') {
      return { ok: false, reason: 'ctx.workspaceRegistry 缺失或形态不符（dsh-workspace 服务缝漂移？）' }
    }
    const persistence: DshSessionPersistence | undefined = this.ctx.sessionPersistence
    if (persistence === undefined || typeof persistence.list !== 'function' || typeof persistence.open !== 'function') {
      return { ok: false, reason: 'ctx.sessionPersistence 缺失或形态不符（dsh-session-persistence 服务缝漂移？）' }
    }
    return { ok: true }
  }

  /** 稳定延迟后执行一次启动扫描 + 错峰恢复（setTimeout 单发；stop 可打断）。 */
  private scheduleSettle(settleDelayMs: number): void {
    this.settleTimer = setTimeout(() => {
      this.settleTimer = undefined
      void this.runStartupResume()
    }, settleDelayMs)
    this.settleTimer?.unref?.()
  }

  /** 单次启动恢复：扫描 → 调度。整轮失败告警即止（单发，无下一轮）。 */
  async runStartupResume(): Promise<void> {
    if (this.stopped) return
    try {
      const registry = this.ctx.workspaceRegistry as DshWorkspaceRegistry
      const persistence = this.ctx.sessionPersistence as DshSessionPersistence
      const result = await scanPendingResumes({
        registry,
        persistence,
        log: this.logFacade(),
        maxIdleMs: this.settings.maxIdleMs,
      })
      // 汇总行由扫描层输出（含跳过明细）；此处只负责有无候选的分流。
      if (result.items.length === 0) return
      // await 扫描期间 stop() 可能已执行并清空 scheduleHandle：此处复查
      // stopped，避免把卸载后的错峰恢复调度重新挂回（此后无人 stop）。
      if (this.stopped) return
      this.scheduleHandle = startResumeSchedule({
        items: result.items as readonly ResumeScanItem[],
        staggerMs: this.settings.staggerMs,
        resumedThisBoot: this.resumedThisBoot,
        isActiveSession: (sessionId) => this.isActiveImpl?.(sessionId) ?? false,
        resolveAgent: (sessionId) => this.resolveResumeAgent(sessionId),
        createResumeMessage: () => createDefaultResumeMessage(),
        log: this.logFacade(),
      })
    } catch (error) {
      this.logError(
        `session-resume: 启动扫描失败（本轮放弃，不自动重试）：${error instanceof Error ? error.message : String(error)}`
      )
    }
  }

  /** 恢复通道未就绪（sessionController 未装载）时的显式失败路径。 */
  private resolveResumeAgent(sessionId: SessionId): Promise<ResumeAgent> {
    if (this.resolveAgentImpl === undefined) {
      return Promise.reject(new Error('sessionController 恢复通道未就绪（ctx.inject 回调未到达或缝漂移）'))
    }
    return this.resolveAgentImpl(sessionId)
  }

  /** 停止稳定延迟与错峰调度（卸载 effect 与测试显式停止共用）。 */
  stop(): void {
    this.stopped = true
    if (this.settleTimer !== undefined) {
      clearTimeout(this.settleTimer)
      this.settleTimer = undefined
    }
    this.scheduleHandle?.stop()
    this.scheduleHandle = undefined
  }

  private logFacade(): ScanLogger {
    return { info: (m) => this.logInfo(m), warn: (m) => this.logWarn(m) }
  }

  // 日志通道：console.*。实证（2026-12-17 dsh web 0.2.2-rc.5 首次实战）：插件的
  // 决策日志原走 ctx.logger.info，dsh web 下该级别不到进程日志（/var/log/
  // dsh-web.log 全程零条 ctx.logger.info 输出，官方 dsh-schedule 也只用 warn），
  // 扫描跑了却零可见性。仓库宿主插件（fenix-dsh-auth / fenix-skill-provider）
  // 一律 console 输出且确实落盘，本插件与之同通道。
  private logWarn(message: string): void {
    console.warn(message)
  }

  private logError(message: string): void {
    console.error(message)
  }

  private logInfo(message: string): void {
    console.info(message)
  }
}
