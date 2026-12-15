# 主区下方常驻固定页签栏
<!-- knowledge: capability=pinned-tabs rev=2
     sources=spec/changes/add-pinned-tabs-bar,spec/changes/fix-pinned-tabs-popup-and-session-race -->

dsh web 三列下方横排固定页签栏（插件 fenix-dsh-pinned-tabs）：把工作区会话与功能面板钉成「同源 iframe 常驻页签」，切换只做 display 级显隐（滚动 / 输入草稿 / 后台流式全保留），只有关闭页签才销毁视图；常驻机制与嵌入契约见 [ADR-013](../../adr/ADR-013-same-origin-iframe-resident-views.md)。

## 规则

### 插件形态与页签栏占位

- fenix-dsh-pinned-tabs 为零构建双半插件：`client.js` 唯一逻辑载体（`window.__ModuleLoader__.load` 模块形态，React 经 `require('react')` 取自浏览器模块表）、`index.js` 空 `apply()`、`cordis.patch.yml` 仅 insert 注册、无新增依赖。
- 页签栏以 React 组件注册官方根插槽 `shell.bottom`（`kind: single, scope: root`，单一占位者、横跨三列下方全宽、占位者自控高度、默认为空）：有页签高 38px（栏内自左至右 = 34px 固定图标引导区、页签序列、尾部「页签数 + ▾」区），空态缩为 30px 提示行（说明三种固定方式与「关闭才销毁」，尾部区隐藏）；主内容列高度相应让位。栏与空态提示行盒模型 `border-box`，官方 `shell.bottom` 行不出横向滚动条。
- 颜色 / 字体 / 圆角只引用官方 CSS 变量 token（`--dsw-alias-*` / `--dsw-specific-sidebar-*` / `--dsw-static-deepseek-*`），亮暗随 `body[data-ds-dark-theme]` 自适应；可见文案经 `ctx.locale` 注册中英词典（zh 缺省中文、en 英文），词典内联 client.js。

### 固定对象与页签标识

- 页签目标仅两类：工作区会话 `session:<sessionId>`、功能区全局导航项 `panel:<panelId>`（取官方 `main` 插槽已注册的全局面板键）；页签 id 即目标标识，同一目标至多一个页签，重复固定 = 激活既有页签并闪烁一次高亮（不新增、顺序不变）。
- 不固定工作区本身、右侧栏工具面板或任何非全局导航面板。
- 页签标题实时取官方目录：会话页签跟随会话标题（重命名跟随，id 与顺序不变）、功能页签取面板注册显示名，缺失回退标识符本身。

### 固定入口与官方图钉分流

- 自有悬停 📌（22×22px，`data-fdx-pinned-tabs="pin"`）只注入**无官方图钉**的导航行与全部会话行，行 hover / 键盘聚焦可见；已固定行常显品牌色。点击 📌 弹菜单执行固定 / 跳转 / 取消固定（会话行菜单另有「在主区打开」）。
- 已固定到官方侧边栏的导航行有官方 `panelUnpin` 图钉，不注入自有 📌：document 捕获阶段拦截官方图钉点击，弹菜单提供「从侧边栏取消固定（官方动作，放行重派一次）+ 固定到页签栏 / 跳到已固定页签 / 取消固定页签」，不选官方动作则官方行为零触发。
- 📌 与菜单点击在 pointerdown / mousedown / click 三段 `stopPropagation`，不触发官方行的点击 / 选中 / 拖拽；注入只追加自有子节点，MUST NOT reparent 或改写官方行子树。
- 右键菜单：经官方 `ctx.contextMenus` 扩展点为会话目标贡献条目——未固定「固定到页签栏」、已固定「跳到已固定页签」与「取消固定（关闭页签）」；不自绘替代菜单、不 `preventDefault` 压制官方其他条目；功能导航项无等价右键目标种类时该入口缺席（悬停 📌 与拖拽兜底）。
- 拖拽固定：document 捕获阶段 `dragstart` 记录来源（经「行元素 → 目标标识」映射解析为 `session:*` / `panel:*`，不可解析则忽略）；页签栏作为 HTML5 拖放目标，`dragover` 按各页签中点判定插入位并显示 2px 品牌色指示线，空栏显示「松开固定到这里」虚线落点；`drop` 把目标按插入位加入集合并激活，已固定目标拖入 = 移动到插入位（不新增）；`dragleave` / `dragend` / `drop` 后清除指示线与落点。
- 拖拽落点为页签栏时官方会话行 drop 语义不外溢：官方行 drop 处理仅含树内重排（无打开语义），落点为页签栏时顶层与 iframe 控制台零 `Session reference … is released` / `Session opening failed` 错误；落点在会话树内时官方重排语义不变。竞争消除由嵌入侧打开稳定化承担（见嵌入模式契约）。
- 导航行由本插件补挂 `draggable="true"`；会话行沿用官方自身 draggable（官方仅可重排时提供，此时拖拽固定可用，否则该入口对会话行自然缺席不报错）。
- 官方重渲染（会话增删、树虚拟化滚动、面板切换）后由 MutationObserver（documentElement 子树 childList + 侧栏根 class，microtask 去抖）重贴 📌 与 draggable、维护行映射，已固定标记与页签状态不被冲掉。

### 弹层可点性纪律

- 页签右键菜单与 ▾ 全部页签列表的每个条目自渲染起立即可被真实指针点击：MUST NOT 存在使元素几何持续变化的动画（打开动画仅允许一次性 ≤150ms 透明度过渡、不循环）；MUST NOT 打开后无用户操作即被关闭——document 级「点击外部关闭」监听跳过打开该弹层的同一事件，且不按 scroll 事件关闭（关闭触发 = 点击外部 / Escape / 滚轮，避免行重渲染引发列表 scroll 瞬关）；MUST NOT 被舞台 iframe 或 `shell.bottom` 兄弟层遮挡（z-index 高于两者、不置于被裁剪的层叠上下文）。
- 弹层 fixed 定位 MUST 视口钳制：菜单提交后绘制前按实测宽高留 8px 边距钳制并做越界翻转，列表以 bottom 锚定页签栏上方并对矮视口钳 `maxHeight`，条目不得溢出视口；条目可见即可点，点击后对应动作立即执行。

### iframe 常驻舞台与 display 级切换

- 舞台容器 `<div data-fdx-pinned-tabs="stage">` 追加在官方主内容列 `[class*="centerCol"]` 内、官方主面板 `[class*="mainPanel"]` 之后（flex 子项、`position: relative`、默认 `display: none`）；每页签恰一个同源 iframe（`absolute; inset: 0`，`src` = `location.origin + location.pathname + '#fenix-pinned-tabs=' + encodeURIComponent(页签 id)`），仅活动页签的 iframe 可见。
- 页签激活：舞台显示、官方主面板内联 `display: none`（节点仍在 DOM，官方视图隐藏态照常更新）；全部页签失活：移除内联 display、舞台隐藏。
- 切换 MUST NOT 重设 iframe `src`、MUST NOT 移除非关闭页签的 iframe、MUST NOT reparent 官方节点；滚动位置、输入草稿、后台流式输出切换前后原样保留。官方重渲染重建主列后由 MutationObserver 把舞台重挂回末位并重贴内联 display，活动 iframe 不重载。
- iframe 由命令式 API 管理（mount / show / hide / destroy），不进 React 协调，页签栏重渲染与 iframe 生命周期解耦。

### 嵌入模式契约（iframe 内实例）

- `window.top !== window` 判定嵌入态：嵌入实例不注册页签栏、不注入舞台 / 固定按钮 / 监听器（防嵌套页签与递归），不写 `fenix-pinned-tabs.v1`，不读写外层窗口 DOM。
- 与共装的 fenix-dsh-dashboard-bridge URL 路由互斥：bridge 的 `installUrlRouter` / `bootToNewSession` 在嵌入实例整体 no-op，不把本插件 hash（`#fenix-pinned-tabs=<目标>`）按「无深链」新开空白会话或改写 iframe URL。
- URL hash `fenix-pinned-tabs=<页签 id>` 指定目标，官方注册表就绪后导航：会话走官方按 id 打开入口（安装版 `uiWorkspace.openSession(sessionId)`），面板走 `ctx.layout.selectPanel(panelId)`（注册表尚无该键时条件轮询等待，超时 `console.warn` 一次并停在会话视图）。
- 打开会话前，若官方启动恢复的当前会话 R 存在且 ≠ 目标，先以自有引用（`sessions.retain`）等 R 的 body 打开完成再切换、后释放，消除 sidebar-right 视图引用 ready 未决被释放的 `Session reference … is released` 错误；该稳定化覆盖刷新恢复、📌、右键与拖拽的全部嵌入打开路径；15s 超时或 API 形状漂移零异常降级为直接打开并 warn 一次。
- 导航守卫：导航完成后 12s 内每 500ms 复查 iframe 内当前会话，≠ 目标即重开（最多 3 次）；嵌入实例留 `window.__fdxPinnedTabsEmbedTrace` 时序诊断。
- 导航完成后隐藏 chrome：先 `ctx.layout.toggleSidebar()`（已收起则跳过），再注入 `<style data-fdx-pinned-tabs="embedded">` 把官方 frame 内联 `grid-template-columns` 首轨以 `!important` 归零并 `display: none` 侧栏列（其余轨道按官方内联现值保留，frame 内联被 React 重写时经 style 观察器重算、右栏开合自适应）；归零失败降级为仅收起（保留官方 56px 窄轨）并 warn。

### 激活、关闭与销毁

- 单击页签激活（舞台显示其 iframe、其余隐藏）。关闭页签 = 页签 × / 鼠标中键 / 页签右键菜单「关闭页签 / 关闭其他 / 关闭右侧全部」/ 取消固定 / 会话被删除，一律把页签移出集合并从 DOM 移除其 iframe（嵌入实例卸载、连接关闭）——这是唯一视图销毁路径，关闭不弹确认。
- 关闭活动页签激活原位右邻，无右邻则左邻，集合为空则全部失活（主区回官方视图、空态提示行出现）。
- 固定集合中的会话在官方目录消失（被删除）时页签自动关闭并 `console.info` 一次，侧栏对应行清除已固定标记。

### 与官方导航共存分流

- 不拦截官方侧栏点击 / 选中行为；订阅官方选中变化（当前会话与 `activePanelId`）分流：新选中目标已固定 → 激活该页签（不新增、官方主面板保持隐藏）；新选中目标未固定 → 全部页签失活、主区回官方视图显示该目标，页签栏与固定集合不变。
- 页签激活 MUST NOT 反向改写官方选中项（零副作用）；侧栏高亮跟随官方选中而非页签。

### 状态标记、溢出与排序

- 会话页签标题右侧渲染 8px 状态点，与官方会话目录同源、推送实时更新不轮询：运行中 = 绿色脉冲（`--dsw-static-green-*`）；待处理（存在待审批 / 待回答交互）= 琥珀静态（`--dsw-static-amber-*`）；刚完成（完成后提醒未查看）= 品牌色静态；其余不渲染。功能页签不渲染状态点。
- 页签宽度 76px–240px 弹性收缩（超出标题省略号、`box-sizing: border-box`）；页签区溢出时两端渲染 ‹ › 箭头（仅溢出时在场、起 / 终点禁用态翻转、点击滚动半个视口宽、活动页签自动滚入视野、滚轮纵横转换），页签区 `overflow-x: hidden` 不出滚动条；尾部「页签数 + ▾」打开全部页签列表（标题 + 状态点 + 当前标记），点击项激活对应页签、列表关闭，条目守弹层可点性纪律。
- 页签可拖动排序（HTML5 DnD、插入指示线），新顺序即时生效并持久化，活动页签不变。

### 持久化与恢复

- localStorage 单键 `fenix-pinned-tabs.v1`（JSON `{ tabs: string[], active: string | null }`）；集合为空不写键（缺省即空）。
- 启动按序重建页签与 iframe；「目录中已不存在」的失配判定等官方会话目录首次推送就绪后执行（条件轮询），目录未就绪前不得以不存在为由丢弃任何会话页签，等待超 15s 保留全部会话页签并 `console.warn` 一次；`active` 非法回官方视图。
- 值损坏（非 JSON / 非对象 / 字段非法）按空集处理并覆盖写回；存储不可用或写入抛错降级会话内记忆、零异常。页面刷新 = iframe 重新加载并各自重开目标。

### 失配回退、停用与零残留

- 舞台必需锚点（`[class*="centerCol"]`、`[class*="mainPanel"]`）任一 15s 宽限后未命中 → 页签栏组件渲染为空：不注舞台与任何 `<style>`、不写 localStorage、零异常，`console.warn` 含失配锚点名且同锚只告警一次；MUST NOT 向 `document.body` 追加第二个应用根。
- 插件清单 `enabled=false` 时 loader 不装载、零动作（与未安装一致）；停用即卸载路径，无设置总开关。
- 宿主 dispose 或 `shell.bottom` 组件卸载时执行完整 teardown：断开全部观察器与监听器、移除舞台与全部 iframe、移除自有 `<style>`、移除官方主面板内联 display 与侧栏行已固定标记 / 📌、清除 `data-fdx-pinned-tabs` 痕迹，官方布局与未安装一致；teardown 往返幂等。

### 主题与共装共存

- 状态点取官方 green / amber / deepseek 静态 token，不写字面色值。
- 主题跟随验收走可执行路径：在无活动页签（空态提示行）或页签栏可见态下，经官方主题切换入口或 `body[data-ds-dark-theme]` 属性探针切换亮暗，断言页签栏计算样式（背景 / 文字 / 边框）等于官方对应 token 的深 / 浅取值；有活动页签时官方主面板按 SPEC 隐藏，不得以「在官方主面板内找主题开关」为验收前提。
- 与 fenix-dsh-sidebar-tabs 共装：页签栏独立于「功能 / 工作区」分段控件，两态下导航行 / 会话行固定入口均在位，分段控件行为不变。
- 与 fenix-dsh-sidebar-menu-order 共装：共用导航拖拽手势、以落点区分语义——落导航列表内 = 排序（官方语义不变、不新增页签），落页签栏 = 固定（不改导航顺序），双方互不触发对方语义。
- 与 fenix-dsh-settings-dock、fenix-dsh-session-advanced-search 共装：不改侧栏列几何与 Workspaces 区挂载点；各插件 MutationObserver 只维护自有元素。

## 代码锚点

- 主实现：`fenix-dsh-pinned-tabs/client.js`（页签栏 React 插槽组件、舞台与 iframe 命令式管理、固定入口与官方图钉分流、弹层钳制、嵌入模式契约与导航守卫、持久化、自愈与 teardown 全部逻辑；顶部 `SEL` 与锚点签名实证注释为升级重钉第一修缝点）。
- 注册与形态：`fenix-dsh-pinned-tabs/cordis.patch.yml`（insert 注册）、`fenix-dsh-pinned-tabs/package.json`（exports 三入口、零构建）、`fenix-dsh-pinned-tabs/index.js`（Host 半空 `apply()`）。
- 消费方（嵌入侧依赖的官方入口）：`uiWorkspace.openSession(sessionId)`、`ctx.layout.selectPanel(panelId)` / `ctx.layout.toggleSidebar()`、`ctx.contextMenus`、`ctx.locale`、`sessions.retain(id, { source })`。
- 守卫测试：无单测目录（对齐 sidebar-tabs 零构建先例），`node --check` + plugin-rollout 口径隔离 profile 真机走查全部 Scenario。
- 签名字证与重钉指引：`fenix-dsh-pinned-tabs/README.zh.md`（锚点签名实证、嵌入 hash 契约、根因实证与 live 反馈修复记录、降级形态、验收口径）；真机验收证据：`.fenix/verify-evidence/add-pinned-tabs-bar/`、`.fenix/verify-evidence/fix-pinned-tabs-popup-and-session-race/`。

## 溯源

- 2026-12-15 add-pinned-tabs-bar（spec/changes/add-pinned-tabs-bar/）— 新建本页：页签栏 shell.bottom 插槽占位与空态、固定对象与标识、固定入口与 MutationObserver 自愈、同源 iframe 常驻舞台与 display 级切换、嵌入模式契约（含首轨归零降级路径）、激活 / 关闭 / 销毁语义、官方导航共存分流、状态标记、溢出排序与全部页签列表、localStorage 持久化恢复、失配零注入与停用零残留、主题 token 与共装落点语义分离，全部规则首次蒸馏入库。
- 2026-12-15 fix-pinned-tabs-popup-and-session-race（spec/changes/fix-pinned-tabs-popup-and-session-race/）— 修订本页：新增弹层可点性纪律（右键菜单 / ▾ 列表条目渲染即可点、视口钳制）；拖拽固定补零引用释放错误规则（官方行 drop 无打开语义，嵌入打开稳定化覆盖全部入口并随 README 实证钉死）；导航行官方图钉改拦截弹菜单（废除自有 📌 与官方钮同位右移避让旧规则）；页签溢出改两端箭头滚动并修空态行盒模型（废除页签栏横向滚动旧规则）；嵌入契约补 bridge URL 路由器嵌入态 no-op 与导航守卫；主题跟随补可执行验收路径（属性探针，主面板隐藏不再是验收障碍）。
