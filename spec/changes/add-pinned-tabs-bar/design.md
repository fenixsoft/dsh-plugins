# 设计：add-pinned-tabs-bar（主区下方常驻固定页签栏）

## Context

- **宿主事实（dsh 0.2.2-rc.5 安装版实证）**：
  - 官方 `AppFrame` 的 `MainPanel` 以 `renderSlot('main', {}, { entryKey: panelId ?? 'conversation' })` **一次只渲染一个条目**；keyed 插槽只挂载匹配 `entryKey` 的条目 → 会话↔功能切换卸载重建，会话↔会话切换重绑定当前会话并整段重渲染（滚动丢失）。官方机制不提供「多视图常驻」。
  - 官方会话视图绑定全局唯一的「当前会话」（根作用域 `SessionProvider`），在同一 React 根内无法为 N 个会话渲染 N 个独立会话视图。
  - dsh web 客户端**无 URL 路由**（无 `pushState`/`replaceState`），不能靠 URL 直接打开某会话；但存在官方「按 id 打开会话」入口 `uiWorkspace.openSession(sessionId)`（dsh-client-ui-workspace）与 `ctx.layout.selectPanel(id)` / `ctx.layout.toggleSidebar()`。
  - 根插槽 `shell.bottom`：`{ kind: 'single', scope: 'root' }`，横跨三列下方、占位者自控高度与可见性、默认为空（README："empty content reserves no space"）。主内容列 `.centerCol` 为 flex 列，官方主面板 `.mainPanel` 为其 `flex: 1` 子项。
  - 官方右键菜单是开放扩展点：`ctx.contextMenus`（dsh-client-ui-context-menu）向 Session / Workspace / pane 等目标种类贡献条目，不压制官方既有条目。
  - 官方会话行在「可重排」状态下原生 HTML5 `draggable`；导航行默认不可拖（fenix-dsh-sidebar-menu-order 以补挂 `draggable` 实现排序，ADR-012）。
  - 官方侧栏收起仍保留 56px 窄轨（`SIDEBAR_COLLAPSED`），frame 的 `grid-template-columns` 为 React 内联写入。
- **仓内约束**：ADR-001（单包双半）、ADR-007（展示层插件零构建）、ADR-008（CSS-modules 键名锚定 / display 级重组禁 reparent / 失配零注入）、ADR-009（开关与偏好 client 半自持 localStorage 单键）、ADR-012（容器级事件委托、补挂属性自愈）；plugin-rollout 隔离 profile 验收口径。
- **设计约束来源**：仓库根**无 DESIGN.md**（界面设计宪法缺席）。本 SPEC 的界面约束来源改为：dsh 官方主题 token + ADR-008/012 注入纪律 + 原型定稿迭代结论（`specs/add-pinned-tabs-bar/prototype/`，plain 层仿样、视觉参照无约束力）；无宪法条款可偏离，故**无偏离声明**。
- **共装现场**：侧栏已有 fenix-dsh-sidebar-tabs（顶部分段控件）、fenix-dsh-sidebar-menu-order（导航拖拽排序，验证中）、fenix-dsh-settings-dock、fenix-dsh-session-advanced-search；三者均为 DOM 注入型，共用侧栏根锚点。
- **用户已定方向**（立项澄清）：位置 = 主内容区下方横排（官方插槽）；机制 = iframe 每页签；固定方式 = 悬停 📌 + 右键菜单 + 拖拽；范围含状态标记 / 拖动排序 / 中键关闭；完整模式；立即执行。

## Goals / Non-Goals

**Goals:**
- 浏览器页签级的「常驻视图」：固定会话与功能面板，切换只做 display 显隐、零重新加载，滚动 / 草稿 / 后台流式全保留，关闭才销毁。
- 页签栏走官方 `shell.bottom` 插槽：零注入、主题 / locale / 亮暗原生，不与官方布局争位。
- 固定入口贴合现有侧栏心智（悬停 / 右键 / 拖拽），不压制官方任何行为。
- 固定集合与顺序跨刷新持久；升级锚点漂移时零注入退出、可按文档重钉。

**Non-Goals:**
- 不做设置总开关（后续独立 SPEC，预留 ADR-010 联动契约接入点：装配期只读门控 + 可逆 teardown）。
- 不做页签休眠 / 内存回收 / 后台节流；不做跨窗口（多浏览器标签页）同步；不做页签分组、工作区级固定、页栏自定义位置。
- 不修改官方会话渲染、不改官方侧栏列几何、不拦截官方点击。
- 不为 iframe 嵌入提供「精简版 dsh」路由（宿主无此能力）。

## Decisions

### D1：页签栏占位官方 `shell.bottom` 插槽（而非侧栏底部竖排 / 自注入三列下方）
- 取 `shell.bottom`：根作用域 single 插槽，组件可拿根级 hooks（`panelInfo` 等由布局 `provideRoot` 注入、会话 hooks 由 ui-session 根级提供），主题 token / locale 原生；零 DOM 注入、零锚点风险。
- 备选「侧栏底部竖排」：贴合原话字面但需注入官方侧栏（ADR-008 锚点风险 + 与三只注入插件共栏），且宽度受限于 264–420px——用户在澄清期改选横排。
- 备选「自注入三列下方 flex 行」：与官方 `bottomRow` 重复占位、需改官方 frame 几何——弃。
- 代价：`single` 插槽若被其他占位者抢先，按注册顺序取胜者；README 记录（当前默认组合为空，无冲突）。

### D2：常驻机制 = 每页签一个同源 iframe（而非 React 多挂载 / 快照恢复）
- iframe 拥有独立文档与 React 根，天然满足「常驻不销毁、只做显隐、关闭才销毁」，且后台实例的流式与滚动 / 草稿全部由各自文档保持；不触碰官方任何 React 子树。
- 备选「React 级多容器挂载」：官方会话视图绑定全局当前会话单例，多实例不可行；强行介入 keyed 插槽渲染属宿主内部行为，升级即碎——弃。
- 备选「官方单挂载 + 状态快照恢复」：切换即重建，不满足「常驻不销毁 DOM」原话——弃。
- DSH 实践（practices.md）不建议「Host 出 HTML 页嵌 iframe」的理由是主题 token / 亮暗 / `ctx.locale` 不随宿主；本设计 iframe 内容是 **dsh web 自身**，主题与 locale 由各实例读同一份宿主设置，不存在该缺口。dashboard-bridge（ADR-011）是嵌外部页需显式主题契约的情形，与本设计不同。
- 代价：每页签 = 一个完整 dsh web 客户端实例（全量客户端包合计约 9.6MB 未压缩 JS 的按需子集 + 一条独立连接）；缓解见 Risks。

### D3：页签栏 = React 插槽组件；舞台 = 命令式 DOM 注入主内容列
- 页签栏（含空态、页签、计数、▾ 列表、页签右键菜单、拖动排序）是 `shell.bottom` 的 React 组件，状态来自模块级 pub/sub store（ADR-009 口径），经 `ctx.locale` 取文案。
- 舞台（iframe 宿主）无法用插槽表达：官方没有「主内容列座席」，`shell.overlay` 是 `pointer-events: none` 的全帧层且几何需自行跟踪侧栏 / 右栏宽度。故舞台为自有节点 `<div data-fdx-pinned-tabs="stage">`，追加为 `.centerCol` 的末位 flex 子项（`flex: 1 1 auto; min-width: 0; min-height: 0; position: relative`），官方 `.mainPanel` 在页签活动期间内联 `display: none`——这是 ADR-008 认可的「display 级可见性切换 + 只追加自有节点、不 reparent 官方子树」形态（与 sidebar-tabs 向侧栏根追加分段控件同一纪律）。
- iframe 由命令式 API 管理（`mount / show / hide / destroy`），不进 React 协调：React 永远不会意外重挂或重排 iframe 元素；页签栏重渲染与 iframe 生命周期彻底解耦。
- 备选「React Portal 到舞台节点」：可行但 iframe 进入 React 树后，任何 key / 结构失误都会导致整页签重载——弃，收益为零。
- MutationObserver 自愈：documentElement 子树 childList（官方重建主列后把舞台重挂回末位、重贴主面板 display）+ 侧栏根 class（窄轨翻转）；microtask 去抖。

### D4：嵌入模式契约 = `window.top !== window` 判定 + hash 指定目标 + 官方 API 导航 + CSS 归零侧栏轨道
- 判定用 `window.top !== window` 而非仅依赖 hash：即便 hash 缺失，嵌套实例也不得再渲染页签栏 / 舞台（防嵌套页签与递归）。
- 目标经 `location.hash` 的 `fenix-pinned-tabs=<页签 id>` 传递（同源、不进服务端日志、不与现有 `?` 查询参数冲突）；`src` = `location.origin + location.pathname + hash`，认证沿用同源 cookie（live 的 token → 303 set-cookie 流程对 iframe 同样成立）。
- 导航走官方入口：会话 `uiWorkspace.openSession(sessionId)`（服务名以实现期 `cordis_inspect_query` 实证为准），面板 `ctx.layout.selectPanel(id)` 且等待注册表含该键（`selectPanel` 对未知键抛错且不改选中，故须条件轮询等待）。
- 隐藏 chrome：先 `ctx.layout.toggleSidebar()`（官方收起），再注入 `<style data-fdx-pinned-tabs="embedded">` 以 `!important` 把 frame 内联 `grid-template-columns` 的首轨归零并 `display: none` 侧栏列。官方最小只能到 56px 窄轨，归零必须覆盖内联样式——这是本设计唯一一处覆盖官方内联样式的点，限定在嵌入实例内、限定在首轨，验收覆盖右侧栏开合；若破坏右栏轨道则降级为仅收起（56px 轨，README 记录）。

### D5：三种固定入口的实现路径
- 悬停 📌：注入官方导航行与会话行（只追加自有子节点），同时建立「行元素 → 目标标识」映射（WeakMap），供拖拽固定解析来源；`stopPropagation` 隔离官方行为；MutationObserver 自愈覆盖树虚拟化滚动补挂。
- 右键：走 `ctx.contextMenus` 官方扩展点贡献条目（Session 目标种类），官方其余条目照常；功能导航项若无等价目标种类则该入口缺席（悬停 📌 / 拖拽兜底）。备选「自绘菜单 + preventDefault」会压制官方重命名 / 删除条目——弃。
- 拖拽：document 捕获阶段 `dragstart` 记录来源（经 WeakMap 解析），页签栏作为 drop 目标按页签中点计算插入位；会话行沿用官方 `draggable`（仅可重排时具备），导航行由本插件补挂 `draggable` 并自愈。与 sidebar-menu-order 共用同一拖拽手势、以**落点**区分语义（落导航内 = 排序，落页签栏 = 固定），双方监听互不写对方 DOM。

### D6：导航共存 = 不拦截，订阅官方选中变化分流
- 订阅当前会话与 `activePanelId`：变为已固定目标 → 激活该页签（主面板保持隐藏；官方视图在隐藏状态下照常更新，接受一次隐藏渲染的代价）；变为非固定目标 → 全部失活、主区回官方视图。
- 页签激活不反向改写官方选中（零副作用，避免触发官方会话加载）。侧栏高亮跟随官方选中而非页签（原型中「已固定行高亮」仅为示意，不作为约束）。

### D7：持久化 = localStorage 单键 `fenix-pinned-tabs.v1`（ADR-009）
- `{ tabs: string[], active: string | null }`；空集不写键；恢复时丢弃官方目录中已不存在的会话页签并修正写回；损坏按空集；存储不可用降级会话内记忆。

### D8：文案经 `ctx.locale` 内联中英词典（而非仓内展示层插件的中文直出先例）
- 本插件页签栏是 React 插槽组件，接入 locale 服务成本极低，且符合 DSH「插件 UI 是宿主 UI 的一部分」实践；词典内联在 `client.js`（不新增 locale 目录，保持零构建单文件）。

### D9：关闭即销毁、无确认
- 关闭 = `iframe.remove()`（嵌入实例卸载、连接关闭）；固定集合可随时重建，原型定稿不加确认。

### D10：零构建形态（ADR-007 展示层分型）
- `client.js` 为 `window.__ModuleLoader__.load({ id, factory(require) { … } })` 模块，React 经 `require('react')` 取自浏览器模块表；`index.js` 空 `apply()`；`exports` 三入口指向包根源文件；无 `scripts.build`、无新增依赖。

## Risks / Trade-offs

- [资源：每页签一个完整 dsh web 实例（内存 / 独立 WebSocket）] → 仅固定项开实例、缺省空集；README 标注代价并给出实测（N 页签的内存与连接数）；页签数由用户自控；休眠 / 回收列为非目标后续项。
- [嵌入模式 `!important` 归零首轨可能破坏右侧栏轨道或官方布局] → 验收显式覆盖右栏开合 / 全屏；不通过即降级为仅收起（56px 轨）并记录。
- [`shell.bottom` 为 single 插槽] → 当前默认组合为空；若被抢占则按注册顺序，README 记录排查方法（组合 bundle 中的注册顺序）。
- [官方会话树虚拟化导致 📌 按钮闪断] → MutationObserver 自愈，允许一帧抖动（与 sidebar-tabs 已知限制同级）。
- [dsh 升级锚点漂移（centerCol / mainPanel / panelList / regionArea 键名或结构变化）] → 零注入 + 按锚点名限流 warn + 15s 宽限；README 签名字证与重钉指引（对齐 sidebar-tabs）。
- [页面刷新 = 全部 iframe 重载，固定集合大时启动变重] → 顺序恢复、各实例独立并行加载；空集缺省无代价；README 标注。
- [隐藏的官方主面板仍渲染官方选中会话，与某页签可能是同一会话 → 双份渲染] → 接受；用户只能在一处可见位置输入，无双发风险。
- [认证：非 loopback 访问下 settings 不可用] → 本插件不读写宿主 settings，不受影响；iframe 同源复用 cookie。
- [与 sidebar-menu-order 共用导航拖拽手势] → 落点语义分离（D5），共装回归显式覆盖。

## Migration Plan

- 全新插件，无数据迁移：按 plugin-rollout 口径安装（`pnpm add link:` + `cordis.patch.yml` insert 注册 + 重启 dsh web）；`python3 scripts/gen_plugin_docs.py` 重生成安装手册清单块。
- 回滚：插件清单 `enabled=false`（零动作）或移除条目；若异常卸载残留主面板内联 `display: none`，刷新页面即恢复（官方渲染不复用内联残留）。

## Open Questions

- 状态点「待处理 / 刚完成」的精确字段：以官方会话目录供侧栏行使用的状态字段为准（实现期实证），语义以 `specs/pinned-tabs`「页签状态标记」为准。
- `shell.bottom` 组件可用的根级 hooks 清单与 `uiWorkspace` 服务名：实现期经 `cordis_inspect_query` / 源码实证后钉入 README 签名字证。
