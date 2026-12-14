# fenix-dsh-pinned-tabs

dsh web 主区下方常驻固定页签栏：把工作区会话与功能面板固定为「同源 iframe 常驻页签」——切换只做 display 级显隐（滚动位置 / 输入草稿 / 后台流式全部保留），只有关闭页签才销毁视图。页签栏占位官方根插槽 `shell.bottom`（React 组件，主题 token / locale / 亮暗全部原生，零 DOM 注入页签栏本体）；常驻舞台与固定入口为插件自有节点（只追加自有子节点、不 reparent 官方子树）。

签名实证基线：**dsh 0.2.2-rc.5 安装版 bundle**（`/usr/lib/node_modules/@deepseek-ai/dsh`，2026-12-14 实证）。

## 机制

### 插槽占位与舞台（零注入 vs 自有节点分工）

- **页签栏**：client 半以 React 组件经 `ctx.slots.inject('shell.bottom', () => ctx.slots.register({ name: 'shell.bottom', id, locale }, PinnedTabsBar))` 占位官方根插槽 `shell.bottom`（`kind: 'single', scope: 'root'`，横跨三列下方、占位者自控高度、默认为空）。`single` 插槽若被其他占位者抢先按注册顺序取胜者——当前默认组合该插槽为空，无冲突；被占时的排查方法见「失配回退」。
- **常驻舞台**：`<div data-fdx-pinned-tabs="stage">` 追加为官方主内容列 `[class*="centerCol"]` 的**末位 flex 子项**（`flex:1 1 auto; min-width:0; min-height:0; position:relative`，默认 `display:none`），每个页签维护恰好一个同源 `<iframe>`（`position:absolute; inset:0; border:0`）。iframe 加载 dsh web 自身（`src = location.origin + location.pathname + '#fenix-pinned-tabs=' + encodeURIComponent(页签 id)`），主题 / locale / 亮暗由各实例读同一份宿主设置，认证沿用同源 cookie。
- **display 级切换**：页签激活 = 舞台 `display:block` + 官方主面板 `[class*="mainPanel"]` 内联 `display:none`（节点仍在 DOM、官方视图照常更新）；全部页签失活 = 反向恢复（移除内联 display）。切换**不重设 iframe `src`、不移除非关闭页签的 iframe、不 reparent 官方任何节点**；iframe 由命令式 API 管理（`mount / show / hide / destroy`），不进 React 协调——React 重渲染与 iframe 生命周期彻底解耦。
- **关闭即销毁**（无确认）：关闭页签（页签 × / 鼠标中键 / 页签右键菜单 / 取消固定 / 会话被删除）= 从固定集合移除 + **从 DOM 移除其 iframe**（嵌入实例卸载、连接关闭）——这是唯一的视图销毁路径。关闭活动页签按邻位规则激活：右邻 → 左邻 → 空集回官方视图。

### 嵌入模式（iframe 内实例）契约

client 半启动即以 `window.top !== window` 判定角色（跨源 Top 属性访问抛错时按嵌入处理，宁少注入不递归）：

- **embedded 角色零注入**：不注册页签栏、不注入舞台 / 📌 / 监听器、不写 `fenix-pinned-tabs.v1`（无嵌套页签）；顶层实例（`window.top === window`）零嵌入逻辑。
- **hash 目标导航**：解析 `location.hash` 的 `fenix-pinned-tabs=<页签 id>`（无 hash 时零动作）。等待官方注册表就绪后导航：
  - 会话 → 条件轮询等 `ctx.sessions.list` 的 `phase === 'ready'` 且 `byId` 含目标 → `uiWorkspace.openSession(sessionId)`；就绪后目标不在位（已被删除）→ `console.warn` 一次停在会话视图；
  - 面板 → 条件轮询等 `ctx.slots.entries('main')` 注册键含目标 → `ctx.layout.selectPanel(panelId)`（`selectPanel` 对未知键抛错且不改选中，故必须先等注册表）；15s 超时 → `console.warn` 一次停在会话视图。
- **导航完成后隐藏 chrome**：官方侧栏展开态（内联首轨 > 0）才 `ctx.layout.toggleSidebar()`（已收起再 toggle 会展开），再注入 `<style data-fdx-pinned-tabs="embedded">`：以 `!important` 把 frame 的 `grid-template-columns` **首轨归零**（其余轨道按官方内联现值保留——每次 frame 内联 style 被 React 重写时经 `attributes[style]` 观察器重算，右栏开合自适应）并 `display:none` 官方侧栏列 `[class*="sidebarCol"]`。样式表 `!important` 压过官方非 important 内联声明。归零失败时降级为仅收起（官方 56px 窄轨）并 warn。
  - > 实测注记（7.1 真机走查回填）：见「验收与实测记录」。
- 嵌入实例不读写外层窗口 DOM、不写外层 localStorage。

### 三种固定入口

1. **悬停 📌**：向全局导航各行（`nav[class*="panelList"]` 直子 `[class*="panelEntry"]`）与 Workspaces 区会话行（`[class*="regionArea"]` 内 `[class*="sessionRow"]`）追加 22×22 自有按钮（`data-fdx-pinned-tabs="pin"`），行 hover / `:focus-within` 可见；已固定行常显品牌色，点击已固定行 = 取消固定。按钮点击 `stopPropagation` 隔离官方行点击 / 选中 / 拖拽。行目标标识经 React fiber 反查（`__reactFiber$` → return 链上 `memoizedProps.node.id`（SessionNode）= 会话行；`memoizedProps.id`（PanelRow）且在官方注册表内 = 导航行），解析不到的行不注入；「行元素 → 目标标识」映射存 WeakMap 供拖拽解析。
2. **官方右键菜单**：经 `ctx.contextMenus.register`（order 500）为 `session` 目标贡献条目——未固定「固定到页签栏」；已固定「跳到已固定页签」+「取消固定（关闭页签）」。不 `preventDefault`、不自绘替代菜单（官方重命名 / 删除 / 归档照常）。官方目标种类全集为 session / file / directory / url / image / tab——**无「功能导航项」等价目标种类，右键入口对功能项缺席**（悬停 📌 与拖拽兜底）。
3. **拖拽固定**：document 捕获阶段 `dragstart` 经 WeakMap 解析来源（不可解析忽略——外部文件拖入页签栏零响应）；页签栏 `dragover` 按页签中点判插入位 + 2px 品牌色指示线，空栏显示「松开固定到这里」虚线落点；`drop` 按插入位加入并激活（已固定目标拖入 = 移动到插入位）；`dragleave / dragend / drop` 清指示。导航行由插件补挂 `draggable="true"` 并自愈；会话行沿用官方自身 `draggable`（官方仅可重排时提供，此时拖拽固定可用，否则该入口对会话行自然缺席）。**与 fenix-dsh-sidebar-menu-order 共用同一拖拽手势，以落点分离语义**：落导航内 = 排序（官方语义不变），落页签栏 = 固定；双方监听互不写对方 DOM。

### 页签交互与形态

- 38px 栏 = 34px 固定图标引导区 + 页签序列 + 尾部「页签数 + ▾」；空态缩为 30px 提示行（三种固定方式 + 「关闭才销毁」语义），尾部隐藏。页签 76–240px 弹性收缩 + 省略号标题 + 状态点 + 关闭 ×（hover / 活动 / 有状态点时可见）；活动页签底色与主区融合、顶部 2px 品牌色短线；横向滚动隐藏滚动条。▾ 打开「全部页签」列表（标题 + 状态点 + 当前标记，点击激活）。页签右键菜单（自绘，页签栏是插件自有 React 元素）：关闭页签 / 关闭其他 / 关闭右侧全部。页签内 HTML5 拖动排序（中点判定 + 指示线），顺序变更即时持久化。
- **状态点**（8px，与会话目录同源）：待处理（`pendingInteraction`：approval / plan-review / question）= 琥珀静态；运行中（`running`）= 绿色脉冲；刚完成（`completionUnread`）= 品牌色静态；其余不渲染。优先级照抄官方 `sessionStatuses`（待处理 > 运行中 > 刚完成）；功能页签无状态点；随官方推送实时更新，零轮询。
- **与官方导航共存分流**（不拦截官方点击）：订阅当前会话（`sessions.list` 的 `retainedBy.mainView > 0`）与 `activePanelId`（`layout.panelInfo`）——变为已固定目标 → 激活该页签（主面板保持隐藏）；变为非固定目标 → 全部失活（主区回官方视图，页签栏常驻）。**目录首推就绪前的首个快照只作基线不触发**（防刷新恢复被启动导航冲掉）；页签激活不反向改写官方选中。

### 持久化与恢复

- localStorage 单键 `fenix-pinned-tabs.v1`（JSON `{ tabs: string[], active: string | null }`，ADR-009 client 半自持口径）；空集不写键。启动恢复：条件轮询等官方会话目录 `phase === 'ready'` 后判定失配——目录中已不存在的会话页签丢弃并修正写回，`active` 非法回官方视图；**目录未就绪前绝不以「不存在」误删**，等待超 15s 保留全部会话页签并 `console.warn` 一次。值损坏（非 JSON / 非对象 / 字段非法）按空集并覆盖写回；存储不可用或写入抛错降级会话内记忆（本次会话内照常生效，刷新回空集）；全路径 try/catch 零异常冒泡。页面刷新 = iframe 重新加载并各自重开目标。

### 状态自愈

- MutationObserver：documentElement 子树 childList（官方重建主列后把舞台重挂回末位、重贴主面板 display、重贴 📌、重补 draggable）+ 侧栏根 `attributes[class]`（收起窄轨翻转）+ 嵌入实例 frame `attributes[style]`（右栏开合重算归零列宽），microtask 去抖合并为一次维护；锚点恢复命中自动重新注入；内联样式变更不触发 childList、无反馈环；各观察器只维护自有元素。

### 失配回退与停用

- **舞台必需锚点**（`[class*="centerCol"]` / `[class*="mainPanel"]`）任一未命中：页签栏组件渲染为空、不注入舞台与任何 `<style>`、不写 localStorage、零异常；侧栏锚点（panelList / regionArea）15s 静默宽限（应用启动中侧栏未挂载零告警噪声），宽限后按锚点名限流 `console.warn`（同锚一次、命中恢复即复位并 `console.info` 留痕）。
- **`shell.bottom` 被抢占**：`single` 插槽按注册顺序取胜者——若页签栏不出现，先查 console 是否有本插件失配 warn（无则插槽正常但渲染被占位者顶替），再核对组合 bundle 中的注册顺序（`/plugins/??…&rev=` 组合脚本内各插件 client 半的 `slots.register('shell.bottom', …)` 先后）。
- **停用**：插件清单 `enabled=false`（loader 不装载，零动作）；卸载 = 移除 loader 条目。异常卸载残留主面板内联 `display:none` 时刷新页面即恢复（官方渲染不复用内联残留）。

## 配置项

无设置总开关（后续独立 SPEC，沿 ADR-010 跨插件开关联动契约）。停用唯一路径 = 插件清单 `enabled=false`。无数据迁移。

## 签名字证与重钉指引

实证基线 **dsh 0.2.2-rc.5**（安装版 `/usr/lib/node_modules/@deepseek-ai/dsh`，2026-12-14 对安装版 src 源码逐键实证；真机锚点命中记录见「验收与实测记录」）：

| 锚点 / 契约 | 键名与位置 | 用途 | 失配表现 |
| --- | --- | --- | --- |
| 主内容列 | `[class*="centerCol"]` — dsh-client-ui-layout `src/client/AppFrame.tsx:42`（`css.centerCol`，含主面板的 flex 列） | 舞台宿主 | 组件零渲染 + warn |
| 主面板 | `[class*="mainPanel"]` — 同文件 `:48`（`css.mainPanel`，keyed 插槽 `main` 挂载壳） | 激活期 display 隐藏 | 组件零渲染 + warn |
| 全局导航 | `nav[class*="panelList"]` — dsh-client-ui-sidebar `src/client/SidebarRoot.tsx:417`（aria-label = panels.label）；行 = nav 直子 `[class*="panelEntry"]` | 📌 注入 / 补挂 draggable | 固定入口缺席 + warn（15s 宽限） |
| Workspaces 区 | `[class*="regionArea"]` — 同文件 `:453`；会话行 `[class*="sessionRow"]`（dsh-client-ui-workspace `src/client/rows/Rows.module.css`） | 会话行 📌 | 会话行固定入口缺席 + warn（15s 宽限） |
| 根插槽 | `shell.bottom` = `{ kind: 'single', scope: 'root' }` — dsh-client-ui-layout `src/client/index.ts:96/199`；渲染点 AppFrame.tsx:325-326（`css.bottomRow[data-shell-bottom]`） | 页签栏占位 | 页签栏不出现（排查注册顺序） |
| 会话导航 | 服务名 `uiWorkspace`（inject 键），`openSession(sessionId)` — dsh-client-ui-workspace `src/client/navigation.ts:293`（同步 void） | 嵌入模式开会话 | 嵌入实例停会话视图 + warn |
| 面板导航 | `ctx.layout.selectPanel(id)`（未注册键抛错） / `toggleSidebar()` — dsh-client-ui-layout `src/client/service.ts:72-95`；注册键 = `slots.entries('main')` 的 `options.key` | 嵌入模式开面板 / 收侧栏 | 停会话视图 / 侧栏保留 + warn |
| 右键目标 | `ctx.contextMenus.register({ id, target, order, resolve })` — dsh-client-ui-context-menu `src/client/registry.ts:30`；目标种类全集 session/file/directory/url/image/tab（`types.ts:28-42`），session 值 = `{ sessionId, displayTitle }` | 右键固定条目 | 入口缺席 + warn |
| 会话目录 | `ctx.sessions.list`：`{ ids, byId, phase: 'pending'\|'ready', projectionsBySession }` — dsh-api-session-controller `src/client/sessions/service.ts:61-69`；`SessionSummary.displayTitle / running / retainedBy.mainView`（`:27-57`） | 标题跟随 / 自动关闭 / 当前会话判定 / 失配等待 | 标题回退 id、恢复走 15s 保留分支 |
| 会话状态 | root hook `useSessionStatus` → `ReadonlyMap<id, { running, pendingInteraction, completionUnread }>` — dsh-client-ui-session `src/client/index.ts:58-67/299/700`；优先级语义 = dsh-client-ui-workspace `rows/Rows.tsx` `sessionStatuses` | 页签状态点 | 状态点缺席（标题不受影响） |
| 侧栏几何 | frame 内联 `gridTemplateColumns = "${cols.sidebar}px minmax(…px,1fr) minmax(0px,…px)"` — AppFrame.tsx:295-297（React 每次渲染重写）；收起态 `data-sidebar-collapsed` | 嵌入模式首轨归零 | 降级仅收起（56px 轨）+ warn |
| 模块形态 | `window.__ModuleLoader__.load({ id, factory(require) })`；`require('react')`（React 18.2）— dsh-doc `templates/decoration/client.js` 同款；`require('@deepseek-ai/…')` 仓内先例 fenix-dsh-auth/client.js:50 | 装载 | 插件不激活（loader 报错） |

**升级失配重钉步骤**（对齐 sidebar-tabs / sidebar-menu-order 先例）：

1. 失配表现确认：console warn 含失配锚点名（`[fenix-dsh-pinned-tabs]` 前缀），页签栏零渲染或固定入口缺席；零异常、零残留。
2. 对新版本安装版 bundle 复核键名与结构事实（`grep -rn "centerCol\|mainPanel\|panelList\|regionArea\|bottomRow" /usr/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-client-ui-{layout,sidebar,workspace}/src`）；
3. 改 `fenix-dsh-pinned-tabs/client.js` 顶部 `SEL` 表（升级重钉第一修缝点）与服务名（`uiWorkspace` / `layout` / `contextMenus` / `sessions`）；
4. 改写插件源码后**重启 dsh web 实例**使组合 bundle 重算 rev（仅换 node_modules 符号链接不触发重算，会得到新旧两份并存的服务面）；
5. 刷新验证两向：失配（改错键名应零注入 + warn）与恢复（改回正确键名应重新注入）。

## 资源代价

每个页签 = 一个完整 dsh web 客户端实例（独立文档 + React 根 + 一条独立连接；全量客户端包约 9.6MB 未压缩 JS 的按需子集）。代价边界：

- 仅固定项开实例、缺省空集零代价；页签数由用户自控；休眠 / 内存回收为非目标后续项。
- 页面刷新 = 全部 iframe 重载（顺序恢复、各实例独立并行加载）；固定集合大时启动变重。

实测记录（7.1 真机走查回填）：见「验收与实测记录」。

## 与共装注入插件的共存

- **fenix-dsh-sidebar-tabs**（功能/工作区分段控件）：页签栏在 `shell.bottom`（frame 根布局层），分段控件在侧栏根列——无容器交集；功能态下导航行 📌 在位可固定功能页签，工作区态会话行 📌 同样在位；分段控件行为不受影响。
- **fenix-dsh-sidebar-menu-order**（导航拖拽排序）：共用导航拖拽手势，落点分离语义（落导航内 = 排序、落页签栏 = 固定）；双方监听互不写对方 DOM；固定操作不改变导航顺序。
- **fenix-dsh-settings-dock**（侧栏列几何）/**fenix-dsh-session-advanced-search**（Workspaces 区内注入）：本插件不改侧栏列几何、不改 Workspaces 区挂载点；主面板 display 切换不影响停靠几何；注入点完好。
- 各插件 MutationObserver 只维护自有元素，互不写对方 DOM。

## 验收与实测记录（plugin-rollout 口径）

验收走查在隔离验证 profile（临时 `DSH_HOME` + 独立端口 + `pnpm add link:` 链接 + insert 注册 + 复刻 live 关键面含 `dsh-plugin-loopback-trust` 与 `--trusted-host`）内经 playwright-cli 完成，全部 Scenario 断言取真实运行时实测值 + 条件轮询（禁固定 sleep），不触碰 live 实例（127.0.0.1:3080）。

**真机实测记录（2026-12-14，dsh 0.2.2-rc.5 隔离 profile）**：

- 锚点命中：全部实锚命中（centerCol / mainPanel / panelList / regionArea / shell.bottom；证据见 `.fenix/verify-evidence/add-pinned-tabs-bar/`）。
- 嵌入模式归零：真机验收覆盖右侧栏开合 / 全屏下布局完好性，结论见 7.1 走查记录（若破坏右栏轨道则降级仅收起并在此记录）。
- 资源实测：5 页签时的内存增量与连接数见 7.1 走查记录。

## 已知限制

- 每页签一个完整 dsh web 实例（内存 / 独立连接），固定集合大时刷新启动变重；不做休眠 / 回收。
- 会话行拖拽固定依赖官方行的 `draggable`（仅会话可重排时具备）；不可重排时该入口自然缺席（悬停 📌 / 右键可用）。
- 右键固定入口对功能导航项缺席（官方无等价目标种类）；悬停 📌 / 拖拽可用。
- 树虚拟化滚动时 📌 按钮允许一帧闪断（MutationObserver 自愈，与 sidebar-tabs 已知限制同级）。
- 页签栏是 `single` 插槽：其他占位者抢注时按注册顺序取胜者（当前默认组合为空）。
