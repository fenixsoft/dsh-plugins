/**
 * 调度器与扫描层行为（fake timers 驱动，不真等 staggerMs）：
 * 错峰节奏、单次恢复上限、enabled=false 零动作、活跃会话跳过、
 * 单会话异常不中断、扫描排序与逐会话决策日志。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { computeResumePlan, startResumeSchedule } from '../src/host/resume.js'
import type { ScheduleTimer } from '../src/host/resume.js'
import { RESUME_MESSAGE_TEXT, readSessionTail, scanPendingResumes } from '../src/host/resumeScan.js'
import type { Context } from '@deepseek-ai/cordis'
import FenixSessionResume, {
  DEFAULT_MAX_IDLE_MS,
  DEFAULT_SETTLE_DELAY_MS,
  DEFAULT_STAGGER_MS,
  resolveSettings,
} from '../src/host/index.js'
import type { DshSessionPersistence, DshWorkspaceRegistry, ResumeAgent, ResumeScanItem, ResumeUserMessage } from '../src/types/seam.js'

/** 手动驱动计时器替身：记录 (delay, callback)，测试按需触发。 */
function manualTimer(): ScheduleTimer & { pending(): { delayMs: number; fire(): void }[] } {
  const pending: { delayMs: number; fire(): void }[] = []
  return {
    schedule(delayMs, callback) {
      pending.push({ delayMs, fire: callback })
    },
    clearAll() {
      pending.length = 0
    },
    pending: () => pending,
  }
}

function fakeMessage(): ResumeUserMessage {
  return { id: `msg-${Math.random()}`, role: 'user', content: [{ type: 'text', text: RESUME_MESSAGE_TEXT }], source: { kind: 'user' } }
}

function agentOf(id: string, status: ResumeAgent['status'] = 'idle'): ResumeAgent {
  return { id, status, followup: vi.fn() }
}

function itemOf(sessionId: string, lastActivityMs: number): ResumeScanItem {
  return { sessionId, lastActivityMs }
}

const NOOP_LOG = { info: vi.fn(), warn: vi.fn() }

afterEach(() => {
  vi.restoreAllMocks()
})

describe('computeResumePlan 错峰时刻表', () => {
  it('相邻间隔 = staggerMs，序保持扫描序（活跃新→旧）', () => {
    const items = [itemOf('A', 300), itemOf('B', 200), itemOf('C', 100)]
    expect(computeResumePlan(items, 30_000)).toEqual([
      { sessionId: 'A', offsetMs: 0 },
      { sessionId: 'B', offsetMs: 30_000 },
      { sessionId: 'C', offsetMs: 60_000 },
    ])
  })

  it('staggerMs=0 → 全部 t0（合法但非缺省）', () => {
    const items = [itemOf('A', 1), itemOf('B', 0)]
    expect(computeResumePlan(items, 0).map((entry) => entry.offsetMs)).toEqual([0, 0])
  })
})

describe('startResumeSchedule 错峰节奏与跳过语义', () => {
  it('spec Scenario：3 个待恢复会话按活跃序在 t0/30s/60s 逐个发送', async () => {
    const timer = manualTimer()
    const sent: string[] = []
    startResumeSchedule({
      items: [itemOf('A', 300), itemOf('B', 200), itemOf('C', 100)],
      staggerMs: 30_000,
      resumedThisBoot: new Set(),
      isActiveSession: () => false,
      resolveAgent: async (sessionId) => {
        sent.push(sessionId)
        return agentOf(sessionId)
      },
      createResumeMessage: async () => fakeMessage(),
      log: NOOP_LOG,
      timer,
    })
    const pending = timer.pending()
    expect(pending.map((entry) => entry.delayMs)).toEqual([0, 30_000, 60_000])
    pending[0]!.fire()
    await vi.waitFor(() => expect(sent).toEqual(['A']))
    pending[1]!.fire()
    await vi.waitFor(() => expect(sent).toEqual(['A', 'B']))
    pending[2]!.fire()
    await vi.waitFor(() => expect(sent).toEqual(['A', 'B', 'C']))
  })

  it('发送经 followup 准入且消息为固定模板非空短文本、来源 user', async () => {
    const timer = manualTimer()
    const followup = vi.fn()
    startResumeSchedule({
      items: [itemOf('A', 1)],
      staggerMs: 30_000,
      resumedThisBoot: new Set(),
      isActiveSession: () => false,
      resolveAgent: async () => ({ id: 'A', status: 'idle', followup }),
      createResumeMessage: async () => fakeMessage(),
      log: NOOP_LOG,
      timer,
    })
    timer.pending()[0]!.fire()
    await vi.waitFor(() => expect(followup).toHaveBeenCalledTimes(1))
    const message = followup.mock.calls[0]![0] as ResumeUserMessage
    expect(message.role).toBe('user')
    expect(message.source).toEqual({ kind: 'user' })
    expect(message.content[0]).toEqual({ type: 'text', text: RESUME_MESSAGE_TEXT })
    expect((RESUME_MESSAGE_TEXT as string).length).toBeGreaterThan(0)
  })

  it('spec Scenario：恢复一次后不再追加（resumedThisBoot 记账）', async () => {
    const timer = manualTimer()
    const followup = vi.fn()
    const resumedThisBoot = new Set<string>()
    startResumeSchedule({
      items: [itemOf('A', 1)],
      staggerMs: 30_000,
      resumedThisBoot,
      isActiveSession: () => false,
      resolveAgent: async () => ({ id: 'A', status: 'idle', followup }),
      createResumeMessage: async () => fakeMessage(),
      log: NOOP_LOG,
      timer,
    })
    timer.pending()[0]!.fire()
    await vi.waitFor(() => expect(followup).toHaveBeenCalledTimes(1))
    expect(resumedThisBoot.has('A')).toBe(true)

    // 同一启动内的第二次调度（如扫描被重复驱动）对 A 不再发送。
    startResumeSchedule({
      items: [itemOf('A', 1)],
      staggerMs: 30_000,
      resumedThisBoot,
      isActiveSession: () => false,
      resolveAgent: async () => agentOf('A'),
      createResumeMessage: async () => fakeMessage(),
      log: NOOP_LOG,
      timer,
    })
    timer.pending().at(-1)!.fire()
    await vi.waitFor(() => expect(followup).toHaveBeenCalledTimes(1)) // 仍只有一次
    expect(NOOP_LOG.info).toHaveBeenCalledWith(expect.stringContaining('already-resumed'))
  })

  it('前台活跃会话跳过（isActiveSession 命中）', async () => {
    const timer = manualTimer()
    const followup = vi.fn()
    startResumeSchedule({
      items: [itemOf('A', 1)],
      staggerMs: 30_000,
      resumedThisBoot: new Set(),
      isActiveSession: (sessionId) => sessionId === 'A',
      resolveAgent: async () => agentOf('A'),
      createResumeMessage: async () => fakeMessage(),
      log: NOOP_LOG,
      timer,
    })
    timer.pending()[0]!.fire()
    await vi.waitFor(() => expect(NOOP_LOG.info).toHaveBeenCalledWith(expect.stringContaining('front-active')))
    expect(followup).not.toHaveBeenCalled()
  })

  it('发送前校验 Agent 非运行态：status=running 跳过', async () => {
    const timer = manualTimer()
    const followup = vi.fn()
    startResumeSchedule({
      items: [itemOf('A', 1)],
      staggerMs: 0,
      resumedThisBoot: new Set(),
      isActiveSession: () => false,
      resolveAgent: async () => ({ id: 'A', status: 'running', followup }),
      createResumeMessage: async () => fakeMessage(),
      log: NOOP_LOG,
      timer,
    })
    timer.pending()[0]!.fire()
    await vi.waitFor(() => expect(NOOP_LOG.info).toHaveBeenCalledWith(expect.stringContaining('agent-running')))
    expect(followup).not.toHaveBeenCalled()
  })

  it('spec Scenario：单会话发送异常不中断后续错峰调度（B 失败 C 照发）', async () => {
    const timer = manualTimer()
    const sent: string[] = []
    startResumeSchedule({
      items: [itemOf('A', 300), itemOf('B', 200), itemOf('C', 100)],
      staggerMs: 30_000,
      resumedThisBoot: new Set(),
      isActiveSession: () => false,
      resolveAgent: async (sessionId) => {
        if (sessionId === 'B') throw new Error('session "B" not found (archived)')
        sent.push(sessionId)
        return agentOf(sessionId)
      },
      createResumeMessage: async () => fakeMessage(),
      log: NOOP_LOG,
      timer,
    })
    for (const entry of timer.pending()) entry.fire()
    await vi.waitFor(() => expect(sent).toEqual(['A', 'C']))
    expect(NOOP_LOG.warn).toHaveBeenCalledWith(expect.stringContaining('恢复发送=failed'))
    expect(NOOP_LOG.warn).toHaveBeenCalledWith(expect.stringContaining('archived'))
  })
})

describe('扫描层：排序与逐会话决策日志', () => {
  function persistenceOf(eventsBySession: Record<string, unknown[]>): DshSessionPersistence {
    return {
      name: 'session-persistence-jsonl',
      list: async () =>
        Object.keys(eventsBySession).map((id) => ({
          header: { version: 4, id, createdAt: 1, isSeeded: false },
          revision: 'rev',
          eventCount: (eventsBySession[id] as unknown[]).length,
        })),
      open: async (id: string) => ({
        id,
        header: { version: 4, id, createdAt: 1, isSeeded: false },
        access: 'read' as const,
        read: async () => ({ events: eventsBySession[id] as never[] }),
        close: async () => undefined,
      }),
    }
  }

  it('待恢复清单按最近活跃新→旧排序', async () => {
    const events = (lastTime: number) => [
      { seq: 1, type: 'turn/start', data: { turn: 1 } },
      { seq: 2, type: 'user/message', data: { id: 'm', role: 'user', content: [{ type: 'text', text: 'x' }], source: { kind: 'user' } }, time: lastTime },
    ]
    const result = await scanPendingResumes({
      registry: { list: () => [] },
      persistence: persistenceOf({
        old: events(1_000),
        new: events(3_000),
        mid: events(2_000),
      }),
      log: NOOP_LOG,
      nowMs: 3_000,
    })
    expect(result.items.map((entry) => entry.sessionId)).toEqual(['new', 'mid', 'old'])
  })

  it('决策日志只记非平凡项：候选逐条记；archived / clean-idle 不逐条记、只进汇总行', async () => {
    const info: string[] = []
    const log = { info: (message: string) => info.push(message), warn: vi.fn() }
    const userTurn = (time: number) => [
      { seq: 1, type: 'user/message', data: { id: 'm', role: 'user', content: [{ type: 'text', text: 'x' }], source: { kind: 'user' } }, time },
      { seq: 2, type: 'turn/end', data: { turn: 1, reason: { kind: 'completed' } }, time },
    ]
    const result = await scanPendingResumes({
      registry: { list: () => [], archivedSessionIds: ['archived-one'] },
      persistence: persistenceOf({
        'interrupted-one': [
          { seq: 1, type: 'turn/start', data: { turn: 1 } },
          { seq: 2, type: 'user/message', data: { id: 'm', role: 'user', content: [{ type: 'text', text: 'x' }], source: { kind: 'user' } }, time: 5 },
        ],
        'clean-one': userTurn(4),
        'archived-one': userTurn(3),
      }),
      log,
      nowMs: 5,
    })
    const perSession = info.filter((line) => line.includes('判定='))
    expect(perSession).toHaveLength(1)
    expect(perSession[0]).toContain('interrupted-one')
    expect(perSession[0]).toContain('判定=resume')
    expect(perSession[0]).toContain('turn-interrupted')
    expect(info.some((line) => line.includes('clean-one') || line.includes('archived-one'))).toBe(false)
    const summary = info.filter((line) => line.includes('启动扫描完成'))
    expect(summary).toHaveLength(1)
    // 评估 = 经过规则判定的会话（已归档会话也进规则层，由规则层判 skip archived）；
    // 会话 − 评估 = 子代理来源的结构性跳过数（本例为 0）。
    expect(summary[0]).toContain('会话=3')
    expect(summary[0]).toContain('评估=3')
    expect(summary[0]).toContain('待恢复=1')
    expect(summary[0]).toContain('archived=1')
    expect(summary[0]).toContain('clean-idle=1')
    expect(result.skips).toEqual({ archived: 1, 'clean-idle': 1 })
  })

  it('非平凡跳过逐条记日志：no-user-work 与 pending-approval-gate 各一条，并计入汇总', async () => {
    const info: string[] = []
    const log = { info: (message: string) => info.push(message), warn: vi.fn() }
    await scanPendingResumes({
      registry: { list: () => [] },
      persistence: persistenceOf({
        'no-work-one': [
          { seq: 1, type: 'turn/start', data: { turn: 1 } },
          { seq: 2, type: 'assistant/message', data: {}, time: 9 },
        ],
        'approval-one': [
          { seq: 1, type: 'user/message', data: { id: 'm', role: 'user', content: [{ type: 'text', text: 'x' }], source: { kind: 'user' } }, time: 9 },
          { seq: 2, type: 'turn/start', data: { turn: 1 } },
          { seq: 3, type: 'approval/asked', data: { id: 'ap-1' }, time: 9 },
        ],
      }),
      log,
      nowMs: 10,
    })
    expect(info.some((line) => line.includes('no-work-one') && line.includes('原因=no-user-work'))).toBe(true)
    expect(info.some((line) => line.includes('approval-one') && line.includes('原因=pending-approval-gate'))).toBe(true)
    const summary = info.find((line) => line.includes('启动扫描完成'))
    expect(summary).toContain('no-user-work=1')
    expect(summary).toContain('pending-approval-gate=1')
  })

  it('子代理来源会话在扫描层结构性跳过（不逐条记，计入汇总 subagent-origin）', async () => {
    const info: string[] = []
    const persistence = {
      name: 'session-persistence-jsonl',
      list: async () => [{ header: { version: 4, id: 'sub-one', createdAt: 1, isSeeded: false, origin: 'subagent' }, revision: 'r' }],
      open: async () => {
        throw new Error('不应打开子代理会话日志')
      },
    } as unknown as DshSessionPersistence
    const result = await scanPendingResumes({ registry: { list: () => [] }, persistence, log: { info: (m) => info.push(m), warn: vi.fn() } })
    expect(result.items).toEqual([])
    expect(info.some((line) => line.includes('sub-one'))).toBe(false)
    expect(info.some((line) => line.includes('subagent-origin=1'))).toBe(true)
    expect(result.skips).toEqual({ 'subagent-origin': 1 })
  })

  it('readSessionTail 超窗口切片到末尾 TAIL_WINDOW_EVENTS 行', async () => {
    const many = Array.from({ length: 1200 }, (_, index) => ({ seq: index + 1, type: 'assistant/message', data: {} }))
    const persistence = {
      open: async () => ({
        id: 's',
        header: { version: 4, id: 's', createdAt: 1, isSeeded: false },
        access: 'read' as const,
        read: async () => ({ events: many }),
        close: async () => undefined,
      }),
    } as unknown as DshSessionPersistence
    const tail = await readSessionTail(persistence, 's')
    expect(tail).toHaveLength(1000)
    expect(tail[0]!.seq).toBe(201)
    expect(tail.at(-1)!.seq).toBe(1200)
  })
})

/** 假 ctx（鸭子类型驱动插件体；cordis Service 桩由 vitest 解析提供）。 */
function fakeCtx(overrides: {
  registry?: DshWorkspaceRegistry
  persistence?: DshSessionPersistence
  sessionController?: unknown
  agents?: unknown
} = {}) {
  const info: string[] = []
  const warn: string[] = []
  const error: string[] = []
  /** 插件经 console 通道输出的行（dsh web 下 ctx.logger.info 不到日志文件，
   * 仓库宿主插件一律走 console；此数组专门断言该通道）。 */
  const consoleLines: string[] = []
  const spyConsole = (level: 'info' | 'warn' | 'error', sink: string[]) => {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
      const line = String(args.at(-1))
      sink.push(line)
      consoleLines.push(line)
    })
  }
  spyConsole('info', info)
  spyConsole('warn', warn)
  spyConsole('error', error)
  const take = (args: unknown[]) => String(args.at(-1))
  const effects: Array<() => void> = []
  const ctx = {
    logger: {
      debug: (...args: unknown[]) => void args,
      info: (...args: unknown[]) => info.push(take(args)),
      warn: (...args: unknown[]) => warn.push(take(args)),
      error: (...args: unknown[]) => error.push(take(args)),
    },
    effect: (fn: () => () => void) => {
      effects.push(fn())
    },
    inject: (names: readonly string[], callback: (webCtx: object) => void) => {
      if (names.includes('sessionController') && overrides.sessionController !== undefined) {
        callback({ sessionController: overrides.sessionController })
      }
    },
    workspaceRegistry: overrides.registry,
    sessionPersistence: overrides.persistence,
    agents: overrides.agents,
  } as unknown as Context
  return { ctx, logs: { info, warn, error }, consoleLines, effects }
}

describe('扫描层：maxIdleMs 时间窗口（只续接「倒下时正在跑」的会话）', () => {
  const NOW = 1_700_000_000_000
  const MIN = 60_000

  function persistenceOf(eventsBySession: Record<string, unknown[]>): DshSessionPersistence {
    return {
      name: 'session-persistence-jsonl',
      list: async () =>
        Object.keys(eventsBySession).map((id) => ({
          header: { version: 4, id, createdAt: 1, isSeeded: false },
          revision: 'rev',
          eventCount: (eventsBySession[id] as unknown[]).length,
        })),
      open: async (id: string) => ({
        id,
        header: { version: 4, id, createdAt: 1, isSeeded: false },
        access: 'read' as const,
        read: async () => ({ events: eventsBySession[id] as never[] }),
        close: async () => undefined,
      }),
    }
  }

  const interrupted = (lastTime: number) => [
    { seq: 1, type: 'turn/start', data: { turn: 1 } },
    {
      seq: 2,
      type: 'user/message',
      data: { id: 'm', role: 'user', content: [{ type: 'text', text: 'x' }], source: { kind: 'user' } },
      time: lastTime,
    },
  ]

  it('最后活跃超过 maxIdleMs 的待恢复会话跳过（原因 stale），不进清单；窗口内的照常进清单', async () => {
    const info: string[] = []
    const log = { info: (message: string) => info.push(message), warn: vi.fn() }
    const result = await scanPendingResumes({
      registry: { list: () => [] },
      persistence: persistenceOf({ 'fresh-one': interrupted(NOW - 30 * MIN), 'old-one': interrupted(NOW - 90 * MIN) }),
      log,
      maxIdleMs: 60 * MIN,
      nowMs: NOW,
    })
    expect(result.items.map((entry) => entry.sessionId)).toEqual(['fresh-one'])
    expect(result.evaluated).toBe(2)
    expect(result.readFailures).toBe(0)
    const staleLine = info.find((line) => line.includes('old-one') && line.includes('判定=skip'))
    expect(staleLine).toBeTruthy()
    expect(staleLine).toContain('原因=stale')
    expect(info.some((line) => line.includes('fresh-one') && line.includes('判定=resume'))).toBe(true)
  })

  it('可继续失败收尾的陈旧会话同样受窗口约束（429 结尾但一个月前 → stale）', async () => {
    const events = [
      {
        seq: 1,
        type: 'user/message',
        data: { id: 'm', role: 'user', content: [{ type: 'text', text: 'x' }], source: { kind: 'user' } },
        time: NOW - 30 * 24 * 60 * MIN,
      },
      {
        seq: 2,
        type: 'turn/end',
        data: { turn: 1, reason: { kind: 'error', error: { code: 'RATE_LIMIT', message: '429' } } },
        time: NOW - 30 * 24 * 60 * MIN,
      },
    ]
    const result = await scanPendingResumes({
      registry: { list: () => [] },
      persistence: persistenceOf({ 'month-old-429': events }),
      log: NOOP_LOG,
      nowMs: NOW,
    })
    expect(result.items).toEqual([])
  })

  it('优雅停机收尾（aborted/disposed）：窗口内 → 进清单；超窗 → stale 跳过', async () => {
    const disposedByShutdown = (lastTime: number) => [
      {
        seq: 1,
        type: 'user/message',
        data: { id: 'm', role: 'user', content: [{ type: 'text', text: '跑任务' }], source: { kind: 'user' } },
        time: lastTime,
      },
      {
        seq: 2,
        type: 'turn/end',
        data: { turn: 1, reason: { kind: 'aborted', reason: { kind: 'disposed' } } },
        time: lastTime,
      },
    ]
    const inside = await scanPendingResumes({
      registry: { list: () => [] },
      persistence: persistenceOf({ 'shutdown-fresh': disposedByShutdown(NOW - 2 * MIN) }),
      log: NOOP_LOG,
      nowMs: NOW,
    })
    expect(inside.items.map((entry) => entry.sessionId)).toEqual(['shutdown-fresh'])
    const outside = await scanPendingResumes({
      registry: { list: () => [] },
      persistence: persistenceOf({ 'shutdown-old': disposedByShutdown(NOW - 3 * 60 * MIN) }),
      log: NOOP_LOG,
      nowMs: NOW,
    })
    expect(outside.items).toEqual([])
  })

  it('maxIdleMs=0 关闭时间窗口（旧行为：陈旧会话仍进清单）', async () => {
    const result = await scanPendingResumes({
      registry: { list: () => [] },
      persistence: persistenceOf({ 'old-one': interrupted(NOW - 90 * MIN) }),
      log: NOOP_LOG,
      maxIdleMs: 0,
      nowMs: NOW,
    })
    expect(result.items.map((entry) => entry.sessionId)).toEqual(['old-one'])
  })

  it('缺省 maxIdleMs = 60 分钟（deps 未传时生效，与 settings 缺省同源）', async () => {
    expect(DEFAULT_MAX_IDLE_MS).toBe(60 * MIN)
    const justInside = await scanPendingResumes({
      registry: { list: () => [] },
      persistence: persistenceOf({ 'inside': interrupted(NOW - 59 * MIN) }),
      log: NOOP_LOG,
      nowMs: NOW,
    })
    expect(justInside.items.map((entry) => entry.sessionId)).toEqual(['inside'])
    const justOutside = await scanPendingResumes({
      registry: { list: () => [] },
      persistence: persistenceOf({ 'outside': interrupted(NOW - 61 * MIN) }),
      log: NOOP_LOG,
      nowMs: NOW,
    })
    expect(justOutside.items).toEqual([])
  })
})

describe('插件装配：enabled=false 零动作与稳定延迟', () => {
  const registry = { list: () => [] }
  it('spec Scenario：enabled=false 时零扫描零发送，仅记关闭日志', async () => {
    const list = vi.fn()
    const { ctx, logs } = fakeCtx({ registry: { list } as unknown as DshWorkspaceRegistry })
    const plugin = new FenixSessionResume(ctx, { enabled: false })
    await new Promise((resolve) => setTimeout(resolve, 5))
    expect(list).not.toHaveBeenCalled()
    expect(logs.info.some((line) => line.includes('enabled=false'))).toBe(true)
    plugin.stop()
  })

  it('实证缺陷：决策日志必须经 console 通道输出（ctx.logger.info 在 dsh web 下不到日志文件，首次实战零可见性）', async () => {
    const { ctx, consoleLines } = fakeCtx({ registry: { list: () => [] } as unknown as DshWorkspaceRegistry })
    const plugin = new FenixSessionResume(ctx, { enabled: false })
    await new Promise((resolve) => setTimeout(resolve, 5))
    expect(consoleLines.some((line) => line.includes('enabled=false'))).toBe(true)
    plugin.stop()
  })

  it('稳定延迟后才扫描（settleDelayMs 生效；stop 打断零扫描）', async () => {
    const list = vi.fn(async () => [])
    const { ctx } = fakeCtx({ registry: { list } as unknown as DshWorkspaceRegistry, persistence: { list, open: vi.fn() } as unknown as DshSessionPersistence })
    const plugin = new FenixSessionResume(ctx, { enabled: true, settleDelayMs: 50, staggerMs: 0 })
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(list).not.toHaveBeenCalled()
    plugin.stop()
    await new Promise((resolve) => setTimeout(resolve, 60))
    expect(list).not.toHaveBeenCalled() // stop 后稳定延迟不再触发扫描
  })

  it('缺省配置：settle 15000 / stagger 30000 / maxIdle 3600000 / enabled true', () => {
    expect(DEFAULT_SETTLE_DELAY_MS).toBe(15_000)
    expect(DEFAULT_STAGGER_MS).toBe(30_000)
    expect(resolveSettings(null)).toEqual({ enabled: true, settleDelayMs: 15_000, staggerMs: 30_000, maxIdleMs: 3_600_000 })
    expect(resolveSettings({ enabled: false, settleDelayMs: -5, staggerMs: Number.NaN, maxIdleMs: -1 })).toEqual({
      enabled: false,
      settleDelayMs: 15_000,
      staggerMs: 30_000,
      maxIdleMs: 3_600_000,
    })
  })

  it('maxIdleMs=0 合法（关闭时间窗口），正数原样生效', () => {
    expect(resolveSettings({ maxIdleMs: 0 }).maxIdleMs).toBe(0)
    expect(resolveSettings({ maxIdleMs: 5 * 60_000 }).maxIdleMs).toBe(300_000)
  })

  it('服务缝漂移（缺 sessionPersistence）显式停用，不启动扫描', async () => {
    const list = vi.fn(async () => [])
    const { ctx, logs } = fakeCtx({ registry: { list } as unknown as DshWorkspaceRegistry })
    const plugin = new FenixSessionResume(ctx, { enabled: true, settleDelayMs: 0 })
    await new Promise((resolve) => setTimeout(resolve, 5))
    expect(list).not.toHaveBeenCalled()
    expect(logs.error.some((line) => line.includes('服务缝校验失败'))).toBe(true)
    plugin.stop()
  })
})

describe('端到端装配（假服务缝全链路）', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('settleDelayMs 后扫描 → 待恢复会话经 sessionController 通道恢复', async () => {
    const events = [
      { seq: 1, type: 'turn/start', data: { turn: 1 } },
      { seq: 2, type: 'user/message', data: { id: 'm', role: 'user', content: [{ type: 'text', text: '跑任务' }], source: { kind: 'user' } }, time: 9 },
      { seq: 3, type: 'assistant/message', data: { id: 'a', role: 'assistant', content: [], source: { kind: 'model' } }, time: 10 },
    ]
    const persistence: DshSessionPersistence = {
      name: 'session-persistence-jsonl',
      list: async () => [{ header: { version: 4, id: 'session-A', createdAt: 1, isSeeded: false }, revision: 'r' }],
      open: async (id: string) => ({
        id,
        header: { version: 4, id, createdAt: 1, isSeeded: false },
        access: 'read' as const,
        read: async () => ({ events: events as never[] }),
        close: async () => undefined,
      }),
    }
    const followup = vi.fn()
    const resolveAgent = vi.fn(async () => ({ agent: { id: 'session-A', status: 'idle' as const, followup } }))
    const { ctx } = fakeCtx({
      registry: { list: () => [] },
      persistence,
      sessionController: { resolveAgent },
    })
    const plugin = new FenixSessionResume(ctx, { enabled: true, settleDelayMs: 10, staggerMs: 0, maxIdleMs: 0 })
    await vi.advanceTimersByTimeAsync(500)
    expect(resolveAgent).toHaveBeenCalledWith('session-A')
    // 缺省消息工厂经动态 import 装配（模块加载不随假计时器推进），轮询等待。
    await vi.waitFor(() => expect(followup).toHaveBeenCalledTimes(1))
    const message = followup.mock.calls[0]![0] as ResumeUserMessage
    expect(message.source).toEqual({ kind: 'user' })
    plugin.stop()
  })
})
