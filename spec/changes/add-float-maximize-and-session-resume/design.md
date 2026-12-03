# Design: add-float-maximize-and-session-resume

## Context

三个改动点横跨 dsh web 的客户端、宿主与部署配置三层，互不依赖、可并行实现：

- **浮窗**：右侧栏浮动面板由 `@deepseek-ai/dsh-client-ui-sidebar-right` 拥有，布局引擎 dockkit 内联在该包的模块加载器模块里（无独立模块 id，插件无法 `require('@deepseek-ai/dsh-client-ui-dockkit')`）。公开服务 `ctx.sidebarRight` 的 `float(tabId, rect?)` 对已浮动的 tab 是 no-op——**不存在**调整浮窗矩形的公开 API。dockkit 把布局动作（`floatTab` / `moveFloat` / `resizeFloat(sessionId, paneId, rect: FloatRect)`，见 sidebar-right `src/client/stores.ts:297-300`）经 BoundActions 传给浮窗组件；浮窗头部的「侧边栏/关闭」按钮由 dockkit 渲染，没有头部按钮扩展槽（四个既有槽位：pane.tab 正文、pane.tab.title、tab.guide、tab.menu.item）。布局状态持久化在 localStorage `dsh.sidebar-right.v1.<sessionId>`（宿主包自有键）。
- **429 中断**：dsh-base 已挂载 `@deepseek-ai/dsh-llm-retry` 执行器插件且工作正常；`bigmodel-cn` 路由（live profile `cordis.patch.yml` 的 llm-pi-ai 条目）未配 `retryPolicy`，走 normal 缺省（5 次重试、500ms→10s 退避、±10% 抖动），过夜限流约 30 秒耗尽，turn 以 `RATE_LIMIT` 错误结束。dsh-llm 原生支持 `mode: always` 无限重试策略（`dsh-llm/src/retry-policy.ts`：`AlwaysRetryPolicyConfig { mode: 'always', backoff?: BackoffConfig }`，`BackoffConfig { initialDelayMs, maxDelayMs, jitterRatio }`；provider 侧由 `dsh-llm-pi-ai/src/adapter.ts:342` 的 `providerRetryPolicy` 从 provider 配置读取），**纯配置即可生效，无需任何代码**。
- **重启中断**：dsh 会话控制器没有「启动后自动恢复」机制（源码检索确认无 autoResume/resumeOnStart 类配置）。手工继续的现实路径是用户在输入框发一条新消息——`dsh-api-session-controller` 的 Remote `prompt` RPC 是唯一的用户输入入口：入口第一行即校验内容非空（`lib/index.js:851`，`hasPromptContent` 不满足直接抛 `gateway/bad-request`），消息来源硬编码 `{ kind: 'user', rpcId }`（`lib/index.js:856-860`）——不存在 retry 来源分支，也没有独立的重试/继续 RPC（Remote 面仅 create/selectModel/rename/fork/prompt/attachment/updateQueue/page/list 等，0.2.0-rc.2 实测）；回合内失败重试由 dsh-llm 重试层承担（UI 以 `llm/retry` 事件渲染，重试耗尽后 turn 才以 error 收尾）。控制器 prompt 的最终动作是 `createUserMessage({ content, source })` 后 `agent.followup(message)`（`lib/index.js:884-889`），而 `agents` 是宿主侧插件可注入的服务（同包 archived-session-gate 先例即 `inject: ['agents', 'sessions', 'workspaceRegistry']`，`lib/index.js:2422-2426`）——宿主插件可以用同一条准入通道编程发送非空合成消息。可继续失败集合 `{RATE_LIMIT, SERVER, TIMEOUT, TRANSPORT, EMPTY_RESPONSE, STREAM_CLOSED}` 定义在 dsh-llm 重试域（`dsh-llm/lib/types/retry-policy.js`、`dsh-llm/lib/types/error.js`）。宿主插件按 `fenix-dsh-session-grouper` 先例可 `static inject = ['workspaceRegistry', 'sessionPersistence']` 枚举工作区并读会话事件日志。

仓库惯例：纯客户端插件提交 `client.js` + 空 apply 的 `index.js` + `cordis.patch.yml`（insert 片段）+ `README.zh.md`；宿主重插件提交 `src/`（tsdown 构建、vitest 测试、lib 不入库）；人工步骤写 `docs/help/`。

## Goals / Non-Goals

**Goals**

1. 浮窗标题栏一键最大化/还原，交互与样式与既有按钮无缝。
2. bigmodel-cn 路由的模型请求失败无限重试、退避封顶 10 分钟，过夜任务不再因 429 终止。
3. dsh 重启后，重启前正在进行的会话自动从失败点继续，无需逐个手动点继续。

**Non-Goals**

- 不改 dsh 宿主包与 dsh-client-ui-sidebar-right 的任何文件；不做浮窗的吸附、平铺等其它布局功能。
- 不为其它 provider 路由配置重试策略；不实现按错误码区分的差异化退避曲线。
- 不恢复「等待用户裁决」（审批门/权限门）中的会话——那等于代替用户做决定。
- 不做会话恢复的重试风暴防护之外的复杂调度（如按优先级、按预算）。

## Decisions

### D1 浮窗最大化机制：DOM 缝注入 + 经 React fiber 调 dockkit 既有 store 动作

- **选择**：MutationObserver 锚定浮窗头部既有按钮注入最大化按钮；点击时从按钮所在 DOM 沿 React fiber 向上找到携带 BoundActions（含 `resizeFloat`）的 props，计算铺满矩形并调用 `resizeFloat(sessionId, paneId, rect)`。
- **备选**：(a) `ctx.sidebarRight.float()`——对已浮动 tab 是 no-op，无法调矩形，排除；(b) 直接改写宿主 localStorage 布局键——绕过活体 store，React 下一次提交即回弹，且破坏宿主校验纪律，排除；(c) fork/patch sidebar-right 包——升级维护成本最高，排除。
- **理由**：store 动作是 dockkit 自己拖拽/缩放手势走的同一通道，最大化操作天然进入宿主布局历史与持久化，行为与手动拖出的矩形完全一致（对应 spec「不干扰宿主布局语义」）。

### D2 最大化按钮视觉：深拷贝「侧边栏」按钮节点 + 换图标与提示

- **选择**：`cloneNode(true)` 既有按钮、替换内部 SVG 为最大化/还原两态图标（描边风格对齐既有图标的 stroke 属性）、替换 title/aria-label，插入到侧边栏按钮之前。
- **理由**：克隆保证类名、主题变量、悬停态、深浅色适配逐字节一致，比手写样式对齐鲁棒；dsh 升级改样式时克隆自动跟随。

### D3 还原矩形持久化：独立键 `dsh.float-maximize.v1.<sessionId>`

- **选择**：插件自有 localStorage 键，按 paneId 存 `{ rect, maximizedAt }`；还原矩形只存插件键，MUST NOT 写宿主 `dsh.sidebar-right.v1.*`。
- **判定**：`maximized` = 插件键存在该 paneId 记录 **且** kit 当前矩形 ≈ 铺满矩形（epsilon 内）。用户在最大化后手动拖动/缩放（kit 矩形偏离铺满超 epsilon）视为接管，丢弃记录、按钮回到最大化形态。
- **互斥**：插件内存中维护「当前最大化 paneId」；最大化 B 前先还原 A。
- **跟随**：`window.resize` 监听器对记录中的 paneId 重新下发新铺满矩形。
- **清理**：MutationObserver 观察到浮窗元素移除或 pane 宿主从 float 变为停靠（收回动作）时删除对应记录。

### D4 429 重试：纯配置 `mode: always` + 保守文本补丁脚本

- **选择**：`scripts/patch-retry-policy.py` 对 live profile 的 cordis.patch.yml 做**行为单位的文本级编辑**（锚定 `bigmodel-cn:` 块内插入 `retryPolicy` 四行，缺块报错），默认 dry-run，`--apply` 写盘并回读校验 YAML 可解析。
- **备选**：(a) PyYAML load→dump——会重排键序、丢弃注释，diff 噪音大，排除；(b) normal 模式调大 `maxRetries`——仍有界，过夜必耗尽，排除；(c) fork dsh-llm-retry——为纯配置需求写代码，排除。
- **参数**：`initialDelayMs: 5000, maxDelayMs: 600000, jitterRatio: 0.1`。5 秒起步对短时限流响应快；指数升级 8 步内到 10 分钟封顶，对过夜级限流每 10 分钟一次探测，请求量可忽略；`always` 模式下 provider `Retry-After` 在封顶内被采纳，dsh-llm 自身保证取消/会话释放终止重试。
- **为什么配置而非代码**：retryPolicy 是 dsh-llm 的原生契约面，配置随 profile 版本管理，升级 dsh 零维护。

### D5 会话恢复：复用 retry prompt 通道，grouper 先例骨架

- **选择**：新宿主插件 `fenix-dsh-session-resume`，结构对齐 `fenix-dsh-session-grouper`（`static inject = ['workspaceRegistry', 'sessionPersistence']`、src/host + src/shared、tsdown、vitest）。启动后 `settleDelayMs`（默认 15s）扫描全部工作区会话日志尾部，按 spec 三判据识别；恢复时经注入的 `agents` 服务解析会话 Agent（冷 Agent 由 `resolveAgent` 既有机制按需拉起，与控制器 prompt 同一入口，`lib/index.js:854`），以 dsh-llm `createUserMessage` 构造固定模板短文本（如「继续」）的非空合成消息（`source { kind: 'user' }`）后走 `agent.followup()` 准入——与控制器 Remote prompt 完全同一条消息通道（`lib/index.js:884-889`），只是不经对固定模板文本无意义的 Remote 校验层（非空校验、图片模态、文件回执）。合成消息以普通用户消息形态进入会话记录与模型上下文，MUST NOT 重放用户原始消息文本。
- **备选**：(a) 从宿主侧构造 Remote `prompt` RPC 客户端发合成消息——Remote 面面向网关/web 客户端传输，宿主进程内自建连接徒增复杂度，排除；(b) 修改会话控制器加启动钩子——动宿主包，排除。经 `agents` 服务走 `agent.followup()` 正是控制器自身 prompt 的准入路径（同包 gate 插件先例注入同一服务族），不是绕开记账的旁路。
- **节奏**：待恢复会话按最近活跃新→旧排序，逐个发送，间隔 `staggerMs`（默认 30s）；每会话每 dsh 启动至多一次（内存 Set 记账）；恢复后回合再失败不追加（429 由 D4 兜底，其余留人工入口）。
- **安全排除**：日志尾部为审批/权限等挂起门事件、干净 turn/end、无已受理用户工作、已归档——全部跳过并记结构化原因。

### D6 部署：三件事一次文档化，重启由人工执行

`docs/help/float-maximize-and-session-resume-install.md` 写明：两个插件的 symlink + cordis.patch.yml insert 条目登记、`scripts/patch-retry-policy.py` 先 dry-run 后 `--apply`、重启 dsh web。重启会杀掉当时在跑的会话（正是本 SPEC 要解决的场景），必须由人择时执行——实现 Agent 在 worktree 内不触碰 live profile 写盘与 live 进程（plugin-rollout 纪律）。

## Risks / Trade-offs

- [DOM 缝脆弱：dsh 升级改浮窗头部结构] → 锚定失败静默退出 + 一条诊断日志；升级后跑 README 的冒烟清单。注入前先验证 fiber 上可取得 `resizeFloat` 动作，取不到就不注入按钮（宁缺毋滥）。
- [无限重试在 provider 故障（非限流）时也会持续重试] → `always` 模式语义即「每次失败都重试」，10 分钟封顶 + 取消/释放终止；provider 硬故障（如欠费）时表现为每 10 分钟一次失败请求，可接受；回滚即删配置键。
- [自动恢复误判：未知类型的挂起状态被当成中断] → 识别规则白名单化：只恢复尾部明确命中三判据的会话，其余一律跳过并记原因；新增门控类型默认落在「跳过」侧。
- [恢复风暴：大量会话同时恢复打爆限流] → 错峰 30s + D4 的 5s 起步退避；恢复间隔可经配置调大。
- [重启恰好发生在扫描窗口内（15s 内二次重启）] → 扫描以日志为真相源，二次重启后重新扫描，幂等。
- [浮窗最大化与宿主拖拽状态竞争] → 只经 store 动作下发矩形，宿主手势互斥由 dockkit 既有逻辑保证；插件不直接改 DOM 几何。

## Migration Plan

1. 合并后人工执行安装文档三步：登记插件 → dry-run/apply 重试策略 → 重启 dsh web。
2. 验证：浮窗按钮冒烟清单；一个会话观察 `llm/retry` 事件 `mode: always`；重启一次 dsh 验证在跑会话自动继续。
3. 回滚：删除两个 insert 条目与 symlink、删除 bigmodel-cn 的 `retryPolicy` 键、重启。`dsh.float-maximize.v1.*` 键残留无害。

## Open Questions

（无阻塞项。浮窗头部的精确 DOM 锚点与 fiber 取 action 的具体路径由实现者在实现时按当前 dsh 版本探测确认，可行性依据已在上文给出；识别判据涉及的会话事件 kind 以 `sessionPersistence` 读出的真实事件结构为准，grouper 已验证读取通道。）
