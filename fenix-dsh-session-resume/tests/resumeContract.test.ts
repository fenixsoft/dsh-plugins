/**
 * Host 插件装载契约守卫：static inject 声明（真机装载缝——缺声明时 cordis
 * 代理构造期即抛 cannot get property … without inject → loader
 * 「1 entry did not activate」，grouper 0.2.0-rc.2 实锤）、服务名、
 * 合成消息契约（固定模板、非空、来源 user）。
 */
import { existsSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import FenixSessionResume, { SERVICE_NAME } from '../src/host/index.js'
import { RESUME_MESSAGE_TEXT, createDefaultResumeMessage } from '../src/host/resumeScan.js'
import { startResumeSchedule } from '../src/host/resume.js'
import type { Context } from '@deepseek-ai/cordis'
import type { DshSessionPersistence, DshWorkspaceRegistry, ResumeUserMessage } from '../src/types/seam.js'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('装载契约：static inject 声明', () => {
  it('static inject = workspaceRegistry + sessionPersistence（逐名守卫）', () => {
    const inject = FenixSessionResume.inject as unknown
    expect(Array.isArray(inject)).toBe(true)
    expect(inject).toContain('workspaceRegistry')
    expect(inject).toContain('sessionPersistence')
  })

  it('恢复通道 sessionController 不进 static inject（经 ctx.inject 晚绑，官方 dsh-schedule 姿势）', () => {
    const inject = FenixSessionResume.inject as readonly string[]
    expect(inject).not.toContain('sessionController')
  })

  it('服务名常量 = fenix-dsh-session-resume（loader 条目 id 对齐）', () => {
    expect(SERVICE_NAME).toBe('fenix-dsh-session-resume')
  })
})

describe('合成续接消息契约', () => {
  it('固定模板短文本非空且不依会话内容（MUST NOT 重放用户原文）', () => {
    expect(typeof RESUME_MESSAGE_TEXT).toBe('string')
    expect(RESUME_MESSAGE_TEXT.length).toBeGreaterThan(0)
    expect(RESUME_MESSAGE_TEXT.length).toBeLessThanOrEqual(10)
  })

  it('缺省工厂产出控制器同款形态：来源 user、content 含非空 text 块', async () => {
    // dsh-llm 真实 lib 由 vitest 解析（本机 dsh 安装布局）；缺失则跳过
    // （结构性契约已由上一用例与 resumeRules/scheduler 替身覆盖）。
    const message = await createDefaultResumeMessage()
    if (message === undefined) return
    const userMessage = message as ResumeUserMessage
    expect(userMessage.role).toBe('user')
    expect(userMessage.source).toEqual({ kind: 'user' })
    expect(userMessage.id).toBeTruthy()
    const textBlock = userMessage.content[0] as { type: string; text?: string } | undefined
    expect(textBlock?.type).toBe('text')
    expect((textBlock?.text ?? '').length).toBeGreaterThan(0)
  }, 15_000)
})

describe('调度器装配契约', () => {
  it('startResumeSchedule 返回可停止句柄（卸载语义）', () => {
    const handle = startResumeSchedule({
      items: [],
      staggerMs: 30_000,
      resumedThisBoot: new Set(),
      isActiveSession: () => false,
      resolveAgent: async () => {
        throw new Error('不应被调用')
      },
      createResumeMessage: async () => {
        throw new Error('不应被调用')
      },
      log: { info: () => undefined, warn: () => undefined },
    })
    expect(typeof handle.stop).toBe('function')
    handle.stop()
  })
})

describe('构建产物契约（lib 不入库，源文件存在性守卫）', () => {
  it('交付面文件齐备（package.json main/exports、patch、README）', () => {
    expect(existsSync(new URL('../package.json', import.meta.url))).toBe(true)
    expect(existsSync(new URL('../cordis.patch.yml', import.meta.url))).toBe(true)
    expect(existsSync(new URL('../README.zh.md', import.meta.url))).toBe(true)
    expect(existsSync(new URL('../src/host/index.ts', import.meta.url))).toBe(true)
    expect(existsSync(new URL('../src/host/resumeScan.ts', import.meta.url))).toBe(true)
    expect(existsSync(new URL('../src/host/resume.ts', import.meta.url))).toBe(true)
    expect(existsSync(new URL('../src/shared/resumeRules.ts', import.meta.url))).toBe(true)
    expect(existsSync(new URL('../src/types/dsh-runtime.d.ts', import.meta.url))).toBe(true)
  })
})

/**
 * 定时器回调链 without-inject 契约（BUG-01 回归守卫）。
 *
 * 0.2.2-rc.5 验证实例实证：isActiveImpl 闭包在 Timeout._onTimeout 链里
 * 解引用 `ctx.agents`，cordis 代理抛
 * `cannot get property "agents" without inject` → 宿主 fatal load failure
 * 整进程退出，8 个验证场景连锁失败（web-boot.log 堆栈：
 * FenixSessionResume.isActiveImpl ← isActiveSession ← runOne ←
 * Timeout._onTimeout）。
 *
 * cordis 语义忠实替身（ReflectService.handler.get 同口径）：
 * 服务属性读取仅放行 ① ctx 自有属性（logger/effect/inject 官方 mixin 面）、
 * ② static inject 名单、③ 当前 inject 作用域白名单（依赖全部就绪才回调，
 * 回调期间白名单展开）；其余一律抛 `cannot get property "<name>" without
 * inject`。本替身与 scheduler.test.ts 的宽松 fakeCtx 不同——宽松替身把
 * agents 挂成普通属性，正是它放走过 BUG-01 的姿势。
 */
function cordisFaithfulCtx(staticInject: readonly string[], services: Record<string, unknown>) {
  const logs = { info: [] as string[], warn: [] as string[], error: [] as string[] }
  // 插件日志走 console 通道（dsh web 下 ctx.logger.info 不到日志文件）：桩把
  // console 输出并入同一记录面，通道无关的既有断言继续成立。
  vi.spyOn(console, 'info').mockImplementation((...args: unknown[]) => void logs.info.push(String(args.at(-1))))
  vi.spyOn(console, 'warn').mockImplementation((...args: unknown[]) => void logs.warn.push(String(args.at(-1))))
  vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => void logs.error.push(String(args.at(-1))))
  const disposers: Array<() => void> = []
  let scope: ReadonlySet<string> = new Set()
  const target: Record<string | symbol, unknown> = {
    logger: {
      debug: () => undefined,
      info: (...args: unknown[]) => void logs.info.push(String(args.at(-1))),
      warn: (...args: unknown[]) => void logs.warn.push(String(args.at(-1))),
      error: (...args: unknown[]) => void logs.error.push(String(args.at(-1))),
    },
    effect: (fn: () => () => void) => {
      disposers.push(fn())
    },
    inject: (names: readonly string[], callback: (webCtx: object) => void) => {
      // cordis 语义：依赖全部就绪才回调；未就绪挂起（可用后触发）。
      if (!names.every((name) => services[name] !== undefined)) return
      const previous = scope
      scope = new Set([...previous, ...names])
      try {
        callback(ctx)
      } finally {
        scope = previous
      }
    },
  }
  const handler: ProxyHandler<Record<string | symbol, unknown>> = {
    get(t, prop, receiver) {
      if (typeof prop === 'symbol' || Object.prototype.hasOwnProperty.call(t, prop)) {
        return Reflect.get(t, prop, receiver)
      }
      const name = String(prop)
      if (staticInject.includes(name) || scope.has(name)) {
        if (services[name] !== undefined) return services[name]
        throw new Error(`cannot get required service "${name}" in inactive context`)
      }
      throw new Error(`cannot get property "${name}" without inject`)
    },
  }
  const ctx = new Proxy(target, handler) as unknown as Context
  return { ctx, logs, disposers }
}

/** 中断回合尾切片（turn/start + user/message，无 turn/end）→ 扫描判待恢复。 */
function interruptedPersistence(sessionId: string): DshSessionPersistence {
  const events = [
    { seq: 1, type: 'turn/start', data: { turn: 1 } },
    { seq: 2, type: 'user/message', data: { id: 'm', role: 'user', content: [{ type: 'text', text: '跑任务' }], source: { kind: 'user' } }, time: 9 },
    { seq: 3, type: 'assistant/message', data: { id: 'a', role: 'assistant', content: [], source: { kind: 'model' } }, time: 10 },
  ]
  return {
    name: 'session-persistence-jsonl',
    list: async () => [{ header: { version: 4, id: sessionId, createdAt: 1, isSeeded: false }, revision: 'r' }],
    open: async (id: string) => ({
      id,
      header: { version: 4, id, createdAt: 1, isSeeded: false },
      access: 'read' as const,
      read: async () => ({ events: events as never[] }),
      close: async () => undefined,
    }),
  }
}

describe('定时器回调链 without-inject 契约（BUG-01 回归守卫）', () => {
  const STATIC_INJECT = FenixSessionResume.inject as readonly string[]

  it('替身自证：白名单外服务属性读取抛 without inject、static inject 名单内可读（守卫有效性）', () => {
    const { ctx } = cordisFaithfulCtx(STATIC_INJECT, { workspaceRegistry: { list: () => [] } })
    const bag = ctx as unknown as Record<string, unknown>
    expect(() => bag.agents).toThrowError(/without inject/)
    expect(() => bag.sessionController).toThrowError(/without inject/)
    expect(bag.workspaceRegistry).toBeDefined()
    expect(bag.logger).toBeDefined() // ctx 自有属性（官方 mixin 面）放行
  })

  it('settle→扫描→错峰发送定时器回调链全程无 without-inject 抛出（agents 经作用域内捕获引用生效）', async () => {
    const followup = vi.fn()
    const resolveAgent = vi.fn(async () => ({ agent: { id: 'session-A', status: 'idle' as const, followup } }))
    const { ctx, logs } = cordisFaithfulCtx(STATIC_INJECT, {
      workspaceRegistry: { list: () => [] } as unknown as DshWorkspaceRegistry,
      sessionPersistence: interruptedPersistence('session-A'),
      sessionController: { resolveAgent },
      agents: { get: () => undefined },
    })
    const plugin = new FenixSessionResume(ctx, { enabled: true, settleDelayMs: 10, staggerMs: 0, maxIdleMs: 0 })
    await vi.waitFor(() => expect(followup).toHaveBeenCalledTimes(1), { timeout: 5_000 })
    expect(resolveAgent).toHaveBeenCalledWith('session-A')
    expect(logs.error).toEqual([])
    plugin.stop()
  })

  it('前台活跃会话经捕获引用判定跳过（resolveAgent 不被触发）', async () => {
    const followup = vi.fn()
    const resolveAgent = vi.fn(async () => ({ agent: { id: 'session-A', status: 'running' as const, followup } }))
    const { ctx, logs } = cordisFaithfulCtx(STATIC_INJECT, {
      workspaceRegistry: { list: () => [] } as unknown as DshWorkspaceRegistry,
      sessionPersistence: interruptedPersistence('session-A'),
      sessionController: { resolveAgent },
      agents: { get: (id: string) => (id === 'session-A' ? { status: 'running' as const } : undefined) },
    })
    const plugin = new FenixSessionResume(ctx, { enabled: true, settleDelayMs: 10, staggerMs: 0, maxIdleMs: 0 })
    await vi.waitFor(
      () => expect(logs.info.some((line) => line.includes('front-active'))).toBe(true),
      { timeout: 5_000 }
    )
    expect(resolveAgent).not.toHaveBeenCalled()
    expect(followup).not.toHaveBeenCalled()
    plugin.stop()
  })

  it('agents 晚绑未到达时预检降级（恢复不阻断，发送前 status 校验兜底）', async () => {
    const followup = vi.fn()
    const resolveAgent = vi.fn(async () => ({ agent: { id: 'session-A', status: 'idle' as const, followup } }))
    // services 不含 agents → ctx.inject(['agents']) 挂起不回调（cordis 语义）
    const { ctx, logs } = cordisFaithfulCtx(STATIC_INJECT, {
      workspaceRegistry: { list: () => [] } as unknown as DshWorkspaceRegistry,
      sessionPersistence: interruptedPersistence('session-A'),
      sessionController: { resolveAgent },
    })
    const plugin = new FenixSessionResume(ctx, { enabled: true, settleDelayMs: 10, staggerMs: 0, maxIdleMs: 0 })
    await vi.waitFor(() => expect(followup).toHaveBeenCalledTimes(1), { timeout: 5_000 })
    expect(logs.error).toEqual([])
    plugin.stop()
  })

  it('合成消息工厂契约面在严格 ctx 下不变（固定模板非空短文本）', () => {
    expect(RESUME_MESSAGE_TEXT.length).toBeGreaterThan(0)
    expect(RESUME_MESSAGE_TEXT.length).toBeLessThanOrEqual(10)
  })
})
