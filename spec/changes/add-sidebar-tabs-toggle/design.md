# 设计：侧栏功能/工作区切换总开关（add-sidebar-tabs-toggle）

## Context

- fenix-dsh-sidebar-tabs 0.1.0（`fenix-dsh-sidebar-tabs/client.js`，610 行）装配即运行：IIFE 顶层锚点发现 → 注入 style/tab 栏 → MutationObserver 自愈（`ensure()` client.js:482 维护循环），`return function dispose()`（client.js:583）为宿主卸载全清路径（断树/根观察器、`teardownDom()`、摘 styleTag）。选择记忆键 `fenix-dsh-sidebar-tabs.tab`（client.js:73）。无任何业务配置项。
- fenix-dsh-chat-polish 0.4.0（`fenix-dsh-chat-polish/client.js`，1822 行）：toggleStore（client.js:385，`STORAGE_KEY='fenix-chat-polish.toggles'` client.js:348，JSON 只记非默认项，get/set/subscribe/snapshot）；设置分区「Fenix 插件」→「Deepseek Harness UI调整」组卡片渲染 `FEATURES` 六行（client.js:1378-1385，行序=渲染序，文案经 `uiText` 词条 client.js:520-533）；React 侧 `useSyncExternalStore` 直连 store（client.js:~1387）。
- 两插件同仓同域、纯浏览器侧、零构建；先例：fenix-dsh-auth 经私有嵌入槽向 chat-polish 面板嵌入「快捷登录」组（跨插件联动已有双插件协作范式）。知识页 `sidebar-tabs.md` 的「无业务配置项；唯一开关 = 插件清单 enabled」规则自本 SPEC 起修订。

## Goals / Non-Goals

**Goals**
- 一个总开关，位置在「Fenix 插件」设置分区「UI调整」分组内，控制 sidebar-tabs 注入行为整体启停。
- 关 = 代码不加载（启动禁用态零注入零观察器）+ 运行中可即时卸载恢复官方默认布局；开 = 与 0.1.0 行为逐字一致。
- 缺省开启、无记录/损坏/存储不可用一律按开启——保证「只装 sidebar-tabs、没装 chat-polish」与存量用户升级后行为零变化。

**Non-Goals**
- 不改 sidebar-tabs 注入位置、锚点签名（`SEL`）、display 切换、选择记忆、失配回退、窄轨、语言跟随等既有行为。
- 不做「逐项显隐」（侧栏单个功能入口/工作区子元素的显隐开关）——用户已明确只要总开关。
- 不做跨标签页同步（其他 tab 改开关不经 storage 事件联动；刷新后自然一致）。
- 不新增设置分区、不加新卡片、不动 cordis.patch.yml 注册形态、不做 sidebar-tabs 存在性探测（开关行恒渲染）。

## Decisions

**D1 开关行落在 chat-polish FEATURES 清单，featureId `sidebar-tabs`**
在 `FEATURES`（client.js:1378-1385）末尾追加 `{ id: 'sidebar-tabs', labelKey: 'features.sidebar-tabs.label', descKey: 'features.sidebar-tabs.desc' }`，`uiText` 增补双语词条：label zh「侧栏功能/工作区切换」/ en 'Sidebar Function/Workspace tabs'；desc zh 说明「侧栏顶部显示『功能 / 工作区』双 tab 分段控件，功能导航与工作区分区直达；关闭后侧栏恢复官方默认布局（工作区在菜单下方）」/ en 对应。store 读写机制不变，但 `FEATURE_IDS` 白名单（client.js:349）MUST 增补 `sidebar-tabs`：`set()` 对未知 featureId 直接早退（client.js:477），`readOverrides` 与 `snapshot` 均以该数组为循环基准（client.js:400/429）——不增补则开关点击为 no-op、持久化值刷新即丢、面板显示态与生效态背离；增补后「默认开 → 不落盘 → 存量键兼容」语义不变，且 `sidebar-tabs` 无 CSS 分块、不入 `CSS_BLOCK_IDS`（与 history-nav 同例，cssText client.js:437-449 不受影响）。
*备选*：sidebar-tabs 经私有嵌入槽自行嵌行（复刻 fenix-dsh-auth 范式）——所有权更纯，但要新增私槽契约 + sidebar-tabs 增加设置 UI 半，改动面翻倍；本需求单行开关，不值得。*取舍*：接受 featureId 语义上「寄居」chat-polish 命名空间（knowledge 页 chat-polish-feature-toggles 的 featureId 表归档时补记此行与跨插件语义）。

**D2 跨插件联动契约 = localStorage 共读 + window CustomEvent**
- 状态真相源：`fenix-chat-polish.toggles` 的 `sidebar-tabs` 项（chat-polish 所有；sidebar-tabs 只读）。
- 变更通知：chat-polish toggleStore 包装 `set`（或 subscribe 回调内）对该 featureId 派发 `window.dispatchEvent(new CustomEvent('fenix-sidebar-tabs:enabled', { detail: { enabled } }))`——事件名常量 `SIDEBAR_TABS_EVENT = 'fenix-sidebar-tabs:enabled'`，两插件各自顶部定义、注释互指。派发在 store 状态落盘之后，幂等（同值不派发可省，简单起见 set 即派发）。
- sidebar-tabs 装配期读门控：直接 `localStorage.getItem('fenix-chat-polish.toggles')` + JSON.parse + 取 `sidebar-tabs === false` 判禁用（严格 `=== false`，其余一切值=启用）；try/catch 全包，任何异常=启用。运行期 `window.addEventListener(SIDEBAR_TABS_EVENT, handler)`。
*备选*：chat-polish 写独立键 `fenix-dsh-sidebar-tabs.enabled`——省解析但制造第二状态键，且 chat-polish 停用后键陈旧；共读同键与「设置面板显示的状态=生效状态」强一致。*取舍*：sidebar-tabs 需容忍 chat-polish 存储格式演进（只读已知 featureId，JSON 契约已在 chat-polish knowledge 页固化）。

**D3 sidebar-tabs 禁用态 = 装配期早退；启用态状态机 mount/unmount 可逆**
- 装配：IIFE 内先算 `enabled = readGate()`。禁用 → 不创建观察器/不注 style/tab 栏，仅挂 SIDEBAR_TABS_EVENT 监听（轻常驻）；返回的 dispose 仍可全清（摘监听）。
- 启用事件：若已挂载则忽略；否则走与冷启动同源的装配函数（把现有 IIFE 顶层「锚点发现→注入→观察器」体提为可复用 `activate()`，失配回退/15s 宽限语义不变）。`activate()` 入口 MUST 复位装配瞬态：`missingColSince = null`（禁用事件打断宽限期后再激活，陈旧时间戳会跳过 15s 宽限直接 `warnMissing`，违反 client.js:487-496「启动瞬态不消耗失配限流」不变量）、`lastGood = null`（teardown 后陈旧快照显式作废）；语言跟随重装走既有 `ctx.inject(['locale'],…)`（client.js:571-581），重复注册的子 fiber disposer 随宿主 dispose 级联清理，量级=开关切换次数，可接受。
- 禁用事件：新增内部 `deactivate()`：置局部 mounted=false → 复用 dispose 式 teardown（`treeObserver/rootObserver.disconnect()`、清 grace/locale 定时器、`teardownDom()`、摘 styleTag）但**不置永久 disposed**、不移除事件监听；`teardownDom` 需保证清除两容器内联 display 与 footArea `margin-top`（现 dispose 路径已含，验收断言覆盖）。与宿主 dispose（client.js:583）区分：宿主 dispose = 永久 + 摘联动监听。
*备选*：只做「启动时读、刷新生效」——实现最小但违背用户明确的即时性预期（与既有 6 开关即时生效心智一致）。*取舍*：激活/去活状态机要求 teardown 与既有 dispose 路径严格同源，用「同一 teardown 函数」消除两套清理逻辑漂移。

**D4 事件监听时序与既有装配顺序**
sidebar-tabs IIFE 即挂事件监听（早于任何 DOM 等待），门控读取同步完成——dsh 插件 client 半装配期 window 已可用（既有 localeFollow 同期读 ctx），无晚到问题。chat-polish 派发端在 store.set 内同步派发；面板 React 重渲与事件派发互不依赖（sidebar-tabs 不读 React）。

## Risks / Trade-offs

- [卸载不彻底残留内联样式/钉底 margin → 官方布局回归失败] → teardown 复用既有 dispose 全清路径 + 验收场景「关→开→关往复」逐项断言（style 标签数、observer 数、内联 display/margin 清空）。
- [chat-polish 未装但 localStorage 残留旧键 → sidebar-tabs 按残留状态运行] → 这正是期望语义（状态持久独立于面板存在）；文档写明「清空开关状态的正规路径是开回默认态」。
- [事件名漂移（两插件各自定义常量）] → 两处常量注释互指 + chat-polish 单测断言派发事件名与 detail 形态；README 契约段同步。
- [禁用态轻常驻监听器的极端路径开销] → 单一 window listener，成本可忽略；宿主 dispose 时摘除。
- [开关行在 sidebar-tabs 缺席时是"死开关"] → spec 已声明为预期降级；不做存在性探测（探测 DOM/storage 均脆，双装为本仓默认交付形态）。

## Migration Plan

- 无数据迁移。两插件各自升 minor 版本（chat-polish 0.4.0→0.5.0、sidebar-tabs 0.1.0→0.2.0），随 profile 常规 rollout（plugin-rollout 能力页口径）重装走查。
- 回滚：两插件回退到前版本即可；新增持久化值（`sidebar-tabs: false`）对旧版 sidebar-tabs 无意义（旧版不读），零副作用。

## Open Questions

（无——语义经用户截图澄清收束：开关即侧栏「功能/工作区」tab 控件的总开关。）
