/**
 * 纯识别规则全分支覆盖（spec add-session-auto-resume「中断会话识别」各
 * Scenario 的纯函数分支）：三判据命中、四类排除、挂起门优先级、排队消息
 * 投影折叠、可继续失败码集合。
 */
import { describe, expect, it } from 'vitest'
import {
  CONTINUABLE_ERROR_CODES,
  evaluateResumeTail,
  hasAcceptedUserWork,
  hasPendingApprovalGate,
  hasQueuedUserMessage,
  isContinuableFailure,
  isShutdownInterruption,
  isTurnOpen,
  lastTurnEnd,
} from '../src/shared/resumeRules.js'
import type { ResumeSessionEvent } from '../src/shared/resumeRules.js'

let seqCounter = 0
/** 构造事件行（seq 自增；data 缺省空对象）。 */
function ev(type: string, data: Record<string, unknown> = {}, time?: number): ResumeSessionEvent {
  seqCounter += 1
  return { seq: seqCounter, type, data, ...(time === undefined ? {} : { time }) }
}

/** 一条真实用户消息事件（source.kind === 'user'）。 */
function userMessage(text = '帮我跑个过夜任务'): ResumeSessionEvent {
  return ev('user/message', {
    id: `msg-${seqCounter}`,
    role: 'user',
    content: [{ type: 'text', text }],
    source: { kind: 'user' },
  }, 1_700_000_000_000 + seqCounter)
}

/** 一条 assistant 流式产物事件（回合中段形态）。 */
function assistantMessage(): ResumeSessionEvent {
  return ev('assistant/message', {
    id: `msg-${seqCounter}`,
    role: 'assistant',
    content: [{ type: 'text', text: '正在执行…' }],
    source: { kind: 'model', provider: 'bigmodel-cn' },
  })
}

/** turn/end 事件（reason 按 dsh-agent-loop 发射形态）。 */
function turnEnd(reason: Record<string, unknown>): ResumeSessionEvent {
  return ev('turn/end', { turn: 7, reason })
}

/** 排队用户消息的 inbox splice 事件（followup 持久化形态）。 */
function inboxSplice(target: 'next-turn' | 'next-step', inserted: unknown[], start = 0, removedCount?: number): ResumeSessionEvent {
  return ev('agent/inbox/spliced', {
    target,
    start,
    ...(removedCount === undefined ? {} : { removedCount }),
    inserted,
  })
}

const queuedUser = (text = '排队中的追问') => ({
  id: `msg-${seqCounter}`,
  role: 'user',
  content: [{ type: 'text', text }],
  source: { kind: 'user' },
})

describe('判据 1：回合中断（开放回合 + 已受理用户工作）', () => {
  it('模型流式输出中途进程被杀 → 识别为待恢复', () => {
    const events = [
      ev('turn/start', { turn: 7 }),
      userMessage(),
      assistantMessage(),
      ev('tool/call', { callId: 'c1', toolName: 'bash' }),
    ]
    const verdict = evaluateResumeTail({ events })
    expect(verdict.kind).toBe('resume')
    if (verdict.kind === 'resume') {
      expect(verdict.criteria).toContain('turn-interrupted')
      expect(verdict.criteria).not.toContain('continuable-failure')
    }
  })

  it('isTurnOpen：turn/start 晚于 turn/end → 开放；干净收尾 → 封闭', () => {
    expect(isTurnOpen([ev('turn/start', { turn: 1 }), ev('turn/end', { turn: 1, reason: { kind: 'completed' } })])).toBe(false)
    expect(isTurnOpen([ev('turn/start', { turn: 1 }), ev('turn/end', { turn: 1, reason: { kind: 'completed' } }), ev('turn/start', { turn: 2 })])).toBe(true)
    expect(isTurnOpen([userMessage()])).toBe(false)
  })

  it('开放回合但无用户工作（seeded/系统会话）→ skip no-user-work', () => {
    const events = [ev('system/message', { message: { id: 's1' } }), ev('turn/start', { turn: 1 }), assistantMessage()]
    const verdict = evaluateResumeTail({ events })
    expect(verdict).toMatchObject({ kind: 'skip', reason: 'no-user-work' })
  })

  it('hasAcceptedUserWork：schedule/runtime-context 来源不计入用户工作', () => {
    const scheduleMsg = ev('user/message', { id: 'm', role: 'user', content: [{ type: 'text', text: '提醒' }], source: { kind: 'schedule' } })
    const runtimeMsg = ev('user/message', { id: 'm2', role: 'user', content: [{ type: 'text', text: 'ctx' }], source: { kind: 'runtime-context' } })
    expect(hasAcceptedUserWork([scheduleMsg, runtimeMsg])).toBe(false)
    expect(hasAcceptedUserWork([scheduleMsg, userMessage()])).toBe(true)
  })
})

describe('判据 2：可继续失败收尾', () => {
  it.each([...CONTINUABLE_ERROR_CODES])('turn/end error code=%s → 识别为待恢复', (code) => {
    const events = [
      ev('turn/start', { turn: 3 }),
      userMessage(),
      turnEnd({ kind: 'error', error: { message: 'provider failure', code } }),
    ]
    const verdict = evaluateResumeTail({ events })
    expect(verdict.kind).toBe('resume')
    if (verdict.kind === 'resume') expect(verdict.criteria).toEqual(['continuable-failure'])
  })

  it('spec Scenario：最后 turn/end reason=error code=RATE_LIMIT → 待恢复', () => {
    const verdict = evaluateResumeTail({
      events: [userMessage(), turnEnd({ kind: 'error', error: { code: 'RATE_LIMIT' } })],
    })
    expect(verdict.kind).toBe('resume')
  })

  it.each([
    [{ kind: 'completed' }, 'completed'],
    [{ kind: 'blocked' }, 'blocked'],
    [{ kind: 'aborted', reason: { kind: 'user' } }, 'aborted'],
    [{ kind: 'error', error: { code: 'UNKNOWN' } }, '非可继续错误'],
    [{ kind: 'error', error: { code: 'QUOTA' } }, '配额错误'],
    [{ kind: 'error' }, '缺 error 载荷'],
    [undefined, '缺 reason'],
  ] as Array<[Record<string, unknown> | undefined, string]>)(
    'turn/end reason=%j（%s）→ 非可继续，skip clean-idle',
    (reason) => {
      const events = [userMessage(), turnEnd(reason ?? {})]
      const verdict = evaluateResumeTail({ events })
      expect(verdict).toMatchObject({ kind: 'skip', reason: 'clean-idle' })
    }
  )

  it('isContinuableFailure 只认 {kind:error, error.code∈集合}', () => {
    expect(isContinuableFailure(turnEnd({ kind: 'error', error: { code: 'STREAM_CLOSED' } }))).toBe(true)
    expect(isContinuableFailure(turnEnd({ kind: 'completed' }))).toBe(false)
    expect(isContinuableFailure(ev('turn/end', {}))).toBe(false)
  })

  it('开放回合优先于判据 2：中断回合里更早的 error turn/end 不触发判据 2', () => {
    const events = [
      ev('turn/start', { turn: 1 }),
      userMessage(),
      turnEnd({ kind: 'error', error: { code: 'RATE_LIMIT' } }),
      ev('turn/start', { turn: 2 }),
      assistantMessage(),
    ]
    const verdict = evaluateResumeTail({ events })
    expect(verdict.kind).toBe('resume')
    if (verdict.kind === 'resume') expect(verdict.criteria).toEqual(['turn-interrupted'])
  })
})

describe('判据 3：未消费排队用户消息', () => {
  it('next-turn 中的排队用户消息 → 识别为待恢复', () => {
    const events = [userMessage(), turnEnd({ kind: 'completed' }), inboxSplice('next-turn', [queuedUser()])]
    const verdict = evaluateResumeTail({ events })
    expect(verdict.kind).toBe('resume')
    if (verdict.kind === 'resume') expect(verdict.criteria).toEqual(['queued-user-message'])
  })

  it('next-step（steer）中的排队用户消息同样命中', () => {
    const events = [inboxSplice('next-step', [queuedUser()])]
    expect(hasQueuedUserMessage(events)).toBe(true)
  })

  it('排队消息被消费（splice removed）后不再命中', () => {
    const message = queuedUser()
    const events = [
      inboxSplice('next-turn', [message]),
      inboxSplice('next-turn', [], 0, 1),
    ]
    expect(hasQueuedUserMessage(events)).toBe(false)
  })

  it('schedule 来源的排队消息不命中（用户消息才算）', () => {
    const events = [inboxSplice('next-turn', [{ id: 'm', role: 'user', content: [{ type: 'text', text: '提醒' }], source: { kind: 'schedule' } }])]
    expect(hasQueuedUserMessage(events)).toBe(false)
  })

  it('空队列形态漂移（非数组 inserted / 未知 target）不抛错不命中', () => {
    const events = [
      ev('agent/inbox/spliced', { target: 'unknown', inserted: [queuedUser()] }),
      ev('agent/inbox/spliced', { target: 'next-turn', inserted: 'garbage' }),
    ]
    expect(hasQueuedUserMessage(events)).toBe(false)
  })
})

describe('判据 4：停机打断的回合收尾（真实重启/崩溃的唯一形态）', () => {
  // 实证（2026-12-17 dsh web 重启）：优雅停机经 dsh-agent-loop
  // `cancel({ kind: 'disposed' }, { keepInbox: true })` 把运行中回合收尾为
  // turn/end {kind:'aborted', reason:{kind:'disposed'}}；进程被硬杀后 dsh-session
  // 打开日志时经 interruptedTurnClosers 合成 turn/end {kind:'interrupted'}。
  // 两条路径都把回合"关闭"成非 error 收尾——原判据 1（开放回合）在真实重启下
  // 永不命中，会话被判 clean-idle 跳过。这不是用户的本意停止，MUST 识别为待恢复。

  it('spec 实证：优雅停机收尾 aborted/disposed → 待恢复（判据 shutdown-interrupted）', () => {
    const events = [
      userMessage(),
      ev('turn/start', { turn: 7 }),
      assistantMessage(),
      turnEnd({ kind: 'aborted', reason: { kind: 'disposed' } }),
    ]
    expect(evaluateResumeTail({ events })).toMatchObject({ kind: 'resume', criteria: ['shutdown-interrupted'] })
  })

  it('崩溃恢复合成收尾 interrupted → 待恢复', () => {
    const events = [userMessage(), ev('turn/start', { turn: 7 }), assistantMessage(), turnEnd({ kind: 'interrupted' })]
    expect(evaluateResumeTail({ events })).toMatchObject({ kind: 'resume', criteria: ['shutdown-interrupted'] })
  })

  it('用户自己点停止 aborted/user 仍排除（clean-idle，不代替用户决定）', () => {
    const events = [userMessage(), ev('turn/start', { turn: 7 }), turnEnd({ kind: 'aborted', reason: { kind: 'user' } })]
    expect(evaluateResumeTail({ events })).toMatchObject({ kind: 'skip', reason: 'clean-idle' })
  })

  it('isShutdownInterruption 只认 aborted/disposed 与 interrupted；其它子因/completed/缺 reason 为假', () => {
    expect(isShutdownInterruption(turnEnd({ kind: 'aborted', reason: { kind: 'disposed' } }))).toBe(true)
    expect(isShutdownInterruption(turnEnd({ kind: 'interrupted' }))).toBe(true)
    expect(isShutdownInterruption(turnEnd({ kind: 'aborted', reason: { kind: 'user' } }))).toBe(false)
    expect(isShutdownInterruption(turnEnd({ kind: 'aborted', reason: { kind: 'system' } }))).toBe(false)
    expect(isShutdownInterruption(turnEnd({ kind: 'aborted' }))).toBe(false)
    expect(isShutdownInterruption(turnEnd({ kind: 'completed' }))).toBe(false)
    expect(isShutdownInterruption(turnEnd({}))).toBe(false)
  })

  it('停机打断 + 未消费排队用户消息 → 两判据并存', () => {
    const events = [
      userMessage(),
      ev('turn/start', { turn: 7 }),
      turnEnd({ kind: 'interrupted' }),
      inboxSplice('next-turn', [{ source: { kind: 'user' }, content: [] }]),
    ]
    expect(evaluateResumeTail({ events })).toMatchObject({ kind: 'resume', criteria: ['queued-user-message', 'shutdown-interrupted'] })
  })
})

describe('排除：挂起门 / 已归档 / 干净空闲 / 无工作', () => {
  it('spec Scenario：待审批权限请求挂起 → skip pending-approval-gate', () => {
    const events = [
      ev('turn/start', { turn: 5 }),
      userMessage(),
      ev('approval/asked', { id: 'apr-1', toolName: 'bash' }),
    ]
    const verdict = evaluateResumeTail({ events })
    expect(verdict).toMatchObject({ kind: 'skip', reason: 'pending-approval-gate' })
  })

  it('挂起门优先于判据 1（审批对必在开放回合内，防误恢复）', () => {
    const events = [
      ev('turn/start', { turn: 5 }),
      userMessage(),
      ev('approval/asked', { id: 'apr-1', toolName: 'bash' }),
      ev('assistant/message', { id: 'a1' }),
    ]
    const verdict = evaluateResumeTail({ events })
    expect(verdict).toMatchObject({ kind: 'skip', reason: 'pending-approval-gate' })
  })

  it('审批已决（asked + decided 配对）→ 不再是挂起门', () => {
    const events = [
      ev('approval/asked', { id: 'apr-1', toolName: 'bash' }),
      ev('approval/decided', { id: 'apr-1', outcome: 'approved' }),
      ev('turn/end', { turn: 5, reason: { kind: 'completed' } }),
    ]
    expect(hasPendingApprovalGate(events)).toBe(false)
    expect(evaluateResumeTail({ events })).toMatchObject({ kind: 'skip', reason: 'clean-idle' })
  })

  it('spec Scenario：干净 turn/end 且无排队消息 → 不在待恢复集合', () => {
    const verdict = evaluateResumeTail({
      events: [userMessage(), assistantMessage(), turnEnd({ kind: 'completed' })],
    })
    expect(verdict).toMatchObject({ kind: 'skip', reason: 'clean-idle' })
  })

  it('archived=true 优先于一切判据', () => {
    const events = [ev('turn/start', { turn: 1 }), userMessage(), assistantMessage()]
    const verdict = evaluateResumeTail({ events, archived: true })
    expect(verdict).toMatchObject({ kind: 'skip', reason: 'archived' })
  })

  it('空日志尾（读失败/无日志）→ skip no-user-work', () => {
    expect(evaluateResumeTail({ events: [] })).toMatchObject({ kind: 'skip', reason: 'no-user-work' })
  })

  it('lastTurnEnd 取最后一个 turn/end', () => {
    const first = turnEnd({ kind: 'completed' })
    const second = turnEnd({ kind: 'error', error: { code: 'RATE_LIMIT' } })
    expect(lastTurnEnd([first, ev('turn/start', { turn: 2 }), second])).toBe(second)
    expect(lastTurnEnd([userMessage()])).toBeUndefined()
  })
})

describe('多判据并存', () => {
  it('开放回合 + 排队消息 → 两判据同时命中', () => {
    const events = [
      ev('turn/start', { turn: 9 }),
      userMessage(),
      assistantMessage(),
      inboxSplice('next-turn', [queuedUser()]),
    ]
    const verdict = evaluateResumeTail({ events })
    expect(verdict.kind).toBe('resume')
    if (verdict.kind === 'resume') {
      expect(verdict.criteria).toContain('turn-interrupted')
      expect(verdict.criteria).toContain('queued-user-message')
    }
  })
})
