/**
 * 会话自动恢复——纯识别规则层（零 IO、零 dsh 依赖，tests/resumeRules.test.ts 直测）。
 *
 * 输入：单个会话的事件日志尾切片（+ 归档标记），输出：待恢复判定（命中判据）
 * 或排除判定（带结构化原因）。规则白名单化：只恢复尾部明确命中三判据的会话，
 * 其余一律跳过并记原因；新增门控类型默认落在「跳过」侧（design 风险条款）。
 *
 * 判据（spec add-session-auto-resume「中断会话识别」）：
 *   1. turn-interrupted   回合中断：末尾无干净 turn/end（开放回合），且存在
 *      已受理用户工作（source.kind === 'user' 的 user/message 事件）；
 *   2. continuable-failure 可继续失败收尾：最后一个 turn/end 以 error 结束
 *      且错误码 ∈ 可继续集合（与 dsh-llm 重试域的可继续失败集一致）；
 *   3. queued-user-message 存在未消费的排队用户消息（agent/inbox/spliced
 *      投影折叠后 next-turn/next-step 仍有 source.kind === 'user' 的消息）；
 *   4. shutdown-interrupted 停机打断的回合收尾：最后一个 turn/end 为
 *      {kind:'aborted', reason:{kind:'disposed'}}（优雅停机）或 {kind:'interrupted'}
 *      （崩溃恢复合成）——harness 自己关闭了运行中的回合，不是用户停止。
 *      实证：真实重启/崩溃只会产生这两种收尾，判据 1 的「开放回合」形态在
 *      重启后并不存在，没有本判据插件对真实重启零恢复。
 *
 * 排除（MUST NOT 恢复，各带原因）：
 *   - archived             已归档会话；
 *   - pending-approval-gate 末尾处于等待用户裁决状态（权限审批等挂起门：
 *     durable 的 approval/asked 无配对 approval/decided）——自动恢复等于
 *     代替用户做决定，MUST 留给人工处理；
 *   - no-user-work         开放回合但无已受理用户工作（无人工输入可续）；
 *   - clean-idle           干净空闲（末尾为非可继续失败的 turn/end 且无排队
 *     用户消息）。
 *
 * 挂起门判定优先于判据 1：审批对的 turn 包裹语义（dsh-user-approval 要求
 * asked/decided 必在开放回合内）意味着挂起门形态上是「开放回合 + user 工作」，
 * 若不先行排除会被判据 1 误命中。
 */

/** 会话事件行被消费面（结构子集；与 src/types/seam.ts 的 DshSessionEvent 对齐）。 */
export interface ResumeSessionEvent {
  readonly seq: number
  readonly type: string
  readonly data?: Record<string, unknown>
}

/** 可继续失败码集合（dsh-llm 重试域；STREAM_CLOSED 见 LLM_FAILURE_CODES）。 */
export const CONTINUABLE_ERROR_CODES: ReadonlySet<string> = new Set([
  'RATE_LIMIT',
  'SERVER',
  'TIMEOUT',
  'TRANSPORT',
  'EMPTY_RESPONSE',
  'STREAM_CLOSED',
])

/** 命中的判据类别。 */
export type ResumeCriterion =
  | 'turn-interrupted'
  | 'continuable-failure'
  | 'queued-user-message'
  | 'shutdown-interrupted'

/** 排除原因（结构化，进决策日志）。 */
export type SkipReason = 'archived' | 'pending-approval-gate' | 'no-user-work' | 'clean-idle'

/** 单会话判定结果。 */
export type ResumeVerdict =
  | { readonly kind: 'resume'; readonly criteria: readonly ResumeCriterion[]; readonly detail: string }
  | { readonly kind: 'skip'; readonly reason: SkipReason; readonly detail: string }

/** evaluateResumeTail 的输入。 */
export interface ResumeTailInput {
  /** 事件日志尾切片（scan 层保证覆盖中断回合的中段事件与触发用户消息）。 */
  readonly events: readonly ResumeSessionEvent[]
  /** 会话是否已归档（workspaceRegistry.archivedSessionIds 命中）。 */
  readonly archived?: boolean
}

/** 读取事件的 data（缺省空对象，防御日志形态漂移）。 */
function dataOf(event: ResumeSessionEvent): Record<string, unknown> {
  return event.data !== null && typeof event.data === 'object' ? event.data : {}
}

/** 是否存在已受理用户工作：source.kind === 'user' 的 user/message 事件。 */
export function hasAcceptedUserWork(events: readonly ResumeSessionEvent[]): boolean {
  for (const event of events) {
    if (event.type !== 'user/message') continue
    const source = dataOf(event).source
    if (source !== null && typeof source === 'object' && (source as Record<string, unknown>).kind === 'user') {
      return true
    }
  }
  return false
}

/** 末尾回合是否开放：最后一个 turn/start 晚于最后一个 turn/end。 */
export function isTurnOpen(events: readonly ResumeSessionEvent[]): boolean {
  let lastStart = -1
  let lastEnd = -1
  for (let i = 0; i < events.length; i++) {
    const type = events[i]!.type
    if (type === 'turn/start') lastStart = i
    else if (type === 'turn/end') lastEnd = i
  }
  return lastStart >= 0 && lastStart > lastEnd
}

/** 最后一个 turn/end 事件（无则 undefined）。 */
export function lastTurnEnd(events: readonly ResumeSessionEvent[]): ResumeSessionEvent | undefined {
  for (let i = events.length - 1; i >= 0; i--) {
    if (events[i]!.type === 'turn/end') return events[i]
  }
  return undefined
}

/** turn/end 是否以可继续失败收尾：reason.kind === 'error' 且 code ∈ 可继续集合。 */
export function isContinuableFailure(turnEnd: ResumeSessionEvent): boolean {
  const reason = dataOf(turnEnd).reason
  if (reason === null || typeof reason !== 'object') return false
  const record = reason as Record<string, unknown>
  if (record.kind !== 'error') return false
  const error = record.error
  if (error === null || typeof error !== 'object') return false
  const code = (error as Record<string, unknown>).code
  return typeof code === 'string' && CONTINUABLE_ERROR_CODES.has(code)
}

/**
 * turn/end 是否为「停机打断」的收尾——harness 自己把运行中的回合关掉了，
 * 不是用户的本意停止，工作没做完：
 *   - `{kind:'aborted', reason:{kind:'disposed'}}`：优雅停机。dsh-agent-loop 在
 *     发起方 scope 释放时 `cancel({ kind: 'disposed' }, { keepInbox: true })`
 *     ——inbox 特意保留，语义就是「可续」；
 *   - `{kind:'interrupted'}`：崩溃恢复。进程被硬杀后日志停在开放回合，
 *     dsh-session 打开时经 interruptedTurnClosers 合成此收尾。
 * 用户自己点停止走 `{kind:'aborted', reason:{kind:'user'}}`，MUST NOT 命中。
 *
 * 实证（2026-12-17 dsh web 重启）：两条路径都把回合"关闭"成非 error 收尾，
 * 判据 1（开放回合）在真实重启下永不命中——没有本判据，插件对真实重启零恢复。
 */
export function isShutdownInterruption(turnEnd: ResumeSessionEvent): boolean {
  const reason = dataOf(turnEnd).reason
  if (reason === null || typeof reason !== 'object') return false
  const record = reason as Record<string, unknown>
  if (record.kind === 'interrupted') return true
  if (record.kind !== 'aborted') return false
  const sub = record.reason
  return sub !== null && typeof sub === 'object' && (sub as Record<string, unknown>).kind === 'disposed'
}

/**
 * 存在未消费的排队用户消息：折叠 agent/inbox/spliced 事件得到重启时刻的
 * inbox 投影，next-turn/next-step 仍有 source.kind === 'user' 的消息。
 */
export function hasQueuedUserMessage(events: readonly ResumeSessionEvent[]): boolean {
  const queues: Record<string, unknown[]> = { 'next-turn': [], 'next-step': [] }
  for (const event of events) {
    if (event.type !== 'agent/inbox/spliced') continue
    const data = dataOf(event)
    const target = data.target
    if (typeof target !== 'string' || !(target in queues)) continue
    const list = queues[target]!
    const start = typeof data.start === 'number' && data.start >= 0 ? Math.min(data.start, list.length) : list.length
    const removedCount =
      typeof data.removedCount === 'number' && data.removedCount >= 0 ? Math.min(data.removedCount, list.length - start) : 0
    const inserted = Array.isArray(data.inserted) ? data.inserted : []
    queues[target] = [...list.slice(0, start), ...inserted, ...list.slice(start + removedCount)]
  }
  for (const message of [...queues['next-turn']!, ...queues['next-step']!]) {
    if (message === null || typeof message !== 'object') continue
    const source = (message as Record<string, unknown>).source
    if (source !== null && typeof source === 'object' && (source as Record<string, unknown>).kind === 'user') {
      return true
    }
  }
  return false
}

/** 末尾是否存在未决审批（挂起门）：asked 的 id 无配对 decided。 */
export function hasPendingApprovalGate(events: readonly ResumeSessionEvent[]): boolean {
  const asked = new Set<string>()
  const decided = new Set<string>()
  for (const event of events) {
    const id = dataOf(event).id
    if (event.type === 'approval/asked' && typeof id === 'string') asked.add(id)
    else if (event.type === 'approval/decided' && typeof id === 'string') decided.add(id)
  }
  for (const id of asked) if (!decided.has(id)) return true
  return false
}

/**
 * 单会话待恢复判定（纯函数）。
 *
 * 事件切片为空（无日志/读失败）→ skip no-user-work（无可判定工作）。
 */
export function evaluateResumeTail(input: ResumeTailInput): ResumeVerdict {
  const events = input.events
  if (input.archived === true) {
    return { kind: 'skip', reason: 'archived', detail: '会话已归档' }
  }
  if (hasPendingApprovalGate(events)) {
    return {
      kind: 'skip',
      reason: 'pending-approval-gate',
      detail: '末尾处于等待用户裁决状态（未决审批/权限挂起门），自动恢复等于代替用户做决定',
    }
  }
  const criteria: ResumeCriterion[] = []
  if (hasQueuedUserMessage(events)) criteria.push('queued-user-message')
  const turnOpen = isTurnOpen(events)
  if (turnOpen) {
    if (hasAcceptedUserWork(events)) criteria.push('turn-interrupted')
  } else {
    const turnEnd = lastTurnEnd(events)
    if (turnEnd !== undefined) {
      if (isContinuableFailure(turnEnd)) criteria.push('continuable-failure')
      if (isShutdownInterruption(turnEnd)) criteria.push('shutdown-interrupted')
    }
  }
  if (criteria.length > 0) {
    return { kind: 'resume', criteria, detail: `命中判据：${criteria.join(' + ')}` }
  }
  if (turnOpen) {
    return {
      kind: 'skip',
      reason: 'no-user-work',
      detail: '末尾为开放回合但无已受理用户工作（无人工输入可续）',
    }
  }
  const turnEnd = lastTurnEnd(events)
  if (turnEnd === undefined) {
    return { kind: 'skip', reason: 'no-user-work', detail: '日志尾无可判定的已受理用户工作（判据未命中）' }
  }
  return {
    kind: 'skip',
    reason: 'clean-idle',
    detail: '末尾为干净 turn/end（非可继续失败）且无排队用户消息',
  }
}
