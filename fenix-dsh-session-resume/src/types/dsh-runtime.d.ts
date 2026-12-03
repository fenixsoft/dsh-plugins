/**
 * dsh 运行时类型缝（ambient declarations + 探针结论注释）。
 *
 * 真相源：本机安装包 `/usr/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/`
 * 下 `dsh-session-persistence`、`dsh-session`、`dsh-api-session-controller`、
 * `dsh-agent`、`dsh-llm`、`dsh-schedule`、`dsh-workspace` 的 `lib/` 与
 * `lib/types/*.d.ts`（0.2.0-rc.2，探针日期 2026-12-03）。
 *
 * 本插件对这些包零类型导入（构建产物无任何 dsh 包静态引用；两处例外均为
 * 运行时 external、宿主解析：index.ts 的 cordis `Service` 基类、resume.ts 的
 * dsh-llm `createUserMessage` 消息工厂），运行时经 `ctx.<service>` 服务缝
 * 鸭子类型消费；结构类型面见 `src/types/seam.ts`。
 *
 * ── 探针结论（识别判据与恢复通道相关的事实） ─────────────────────
 *
 * 1. 会话事件日志（识别判据的真相源）
 *    - 事件行结构 `{ seq, time, type, data, surfaceOp? }`；type 取值闭集由
 *      dsh-session `lib/index.js` 的事件类型集合定义，与本判据相关的：
 *      `turn/start` / `turn/end` / `step/start` / `step/end` /
 *      `user/message` / `assistant/message` / `tool/call` / `tool/result` /
 *      `agent/inbox/spliced` / `approval/asked` / `approval/decided` /
 *      `llm/retry` 等。
 *    - `turn/end` 载荷 `data: { turn, reason }`，reason 四态
 *      （dsh-agent-loop lib/index.js:810-837 发射点）：
 *      `{ kind: 'completed' }`（干净收尾）/ `{ kind: 'blocked' }` /
 *      `{ kind: 'aborted', reason }`（取消）/
 *      `{ kind: 'error', error: { message, code } }`——code 为 dsh-llm
 *      失败码（RATE_LIMIT / SERVER / TIMEOUT / TRANSPORT / EMPTY_RESPONSE /
 *      STREAM_CLOSED 等，`dsh-llm/lib/types/error.js` LLM_FAILURE_CODES，
 *      带 retryChoice 标记的即「可继续失败」集合）。
 *    - 进程被杀的中断形态：日志末尾停留在回合中段事件（模型调用/工具调用/
 *      流式片段），无 `turn/end`；dsh-session `openTurnClosers` 的崩溃恢复
 *      正是以「无干净 turn/end」识别开放回合。
 *    - 排队消息：`agent/inbox/spliced` 事件是 inbox 投影的唯一输入
 *      （dsh-agent-loop lib/index.js:25-46 投影定义），载荷
 *      `{ target: 'next-turn'|'next-step', start, removedCount?, inserted: [message] }`；
 *      折叠全部 splice 事件即得重启时刻的未消费队列状态。followup 在队列时
 *      即持久化（发送方 `sessions.flush` 确认），消费在回合 claim 时发生。
 *    - 挂起门：`approval/asked` + `approval/decided` 是审计对
 *      （dsh-user-approval lib/index.js:157-165；asked 载荷
 *      `{ id, toolName, callId?, reason? }`）；末尾 asked 无对应 decided
 *      即「等待用户裁决」，自动恢复等于代替用户做决定，MUST 跳过。
 *    - `user/message` 载荷即 UserMessage（`{ id, role: 'user', content, source }`，
 *      surfaceOp: 'append'）；`source.kind === 'user'` 才是真实用户受理工作
 *      （'schedule' / 'runtime-context' / 'retry' 等其它来源不计）。
 *
 * 2. Agent 解析与消息准入（恢复通道；dsh-schedule 官方先例）
 *    - `ctx.sessionController`（dsh-api-session-controller，服务名
 *      'sessionController'）公开 `resolveAgent(sessionId)` →
 *      `{ agent } | { error }`：冷 Agent 由既有 resume 机制按需拉起（并发
 *      resume 去重），控制器 Remote prompt 的第一行就是同一个入口
 *      （dsh-api-session-controller lib/index.js:890）。
 *    - 官方 dsh-schedule 插件的同款消费姿势（lib/index.js:2117-2127）：
 *      `ctx.inject(['sessionController'], (webCtx) => { …
 *        webCtx.sessionController.resolveAgent(sessionId) … })`。
 *    - Agent 消息准入：`agent.followup(userMessage)`（dsh-agent
 *      runtime-types.d.ts:220）；消息经 dsh-llm `createUserMessage
 *      ({ content: [{ type: 'text', text }], source })` 构造——控制器
 *      prompt 的最终动作正是 `createUserMessage(...) + agent.followup(...)`
 *      （lib/index.js:884-889），本插件走同一条通道，只是不经对固定模板
 *      文本无意义的 Remote 校验层（非空校验/图片模态/文件回执）。
 *    - `agent.status`：'idle' | 'running'（dsh-agent-loop lib/index.js:568）；
 *      发送前校验非 running 态（前台活跃会话跳过）。
 *    - `ctx.agents` 服务（前台活跃判定源；0.2.2-rc.5 探针补记，2026-12-03
 *      验证轮 BUG-01）：sessionController 的 static inject 含 'agents'
 *      （dsh-api-session-controller lib/index.js:3846-3860），dsh web 宿主
 *      确定存在该 cordis 服务；消费形态 `agents.get(sessionId)` → live
 *      Agent | undefined（同文件 lib/index.js:1013 updateQueue 同款），冷
 *      会话返回 undefined 不拉起。插件侧 MUST 经 `ctx.inject(['agents'])`
 *      在作用域内解析并捕获普通引用（bindLiveAgents）——调度器回调链
 *      （setTimeout）无 inject 作用域，届时解引用 `ctx.agents` 必抛
 *      cannot get property "agents" without inject → 宿主 fatal load
 *      failure（BUG-01 实证：isActiveImpl 闭包在 Timeout._onTimeout 里读
 *      ctx.agents，8 场景连锁失败根因）。
 *    - 已归档会话：`ctx.workspaceRegistry.archivedSessionIds` 数组
 *      （dsh-schedule lib/index.js:1340-1342 同款消费）。
 *
 * 3. `ctx.sessionPersistence`（对齐 fenix-dsh-session-grouper 探针结论）
 *    - `list()` → 全量会话快照 `[{ header, revision, eventCount?, sizeBytes? }]`；
 *    - `open(id, 'read')` → 句柄 `read(offset?, length?)`：offset 为首个
 *      逻辑事件 seq（缺省 0），length 缺省读到末尾；物理损坏尾帧永不返回
 *      （dsh-session-persistence lib/types/handle.d.ts:67-75）。
 *    - JSONL 后端实例 `name === 'session-persistence-jsonl'`。
 *
 * 4. 配置面：loader config 键 `enabled` / `settleDelayMs` / `staggerMs`
 *    （cordis.patch.yml insert 条目 config 块；dsh-app-boot 对 insert 条目
 *    的克隆整体入列，config 随条目生效）。
 */

declare module '@deepseek-ai/cordis' {
  /** 宿主侧最小 cordis Context 面（本插件触碰的 API）。 */
  export class Context {
    /** 注册一个随插件 fiber 卸载自动清理的副作用。 */
    effect(fn: () => void | (() => void | Promise<void>), label?: string): void
    /** 具名日志门面（printf 风格占位符）。 */
    readonly logger: {
      error(format?: unknown, ...params: unknown[]): void
      warn(format?: unknown, ...params: unknown[]): void
      info(format?: unknown, ...params: unknown[]): void
      debug(format?: unknown, ...params: unknown[]): void
    }
    /** 服务可用性注入：全部具名服务就绪后回调一次（dsh-schedule 同款）。 */
    inject(names: readonly string[], callback: (ctx: Context) => void): void
    /** 会话持久化服务缝（dsh-session-persistence 提供；未启动/缺失为 undefined）。 */
    readonly sessionPersistence?: import('./seam.js').DshSessionPersistence
    /** 工作区注册表服务缝（dsh-workspace 提供；未启动/缺失为 undefined）。 */
    readonly workspaceRegistry?: import('./seam.js').DshWorkspaceRegistry
    /** 会话控制器服务缝（dsh-api-session-controller 提供；恢复通道，晚绑消费）。 */
    readonly sessionController?: import('./seam.js').DshSessionController
    // 注意：`agents` 服务（DshAgentsService）有意不在此声明——读取本缝的
    // 唯一合法姿势是 ctx.inject(['agents']) 作用域内捕获普通引用
    // （bindLiveAgents）；在 ctx 代理上直接解引用会抛 without inject
    // （定时器回调链无 inject 作用域，BUG-01 实证）， ambient 声明缺席
    // 正是让该姿势过不了类型检查。
  }
  /** 插件服务基类（loader 按包名装载；构造绑定 ctx 与服务名）。 */
  export class Service<T = unknown> {
    readonly ctx: Context
    /** 本服务注册在 ctx 下的名字。 */
    name: string
    constructor(ctx: Context, name?: string)
  }
}
