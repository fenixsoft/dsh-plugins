/**
 * 服务缝结构类型面（运行时鸭子类型消费；真相源探针结论见 dsh-runtime.d.ts）。
 */

/** 会话 id（安装包为品牌字符串；此处按字符串消费）。 */
export type SessionId = string

/** 会话持久化 header 的被消费面（安装包 SessionHeader 结构子集）。 */
export interface DshSessionHeader {
  readonly version: number
  readonly id: SessionId
  readonly createdAt: number
  readonly cwd?: string
  readonly isSeeded: boolean
  /** 子代理来源会话（扫描层结构性跳过）。 */
  readonly origin?: 'subagent'
}

/** 会话事件行被消费面：`{ seq, time, type, data, surfaceOp? }`。 */
export interface DshSessionEvent {
  readonly seq: number
  readonly time?: number
  readonly type: string
  readonly data?: Record<string, unknown>
  readonly surfaceOp?: string
}

/** stat/list 快照的被消费面。 */
export interface DshSessionSnapshot {
  readonly header: DshSessionHeader
  readonly revision: string
  readonly eventCount?: number
  readonly sizeBytes?: number
}

/** 会话句柄被消费面（本插件只读尾部切片）。 */
export interface DshSessionHandle {
  readonly id: SessionId
  readonly header: DshSessionHeader
  readonly access: 'read' | 'write'
  /** 首个逻辑事件 seq 起、最多 length 条；物理损坏尾帧永不返回。 */
  read(offset?: number, length?: number): Promise<{ events: readonly DshSessionEvent[] }>
  close(): Promise<void>
}

/** `ctx.sessionPersistence` 服务缝的被消费面。 */
export interface DshSessionPersistence {
  /** 后端标签：JSONL 后端实例为 'session-persistence-jsonl'。 */
  readonly name?: string
  list(options?: { signal?: AbortSignal }): Promise<readonly DshSessionSnapshot[]>
  open(id: SessionId, access: 'read' | 'write', options?: { signal?: AbortSignal }): Promise<DshSessionHandle>
}

/** `ctx.workspaceRegistry` 服务缝的被消费面。 */
export interface DshWorkspaceRegistry {
  list(): unknown[]
  /** 已归档会话 id 数组（dsh-schedule 同款消费）。 */
  readonly archivedSessionIds?: readonly SessionId[]
}

/** 合成续接消息的被消费面（dsh-llm createUserMessage 产物形态子集）。 */
export interface ResumeUserMessage {
  readonly id: string
  readonly role: 'user'
  readonly content: readonly { readonly type: string; readonly text?: string }[]
  readonly source: { readonly kind: 'user' }
}

/** Agent 被消费面（dsh-agent runtime-types 子集）。 */
export interface ResumeAgent {
  readonly id: SessionId
  /** 'idle' | 'running'（agent-loop setPhase/status 推导）。 */
  readonly status: 'idle' | 'running'
  followup(message: ResumeUserMessage): void
}

/** `sessionController.resolveAgent` 结果的被消费面（`{ agent } | { error }` 判别联合）。 */
export type AgentResolution =
  | { readonly agent: ResumeAgent }
  | { readonly error: unknown }

/** `ctx.sessionController` 服务缝的被消费面（控制器 prompt 同款入口）。 */
export interface DshSessionController {
  resolveAgent(sessionId: SessionId): Promise<AgentResolution>
}

/**
 * `ctx.agents` 服务缝的被消费面（前台活跃判定源）。
 *
 * 真相源：dsh-api-session-controller `lib/index.js:1013`（updateQueue 的
 * `ctx.agents.get(sessionId)` 同款消费）；该服务在 sessionController 的
 * static inject 名单内（同文件 3846-3860 行），dsh web 宿主确定存在。
 * 冷会话返回 undefined（不拉起）——live 状态查询零副作用。
 */
export interface DshAgentsService {
  get(sessionId: SessionId): { readonly status: ResumeAgent['status'] } | undefined
}

/** 扫描行：一次启动扫描中单个会话的待恢复判定产物（resumeScan 输出）。 */
export interface ResumeScanItem {
  readonly sessionId: SessionId
  /** 会话最近事件的时间戳（epoch ms；不可判定时为 0，排序沉底）。 */
  readonly lastActivityMs: number
  /** header.cwd（恢复通道不需要，仅进决策日志便于排障）。 */
  readonly cwd?: string
}
