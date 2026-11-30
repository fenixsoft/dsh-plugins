# 对话区打磨功能开关
<!-- knowledge: capability=chat-polish-feature-toggles rev=2
     sources=spec/changes/add-chat-polish-settings-toggles,spec/changes/add-sidebar-tabs-toggle -->

插件 fenix-dsh-chat-polish 在 dsh web 官方设置页注册「对话区打磨」分区，6 个打磨功能各带独立开关：默认全开即插件完整形态，关闭任一项即时回退官方原生形态；开关状态 localStorage 自持，嵌入形态豁免不受开关影响。分区另承载一个跨插件语义开关行 `sidebar-tabs`（控制 fenix-dsh-sidebar-tabs 注入总开关，见「跨插件语义开关」节）。

## 规则

### 设置分区注册

- 分区经官方 keyed 插槽 `settings.section`（label「对话区打磨」）与 `settings.section.icon`（对话气泡类图标，收 `{size, active}`）注册；分区 `id` 固定 `fenix-chat-polish`，order 用 `ctx.slots.entries('settings.section')` 尾随探测（既有分区最大 order + 1），探测失败回退先例同款兜底常量。
- 注册逐段 try/catch：`settings.section` 槽契约漂移致失配时仅 `console.warn` + 分区菜单缺席，6 个功能的本体行为不受影响、不出现页面报错；开关持久化键独立于分区 UI 存在，菜单缺席时此前关闭的功能保持关闭。
- 分区面板渲染功能行（功能名 + 一句话说明 + 开关控件，控件复用宿主基线包 `Switch`），行序 = 渲染序；行分两类——控制本插件自身行为的功能开关与控制其他插件的跨插件语义开关（见下节）；分区只提供开关与说明，不含任何依赖宿主写入面的表单。

### 六功能独立开关

6 个 featureId 固定，互不影响：

| featureId | 功能 | 关闭 = 回退官方原生形态 |
| --- | --- | --- |
| `whitespace` | 对话列留白 24px（含列宽把手隐藏、回到底部浮钮对齐、hero 空会话栈铺满同一 24px 基线） | 官方居中布局（920px 上限）、列宽把手可见 |
| `scrollbar` | 滚动条样式 | dsh 自绘滚动条 |
| `composer-width` | 输入框 80% 宽度居中（提示条/队列坞同轴） | 官方宽度轴 |
| `markdown` | 用户消息 Markdown 渲染（标题/列表/代码高亮） | 官方等效纯文本投影（气泡结构/附件/图片卡不变） |
| `hero-row` | hero 工作区行对齐输入卡 | hero 行官方边距 |
| `history-nav` | 输入框 ↑/↓ 历史导航召回 | ↑/↓ 官方多行光标移动，编辑/发送/IME 不受影响 |

任一开关切换即时生效（无需刷新页面）；关闭 = 该功能回退官方原生形态，开启 = 恢复插件形态；6 个全部关闭 = 对话区官方原生形态，无插件残留样式与行为。所有功能缺省即开启，默认组合下行为即插件完整打磨形态。

### 跨插件语义开关 sidebar-tabs

- 第 7 个开关行 featureId 固定 `sidebar-tabs`，渲染于既有 6 行之后，双语词条（zh「侧栏功能/工作区切换」）：开（缺省）= fenix-dsh-sidebar-tabs 的侧栏「功能 / 工作区」双 tab 分段控件按其既有行为运行；关 = 该插件注入整体停用，侧栏恢复官方默认布局。
- 该行寄居本插件 FEATURES 清单与 `FEATURE_IDS` 白名单（store 读写以白名单为界：`set` 对未知 featureId 直接早退，`readOverrides`/`snapshot` 以白名单为循环基准）；无 CSS 分块、不入 `CSS_BLOCK_IDS`，开关不改变本插件对话区任何样式与行为。
- `sidebar-tabs` 项变更时 toggleStore 在状态落盘后向 `window` 同步派发 CustomEvent `fenix-sidebar-tabs:enabled`（detail `{ enabled: boolean }`；宿主缺 CustomEvent 构造器时降级普通事件对象派发），事件名常量与 fenix-dsh-sidebar-tabs 侧注释互指，作为跨插件即时联动的发布端。
- 门控读取、禁用态零加载与运行期挂载/卸载行为归 sidebar-tabs 能力页（[sidebar-navigation/sidebar-tabs.md](../sidebar-navigation/sidebar-tabs.md)）；sidebar-tabs 停用/未装时本行切换无可见效果、不报错（预期降级，不做存在性探测）。

### 开关状态持久化与降级

- 持久化于 localStorage 单键 `fenix-chat-polish.toggles`，值 JSON 对象 `{featureId: bool}`，**只记录非默认（关闭）项**——缺省即开启，向前加功能免迁移；持久化值跨页面刷新与浏览器重启保持。
- 读取容错：JSON 解析失败 / 值非对象 / 未知 featureId → 忽略损坏部分按开启处理，页面正常加载。
- localStorage 不可用（隐私模式/配额满）→ 开关降级为仅当前会话内生效，控制台仅留一次降级告警，不抛未处理异常；刷新后回默认全开。

### 即时生效机制

- 模块级单例 toggle store（get/set/subscribe）是全部条件化的唯一读源；React 侧经 `useSyncExternalStore` 订阅（宿主 React 无该 API 时降级 useState+useEffect 订阅，保证已挂载组件随开关即时重渲）。
- 样式侧：插件样式分块按 featureId 命名映射（`history-nav` 无 CSS）；开关切换在 store.set 内**同步**重算开启块拼接串写入原单 style 标签 `textContent`（先改样式后通知订阅方），样式即时性不依赖 React 重渲；同一功能的多条规则同进同出，无半开状态；标签的 `data-plugin-css` 约定与 dispose 语义保持不变。
- 插槽侧：`user`/`steering` 的 `priority: -10` 遮蔽注册**保持常驻**，不做运行时注销/重注册；`MarkdownUserView` 组件内部按 store 分流——`markdown` 关 → 官方等效纯文本投影分支，开 → Markdown 渲染。
- 监听侧：`HistoryController` 与 document 捕获阶段 keydown/input 监听保持挂载；`history-nav` 关 → 事件处理器入口直接放行（不接管、不 preventDefault），控制器不挂会话副作用。

### 嵌入形态豁免

- fenixd dashboard 嵌入形态（root 带 `.embeddedBody`）恒豁免：任意开关组合（含全开）下插件不注入任何样式与行为改动，对话区保持官方自身宽度轴。豁免由各 CSS 规则内的 `body:not(:has(...embeddedBody...))` 前缀承载，开关机制不引入新的豁免逻辑。

## 代码锚点

- 主实现：`fenix-dsh-chat-polish/client.js`（CSS 分块映射表、toggle store、`settings.section`/`settings.section.icon` 注册、插槽与监听器条件化、设置分区 UI）。
- 插件形态：`fenix-dsh-chat-polish/package.json`（版本 0.5.0）、`fenix-dsh-chat-polish/cordis.patch.yml`（insert 注册）、`fenix-dsh-chat-polish/index.js`（Host 半空 `apply()`）。
- 功能开关文档：`fenix-dsh-chat-polish/README.zh.md`（功能开关表、持久化与降级口径、「跨插件联动契约」小节）。
- 守卫测试：`fenix-dsh-chat-polish/tests/client.test.mjs`（含 v0.2.2 基线 CSS 对照 `tests/v0.2.2-baseline.css`、sidebar-tabs 行渲染与联动事件用例）。
- 真机验收证据：`.fenix/verify-evidence/add-chat-polish-settings-toggles/`（分区可见/即时切换/持久化/全关回退/插槽失配/嵌入豁免等场景快照）、`.fenix/verify-evidence/add-sidebar-tabs-toggle/`（第 7 行渲染与跨插件联动走查）。

## 溯源

- 2026-11-24 add-chat-polish-settings-toggles（spec/changes/add-chat-polish-settings-toggles/）— 新建本页：设置分区注册与插槽失配降级、六功能独立开关清单与官方回退形态、localStorage 单键持久化与损坏/不可用降级、即时生效机制（store 同步重建 CSS + 插槽常驻内部分流）、嵌入形态恒豁免。
- 2026-11-30 add-sidebar-tabs-toggle（spec/changes/add-sidebar-tabs-toggle/）— 修订本页：新增「跨插件语义开关 sidebar-tabs」规则组——第 7 行跨插件开关、FEATURE_IDS 白名单接入（set 早退/白名单循环基准）、联动事件 `fenix-sidebar-tabs:enabled` 派发口径；功能行数描述由钉死 6 行改为功能行/跨插件行两类口径，版本与测试锚点刷新。
