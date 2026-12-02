# Design: add-sidebar-menu-drag-order（侧栏功能菜单拖动排序）

## Context

dsh web 侧栏「功能」页全局导航菜单由 `@deepseek-ai/dsh-client-ui-sidebar` 渲染：`SidebarRoot.tsx` 内 `nav.panelList` 容器（CSS-modules 类值带构建哈希前缀、键名稳定）直下渲染若干 `div.panelEntry`（每行 = Tooltip 包 `button.panelRow`，wide 态另有 unpin 按钮）+ 末位 `PanelMoreMenu`（`button[aria-haspopup="menu"]`，div.moreAnchor）。行序来自 `sidebar.panellist` slot 注册的 `order` 值排序（`dsh-client-ui-sidebar/src/client/index.ts` syncPanels），官方仅提供 pin/unpin 且为内存态（`panel-pins.ts` createPanelPins，无持久化），无任何用户自定义顺序通道。

「工作区」页会话行已有官方拖动排序参照（`dsh-client-ui-workspace/src/client/rows/Rows.tsx` 634-701 行）：HTML5 DnD——行元素 `draggable`、`onDragStart`（`dataTransfer` 写会话 id、`effectAllowed='move'`）、`onDragOver`（`rowHalf(e)` 按光标在行上半/下半判定）→ `dropBefore`/`dropAfter` 指示线 class、`onDrop` 落位、自定义拖拽预览；无独立拖拽把手。

仓内先例：fenix-dsh-sidebar-tabs 是与本插件同容器（侧栏 nav）的最近亲参照——CSS-modules 键名子串锚点（`[class*="panelList"]`）、MutationObserver 自愈、localStorage 记忆、失配零注入回退的完整范式（知识页 `spec/knowledge/domains/sidebar-navigation/sidebar-tabs.md`）。

## Goals / Non-Goals

- **Goals**: 功能菜单入口行拖动排序；顺序 localStorage 持久化；交互形式与工作区会话拖动一致（整行拖动 + before/after 指示线、无把手）；零破坏官方行为；失配保守回退。
- **Non-Goals**: 不做 DOM reparent；不改官方行序数据源（slot `order`）；不做「更多」菜单内未 pin 入口的排序；不做会话树/工作区列表排序（官方已有）；不做设置开关（用户确认始终启用，停用 = 清单 enabled=false）；不做 i18n（本插件无 UI 文案——指示线为纯视觉元素）；不改 dsh 本体。

## Decisions

- **D1 零构建 client 插件**：`index.js` 空 `apply()` + `client.js` 纯浏览器侧注入 + `cordis.patch.yml` 仅 `insert` 注册；`package.json` 对齐 fenix-dsh-sidebar-tabs 形态（`exports` 三入口、`engines.dsh` 钉 0.2.x、`dsh.bundle.patch` 指向 cordis.patch.yml、`dsh.client.platform=web`），无新增依赖。
- **D2 锚点策略**：主锚 = 侧栏列内全局导航容器 `nav[class*="panelList"]`（侧栏根直下唯一 `<nav>`，与 sidebar-tabs 同键名）；行集合 = nav 直子 `div[class*="panelEntry"]`，「更多」行 = nav 内 `[class*="moreAnchor"]`（或等价 `button[aria-haspopup="menu"]` 最近 div 祖先）。实现者 MUST 先对当前安装版 bundle（`/usr/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-client-ui-*/lib/client.js`）核对 CSS-modules 键名映射，把最终签名字证记入 README（升级重钉第一修缝点）。结构性前置校验：nav 存在且含至少一个 panelEntry 行；侧栏未挂载走 15s 静默宽限（对齐 sidebar-tabs 口径）。
- **D3 拖动实现 = 原生事件委托 + 属性补挂**：官方 React 对行元素未设 `draggable`（PanelRow 无该 prop），插件直接在行元素补 `draggable="true"` 属性——React diff 不管理该属性，重渲染后被官方以 `innerHTML` 重建时由自愈重贴。事件监听全部挂在 nav 容器（`dragstart`/`dragover`/`drop`/`dragend`，capture 委托），不在单行上挂监听，行集合变化零重绑。拖起时 `dataTransfer` 写被拖行面板 id、`effectAllowed='move'`；dragover 经 `rowHalf(e)`（复刻官方 Rows.tsx:215 上/下半判定）计算 before/after。
- **D4 视觉重排 = 内联 CSS order，零 reparent**：panelList 是 flex 列容器，落位后仅更新各 `panelEntry` 行的内联 `style.order`（记忆序 → order 1..n，未收录 id 按官方 DOM 相对顺序追加，「更多」行不贴 order——官方 DOM 序中它本就在末位，无 order 值时按源序排在全部有 order 值元素之后）。官方 React 重渲染只重排行元素内容或重建行节点，不搬移行元素相对位置，内联 order 与 React reconciliation 无冲突（sidebar-tabs D2 display 级纪律的等价推广：只改呈现属性、不动结构）。
- **D5 指示线视觉**：插入指示线 = 行上/下缘 2px 描边（`box-shadow` 或 border 内联），颜色引用 dsh 官方 CSS 变量 token（与官方 `dropBefore`/`dropAfter` 同视觉语言；具体变量实现期从安装版 bundle 提取，暗浅主题随官方变量自适应）。拖动预览用浏览器原生拖影（被拖行快照），不实现自定义 drag image。
- **D6 持久化**：localStorage 键 `fenix-dsh-sidebar-menu-order.order`，值 = 面板 id JSON 有序数组（不含「更多」）。读取容错：键缺失/JSON 损坏/非数组/元素非字符串 → 整体视为无记忆回官方序；写入失败（存储禁用抛错）→ 静默降级会话内记忆（内存变量），不抛错（对齐 sidebar-tabs 记忆口径）。应用时机：锚点命中后按记忆贴 order；自愈重贴复用同一函数。
- **D7 自愈**：MutationObserver 监听 nav 容器子树 childList（官方重渲染重建行节点后重贴 draggable/order；nav 自身被重建则重发现锚点重挂监听）；一次 mutation burst 经 microtask 去抖合并为一次维护（对齐 sidebar-tabs 自愈模式）。本插件 observer 只维护行属性与自身监听，不写官方内容 DOM。
- **D8 失配回退**：任一必需锚点未命中 → 零注入零行为（不贴 order、不补 draggable、不挂监听、不写 localStorage）、零异常，warn 级告警含失配锚点名、按锚点名限流（同锚一次、命中恢复复位、15s 挂载宽限）——逐条对齐 sidebar-tabs 失配语义。**不做开关**（用户确认）：无门控读取、无 CustomEvent 联动；停用唯一路径 = 插件清单 `enabled=false`（loader 不装载，零动作）。
- **D9 共装约束**：与 sidebar-tabs 共装时其 tab 切换只改 nav 与 regionArea 的 display——nav 隐藏时拖动交互天然不可达（不可见即不可交互），无需特判；本插件不触碰 regionArea、tab 栏、搜索框，三方 observer 各管各的（sidebar-tabs 知识页「三方互不写对方 DOM」纪律扩展为四方）。与 settings-dock（测列几何）、advanced-search（Workspaces 区内）无容器交集。
- **D10 点击与拖动隔离**：HTML5 DnD 由浏览器拖动阈值区分 click 与 drag（拖起释放不派发 click），官方行 `onClick`（selectPanel）天然不受影响； Tooltip 与 unpin 按钮不位于拖动判定路径（拖动以 panelEntry 行为整体，unpin 按钮点击不发起拖动——`draggable` 在行容器上但 unpin 按钮有自己的 click 处理，浏览器对控件元素拖动优先响应 click）。验收显式覆盖。

## DESIGN.md 引用与偏离声明

仓库根**无** `DESIGN.md`（界面设计宪法缺席，与 add-sidebar-tabs-plugin 立项时一致）。本 SPEC 设计约束来源 = dsh bundle 提取官方 token（指示线配色）+ 工作区会话拖动官方交互参照；无可声明偏离条目。

## Risks

- **拖动与官方 React 重渲染竞态**：拖动中途官方重渲染（如状态刷新重建行）→ 拖动以行元素为准可能拿到脱离节点。缓解：dragstart 时按面板 id 记录目标，drop 时以当前 nav 内实存行落位（找不到目标行即放弃本次落位，不写存储）；自愈重贴保证重渲染后状态一致。
- **官方未来自带菜单排序** → 双份能力重叠（低概率）；届时用户停用本插件即可（enabled=false 零动作）。
- **dsh 升级锚点漂移** → D8 失配零注入回退（功能消失不破坏侧栏）；README 记录签名字证与重钉方法（演练验证有效）。
- **官方行容器结构变化**（panelEntry 键改名、更多行形态变化）→ 属 D8 锚点失配范畴，同上回退。
- **CSS order 与官方样式耦合**：官方若给行设置自己的 order 值（当前未设，源序生效）→ 插件内联 order 优先级更高仍可控；若官方未来动态设置 order 产生冲突 → 失配演练范畴外，由升级走查兜底。
