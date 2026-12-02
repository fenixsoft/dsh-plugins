# 侧栏功能菜单拖动排序
<!-- knowledge: capability=sidebar-menu-order rev=1
     sources=spec/changes/add-sidebar-menu-drag-order -->

dsh web 侧栏「功能」页全局导航菜单（`nav.panelList`）的用户自定义拖动排序能力（插件 fenix-dsh-sidebar-menu-order）：整行拖动 + 上/下半插入指示线（与「工作区」页官方会话拖动同交互语言）、「更多」恒末位、顺序 localStorage 持久化、显示层内联 CSS order 重排零 reparent、官方重渲染自愈、锚点失配零注入回退。

## 规则

### 插件形态与启停

- fenix-dsh-sidebar-menu-order 为零构建双半插件：`index.js` 空 `apply()`（Host 半仅需可加载）、`client.js` 纯浏览器侧注入、`cordis.patch.yml` 仅 `- insert:` 列表注册（裸 `- id:` 是对既有条目的覆盖补丁、目标不存在时被 dsh 静默跳过）；`engines.dsh` 钉 0.2.x、`dsh.client.platform=web`、无新增依赖。
- 无设置开关，恒启用；停用唯一路径 = 插件清单 `enabled=false`（loader 不装载，零动作）。

### 锚点签名

- 锚点全部 CSS-modules 键名子串匹配（免疫构建哈希前缀漂移）：全局导航容器 `nav[class*="panelList"]` 与行集合 nav 直子 `[class*="panelEntry"]` ≥1 为必需锚点，「更多」行触发钮 `button[aria-haspopup="menu"]` 为软锚（缺席只降级「更多」行处理，不退出）。
- 侧栏未挂载（应用启动中/无侧栏页面）对 nav 锚点走 15s 静默宽限，panelEntry 缺席立即告警退出。签名实证基线 dsh 0.2.2-rc.5。

### 行标识（记忆数组载体）

- 行元素 DOM 上无面板 id，三级来源按序取用（前缀防跨形态撞名）：① React fiber `__reactFiber$` 键 → return 链上 PanelRow `memoizedProps.id`（真实面板 id，只读零侵入）；② 行内 `[data-icon]` → 前缀 `icon:`（i18n 无关）；③ 行按钮 `aria-label` → 前缀 `label:`（i18n 相关，末位兜底）。
- 标识取不到的行视为未收录：按官方 DOM 相对序追加在已收录项之后、不写入记忆数组；以未收录行为拖方或落方的 drop 直接放弃（无稳定标识无法可靠落位，不写存储）。

### 拖动排序交互

- 整行拖动、无独立拖拽把手：`draggable="true"` 由插件补挂在行元素上（官方 PanelRow 未设该 prop、React diff 不管理，官方重建行节点后自愈重贴）。
- 事件监听全部挂 nav 容器 capture 委托（`dragstart`/`dragover`/`drop`/`dragend`/`dragleave`），不在单行挂监听，行集合变化零重绑；拖起时 `dataTransfer` 写行标识、`effectAllowed='move'`，拖动预览用浏览器原生拖影。
- 上/下半判定与「工作区」页官方会话拖动一致：光标在目标行上半 → 行上缘 before 指示线、下半 → 行下缘 after 指示线；指示线视觉与官方 `dropBefore`/`dropAfter` 同语言（斜纹虚线 + 2px 实线层），颜色 token `--dsw-alias-state-business-primary`、左右偏移 `--dsh-sidebar-paint-inset`，暗浅主题随官方变量自适应。
- drop 时按行标识对当前 nav 内实存行落位；目标行已不存在（官方重渲染竞态）即放弃本次落位、不写存储。
- 「更多」行恒居菜单末位：不可拖（不补 draggable）、不可落（不进落置判定、悬停零指示线）、不进记忆数组。
- 点击与拖动天然隔离：HTML5 DnD 由浏览器拖动阈值区分 click 与 drag（拖起释放不派发 click）；官方行 onClick（selectPanel）、Tooltip、unpin 按钮不受影响，拖动落位不误触面板打开。

### 顺序持久化

- localStorage 键 `fenix-dsh-sidebar-menu-order.order`，值 = 面板标识 JSON 有序数组（不含「更多」行）；刷新或重启 dsh web 后恢复。
- 读取容错：键缺失 / JSON 损坏 / 非数组 / 任一元素非字符串 → 整体视为无记忆回官方默认顺序，不抛错；下次拖动落位后记忆被新顺序覆写。
- localStorage 不可用（存储禁用/写入抛错）→ 静默降级为会话内记忆（内存变量），不抛错，刷新后回官方默认顺序。
- 无有效记忆时不贴 order（官方源序零样式残留）；首次拖动落位起记忆生效。
- pin/unpin：记忆保留未展示面板的槽位，重新 pin 回导航即回记忆位置；官方新增面板（记忆未收录）按官方相对顺序追加在已收录项之后。
- 收起窄轨（collapsed 竖排图标行）下拖动排序同样可用，与展开态共用同一份记忆顺序。

### 视觉重排与状态自愈

- 视觉重排仅更新行元素内联 `style.order`（panelList 为 flex 列容器），MUST NOT reparent、搬移或插删官方 React 管理的 DOM 节点；重贴幂等（值不变零写入）。呈现属性级干预纪律见 [ADR-012](../../adr/ADR-012-official-subtree-presentation-level-reorder.md)。
- order 取负序（行贴 `-N..-1`、N=行数）：「更多」行不贴 order，其零序值按源序天然排在全部负序行之后恒居末位，官方「更多」元素零写入。
- MutationObserver 监听 documentElement 子树 childList、一次 mutation burst 经 microtask 去抖合并为一次维护：官方重渲染（会话增删、pin/unpin、布局切换）后重贴 draggable/order，nav 自身被重建则重发现锚点重挂监听；插件自身的样式/属性变更不触发 childList 观察器，自愈无反馈环。

### 官方行为零破坏

- 本插件不改官方侧栏任何既有行为：入口行点击打开面板、Tooltip、unpin 按钮、「更多」菜单（含其内打开未 pin 入口）、底部 Account/设置区、新会话按钮、「工作区」页会话树全部保持官方现状；官方行序数据源（slot `order`）不可改。

### 失配回退

- 任一必需锚点未命中 → 零注入：不贴 order 样式、不补 draggable 属性、不挂任何事件监听、不写任何 localStorage 键、零异常，侧栏保持官方原生形态。
- 失配告警为 warn 级且含失配锚点名，按锚点名限流：同锚只报一次、命中恢复即复位；15s 挂载宽限期内零告警噪声，健康路径启动零告警。

### 共装共存

- 与 fenix-dsh-sidebar-tabs 共装：其 tab 切换只改 nav/regionArea 的 display，nav 隐藏时拖动交互天然不可达（不可见即不可交互），无需特判；两 tab 态共用同一份记忆顺序；本插件不触碰 tab 栏与 regionArea。
- fenix-dsh-settings-dock（侧栏列几何）与 fenix-dsh-session-advanced-search（Workspaces 区内注入）与本插件无容器交集，互不干扰。
- 各方 MutationObserver 只维护自有元素，MUST NOT 互写对方 DOM。

### 升级重钉

- 失配表现 = 菜单不可拖 + console warn 含失配锚点名。重钉按插件 README 指引执行（bundle grep 复核键名/结构事实/行标识来源/指示线 token → 改 `client.js` 顶部 `SEL` → 刷新验证），失配与恢复两向经演练实测有效。
- 改写插件源码后须重启 dsh web 实例使组合 bundle 重算 rev（仅换 node_modules 符号链接不触发重算，会得到新旧两份并存的服务面）。

## 代码锚点

- 主实现：`fenix-dsh-sidebar-menu-order/client.js`（锚点发现、行标识三级来源、nav 容器事件委托、order 负序重贴、持久化、自愈、失配回退全部逻辑；顶部 `SEL` 为升级重钉第一修缝点）。
- 注册与形态：`fenix-dsh-sidebar-menu-order/package.json`（exports 三入口、engines 钉 0.2.x、platform=web）、`fenix-dsh-sidebar-menu-order/cordis.patch.yml`（insert 注册）、`fenix-dsh-sidebar-menu-order/index.js`（Host 半空 `apply()`）。
- 消费方：dsh web 侧栏官方 DOM（`@deepseek-ai/dsh-client-ui-sidebar` 渲染的 nav.panelList 为锚点宿主与重排目标；行标识取自官方 React fiber PanelRow props）。
- 守卫测试：无单测目录（展示层注入插件先例口径）；守卫 = plugin-rollout 能力页真机隔离 profile 全 Scenario 走查，证据 `.fenix/verify-evidence/add-sidebar-menu-drag-order/`。
- 签名字证与重钉指引：`fenix-dsh-sidebar-menu-order/README.zh.md`（实锚命中记录、失配演练结果、重钉步骤、真机验收口径）。

## 溯源

- 2026-12-02 add-sidebar-menu-drag-order（spec/changes/add-sidebar-menu-drag-order/）— 新建本页：拖动排序交互（整行拖动/上/下半指示线/「更多」恒末位/点击拖动隔离）、行标识三级来源、顺序持久化与降级、内联 order 负序重排与自愈、失配零注入回退、共装共存与升级重钉口径。
