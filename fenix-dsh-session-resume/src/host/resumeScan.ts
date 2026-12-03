/**
 * 启动扫描层：枚举全部会话 → 读日志尾切片 → 逐会话纯规则判定 →
 * 聚合待恢复清单（按最近活跃新→旧排序）+ 每会话一条结构化决策日志。
 *
 * 枚举真相源是 `sessionPersistence.list()`（全量会话快照，天然覆盖全部
 * 工作区的会话与未归组会话；grouper 同款读取通道）；workspaceRegistry 提供
 * 归档名单（archivedSessionIds）。子代理来源会话（header.origin ===
 * 'subagent'）在扫描层结构性跳过：其生命周期由父会话管理，控制器对它
 * 拒绝外部准入（subagent ownership），恢复归属父会话域。
 */
import { evaluateResumeTail } from '../shared/resumeRules.js'
import type {
  DshSessionPersistence,
  DshSessionSnapshot,
  DshWorkspaceRegistry,
  ResumeScanItem,
  ResumeUserMessage,
  SessionId,
} from '../types/seam.js'

/** 日志尾切片窗口（事件行数）：判据只需要回合中段事件与触发用户消息，
 * 1000 行对中断回合形态绰绰有余且读取代价可忽略。 */
export const TAIL_WINDOW_EVENTS = 1000

/** 结构化日志门面（ctx.logger 缺席时由调用方退 console）。 */
export interface ScanLogger {
  info(message: string): void
  warn(message: string): void
}

export interface ResumeScanDeps {
  readonly registry: DshWorkspaceRegistry
  readonly persistence: DshSessionPersistence
  readonly log: ScanLogger
}

export interface ResumeScanResult {
  /** 待恢复清单：按最近活跃新→旧排序（调度层按序错峰消费）。 */
  readonly items: readonly ResumeScanItem[]
  /** 参与判定的会话总数。 */
  readonly evaluated: number
  /** 读取失败被跳过的会话数（已 warn）。 */
  readonly readFailures: number
}

/** 事件行时间戳（epoch ms）缺失时按 0（排序沉底）。 */
function lastActivityOf(events: readonly { seq: number; type: string; time?: number }[]): number {
  for (let i = events.length - 1; i >= 0; i--) {
    const time = events[i]!.time
    if (typeof time === 'number' && Number.isFinite(time) && time > 0) return time
  }
  return 0
}

/** 读单个会话的日志尾切片（打开失败/读失败由调用方捕获后 warn 跳过）。 */
export async function readSessionTail(
  persistence: DshSessionPersistence,
  sessionId: SessionId
): Promise<readonly { seq: number; type: string; data?: Record<string, unknown>; surfaceOp?: string; time?: number }[]> {
  const handle = await persistence.open(sessionId, 'read')
  try {
    // 句柄 read 的 offset/length 语义是「首个逻辑事件 seq + 最多条数」：这里
    // 整读后取尾窗口（事件行小、JSONL 冷读有修订护栏，代价可接受；避免对
    // eventCount 与 seq 基准做第二条对齐猜测路径）。
    const result = await handle.read()
    const events = result.events
    return events.length > TAIL_WINDOW_EVENTS ? events.slice(events.length - TAIL_WINDOW_EVENTS) : events
  } finally {
    await handle.close()
  }
}

/**
 * 单轮启动扫描。
 *
 * 单会话读取失败不中断整轮（warn + 计数）；每会话输出一条结构化决策日志
 * （判据命中或排除原因）。返回按活跃新→旧排序的待恢复清单。
 */
export async function scanPendingResumes(deps: ResumeScanDeps): Promise<ResumeScanResult> {
  const { registry, persistence, log } = deps
  const snapshots = await persistence.list()
  const archivedIds = new Set(registry.archivedSessionIds ?? [])
  const candidates: ResumeScanItem[] = []
  let readFailures = 0
  let evaluated = 0

  for (const snapshot of snapshots as readonly DshSessionSnapshot[]) {
    const header = snapshot.header
    const sessionId = header.id
    if (header.origin === 'subagent') {
      log.info(
        `session-resume: 会话 ${sessionId} 判定=skip 原因=subagent-origin 是否发送恢复=否（子代理会话由父会话域管理）`
      )
      continue
    }
    const archived = archivedIds.has(sessionId)
    let events: readonly { seq: number; type: string; data?: Record<string, unknown>; surfaceOp?: string; time?: number }[]
    try {
      events = await readSessionTail(persistence, sessionId)
    } catch (error) {
      readFailures += 1
      log.warn(
        `session-resume: 会话 ${sessionId} 日志尾读取失败，本轮跳过：${error instanceof Error ? error.message : String(error)}`
      )
      continue
    }
    evaluated += 1
    const verdict = evaluateResumeTail({ events, archived })
    const lastActivityMs = lastActivityOf(events)
    const cwd = header.cwd
    if (verdict.kind === 'resume') {
      log.info(
        `session-resume: 会话 ${sessionId} 判定=resume 判据=${verdict.criteria.join('+')} 活跃=${new Date(lastActivityMs).toISOString()}${cwd === undefined ? '' : ` cwd=${cwd}`}`
      )
      candidates.push({ sessionId, lastActivityMs, ...(cwd === undefined ? {} : { cwd }) })
    } else {
      log.info(
        `session-resume: 会话 ${sessionId} 判定=skip 原因=${verdict.reason} 说明=${verdict.detail} 是否发送恢复=否`
      )
    }
  }

  // 最近活跃新→旧；同刻按会话 id 稳定排序。
  candidates.sort((a, b) => b.lastActivityMs - a.lastActivityMs || (a.sessionId < b.sessionId ? -1 : 1))
  return { items: candidates, evaluated, readFailures }
}

/** 合成续接消息模板（固定短文本、非空；MUST NOT 重放/改写用户原文，MUST NOT 依会话内容生成）。 */
export const RESUME_MESSAGE_TEXT = '继续'

/**
 * 缺省消息工厂：dsh-llm `createUserMessage`（控制器 prompt 同款构造，
 * `content [{type:'text'}] + source {kind:'user'}`）。
 *
 * 动态 import：`@deepseek-ai/dsh-llm` 在构建产物中保持 external（宿主
 * node_modules 解析），插件体加载路径不静态依赖它；测试经注入工厂替身，
 * 不触达此实现。
 */
export async function createDefaultResumeMessage(): Promise<ResumeUserMessage> {
  // 非字面量说明符：阻断 tsc 对真实 dsh-llm 类型图的静态加载（其类型链会把
  // 真实 cordis Context 拖进编译并与本插件的 ambient 声明合并——grouper 先例
  // 对 dsh 包零静态导入同理）；运行时由宿主 node_modules 解析。
  const specifier = '@deepseek-ai/dsh-llm'
  const dshLlm = (await import(specifier)) as {
    createUserMessage(input: {
      content: readonly { readonly type: 'text'; readonly text: string }[]
      source: { readonly kind: 'user' }
    }): unknown
  }
  return dshLlm.createUserMessage({
    content: [{ type: 'text', text: RESUME_MESSAGE_TEXT }],
    source: { kind: 'user' },
  }) as ResumeUserMessage
}
