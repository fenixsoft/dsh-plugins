# 提案：侧栏功能菜单拖动排序（add-sidebar-menu-drag-order）

## Why

dsh web 侧栏「功能」页的全局导航菜单（`nav.panelList`，8 个官方入口行 + 「更多」）目前**不支持用户自定义顺序**：行序由 slot 注册的 `order` 值硬编码，用户只能 pin/unpin（且 pin 仅内存态），无法把高频入口拖到自己顺手的位置。「工作区」页的会话行已有成熟的拖动排序交互（整行拖动 + before/after 插入指示线），功能菜单却没有等价能力，两侧体验不对称。

## What Changes

- **新增插件 fenix-dsh-sidebar-menu-order（零构建 client 插件）**：在侧栏「功能」页全局导航菜单上提供拖动排序——整行拖动、光标行上半/下半判定 → before/after 插入指示线（交互形式与「工作区」页会话拖动排序一致，无独立拖拽把手）；「更多」行固定末位，不可拖、不可落。
- **顺序持久化**：localStorage 键 `fenix-dsh-sidebar-menu-order.order`（面板 id 有序数组），刷新/重启后保持；无记录/损坏/非法值回官方默认顺序；存储不可用降级为会话内记忆（与 sidebar-tabs 记忆口径一致）。
- **显示层重排，零 reparent**：视觉顺序用行元素内联 CSS `order` 实现（panelList 为 flex 列容器），不搬移官方 React 管理的 DOM 节点；拖动事件经 nav 容器原生事件委托处理，`draggable` 属性由插件补挂并随官方重渲染自愈重贴。
- **不做设置开关**（用户确认）：始终启用；停用 = 插件清单 `enabled=false`（loader 不装载，零动作）。
- 不改官方任何入口的内部行为（点击打开面板、Tooltip、unpin 按钮、Account 菜单均不受影响）；不改「工作区」页会话树任何行为；无数据迁移。

## Capabilities

### New Capabilities

- `sidebar-menu-order`：侧栏功能菜单拖动排序能力——拖动交互形式（整行拖动、插入指示线、更多恒末位）、localStorage 持久化与降级、显示层 order 重排纪律、官方重渲染自愈、锚点失配零注入回退、与共装插件的共存约束。

### Modified Capabilities

（无）

## Impact

- 代码：全部在新插件目录 `fenix-dsh-sidebar-menu-order/`（`client.js` 为唯一逻辑载体；`index.js` 空 `apply()`；`cordis.patch.yml` 仅 insert 注册），不触碰仓内既有插件与官方 dsh。
- 文档：`fenix-dsh-sidebar-menu-order/README.zh.md`（机制、签名字证快照、失配重钉指引、验收口径）。
- 验证：无单测目录（对齐 sidebar-tabs 先例），按 plugin-rollout 能力页口径真机隔离 profile 走查全部 Scenario；共装回归覆盖 fenix-dsh-sidebar-tabs（功能/工作区 tab 切换）与 fenix-dsh-settings-dock、fenix-dsh-session-advanced-search。
- 风险面：拖动与官方行点击/Tooltip 的交互冲突（HTML5 DnD 拖起不派发 click，天然隔离，验收显式覆盖）；官方重渲染冲掉 `draggable` 属性与 order 样式（MutationObserver 自愈重贴）；dsh 升级锚点漂移（失配零注入回退，README 记录重钉方法）。
