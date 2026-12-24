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
  - > 实测注记（7.1 真机走查回填，dsh 0.2.2-rc.5）：归零成功，computed `grid-template-columns` = `0px 1000px 0px`、侧栏列 `display: none`；打开右侧栏后官方内联写为 `56px minmax(400px, 1fr) minmax(0px, 450px)`，插件重算为 `0px 550px 450px`（右栏 450px 保留、中列 550px），关闭后回 `0px 1000px 0px`，布局完好、未落降级。
- 嵌入实例不读写外层窗口 DOM、不写外层 localStorage。

### 桌面版（dsh Desktop / Electron）适配（0.2.4）

桌面版页面经 `dsh-app://app/` 自定义协议装载，web 入口的启动注入（`__ModuleLoader__` 门面脚本、
`/plugins/??@deepseek-ai/dsh-client-modules/client.js`、`__DSH_BOOT__` 等 global 行）**不由 HTML 携带**，
而由主框架 preload 暴露的 `window.dshDesktopBoot.ready()` 向主进程索取后 `applyIndexInjections` 写入；
协议 HTML 只在 `<head>` 顶部注入门闩 `globalThis.__DSH_BOOT_READY__ = Promise.withResolvers()`，入口
`run()` 先 `await` 该门闩。主窗口 `webPreferences` 未开 `nodeIntegrationInSubFrames` → **preload 只在主框架
运行**，嵌入 iframe 内 `dshDesktopBoot` 缺席 → 入口走非桌面分支并停在门闩上永不出队（子框架既无人注入
也无人放行）→ 嵌入实例永停「Loading plugins…」、页签永久「正在打开」、主面板持续隐藏（用户感知
「桌面上页签点不动」；web 下宿主 HTML 自带全部注入，故无此问题）。

- **顶层实例代行 preload 职责**（`attachDesktopBootProxy` / `desktopBootProxy`）：每条 iframe 创建路径
  （预热 spare、常规挂载；备用复用沿用 spare 已挂监听）在设 `src` 前挂 `load` 监听；`load` 后若 iframe
  窗口有可放行的 `__DSH_BOOT_READY__` 门闩且尚无 `__ModuleLoader__`，则向其重放同一次 `desktop.ready()`
  的注入行（与入口 desktop 分支同语义：`global` / `script` / `script-src`（await onload）/ `style` /
  `html`，`script-preload` 忽略），写入同款 `__DSH_TRANSPORT__ = { ownsHost: true, streamBaseUrl }`，按引用
  共享 preload 桥接对象（`__DSH_LOCALE__` / `dshPlatform` / 目录选择 / `dshOnboarding` / `dshDesktopBoot`），
  `dshDesktop` 逐成员转发但**剔除 `textures`**（主框架单消费者；整份共享会抛 `Shared textures already
  have a consumer`；纯 `{ protocolVersion }` 存根则官方 shortcuts 在桌面 UA 下硬要 `dshDesktop.keyboard`
  而失败、全部依赖级联 pending），复制 `html[data-platform]`（同 preload `markDocumentPlatform`）、不复制
  `data-windows-titlebar`（窗口标题栏属顶层，页签内不该有 40px 拖拽条），最后放行门闩；失败则拒决门闩
  （入口按启动失败呈现）并限流 warn 一次。已启动文档（同文档二次 `load`）只放行不重放。
- 嵌入 URL 形态不变（仍为 `dsh-app://app/#fenix-pinned-tabs=<目标>`），hash 导航 / 备用复用 / 就绪握手
  全部沿用；web（无 `dshDesktopBoot`）零动作。
- 真机实证（2026-12-24，dsh Desktop 0.3.0-rc.5 Windows，win-test 工位 RDP 会话 + CDP）：修复前嵌入
  iframe 停「Loading plugins…」、`__ModuleLoader__` / `__DSH_BOOT__` / preload 桥全部 `undefined`；修复后
  两页签（有标题会话 + 未命名会话）刷新恢复 3–5.8s 全就绪、`navigated` 正常发出，真实鼠标
  （xdotool → RDP → 窗口）点击页签 / 主视图页签 / 已固定会话行 / 侧栏「功能 / 工作区」全部生效，零 pageerror。

### 三种固定入口

1. **悬停 📌**：向全局导航各行（`nav[class*="panelList"]` 直子 `[class*="panelEntry"]`）与 Workspaces 区会话行（`[class*="regionArea"]` 内 `[class*="sessionRow"]`）追加 22×22 自有按钮（`data-fdx-pinned-tabs="pin"`），行 hover / `:focus-within` 可见；已固定行常显品牌色，点击已固定行 = 取消固定。导航行内官方 hover 显现的取消固定钮（`[class*="panelUnpin"]`，absolute 贴行右缘）与流内行尾 📌 同位叠压（定位层恒压 static 层、click 被官方钮拦截），有此钮的行 📌 贴避让偏移右移 32px 与官方钮并列，无此钮的行保持贴右缘；会话行无此类钮不受影响。按钮点击 `stopPropagation` 隔离官方行点击 / 选中 / 拖拽。行目标标识经 React fiber 反查（`__reactFiber$` → return 链上 `memoizedProps.node.id`（SessionNode）= 会话行；`memoizedProps.id`（PanelRow）且在官方注册表内 = 导航行），解析不到的行不注入；「行元素 → 目标标识」映射存 WeakMap 供拖拽解析。
2. **官方右键菜单**：经 `ctx.contextMenus.register`（order 500）为 `session` 目标贡献条目——未固定「固定到页签栏」；已固定「跳到已固定页签」+「取消固定（关闭页签）」。不 `preventDefault`、不自绘替代菜单（官方重命名 / 删除 / 归档照常）。官方目标种类全集为 session / file / directory / url / image / tab——**无「功能导航项」等价目标种类，右键入口对功能项缺席**（悬停 📌 与拖拽兜底）。
3. **拖拽固定**：document 捕获阶段 `dragstart` 经 WeakMap 解析来源（不可解析忽略——外部文件拖入页签栏零响应）；页签栏 `dragover` 按页签中点判插入位 + 2px 品牌色指示线，空栏显示「松开固定到这里」虚线落点；`drop` 按插入位加入并激活（已固定目标拖入 = 移动到插入位）；`dragleave / dragend / drop` 清指示。导航行由插件补挂 `draggable="true"` 并自愈；会话行沿用官方自身 `draggable`（官方仅可重排时提供，此时拖拽固定可用，否则该入口对会话行自然缺席）。**与 fenix-dsh-sidebar-menu-order 共用同一拖拽手势，以落点分离语义**：落导航内 = 排序（官方语义不变），落页签栏 = 固定；双方监听互不写对方 DOM。

### 页签交互与形态

- 38px 栏 = 34px 固定图标引导区 + 页签序列 + 尾部「页签数 + ▾」；空态缩为 30px 提示行（三种固定方式 + 「关闭才销毁」语义），尾部隐藏。页签 76–240px 弹性收缩 + 省略号标题 + 状态点 + 关闭 ×（hover / 活动 / 有状态点时可见）；活动页签底色与主区融合、顶部 2px 品牌色短线；横向滚动隐藏滚动条。▾ 打开「全部页签」列表（标题 + 状态点 + 当前标记，点击激活）。页签右键菜单（自绘，页签栏是插件自有 React 元素）：关闭页签 / 关闭其他 / 关闭右侧全部。页签内 HTML5 拖动排序（中点判定 + 指示线），顺序变更即时持久化。
- **状态点**（8px，与会话目录同源）：待处理（`pendingInteraction`：approval / plan-review / question）= 琥珀静态；运行中（`running`）= 绿色脉冲；刚完成（`completionUnread`）= 品牌色静态；其余不渲染。优先级照抄官方 `sessionStatuses`（待处理 > 运行中 > 刚完成）；功能页签无状态点；随官方推送实时更新，零轮询。
- **与官方导航共存分流**（不拦截官方点击）：订阅当前会话（`sessions.list` 的 `retainedBy.mainView > 0`）与 `activePanelId`（`layout.panelInfo`）——变为已固定目标 → 激活该页签（主面板保持隐藏）；变为非固定目标 → 全部失活（主区回官方视图，页签栏常驻）。**目录首推就绪前的首个快照只作基线不触发**（防刷新恢复被启动导航冲掉）；页签激活不反向改写官方选中。**服务级导航让位**（2026-12-18）：`layout.selectPanel` / `uiWorkspace.openSession / startSession / openWorkspace` 被包装——有页签活动时任何主区导航请求先「目标已固定 → 激活对应页签，否则回主视图」再走原方法，补齐共存分流的两类盲区（目标已是官方当前：新会话复用空白会话、官方面板已是目标面板时 bridge `navigatePanel` 同面板空转；不经侧栏行的入口：工作区行「+」、深链 / 后退前进、其它插件的服务调用）。让位逻辑挂在页面级持有者 `window.__fdxPinnedTabsHolder.yieldTo` 上：bridge 装配时捕获本插件的 `selectPanel` 包装作为 `original` 直调，条目热重载后旧包装仍在调用链里，经持有者转发落到当前存活实例。**启动期不让位窗口**（恢复完成后 8s）：官方启动恢复与 bridge boot 落点（`startSession`、按自身写回的地址栏回放 `openSession`）不是用户意图，窗口内服务级导航与共存分流只更新基线，不冲掉刷新恢复的活动页签。

### 持久化与恢复

- localStorage 单键 `fenix-pinned-tabs.v1`（JSON `{ tabs: string[], active: string | null }`，ADR-009 client 半自持口径）；空集不写键。启动恢复：条件轮询等官方会话目录 `phase === 'ready'` 后判定失配——目录中已不存在的会话页签丢弃并修正写回，`active` 非法回官方视图；**目录未就绪前绝不以「不存在」误删**，等待超 15s 保留全部会话页签并 `console.warn` 一次。值损坏（非 JSON / 非对象 / 字段非法）按空集并覆盖写回；存储不可用或写入抛错降级会话内记忆（本次会话内照常生效，刷新回空集）；全路径 try/catch 零异常冒泡。页面刷新 = iframe 重新加载并各自重开目标。

### 状态自愈

- MutationObserver：documentElement 子树 childList（官方重建主列后把舞台重挂回末位、重贴主面板 display、重贴 📌、重补 draggable）+ 侧栏根 `attributes[class]`（收起窄轨翻转）+ 嵌入实例 frame `attributes[style]`（右栏开合重算归零列宽），microtask 去抖合并为一次维护；锚点恢复命中自动重新注入；内联样式变更不触发 childList、无反馈环；各观察器只维护自有元素。

### 失配回退与停用

- **舞台必需锚点**（`[class*="centerCol"]` / `[class*="mainPanel"]`）任一未命中：页签栏组件渲染为空、不注入舞台与任何 `<style>`、不写 localStorage、零异常；侧栏锚点（panelList / regionArea）15s 静默宽限（应用启动中侧栏未挂载零告警噪声），宽限后按锚点名限流 `console.warn`（同锚一次、命中恢复即复位并 `console.info` 留痕）。
- **`shell.bottom` 被抢占**：`single` 插槽按注册顺序取胜者——若页签栏不出现，先查 console 是否有本插件失配 warn（无则插槽正常但渲染被占位者顶替），再核对组合 bundle 中的注册顺序（`/plugins/??…&rev=` 组合脚本内各插件 client 半的 `slots.register('shell.bottom', …)` 先后）。
- **停用**：插件清单 `enabled=false`（loader 不装载，零动作）；卸载 = 移除 loader 条目。异常卸载残留主面板内联 `display:none` 时刷新页面即恢复（官方渲染不复用内联残留）。

### 在场公告（0.7.0，`plugin-presence-protocol`）

本插件 client 半向跨插件「已加载」登记表公告自身，供 fenix-dsh-chat-polish 设置
分区判定第 8 行「固定页签栏空态提示行」（featureId `pinned-tabs-empty-bar`）的显隐
（开关对着不在场的插件会让用户误判「插件没生效 / 没打包」）：

- **公告时机 = 注入生效**：必需锚点（`centerCol` / `mainPanel`）全部命中、舞台与
  style 注入调用完成之后公告 `loaded: true`（公告点在 maintain 的 stageOk 分支
  注入之后，不在锚点转 OK 与注入之间）；嵌入实例（iframe 内）只写自身
  `globalThis`，与父窗口登记表互不可见，属预期；
- **撤销时机**：已公告后锚点转失配，或插件 dispose（含 HMR 换代，随 shell
  activation `ctx.effect` 清理收敛）时撤销（`loaded: false`）；失配零注入退出路径
  从未公告、无事件；
- **协议常量**（与消费侧 chat-polish、公告侧 fenix-dsh-sidebar-tabs 三处逐字一致，
  各插件 tests 源码钉兜底）：登记表 `globalThis.__fenixPluginPresence`
  （`Set<插件包名>`）、事件 `window` CustomEvent `fenix-plugin-presence`
  （`detail: { name, loaded }`）；
- **对 chat-polish 无反向依赖**：公告链路全 try/catch 零异常外溢；消费侧缺席或
  旧版（无协议）互不影响——公告是增强面，本插件功能不依赖任何消费侧存在。

## 配置项

无设置总开关（后续独立 SPEC，沿 ADR-010 跨插件开关联动契约）。停用唯一路径 = 插件清单 `enabled=false`。无数据迁移。

## 签名字证与重钉指引

实证基线 **dsh 0.2.2-rc.5**（安装版 `/usr/lib/node_modules/@deepseek-ai/dsh`，2026-12-14 对安装版 src 源码逐键实证 + 隔离 profile 真机命中实证：centerCol / mainPanel / sidebarCol / panelList / regionArea / shell.bottom 六锚全部实锚命中）：

| 锚点 / 契约 | 键名与位置 | 用途 | 失配表现 |
| --- | --- | --- | --- |
| 主内容列 | `[class*="centerCol"]` — dsh-client-ui-layout `src/client/AppFrame.tsx:42`（`css.centerCol`，含主面板的 flex 列） | 舞台宿主 | 组件零渲染 + warn |
| 主面板 | `[class*="mainPanel"]` — 同文件 `:48`（`css.mainPanel`，keyed 插槽 `main` 挂载壳） | 激活期 display 隐藏 | 组件零渲染 + warn |
| 全局导航 | `nav[class*="panelList"]` — dsh-client-ui-sidebar `src/client/SidebarRoot.tsx:417`（aria-label = panels.label）；行 = nav 直子 `[class*="panelEntry"]` | 📌 注入 / 补挂 draggable | 固定入口缺席 + warn（15s 宽限） |
| 导航行取消固定钮（软锚） | `[class*="panelUnpin"]` — dsh-client-ui-sidebar PanelRow 行内 button，`position:absolute` 贴行右缘 28×28、hover 显现（`hHd-Xa_panelUnpin`，rc.5 真机实证 @241,196）；官方钉死面板行（如 Plugins）无此钮 | 导航行 📌 避让判定（有此钮的行贴 `data-fdx-pinned-tabs-offset` 右移 32px，防同位叠压 click 被官方钮拦截） | 避让失效 → 📌 恒贴行右缘；若新版官方钮仍为 absolute 右缘形态则遮挡回归（现象 = 导航行固定入口点击无响应） |
| Workspaces 区 | `[class*="regionArea"]` — 同文件 `:453`；会话行 `[class*="sessionRow"]`（dsh-client-ui-workspace `src/client/rows/Rows.module.css`） | 会话行 📌 | 会话行固定入口缺席 + warn（15s 宽限） |
| 根插槽 | `shell.bottom` = `{ kind: 'single', scope: 'root' }` — dsh-client-ui-layout `src/client/index.ts:96/199`；渲染点 AppFrame.tsx:325-326（`css.bottomRow[data-shell-bottom]`） | 页签栏占位 | 页签栏不出现（排查注册顺序） |
| 会话导航 | 服务名 `uiWorkspace`（inject 键），`openSession(sessionId)` — dsh-client-ui-workspace `src/client/navigation.ts:293`（同步 void） | 嵌入模式开会话 | 嵌入实例停会话视图 + warn |
| 面板导航 | `ctx.layout.selectPanel(id)`（未注册键抛错） / `toggleSidebar()` — dsh-client-ui-layout `src/client/service.ts:72-95`；注册键 = `slots.entries('main')` 的 `options.key` | 嵌入模式开面板 / 收侧栏 | 停会话视图 / 侧栏保留 + warn |
| 右键目标 | `ctx.contextMenus.register({ id, target, order, resolve })` — dsh-client-ui-context-menu `src/client/registry.ts:30`；目标种类全集 session/file/directory/url/image/tab（`types.ts:28-42`），session 值 = `{ sessionId, displayTitle }` | 右键固定条目 | 入口缺席 + warn |
| 会话目录 | `ctx.sessions.list`：`{ ids, byId, phase: 'pending'\|'ready', projectionsBySession }` — dsh-api-session-controller `src/client/sessions/service.ts:61-69`；`SessionSummary.displayTitle / running / retainedBy.mainView`（`:27-57`） | 标题跟随 / 自动关闭 / 当前会话判定 / 失配等待 | 标题回退 id、恢复走 15s 保留分支 |
| 会话状态 | root hook `useSessionStatus` → `ReadonlyMap<id, { running, pendingInteraction, completionUnread }>` — dsh-client-ui-session `src/client/index.ts:58-67/299/700`；优先级语义 = dsh-client-ui-workspace `rows/Rows.tsx` `sessionStatuses` | 页签状态点 | 状态点缺席（标题不受影响） |
| 侧栏列 | `[class*="sidebarCol"]` — dsh-client-ui-sidebar `SidebarRoot.tsx`；与 `centerCol` 同帧 | 嵌入模式隐藏侧栏列 | 归零失败降级（56px 轨）+ warn |
| 侧栏几何 | frame 内联 `gridTemplateColumns = "${cols.sidebar}px minmax(…px,1fr) minmax(0px,…px)"` — AppFrame.tsx:295-297（React 每次渲染重写）；收起态 `data-sidebar-collapsed` | 嵌入模式首轨归零 | 降级仅收起（56px 轨）+ warn |
| 模块形态 | `window.__ModuleLoader__.load({ id, factory(require) })`；`require('react')`（React 18.2）— dsh-doc `templates/decoration/client.js` 同款；`require('@deepseek-ai/…')` 仓内先例 fenix-dsh-auth/client.js:50 | 装载 | 插件不激活（loader 报错） |
| 启动恢复（竞争源，fix 轮实证 2026-12-15） | `restoreSelection()` — dsh-client-ui-workspace `src/client/navigation.ts:445/465`：每个新客户端实例（含每个嵌入 iframe）启动自动恢复上次选中会话（`replaceMain` → mainView 引用） | 嵌入打开稳定化的 R 识别（`currentSessionIdOf` 即 mainView 判定） | 恢复延迟落地 → 稳定化探针读不到 R（已以有界等 mainView 落地覆盖；失配降级直开 + warn） |
| 引用分配器（嵌入稳定化依赖，fix 轮实证） | `sessions.retain(id, { source })` → `SessionReference { ready: Promise, release() }` — dsh-api-session-controller `src/client/sessions/service.ts:301-327`（`manager.get(id).open()` 共享同一 body open，自有 ready resolve 蕴含此前 pending ready 全已决） | 路径 B：openSession 前等启动恢复会话 R 的 body 就绪，消除 sidebar-right 视图引用 ready 未决被释放的 `Session reference … is released` 控制台错误 | 形状漂移 → 零异常降级直接 openSession（warn 一次） |
| sidebar-right 会话视图（错误签名宿主） | `SidebarSessionView` — dsh-client-ui-sidebar-right `src/client/session-view.ts:34`（`reference.ready.catch(console.error('Sidebar Session opening failed', …))`）；选择驱动 `uiSession.adapter.current` → `views.select`（`index.ts:120`） | 理解引用释放竞争链路（README「已知问题与修复记录」③） | 竞争复现（无稳定化时）；插件侧不依赖其形状 |

**升级失配重钉步骤**（对齐 sidebar-tabs / sidebar-menu-order 先例）：

1. 失配表现确认：console warn 含失配锚点名（`[fenix-dsh-pinned-tabs]` 前缀），页签栏零渲染或固定入口缺席；零异常、零残留。
2. 对新版本安装版 bundle 复核键名与结构事实（`grep -rn "centerCol\|mainPanel\|panelList\|regionArea\|bottomRow" /usr/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-client-ui-{layout,sidebar,workspace}/src`）；
3. 改 `fenix-dsh-pinned-tabs/client.js` 顶部 `SEL` 表（升级重钉第一修缝点）与服务名（`uiWorkspace` / `layout` / `contextMenus` / `sessions`）；
4. 改写插件源码后**重启 dsh web 实例**使组合 bundle 重算 rev（仅换 node_modules 符号链接不触发重算，会得到新旧两份并存的服务面）；
5. 刷新验证两向：失配（改错键名应零注入 + warn）与恢复（改回正确键名应重新注入）。

## 资源代价

每个页签 = 一个完整 dsh web 客户端实例（独立文档 + React 根 + 一条独立连接；全量客户端包约 9.6MB 未压缩 JS 的按需子集）。代价边界：

- 仅固定项开实例、缺省空集零代价（预热 spare 常驻一个，经共享键中性化后停在空白页、不渲染任何会话，2026-12-17 起）；页签数由用户自控；休眠 / 内存回收为非目标后续项。
- 页面刷新 = 全部 iframe 重载（顺序恢复；实例启动串行化——前一个嵌入实例装载完成后才创建下一个，避免争用共享键 `dsh.sessions.current`）；固定集合大时启动变重。

实测记录（7.1 真机走查回填，2026-12-14，dsh 0.2.2-rc.5 隔离 profile，headless Chromium 1280×720）：0 页签基线浏览器进程树 RSS 680,148 KB、ESTAB（:3444）4 条；固定 5 页签（2 面板 + 3 会话）并全部加载完成后 RSS 808,804 KB（增量 128,656 KB ≈ 125.6 MiB），ESTAB 24 条（增量 20 条 ≈ 每 iframe 4 条连接），5 个 iframe 均命中嵌入模式样式且侧栏列隐藏。

## 与共装注入插件的共存

- **fenix-dsh-sidebar-tabs**（功能/工作区分段控件）：页签栏在 `shell.bottom`（frame 根布局层），分段控件在侧栏根列——无容器交集；功能态下导航行 📌 在位可固定功能页签，工作区态会话行 📌 同样在位；分段控件行为不受影响。
- **fenix-dsh-sidebar-menu-order**（导航拖拽排序）：共用导航拖拽手势，落点分离语义（落导航内 = 排序、落页签栏 = 固定）；双方监听互不写对方 DOM；固定操作不改变导航顺序。
- **fenix-dsh-settings-dock**（侧栏列几何）/**fenix-dsh-session-advanced-search**（Workspaces 区内注入）：本插件不改侧栏列几何、不改 Workspaces 区挂载点；主面板 display 切换不影响停靠几何；注入点完好。
- 各插件 MutationObserver 只维护自有元素，互不写对方 DOM。

## 验收与实测记录（plugin-rollout 口径）

验收走查在隔离验证 profile（临时 `DSH_HOME` + 独立端口 + `pnpm add link:` 链接 + insert 注册 + 复刻 live 关键面含 `dsh-plugin-loopback-trust` 与 `--trusted-host`）内经 playwright-cli 完成，全部 Scenario 断言取真实运行时实测值 + 条件轮询（禁固定 sleep），不触碰 live 实例（127.0.0.1:3080）。

**真机实测记录（2026-12-14，dsh 0.2.2-rc.5 隔离 profile：`DSH_HOME=/root/.fenix-verify/dsh-web-home-pinned-tabs`、端口 3444、`--trusted-host home.icyfenix.cn:3444`、insert 注册 + 共装 sidebar-tabs / sidebar-menu-order / settings-dock / session-advanced-search + loopback-trust；headless Chromium 经 playwright-cli 驱动，断言取运行时实测值 + 条件轮询；原始记录见 `.fenix/verify-evidence/add-pinned-tabs-bar/`）**：

- **锚点命中与失配回退**：centerCol / mainPanel / sidebarCol / panelList / regionArea / shell.bottom 全部实锚命中；页签栏空态 30px 提示行、非空 38px（lead 34px + 页签 + 尾部计数）。模拟失配（克隆替换主列节点改类名）：页签栏零渲染、同一锚点 warn 各一次（`锚点失配: [class*="centerCol"] 未命中` / `[class*="mainPanel"] 未命中`），恢复原节点后页签栏回归并 `console.info 锚点恢复命中`。
- **嵌入模式**：会话页签与面板页签（Plugins / Automation tasks）均按 hash 导航成功；侧栏列 `display:none`、首轨归零 computed `0px 1000px 0px`；右侧栏开合实测 `0px 550px 450px`（右栏 450 保留）→ 关闭回 `0px 1000px 0px`；嵌套实例无页签栏 / 固定按钮、不写外层 `fenix-pinned-tabs.v1`；顶层实例无嵌入行为。
- **常驻与切换**：A→B→A 切换 iframe 节点为同一对象（`contentWindow` 标记不变）、`src` 未变、输入草稿 `DRAFT-PERSIST-7.1` 保留；活动页签存在时 `mainPanel` 内联 `display:none`、舞台 `block`，全部失活后反向恢复；右侧栏开合重建主列后舞台重挂回主列末位、iframe 未重载。
- **三种固定入口**：悬停 📌（会话行 / 导航行，点击已固定行 = 取消固定）；官方右键菜单贡献（未固定「Pin to tab bar」；已固定「Jump to pinned tab」+「Unpin (close tab)」，与官方 Rename / Fork / Copy ID / Open in / Archive 同菜单共存、不拦截）；拖拽固定（会话行 / 导航行 → 页签栏按中点显示 2px 指示线，指示线屏幕位置与插入边界重合；空栏显示虚线「Drop to pin here」落点，拖入首签成功；导航行补挂 `draggable=true`）。
- **关闭与邻位**：× 关闭、中键 `auxclick` 关闭、页签右键「Close tab / Close others / Close tabs to the right」全部生效并移除对应 iframe；关闭活动页签右邻优先、无右邻取左邻、唯一页签关闭后回空态并清空 localStorage 键；重复固定不新增（拖动既有目标 = 移动到插入位）。
- **共存分流**：点击已固定会话行 / 已固定导航行 → 激活对应页签（`mainPanel` 保持隐藏）；点击未固定功能项 → 全部页签失活、舞台 `display:none`、主区回官方视图并显示该面板。
- **持久化与恢复**：刷新按序恢复（活动页签隐藏其余）；损坏 JSON → 空态且键被清除；`Storage.setItem` 模拟抛错 → 本次会话内固定 / 切换 / 渲染照常、localStorage 保持未写、刷新回空集；删除会话目录并重启实例后重载 → 缺失会话页签被丢弃、localStorage 修正为剩余页签且 `active:null`、`console.info 恢复时丢弃官方目录中已不存在的页签: 1 个`。
- **溢出与排序**：360px 视口 4 页签 → 页签收缩到 76px、标题 `text-overflow: ellipsis`、页签区横向滚动（`scrollWidth 304 > clientWidth 294`，滚动条隐藏）、尾部「4 ▾」固定可见不遮挡；▾ 列表含标题 / 当前标记 `●`、点击激活并关闭列表；页签拖动排序生效、活动页签不变、顺序持久化。
- **停用零动作**：移除 profile `cordis.patch.yml` 的 insert 条目后重启 → 组合 bundle 不含本插件、页面 `data-fdx-pinned-tabs` 标记 0、自有 style 0、不写 `fenix-pinned-tabs.v1`、console 无本插件日志。
- **共装回归（7.2）**：与 fenix-dsh-sidebar-tabs 共装：功能 / 工作区两态切换正常（`fenix-dsh-sidebar-tabs.tab` 随之 `func`/`workspace`），功能态导航行 📌 与工作区态会话行 📌 均在位，页签栏两态常驻；与 fenix-dsh-sidebar-menu-order 共装：导航内拖拽仅排序（指示线 `fdx-smo-dropBefore`、存储顺序更新、页签数不变），拖导航行到页签栏仅固定 / 移动页签（导航顺序与存储不变）；与 fenix-dsh-settings-dock 共装：设置停靠几何在页签激活（主面板 `display:none`）与全部失活两态一致（`x=280 y=0 w=1000 h720`、`--fdx-dock-left:280px`）；与 fenix-dsh-session-advanced-search 共装：Workspaces 工具栏注入点「Advanced Search」按钮在位。
- **资源实测**：见「资源代价」节。
- **本轮真机走查发现并修复的产品缺陷**：① `SEL` 缺 `sidebarCol` 键导致嵌入模式 `findFrameEl()` 恒空、归零降级为仅收起（补键后归零成功）；② `dropState.set` 裸调未定义的 `notify()` 导致 dragover 抛 `ReferenceError`、指示线永不渲染（改为 IIFE 内具名函数后指示线正常）；③ 空态分支提前返回无拖放处理器导致无法拖入首个页签、不显示落点提示（空态补拖放处理器与虚线落点）；④ 页签缺 `box-sizing:border-box` 使最小宽度实为 76+padding=93px、且最小宽度后页签溢出覆盖尾部计数（补 `border-box` 并把横向滚动收进页签区、尾部固定）；⑤ 指示线 `left` 相对 bar 计算却挂在 `.fdx-ptb-tabs` 内偏移 lead 34px（改为相对页签容器并计入 scrollLeft 后与插入边界重合）；⑥（验证修复轮，2026-12-15）导航行 📌 与官方 hover 显现的取消固定钮 `[class*="panelUnpin"]`（absolute 贴行右缘 28×28 @241,196）同位叠压（定位层恒压 static 层），`elementFromPoint(📌 中心)` 命中官方钮内层 → 真鼠标 click 被拦截重试超时，导航行固定入口完全不可用（验证轮 19 场景聚合根因）——修复 = `applyPinOffset` 按行内 panelUnpin 存在性贴 `data-fdx-pinned-tabs-offset`（CSS `margin-right:32px` 右移避让、与官方钮并列），无官方钮行（Plugins 等钉死面板）与会话行不受影响；修复后真机探针（证据 `.fenix/verify-evidence/add-pinned-tabs-bar/repair-r1-probe-evidence.json`）：避让行重叠 0px 且命中 📌 自身、原失败选择器真鼠标点击成功（页签栏渲染 / panel 页签激活 / 舞台 iframe / 主面板隐藏全链路过）、官方重渲染后 offset 幂等重贴、官方 unpin 自身仍可达（零破坏）、console 0 error。
- **本轮真机走查发现并修复的产品缺陷**（fix 轮，2026-12-15，spec=fix-pinned-tabs-popup-and-session-race，隔离 profile `/root/.fenix-verify/dsh-web-home-ptbfix`、端口 3445、1280×720 headless Chromium，playwright-cli 驱动，证据 `.fenix/verify-evidence/fix-pinned-tabs-popup-and-session-race/`）：
  - ⑦ **页签右键菜单 / ▾ 全部页签列表条目不可点（原 add-pinned-tabs-bar 延后项 ①②，同根因）**：弹层 `position:fixed` 无视口钳制——菜单定于光标 `(clientX, clientY)`（页签栏贴视口底缘，光标 y≈700 → `top=706`，720px 视口下条目整体在视口外，Playwright 签名 `element is outside of the viewport`）；列表无 `top/bottom` 锚定从贴底栏静态位（`top:682px`）向下展开溢出视口。D1 采样排除其余候选：条目几何 8×150ms 采样零变化、`getAnimations({subtree:true})` 为空（无持续动画）、打开 ≥3s 零 pointerdown（document 级点击外部关闭不误关）、`elementFromPoint` 命中自身（无遮挡）。修复 = 菜单提交后绘制前 ref 测量实宽高做 8px 边距钳制翻转 + 列表 CSS `bottom:46px` 锚定栏上方并矮视口钳 `maxHeight`（提交 62a899b）。实测：右键菜单钳至 `[154,624,170,88]` 三项全在视口内、真点击「Close tabs to the right」成功（右侧页签依次关闭、iframe 移除、A 仍活动、菜单关闭）；列表 `[1042,588,230,86]` 全项视口内、真点击末项成功（激活、列表关闭）。
  - ⑧ **拖拽固定产生官方 `Sidebar Session opening failed: Session reference … is released`（原延后项 ③）**：根因在嵌入 iframe 内部——每个新客户端实例启动时官方 `restoreSelection` 自动恢复上次选中会话 R（sidebar-right 为 R 建 SessionView + 独立引用），嵌入插件 `openSession(目标X)` 切换使 R 的视图引用在 `ready` 未决时被释放 → `ready.catch(console.error)` 报错；design D3 假设的「官方行 drop 打开语义」经源码实证不存在（行 `onDrop/onDragEnd` 仅重排），路径 A 无拦截目标 → 按任务决策走路径 B：嵌入实例先以自有引用等 R 的 body 打开完成再切换，超时/API 形状漂移零异常降级（提交 99ee976 + 修复轮加固 b40bb15——目录 ready 可早于恢复落地，须先有界等 mainView 落地再取 R，残余竞态经真机复现后闭合）。A/B：旧代码刷新风暴复现逐字签名（`session-1a2d69ac-…` / 加固前 `session-849cf0a1-…` 各一次），新代码刷新风暴 + 新 iframe 固定（X≠R）复压全部零错误。
  - ⑨ 顺带修复实证：刷新恢复、📌 固定、右键固定产生的全部嵌入打开路径与拖拽同窗口，路径 B 一并覆盖；空态提示行、切换常驻、关闭销毁、邻位规则、共存分流、官方右键菜单贡献、树内重排不受 2.2 影响、与 sidebar-tabs 共装两态固定入口全部真机复测零错误。
- **fix 轮场景走查实测记录（2026-12-15，同上环境；4 新增场景 + 11 回归场景，15/15 通过，判定 verified）**：
  - `ptb-tab-contextmenu-close-others-right`：3 页签态右键首签 → 菜单 1s 内几何稳定 `[154,624,170,88]`（条目 `[159,629/655/681]` 全在视口内）→ 真点击「Close tabs to the right」→ 右侧 2 页签关闭且 iframe 移除（4→1 帧）、A 仍活动、菜单关闭、控制台零错误。
  - `ptb-overflow-shrink-and-dropdown`：2 页签态点 ▾ → 列表条目全在视口内 → 真点击末项 → 对应页签激活、列表关闭、零错误。
  - `ptb-drag-session-row-to-bar`：未固定可拖拽会话行拖入页签栏 → 条件轮询 1.5s 内新页签激活、iframe 内文档含目标会话、官方树顺序逐字不变、顶层与 iframe 控制台零 `released`/`opening failed`。注：blank 新会话行官方 `draggable="false"`（Rows.tsx `!row.blank`），拖拽入口对其自然缺席零报错（SPEC 预期行为）。
  - `ptb-dark-theme-follow`：`body[data-ds-dark-theme]` 属性探针两态翻转，页签栏背景 / 边框与页签标题文字色逐位等于官方 token 深 / 浅取值（亮 `#fff / #61666b / #0000001a` ↔ `rgb(255,255,255) / rgb(97,102,107) / rgba(0,0,0,0.1)`；暗 `#232324 / #cfd3d6 / #ffffff1f` ↔ `rgb(35,35,36) / rgb(207,211,214) / rgba(255,255,255,0.12)`），集合与活动页签不变。
  - 回归 11 条全过：hover 📌 固定会话行 / 导航行（功能态）、官方右键 Pin to tab bar（与官方 7 条目共存）+ 已固定 Jump/Unpin 条目、切换常驻（A→B→A 同 iframe 对象 / contentWindow / src 不变）、关闭销毁 iframe、邻位规则（右邻激活）、点击已固定行激活页签 + 点击未固定导航项全部失活回官方视图、空态提示行（localStorage 键清除）、刷新恢复（顺序 / 活动逐字一致、恢复零错误）、树内拖拽重排不受影响（顺序变更、页签数不变、零错误）、共装两态 📌 在位 + 导航行→页签栏落点分离（页签 +1、导航序不变）。
  - **共装场景 menu-order 半边补验（2026-12-15 复核轮，同 profile 同环境）**：上轮「menu-order 未注入」观察经复验证伪——注入标记真机在位（2 导航行 `draggable="true"` + `style[data-plugin-css="fenix-dsh-sidebar-menu-order/order.css"]` 在场）。导航内拖拽重排真机过：导航行真拖拽 → 视觉序变 `[Automation tasks, Plugins]`、`style.order=[-1,-2]`、`localStorage fenix-dsh-sidebar-menu-order.order=["schedules","plugins"]` 持久化、页签数不变、零错误；随后导航行→页签栏落点分离复验过（页签 +1、导航序记忆与视觉序不变）；分段控件两态往返 📌 与页签常驻复验过。原始记录 `.fenix/verify-evidence/fix-pinned-tabs-popup-and-session-race/evid-s15-coexist.json`。
  - 走查观察（非缺陷，零控制台错误）：固定完成后立刻右键该行的官方菜单一次未弹（行重渲染竞态，稳定后正常且插件 Jump/Unpin 条目在位）。
- **本轮未能在真机驱动的验收项（已登记替代验收 / 偏差）**：① 状态点三态（运行中 / 待处理 / 刚完成）——隔离 profile 的 deepseek-official 报 `MISSING_CREDENTIAL`、bigmodel.cn 报 `AUTH`（API key 无效），无法产生真实运行 / 待审批 / 完成未读状态；`useSessionStatus` 字段映射、`data-dot` 与 token 样式经源码与 DOM 静态核对，真机三态待有可用模型凭据的环境复验；② 会话在官方目录中实时消失触发的自动关闭——rc.5 公开 UI 无删除会话入口（归档保留目录成员），仅经磁盘删除 + 重启实测「恢复时丢弃」分支，实时目录移除与其共用同一目录订阅 sync 路径；③ ctx dispose 运行的零残留——rc.5 插件页的启用开关 / 卸载不即时卸载运行中 client 模块（需重启，等同 enabled=false 零动作已实测），`teardown()` 按资源登记表逐项核对（观察器 / document 监听 / 轮询定时器 / iframe / 自有 style / 主面板内联 display / 行装饰 / contextMenus disposer）但未在真机触发 live dispose。


## 主题跟随验收

主题跟随（颜色全部引用官方 token，零字面色值，随 `body[data-ds-dark-theme]` 亮暗翻转）的可执行验收路径（design D4，不依赖官方主面板内设置页）：

- **前提形态**：固定集合非空且页签栏可见（38px 栏），或固定集合为空的空态提示行（30px）——两种形态下页签栏 DOM 均在场，均可断言计算样式。**有活动页签时官方主面板按 SPEC `display:none` 隐藏，MUST NOT 把「在官方主面板内找主题开关/设置页」作为验收前提**（该路径在有活动页签时永不可见——add-pinned-tabs-bar 原场景 `ptb-dark-theme-follow` 的设计冲突即在此）。
- **切换入口（二选一）**：
  1. **官方主题入口**：无活动页签时主面板在屏，可经官方设置页的外观主题项切换；或官方暴露的明暗切换控件。
  2. **属性探针（推荐，无主面板依赖）**：直接翻转 `document.body` 的 `data-ds-dark-theme` 属性（`body.setAttribute('data-ds-dark-theme','')` 置暗 / `removeAttribute` 置亮）——官方样式即按该属性选择器切换 token 取值，页签栏与主面板全部跟随，无需任何官方 UI 入场。
- **断言（计算样式，非字面类名）**：官方 token 变量定义在 `body`（`getComputedStyle(body).getPropertyValue('--dsw-alias-bg-layer-1')` 等；`documentElement` 上为空）。切换暗色后断言页签栏（`.fdx-ptb-bar`，空态为 `.fdx-ptb-empty`）的计算样式等于对应 token 的暗色取值：`backgroundColor` ↔ `--dsw-alias-bg-layer-1`、`borderTopColor` ↔ `--dsw-alias-border-l2`，文字色取引用 `--dsw-alias-label-secondary` 系的元素（页签标题 `.fdx-ptb-title`）；hex 取值与 rgb(a) 计算值按 `#rrggbb[aa]` → `rgba(r, g, b, a/255)` 换算后逐位比对，切回亮色同法比对浅色取值；固定集合与活动页签不受切换影响。**实测换算验证（2026-12-15，隔离 profile dsh 0.2.2-rc.5，属性探针路径）**：亮态 token `#fff / #0000001a` ↔ 页签栏 `rgb(255,255,255) / rgba(0,0,0,0.1)`，暗态 token `#232324 / #ffffff1f` ↔ `rgb(35,35,36) / rgba(255,255,255,0.12)`，全部逐位相等。

## 已知问题与修复记录

### 修复轮（2026-12-15，spec=fix-pinned-tabs-popup-and-session-race）

隔离 profile（`DSH_HOME=/root/.fenix-verify/dsh-web-home-ptbfix`、端口 3445、1280×720 headless Chromium）按 design D1 三类候选逐一采样实证，三项目标缺陷的根因与修复：

1. **页签右键菜单条目不可点——根因为弹层定位无视口钳制（D1 候选 (c) 的定位变体，非遮挡）**。页签右键菜单 `position:fixed` 于光标 `(clientX, clientY)`，而页签栏贴视口底缘（38px 栏顶 ≈682px）：右键光标 y≈700 → 菜单 `top=706`，720px 视口下条目整体落在视口外。D1 采样排除其余两类：条目 `getBoundingClientRect` 连续 8×150ms 采样完全稳定 `[159,706,160,26]`（无持续几何动画，`getAnimations({subtree:true})` 为空）；打开后 ≥3s 零 pointerdown/mousedown（document 级「点击外部关闭」不误关——mousedown 目标在菜单内即不关闭）；`elementFromPoint` 命中条目自身（无遮挡）。Playwright 精确签名：`element is visible, enabled and stable → done scrolling → element is outside of the viewport`。**修复**：菜单提交后绘制前 ref 内测量实宽高做视口钳制（上下左右各留 8px，右/下越界翻转），菜单项集合与语义不变；实测右键首签菜单钳制到 `[154,624,170,88]`、三项全在视口内、真点击「Close tabs to the right」成功（右侧 3 页签依次关闭、iframe 移除）。
2. **▾ 全部页签列表条目不可点——同根因**。列表 `position:fixed; right:8px` 但无 `top/bottom` 锚定 → 静态位落点在贴底栏内（实测 `listRect=[1042,682,230,112]`、`top:682px`）向下展开，条目溢出视口下缘（首条目 `[1047,711,220,26]` 中心 y=724>720），页签越多溢出越多。**修复**：CSS `bottom:46px` 锚定栏上方（38px 栏 + 8px 距离），ref 内对矮视口钳制 `maxHeight`；实测列表 `[1042,588,230,86]`、条目全部在视口内、真点击末项成功（对应页签激活、列表关闭）。
3. **拖拽固定零会话打开错误——根因在嵌入 iframe 内部的引用释放竞争，design D3 假设的「官方行 drop 打开语义」经源码实证不存在**（`Rows.tsx` 的 `onDrop/onDragEnd` 仅做重排提交与状态清理，`WorkspaceBrowser.commitSessionDrag` 无打开语义——路径 A 无拦截目标，按任务 2.2「以实证根因为准」走路径 B）。真实链路：每个新客户端实例（含每个嵌入 iframe）启动时官方 `restoreSelection`（dsh-client-ui-workspace `navigation.ts:445/465`）自动恢复上次选中会话 R（`replaceMain` → mainView 引用），sidebar-right 为 R 建 `SidebarSessionView` + 独立引用并挂 `reference.ready.catch(console.error)`（dsh-client-ui-sidebar-right `session-view.ts:34`）；嵌入插件在目录 ready 后 `openSession(目标X)` 切换 `uiSession` → sidebar-right `select(X)` 剪除 R 的视图 → 其引用在 `ready` 未决时 `release()`（`released.abort(reason)`）→ `ready` reject → 控制台 `[error] Sidebar Session opening failed: Error: Session reference … is released`（归属 iframe 控制台）。时序敏感：R 的 body 打开完成前切换才触发。**复现**：旧代码（HEAD）+ 4 页签（2 panel + 2 session iframe）刷新恢复风暴两轮内复现逐字签名（`Session reference "session-1a2d69ac-…" is released`）；单次拖拽在本机窗口极小不可复现。**修复**（路径 B）：嵌入实例打开会话前，若启动恢复的当前会话 R 存在且 ≠ 目标，先以自有引用（`sessions.retain(R, {source:'fenix-dsh-pinned-tabs.embed'})`）等 R 的 body 打开完成（同一 body 的 open 共享，自有 ready resolve 蕴含此前所有 pending ready 已决），再执行 `openSession(X)` 后释放自有引用；15s 超时或 API 形状漂移 → 零异常降级为直接打开（warn 一次）。A/B：新代码同条件刷新风暴两轮零 `released`/`opening failed` 错误。该修复同样覆盖 📌 固定、右键固定与刷新恢复的全部嵌入打开路径（同一竞争窗口）。

取证细节与逐字错误签名见 `.fenix/verify-evidence/fix-pinned-tabs-popup-and-session-race/repro-rootcause-evidence.json`。

### live 反馈修复（2026-12-15，部署后用户反馈三项，原地修复）

1. **点页签后视图回「新会话」页——根因是共装的 fenix-dsh-dashboard-bridge URL 路由器在嵌入 iframe 内照常运行**：其 boot 落点（`bootToNewSession`）遇到不认识的 hash（本插件的 `#fenix-pinned-tabs=<目标>`）即按「无深链」`startSession` 新开空白会话并把 URL 规范化为 `#session=<new>`，压过嵌入实例已完成的 `openSession`（live 实证：iframe 内 hash 被改写、主区停在「探索未至之境」）。**修复两边都改**（用户裁决）：bridge 侧 `installUrlRouter` / `bootToNewSession` 在 `window.top !== window`（嵌入实例）整体 no-op（`urlRouter.ts` / `index.ts`，bridge 单测 305/305）；本插件侧加**导航守卫**——导航完成后 12s 内每 500ms 复查当前会话 ≠ 目标即重开（最多 3 次），嵌入实例留 `window.__fdxPinnedTabsEmbedTrace` 诊断时序。live 复测：真实会话页签 iframe 内标题/消息正确渲染、hash 保持本插件标记、重复点页签不重载（同一 `performance.timeOrigin`）。另：📌 点击现在在 pointerdown/mousedown/click 三段 stopPropagation，固定不再牵动外层官方选中。
2. **无页签时出横向滚动条——根因是 `.fdx-ptb-empty` 为 content-box**：`width:100%`（=视口）+ 左右 padding 12+12 → 实际宽 = 视口 + 24px，官方 `shell.bottom` 行（`overflow:auto`）随之出滚动条（live 实测 1464 > 1440）。**修复**：`box-sizing:border-box`（`.fdx-ptb-empty` / `.fdx-ptb-bar`），文案包 `.fdx-ptb-empty-text`（`min-width:0; overflow:hidden; text-overflow:ellipsis`）。live 复测 1440/1000 两档 `scrollWidth == clientWidth`。页签溢出改为**浏览器式两端 ‹ › 箭头**（`.fdx-ptb-arrow`，仅溢出时渲染，起/终点禁用态翻转，点击滚动半个视口宽、活动页签自动滚入视野、滚轮纵横转换），页签带 `overflow-x:hidden` 不出滚动条（1024px × 13 页签实测）。
3. **侧栏图钉重叠——按用户要求不再多加一个图钉**：官方导航行只有「已固定到侧边栏」的行才有 `panelUnpin` 钮（hover 灰色图钉，未固定行无官方图钉、固定入口在「更多」菜单）。现行为：有官方图钉的导航行**不注入自有 📌**，document 捕获阶段拦截官方 `panelUnpin` 点击弹菜单「从侧边栏取消固定（官方动作，放行重派一次）+ 固定到页签栏 / 跳到页签 / 取消固定页签」，不选官方动作则官方行为零触发；无官方图钉的导航行与会话行保留 📌，点击弹菜单（会话行另有「在主区打开」）。菜单为 document 级 `.fdx-ptb-menu`（视口钳制、点外/Escape/滚轮关闭——**不按 scroll 事件关闭**，运行中会话行重渲染会触发列表 scroll 把刚打开的菜单瞬间关掉，live 实证）。

### live 反馈修复第二轮（2026-12-15，用户五项反馈，原地修复）

1. **工作区会话行不再多加图钉**：会话行官方「置顶会话」钮（`button[class*="iconButton"]` 内 `use[href^="#dsw-icon-pin-"]`，置顶后为 `pin-fill` / aria「取消置顶」）被同一捕获拦截器复用——点击弹菜单「官方动作（文案取自按钮 aria-label，随宿主语言）+ 固定到页签栏 / 跳到页签 / 取消固定」，不选官方动作则官方置顶零触发；仅无官方图钉的行（如空白「新会话」行）保留自有 📌。
2. **功能区菜单右键「固定到页签栏」+ 同一面板多页签实例**：导航行 `contextmenu`（document 捕获）弹菜单「固定到页签栏（新建页签）」+ 已有实例时「关闭该面板的全部页签」。面板页签 id 改为 `panel:<pid>@<n>`（实例号单调递增、刷新恢复保留），嵌入 hash 只传 `targetOf(id)`；会话页签仍一会话一页签。**页签标题跟随页面 title**：同源 iframe 每 1s 读内层文档 title（面板内嵌 dashboard iframe 时优先其 title，如「指挥中心」→ 进入 Spec 详情随 dashboard 页面标题变化），去掉「 — DeepSeek Harness」后缀，产品名兜底回退面板名。
3. **设置项「固定页签栏空态提示行」**：由 fenix-dsh-chat-polish 设置分区「Deepseek Harness UI调整」第 8 行承载（featureId `pinned-tabs-empty-bar`，**0.2.3 起（2026-12-22）缺省关**=无页签时零渲染，界面与未安装一致；开=显示空态提示行；已有页签照常显示。读取侧缺省随之翻转为「非持久化 true 即隐藏」，与 chat-polish 0.7.0 的 DEFAULT_OFF_IDS 同步）。契约同 ADR-010：真相源 `fenix-chat-polish.toggles` 只读 + `window` 事件 `fenix-pinned-tabs-empty-bar:enabled`（detail.enabled）即时生效。
4. **页签栏引导图标改官方灰色 pin**：`<svg width=14 height=14><use href="#dsw-icon-pin-outline-regular">`（与侧栏置顶钮同源雪碧图，`--dsw-alias-label-tertiary`），不再用 emoji。
5. **会话页签状态图形与官方 StateDot 同形态**：运行中 = 旋转弧 spinner（轨道圆 + 15.7/150 虚线弧，1.5s 线性旋转，复刻官方 `_spinner_`）；等待用户回答/审批 = 琥珀点（`--dsw-static-amber-500`）；已答复完成（完成提醒未读）= 绿点（`--dsw-static-green-500`）；定时任务 = 时钟图标（镜像官方会话行内 `use[href*="clock"]`）；空闲无图形。

live 实测（2026-12-15 14:20–14:40）：会话行「置顶会话」点击 → `["置顶会话","固定到页签栏"]` 且置顶态不变；右键「插件」两次 → `panel:plugins@1/@2` 两个独立 iframe 页签、「关闭该面板的全部页签」批量销毁；「指挥中心」页签标题 = 嵌套 dashboard 标题；开关关闭刷新后无页签零渲染、有页签照常、事件开回即时出现；进行中会话页签渲染 spinner；控制台零错误。

### live 反馈第三轮（2026-12-15，浏览器同源连接池耗尽）

**现象**：开两个「概览」页签（dashboard 面板）后第二个永远 loading，切到会话页签发送一直转圈。

**根因（CDP 实测）**：dsh web 为 HTTP/1.1，浏览器对同一 origin 的 HTTP/1.1 连接上限为 6。每个 dsh 实例（顶层 + 每个页签 iframe）固定持有 **1 条 `GET /plugins/events` SSE**（官方 `dsh-client-hmr` 插件热更新流，bootstrap 阶段建立）+ 第三方 `dsh-plugin-edit-files` 用 `fetch()` 发的 `git/changes` 慢轮询（本仓库大、单次数秒、每实例多条并发）；3 个实例实测 **8 条在途 > 6**，之后所有同源 HTTP 请求排队——第二个概览的资源、会话发送链路的 POST 全部卡住（WS 不计入上限，所以流式仍在）。多实例页签把这个上限放大暴露，但占用者是 dsh 自身与第三方插件。

**修复（本插件内，两层）**：
1. **隐藏页签挂起网络**：父页经 `postMessage('fenix-pinned-tabs:visibility')` 通知嵌入实例；嵌入侧接管 `window.fetch` / `XMLHttpRequest.send`（含嵌套 dashboard iframe 窗口），隐藏期间请求排队（同 method+url 只保留最新，防轮询堆积），切回 FIFO 放行；WS 不受影响，后台会话流式照常。嵌入实例启动期主动询问当前可见性，父侧按 `e.source` 反查 frame 回应。
2. **嵌入实例移除 `@deepseek-ai/dsh-client-hmr`**（经 `ctx.loader` 官方移除路径，其 effect 清理关闭 SSE）：后台页签不需要插件热更新，每实例省 1 条常驻 SSE。

**live 实测**：顶层 + 2 概览 + 5 页签（4 隐藏）各阶段在途连接始终 ≤ 1（仅顶层 SSE）、无 pending；隐藏即 `network suspended`、切回 `network resumed`（trace 可追溯）；顶层与活动页签内 `POST /api/session/list` 均 ≤ 11ms；控制台零错误。

**残留边界**：活动页签（1 个）与顶层各自仍有 edit-files 轮询，若该插件在超大仓库上单次请求极慢且并发多条，仍可能短暂占满——届时需在 edit-files 侧收敛轮询，或宿主启用 HTTP/2。

### live 反馈第四轮（2026-12-15，主视图页签）

**现象**：有固定页签激活时点「新会话」没反应。**根因**：官方 `startSession` 复用已有空白会话，当前会话 id 不变 → 官方选中零变化 → 共存分流（订阅选中变化）收不到信号 → 舞台继续盖住官方面板。同一盲区也影响「点击已是官方当前」的未固定目标。

**方案（用户提议）**：页签栏第一位恒放一个「主视图」页签（不可关闭/不可拖动/不计入计数），承载官方面板——新会话、未固定会话与功能页都在其中显示；它活动 = `store.active === null`（舞台隐藏 + 官方面板可见，即原「无活动页签」态），标题跟随官方当前视图（面板名 / 会话标题 / 空白会话显示「新会话」；共存分流每次读取官方视图即镜像到 `metaStore.official`）。实现：
- 侧栏点击意图兜底：点击已装饰的非页签目标（会话行/导航行）或「新会话」按钮时，若有页签活动则 `deactivateAll()` 切到主视图——覆盖官方零选中变化的盲区；
- 空态（无固定页签）仍按既有空态提示行/开关处理，主视图页签仅在 ≥1 个固定页签时渲染。

live 实测：固定后会话页签 → `[主视图「新会话」| 会话页签(活动)]`；点「新会话」→ 主视图活动、官方面板与新会话输入框可见；点未固定会话 → 主视图标题变为该会话标题；点「配置」→ 标题「配置」；点回固定页签/主视图切换正常；零插件错误。

### live 反馈第五轮（2026-12-15，两个会话页签显示同一会话）

**根因**：官方把「当前会话」持久化在同源共享的 localStorage 键 `dsh.sessions.current`，每个 dsh 实例启动时 `restoreSelection` 恢复的是「任一实例最后选中」的会话 R。第二个页签的嵌入实例恢复 R（≠ 目标）后，既有逻辑等 R 就绪最多 15s 再「直接打开目标」；R 又大又在流式输出时打开很慢，超时后的切换触发官方引用释放竞争（`Sidebar Session opening failed: Session reference … is released`）→ 目标打开失败、视图停在 R。此前的导航守卫只比对选中态（已是目标），看不出视图其实没切过去。

**修复（两层）**：
1. **预置恢复目标**：挂载 iframe 前把 `dsh.sessions.current` 写为目标会话，嵌入实例启动即恢复目标（R ≡ 目标，无竞争）；最后一次挂载 8s 后写回预置前的原值（嵌入实例早已读取），不改变顶层「上次会话」语义。
2. **守卫改为视图校验**：导航完成后 20s 内每 500ms 比对 `document.title`（嵌入实例 DocumentTitle 只在会话视图可见时取所选会话标题）——选中态对但标题不含目标 `displayTitle` 持续 >3s 视为打开失败重开（最多 3 次）。
3. **回归修正**：隐藏页签的网络挂起改为初始导航完成（`finishNavigate` / 无目标 / 超时）后才生效——此前在启动期就挂起，刷新恢复的隐藏页签会卡在「选择工作区」。

**live 实测**：顶层选中大会话后快速连固定两个会话 → 两个页签各显各的（第二个实例 `restored=目标`）；3 页签刷新恢复（2 个隐藏）→ 三实例各就各位、`finishNavigate` 后才 `network suspended`、切回 `resumed` 并放行排队请求；预置值 1s 时为目标、9s 后还原原值而页签内容不变。残留：刷新多实例时官方自身仍可能报 1 条 `Sidebar Session opening failed`（sidebar-right 多实例共享 `dsh.sidebar-right.v1.*` 恢复视图的官方竞争，仅控制台、无功能影响）。

### 页签刷新规则与热重载修复（2026-12-15）

**规则**：页签的 iframe 在固定（或页面刷新后按 `fenix-pinned-tabs.v1` 恢复）时创建一次，关闭页签（或会话被删除自动关闭）才销毁；切换页签只改 `display`，舞台在主列内不挪位（移动含 iframe 的元素会触发浏览器重载）；页面刷新全部重载并恢复集合。

**此前意外重载的根因（live 实证）**：官方 `dsh-client-hmr` 监听 `/plugins/events`，`client.js` 一有变更就重载本插件条目——旧实例 teardown 销毁舞台与全部 iframe → 新实例重建 → 所有页签重载（iframe `performance.timeOrigin` 变化）。面板切换、跨断点缩放、页签来回切换均不触发。

**修复**：舞台与 iframe 由页面级持有者 `window.__fdxPinnedTabsHolder` 托管；条目重载时 teardown 只隐藏舞台（监听器/观察器/样式照常清理），新实例接管复用既有 iframe；10s 内无实例接管（真卸载/清单停用）才移除舞台与 iframe。嵌入侧条目重载不拆 chrome（style 复用），避免重载间隙侧栏闪现。实测：改文件 → 热重载 → 还原文件 → 再热重载，页签 iframe `timeOrigin` 全程不变。

### ▾ 列表崩溃修复（2026-12-15）

点「计数 + ▾」后页签栏整体消失：渲染「全部页签」列表时 `statusGlyphElement` 未定义（第二轮反馈时把它定义在组件函数内，而列表由独立的 `renderAllTabsList` 渲染）→ `ReferenceError` → `shell.bottom` 插槽条目崩溃被清空。修复：提到模块作用域。恢复方式（修复前）：刷新页面即按持久化集合恢复页签栏。

### 固定体验优化（2026-12-15，用户反馈：固定后先闪新会话页、几秒才见会话）

**为什么会有等待**：每个页签是一个独立的 dsh web 实例（iframe），固定时要从零启动：加载应用 → 拉会话目录（当前 1465 个会话）→ 打开目标会话 → 加载消息。「先出现新会话页」是嵌入实例在打开目标前的启动落点，不是切换到了别处。这是 iframe 常驻方案的固有代价（官方单视图绑定全局当前会话，无法把已打开的视图「搬」进页签）。

**三项优化**：
1. **就绪门控**：固定时页签先出现（标题半透明 + 旋转弧），当前视图保持不动；嵌入实例视图确认显示目标（`document.title` 含目标标题）后 postMessage `navigated`，父侧才切换过去。所有页签的 iframe 始终挂载（未就绪/非活动的隐藏后台启动），舞台内在就绪前显示「正在打开 …」占位。页面刷新恢复同理（占位 → 内容）。
2. **预热备用实例**：插件加载即后台启动一个隐藏的 dsh 实例（目录早已就绪、无 SSE、网络不挂起、停在空白页——启动前把共享键 `dsh.sessions.current` 中性化指向既有空白会话，见「内存缺陷修复」R2）；固定时直接复用它（同文档改 hash → 嵌入侧 hashchange 导航，**不重载**），再后台补一个新备用。实测冷启动 0.5s 内备用就绪；固定到可见 ≈0.5–1s（原 1.5–2.5s；大会话的消息加载本身占大头）。
3. 守卫轮询 500ms → 200ms。

**对「已打开的会话」直接固定**：仍需独立实例（官方单视图不能既做主视图又常驻），但有了就绪门控 + 预热，体感是「点固定 → 页签出现 → 立刻切过去」，不再闪新会话页。

### 完成提醒（绿点）消除与工作区一致（2026-12-16）

**机制**：官方会话行的绿点（完成未读）是 `dsh-client-ui-session` 的**客户端本地集合** `completionUnread`，不是 Host 状态；消除条件 `isMain(id)` = `retainedBy.mainView > 0`（会话被**顶层**主视图持有）。官方点会话行 = `openSession` → 顶层主视图持有 → 绿点消失。页签会话在 iframe 内打开，顶层的 `isMain` 不成立，绿点不会消。

**修复（2026-12-16）**：store 订阅里，活动页签为会话时，顶层 `ctx.sessions.retain(id, { source: 'mainView' })` 持有一个引用（官方状态机即视为「已查看」，与点会话行同义），离开活动态 / 关闭页签 / 插件卸载时 `release()`。不渲染、不改变官方主面板选中，仅影响本地提醒标记。

**实测（live）**：会话在后台完成 → 行出现 `done` 绿点 → 固定为页签（固定即激活）→ 1.6s 内行与页签的绿点均消除；非活动页签不持有引用，绿点保留到点开它。同批修正：加载占位图标误用 React `createElement` 返回值 `appendChild`（TypeError 中断 `applyActiveState` 致 iframe 未挂载），改为纯 DOM `createElementNS`。

**2026-12-18 修正为「瞬时持有」**：上面的常驻持有是「工作区跳转失灵」的根因（见下节）——官方把「目录中首个 `mainView>0` 的行」当当前会话的唯一事实源，常驻持有让页签会话成为第二个持有者。现改为 `retain` 后**立即 `release`**：`completionUnread` 的清除只在 `retain` 触发的同步目录通知链里落地（`dsh-client-ui-session` `reconcileStatus`：`isMain → completionUnread.delete`，其订阅早于本插件），引用不留。安全判据 `ackSafe`：持有期间「首个持有者」仍须是官方当前会话 M（M 存在且目录序在页签会话之前）才做，否则跳过（提醒保留）——bridge URL 路由器在同一通知链里按首个持有者 push 地址栏，不安全时瞬时持有会多出一条历史条目。页签活动期间该会话再次完成（`running→stop` 又标记未读）时经 `uiSession.sessionStatus` 订阅重做一次；目录订阅内按安全判据重试（官方当前会话尚未落地时先跳过）。

### 内存缺陷修复：主线程冻死 + 隐藏重复渲染（2026-12-17）

**现象**（live，Edge 打开 dsh web 卡死在「dsh Web 增加常驻 Tab 页签区域」会话）：主线程单任务长阻塞（`document.readyState` 都查不动）、渲染进程 CPU 100% 持续、内存以 ~45MB/s 线性涨到 19.9GB、网络完全静止、16 分钟不自愈。

**根因（隔离 profile 真机实证，headless Chromium + CDP）**：

- **R3（致命，主线程冻死本体）**：`ensureLoadingPlaceholder` 每次调用都清空重建子节点 → documentElement 子树 MutationObserver → `maintain → applyActiveState → ensureLoadingPlaceholder` 重建 → …… **微任务环永不回到宏任务队列**：嵌入实例的 `navigated` postMessage 永远得不到处理（就绪态永不翻转），环永不停；每轮迭代分配 DOM 节点 / mutation records / postMessage 副本 → 内存线性增长。触发条件 = 活动页签未就绪（刷新恢复、关闭活动页签时邻位未就绪），**与会话大小无关**。冻结时 `Debugger.pause` 调用栈逐字为 `ensureLoadingPlaceholder ← applyActiveState ← maintain ← (microtask)`，8s CPU profile 全在该环内（`querySelector/querySelectorAll` 32%、`ensureLoadingPlaceholder` 9.1%、`decorateRow`、`postMessage`…）。
- **R2（隐藏重复渲染）**：官方 `restoreSelection`（dsh-client-ui-workspace `navigation.ts:465`）让**每个**新实例完整打开共享键 `dsh.sessions.current` 指向的非空白会话——隐藏的预热 spare 与面板页签实例也不例外，即零页签时插件也在后台整份渲染「上次选中会话」（实证：spare 标题 = 上次会话标题、4433 节点）。
- **R1 排除**：会话体积不是原因。同一 14.6MB 会话在隔离 profile 实测——无页签 / 仅页签 iframe / 主视图 + 页签 + spare 三份同时渲染，均 **2–3s 打开、RSS ≈1.1–1.2GB、90s 零 ping 超时**。曾实现的「体积门槛（超大会话页签不自动挂载）」据此**撤销**：没有页签栏时会话能正常打开，页签里也必须照常打开。

**修复**：

1. **R3**：占位按内容键幂等（`__fdxKey` 未变零 DOM 触碰），`applyActiveState` 稳态零 childList 变更（iframe 只在缺失时挂入、舞台 / 主面板只写 style），环在第二轮断开。
2. **R2**：创建 spare / 面板实例前把共享键**中性化**（`seedNeutral`：指向目录内既有空白会话，官方走 `restoreBlank` 附着既有空白、零渲染零新建；无空白则移除，官方落到工作区空白页）；8s 后**对比还原**原值（仅当现值仍是本插件写入的值——顶层 write-back / 用户切换会话后以顶层为准）。顶层自身在 snapshot store 构造时同步读键、内存持有选中，不受影响。
3. **R2 的三处竞争**（均实证）：① 顶层 `replaceMain` 先 `retain`（目录行 mainView 翻转 → 本插件目录订阅同步触发）后 `selection.set` 写回——按「顶层已持有 mainView」判定落地仍会被 2ms 后的写回覆盖 → 目录通知同步栈内不预置（`listNotifying` 守卫）+ 落地翻转后宏任务再挂载 + 预置后 100ms 重贴直到目标实例装载（`seedHold`）；② 嵌入实例自身的 `selection.set` 会把键写成页签目标（覆盖顶层「上次会话」，也覆盖并发启动的 spare 的中性化）→ 嵌入角色拦截该键写入（`Storage.prototype.setItem/removeItem`，读取不受影响）；③ spare 与会话 iframe 相隔 15ms 并发启动、共用一键只能满足一方 → **启动串行化**（有 iframe 未装载不建 spare，spare 未装载不建会话 iframe；嵌入插件装载后 `scheduleApply` 补建）。
4. 嵌入导航守卫的「选中对但标题不符」宽限 3s → 8s：大会话视图渲染 2–3s+，3s 会误判重开，触发官方 sidebar-right 引用释放竞争（`Sidebar Session opening failed: Session reference … is released`）。

**实测（隔离 profile `DSH_HOME=/root/.fenix-verify/dsh-web-home-ptbmem`、端口 3446、headless Chrome 151、playwright 驱动，断言取运行时实测值 + 条件轮询；脚本与结果 `.fenix/verify-evidence/fix-pinned-tabs-memory/`）**：A 顶层恢复 1.3MB 会话 → 隐藏 spare 停在空白页（标题 `DeepSeek Harness`、1318 节点）、顶层照常恢复、共享键 8s 后还原原值；B 真实 14.6MB 会话刷新恢复 → 页签 iframe 直接挂载渲染（4330 节点、标题正确）、主线程 12s 探针最大 ping 119ms 零超时、spare 仍空白；C 普通会话页签照常；E 14.6MB + 1.3MB 两页签混合恢复均就绪、spare 空白；全部零插件错误。14.6MB 会话三场景（无页签 / 仅页签 / 主视图 + 页签）均 2s 打开、RSS ≈1.16GB。修复前对照：A 中 spare 标题为上次会话标题；B 中页面 `evaluate` 120s 不返回（主线程冻死）。

### 工作区跳转失灵修复（2026-12-18，用户报障：页签活动时点新会话 / 未固定会话 / 工作区标题「没反应」）

**现象（live）**：① 点「新会话」或某个未固定会话，无法跳转，只在下方页签栏切换；② 点工作区标题本该回项目 SPEC 列表，没有任何反应；③ 功能区点击正常（在主视图页签打开）；刷新后恢复正常，过一会又复现。

**根因（live 真机实证，`.fenix/verify-evidence/fix-pinned-tabs-nav-aging/`）**：2026-12-16 的「完成提醒消除」在活动会话页签期间**常驻** `retain(id, { source: 'mainView' })`，让页签会话 T 成为第二个 `mainView` 持有者。官方把「目录中首个 `retainedBy.mainView > 0` 的行」当**当前会话的唯一事实源**——`DocumentTitle`、`ui-session` 的 `publishMain`、bridge URL 路由器 `readMainViewSession`、本插件共存分流 `currentSessionIdOf` 同款判定。会话目录按最近更新排序，T 比 M（官方当前会话，如复用的空白新会话）靠前时，所有消费方都把 T 当成当前会话：

- 共存分流 `cur` 恒为 T：点新会话（复用空白 → 官方选中不变）或 `openSession(目录序在 T 之后的会话)` 时 `cur` 不变化 → 不 `deactivateAll()` → 舞台继续盖住官方主面板（现象 ①；只有侧栏行点击有 document 捕获兜底，所以「已有的未固定会话」行点击多数能回主视图，而工作区行「+」/深链/程序化导航不能）；
- 官方面板已是项目面板时点工作区标题：bridge `navigatePanel` 同面板路径零选中变化 → 本插件收不到任何信号 → 页签不回主视图（现象 ②）；
- 地址栏被 bridge 改写成 `#session=<T>`、`document.title` 与主视图页签标题显示 T（现象 ①「只在页签栏切换」的观感来源）；刷新时 bridge 按自身写回的地址栏回放 `openSession(T)`，深链被冲掉；
- 现象 ③ 正常是因为面板分支只看 `activePanelId`、不读当前会话；「过一会复现」是因为目录序随会话更新变化——T 运行中/刚完成时被顶到 M 之前即触发，刷新后官方恢复的会话通常最新（排在 T 前）所以暂时正常。

**修复（两层）**：

1. **根因**：完成提醒消除改为瞬时持有（见上节），活动页签期间不再有第二个 `mainView` 持有者；`currentSessionIdOf` / DocumentTitle / bridge / `publishMain` 重新一致。
2. **服务级导航让位**：包装 `layout.selectPanel` / `uiWorkspace.openSession / startSession / openWorkspace`——有页签活动时任何主区导航请求先让位（目标已固定 → 激活对应页签；否则回主视图）再走原方法；让位逻辑挂页面级持有者（条目热重载后 bridge 捕获的旧包装仍能转发）；启动期（恢复完成后 8s）不让位，官方恢复与 bridge boot 落点不冲掉刷新恢复的活动页签；卸载按身份还原包装器。

**实测（live 127.0.0.1:3080，headless Chrome 经 playwright 驱动，独立浏览器 profile，`regress.mjs` 17/17）**：T（目录序靠前）页签活动时——`startSession()` / `openSession(U)`（U 排在 T 后）/ 工作区行「+」/ 功能区「插件」均回主视图且主面板可见、标题显示目标；官方面板 = 项目面板时激活页签再点工作区标题 → 回主视图显示项目面板；活动页签期间 `mainView` 持有者有且仅有一个且不是 T，`document.title` / 地址栏不被改写成 T；刷新恢复的活动页签穿过 boot 落点与地址栏回放保持活动；安全情形（官方当前会话排在页签会话之前）瞬时 ack 发生 1 次且已释放。热重载探针（`hmr-probe.mjs` 7/7）：条目 `rebuilt` 后页签栏与活动页签恢复、包装器重装、`startSession` 与工作区标题点击仍让位。修复前同一脚本 3/12（R4/R1/R2/R3 全部失败）。

**残留与边界**：bridge 的 `navigatePanel` / `onHashChange` 直调其装配时捕获的 `original`，本插件靠持有者转发兜住热重载；若 bridge 未来改为经 `layout.selectPanel` 实例调用，可去掉该兜底。瞬时 ack 在不安全情形（页签会话排在官方当前会话之前）跳过，绿点保留到点开该会话行。

### 预置共享键还原修正（2026-12-18，顺带发现）

**现象**：固定页签 / 补建备用实例后，共享键 `dsh.sessions.current` 长期停在备用实例的空白会话（live 写入取证：`seedNeutral` 写入空白后 8s 的还原要么没发生、要么还原成更早的原值）→ 刷新时顶层恢复成「新会话」而不是用户最后看的会话。

**根因**：`seedRestore.prev` 只在首次预置时取一次（此后既不在还原后作废、也不随新预置重取），且 `prev === null`（预置前无键）被当作「无原值」直接返回不还原。

**修复**：还原记忆按「每次预置」独立——`hasPrev` 标记随预置记忆、还原尝试后即作废（无论现值是否仍是我们写入的值）；`prev === null` 时 `removeItem` 还原为无键；连续预置（8s 内）沿用首个原值。`regress-seed.mjs` live 10/10：预置前无键 → 还原为无键；顶层切到 V 再固定 → 还原为 V；切到 W 再固定 → 还原为 W（修复前 7/10，三种情形全部停在空白会话）。

### 超大会话页签刷新恢复偶发永久「正在打开」（2026-12-18，顺带发现并修复）

**现象**：多页签刷新恢复时，活动的超大会话页签（14.6MB）偶发 90s 仍 `loading`（heavy-repro 8 次复现 1 次），非活动页签照常就绪。

**根因（live 实证，`heavy-repro.mjs` 失败现场 trace + `suspend-race.mjs` 20s 延迟目录 A/B 定量复现）**：嵌入实例导航链的第一步是「等目录就绪且目标在位」的 15s `pollUntil`——多实例并发启动时同源 HTTP/1.1 连接池排队，第三个嵌入实例的目录 15s 内未就绪，超时分支只 `console.warn`「嵌入会话目标未就绪或不存在（停在会话视图）」+ `markNetBootDone()` 就**放弃导航、永不重试**；而该实例的官方 `restoreSelection` 其实已按预置键恢复了目标（`document.title` 正确、4348 节点）。就绪信号 `navigated` 只在导航链里发出 → 父侧活动页签永久占位。叠加因素：父侧对「活动但未就绪」的页签按**隐藏**通知（`show = 活动且就绪`），嵌入侧在 `finishNavigate` 3s 后挂起其网络，进一步拖慢正文拉取。

**修复（嵌入侧两处 + 父侧一处）**：

1. 目录等待不放弃：15s 超时只降级为每 2s 慢轮询（`catalogWaitTimedOut` → `catalog late ready` → 续走原导航链），不再「停在会话视图」。
2. 导航守卫窗口（20s / 3 次重开）用尽仍未发出 `navigated` 时，`startLateWatch` 每 2s 继续复查，视图到位即补发 `navigated`（父侧不再永久占位）。
3. 父侧可见性通知按「是否活动页签」而非「是否已就绪」：活动页签未就绪时实例正在加载用户等待的内容，不得被挂起网络（iframe 的 `display` 仍按就绪门控，占位不露嵌入实例落点）。

**实测（live）**：`suspend-race.mjs 20000`（路由把 `/api/session/*` 延迟 20s，目录必晚于 15s）——修复前 NOT READY（trace 仅 `apply target → network suspended`，两条「停在会话视图」warn），修复后 READY（`27638ms catalog late ready → finishNavigate → navigated`，父侧 `match` 命中）；`heavy-repro.mjs` ×6 全 READY 且活动页签可见性日志全程 `true`（修复前 1/8 失败、日志含 `false`）；`regress.mjs` 17/17、`regress-seed.mjs` 10/10、`hmr-probe.mjs` 7/7。

**残留**：触发条件（多实例并发启动时连接池排队）本身未消除——两个会话 iframe 在恢复循环里同拍创建，且各自会按共享键整份打开对方目标（`T` 的实例 trace `catalog ready restored=HV`）；后续可做会话 iframe 启动串行化（前一个 `catalog ready` 再建下一个）。

### 桌面版修复（2026-12-24，用户报障：tab 插件只能在网页上生效，桌面版无法点击）

win-test Windows 工位全新安装 dsh Desktop 0.3.0-rc.5（`download.deepseek.com/desktop/dsh-latest-windows-x64.exe`），
desktop profile 以 `link:C:/repo/dsh-plugins/<插件>` 装入本插件 + sidebar-tabs + chat-polish，RDP 会话内
`--remote-debugging-port=9222` 启动，CDP 取证：

1. **嵌入实例永不启动（根因，桌面版独有）**：见上方「桌面版适配」。修复前 `iframe.contentWindow` 内
   `dshDesktopBoot` / `__DSH_LOCALE__` / `dshDesktop` 等全部 `undefined`（Electron 子框架无 preload），入口
   `run()` 停在协议注入的 `__DSH_BOOT_READY__` 门闩，`__ModuleLoader__` 永不出现；页签栏渲染但舞台恒显
   「正在打开」、`mainPanel` 持续 `display:none`。修复 = 顶层实例重放 `desktop.ready()` 注入并放行门闩。
2. **点已固定会话行被净失活（web 同样受影响，0.2.2 导航让位引入）**：官方 `openSession` → `replaceMain(…,'reveal')`
   末尾无条件调用 `layout.selectPanel(null)`，让位包装按字面「null = 回主视图」再让位 → `openSession` 刚激活
   的页签被紧随的 `selectPanel(null)` 失活。修复 = `selectPanel(null)` 改在原方法返回后按官方当前会话判定
   （已固定 → 激活其页签，否则回主视图）；非 null 面板目标仍按参数让位。
3. **未命名会话页签永不就绪（web 同样受影响）**：嵌入视图校验比对 `displayTitle`（未命名会话回落工作区
   目录名），而官方 `DocumentTitle` 对无持久标题的会话回落产品名 → 永不相等 → `navigated` 永不发出。
   修复 = 改比对 `SessionSummary.title`（`DocumentTitle` 同一字段），无持久标题时按选中态为准。

实测（desktop profile，RDP + CDP）：两页签刷新恢复 3.0–5.8s 全就绪；点页签 / 主视图页签 / 已固定会话行 /
未固定会话行 / 「新会话」按钮 / 📌 固定 / 页签右键菜单（视口内）/ ▾ 列表全部符合 README 口径；
**真实鼠标**（xdotool 经 RDP 注入，X11 坐标 = 客户区原点 (80,16) + 页面坐标）点击「default-workspace」
页签 → 激活、「新会话」主视图页签 → 失活、侧栏「功能」→ 导航显现、「Execute…」页签 → 激活；零 pageerror。
web 回归（live 3080，全新浏览器上下文）：`dshDesktopBoot` 缺席 → 桥零动作，恢复 3.4s、点已固定会话行
保持活动（修复 2 生效）、零错误。

## 已知限制

- 每页签一个完整 dsh web 实例（内存 / 独立连接），固定集合大时刷新启动变重；不做休眠 / 回收。超大会话（隔离实测 14.6MB）单页签 ≈2s 打开、RSS ≈1.2GB，与无页签栏时一致；官方会话视图本身无虚拟化，体积再大数倍时的上限未测。
- 会话行拖拽固定依赖官方行的 `draggable`（仅会话可重排时具备）；不可重排时该入口自然缺席（悬停 📌 / 右键可用）。
- 右键固定入口对功能导航项缺席（官方无等价目标种类）；悬停 📌 / 拖拽可用。
- 树虚拟化滚动时 📌 按钮允许一帧闪断（MutationObserver 自愈，与 sidebar-tabs 已知限制同级）。
- 页签栏是 `single` 插槽：其他占位者抢注时按注册顺序取胜者（当前默认组合为空）。
