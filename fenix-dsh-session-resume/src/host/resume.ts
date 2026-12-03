/**
 * 恢复调度器：待恢复会话按最近活跃新→旧逐个、以 `staggerMs` 相邻间隔
 * 发送一条固定模板短文本的非空合成续接消息。
 *
 * 准入通道（与控制器 Remote prompt 完全同一条消息通道）：
 *   `sessionController.resolveAgent(sessionId)`（冷 Agent 按需拉起，并发
 *   resume 去重——控制器 prompt 第一行同一入口）→ `createUserMessage`
 *   （source {kind:'user'}）→ `agent.followup(message)`。
 *   不经对固定模板文本无意义的 Remote 校验层（非空校验/图片模态/文件回执）。
 *
 * 单次恢复上限：`resumedThisBoot`（内存 Set，每次 dsh 启动新建）记账，
 * 每会话至多发送一次；恢复后回合再失败不追加（429 由 provider 层
 * 无限重试兜底，其余留人工入口）。
 *
 * 跳过与异常隔离：发送前校验 Agent 非运行态（前台活跃会话跳过）；单会话
 * 发送异常（会话已归档/Agent 已释放/准入拒绝等）捕获并记结构化原因，
 * 不中断后续会话的错峰调度。
 *
 * 计时注入：`scheduleTimer` 可注入（测试以 fake timers / 手动驱动替代
 * 真实 setTimeout），缺省 Node setTimeout（unref 不阻止宿主退出）。
 */
import type { ResumeAgent, ResumeScanItem, ResumeUserMessage, SessionId } from '../types/seam.js'
import type { ScanLogger } from './resumeScan.js'

/** 可注入计时器面（测试替身驱动错峰节奏，不真等 staggerMs）。 */
export interface ScheduleTimer {
  schedule(delayMs: number, callback: () => void): void
  clearAll(): void
}

/** Node setTimeout 装配（unref：不阻止宿主进程退出）。 */
export function createNodeScheduleTimer(): ScheduleTimer {
  const handles = new Set<ReturnType<typeof setTimeout>>()
  return {
    schedule(delayMs, callback) {
      const handle = setTimeout(callback, delayMs)
      handles.add(handle)
      handle.unref?.()
    },
    clearAll() {
      for (const handle of handles) clearTimeout(handle)
      handles.clear()
    },
  }
}

export interface StartResumeScheduleOptions {
  /** 待恢复清单（扫描层产物，活跃新→旧有序）。 */
  readonly items: readonly ResumeScanItem[]
  /** 相邻发送间隔（毫秒）。 */
  readonly staggerMs: number
  /** 每次启动的恢复记账 Set（index.ts 持有；保证每会话至多恢复一次）。 */
  readonly resumedThisBoot: Set<SessionId>
  /** 前台活跃判定（Agent 已被其它入口拉起且运行中 → 跳过）。 */
  readonly isActiveSession: (sessionId: SessionId) => boolean
  /** Agent 解析（sessionController.resolveAgent；error 时抛出）。 */
  readonly resolveAgent: (sessionId: SessionId) => Promise<ResumeAgent>
  /** 合成消息工厂（缺省 dsh-llm createUserMessage 装配）。 */
  readonly createResumeMessage: () => Promise<ResumeUserMessage>
  readonly log: ScanLogger
  /** 计时器（缺省 Node setTimeout 装配）。 */
  readonly timer?: ScheduleTimer
}

export interface ResumeScheduleHandle {
  /** 停止尚未触发的错峰发送（插件卸载/测试收尾）。 */
  stop(): void
}

/** 计算发送时刻表（纯函数；t0 为首会话，逐个 +staggerMs）。 */
export function computeResumePlan(
  items: readonly ResumeScanItem[],
  staggerMs: number
): readonly { sessionId: SessionId; offsetMs: number }[] {
  return items.map((item, index) => ({ sessionId: item.sessionId, offsetMs: index * staggerMs }))
}

/**
 * 启动错峰恢复调度：立即返回句柄；发送动作按时刻表逐个执行。
 * 全部会话的调度完成（或跳过/失败）后自然结束，不再排下一轮。
 */
export function startResumeSchedule(options: StartResumeScheduleOptions): ResumeScheduleHandle {
  const plan = computeResumePlan(options.items, options.staggerMs)
  const timer = options.timer ?? createNodeScheduleTimer()
  let stopped = false

  const runOne = async (sessionId: SessionId): Promise<void> => {
    if (stopped) return
    if (options.resumedThisBoot.has(sessionId)) {
      options.log.info(`session-resume: 会话 ${sessionId} 恢复发送=skip 原因=already-resumed（本次启动已恢复过）`)
      return
    }
    if (options.isActiveSession(sessionId)) {
      options.log.info(`session-resume: 会话 ${sessionId} 恢复发送=skip 原因=front-active（回合已在前台活跃）`)
      return
    }
    try {
      const agent = await options.resolveAgent(sessionId)
      if (agent.status !== 'idle') {
        options.log.info(`session-resume: 会话 ${sessionId} 恢复发送=skip 原因=agent-running（发送前校验非运行态未通过）`)
        return
      }
      const message = await options.createResumeMessage()
      agent.followup(message)
      options.resumedThisBoot.add(sessionId)
      options.log.info(
        `session-resume: 会话 ${sessionId} 恢复发送=sent 消息=${message.id}（合成续接消息经控制器同款准入，来源 user）`
      )
    } catch (error) {
      // 单会话异常（会话已归档/Agent 已释放/准入拒绝等）不中断后续错峰调度。
      options.log.warn(
        `session-resume: 会话 ${sessionId} 恢复发送=failed 原因=${error instanceof Error ? error.message : String(error)}`
      )
    }
  }

  for (const entry of plan) {
    timer.schedule(entry.offsetMs, () => {
      void runOne(entry.sessionId)
    })
  }
  return {
    stop() {
      stopped = true
      timer.clearAll()
    },
  }
}
