/**
 * fenix-dsh-pinned-tabs — Client 半（零构建，形态对齐 fenix-dsh-sidebar-tabs /
 * dsh-doc templates/decoration/client.js）。
 *
 * 在 dsh web 三列下方占位官方根插槽 shell.bottom（kind: single, scope: root，
 * dsh-client-ui-layout src/client/index.ts:96/199）注入横排固定页签栏，把
 * 工作区会话与功能面板固定为「同源 iframe 常驻页签」：每个页签对应一个嵌入
 * dsh web 自身的 iframe（嵌入模式经 URL hash 指定目标），全部常驻于追加在
 * 官方主内容列末位的「舞台」容器；切换页签只做 display 级显隐（滚动位置 /
 * 输入草稿 / 后台流式全部保留），只有关闭页签才移除 iframe（销毁）。
 *
 * ══ 锚点签名实证（dsh 0.2.2-rc.5 安装版 bundle 源码，升级重钉第一修缝点）══
 *  - 主内容列 [class*="centerCol"]：dsh-client-ui-layout/src/client/AppFrame.tsx:42
 *    `return <div className={css.centerCol} …>{props.children}</div>`（CenterColumn）；
 *    flex 列容器，官方主面板是其 flex:1 子项，本插件舞台追加为末位子项。
 *  - 主面板 [class*="mainPanel"]：同文件 :48 `return <div className={css.mainPanel}
 *    data-global-panel={panelId !== null || undefined}>`；renderSlot('main', …)
 *    keyed 插槽的挂载壳，一次只渲染一个条目（entryKey = panelId ?? 'conversation'）。
 *  - 全局导航 nav[class*="panelList"]：dsh-client-ui-sidebar/src/client/
 *    SidebarRoot.tsx:417 `<nav className={css.panelList} aria-label={t('panels.label')}>`；
 *    行集合为 nav 直子 [class*="panelEntry"]（fenix-dsh-sidebar-menu-order 同源实证）。
 *  - Workspaces 区 [class*="regionArea"]：同文件 :453 `<div className={css.regionArea}>`
 *    = renderSlot('sidebar.workspaces') 挂载壳；会话行键名 sessionRow
 *    （dsh-client-ui-workspace/src/client/rows/Rows.module.css .sessionRow）。
 *  - shell.bottom（single/root）：dsh-client-ui-layout/src/client/index.ts:96 与 :199
 *    `'shell.bottom': { kind: 'single', scope: 'root' }`；渲染于 AppFrame.tsx:325-326
 *    `div.css.bottomRow[data-shell-bottom] > renderSlot('shell.bottom', {})`，横跨三列
 *    下方、占位者自控高度、默认为空（empty content reserves no space）。
 *  - uiWorkspace.openSession(sessionId)：服务名 'uiWorkspace'（dsh-client-ui-sidebar
 *    src/client/index.ts:54 `ctx.get('uiWorkspace')` 同款注入）；实现
 *    dsh-client-ui-workspace/src/client/navigation.ts:293 `openSession(target) {
 *    this.replaceMain(target, this.lifetime.signal, 'reveal') }` — 同步 void。
 *  - layout.selectPanel(panelId)：dsh-client-ui-layout/src/client/service.ts:72-77，
 *    对未注册键 `throw new Error('layout.selectPanel: main panel "<id>" is not
 *    registered')` 且不改选中 → 面板目标必须条件轮询等待注册表（slots.entries('main')
 *    的 options.key 集合，layout retainMainPanels 同源）后再调用。
 *  - layout.toggleSidebar()：同文件 :93-95 → store.toggleSidebar（官方收起仍保留
 *    56px 窄轨；frame 内联 gridTemplateColumns = `${cols.sidebar}px minmax(…px, 1fr)
 *    minmax(0px, …px)`，AppFrame.tsx:295-297 React 每次渲染重写）。
 *  - ctx.contextMenus.register：dsh-client-ui-context-menu/src/client/registry.ts:30
 *    `register<K>(input: MenuContribution<K>)`，input = { id, target, order,
 *    observe?, resolve(target, signal) → MenuAction[] }；MenuAction = { id, label,
 *    run?, disabled?, danger?, separatorBefore? }（types.ts:60-73）。目标种类全集
 *    ContextMenuTargetMap（types.ts:28-42）= session | file | directory | url |
 *    image | tab —— 无「功能导航项」等价目标种类 → 右键入口对功能项缺席（SPEC
 *    明文允许，悬停 📌 与拖拽兜底）；session 值 = { sessionId, displayTitle }。
 *  - 会话目录：ctx.sessions.list = ObservableSnapshot<SessionListState>
 *    （dsh-api-session-controller/src/client/sessions/service.ts:61-69），
 *    { ids, byId, phase: 'pending'|'ready', projectionsBySession }；phase ready =
 *    目录首推就绪（空工作区也是 ready，manager.ts:42）。行摘要 SessionSummary
 *    （service.ts:27-57）：displayTitle（durable title → project basename → id）、
 *    running、retainedBy.mainView（官方当前会话判定，dsh-client-ui-session
 *    src/client/index.ts:465-468 同款）。状态点取值与官方侧栏行同源（root hook
 *    useSessionStatus → SessionStatusSnapshot，dsh-client-ui-session
 *    src/client/index.ts:58-67/299）：pendingInteraction（'approval'|'plan-review'|
 *    'question'，待处理琥珀）> running（运行中绿脉冲）> completionUnread（刚完成
 *    品牌色静态）——优先级照抄 dsh-client-ui-workspace Rows.tsx sessionStatuses。
 *  - 模块形态：window.__ModuleLoader__.load({ id, factory(require) })，React 经
 *    require('react') 取自浏览器模块表（React 18.2，dsh-doc
 *    templates/decoration/client.js 同款；require('@deepseek-ai/…') 有仓内
 *    fenix-dsh-auth/client.js:50 生产先例）。root 插槽组件收标准 props：每个根级
 *    hooks 源 X 绑定为 useX 选择器 hook（useSessions/useSessionStatus/usePanelInfo，
 *    dsh-client-ui-renderer scoped-slots.tsx materializeStandardBinding:497-518），
 *    register 选项声明 locale 命名空间时注入 t（localeSeat，scoped-slots.tsx:608-617）。
 *
 * 行为（specs/pinned-tabs）：
 *  - 角色：启动即以 window.top !== window 判定。embedded（iframe 内）不注册页签栏 /
 *    舞台 / 📌 / 监听器、不写 fenix-pinned-tabs.v1，只按 hash 目标导航 + 隐藏 chrome；
 *    顶层实例零嵌入逻辑。
 *  - 固定对象两类：session:<sessionId> / panel:<panelId>；同一目标至多一个页签
 *    （重复固定 = 激活既有页签并闪烁一次）。
 *  - 三种固定入口：悬停 📌（行 hover/:focus-within 可见、已固定行常显品牌色、点击
 *    已固定行 = 取消固定）、官方右键菜单（contextMenus 官方扩展点，不压制官方条目）、
 *    HTML5 拖拽（document 捕获 dragstart 经 WeakMap 解析来源；页签栏按中点判插入位 +
 *    2px 品牌色指示线，空栏虚线落点提示；导航行补挂 draggable 自愈，会话行沿用
 *    官方 draggable；与 fenix-dsh-sidebar-menu-order 以落点分离语义）。
 *  - 常驻舞台：div[data-fdx-pinned-tabs="stage"] 追加为 centerCol 末位 flex 子项
 *    （flex:1 1 auto; min-width:0; min-height:0; position:relative; 默认 display:none），
 *    每页签恰好一个 iframe（absolute; inset:0; border:0，src = origin+pathname+
 *    '#fenix-pinned-tabs=<enc(id)>'）；命令式 mount/show/hide/destroy，切换不重设
 *    src、不移除非关闭页签的 iframe、不 reparent 官方节点；激活 = 舞台显示 +
 *    mainPanel 内联 display:none，全部失活反向恢复。
 *  - 自愈：documentElement 子树 childList + 侧栏根 attributes[class]，microtask
 *    去抖合并一次维护（重挂舞台回末位、重贴 mainPanel display、重贴 📌、重补
 *    draggable）；锚点恢复命中自动重新注入；内联样式变更不触发 childList、无反馈环。
 *  - 官方导航共存：订阅当前会话（sessions.list retainedBy.mainView）与
 *    activePanelId（layout.panelInfo）——变为已固定目标 → 激活该页签（主面板保持
 *    隐藏）；变为非固定目标 → 全部失活（主区回官方视图）；目录首推就绪前的首个
 *    快照只作基线不触发（防刷新恢复被启动导航冲掉）；页签激活不反向改写官方选中。
 *  - 状态 store（ADR-009 pub/sub 模块级单例）：tabs + active；pin/activate/close/
 *    reorder/closeOthers/closeRight；关闭活动页签邻位规则（右邻→左邻→空集回官方）；
 *    订阅官方目录——标题跟随重命名、会话消失自动关闭并 console.info 一次、状态点
 *    同源官方（功能页签无状态点）；面板页签标题取官方面板注册显示名。
 *  - 持久化：localStorage 单键 fenix-pinned-tabs.v1（{tabs, active}；空集不写键）；
 *    启动恢复按条件轮询等目录 phase ready 后再判失配丢弃（15s 未就绪保留全部会话
 *    页签并 console.warn 一次，绝不以「不存在」误删未就绪目录的页签）；丢弃后修正
 *    写回、active 非法回官方视图；损坏按空集；写入抛错降级会话内记忆；全路径
 *    try/catch 零异常冒泡。
 *  - 失配退出：舞台必需锚点（centerCol/mainPanel）任一未命中 → 页签栏组件渲染空、
 *    不注入舞台与 style、不写 localStorage；侧栏锚点（panelList/regionArea）15s
 *    静默宽限后按锚点名限流 warn（同锚一次、命中恢复复位），零异常。
 *  - 内存缺陷修复（2026-12-17）：① 活动页签未就绪时的舞台占位按内容键幂等——此前每次
 *    maintain 都重建占位子节点，经 documentElement 子树观察器形成永不回宏任务的微任务环，
 *    嵌入实例 navigated 永远进不来、父页面主线程饿死、内存线性增长（主线程冻死本体，与会话
 *    大小无关）；② 预热 spare / 面板实例启动前把共享键 dsh.sessions.current 中性化到既有空白
 *    会话（官方 restoreSelection 会让每个新实例整份打开该键指向的会话，隐藏实例因此多渲染
 *    一份「上次选中会话」），嵌入实例不回写该键，实例启动串行化，预置只在顶层恢复落地后进行。
 *  - 桌面版适配（2026-12-24，dsh Desktop 0.3.0-rc.5 Windows 真机实证）：桌面版页面经
 *    dsh-app:// 协议装载，启动注入（__ModuleLoader__ 门面 / client-modules / __DSH_BOOT__）
 *    由主框架 preload 暴露的 dshDesktopBoot.ready() 索取，Electron 子框架无 preload → 嵌入
 *    iframe 永停「Loading plugins…」、页签永久「正在打开」。顶层实例在 iframe load 后代行
 *    preload 职责（重放同一 ready() 的注入行 + 共享桥接对象 + 放行 __DSH_BOOT_READY__ 门闩），
 *    web 零动作；顺带修正导航让位对 selectPanel(null) 的字面判定（openSession('reveal') 末尾
 *    无条件调用 → 已固定会话行点击被净失活）与未命名会话的视图校验比对源（title 而非
 *    displayTitle，否则未命名会话页签永不就绪）。
 *  - teardown（ctx dispose / 组件卸载同源）：断开全部观察器与 document 级监听、
 *    移除舞台与全部 iframe、移除自有 style、移除 mainPanel 内联 display、移除行内
 *    📌 与标记、移除补挂 draggable、注销右键条目；往返幂等、零残留。
 *
 * 主题：颜色全部引用官方 token（--dsw-alias-* / --dsw-static-*），零字面色值，
 * 随 body[data-ds-dark-theme] 亮暗自适应；文案经 ctx.locale 内联中英词典（D8）。
 */
(function () {
	'use strict'

	window.__ModuleLoader__.load({
		id: 'fenix-dsh-pinned-tabs',
		factory(require) {
			var React = require('react')

			var createElement = React.createElement
			var useEffect = React.useEffect
			var useRef = React.useRef
			var useState = React.useState
			var useSyncExternalStore = React.useSyncExternalStore

			var PLUGIN_ID = 'fenix-dsh-pinned-tabs'
			var STORE_KEY = 'fenix-pinned-tabs.v1'
			var MARK = 'data-fdx-pinned-tabs'
			var LOG = '[' + PLUGIN_ID + '] '

			/* ══ 锚点（CSS-modules 键名子串匹配，免疫构建哈希漂移；升级重钉 = 只改本表）══ */
			var SEL = {
				centerCol: '[class*="centerCol"]',
				mainPanel: '[class*="mainPanel"]',
				sidebarCol: '[class*="sidebarCol"]',
				panelList: 'nav[class*="panelList"]',
				panelEntry: '[class*="panelEntry"]',
				regionArea: '[class*="regionArea"]',
				sessionRow: '[class*="sessionRow"]',
				frame: 'div[class*="frame"]',
			}
			/* 拖拽来源候选行（dragstart 反查 closest 用） */
			var ROW_SELECTOR = SEL.panelEntry + ', ' + SEL.sessionRow

			var GRACE_MS = 15000
			var POLL_MS = 250
			var TAB_MIN = 76
			var TAB_MAX = 240

			/* 共享键预置的顶层恢复落地宽限（R2）：目录就绪后顶层仍未持有 mainView 引用时，最多再等这么久 */
			var SEED_SETTLE_MS = 3000

			/* 角色：window.top !== window → embedded（跨源 Top 属性访问抛错时按嵌入处理，
			 * 宁可少注入不可递归嵌套页签） */
			var EMBEDDED = (function () {
				try { return window.top !== window } catch (e) { return true }
			})()
			/* 嵌入实例不回写共享键 dsh.sessions.current（R2，2026-12-17 隔离 profile 实证）：官方 selection store 每次 set 都
			 * localStorage.setItem 该键。嵌入实例恢复/导航到目标时会把它覆写成页签目标——既让顶层的「上次会话」变成
			 * 任一页签最后落地的会话，也会在并发启动期覆盖其它实例的预置（页签 iframe 写回 HV → 300ms 后启动的 spare 读到 HV）。
			 * 嵌入实例的选中完全由本插件 hash 导航决定、无需持久化，故在本 iframe 内拦截对该键的写入（读取不受影响）；
			 * 模块工厂早于目录就绪（官方 restoreSelection 在目录就绪后才 selection.set），拦截必然先于首次写回。 */
			if (EMBEDDED) {
				try {
					var sp = window.Storage && window.Storage.prototype
					if (sp && typeof sp.setItem === 'function' && !sp.__fdxPinnedTabsNoSeedWrite) {
						var origSetItem = sp.setItem, origRemoveItem = sp.removeItem
						sp.setItem = function (k, v) { if (k === 'dsh.sessions.current') return; return origSetItem.call(this, k, v) }
						sp.removeItem = function (k) { if (k === 'dsh.sessions.current') return; return origRemoveItem.call(this, k) }
						sp.__fdxPinnedTabsNoSeedWrite = true
					}
				} catch (e) { /* 形状漂移：退化为预置保持兜底 */ }
			}

			/* ══ locale 词典（D8 内联中英；zh 缺省中文、en 英文，经 register 选项注入 t）══ */
			var LOCALE_NS = 'fenix-pinned-tabs'
			var DICT = {
				zh: {
					tablistAria: '固定页签栏',
					pinRowAria: '固定到页签栏',
					emptyHint: '点击侧栏行的图钉选「固定到页签栏」、右键选「固定到页签栏」或拖拽行到此栏即可固定；切换不重载，关闭页签才销毁。',
					pinTab: '固定到页签栏',
					jumpPinned: '跳到已固定页签',
					unpinClose: '取消固定（关闭页签）',
					closeTabAria: '关闭页签',
					menuClose: '关闭页签',
					menuCloseOthers: '关闭其他',
					menuCloseRight: '关闭右侧全部',
					listTitle: '全部页签',
					dropHint: '松开固定到这里',
					countAria: '已固定页签数',
					toggleListAria: '全部页签列表',
					tabMenuAria: '页签菜单',
				rowMenuAria: '固定方式',
				menuPinSidebar: '固定到侧边栏',
				menuUnpinSidebar: '从侧边栏取消固定',
				menuOpenMain: '在主区打开',
				arrowLeftAria: '向左滚动页签',
				arrowRightAria: '向右滚动页签',
				menuClosePanelTabs: '关闭该面板的全部页签',
				homeTab: '主视图',
				loadingTab: '正在打开',
				homeNewSession: '新会话',
				homeTabAria: '主视图（新会话与未固定的会话、功能页在此显示）',
				},
				en: {
					tablistAria: 'Pinned tabs',
					pinRowAria: 'Pin to tab bar',
					emptyHint: 'Click a sidebar row\'s pin and choose "Pin to tab bar", right-click → "Pin to tab bar", or drag a row here to pin. Switching never reloads; closing a tab destroys it.',
					pinTab: 'Pin to tab bar',
					jumpPinned: 'Jump to pinned tab',
					unpinClose: 'Unpin (close tab)',
					closeTabAria: 'Close tab',
					menuClose: 'Close tab',
					menuCloseOthers: 'Close others',
					menuCloseRight: 'Close tabs to the right',
					listTitle: 'All tabs',
					dropHint: 'Drop to pin here',
					countAria: 'Pinned tab count',
					toggleListAria: 'All tabs list',
					tabMenuAria: 'Tab menu',
				rowMenuAria: 'Pin options',
				menuPinSidebar: 'Pin to sidebar',
				menuUnpinSidebar: 'Unpin from sidebar',
				menuOpenMain: 'Open in main view',
				arrowLeftAria: 'Scroll tabs left',
				arrowRightAria: 'Scroll tabs right',
				menuClosePanelTabs: 'Close all tabs of this panel',
				homeTab: 'Main view',
				loadingTab: 'Opening',
				homeNewSession: 'New session',
				homeTabAria: 'Main view (new sessions and unpinned sessions / panels show here)',
				},
			}
			/* 语言降级词典（ctx.locale 全链缺席时 zh 直出，零异常） */
			function fallbackT(key) {
				return (DICT.zh && DICT.zh[key]) || key
			}

			/* ══ 锚点探测 ══ */
			function findCenterCol() {
				var all = document.querySelectorAll(SEL.centerCol)
				for (var i = 0; i < all.length; i++) {
					if (all[i].querySelector(SEL.mainPanel)) return all[i]
				}
				return all[0] || null
			}
			function anchors() {
				var center = findCenterCol()
				var mainPanel = center ? center.querySelector(SEL.mainPanel) : null
				return { center: center, mainPanel: mainPanel }
			}

			/* ══ 锚点状态 pub/sub（页签栏组件据此渲染空 / 正常）══ */
			var anchorStore = (function () {
				var ok = false
				var listeners = new Set()
				return {
					get: function () { return ok },
					set: function (v) {
						if (v === ok) return
						ok = v
						listeners.forEach(function (fn) { fn(ok) })
					},
					subscribe: function (fn) { listeners.add(fn); return function () { listeners.delete(fn) } },
				}
			})()

			/* ══ 在场公告（plugin-presence-protocol，spec=add-plugin-presence-gated-toggles）══
			 * 跨插件「client 半已加载」登记表 + 变更事件：公告判据 = 注入生效（必需锚点
			 * centerCol/mainPanel 命中、舞台与 style 注入完成）。协议常量（登记表键名
			 * __fenixPluginPresence / 事件名 fenix-plugin-presence）与消费侧
			 * fenix-dsh-chat-polish、fenix-dsh-sidebar-tabs 三处逐字一致（各插件 tests
			 * 源码钉兜底）；零共享模块内联实现（零构建插件无共享 npm 包），任一侧缺席/
			 * 旧版互不影响。公告链路全 try/catch 零异常外溢——本插件 MUST NOT 依赖
			 * 消费侧存在。撤销 = 从登记表删除（design Risks 记录的简化口径：同 window
			 * 单实例、HMR 换代旧半撤销→新半公告的瞬窗内消费侧行隐藏一帧后恢复，可接受）。
			 * 公告点在 maintain 的 stageOk 分支注入调用完成之后（anchorStore.set(true)
			 * 先于注入，MUST NOT 在订阅回调内抢注入前公告）；失配零注入退出路径
			 * 从未公告（幂等旗标守卫），撤销只发生在「已公告后转失配」与 dispose。 */
			var PRESENCE_KEY = '__fenixPluginPresence'
			var PRESENCE_EVENT = 'fenix-plugin-presence'
			var presenceAnnounced = false
			function announcePresence(loaded) {
				var next = loaded === true
				if (next === presenceAnnounced) return /* 幂等：状态无变化不重复写表/派发 */
				try {
					var set = (globalThis[PRESENCE_KEY] = globalThis[PRESENCE_KEY] || new Set())
					if (next) set.add(PLUGIN_ID)
					else set.delete(PLUGIN_ID)
					presenceAnnounced = next
					window.dispatchEvent(new CustomEvent(PRESENCE_EVENT, { detail: { name: PLUGIN_ID, loaded: next } }))
				} catch (e) { /* 登记表被第三方改写 / 事件面异常：公告是增强面，零异常外溢 */ }
			}

			/* ══ 空态栏显示开关（2026-12-15 用户需求：无页签时可选择不显示空页签栏 = 与未安装一致）
				 * 真相源 = fenix-dsh-chat-polish 设置行 featureId 'pinned-tabs-empty-bar'（2026-12-22 起
			 * 缺省关闭=隐藏：键缺席/损坏/非 true 一律隐藏，仅持久化 true 显示——与 chat-polish
			 * DEFAULT_OFF_IDS 同步，两侧缺省不一致会出现「面板显示关、空态栏照常渲染」分裂态），
				 * 本插件只读门控 + 监听 fenix-pinned-tabs-empty-bar:enabled 即时生效（ADR-010 契约同 sidebar-tabs）══ */
			var EMPTY_BAR_FEATURE = 'pinned-tabs-empty-bar'
			var EMPTY_BAR_EVENT = 'fenix-pinned-tabs-empty-bar:enabled'
			var emptyBarStore = (function () {
				var hidden = readEmptyBarHidden()
				var listeners = new Set()
				function readEmptyBarHidden() {
					try {
							var raw = window.localStorage.getItem('fenix-chat-polish.toggles')
							if (!raw) return true
							var parsed = JSON.parse(raw)
							return !(parsed && typeof parsed === 'object' && parsed[EMPTY_BAR_FEATURE] === true)
					} catch (e) { return true } // 损坏/不可用 → 隐藏（缺省关闭）
				}
				return {
					get: function () { return hidden },
					subscribe: function (fn) { listeners.add(fn); return function () { listeners.delete(fn) } },
					set: function (h) { h = h === true; if (h === hidden) return; hidden = h; listeners.forEach(function (fn) { fn(hidden) }) },
				}
			})()

			/* ══ 元数据 pub/sub（面板标题缓存 + 重复固定闪烁信号）══ */
			var metaStore = (function () {
				var state = { titles: {}, flash: null, official: { panel: null, session: null } } // flash = { id, seq }；official = 官方面板/会话当前态（主视图页签标题）
				var listeners = new Set()
				var flashTimer = undefined
				function notify() { listeners.forEach(function (fn) { fn(state) }) }
				return {
					get: function () { return state },
					subscribe: function (fn) { listeners.add(fn); return function () { listeners.delete(fn) } },
					setTitles: function (titles) { state = { titles: titles, flash: state.flash, official: state.official }; notify() },
				setOfficial: function (panel, session) { if (state.official.panel === panel && state.official.session === session) return; state = { titles: state.titles, flash: state.flash, official: { panel: panel, session: session } }; notify() },
				/* 面板实时标题变化通知（新对象引用保证 useSyncExternalStore 感知） */
				touch: function () { state = { titles: state.titles, flash: state.flash, official: state.official, tick: (state.tick || 0) + 1 }; notify() },
					flash: function (id) {
						state = { titles: state.titles, flash: { id: id, seq: (state.flash ? state.flash.seq + 1 : 1) }, official: state.official }
						notify()
						if (flashTimer) clearTimeout(flashTimer)
						flashTimer = setTimeout(function () {
							flashTimer = undefined
							state = { titles: state.titles, flash: null, official: state.official }
							notify()
						}, 650)
					},
				}
			})()

			/* 面板多实例（2026-12-15 用户需求：同一功能菜单可开多个页签，如概览进不同 Spec 详情）：
			 * 面板页签 id = 'panel:<pid>@<n>'（n 单调递增，刷新恢复保留原 id），目标标识 targetOf(id)
			 * 去实例后缀；会话页签 id 即目标（一会话一页签，去重不变）。 */
			function targetOf(id) { var at = id.indexOf('@'); return at === -1 ? id : id.slice(0, at) }
			function isPanelTab(id) { return id.indexOf('panel:') === 0 }
			function firstTabOf(target) { var t = store.get().tabs; for (var i = 0; i < t.length; i++) if (targetOf(t[i]) === target) return t[i]; return null }
			function hasTabOf(target) { return firstTabOf(target) !== null }
			var instanceSeq = 0
			function bumpInstanceSeq(tabs) { for (var i = 0; i < tabs.length; i++) { var m = /^(panel:[^@]+)@(\d+)$/.exec(tabs[i]); if (m) instanceSeq = Math.max(instanceSeq, parseInt(m[2], 10) || 0) } }
			/* ══ 状态 store（ADR-009 pub/sub 模块级单例；纯状态，副作用经订阅方）══ */
			var store = (function () {
				var state = { tabs: [], active: null }
				var listeners = new Set()
				function notify() { listeners.forEach(function (fn) { fn(state) }) }
				function commit(next) {
					state = { tabs: next.tabs, active: next.active }
					persist()
					notify()
				}
				return {
					get: function () { return state },
					subscribe: function (fn) { listeners.add(fn); return function () { listeners.delete(fn) } },
					pin: function (id) {
						var s = state
						if (isPanelTab(id) && id.indexOf('@') === -1) { id = id + '@' + (++instanceSeq) } // 面板每次固定 = 新页签实例
						if (s.tabs.indexOf(id) !== -1) { store.activate(id); metaStore.flash(id); return } // 重复固定 = 激活既有
						var tabs = s.tabs.concat([id])
						if (frameReadyFor(id)) commit({ tabs: tabs, active: id })
						else { pendingActivate = id; commit({ tabs: tabs, active: s.active }) } // 未就绪：先不切走当前视图，ready 后补激活
					},
					activate: function (id) {
						if (state.tabs.indexOf(id) === -1 || state.active === id) return
						if (!frameReadyFor(id)) { pendingActivate = id; metaStore.touch(); return } // 就绪门控：navigated 后补激活
						pendingActivate = null
						commit({ tabs: state.tabs, active: id })
					},
					deactivateAll: function () {
					pendingActivate = null
						if (state.active === null) return
						commit({ tabs: state.tabs, active: null })
					},
					replace: function (tabs, active, skipPersist) {
						bumpInstanceSeq(tabs)
						var next = { tabs: tabs.slice(), active: active !== null && tabs.indexOf(active) !== -1 ? active : null }
						state = next
						if (!skipPersist) persist()
						notify()
					},
					close: function (id) {
						var s = state
						var idx = s.tabs.indexOf(id)
						if (idx === -1) return
						var tabs = s.tabs.slice()
						tabs.splice(idx, 1)
						var active = s.active
						if (s.active === id) {
							/* 邻位规则：右邻 → 左邻 → 空集回官方视图 */
							active = tabs[idx] !== undefined ? tabs[idx] : (tabs[idx - 1] !== undefined ? tabs[idx - 1] : null)
						}
						destroyFrame(id) /* 关闭 = 唯一销毁路径：从 DOM 移除 iframe */
						commit({ tabs: tabs, active: active })
					},
					closeOthers: function (id) {
						state.tabs.slice().forEach(function (tab) { if (tab !== id) store.close(tab) })
						if (state.tabs.indexOf(id) !== -1) store.activate(id)
					},
					closeRight: function (id) {
						var idx = state.tabs.indexOf(id)
						if (idx === -1) return
						state.tabs.slice(idx + 1).forEach(function (tab) { store.close(tab) })
					},
					reorder: function (id, toIndex) {
						var s = state
						var from = s.tabs.indexOf(id)
						if (from === -1 || toIndex < 0 || toIndex > s.tabs.length) return
						var tabs = s.tabs.slice()
						tabs.splice(from, 1)
						tabs.splice(toIndex > from ? toIndex - 1 : toIndex, 0, id)
						commit({ tabs: tabs, active: s.active })
					},
				}
			})()

			/* ══ 持久化（ADR-009：localStorage 单键；空集不写键；不可用降级会话内记忆）══
			 * 锚点失配（shellWritable=false）时不写：失配零注入语义含零 localStorage 写入。 */
			var shellWritable = false
			var storageUsable = true
			function persist() {
				if (!shellWritable || !storageUsable) return
				var s = store.get()
				try {
					if (s.tabs.length === 0) window.localStorage.removeItem(STORE_KEY)
					else window.localStorage.setItem(STORE_KEY, JSON.stringify({ tabs: s.tabs, active: s.active }))
					storageUsable = true
				} catch (e) {
					storageUsable = false /* 隐私模式/配额：静默降级会话内记忆，零异常 */
				}
			}
			function readPersisted() {
				try {
					var raw = window.localStorage.getItem(STORE_KEY)
					if (raw === null || raw === '') return null
					var v = JSON.parse(raw)
					if (!v || typeof v !== 'object' || Array.isArray(v)) return { tabs: [], active: null, corrupt: true }
					if (!Array.isArray(v.tabs) || v.tabs.some(function (x) { return typeof x !== 'string' })) {
						return { tabs: [], active: null, corrupt: true }
					}
					if (v.active !== null && typeof v.active !== 'string') return { tabs: [], active: null, corrupt: true }
					var tabs = v.tabs.filter(function (id) { return /^(session|panel):/.test(id) })
					var active = typeof v.active === 'string' && tabs.indexOf(v.active) !== -1 ? v.active : null
					return { tabs: tabs, active: active, corrupt: tabs.length !== v.tabs.length || (v.active !== active && v.active !== null) }
				} catch (e) {
					return { tabs: [], active: null, corrupt: true }
				}
			}

			/* ══ 条件轮询（禁固定 sleep；fn 每 tick 复查，ok 即收口，超时走 timeout 分支）══ */
			function pollUntil(ctx, ok, onOk, onTimeout, timeoutMs) {
				var started = Date.now()
				var timer = setInterval(function () {
					var pass = false
					try { pass = ok() } catch (e) { pass = false }
					if (pass) {
						clearInterval(timer)
						try { onOk() } catch (e) { console.warn(LOG + 'poll onOk 异常', e) }
					} else if (Date.now() - started >= timeoutMs) {
						clearInterval(timer)
						try { onTimeout() } catch (e) { console.warn(LOG + 'poll onTimeout 异常', e) }
					}
				}, POLL_MS)
				if (ctx) registry.pollTimers.push(timer)
				return timer
			}
			function clearPoll(timer) { if (timer) clearInterval(timer) }

			/* ══ 资源登记表（teardown 全量回收；幂等）══ */
			var registry = {
				observers: [],
				pollTimers: [],
				docListeners: [],
				disposables: [],
				disposed: false,
			}
			function observe(target, config, handler) {
				if (!target) return
				var mo = new MutationObserver(handler)
				mo.observe(target, config)
				registry.observers.push(mo)
				return mo
			}
			function listen(target, type, handler, capture) {
				target.addEventListener(type, handler, capture === true)
				registry.docListeners.push({ target: target, type: type, handler: handler, capture: capture === true })
			}

			/* ══ 舞台与 iframe（命令式 mount/show/hide/destroy；不进 React 协调）══ */
			/* 页面级持有者（2026-12-15 live 实证：官方 dsh-client-hmr 在 client.js 变更时重载本插件条目，旧实例
			 * teardown 销毁舞台与全部 iframe → 所有页签重载）：舞台与 iframe 由 window 级持有者托管，
			 * 条目重载后的新实例直接复用（不重建、不重载）；真卸载/停用时 10s 内无实例接管即自清。 */
			var HOLDER_KEY = '__fdxPinnedTabsHolder'
			var holder = window[HOLDER_KEY]
			if (!holder || typeof holder !== 'object') holder = window[HOLDER_KEY] = { stageEl: null, frames: new Map(), orphanTimer: null, adopted: false }
			var stageEl = holder.stageEl
			var frames = holder.frames // 页签 id → iframe（页面级，跨条目重载存活）
			if (holder.orphanTimer) { clearTimeout(holder.orphanTimer); holder.orphanTimer = null }
			holder.adopted = true
			/* 嵌入实例就绪门控（2026-12-15 用户反馈：固定后先闪新会话页再加载）：iframe 启动 + 打开目标需要 1–4s，
			 * 就绪前不切走当前视图（页签先出现、带 loading），嵌入实例视图确认显示目标后 postMessage navigated，
			 * 父侧标记 ready 并补做挂起的激活 */
			if (!holder.ready) holder.ready = new Set()
			if (!('spare' in holder)) holder.spare = null // 预热备用实例（iframe 元素）
			/* 完成提醒消除（2026-12-16 用户反馈：点会话页签应与点工作区会话行一样消除绿点）：官方 completionUnread 是客户端
			 * 本地集合，消除条件 isMain = retainedBy.mainView > 0（dsh-client-ui-session reconcileStatus：目录通知里同步 delete）。
			 * 2026-12-18 修正为「瞬时持有」——此前活动页签期间常驻 retain(source:'mainView')，让页签会话成为第二个 mainView
			 * 持有者；而官方把「目录中首个 mainView>0 的行」当当前会话的唯一事实源（DocumentTitle、ui-session publishMain、
			 * bridge URL 路由、本插件共存分流同款判定）：页签会话排序靠前时所有消费方都把它当成当前会话——点新会话 / 未固定
			 * 会话时共存分流看不到真正的切换（舞台不撤、页签不回主视图，用户感知「跳转失灵」）、地址栏与标题被改写成页签会话、
			 * 刷新后深链被冲掉（live 实证：.fenix/verify-evidence/fix-pinned-tabs-nav-aging/）。消除只在 retain 触发的同步目录
			 * 通知链里落地（ui-session 订阅早于本插件），retain 返回后立即释放即可：提醒已清、不留持有者。
			 * 安全判据 ackSafe：持有期间「首个 mainView>0 的行」仍须是官方当前会话 M（M 存在且目录序在页签会话之前），否则
			 * 跳过（提醒保留）——bridge 路由器在该同步通知链里会按首个持有者 push 地址栏，不安全时持有会多出一条历史条目。
			 * 页签活动期间该会话再次完成（running→stop 又标记未读）时经 sessionStatus 订阅重做一次。 */
			var ackDoneFor = null /* 已清除提醒的活动会话（同会话不重复 retain/release） */
			var ackBusy = false /* retain/release 的同步目录通知会重入本函数：忙位防递归 */
			function ackSafe(ctx, id) {
				try {
					var snap = ctx.sessions.list.getSnapshot()
					for (var i = 0; i < snap.ids.length; i++) {
						var row = snap.byId[snap.ids[i]]
						if (row && row.retainedBy && row.retainedBy.mainView > 0) return snap.ids[i] !== id && i < snap.ids.indexOf(id)
					}
				} catch (e) { /* 形状漂移：按不安全处理 */ }
				return false
			}
			function syncCompletionAck(ctx) {
				var s = store.get()
				var id = s.active && s.active.indexOf('session:') === 0 ? targetOf(s.active).slice(8) : null
				if (!id) { ackDoneFor = null; return }
				if (id === ackDoneFor || ackBusy) return
				if (!ctx || !ctx.sessions || typeof ctx.sessions.retain !== 'function') return
				if (!ackSafe(ctx, id)) return // 暂不安全（官方当前会话尚未落地 / 排在页签会话之后）：目录订阅每次通知重试
				ackBusy = true
				var ref = null
				try { ref = ctx.sessions.retain(id, { source: 'mainView' }) } catch (e) { ackBusy = false; return }
				ackDoneFor = id
				try { ref.release() } catch (e) { /* 幂等 */ }
				ackBusy = false
			}
			/* 页签活动的会话再次完成 → 官方重新标记 completionUnread（observeRunning）→ 重做一次瞬时持有 */
			function attachCompletionReack(ctx) {
				try {
					var uiSession = ctx.get('uiSession')
					if (!uiSession || !uiSession.sessionStatus || typeof uiSession.sessionStatus.subscribe !== 'function') return
					var unsub = uiSession.sessionStatus.subscribe(function () {
						var act = store.get().active
						var id = act && act.indexOf('session:') === 0 ? targetOf(act).slice(8) : null
						if (!id) return
						var st = uiSession.sessionStatus.getSnapshot().get(id)
						if (st && st.completionUnread === true) { ackDoneFor = null; syncCompletionAck(ctx) }
					})
					registry.disposables.push(function () { try { unsub() } catch (e) { /* 幂等 */ } })
				} catch (e) { /* 形状漂移：仅激活时清一次 */ }
			}
			if (holder.spareReady === undefined) holder.spareReady = false
			var pendingActivate = null
			var loadingEl = null
			var catalogReadyAt = 0
			var listNotifying = false /* 目录订阅同步栈标记（R2 竞争守卫） */
			var applyDeferred = false
			function scheduleApply() { if (applyDeferred) return; applyDeferred = true; setTimeout(function () { applyDeferred = false; if (!registry.disposed) applyActiveState() }, 0) }
			function frameReadyFor(id) { return frames.has(id) && holder.ready.has(id) }
			function markFrameReady(id) {
				if (holder.ready.has(id)) return
				holder.ready.add(id)
				metaStore.touch()
				if (pendingActivate === id) { pendingActivate = null; store.activate(id) }
			}
			/* 顶层官方启动恢复是否已落地（R2）：官方 restoreSelection 落地时会把选中会话 write-back 到共享键
			 * dsh.sessions.current；顶层尚在恢复期时预置 / 中性化该键会被这次 write-back 覆盖。判据 = 目录就绪
			 * 且顶层已持有 mainView 引用（currentSessionIdOf），或目录就绪后宽限 SEED_SETTLE_MS。 */
			function shellRestoreSettled() {
				if (graceStart > 0 && Date.now() - graceStart > GRACE_MS) return true // 目录长期未就绪（恢复 15s 超时分支）：不再等待
				if (sessionMeta.phase !== 'ready') return false
				if (currentSessionIdOf(sessionMeta) !== null) return true
				return catalogReadyAt > 0 && Date.now() - catalogReadyAt > SEED_SETTLE_MS
			}
			/* 舞台内的占位（恢复/激活未就绪页签时显示，不露嵌入实例的新会话落点）。
			 * 幂等（R3，2026-12-17 实证根因）：此前每次调用都清空重建子节点 → documentElement 子树 MutationObserver →
			 * maintain → applyActiveState → 本函数重建 → …… 微任务环永不回到宏任务队列，嵌入实例的 navigated
			 * postMessage 永远得不到处理（就绪态永不翻转），父页面主线程饿死：CPU 100%、内存随迭代线性增长、
			 * 永不自愈——只要活动页签未就绪（刷新恢复 / 关闭活动页签时邻位未就绪）即触发，与会话大小无关
			 * （隔离 profile 实证：同一 14.6MB 会话无页签 / 仅页签 / 主视图+页签+spare 三份渲染均 2–3s 打开、
			 * RSS ≈1.2GB、零卡顿）。内容键未变即不触 DOM，环在第二轮断开。 */
			function svgIcon(cls, href) {
				var sv = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
				sv.setAttribute('width', '14'); sv.setAttribute('height', '14'); sv.setAttribute('class', cls); sv.setAttribute('aria-hidden', 'true')
				sv.innerHTML = '<use href="' + href + '"></use>'
				return sv
			}
			function ensureLoadingPlaceholder(el, spec) {
				if (!spec) { if (loadingEl) { loadingEl.remove(); loadingEl = null } return }
				var key = 'loading:' + spec.id + ':' + spec.title
				if (loadingEl && loadingEl.parentElement === el && loadingEl.__fdxKey === key) return
				if (!loadingEl || loadingEl.parentElement !== el) {
					loadingEl = document.createElement('div')
					loadingEl.className = 'fdx-ptb-loading'
					el.appendChild(loadingEl)
				}
				loadingEl.__fdxKey = key
				loadingEl.textContent = ''
				loadingEl.appendChild(svgIcon('fdx-ptb-pin-icon', '#dsw-icon-pin-outline-regular')) // 注：此前误用 React createElement 返回的元素 appendChild → TypeError 使 applyActiveState 中断、iframe 未挂载
				var sp = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
				sp.setAttribute('class', 'fdx-ptb-spinner')
				sp.setAttribute('viewBox', '0 0 24 24')
				sp.innerHTML = '<g class="fdx-ptb-spinner-motion"><circle class="fdx-ptb-spinner-track" cx="12" cy="12" r="9.5"></circle><circle class="fdx-ptb-spinner-arc" cx="12" cy="12" r="9.5"></circle></g>'
				loadingEl.appendChild(sp)
				var tx = document.createElement('span')
				tx.textContent = tShared('loadingTab') + ' ' + spec.title
				loadingEl.appendChild(tx)
			}
			function frameSrc(id) {
				return location.origin + location.pathname + '#fenix-pinned-tabs=' + encodeURIComponent(targetOf(id)) // 实例后缀不进嵌入 hash
			}
			function ensureStage(center) {
				if (!center) return null
				if (!stageEl || (stageEl.parentElement !== center && !stageEl.isConnected)) {
					stageEl = document.createElement('div')
					stageEl.setAttribute(MARK, 'stage')
					stageEl.className = 'fdx-ptb-stage'
					holder.stageEl = stageEl
				}
				/* 只在舞台不在主列时挂入（末位）；在列内时不挪位——移动含 iframe 的元素会触发浏览器重载 */
				if (stageEl.parentElement !== center) center.appendChild(stageEl)
				return stageEl
			}
			/* 嵌入实例网络挂起（2026-12-15 live 阻塞实证：每实例 1 条 /plugins/events SSE + 第三方
			 * fetch 轮询，3 实例 8 条在途 > 同源 HTTP/1.1 上限 6 → 其后所有同源请求排队：
			 * 第二个概览永远 loading、会话发送 POST 转圈）。隐藏页签 postMessage 通知嵌入实例
			 * 挂起 fetch/XHR（排队、同键留最新），切回放行；WS 流式不受影响。 */
			function postFrameVisibility(f, visible) {
				try { if (f && f.contentWindow) f.contentWindow.postMessage({ type: 'fenix-pinned-tabs:visibility', visible: visible === true }, location.origin) } catch (e) { /* 跨源/未挂载：忽略 */ }
			}
			function broadcastVisibility() {
				var act = store.get().active
				frames.forEach(function (f, id) { postFrameVisibility(f, id === act) })
			}
			/* ══ 桌面版嵌入实例启动桥（2026-12-24 dsh Desktop 0.3.0-rc.5 真机实证根因）══
			 * 桌面版（Electron）页面经 dsh-app:// 协议装载，启动注入（__ModuleLoader__ 门面脚本 / client-modules
			 * 脚本 / __DSH_BOOT__ 等 global 行）不由 HTML 携带，而由 preload 暴露的 window.dshDesktopBoot.ready()
			 * 向主进程索取后 applyIndexInjections 写入；主窗口 webPreferences 未开 nodeIntegrationInSubFrames →
			 * preload 只在主框架运行，嵌入 iframe 内 dshDesktopBoot 缺席 → web 入口走非桌面分支，停在协议注入的
			 * __DSH_BOOT_READY__ 门闩上永不出队（子框架既无人注入也无人放行）→ 嵌入实例永久停在「Loading plugins…」，
			 * 页签永久「正在打开」、主面板持续隐藏（用户感知「桌面上页签点不动」）。
			 * 顶层实例代行 preload 职责：iframe load 后向其重放同一次 desktop.ready() 的注入行（与入口 desktop 分支
			 * 同语义：global / script / script-src / style / html，script-preload 忽略），按引用共享 preload 暴露的
			 * 桥接对象（locale / 目录选择 / 平台等，同源同堆）与 html[data-platform]，再放行门闩；不复制
			 * data-windows-titlebar（窗口标题栏属顶层窗口，页签内不该有 40px 拖拽条）。web（无 dshDesktopBoot）
			 * 零动作，嵌入 URL 形态不变（仍为 dsh-app://app/#fenix-pinned-tabs=<目标>，hash 导航 / 备用复用照常）。 */
			var DESKTOP_BOOT = (function () { try { return typeof window.dshDesktopBoot === 'object' && window.dshDesktopBoot !== null && typeof window.dshDesktopBoot.ready === 'function' } catch (e) { return false } })()
			/* dshDesktop 不整份按引用共享：textures 单消费者（主框架已持有）需剔除，见下方 desktopBootProxy 内逐成员转发 */
			var DESKTOP_PRELOAD_GLOBALS = ['__DSH_LOCALE__', 'dshPlatform', '__DSH_DIRECTORY_PICKER__', '__DSH_HOST_PATHS__', 'dshOnboarding', 'dshDesktopBoot']
			var desktopBootWarned = false
			function desktopBootWarn(msg, err) {
				if (desktopBootWarned) return
				desktopBootWarned = true
				console.warn(LOG + '桌面版嵌入实例启动桥' + msg, err || '')
			}
			function attachDesktopBootProxy(f) {
				if (!DESKTOP_BOOT || !f) return
				f.addEventListener('load', function () { desktopBootProxy(f) })
			}
			function desktopBootProxy(f) {
				if (registry.disposed || !f.isConnected) return
				var w = null
				try { w = f.contentWindow } catch (e) { return }
				if (!w) return
				var gate = null
				try { gate = w.__DSH_BOOT_READY__ } catch (e) { return }
				if (!gate || typeof gate.resolve !== 'function') return /* 协议无门闩 / 已整页重载到非桌面形态：零动作 */
				var booted = false
				try { booted = typeof w.__ModuleLoader__ === 'object' } catch (e) { booted = true }
				if (booted) { try { gate.resolve() } catch (e) { /* 幂等 */ } return } /* 已启动（同文档二次 load / 自带注入）：只放行 */
				var doc = w.document
				var root = doc && doc.documentElement
				Promise.resolve()
					.then(function () { return window.dshDesktopBoot.ready() })
					.then(function (ready) {
						if (registry.disposed || !f.isConnected || !ready || typeof ready !== 'object') return []
						w.__DSH_TRANSPORT__ = { ownsHost: true, streamBaseUrl: ready.streamBaseUrl } // 与入口 desktop 分支同款
						for (var i = 0; i < DESKTOP_PRELOAD_GLOBALS.length; i++) { var k = DESKTOP_PRELOAD_GLOBALS[i]; if (k in window) { try { w[k] = window[k] } catch (e) { /* 形状漂移：跳过该桥 */ } } }
						/* dshDesktop 产品 API：逐成员转发但剔除 textures（真机实证：整份共享抛「Shared textures already have a consumer」；
						 * 官方 shortcuts 在桌面 UA 下硬性要求 dshDesktop.keyboard，纯 { protocolVersion } 存根会让 shortcuts 条目失败、
						 * 全部依赖级联 pending「required entries did not activate」——故不能照抄 preload 的子框架存根分支） */
						try {
							var src = window.dshDesktop
							if (src && typeof src === 'object') {
								var copy = {}
								for (var key in src) { if (key === 'textures') continue; (function (k) { Object.defineProperty(copy, k, { enumerable: true, get: function () { return src[k] } }) })(key) }
								w.dshDesktop = copy
							}
						} catch (e) { /* 形状漂移：忽略 */ }
						var plat = document.documentElement.getAttribute('data-platform')
						if (root && plat !== null) root.setAttribute('data-platform', plat) // 同 preload markDocumentPlatform
						return Array.isArray(ready.injections) ? ready.injections : []
					})
					.then(function (rows) {
						var chain = Promise.resolve()
						rows.forEach(function (row) {
							chain = chain.then(function () {
								if (registry.disposed || !f.isConnected) return
								switch (row && row.kind) {
									case 'global': w[row.name] = row.value; break
									case 'script': { var s = doc.createElement('script'); s.textContent = row.text; (row.placement === 'head' ? doc.head : doc.body).append(s); break }
									case 'script-src': return new Promise(function (res, rej) { var s = doc.createElement('script'); s.src = row.src; s.onload = function () { res() }; s.onerror = function () { rej(new Error('desktop boot proxy: failed to load ' + row.src)) }; doc.head.append(s) })
									case 'style': { var st = doc.createElement('style'); st.textContent = row.text; doc.head.append(st); break }
									case 'html': (row.placement === 'head' ? doc.head : doc.body).insertAdjacentHTML('beforeend', row.html); break
									default: break /* script-preload / 未知行：与入口 applyIndexInjections 同语义忽略 */
								}
							})
						})
						return chain
					})
					.then(function () { try { gate.resolve() } catch (e) { /* 幂等 */ } })
					.catch(function (err) {
						desktopBootWarn('注入失败，嵌入实例按启动失败呈现：', err)
						try { gate.reject(err instanceof Error ? err : new Error(String(err))) } catch (e) { /* 门闩已决：忽略 */ }
					})
			}
			/* 预置值还原：最后一次挂载 8s 后把 dsh.sessions.current 写回预置前的值（嵌入实例启动早已读取），
			 * 不改变顶层实例「上次会话」语义。对比还原（2026-12-17）：仅当现值仍是我们写入的值才还原——
			 * 顶层 restoreSelection / 用户切换会话会 write-back 该键，此时以顶层为准、不再用旧值覆写。 */
			var SEED_KEY = 'dsh.sessions.current'
			/* 还原记忆按「每次预置」独立取原值（2026-12-18 修正）：此前 prev 只取一次（hasPrev 缺席）且 null 视为无原值——第二次预置会
			 * 还原成更早的原值，预置前无键时永不还原；实测固定 / 补建备用后共享键长期停在备用实例的空白会话（seedNeutral），
			 * 刷新时顶层恢复成「新会话」而不是用户最后看的会话。现在：原值只随一次预置记忆、还原后即作废；null 原值 → 移除键。 */
			var seedRestore = { hasPrev: false, prev: undefined, written: undefined, timer: null }
			function rememberSeedPrev() { seedRestore.prev = localStorage.getItem(SEED_KEY); seedRestore.hasPrev = true }
			function scheduleSeedRestore() {
				if (seedRestore.timer) clearTimeout(seedRestore.timer)
				seedRestore.timer = setTimeout(function () {
					seedRestore.timer = null
					try {
						if (!seedRestore.hasPrev) return
						seedRestore.hasPrev = false /* 原值只用一次：无论现值是否仍是我们写入的值，记忆都不再复用 */
						if (localStorage.getItem(SEED_KEY) !== seedRestore.written) return /* 期间有他人写入（顶层 write-back / 用户切换）：以现值为准 */
						if (seedRestore.prev === null) localStorage.removeItem(SEED_KEY) /* 预置前无键 → 还原为无键 */
						else localStorage.setItem(SEED_KEY, seedRestore.prev)
					} catch (e) { /* 零异常 */ }
				}, 8000)
				registry.pollTimers.push(seedRestore.timer)
			}
			function writeSeedRaw(raw) {
				var cur = localStorage.getItem(SEED_KEY)
				if (raw === null) { if (cur !== null) localStorage.removeItem(SEED_KEY) }
				else if (cur !== raw) localStorage.setItem(SEED_KEY, raw)
			}
			/* 预置保持（2026-12-17 实证竞争）：顶层 restoreSelection 在 replaceMain 内先 retain（目录行 mainView 翻转 →
			 * 本插件目录订阅同步触发）后才 selection.set 写回共享键——按「顶层已持有 mainView」判定落地再预置，仍会被
			 * 2ms 后的写回覆盖（时间线：737ms 预置空白 → 739ms 顶层写回原会话 → 780ms spare 读到原会话）。
			 * 故预置后按 100ms 重贴，直到目标 iframe 内的嵌入插件装载（其 visibility-request 晚于该实例读键）或
			 * 5s 到期；同一时刻只保持最近一次预置（共享键只有一个，多实例并发恢复时其余走既有稳定化路径）。 */
			var seedHold = { raw: undefined, frame: null, timer: null, ticks: 0 }
			function startSeedHold(raw, frame) {
				seedHold.raw = raw
				seedHold.frame = frame || null
				seedHold.ticks = 0
				if (seedHold.timer) clearInterval(seedHold.timer)
				seedHold.timer = setInterval(function () {
					if (registry.disposed || seedHold.ticks++ > 50 || (seedHold.frame && seedHold.frame.__fdxBooted)) { clearInterval(seedHold.timer); seedHold.timer = null; return }
					try { writeSeedRaw(seedHold.raw) } catch (e) { /* 零异常 */ }
				}, 100)
				registry.pollTimers.push(seedHold.timer)
			}
			function seedSessionId(sid, frame) {
				var want = JSON.stringify({ sessionId: sid })
				writeSeedRaw(want)
				seedRestore.written = want
				scheduleSeedRestore()
				startSeedHold(want, frame)
			}
			/* 预置共享的 dsh.sessions.current（2026-12-15 live 实证：同源 iframe 共享 localStorage，官方 restoreSelection
			 * 恢复的是「任一实例最后选中」的会话 R；R ≠ 目标且 R 打开慢时，等 R 就绪超时后直接打开目标会触发
			 * 官方引用释放竞争 → 目标打开失败、视图停在 R）。预置为目标让嵌入实例启动即恢复目标，R ≡ 目标无竞争 */
			function seedTarget(id, frame) {
				try {
					var tgt = targetOf(id)
					if (tgt.indexOf('session:') !== 0) return
					var sid = tgt.slice(8)
					if (!seedRestore.hasPrev) rememberSeedPrev() // 本次预置前记住原值（已记忆则沿用：连续预置还原到首个原值），嵌入实例启动完成后还原
					seedSessionId(sid, frame)
				} catch (e) { /* 存储不可用：走既有守卫 */ }
			}
			/* 中性化共享的 dsh.sessions.current（R2，2026-12-17 实证根因）：官方 restoreSelection（dsh-client-ui-workspace
			 * navigation.ts:465）让每个新实例——包括隐藏的预热 spare 与面板页签实例——完整打开该键指向的非空白会话
			 * （replaceMain → mainView 引用 → 会话视图全量渲染）。即零页签时插件也在后台多渲染一份「上次选中会话」
			 * （隔离 profile 复现：spare 标题 = 上次会话标题、4433 节点）。创建 spare / 面板实例前把该键指向
			 * 目录内既有空白会话（官方走 restoreBlank → 附着既有空白，零渲染零新建），目录无空白则移除（官方落到
			 * 工作区空白页）；顶层自身已在内存持有选中（snapshot store 构造时同步读键），不受影响。 */
			function findBlankSessionId(preferCwd) {
				var fallback = null
				for (var sid in sessionMeta.byId) {
					var row = sessionMeta.byId[sid]
					if (!row || !row.blank || row.origin === 'subagent') continue
					if (preferCwd && row.cwd === preferCwd) return sid
					if (fallback === null) fallback = sid
				}
				return fallback
			}
			function seedNeutral(frame) {
				try {
					var curRaw = localStorage.getItem(SEED_KEY)
					var curId = null
					try { curId = curRaw ? JSON.parse(curRaw).sessionId : null } catch (e) { curId = null }
					var row = curId ? sessionMeta.byId[curId] : null
					if (row && row.blank) { startSeedHold(curRaw, frame); return } // 已指向空白会话：只需保持
					if (!seedRestore.hasPrev) rememberSeedPrev()
					var blank = findBlankSessionId(row && row.cwd)
					var want = blank ? JSON.stringify({ sessionId: blank }) : null
					writeSeedRaw(want)
					seedRestore.written = want
					scheduleSeedRestore()
					startSeedHold(want, frame)
				} catch (e) { /* 存储不可用：零异常，退化为官方默认落点 */ }
			}
			/* 预热备用实例（2026-12-15 用户反馈：固定后要等新实例启动 1–2s 才见会话）：后台常驻一个已启动、
			 * 目录已就绪的隐藏实例；固定时直接复用（同文档改 hash 触发嵌入侧导航），再后台补一个新备用。
			 * 备用实例保持网络不挂起（需加载目录），空闲期仅官方少量轮询；真卸载随持有者自清。
			 * 落点：经 seedNeutral 中性化后停在空白页（不再渲染上次选中会话，R2）；顶层恢复落地前不创建
			 * （shellRestoreSettled，避免共享键被启动 write-back 覆盖而失去中性化）。 */
			function ensureSpare(el) {
				if (!el) return null
				if (holder.spare && holder.spare.isConnected) return holder.spare
				if (!shellRestoreSettled() || listNotifying) return null
				/* 启动串行化（2026-12-17 隔离 profile 实证：spare 与会话 iframe 相隔 15ms 并发启动，共享键只能满足一方——spare 文档
				 * 开始执行时会话 iframe 已把键预置成目标 → spare 读到目标会话并整份渲染）：有 iframe 尚未装载完成时不创建 spare，
				 * 其嵌入插件装载（visibility-request）后 scheduleApply 补建 */
				var booting = false
				frames.forEach(function (fr) { if (!fr.__fdxBooted) booting = true })
				if (booting) return null
				var f = document.createElement('iframe')
				attachDesktopBootProxy(f) // 桌面版：子框架无 preload，load 后代行启动注入（web 零动作）
				seedNeutral(f)
				f.src = frameSrc('spare') // hash 目标 'spare' 不匹配 session|panel → 嵌入侧只启动不导航
				f.setAttribute(MARK, 'spare')
				f.title = 'pinned-tabs warm spare'
				f.style.display = 'none'
				f.addEventListener('load', function () {
					postFrameVisibility(f, true) // 预热期保持网络不挂起（目录加载）
					/* 目录就绪探测：嵌入侧 trace 出现 'catalog ready' 或 'apply target=null' 后 1.5s 视为就绪 */
					var tries = 0
					var probe = setInterval(function () {
						if (!holder.spare || holder.spare !== f) { clearInterval(probe); return }
						tries++
						var ok = false
						try { ok = /catalog ready|apply target=null/.test((f.contentWindow.__fdxPinnedTabsEmbedTrace || []).join('\n')) } catch (e) { ok = false }
						if (ok || tries > 40) { clearInterval(probe); holder.spareReady = true }
					}, 250)
					registry.pollTimers.push(probe)
				})
				el.appendChild(f)
				holder.spare = f
				return f
			}
			function mountFrame(id, title) {
				var f = frames.get(id)
				if (f) return f
				if (holder.spare && holder.spare.isConnected && holder.spareReady) {
					/* 复用备用实例：同文档改 hash（不重载）→ 嵌入侧 hashchange 导航到目标 */
					f = holder.spare
					holder.spare = null
					holder.spareReady = false
					frames.set(id, f)
					try { f.contentWindow.location.hash = 'fenix-pinned-tabs=' + encodeURIComponent(targetOf(id)) } catch (e) { /* 跨源/未就绪：退化为常规路径 */ }
					f.setAttribute(MARK, 'frame')
					f.title = title || id
					return f
				}
				if (!shellRestoreSettled() || listNotifying) return null // 顶层恢复落地前不预置共享键（write-back 会覆盖）；目录订阅 / maintain 再触发挂载
				if (holder.spare && holder.spare.isConnected && !holder.spare.__fdxBooted) return null // 启动串行化：等 spare 装载完成（避免两实例争用共享键），其装载后 scheduleApply 补挂
				f = document.createElement('iframe')
				attachDesktopBootProxy(f) // 桌面版：子框架无 preload，load 后代行启动注入（web 零动作；备用复用路径沿用 spare 已挂的监听）
				if (isPanelTab(id)) seedNeutral(f) // 面板实例同样会把该键指向的会话整份打开后再切到面板
				else seedTarget(id, f)
				f.src = frameSrc(id)
				f.addEventListener('load', function () { postFrameVisibility(f, store.get().active === id) })
				f.setAttribute(MARK, 'frame')
				f.title = title || id
				frames.set(id, f)
				return f
			}
			function destroyFrame(id) {
				var f = frames.get(id)
				if (!f) return
				f.remove()
				frames.delete(id)
				holder.ready.delete(id) // 就绪标记随实例销毁；重新固定须重新走就绪门控
			}
			function removeMainPanelDisplay(mainPanel) {
				if (mainPanel && mainPanel.style.removeProperty) mainPanel.style.removeProperty('display')
			}
			/* store 状态 → 舞台/主面板/iframe 显隐（display 级，零 reparent、零 src 重设）。
			 * 稳态下必须零 DOM 变更（R3：任何变更都会经 documentElement 子树观察器回到本函数）：
			 * 占位按内容键幂等、iframe 只在缺失时挂入、舞台 / 主面板只写 style 属性（childList 观察器不感知）。 */
			function applyActiveState() {
				if (!shellWritable) return
				var a = anchors()
				if (!a.center || !a.mainPanel) return
				var el = ensureStage(a.center)
				if (!el) return
				var s = store.get()
				/* 所有页签的 iframe 始终挂载（非活动/未就绪的隐藏后台启动）：待激活的页签必须先启动才能就绪 */
				var deferred = false
				s.tabs.forEach(function (id) {
					var f = mountFrame(id, tabTitle(id))
					if (!f) deferred = true // 目录通知栈内不预置：宏任务后补挂
					else if (f.parentElement !== el) el.appendChild(f)
				})
				if (!ensureSpare(el)) deferred = deferred || listNotifying
				if (deferred) scheduleApply()
				/* 已不在固定集合的遗留 frame（异常路径兜底）→ 销毁 */
				frames.forEach(function (f, id) {
					if (s.tabs.indexOf(id) === -1) destroyFrame(id)
				})
				if (s.active) {
					var activeReady = frameReadyFor(s.active)
					el.style.display = 'block'
					a.mainPanel.style.setProperty('display', 'none')
					s.tabs.forEach(function (id) {
						var f = frames.get(id)
						if (!f) return
						var show = id === s.active && activeReady
						f.style.display = show ? 'block' : 'none'
						/* 可见性按「是否活动页签」而非「是否已就绪」：活动页签未就绪时实例正在加载用户等待的内容，若按隐藏通知，
						 * 嵌入侧会在 finishNavigate 3s 后挂起其网络 → 正文后续拉取卡住 → navigated 迟迟不发（2026-12-18 live 观察一次） */
						postFrameVisibility(f, id === s.active)
					})
					if (activeReady) ensureLoadingPlaceholder(el, null)
					else ensureLoadingPlaceholder(el, { id: s.active, title: tabTitle(s.active) })
				} else {
					el.style.display = 'none'
					removeMainPanelDisplay(a.mainPanel)
					frames.forEach(function (f) { postFrameVisibility(f, false) })
					ensureLoadingPlaceholder(el, null)
				}
			}

			/* ══ 面板页签实时标题（2026-12-15 用户需求：tab 名称跟随页面 title 变化）：
			 * 同源 iframe 每 1s 读内层文档 title（面板内若嵌 dashboard iframe 则优先其 title），
			 * 去掉「 — DeepSeek Harness」后缀与产品名兜底；变化才 notify（metaStore 复用通知）══ */
			var frameTitles = new Map()
			var titleTimer = null
			function readFrameTitle(tabId) {
				var f = frames.get(tabId)
				if (!f) return null
				var title = null
				try {
					var doc = f.contentDocument
					if (doc) {
						var nested = doc.querySelector('iframe')
						if (nested && nested.contentDocument && nested.contentDocument.title) title = nested.contentDocument.title
						if (!title && doc.title) title = doc.title
					}
				} catch (e) { return null }
				if (!title) return null
				title = title.replace(/\s*[—|-]\s*DeepSeek Harness\s*$/i, '').trim()
				if (!title || /^DeepSeek Harness$/i.test(title)) return null
				return title
			}
			function startTitleFollower() {
				if (titleTimer) return
				titleTimer = setInterval(function () {
					if (registry.disposed) { clearInterval(titleTimer); titleTimer = null; return }
					var changed = false
					store.get().tabs.forEach(function (id) {
						if (!isPanelTab(id)) return
						var t = readFrameTitle(id)
						if ((t || null) !== (frameTitles.get(id) || null)) { if (t) frameTitles.set(id, t); else frameTitles.delete(id); changed = true }
					})
					if (changed) metaStore.touch()
				}, 1000)
				registry.pollTimers.push(titleTimer)
			}
			/* ══ 页签标题 ══ */
			var sessionMeta = { phase: 'pending', byId: {} } // 官方目录只读镜像（标题/在位判定）
			var currentPanelTitles = {}
			function tabTitle(id) {
				if (id.indexOf('session:') === 0) {
					var sid = id.slice(8)
					var row = sessionMeta.byId[sid]
					if (row && row.displayTitle) return row.displayTitle
					if (row && row.title) return row.title
					return sid
				}
				if (id.indexOf('panel:') === 0) {
					var pid = targetOf(id).slice(6)
					var live = frameTitles.get(id)
					if (live) return live
					return currentPanelTitles[pid] || pid
				}
				return id
			}
			/* 官方面板显示名：entriesOfSlot('sidebar.panellist') 的 options.label
			 * （string | thunk | ReactElement；ReactElement 取不到文本时回退 id） */
			function labelOf(entry) {
				if (!entry || !entry.options) return undefined
				var label = entry.options.label
				if (typeof label === 'function') {
					try { label = label() } catch (e) { return undefined }
				}
				if (typeof label === 'string') return label
				return undefined
			}
			function refreshPanelTitles(ctx) {
				var titles = {}
				try {
					var entries = ctx.slots.entriesOfSlot('sidebar.panellist')
					if (Array.isArray(entries)) {
						entries.forEach(function (entry) {
							var id = entry && entry.options && entry.options.id
							if (typeof id === 'string') {
								var label = labelOf(entry)
								if (label) titles[id] = label
							}
						})
					}
				} catch (e) { /* 插槽未声明（形状漂移）：留空回退 id */ }
				var changed = JSON.stringify(titles) !== JSON.stringify(currentPanelTitles)
				currentPanelTitles = titles
				if (changed) metaStore.setTitles(titles)
			}
			/* 官方主面板注册键集合（panel 固定白名单 + 嵌入导航等待用） */
			function registeredPanelIds(ctx) {
				var ids = new Set()
				try {
					ctx.slots.entries('main').forEach(function (entry) {
						var key = entry && entry.options && entry.options.key
						if (typeof key === 'string') ids.add(key)
					})
				} catch (e) { /* 形状漂移防御 */ }
				try {
					var navEntries = ctx.slots.entriesOfSlot('sidebar.panellist')
					if (Array.isArray(navEntries)) {
						navEntries.forEach(function (entry) {
							var id = entry && entry.options && entry.options.id
							if (typeof id === 'string') ids.add(id)
						})
					}
				} catch (e) { /* 同上 */ }
				return ids
			}
			/* 官方当前会话（retainedBy.mainView > 0；dsh-client-ui-session isMain 同款判定） */
			function currentSessionIdOf(snapshot) {
				var byId = snapshot && snapshot.byId ? snapshot.byId : {}
				for (var id in byId) {
					var row = byId[id]
					var retained = row && row.retainedBy
					if (retained && retained.mainView !== undefined && retained.mainView !== null && retained.mainView > 0) return id
				}
				return null
			}

			/* ══ 行元素 → 目标标识（WeakMap；拖拽固定与 📌 共用）══ */
			var rowMap = new WeakMap()
			var rowById = new Map() // 目标标识 → 最近装饰的行元素（状态图形镜像官方行用）
				function rowHasClock(sessionId) {
					var row = rowById.get('session:' + sessionId)
					if (!row || !row.isConnected) return false
					return !!row.querySelector('use[href*="clock"]')
				}
			var draggableByUs = new WeakSet() /* 仅回收本插件补挂的 draggable */
			/* React fiber 三级反查（fenix-dsh-sidebar-menu-order 同源口径）：
			 * ① memoizedProps.node（SessionNode：{id,title,running,…}）→ session
			 * ② memoizedProps.id + label（PanelRow）→ panel（须在注册表内）
			 * 解析不到 → null（不注入 / 拖拽忽略） */
			function resolveRowTarget(rowEl, ctx) {
				if (!rowEl || rowEl.nodeType !== 1) return null
				var fiberKey = Object.keys(rowEl).find(function (k) { return k.indexOf('__reactFiber$') === 0 })
				if (!fiberKey) return null
				var fiber = rowEl[fiberKey]
				var known = registeredPanelIds(ctx)
				var depth = 0
				while (fiber && depth < 15) {
					var props = fiber.memoizedProps
					if (props && typeof props === 'object') {
						var node = props.node
						if (node && typeof node.id === 'string' && node.id && (typeof node.running === 'boolean' || 'title' in node || 'updatedAt' in node)) {
							return { kind: 'session', id: node.id }
						}
						if (typeof props.id === 'string' && props.id && known.has(props.id)) {
							return { kind: 'panel', id: props.id }
						}
					}
					fiber = fiber.return
					depth++
				}
				return null
			}
			function targetIdOf(resolved) {
				return resolved ? resolved.kind + ':' + resolved.id : null
			}

			/* ══ 行装饰（行→目标映射 + 已固定标记；会话行追加自有 📌；导航行复用官方图钉）
			 * 2026-12-15 用户反馈：导航行不再多加一个图钉与官方 panelUnpin 并排——有官方图钉
			 * （已固定到侧边栏的行）的导航行点击官方图钉时弹菜单询问「从侧边栏取消固定 /
			 * 固定到页签栏」；无官方图钉的导航行与会话行保留 📌，点击弹菜单「固定到页签栏」
			 * （会话行另有「在主区打开」）。只追加自有子节点，不 reparent 官方行。══ */
			var tShared = fallbackT /* 激活后替换为 ctx.locale 档 */
			/* 官方 pin 图标（与 dsh 侧栏置顶钮同源：雪碧图 dsw-icon-pin-outline-regular，tertiary 灰） */
			var PIN_ICON_SVG = '<svg width="14" height="14" data-icon="dsw-icon-pin-outline-regular" aria-hidden="true"><use href="#dsw-icon-pin-outline-regular"></use></svg>'
			function pinIconElement(key) {
				return createElement('svg', { key: key || 'icon', width: 14, height: 14, 'aria-hidden': 'true', className: 'fdx-ptb-pin-icon' }, createElement('use', { href: '#dsw-icon-pin-outline-regular' }))
			}
			/* 官方图钉动作放行旗标：菜单选官方动作时本插件以 btn.click() 重派一次点击，
			 * 捕获拦截器见旗标放行一次（重派的点击在 setTimeout 复位旗标前完成） */
			var bypassOfficialPin = false
			/* 官方图钉钮：导航行 panelUnpin（已固定到侧边栏）/ 会话行「置顶会话」iconButton（pin-outline / 置顶后 pin-fill） */
			var OFFICIAL_PIN_SELECTOR = 'button[class*="panelUnpin"], button[class*="iconButton"]:has(use[href^="#dsw-icon-pin-"])'
			var rowMenuEl = null
			function closeRowMenu() {
				if (!rowMenuEl) return
				rowMenuEl.remove()
				rowMenuEl = null
			}
			/* 行级弹层菜单（复用 .fdx-ptb-menu 样式；document 级命令式，点外/Escape 关闭，
			 * 视口钳制与页签菜单同口径） */
			function openRowMenu(x, y, items) {
				closeRowMenu()
				var menu = document.createElement('div')
				menu.className = 'fdx-ptb-menu'
				menu.setAttribute('role', 'menu')
				menu.setAttribute('aria-label', tShared('rowMenuAria'))
				menu.setAttribute(MARK, 'menu')
				items.forEach(function (item) {
					var b = document.createElement('button')
					b.type = 'button'
					b.className = 'fdx-ptb-menu-item'
					b.setAttribute('role', 'menuitem')
					b.textContent = item.label
					b.addEventListener('click', function (e) {
						e.stopPropagation()
						e.preventDefault()
						closeRowMenu()
						if (item.run) item.run()
					})
					b.addEventListener('mousedown', function (e) { e.stopPropagation() })
					menu.appendChild(b)
				})
				menu.style.left = x + 'px'
				menu.style.top = y + 'px'
				document.body.appendChild(menu)
				var pad = 8
				var w = menu.offsetWidth
				var h = menu.offsetHeight
				menu.style.left = Math.min(Math.max(x, pad), window.innerWidth - w - pad) + 'px'
				menu.style.top = Math.min(Math.max(y, pad), window.innerHeight - h - pad) + 'px'
				rowMenuEl = menu
			}
			function pointerXY(e, el) {
				if (e.clientX || e.clientY) return { x: e.clientX, y: e.clientY }
				var r = el.getBoundingClientRect()
				return { x: r.left, y: r.bottom }
			}
			/* 页签栏动作条目（按是否已固定分形） */
			function tabItemsFor(id) {
				if (isPanelTab(id)) {
					var items = [{ key: 'pin', label: tShared('pinTab'), run: function () { store.pin(id) } }] // 面板每次固定 = 新页签实例
					if (hasTabOf(id)) items.push({ key: 'closeAll', label: tShared('menuClosePanelTabs'), run: function () { store.get().tabs.slice().forEach(function (t) { if (targetOf(t) === id) store.close(t) }) } })
					return items
				}
				if (!hasTabOf(id)) {
					return [{ key: 'pin', label: tShared('pinTab'), run: function () { store.pin(id) } }]
				}
				return [
					{ key: 'jump', label: tShared('jumpPinned'), run: function () { store.activate(id) } },
					{ key: 'unpin', label: tShared('unpinClose'), run: function () { store.close(id) } },
				]
			}
			function decorateRow(rowEl, targetId, kind) {
				if (!rowEl || !targetId) return
				rowMap.set(rowEl, targetId)
				rowById.set(targetId, rowEl)
				rowEl.setAttribute(MARK, 'row')
				/* 自有 📌 仅在无官方图钉时存在：导航行出现官方 panelUnpin（固定到侧边栏后）
				 * 即摘除自有钮改走拦截；会话行恒无官方图钉 */
				var own = rowEl.querySelector(':scope > [' + MARK + '="pin"]')
				var needOwn = !rowEl.querySelector(OFFICIAL_PIN_SELECTOR) // 任意官方图钉在场（导航 panelUnpin / 会话置顶钮）即复用官方钮、不注入自有 📌
				if (!needOwn) {
					if (own) own.remove()
					refreshRowMark(rowEl, targetId)
					return
				}
				if (!own) {
					var btn = document.createElement('button')
					btn.type = 'button'
					btn.setAttribute(MARK, 'pin')
					btn.className = 'fdx-ptb-pin'
					btn.innerHTML = PIN_ICON_SVG // 官方 pin 雪碧图（灰色 outline），不用 emoji
					btn.setAttribute('aria-label', tShared('pinRowAria'))
					var openMenu = function (e) {
						e.preventDefault()
						e.stopPropagation()
						var id = rowMap.get(rowEl)
						if (!id) return
						var pt = pointerXY(e, btn)
						var items = []
						if (kind === 'session') items.push({ key: 'open', label: tShared('menuOpenMain'), run: function () { rowEl.click() } })
						openRowMenu(pt.x, pt.y, items.concat(tabItemsFor(id)))
					}
					btn.addEventListener('click', openMenu)
					btn.addEventListener('contextmenu', function (e) { e.preventDefault(); e.stopPropagation(); openMenu(e) })
					btn.addEventListener('auxclick', function (e) { e.stopPropagation() })
					btn.addEventListener('pointerdown', function (e) { e.stopPropagation() })
					btn.addEventListener('mousedown', function (e) { e.stopPropagation() })
					rowEl.appendChild(btn)
				}
				refreshRowMark(rowEl, targetId)
			}
			/* 官方图钉拦截（document 捕获阶段）：已固定到侧边栏的导航行点击 panelUnpin →
			 * 弹菜单「从侧边栏取消固定（官方动作，放行重派）+ 页签栏动作」；不选官方动作
			 * 则官方行为零触发（原点击被 stopPropagation） */
			function onOfficialPinClick(e) {
				if (registry.disposed || bypassOfficialPin) return
				if (!e.target || !e.target.closest) return
				var btn = e.target.closest('button[class*="panelUnpin"], button[class*="iconButton"]')
				if (!btn) return
				if (!/panelUnpin/.test(btn.className) && !btn.querySelector('use[href^="#dsw-icon-pin-"]')) return
				var rowEl = btn.closest('[' + MARK + '="row"]')
				var id = rowEl ? rowMap.get(rowEl) : null
				if (!rowEl || !id) return
				e.preventDefault()
				e.stopPropagation()
				var pt = pointerXY(e, btn)
				openRowMenu(pt.x, pt.y, [{
					key: 'sidebar',
					label: btn.getAttribute('aria-label') || tShared('menuUnpinSidebar'), // 官方动作文案随宿主语言（置顶会话 / 取消置顶会话 / 从侧边栏取消固定…）
					run: function () {
						bypassOfficialPin = true
						try { btn.click() } finally { setTimeout(function () { bypassOfficialPin = false }, 0) }
					},
				}].concat(tabItemsFor(id)))
			}
			function refreshRowMark(rowEl, targetId) {
				if (hasTabOf(targetId)) rowEl.setAttribute(MARK + '-pinned', 'true')
				else rowEl.removeAttribute(MARK + '-pinned')
			}
			function refreshAllRowMarks() {
				document.querySelectorAll('[' + MARK + '="row"]').forEach(function (rowEl) {
					var id = rowMap.get(rowEl)
					if (id) refreshRowMark(rowEl, id)
				})
			}
			function injectPinButtons(ctx) {
				var nav = document.querySelector(SEL.panelList)
				if (nav) {
					Array.prototype.forEach.call(nav.children, function (rowEl) {
						if (rowEl.nodeType !== 1) return
						var resolved = resolveRowTarget(rowEl, ctx)
						decorateRow(rowEl, targetIdOf(resolved), resolved ? resolved.kind : null)
					})
				}
				var region = document.querySelector(SEL.regionArea)
				if (region) {
					region.querySelectorAll(SEL.sessionRow).forEach(function (rowEl) {
						/* 树虚拟化/嵌套：只装饰会话行自身（resolveRowTarget 沿 fiber 上溯） */
						var resolved = resolveRowTarget(rowEl, ctx)
						decorateRow(rowEl, targetIdOf(resolved), resolved ? resolved.kind : null)
					})
				}
			}
			/* 功能区导航行右键菜单（2026-12-15 用户需求：右键选「固定到页签栏」，同一菜单可开多个页签）：
			 * 仅命中已装饰的导航行；会话行右键保留官方会话菜单（固定项经 contextMenus 贡献） */
			function onNavRowContextMenu(e) {
				if (registry.disposed || !e.target || !e.target.closest) return
				var rowEl = e.target.closest(SEL.panelList + ' [' + MARK + '="row"]')
				if (!rowEl) return
				var id = rowMap.get(rowEl)
				if (!id) return
				e.preventDefault()
				e.stopPropagation()
				var pt = pointerXY(e, rowEl)
				openRowMenu(pt.x, pt.y, tabItemsFor(id))
			}
			/* 行菜单：点外关闭 + Escape 关闭 + 视口变化关闭（document 捕获） */
			function attachRowMenuDismiss() {
				listen(document, 'mousedown', function (e) {
					if (rowMenuEl && e.target && e.target.closest && !e.target.closest('.fdx-ptb-menu')) closeRowMenu()
				}, true)
				listen(document, 'keydown', function (e) { if (e.key === 'Escape') closeRowMenu() })
				listen(window, 'resize', closeRowMenu)
				/* 只在用户主动滚轮时关闭：运行中会话行频繁重渲染会触发列表 scroll 事件，
				 * 若按 scroll 关闭会把刚打开的菜单瞬间关掉（2026-12-15 live 实证） */
				listen(document, 'wheel', closeRowMenu, true)
			}
			/* 导航行补挂 draggable="true" 并自愈（会话行沿用官方 draggable，零触碰） */
			function attachNavDraggable() {
				var nav = document.querySelector(SEL.panelList)
				if (!nav) return
				Array.prototype.forEach.call(nav.children, function (rowEl) {
					if (rowEl.nodeType !== 1 || !rowMap.has(rowEl)) return
					if (rowEl.getAttribute('draggable') !== 'true') {
						rowEl.setAttribute('draggable', 'true')
						draggableByUs.add(rowEl)
					}
				})
			}
			function teardownRowDecorations() {
				closeRowMenu()
				rowById.clear()
				document.querySelectorAll('[' + MARK + '="pin"]').forEach(function (btn) { btn.remove() })
				document.querySelectorAll('[' + MARK + '="row"]').forEach(function (rowEl) {
					rowEl.removeAttribute(MARK)
					rowEl.removeAttribute(MARK + '-pinned')
				})
				/* 补挂 draggable 回收：WeakSet 不可枚举，按 nav 行扫描 */
				var nav = document.querySelector(SEL.panelList)
				if (nav) {
					Array.prototype.forEach.call(nav.children, function (rowEl) {
						if (rowEl.nodeType === 1 && draggableByUs.has(rowEl)) {
							rowEl.removeAttribute('draggable')
							draggableByUs.delete(rowEl)
						}
					})
				}
			}

			/* ══ 拖拽固定（document 捕获 dragstart 记录来源；页签栏 React 侧 dragover/drop）══ */
			var dragSource = null /* { kind: 'row', target } | { kind: 'tab', id } | null */
			function onDragStart(e) {
				dragSource = null
				var targetEl = e.target && e.target.closest ? e.target.closest(ROW_SELECTOR) : null
				if (targetEl) {
					var id = rowMap.get(targetEl)
					if (id) dragSource = { kind: 'row', target: id }
					return
				}
				var tabEl = e.target && e.target.closest ? e.target.closest('[' + MARK + '="tab"]') : null
				if (tabEl) dragSource = { kind: 'tab', id: tabEl.getAttribute(MARK + '-id') }
			}
			function onDragEnd() {
				dragSource = null
				dropState.set({ index: null, hint: false })
			}
			/* 插入指示线状态（组件经 useSyncExternalStore 订阅） */
			var dropState = (function () {
				var state = { index: null, hint: false }
				var listeners = new Set()
				function notify() { listeners.forEach(function (fn) { fn(state) }) }
				return {
					get: function () { return state },
					subscribe: function (fn) { listeners.add(fn); return function () { listeners.delete(fn) } },
					notify: notify,
					set: function (next) {
						if (next.index === state.index && next.hint === state.hint) return
						state = { index: next.index, hint: next.hint }
						notify()
					},
				}
			})()

			/* ══ 行点击意图观察（共存分流的补充通道）══
			 * 官方选中订阅的盲区：目标已是官方当前会话时，行点击不产生任何官方
			 * 选中变化（retainedBy 计数不变、无事件），已固定页签无法被行点击唤回。
			 * 补一个 document 捕获 click 只读观察器：命中已装饰行且目标已固定 →
			 * 激活对应页签。零拦截（不 preventDefault / 不 stopPropagation，官方
			 * 行为照常）；📌 按钮自身点击跳过（其自有 toggle 语义）。
			 */
			function attachClickIntent() {
				var handler = function (e) {
					if (registry.disposed || !e.target || !e.target.closest) return
					if (e.target.closest('[' + MARK + '="pin"]') || e.target.closest('.fdx-ptb-bar')) return
					var rowEl = e.target.closest(ROW_SELECTOR)
					if (!rowEl) return
					var id = rowMap.get(rowEl)
					if (id && hasTabOf(id)) { store.activate(firstTabOf(id)); return }
					/* 非页签目标（未固定会话 / 未固定功能页）：切到主视图页签显隐——官方对「已是当前」
					 * 的目标不产生选中变化（新会话复用空白会话同理），仅靠共存订阅看不到，故在此兜底 */
					if (id && store.get().active !== null) store.deactivateAll()
				}
				listen(document, 'click', handler, true)
				/* 「新会话」按钮：官方复用空白会话时零选中变化 → 显式切到主视图 */
				listen(document, 'click', function (e) {
					if (registry.disposed || !e.target || !e.target.closest) return
					if (!e.target.closest('button[aria-label="新建会话"], button[aria-label="New session"]')) return
					if (store.get().active !== null) store.deactivateAll()
				}, true)
			}

			/* ══ 主区导航让位（2026-12-18 用户报障：页签活动时点新会话 / 未固定会话 / 工作区标题「没反应」）══
			 * 共存分流只订阅「官方选中变化」，有两类盲区：① 目标已是官方当前（新会话复用空白会话；官方面板已是目标面板时
			 * 工作区名称点击经 bridge navigatePanel 同面板空转）——零选中变化、零通知；② 不经侧栏行的导航入口（工作区行
			 * 「+」、深链 / 后退前进、其它插件的服务调用）——行点击意图兜底覆盖不到。有页签活动时官方主面板被舞台盖住，
			 * 这些导航照常发生却看不见。改为在服务边界让位：任何主区导航请求先「目标已固定 → 激活对应页签，否则回主视图」，
			 * 再走原方法。只做 display 级让位、不改写官方选中；无页签活动时零动作；卸载按身份还原（不覆盖后装包装器）。 */
			var bootNavGraceUntil = 0 /* 启动期不让位窗口：官方启动恢复与 bridge boot 落点（startSession → replaceMain → selectPanel(null)、
			 * 以及 bridge 按自身写回的地址栏 #session= 回放 openSession）都不是用户意图——刷新恢复的活动页签不能被顶回主视图
			 * （restore 完成后起算 8s；窗口内一切服务级导航都不让位） */
			function armBootNavGrace() { bootNavGraceUntil = Date.now() + 8000 }
			function attachNavigationGuard(ctx) {
				var restores = []
				/* 让位逻辑挂在页面级持有者上（与舞台 / iframe 同一 window 级对象，跨条目热重载存活）：bridge 的 selectPanel 包装在
				 * 装配时捕获本插件包装函数作为 original 并直调——条目热重载后那份旧函数仍在调用链里，其闭包 store 已清零；
				 * 经持有者转发，旧包装同样落到当前存活实例的判定。 */
				var yieldTo = function (targetId) { /* targetId = 'session:<id>' | 'panel:<id>' | null（主视图） */
					if (Date.now() < bootNavGraceUntil) return
					if (store.get().active === null) return
					var inst = targetId === null ? null : firstTabOf(targetId)
					if (inst) store.activate(inst)
					else store.deactivateAll()
				}
				holder.yieldTo = yieldTo
				function wrap(svc, method, toTarget) {
					if (!svc || typeof svc[method] !== 'function') return
					var own = Object.prototype.hasOwnProperty.call(svc, method)
					var orig = svc[method]
					/* selectPanel(null) = 「显示官方当前会话的对话视图」（openSession → replaceMain('reveal') 末尾无条件调用，
					 * 2026-12-24 桌面版真机实证：点已固定会话行 → openSession 让位激活页签 → 紧随的 selectPanel(null) 按字面
					 * 「null = 回主视图」再让位失活 → 净效果失活、页签点不动）。null 目标改为原方法返回后按官方当前会话
					 * 判定：官方当前会话已固定 → 激活其页签，否则回主视图；非 null 面板目标仍按参数让位（调用前后等价）。 */
					var wrapped = function () {
						var target = toTarget(arguments[0])
						var yieldNow = function () {
							try {
								var h = window[HOLDER_KEY]
								if (!h || typeof h.yieldTo !== 'function') return
								if (target === null && method === 'selectPanel') {
									var cur = null
									try { cur = currentSessionIdOf(ctx.sessions.list.getSnapshot()) } catch (e) { cur = null }
									target = cur === null ? null : 'session:' + cur
								}
								h.yieldTo(target)
							} catch (e) { /* 让位失败不阻断导航 */ }
						}
						if (target !== null || method !== 'selectPanel') yieldNow()
						var result = orig.apply(this, arguments)
						if (target === null && method === 'selectPanel') yieldNow()
						return result
					}
					svc[method] = wrapped
					restores.push(function () { if (svc[method] === wrapped) { if (own) svc[method] = orig; else delete svc[method] } })
				}
				wrap(ctx.layout, 'selectPanel', function (id) { return id === null || id === undefined ? null : 'panel:' + id })
				wrap(ctx.uiWorkspace, 'openSession', function (target) { return typeof target === 'string' ? 'session:' + target : null })
				wrap(ctx.uiWorkspace, 'startSession', function () { return null })
				wrap(ctx.uiWorkspace, 'openWorkspace', function () { return null })
				registry.disposables.push(function () {
					restores.forEach(function (fn) { try { fn() } catch (e) { /* 幂等 */ } })
					if (holder.yieldTo === yieldTo) holder.yieldTo = null
				})
			}

			/* ══ 官方导航共存分流（不拦截；订阅选中变化；目录首推就绪前只建基线）══ */
			function attachCoexistence(ctx) {
				var baselineReady = false
				var lastSession = undefined
				var lastPanel = undefined
				function readPanel(ctx2) {
					try {
						var info = ctx2.layout.panelInfo.getSnapshot()
						return info && info.activePanelId ? info.activePanelId : null
					} catch (e) { return null }
				}
				function sync(forceBaseline) {
					var snap = null
					try { snap = ctx.sessions.list.getSnapshot() } catch (e) { snap = null }
					var phase = snap && snap.phase ? snap.phase : 'pending'
					var cur = currentSessionIdOf(snap)
					var panel = readPanel(ctx)
					metaStore.setOfficial(panel, cur) // 主视图页签标题跟随官方面板/会话
					if (!baselineReady && !forceBaseline) {
						/* 目录就绪前不建立基线、不触发（防刷新恢复被启动导航冲掉） */
						if (phase === 'ready') {
							baselineReady = true
							lastSession = cur
							lastPanel = panel
						}
						return
					}
					if (Date.now() < bootNavGraceUntil) { lastSession = cur; lastPanel = panel; return } // 启动期不让位窗口：官方恢复 / boot 落点的选中变化只更新基线，不冲掉恢复的活动页签
					if (cur !== lastSession) {
						lastSession = cur
						if (cur) {
							var sid = 'session:' + cur
							if (store.get().tabs.indexOf(sid) !== -1) store.activate(sid)
							else store.deactivateAll()
						}
					}
					if (panel !== lastPanel) {
						lastPanel = panel
						if (panel) {
							var pid = 'panel:' + panel
							var inst = firstTabOf(pid)
							if (inst) store.activate(inst)
							else store.deactivateAll()
						}
					}
				}
				var unsubList = function () {}
				var unsubPanel = function () {}
				try {
					unsubList = ctx.sessions.list.subscribe(function () { listNotifying = true; try { sync(false) } finally { listNotifying = false } })
				} catch (e) { /* 服务形状漂移：共存分流缺席，页签仍可用 */ }
				try {
					unsubPanel = ctx.layout.panelInfo.subscribe(function () { sync(false) })
				} catch (e) { /* 同上 */ }
				sync(false)
				registry.disposables.push(function () { unsubList(); unsubPanel() })
			}

			/* ══ 会话目录订阅（自动关闭 / 标题镜像）+ 面板标题刷新 ══ */
			var informedClosed = new Set() /* console.info 一次 */
			function attachDirectoryWatch(ctx) {
				var unsub = function () {}
				var settledSeen = false
				function sync() {
					listNotifying = true // R2：目录通知同步栈内（replaceMain → retain → 本回调 → 之后才写回共享键）不预置
					try { syncList() } finally { listNotifying = false }
				}
				function syncList() {
					var snap = null
					try { snap = ctx.sessions.list.getSnapshot() } catch (e) { snap = null }
					if (!snap) return
					sessionMeta.phase = snap.phase || 'pending'
					sessionMeta.byId = snap.byId && typeof snap.byId === 'object' ? snap.byId : {}
					if (sessionMeta.phase === 'ready' && catalogReadyAt === 0) catalogReadyAt = Date.now()
					if (sessionMeta.phase === 'ready' && !registry.disposed) {
						store.get().tabs.forEach(function (id) {
							if (id.indexOf('session:') !== 0) return
							var sid = id.slice(8)
							if (sessionMeta.byId[sid] === undefined && !informedClosed.has(id)) {
								informedClosed.add(id)
								console.info(LOG + '会话已被删除，自动关闭页签: ' + sid)
								store.close(id)
							}
						})
					}
					refreshPanelTitles(ctx)
					var act0 = store.get().active
					if (act0 && act0.indexOf('session:') === 0) syncCompletionAck(ctx) // 官方当前会话落地后补做瞬时 ack（安全判据每次重估）
					/* 目录就绪 / 顶层恢复落地（shellRestoreSettled 翻转）时补做挂载：此前因等待落地而未创建的
					 * iframe 与 spare 在此创建；目录未就绪的 15s 超时恢复分支亦由此路径挂载 */
					var settledNow = shellRestoreSettled()
					if (settledNow !== settledSeen) {
						settledSeen = settledNow
						if (settledNow) setTimeout(function () { if (!registry.disposed) applyActiveState() }, 0) // 宏任务：等 replaceMain 的写回落地再预置
					}
				}
				try {
					unsub = ctx.sessions.list.subscribe(function () { sync() })
					sync()
				} catch (e) { /* 形状漂移：标题回退 id */ }
				registry.disposables.push(function () { unsub() })
				/* 面板注册变化（pin/unpin、语言档切换重注册 label）→ 标题刷新 */
				try {
					var unsubNav = ctx.slots.subscribe('sidebar.panellist', function () { refreshPanelTitles(ctx) })
					registry.disposables.push(function () { unsubNav() })
				} catch (e) { /* 形状漂移：面板标题只在 maintain 时刷新 */ }
			}

			/* ══ 官方右键菜单贡献（contextMenus 官方扩展点；不 preventDefault、不自绘）══ */
			function registerContextMenu(ctx, t) {
				try {
					var disposeMenu = ctx.contextMenus.register({
						id: PLUGIN_ID + '.session',
						target: 'session',
						order: 500,
						resolve: function (value) {
							var id = 'session:' + value.sessionId
							var pinned = store.get().tabs.indexOf(id) !== -1
							if (!pinned) {
								return [{ id: PLUGIN_ID + '.pin', label: t('pinTab'), run: function () { store.pin(id) } }]
							}
							return [
								{ id: PLUGIN_ID + '.jump', label: t('jumpPinned'), run: function () { store.activate(id) } },
								{ id: PLUGIN_ID + '.unpin', label: t('unpinClose'), run: function () { store.close(id) } },
							]
						},
					})
					registry.disposables.push(disposeMenu)
				} catch (e) {
					console.warn(LOG + 'contextMenus 贡献注册失败（该固定入口缺席）', e)
				}
			}

			/* ══ 自有样式（单 style 块；全部官方 token，零字面色值）══ */
			var SHELL_CSS = [
				/* ── 页签栏（38px；空态 30px 提示行）── */
				'.fdx-ptb-bar{box-sizing:border-box;height:38px;flex:none;display:flex;align-items:stretch;width:100%;min-width:0;',
				'background:var(--dsw-alias-bg-layer-1);border-top:1px solid var(--dsw-alias-border-l2);',
				'overflow:hidden;position:relative;}',
				/* 页签带：不出滚动条——溢出时由两端 ‹ › 箭头驱动 scrollLeft（2026-12-15 用户反馈） */
				'.fdx-ptb-tabs{display:flex;align-items:stretch;flex:1 1 auto;min-width:0;position:relative;',
				'overflow-x:hidden;overflow-y:hidden;scrollbar-width:none;}',
				'.fdx-ptb-tabs::-webkit-scrollbar{display:none}',
				'.fdx-ptb-arrow{flex:none;width:22px;display:flex;align-items:center;justify-content:center;border:0;',
				'background:transparent;color:var(--dsw-alias-label-tertiary);cursor:pointer;font-size:14px;line-height:1;',
				'padding:0;margin:0;font-family:inherit;}',
				'.fdx-ptb-arrow:hover{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-card-fill-hover);}',
				'.fdx-ptb-arrow[data-disabled="true"]{opacity:.35;cursor:default;background:transparent;color:var(--dsw-alias-label-tertiary);}',
				'.fdx-ptb-lead{flex:none;width:34px;display:flex;align-items:center;justify-content:center;',
				'color:var(--dsw-alias-state-business-primary);font-size:14px;}',
				'.fdx-ptb-tab{box-sizing:border-box;position:relative;flex:0 1 ' + TAB_MAX + 'px;min-width:' + TAB_MIN + 'px;display:flex;',
				'align-items:center;gap:6px;padding:0 8px;margin:0;font-size:12px;line-height:1;',
				'color:var(--dsw-alias-label-secondary);background:transparent;border:0;',
				'border-right:1px solid var(--dsw-alias-border-l3);cursor:pointer;overflow:hidden;',
				'font-family:inherit;box-shadow:none;}',
				'.fdx-ptb-tab[data-active="true"]{background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);}',
				'.fdx-ptb-tab[data-active="true"]::before{content:"";position:absolute;top:0;left:0;right:0;height:2px;',
				'background:var(--dsw-alias-state-business-primary);}',
				'.fdx-ptb-tab[data-flash="true"]{animation:fdx-ptb-flash .6s ease;}',
				/* 主视图页签：恒首位、不可关闭/拖动，承载官方面板（新会话 / 未固定会话与功能页） */
				'.fdx-ptb-home{flex:0 1 200px;min-width:96px;max-width:200px;color:var(--dsw-alias-label-secondary);}',
				'.fdx-ptb-home .fdx-ptb-home-icon{flex:none;width:14px;height:14px;color:var(--dsw-alias-label-tertiary);fill:currentColor;}',
				'.fdx-ptb-home[data-active="true"] .fdx-ptb-home-icon{color:var(--dsw-alias-state-business-primary);}',
				'.fdx-ptb-tablist-sep{flex:none;width:1px;align-self:stretch;margin:6px 2px;background:var(--dsw-alias-border-l3);}',
				'@keyframes fdx-ptb-flash{0%,100%{background:transparent}40%{background:var(--dsw-alias-state-business-tertiary)}}',
				'.fdx-ptb-title{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left;}',
				'.fdx-ptb-dot{flex:none;width:8px;height:8px;border-radius:50%;}',
				'.fdx-ptb-dot[data-dot="pending"]{background:var(--dsw-static-amber-500);}', /* 等待用户回答/审批 */
				'.fdx-ptb-dot[data-dot="done"]{background:var(--dsw-static-green-500);}', /* 已答复完成 */
				'.fdx-ptb-pin-icon,.fdx-ptb-status-icon{width:14px;height:14px;flex:none;color:var(--dsw-alias-label-tertiary);fill:currentColor;}',
				/* 官方 StateDot ongoing 形态复刻：轨道圆 + 15.7/150 虚线弧 1.5s 旋转（tertiary 灰） */
				'.fdx-ptb-spinner{flex:none;width:14px;height:14px;color:var(--dsw-alias-label-tertiary);}',
				'.fdx-ptb-spinner-motion{transform-origin:50% 50%;animation:fdx-ptb-spin 1.5s linear infinite;}',
				'.fdx-ptb-spinner-track{fill:none;stroke:currentColor;stroke-width:2;opacity:.25;}',
				'.fdx-ptb-spinner-arc{fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-dasharray:15.6871px 150px;}',
				'@keyframes fdx-ptb-spin{to{transform:rotate(360deg)}}',
				'@keyframes fdx-ptb-pulse{0%,100%{opacity:1}50%{opacity:.35}}',
				'.fdx-ptb-close{flex:none;width:16px;height:16px;display:inline-flex;align-items:center;justify-content:center;',
				'border:0;border-radius:4px;background:transparent;color:var(--dsw-alias-label-tertiary);cursor:pointer;',
				'padding:0;font-size:12px;line-height:1;opacity:0;}',
				'.fdx-ptb-tab:hover .fdx-ptb-close,.fdx-ptb-tab[data-active="true"] .fdx-ptb-close,',
				'.fdx-ptb-tab[data-has-dot="true"] .fdx-ptb-close{opacity:1;}',
				'.fdx-ptb-close:hover{background:var(--dsw-alias-card-fill-hover);color:var(--dsw-alias-label-primary);}',
				'.fdx-ptb-tail{flex:none;margin-left:auto;display:flex;align-items:center;gap:2px;padding:0 8px;',
				'color:var(--dsw-alias-label-tertiary);font-size:12px;background:transparent;border:0;cursor:pointer;',
				'font-family:inherit;}',
				'.fdx-ptb-tail:hover{color:var(--dsw-alias-label-primary);}',
				'.fdx-ptb-empty{box-sizing:border-box;height:30px;flex:none;display:flex;align-items:center;justify-content:center;width:100%;min-width:0;max-width:100%;',
				'padding:0 12px;font-size:12px;color:var(--dsw-alias-label-tertiary);',
				'background:var(--dsw-alias-bg-layer-1);border-top:1px solid var(--dsw-alias-border-l2);',
				'overflow:hidden;}',
				/* 提示文案包一层可收缩元素：nowrap 文本的最小内容宽度不得撑宽官方 shell.bottom 行
				 * （2026-12-15 live 实证：提示行宽 1464 > 视口 1440，官方 bottomRow overflow:auto 出横向滚动条） */
				'.fdx-ptb-empty-text{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
				/* ── 拖拽：插入指示线（2px 品牌色）与空栏落点 ── */
				'.fdx-ptb-indicator{position:absolute;top:4px;bottom:4px;width:2px;',
				'background:var(--dsw-alias-state-business-primary);pointer-events:none;z-index:2;}',
				'.fdx-ptb-dropzone{flex:1 1 auto;display:flex;align-items:center;justify-content:center;margin:4px 8px;',
				'border:1px dashed var(--dsw-alias-state-business-primary);border-radius:4px;',
				'color:var(--dsw-alias-state-business-primary);font-size:12px;min-width:120px;}',
				/* ── 页签右键菜单 / ▾ 全部页签列表（插件自有 React 元素）── */
				'.fdx-ptb-menu{position:fixed;z-index:10000;min-width:160px;padding:4px;',
				'background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l2);border-radius:8px;',
				'box-shadow:0 8px 24px var(--dsw-alias-bg-mask-1);}',
				'.fdx-ptb-menu-item{display:flex;align-items:center;width:100%;padding:6px 10px;border:0;border-radius:4px;',
				'background:transparent;color:var(--dsw-alias-label-primary);font-size:12px;cursor:pointer;text-align:left;',
				'font-family:inherit;}',
				'.fdx-ptb-menu-item:hover{background:var(--dsw-alias-card-fill-hover);}',
				'.fdx-ptb-list{position:fixed;right:8px;bottom:46px;z-index:10000;min-width:220px;max-height:320px;overflow-y:auto;padding:4px;',
				'background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l2);border-radius:8px;',
				'box-shadow:0 8px 24px var(--dsw-alias-bg-mask-1);}',
				'.fdx-ptb-list-title{padding:6px 10px;font-size:11px;color:var(--dsw-alias-label-tertiary);}',
				'.fdx-ptb-list-item{display:flex;align-items:center;gap:6px;width:100%;padding:6px 10px;border:0;border-radius:4px;',
				'background:transparent;color:var(--dsw-alias-label-primary);font-size:12px;cursor:pointer;text-align:left;',
				'font-family:inherit;}',
				'.fdx-ptb-list-item:hover{background:var(--dsw-alias-card-fill-hover);}',
				'.fdx-ptb-list-item[data-current="true"]{background:var(--dsw-alias-card-fill-hover);}',
				'.fdx-ptb-list-marker{flex:none;width:12px;color:var(--dsw-alias-state-business-primary);font-size:10px;}',
				/* ── 舞台（centerCol 末位 flex 子项）── */
				'.fdx-ptb-stage{flex:1 1 auto;min-width:0;min-height:0;position:relative;display:none;}',
				'.fdx-ptb-stage > iframe{position:absolute;inset:0;border:0;width:100%;height:100%;}',
				'.fdx-ptb-loading{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:10px;color:var(--dsw-alias-label-tertiary);font-size:13px;background:var(--dsw-alias-bg-base);}',
				'.fdx-ptb-loading .fdx-ptb-spinner{width:16px;height:16px;}',
				'.fdx-ptb-tab[data-loading="true"] .fdx-ptb-title{opacity:.6;}',
				/* ── 侧栏行 📌 与已固定标记 ── */
				'[' + MARK + '="pin"]{flex:none;width:22px;height:22px;display:inline-flex;align-items:center;justify-content:center;',
				'border:0;border-radius:4px;background:transparent;padding:0;margin:0 2px;font-size:12px;line-height:1;',
				'color:var(--dsw-alias-label-tertiary);cursor:pointer;opacity:0;}',
				'[' + MARK + '="row"]:hover [' + MARK + '="pin"],',
				'[' + MARK + '="row"]:focus-within [' + MARK + '="pin"]{opacity:1;}',
				'[' + MARK + '="pin"]:hover{background:var(--dsw-alias-card-fill-hover);color:var(--dsw-alias-label-primary);}',
				'[' + MARK + '="row"][' + MARK + '-pinned] [' + MARK + '="pin"]{opacity:1;',
				'color:var(--dsw-alias-state-business-primary);}',
			].join('')
			var styleEl = null
			function ensureShellStyle() {
				if (!styleEl) {
					styleEl = document.createElement('style')
					styleEl.setAttribute(MARK, 'shell')
					document.head.appendChild(styleEl)
					styleEl.textContent = SHELL_CSS
				}
				return styleEl
			}

			/* ══ 维护循环（观察器 + 宽限告警 + 重注入）══ */
			var warnedAnchors = {} /* 按锚点名限流：同锚一次、命中恢复复位 */
			var graceStart = 0
			var anchorPollTimer = null
			var maintainScheduled = false
			var sidebarObserverHook = null /* runShell 装入：侧栏根重建后重发现重挂（maintain 顺带调用） */
			function warnOnce(anchor, message) {
				if (warnedAnchors[anchor]) return
				warnedAnchors[anchor] = true
				console.warn(LOG + message)
			}
			function resetWarn(anchor) {
				if (warnedAnchors[anchor]) { delete warnedAnchors[anchor]; console.info(LOG + '锚点恢复命中: ' + anchor) }
			}
			function maintain(ctx) {
				if (registry.disposed) return
				if (typeof sidebarObserverHook === 'function') {
					try { sidebarObserverHook() } catch (e) { /* 观察器重挂失败：下一轮维护再试 */ }
				}
				var a = anchors()
				var stageOk = !!(a.center && a.mainPanel)
				/* 舞台锚点：命中 → 注入/复注入；未命中 → 宽限后按锚点名限流 warn */
				if (stageOk) {
					resetWarn('centerCol')
					resetWarn('mainPanel')
					anchorStore.set(true)
					shellWritable = true
					ensureShellStyle()
					ensureStage(a.center)
					applyActiveState()
					announcePresence(true) /* 公告点：注入调用（ensureShellStyle/ensureStage/applyActiveState）完成之后；幂等旗标守卫，维护循环重复命中不重复派发 */
				} else {
					anchorStore.set(false)
					announcePresence(false) /* 已公告后转失配 → 撤销（失配零注入退出路径从未公告，无事件） */
					if (graceStart > 0 && Date.now() - graceStart > GRACE_MS) {
						if (!a.center) warnOnce('centerCol', '锚点失配: [class*="centerCol"] 未命中，零注入（升级重钉见 README）')
						if (!a.mainPanel) warnOnce('mainPanel', '锚点失配: [class*="mainPanel"] 未命中，零注入（升级重钉见 README）')
					}
				}
				/* 侧栏锚点（📌 注入）：15s 静默宽限后按锚点名限流 warn */
				var nav = document.querySelector(SEL.panelList)
				var region = document.querySelector(SEL.regionArea)
				if (nav) {
					resetWarn('panelList')
					injectPinButtons(ctx)
					attachNavDraggable()
				} else if (graceStart > 0 && Date.now() - graceStart > GRACE_MS) {
					warnOnce('panelList', '锚点失配: nav[class*="panelList"] 未命中，固定入口不可用（升级重钉见 README）')
				}
				if (region) resetWarn('regionArea')
				else if (graceStart > 0 && Date.now() - graceStart > GRACE_MS) {
					warnOnce('regionArea', '锚点失配: [class*="regionArea"] 未命中，会话行固定入口不可用（升级重钉见 README）')
				}
				/* 舞台锚点齐前轻轮询（1s；命中即停——观察器接管后续维护） */
				if (!stageOk && anchorPollTimer === null && !registry.disposed) {
					anchorPollTimer = setInterval(function () {
						if (registry.disposed || anchors().center) {
							if (anchorPollTimer !== null) { clearInterval(anchorPollTimer); anchorPollTimer = null }
							if (!registry.disposed) scheduleMaintain(ctx)
						}
					}, 1000)
					registry.pollTimers.push(anchorPollTimer)
				}
			}
			function scheduleMaintain(ctx) {
				if (maintainScheduled || registry.disposed) return
				maintainScheduled = true
				Promise.resolve().then(function () {
					maintainScheduled = false
					maintain(ctx)
				})
			}

			/* ══ 启动恢复（条件轮询：目录 ready 才判失配丢弃；15s 未就绪保留全部 + warn 一次）══ */
			function restore(ctx) {
				armBootNavGrace() // 启动期（含无需恢复的空集路径）：官方恢复 / boot 落点的导航不是用户意图
				var persisted = readPersisted()
				if (persisted === null || (persisted.tabs.length === 0 && !persisted.corrupt)) return
				if (persisted.corrupt) {
					/* 损坏按空集并覆盖写回（shellWritable 后由首次 commit 收口） */
					try { window.localStorage.removeItem(STORE_KEY) } catch (e) { /* 存储不可用：会话内记忆 */ }
					return
				}
				pollUntil(ctx, function () {
					var snap = null
					try { snap = ctx.sessions.list.getSnapshot() } catch (e) { snap = null }
					return !!(snap && snap.phase === 'ready')
				}, function () {
					if (registry.disposed) return
					armBootNavGrace()
					var snap = ctx.sessions.list.getSnapshot()
					var kept = persisted.tabs.filter(function (id) {
						if (id.indexOf('session:') !== 0) return true /* panel 页签不依赖目录 */
						return snap.byId[id.slice(8)] !== undefined /* 目录就绪后仍不存在 → 丢弃 */
					})
					var active = persisted.active !== null && kept.indexOf(persisted.active) !== -1 ? persisted.active : null
					/* active 非法（含被丢弃页签）→ 回官方视图（active=null） */
					store.replace(kept, active, false)
					if (kept.length !== persisted.tabs.length) {
						console.info(LOG + '恢复时丢弃官方目录中已不存在的页签: ' + (persisted.tabs.length - kept.length) + ' 个')
					}
				}, function () {
					if (registry.disposed) return
					armBootNavGrace()
					console.warn(LOG + '官方会话目录 ' + GRACE_MS / 1000 + 's 未就绪，保留全部会话页签恢复')
					store.replace(persisted.tabs, persisted.active, false)
				}, GRACE_MS)
			}

			/* ══ teardown（ctx dispose / 组件卸载同源；往返幂等、零残留）══ */
			function teardown() {
				if (registry.disposed) return
				registry.disposed = true
				shellWritable = false
				registry.observers.forEach(function (mo) { try { mo.disconnect() } catch (e) { /* 幂等 */ } })
				registry.observers.length = 0
				registry.pollTimers.forEach(function (timer) { try { clearInterval(timer) } catch (e) { /* 幂等 */ } })
				registry.pollTimers.length = 0
				anchorPollTimer = null
				registry.docListeners.forEach(function (l) {
					try { l.target.removeEventListener(l.type, l.handler, l.capture) } catch (e) { /* 幂等 */ }
				})
				registry.docListeners.length = 0
				registry.disposables.forEach(function (fn) { try { fn() } catch (e) { /* 幂等 */ } })
				registry.disposables.length = 0
				ackDoneFor = null /* 瞬时 ack 无常驻引用：仅清记忆 */
				/* 舞台与全部 iframe 交给页面级持有者（HMR 重载复用）：只隐藏舞台；10s 内无新实例
				 * 接管（真卸载/停用）才移除舞台与 iframe */
				if (stageEl) stageEl.style.display = 'none'
				holder.adopted = false
				if (holder.orphanTimer) clearTimeout(holder.orphanTimer)
				holder.orphanTimer = setTimeout(function () {
					holder.orphanTimer = null
					if (holder.adopted) return
					frames.forEach(function (f) { try { f.remove() } catch (e) { /* 幂等 */ } })
					frames.clear()
					if (holder.ready) holder.ready.clear()
					if (holder.stageEl) { try { holder.stageEl.remove() } catch (e) { /* 幂等 */ } }
					holder.stageEl = null
					if (holder.spare) { try { holder.spare.remove() } catch (e) { /* 幂等 */ } }; holder.spare = null
				}, 10000)
				/* 自有 style */
				if (styleEl) { styleEl.remove(); styleEl = null }
				document.querySelectorAll('style[' + MARK + ']').forEach(function (el) { el.remove() })
				/* 官方主面板内联 display */
				var a = anchors()
				removeMainPanelDisplay(a.mainPanel)
				document.querySelectorAll(SEL.mainPanel).forEach(removeMainPanelDisplay)
				/* 行内 📌 与标记、补挂 draggable */
				teardownRowDecorations()
				/* 状态清零（不持久化） */
				store.replace([], null, true)
				anchorStore.set(false)
				announcePresence(false) /* ctx dispose / HMR 换代撤销：teardown 即 shell activation effect 的 dispose 清理体（runShell ctx.effect 收敛） */
				dropState.set({ index: null, hint: false })
				informedClosed.clear()
				warnedAnchors = {}
				graceStart = 0
			}

			/* ══════════════ 页签栏 React 组件（shell.bottom 插槽）══════════════
			 * root 作用域标准 props：useSessions / useSessionStatus / usePanelInfo
			 * （renderer 按 root hooks 源合成 useX 选择器 hook）+ t（register 选项
			 * locale 命名空间注入）。状态来自模块级 store，React 只做呈现。 */
			function PinnedTabsBar(props) {
				var t = typeof props.t === 'function' ? props.t : fallbackT
				var state = useSyncExternalStore(store.subscribe, store.get)
				var anchorOk = useSyncExternalStore(anchorStore.subscribe, anchorStore.get)
				var meta = useSyncExternalStore(metaStore.subscribe, metaStore.get)
				var drop = useSyncExternalStore(dropState.subscribe, dropState.get)
				var hideEmpty = useSyncExternalStore(emptyBarStore.subscribe, emptyBarStore.get)
				/* 官方根级源（缺席按 undefined 降级：状态点/标题回退路径） */
				var sessionStatusMap = null
				var sessionsState = null
				try { if (typeof props.useSessionStatus === 'function') sessionStatusMap = props.useSessionStatus(function (s) { return s }) } catch (e) { sessionStatusMap = null }
				try { if (typeof props.useSessions === 'function') sessionsState = props.useSessions(function (s) { return s }) } catch (e) { sessionsState = null }

				var menuState = useState(null) // { x, y, tabId }
				var listOpenState = useState(false)
				var barRef = useRef(null)
				var tabsRef = useRef(null)
				var ovState = useState({ left: false, right: false })

				/* 菜单/列表开启时点外关闭 + Escape 关闭（组件自有监听，卸载即摘） */
				useEffect(function () {
					if (!menuState[0] && !listOpenState[0]) return undefined
					function onDocMouseDown(e) {
						if (menuState[0] && e.target && e.target.closest && !e.target.closest('.fdx-ptb-menu')) menuState[1](null)
						if (listOpenState[0] && e.target && e.target.closest && !e.target.closest('.fdx-ptb-list') && !e.target.closest('.fdx-ptb-tail')) listOpenState[1](false)
					}
					function onKey(e) {
						if (e.key === 'Escape') { menuState[1](null); listOpenState[1](false) }
					}
					document.addEventListener('mousedown', onDocMouseDown, true)
					document.addEventListener('keydown', onKey)
					return function () {
						document.removeEventListener('mousedown', onDocMouseDown, true)
						document.removeEventListener('keydown', onKey)
					}
				}, [menuState[0], listOpenState[0]])

				/* store 变化 → 行标记刷新（shell 侧订阅在组件卸载后仍需生效，双通道幂等） */
				useEffect(function () {
					refreshAllRowMarks()
				}, [state])

				/* 页签带溢出测量（2026-12-15 用户反馈：不出滚动条，溢出时两端 ‹ › 箭头切换）：
				 * tabs 变化 / 栏尺寸变化 / 滚动时重算两端箭头可用态；滚轮纵横转换（容器
				 * overflow:hidden，原生滚轮不再滚动，deltaY→scrollLeft）；活动页签滚入视野 */
				useEffect(function () {
					var el = tabsRef.current
					if (!el) return undefined
					function measure() {
						var max = el.scrollWidth - el.clientWidth
						ovState[1]({ left: el.scrollLeft > 0, right: max > 0 && el.scrollLeft < max - 1 })
					}
					measure()
					el.addEventListener('scroll', measure)
					var ro = null
					if (typeof ResizeObserver === 'function') { ro = new ResizeObserver(measure); ro.observe(el) }
					function onWheel(e) {
						var d = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX
						if (!d || el.scrollWidth <= el.clientWidth) return
						e.preventDefault()
						el.scrollLeft += d
					}
					el.addEventListener('wheel', onWheel, { passive: false })
					return function () {
						el.removeEventListener('scroll', measure)
						el.removeEventListener('wheel', onWheel)
						if (ro) ro.disconnect()
					}
				}, [state.tabs.length > 0, state.tabs.length])
				useEffect(function () {
					var el = tabsRef.current
					if (!el || !state.active) return
					var tabEl = el.querySelector('[' + MARK + '-id="' + state.active + '"]')
					if (!tabEl) return
					var left = tabEl.offsetLeft
					var right = left + tabEl.offsetWidth
					if (left < el.scrollLeft) el.scrollLeft = left
					else if (right > el.scrollLeft + el.clientWidth) el.scrollLeft = right - el.clientWidth
				}, [state.active, state.tabs.length])

				if (!anchorOk) return null /* 舞台锚点失配：零渲染 */

				/* ── 状态点（与官方侧栏行同源：pending > running > completed）── */
				function dotOf(id) {
					if (id.indexOf('session:') !== 0 || !sessionStatusMap) return null
					var st = sessionStatusMap.get ? sessionStatusMap.get(id.slice(8)) : undefined
					if (!st) return null
					if (st.pendingInteraction) return 'pending'
					if (st.running) return 'running'
					if (rowHasClock(id.slice(8))) return 'scheduled' // 官方会话行前的时钟图标（定时任务）镜像
					if (st.completionUnread === true) return 'done'
					return null
				}
				/* ── 页签中点 → 插入位 ── */
				function insertionIndex(clientX) {
					var bar = barRef.current
					if (!bar) return state.tabs.length
					var tabEls = bar.querySelectorAll('[' + MARK + '="tab"]')
					for (var i = 0; i < tabEls.length; i++) {
						var rect = tabEls[i].getBoundingClientRect()
						if (clientX < rect.left + rect.width / 2) return i
					}
					return tabEls.length
				}
				function onBarDragOver(e) {
					if (!dragSource) return /* 不可解析来源：不响应（浏览器默认行为不被阻止以外无副作用） */
					e.preventDefault()
					if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'
					var empty = state.tabs.length === 0
					dropState.set({ index: empty ? null : insertionIndex(e.clientX), hint: empty })
				}
				function onBarDrop(e) {
					if (!dragSource) return
					e.preventDefault()
					var src = dragSource
					dragSource = null
					dropState.set({ index: null, hint: false })
					if (src.kind === 'tab') {
						store.reorder(src.id, insertionIndex(e.clientX))
						return
					}
					var idx = insertionIndex(e.clientX)
						if (!isPanelTab(src.target) && store.get().tabs.indexOf(src.target) !== -1) {
							store.reorder(src.target, idx) /* 已固定会话拖入 = 移动到插入位（不新增）；面板每次 = 新实例 */
						return
					}
					store.pin(src.target) /* 追加到末尾并激活 */
					var size = store.get().tabs.length
					if (idx < size - 1) store.reorder(src.target, idx) /* 按插入位归位 */
				}
				function clearDrop() {
					dragSource = null
					dropState.set({ index: null, hint: false })
				}

				function scrollTabs(dir) {
					var el = tabsRef.current
					if (!el) return
					var step = Math.max(120, Math.round(el.clientWidth / 2))
					if (typeof el.scrollBy === 'function') el.scrollBy({ left: dir * step, behavior: 'smooth' })
					else el.scrollLeft += dir * step
				}
				var tabs = state.tabs
				var hasTabs = tabs.length > 0
				var ov = ovState[0]
				var overflow = ov.left || ov.right
				var flashId = meta.flash ? meta.flash.id : null

				if (!hasTabs) {
					if (hideEmpty) return null // 设置关闭空态栏：无页签时零渲染，界面与未安装本插件一致（固定入口仍经侧栏图钉/右键菜单）
					/* 空态：30px 提示行，尾部区隐藏；同时作为 HTML5 拖放落点（空栏拖入首个页签） */
					return createElement('div', {
						className: 'fdx-ptb-empty',
						role: 'status',
						ref: barRef,
						onDragOver: onBarDragOver,
						onDrop: onBarDrop,
						onDragLeave: function (e) {
							if (!e.relatedTarget || !barRef.current || !barRef.current.contains(e.relatedTarget)) clearDrop()
						},
					}, drop.hint
						? createElement('div', { key: 'hint', className: 'fdx-ptb-dropzone' }, t('dropHint'))
						: createElement('span', { key: 'text', className: 'fdx-ptb-empty-text' }, t('emptyHint')))
				}

				/* 主视图页签（2026-12-15 用户方案）：恒首位、不可关闭/拖动，承载官方面板——新会话、未固定
				 * 会话与功能页都在这里显示（活动 = 舞台隐藏 + 官方面板可见，即 store.active === null）。
				 * 标题跟随官方当前视图：面板名 / 会话标题 / 空白会话「新会话」。 */
				var homeActive = state.active === null
				function homeTitle() {
					var off = meta.official || {}
					if (off.panel) return tabTitle('panel:' + off.panel)
					if (off.session) {
						var row = sessionMeta.byId[off.session]
						if (row && row.blank) return t('homeNewSession')
						if (row && row.displayTitle) return row.displayTitle
						if (row && row.title) return row.title
					}
					return t('homeTab')
				}
				var homeEl = createElement('div', {
					key: 'home', role: 'tab', 'aria-selected': homeActive ? 'true' : 'false', className: 'fdx-ptb-tab fdx-ptb-home',
					'data-active': homeActive ? 'true' : 'false', 'data-fdx-pinned-tabs': 'home', tabIndex: 0, title: homeTitle(),
					onClick: function () { if (store.get().active !== null) store.deactivateAll() },
				}, [
					createElement('svg', { key: 'i', className: 'fdx-ptb-home-icon', width: 14, height: 14, 'aria-hidden': 'true' }, createElement('use', { href: '#dsw-icon-layers-outline-regular' })),
					createElement('span', { key: 't', className: 'fdx-ptb-title' }, homeTitle()),
				])
				var homeSep = createElement('span', { key: 'sep', className: 'fdx-ptb-tablist-sep', 'aria-hidden': 'true' })
				var tabEls = tabs.map(function (id, i) {
					var ready = frameReadyFor(id)
					var dot = dotOf(id)
					var active = id === state.active
					var children = [
						createElement('span', { key: 'title', className: 'fdx-ptb-title' }, tabTitle(id)),
					]
					if (dot) children.push(statusGlyphElement('dot', dot))
					if (!ready) children.push(statusGlyphElement('loading', 'running')) // 未就绪：旋转弧
					children.push(createElement('button', {
						key: 'close',
						className: 'fdx-ptb-close',
						type: 'button',
						'aria-label': t('closeTabAria'),
						onClick: function (e) { e.stopPropagation(); store.close(id) },
						onMouseDown: function (e) { e.stopPropagation() },
					}, '×'))
					return createElement('div', {
						key: id,
						role: 'tab',
						'aria-selected': active ? 'true' : 'false',
						className: 'fdx-ptb-tab',
						'data-active': active ? 'true' : 'false',
						'data-has-dot': dot ? 'true' : 'false',
						'data-flash': flashId === id ? 'true' : 'false',
						'data-loading': ready ? 'false' : 'true',
						'data-fdx-pinned-tabs': 'tab',
						'data-fdx-pinned-tabs-id': id,
						tabIndex: 0,
						draggable: true,
						title: tabTitle(id),
						onClick: function () { store.activate(id) },
						onAuxClick: function (e) {
							if (e.button === 1) { e.preventDefault(); e.stopPropagation(); store.close(id) } /* 中键关闭 */
						},
						onMouseDown: function (e) { if (e.button === 1) e.preventDefault() /* 压制中键 autoscroll */ },
						onContextMenu: function (e) {
							e.preventDefault()
							e.stopPropagation()
							menuState[1]({ x: e.clientX, y: e.clientY, tabId: id })
						},
						onDragStart: function (e) {
							dragSource = { kind: 'tab', id: id }
							if (e.dataTransfer) {
								e.dataTransfer.effectAllowed = 'move'
								try { e.dataTransfer.setData('text/plain', id) } catch (err) { /* 零异常 */ }
							}
						},
					}, children.concat())
				})

				var indicator = null
				if (drop.index !== null) {
					/* 按插入位计算指示线 x（基于当前 DOM 中点测量在 dragover 已算好 index，
					 * 渲染时在相邻页签边界取 x：index 前一个页签右缘或首个页签左缘） */
					indicator = createElement('div', {
						className: 'fdx-ptb-indicator',
						key: 'indicator',
						ref: function (el) {
							if (!el) return
							var bar = barRef.current
							if (!bar) return
							var tabEls2 = bar.querySelectorAll('[' + MARK + '="tab"]')
							/* 指示线挂在 .fdx-ptb-tabs（position:relative，可能横向滚动）内，
							 * 坐标必须以该容器为基准并计入 scrollLeft（原先误用 bar 基准，偏移 lead 34px） */
							var wrap = bar.querySelector('.fdx-ptb-tabs') || bar
							var base = wrap.getBoundingClientRect()
							var scroll = wrap.scrollLeft || 0
							var x
							if (tabEls2.length === 0) x = 0
							else if (drop.index >= tabEls2.length) {
								var last = tabEls2[tabEls2.length - 1].getBoundingClientRect()
								x = last.right - base.left + scroll - 1
							} else {
								var rect = tabEls2[drop.index].getBoundingClientRect()
								x = rect.left - base.left + scroll - 1
							}
							el.style.left = x + 'px'
						},
					})
				}

				return createElement('div', {
					className: 'fdx-ptb-bar',
					role: 'tablist',
					'aria-label': t('tablistAria'),
					ref: barRef,
					onDragOver: onBarDragOver,
					onDrop: onBarDrop,
					onDragLeave: function (e) {
						if (!e.relatedTarget || !barRef.current || !barRef.current.contains(e.relatedTarget)) clearDrop()
					},
				}, [
					createElement('span', { key: 'lead', className: 'fdx-ptb-lead', 'aria-hidden': 'true' }, pinIconElement('lead-icon')),
					overflow ? createElement('button', { key: 'al', className: 'fdx-ptb-arrow', type: 'button', 'data-disabled': ov.left ? 'false' : 'true', 'aria-label': t('arrowLeftAria'), onClick: function () { scrollTabs(-1) } }, '‹') : null,
					createElement('div', { key: 'tabs', className: 'fdx-ptb-tabs', ref: tabsRef },
						drop.hint && drop.index === null
							? [createElement('div', { key: 'hint', className: 'fdx-ptb-dropzone' }, t('dropHint'))]
							: [homeEl, homeSep].concat(tabEls, [indicator])),
					overflow ? createElement('button', { key: 'ar', className: 'fdx-ptb-arrow', type: 'button', 'data-disabled': ov.right ? 'false' : 'true', 'aria-label': t('arrowRightAria'), onClick: function () { scrollTabs(1) } }, '›') : null,
					createElement('button', {
						key: 'tail',
						className: 'fdx-ptb-tail',
						type: 'button',
						'aria-label': t('toggleListAria'),
						onClick: function () { listOpenState[1](!listOpenState[0]) },
					}, String(tabs.length) + ' ▾'),
					listOpenState[0] ? renderAllTabsList(t, state, dotOf, listOpenState[1]) : null,
					menuState[0] ? renderTabMenu(t, menuState[0], store, menuState[1]) : null,
				].filter(Boolean))
			}
			/* 会话状态图形（与官方 StateDot 同形态）：ongoing=旋转弧 spinner、warning=琥珀点、
			 * done=绿点（已答复完成）、scheduled=时钟图标；idle 无图形 */
			function statusGlyphElement(key, dot) {
				if (dot === 'running') {
					return createElement('svg', { key: key, className: 'fdx-ptb-spinner', width: 14, height: 14, viewBox: '0 0 24 24', 'aria-hidden': 'true' },
						createElement('g', { className: 'fdx-ptb-spinner-motion' },
							createElement('circle', { className: 'fdx-ptb-spinner-track', cx: 12, cy: 12, r: 9.5 }),
							createElement('circle', { className: 'fdx-ptb-spinner-arc', cx: 12, cy: 12, r: 9.5 })))
				}
				if (dot === 'scheduled') {
					return createElement('svg', { key: key, className: 'fdx-ptb-status-icon', width: 14, height: 14, 'aria-hidden': 'true' }, createElement('use', { href: '#dsw-icon-clock-outline-regular' }))
				}
				return createElement('span', { key: key, className: 'fdx-ptb-dot', 'data-dot': dot })
			}

			function renderTabMenu(t, menu, storeApi, close) {
				var items = [
					{ key: 'close', label: t('menuClose'), run: function () { storeApi.close(menu.tabId) } },
					{ key: 'others', label: t('menuCloseOthers'), run: function () { storeApi.closeOthers(menu.tabId) } },
					{ key: 'right', label: t('menuCloseRight'), run: function () { storeApi.closeRight(menu.tabId) } },
				]
				return createElement('div', {
					className: 'fdx-ptb-menu',
					role: 'menu',
					'aria-label': t('tabMenuAria'),
					style: { left: menu.x, top: menu.y },
					/* 视口钳制（1.1 根因 ①：页签栏贴视口底缘，光标 y 直接作 top 使条目整体
					 * 落在视口外——真实指针不可点）。提交后绘制前测量实高翻转/钳制，
					 * 零闪烁；菜单项集合与语义不变。 */
					ref: function (el) {
						if (!el) return
						var pad = 8
						var w = el.offsetWidth
						var h = el.offsetHeight
						if (!w || !h) return
						var x = Math.min(Math.max(menu.x, pad), window.innerWidth - w - pad)
						var y = Math.min(Math.max(menu.y, pad), window.innerHeight - h - pad)
						el.style.left = x + 'px'
						el.style.top = y + 'px'
					},
				},
					items.map(function (item) {
						return createElement('button', {
							key: item.key,
							className: 'fdx-ptb-menu-item',
							role: 'menuitem',
							type: 'button',
							onClick: function () { close(null); item.run() },
						}, item.label)
					}))
			}
			function renderAllTabsList(t, state, dotOf, close) {
				return createElement('div', {
					className: 'fdx-ptb-list',
					role: 'listbox',
					'aria-label': t('listTitle'),
					/* 视口钳制（1.1 根因 ②：列表 fixed 无 top，静态位落点在贴底栏内、
					 * 条目向视口下方溢出不可点）。CSS bottom 锚定栏上方 + 提交后测量
					 * 矮视口再钳 maxHeight，条目全部落在视口内。 */
					ref: function (el) {
						if (!el) return
						var rect = el.getBoundingClientRect()
						var minTop = 8
						if (rect.top >= minTop) return
						var h = window.innerHeight - minTop - 46 - 8 /* 上缘 8px + 栏上方 46px 锚 + 下缘 8px */
						if (h > 0) el.style.maxHeight = h + 'px'
					},
				}, [
					createElement('div', { key: 'title', className: 'fdx-ptb-list-title' }, t('listTitle')),
				].concat(state.tabs.map(function (id) {
					var dot = dotOf(id)
					return createElement('button', {
						key: id,
						className: 'fdx-ptb-list-item',
						role: 'option',
						type: 'button',
						'data-current': id === state.active ? 'true' : 'false',
						onClick: function () { close(false); store.activate(id) },
					}, [
						createElement('span', { key: 'm', className: 'fdx-ptb-list-marker' }, id === state.active ? '●' : ''),
						createElement('span', { key: 't', className: 'fdx-ptb-title', style: { flex: '1 1 auto' } }, tabTitle(id)),
						dot ? statusGlyphElement('d', dot) : null,
					].filter(Boolean))
				})))
			}

			/* ══════════════ shell 角色（顶层实例）══════════════ */
			function runShell(ctx) {
				/* locale：词典注册 + bind（缺席降级 zh 直出；服务闸教训——ctx.locale 只对
				 * inject 声明过的 apply ctx 可用，本插件已声明） */
				var t = fallbackT
				try {
					ctx.effect(function () { return ctx.locale.register(LOCALE_NS, DICT) }, PLUGIN_ID + ': dictionaries')
					var bound = ctx.locale.bind(LOCALE_NS)
					if (typeof bound === 'function') t = bound
				} catch (e) { /* 语言能力缺席：降级 zh 词典 */ }
				tShared = t

				ctx.effect(function () {
					/* 1. 页签栏组件占位 shell.bottom（single/root；若被其他占位者抢先按注册顺序） */
					var disposeSlot = ctx.slots.inject('shell.bottom', function () {
						return ctx.slots.register(
							{ name: 'shell.bottom', id: PLUGIN_ID, locale: LOCALE_NS },
							PinnedTabsBar,
						)
					})
					registry.disposables.push(function () { try { disposeSlot() } catch (e) { /* 幂等 */ } })

					/* 2. 目录订阅（自动关闭 / 标题镜像 / 面板标题）+ 共存分流 + 点击意图 + 右键菜单 */
					attachDirectoryWatch(ctx)
					startTitleFollower()
					listen(window, EMPTY_BAR_EVENT, function (e) { emptyBarStore.set(e && e.detail ? e.detail.enabled === false : false) })
					/* 嵌入实例启动期询问可见性（其监听器可能晚于父侧首次广播）：按 source 反查 frame 回应当前态 */
					listen(window, 'message', function (e) {
						if (!e || !e.data || e.data.type !== 'fenix-pinned-tabs:visibility-request') return
						var act = store.get().active
						var bootedNow = false
						frames.forEach(function (f, id) { if (f.contentWindow === e.source) { if (!f.__fdxBooted) bootedNow = true; f.__fdxBooted = true; postFrameVisibility(f, id === act) } })
						if (holder.spare && holder.spare.contentWindow === e.source) { if (!holder.spare.__fdxBooted) bootedNow = true; holder.spare.__fdxBooted = true } // 嵌入插件已装载 = 该实例早已读过共享键：预置保持可停
						if (bootedNow) scheduleApply() // 启动串行化：等待中的 spare / iframe 此时可以创建
					})
						/* 嵌入实例视图就绪通知（视图确认显示目标后发）：标记 ready，补做挂起的激活 */
						listen(window, 'message', function (e) {
							if (!e || !e.data || e.data.type !== 'fenix-pinned-tabs:navigated') return
							frames.forEach(function (f, id) { if (f.contentWindow === e.source) markFrameReady(id) })
						})
					attachCoexistence(ctx)
					attachClickIntent()
				attachNavigationGuard(ctx) // 服务边界让位：新会话 / 未固定会话 / 同面板 navigatePanel 等零选中变化与不经侧栏行的导航
				attachCompletionReack(ctx)
					attachRowMenuDismiss()
					listen(document, 'click', onOfficialPinClick, true)
					listen(document, 'contextmenu', onNavRowContextMenu, true)
					registerContextMenu(ctx, t)

					/* 3. document 级监听（拖拽来源记录 / 拖拽收尾清指示） */
					listen(document, 'dragstart', onDragStart, true)
					listen(document, 'dragend', onDragEnd, true)
					listen(document, 'drop', function () { dropState.set({ index: null, hint: false }) }, true)

					/* 4. 自愈观察器：documentElement 子树 childList（重挂舞台/重贴 display/重贴 📌/
					 *    重补 draggable）+ 侧栏根 attributes[class]（收起窄轨翻转）；microtask 去抖 */
					observe(document.documentElement, { childList: true, subtree: true }, function () {
						scheduleMaintain(ctx)
					})
					var sidebarRootObs = null
					var sidebarRootEl = null
					var ensureSidebarObserver = function () {
						var nav = document.querySelector(SEL.panelList)
						var rootEl = nav ? nav.closest('[class*="sidebarCol"]') || nav.parentElement : null
						if (!rootEl || rootEl === sidebarRootEl) return
						if (sidebarRootObs) { sidebarRootObs.disconnect(); registry.observers = registry.observers.filter(function (m) { return m !== sidebarRootObs }) }
						sidebarRootEl = rootEl
						sidebarRootObs = observe(rootEl, { attributes: true, attributeFilter: ['class'] }, function () {
							scheduleMaintain(ctx)
						})
					}
					ensureSidebarObserver()
					sidebarObserverHook = ensureSidebarObserver /* maintain 顺带补挂（根重建后重发现） */
					registry.disposables.push(function () {
						if (sidebarRootObs) sidebarRootObs.disconnect()
					})

					/* 5. store 订阅 → 舞台显隐 + 行标记（组件卸载后仍生效） */
					var unsubStore = store.subscribe(function () {
						applyActiveState()
						syncCompletionAck(ctx) // 活动会话页签 → 瞬时 mainView 持有（安全时）→ 官方完成提醒（绿点）按已查看消除后立即释放
						refreshAllRowMarks()
					})
					registry.disposables.push(unsubStore)

					/* 6. 首次维护 + 宽限起点 + 启动恢复 */
					graceStart = Date.now()
					maintain(ctx)
					restore(ctx)

					return function dispose() {
						teardown()
					}
				}, PLUGIN_ID + ': shell activation')
			}

			/* ══════════════ embedded 角色（iframe 内实例）══════════════ */
			var embeddedStyleEl = null
			var embeddedFrameEl = null
			function parseHashTarget() {
				var hash = location.hash || ''
				var m = /(?:^|&)fenix-pinned-tabs=([^&]*)/.exec(hash.charAt(0) === '#' ? hash.slice(1) : hash)
				if (!m) return null
				var raw = m[1]
				var id
				try { id = decodeURIComponent(raw) } catch (e) { id = raw }
				if (typeof id !== 'string' || !/^(session|panel):/.test(id)) return null
				return id
			}
			function findFrameEl() {
				var candidates = document.querySelectorAll(SEL.frame + '[style]')
				for (var i = 0; i < candidates.length; i++) {
					var el = candidates[i]
					if (el.style && el.style.gridTemplateColumns && el.querySelector(SEL.sidebarCol) && el.querySelector(SEL.centerCol)) return el
				}
				return null
			}
			function sidebarExpanded(frameEl) {
				/* 官方内联首轨 > 0 才是展开态；已收起（56px 窄轨）再 toggle 会展开 —— 跳过 */
				var cols = frameEl.style.gridTemplateColumns.split(/\s+/).filter(Boolean)
				if (cols.length === 0) return true
				var first = parseFloat(cols[0])
				return !(first === 0)
			}
			/* 首轨归零：读官方内联 gridTemplateColumns 现算（保留中/右轨几何，只改首轨），
			 * 样式表 !important 压过官方非 important 内联声明（React 重写内联也赢不了） */
			function applyEmbeddedColumns() {
				var frameEl = embeddedFrameEl || findFrameEl()
				if (!frameEl) return false
				embeddedFrameEl = frameEl
				var inline = frameEl.style.gridTemplateColumns || getComputedStyle(frameEl).gridTemplateColumns
				var cols = inline.split(/\s+/).filter(Boolean)
				if (cols.length === 0) return false
				cols[0] = '0px'
				frameEl.setAttribute(MARK + '-embed', '')
				if (!embeddedStyleEl) embeddedStyleEl = document.querySelector('style[' + MARK + '="embedded"]') // 条目重载后复用既有 style
				if (!embeddedStyleEl) {
					embeddedStyleEl = document.createElement('style')
					embeddedStyleEl.setAttribute(MARK, 'embedded')
					document.head.appendChild(embeddedStyleEl)
				}
				embeddedStyleEl.textContent = [
					'[' + MARK + '-embed]{grid-template-columns:' + cols.join(' ') + ' !important;}',
					'[' + MARK + '-embed] > ' + SEL.sidebarCol + '{display:none !important;}',
				].join('')
				return true
			}
			function teardownEmbedded() {
				/* 条目重载（HMR）不拆 chrome：嵌入实例只存在于本插件 iframe 内，插件卸载时 iframe 一并消失；
				 * 保留 style 与归零属性避免重载间隙侧栏闪现，新实例 applyEmbeddedColumns 幂等重贴 */
			}
			/* 嵌入实例网络节流（父侧经 postMessage 下发可见性）：隐藏 = 挂起 fetch/XHR（排队，同
			 * method+url 只留最新，防轮询堆积；切回 FIFO 放行），嵌套同源窗口（bridge dashboard）
			 * 一并接管；并移除 @deepseek-ai/dsh-client-hmr（后台实例不需要插件热更新，消掉每实例
			 * 1 条 /plugins/events SSE——同源 HTTP/1.1 连接池上限 6 的主要常驻占用）。 */
				var netSuspended = false
				var netQueue = []
				function netEnqueue(key, run, drop) {
					for (var i = netQueue.length - 1; i >= 0; i--) if (netQueue[i].key === key) { netQueue[i].drop(); netQueue.splice(i, 1) }
					netQueue.push({ key: key, run: run, drop: drop })
				}
				function patchWindowNet(w) {
					if (!w || w.__fdxPtbNetPatched) return
					w.__fdxPtbNetPatched = true
					var origFetch = w.fetch
					if (typeof origFetch === 'function') {
						w.fetch = function (input, init) {
							if (!netSuspended) return origFetch.apply(w, arguments)
							var url = typeof input === 'string' ? input : (input && input.url) || String(input)
							var method = (init && init.method) || (input && input.method) || 'GET'
							var args = arguments
							return new Promise(function (resolve, reject) {
								netEnqueue(method + ' ' + url, function () { origFetch.apply(w, args).then(resolve, reject) }, function () { reject(new DOMException('fenix-pinned-tabs: request superseded while suspended', 'AbortError')) })
							})
						}
					}
					try {
						var xp = w.XMLHttpRequest && w.XMLHttpRequest.prototype
						if (xp && xp.send && xp.open) {
							var origSend = xp.send, origOpen = xp.open
							xp.open = function (m, u) { this.__fdxM = m; this.__fdxU = u; return origOpen.apply(this, arguments) }
							xp.send = function (body) {
								if (!netSuspended) return origSend.call(this, body)
								var xhr = this
								netEnqueue((xhr.__fdxM || 'GET') + ' ' + (xhr.__fdxU || ''), function () { try { origSend.call(xhr, body) } catch (e) { /* 已 abort */ } }, function () { try { xhr.abort() } catch (e) { /* 幂等 */ } })
							}
						}
					} catch (e) { /* 形状漂移：仅 fetch 接管 */ }
				}
				/* 启动期不挂起：嵌入实例自身的目录/工作区加载是初始导航的前提，隐藏页签恢复时若在
				 * 导航完成前挂起会把实例卡在「选择工作区」（2026-12-15 live 回归实证）。收到的隐藏
				 * 通知先记为待挂起，finishNavigate（或无目标/超时）后再生效。 */
				var netBootDone = false
				var netPendingSuspend = false
				var netLastVisible = null // 最近一次父侧可见性通知（null=未知）
				function markNetBootDone() {
					if (netBootDone) return
					netBootDone = true
					if (netPendingSuspend) { netPendingSuspend = false; setTimeout(function () { if (netLastVisible === false && !netSuspended) setNetSuspended(true) }, 3000) } // 延迟 3s：首屏加载完再挂起
				}
				function setNetSuspended(v) {
					v = v === true
					if (!netBootDone) { netPendingSuspend = v; return }
					if (v === netSuspended) return
					netSuspended = v
					tr('network ' + (v ? 'suspended' : 'resumed') + ' queued=' + netQueue.length)
					if (!v) { var q = netQueue; netQueue = []; q.forEach(function (it) { try { it.run() } catch (e) { /* 零异常 */ } }) }
				}
				/* 嵌入导航 trace（诊断辅助，模块级）：window.__fdxPinnedTabsEmbedTrace 收集关键时序（导航 /
				 * 网络节流 / client-hmr 移除），live 排障用（只读数组，不参与任何判定） */
				var embedTrace = (window.__fdxPinnedTabsEmbedTrace = [])
				function tr(note) { try { embedTrace.push(Math.round(performance.now()) + 'ms ' + note) } catch (e) { /* 零异常 */ } }
				function installNetworkThrottle(ctx) {
					patchWindowNet(window)
					window.addEventListener('message', function (e) {
						if (!e || !e.data || e.data.type !== 'fenix-pinned-tabs:visibility') return
						netLastVisible = e.data.visible === true
						setNetSuspended(e.data.visible === false)
					})
					var patchedNested = []
					var sweep = setInterval(function () {
						if (registry.disposed) { clearInterval(sweep); return }
						var ifr = document.querySelectorAll('iframe')
						for (var i = 0; i < ifr.length; i++) {
								var cw = null
								try { cw = ifr[i].contentWindow } catch (err) { cw = null }
								if (!cw || patchedNested.indexOf(cw) !== -1) continue
								try { patchWindowNet(cw); patchedNested.push(cw) } catch (err) { /* 跨源：跳过 */ }
						}
						if (patchedNested.length > 64) patchedNested.splice(0, 32)
					}, 2000)
					registry.pollTimers.push(sweep)
					try { window.parent.postMessage({ type: 'fenix-pinned-tabs:visibility-request' }, location.origin) } catch (e) { /* 跨源父级：忽略 */ }
					/* 移除 client-hmr（官方 loader 移除路径 → 其 effect 清理关闭 SSE） */
					try {
						if (ctx.loader && typeof ctx.loader.entries === 'function' && typeof ctx.loader.remove === 'function') {
							var arr = Array.from(ctx.loader.entries())
							for (var i = 0; i < arr.length; i++) {
								var en = arr[i]
								if (en && en.options && en.options.name === '@deepseek-ai/dsh-client-hmr') { ctx.loader.remove(en.id); tr('client-hmr removed (embedded: no plugin HMR, frees /plugins/events SSE)'); break }
							}
						}
					} catch (e) { tr('client-hmr remove skipped: ' + (e && e.message)) }
				}
				function runEmbedded(ctx) {
					installNetworkThrottle(ctx)
					/* 备用实例复用（2026-12-15）：父侧对已启动的实例改 location.hash 触发 hashchange → 导航到新目标 */
					var currentTarget = null
					function navigateTo(target) {
						currentTarget = target
				tr('apply target=' + target + ' href=' + location.href.slice(0, 120))
				var navigatedSent = false
				function notifyNavigated() {
					if (navigatedSent) return
					navigatedSent = true
					tr('navigated → parent')
					try { window.parent.postMessage({ type: 'fenix-pinned-tabs:navigated', target: target }, location.origin) } catch (e) { /* 跨源父级：忽略 */ }
				}
				ctx.effect(function () {
					if (!target) { markNetBootDone(); return undefined /* 无 hash 目标：嵌套实例零动作（防递归页签） */ }
					var kind = target.slice(0, target.indexOf(':'))
					var key = target.slice(target.indexOf(':') + 1)
					var done = false
					function finishNavigate() {
						if (done || registry.disposed) return
						done = true
						tr('finishNavigate current=' + currentSessionIdOf((function () { try { return ctx.sessions.list.getSnapshot() } catch (e) { return null } })()))
						markNetBootDone()
						if (kind !== 'session') notifyNavigated() // 面板：selectPanel 成功即视为到位
						/* 隐藏 chrome：官方收起（展开态才 toggle；已收起再 toggle 会展开）+ 首轨归零 */
						try {
							var frameEl = findFrameEl()
							if (frameEl && sidebarExpanded(frameEl)) ctx.layout.toggleSidebar()
						} catch (e) { console.warn(LOG + 'toggleSidebar 失败（保留官方侧栏形态）', e) }
						if (!applyEmbeddedColumns()) {
							/* frame 未就绪：宽限内轻轮询重试；仍失败 = 仅收起降级形态 */
							var started = Date.now()
							var retry = setInterval(function () {
								if (registry.disposed || applyEmbeddedColumns() || Date.now() - started > GRACE_MS) {
									clearInterval(retry)
									if (!applyEmbeddedColumns()) {
										console.warn(LOG + '嵌入模式 frame 归零失败，降级为仅收起（官方 56px 窄轨）')
										registry.pollTimers = registry.pollTimers.filter(function (t) { return t !== retry })
									}
								}
							}, POLL_MS)
							registry.pollTimers.push(retry)
						}
					}
					if (kind === 'session') {
						/* 等目录就绪且目标在位 → uiWorkspace.openSession；就绪后不在位（已删）→ warn 停在会话视图 */
					/* 导航守卫（2026-12-15 live 实证：其它插件的 boot 落点会把嵌入实例顶回「新会话」）：
					 * 导航完成后 12s 内每 500ms 复查，当前会话 ≠ 目标即重开（最多 3 次）；
					 * 超窗或达上限即止，不与 iframe 内真实导航搏斗。 */
					var reapplies = 0
					var guardTimer = null
					var viewMismatchSince = 0
					/* 视图校验（2026-12-15 用户实证：选中态已是目标但目标打开失败时视图停在旧会话）：
					 * 嵌入实例 DocumentTitle 只在会话视图可见时取所选会话标题，故 document.title 含目标
					 * 标题即视图确实切到了目标；选中态对但标题不符持续 >8s 视为打开失败重开（大会话渲染慢，宽限从 3s 放宽）。
					 * 比对源 = 官方 DocumentTitle 同一字段 title（持久标题，SessionSummary.title 缺席至宿主投影为止），
					 * MUST NOT 用 displayTitle（2026-12-24 桌面版真机实证：空白 / 未命名会话 displayTitle 回落工作区目录名，
					 * 而 DocumentTitle 对无持久标题的会话回落产品名「DeepSeek Harness」→ 永不相等 → navigated 永不发出、
					 * 未命名会话页签永久「正在打开」）；无持久标题时标题不可比，按选中态为准。 */
					function viewShowsTarget(snap) {
						try {
							var node = snap && snap.byId && snap.byId[key]
							var dt = node && node.title
							if (!dt) return true // 无标题可比：按选中态为准
							return (document.title || '').indexOf(dt) !== -1
						} catch (e) { return true }
					}
					function startGuard() {
						if (guardTimer || registry.disposed) return
						var started = Date.now()
						guardTimer = setInterval(function () {
							if (registry.disposed || Date.now() - started > 20000) { clearInterval(guardTimer); guardTimer = null; startLateWatch(); return }
							var snap = null
							try { snap = ctx.sessions.list.getSnapshot() } catch (e) { snap = null }
							var cur = currentSessionIdOf(snap)
							if (cur === key) {
								if (viewShowsTarget(snap)) { viewMismatchSince = 0; notifyNavigated(); return } // 选中对 + 视图对 = 到位 → 通知父侧可切换
								if (!viewMismatchSince) { viewMismatchSince = Date.now(); return } // 视图渲染宽限 8s（2026-12-17：大会话视图渲染 2–3s+，3s 宽限会误判重开 → 官方 sidebar-right 引用释放竞争）
								if (Date.now() - viewMismatchSince < 8000) return
								tr('guard view mismatch: title="' + (document.title || '').slice(0, 40) + '"')
							}
							viewMismatchSince = 0
							if (reapplies >= 3) { clearInterval(guardTimer); guardTimer = null; startLateWatch(); return }
							reapplies++
							tr('guard reapply #' + reapplies + ' current=' + currentSessionIdOf((function () { try { return ctx.sessions.list.getSnapshot() } catch (e) { return null } })()))
							try { ctx.uiWorkspace.openSession(key) } catch (e2) { /* 零异常 */ }
						}, 500)
						registry.pollTimers.push(guardTimer)
					}
					/* 慢轮询兜底（2026-12-18）：守卫窗口（20s / 3 次重开）用尽仍未发出 navigated 时——大会话 / 慢网络 / 服务端
					 * 瞬时负载下视图就绪可能晚于窗口——继续每 2s 复查，视图到位即补发 navigated；否则父侧永久停在「正在打开」占位。 */
					function startLateWatch() {
						if (navigatedSent || registry.disposed) return
						var w = setInterval(function () {
							if (registry.disposed || navigatedSent) { clearInterval(w); registry.pollTimers = registry.pollTimers.filter(function (t) { return t !== w }); return }
							var snap = null
							try { snap = ctx.sessions.list.getSnapshot() } catch (e) { snap = null }
							if (currentSessionIdOf(snap) === key && viewShowsTarget(snap)) { tr('late navigated → parent'); notifyNavigated(); clearInterval(w); registry.pollTimers = registry.pollTimers.filter(function (t) { return t !== w }) }
						}, 2000)
						registry.pollTimers.push(w)
					}
						function catalogReady() {
							if (registry.disposed) return
							if (currentSessionIdOf((function () { try { return ctx.sessions.list.getSnapshot() } catch (e) { return null } })()) === key) {
								finishNavigate(); startGuard(); return // 提前打开已生效：不重复 openSession（避免重渲染）
							}
							/* 引用稳定化（1.1 根因 ③，D3 路径 B）：每个新客户端实例启动时官方
							 * restoreSelection 会自动恢复上次选中会话 R（replaceMain→mainView 引用，
							 * sidebar-right 同时为 R 建 SessionView 引用）；若 R 的 body 尚未打开完成
							 * 就 openSession(目标)，uiSession 切换令 sidebar-right select(目标) 剪除
							 * R 的视图——其引用在 ready 未决时被 release，`ready` reject 即官方
							 * 「Sidebar Session opening failed: Session reference … is released」控制台错误。
							 * 先以自有引用等 R 的 body 打开完成（同一 body 的 open 共享，自有 ready
							 * resolve 蕴含此前所有 pending ready 已决），再切换；API 形状漂移 /
							 * 超时（GRACE_MS）→ 零异常降级为直接打开。 */
							var proceed = function () {
								if (registry.disposed) return
								tr('openSession ' + key + ' phase=' + (function () { try { return ctx.sessions.list.getSnapshot().phase } catch (e) { return '?' } })() + ' inCatalog=' + (function () { try { return ctx.sessions.list.getSnapshot().byId[key] !== undefined } catch (e) { return '?' } })() + ' current=' + currentSessionIdOf((function () { try { return ctx.sessions.list.getSnapshot() } catch (e) { return null } })()))
								try { ctx.uiWorkspace.openSession(key) } catch (e) {
									console.warn(LOG + 'openSession 失败（停在会话视图）', e)
									return
								}
								/* 导航完成判定：当前会话 = 目标（best effort ≤10s）后隐藏 chrome */
								pollUntil(ctx, function () {
									var snap = null
									try { snap = ctx.sessions.list.getSnapshot() } catch (e) { snap = null }
									return currentSessionIdOf(snap) === key
								}, function () { finishNavigate(); startGuard() }, function () { finishNavigate(); startGuard() }, 10000)
							}
							var restored = null
							try { restored = currentSessionIdOf(ctx.sessions.list.getSnapshot()) } catch (e) { restored = null }
							tr('catalog ready restored=' + restored + ' total=' + (function () { try { return Object.keys(ctx.sessions.list.getSnapshot().byId || {}).length } catch (e) { return '?' } })())
							if (restored === null) {
								/* 目录 ready 可能早于官方 restoreSelection 落地（恢复走 workspaces
								 * 加载异步链）——此刻读不到 mainView 不代表无恢复。先等 mainView
								 * 落地（有界 GRACE_MS；落地即恢复已定型）再取 R，否则把切换
								 * 提前会剪除后落地恢复视图的未决引用（残余竞态实证
								 * session-… is released 复现于本序）。 */
								pollUntil(ctx, function () {
									var snap = null
									try { snap = ctx.sessions.list.getSnapshot() } catch (e) { snap = null }
									return currentSessionIdOf(snap) !== null
								}, function () {
									if (registry.disposed) return
									openWithRestoredStable()
								}, openWithRestoredStable, GRACE_MS)
								return
							}
							openWithRestoredStable()
							function openWithRestoredStable() {
								var restored2 = null
								try { restored2 = currentSessionIdOf(ctx.sessions.list.getSnapshot()) } catch (e) { restored2 = null }
								if (!restored2 || restored2 === key) { proceed(); return }
								var ref = null
								try { ref = ctx.sessions.retain(restored2, { source: PLUGIN_ID + '.embed' }) } catch (e) { ref = null }
								var ready = ref && ref.ready && typeof ref.ready.then === 'function' ? ref.ready : null
								var release = ref && typeof ref.release === 'function' ? ref.release : null
								if (!ready || !release) { proceed(); return }
								var settled = false
								var settle = function (note) {
									if (settled) return
									settled = true
									registry.pollTimers = registry.pollTimers.filter(function (t) { return t !== timer })
									if (timer !== null) clearTimeout(timer)
									try { release.call(ref) } catch (e) { /* 幂等 */ }
									if (note) console.warn(LOG + note)
									proceed()
								}
								var timer = setTimeout(function () { settle('启动恢复会话 ' + GRACE_MS / 1000 + 's 未就绪，直接打开目标') }, GRACE_MS)
								registry.pollTimers.push(timer)
								ready.then(function () { settle(null) }, function () { settle('启动恢复会话 body 打开失败，直接打开目标') })
							}
						}
						/* 目录等待不放弃（2026-12-18 live 实证：多实例并发刷新恢复时同源 HTTP/1.1 连接池排队，第三个嵌入实例的目录
						 * 15s 内未就绪——官方 restoreSelection 其实已按预置键恢复了目标（标题正确），本插件却因超时「停在会话视图」
						 * 永不发 navigated，父侧活动页签永久「正在打开」）：超时只降级为每 2s 慢轮询，目录就绪即续走原导航链。 */
						function catalogWaitTimedOut() {
							if (registry.disposed) return
							console.warn(LOG + '嵌入会话目录 ' + GRACE_MS / 1000 + 's 未就绪（多实例并发启动时连接池排队），改为每 2s 慢轮询继续等待: ' + key)
							markNetBootDone()
							var slow = setInterval(function () {
								if (registry.disposed) { clearInterval(slow); registry.pollTimers = registry.pollTimers.filter(function (t) { return t !== slow }); return }
								var snap = null
								try { snap = ctx.sessions.list.getSnapshot() } catch (e) { snap = null }
								if (snap && snap.phase === 'ready' && snap.byId && snap.byId[key] !== undefined) {
									tr('catalog late ready')
									clearInterval(slow)
									registry.pollTimers = registry.pollTimers.filter(function (t) { return t !== slow })
									catalogReady()
								}
							}, 2000)
							registry.pollTimers.push(slow)
						}
						pollUntil(ctx, function () {
							var snap = null
							try { snap = ctx.sessions.list.getSnapshot() } catch (e) { snap = null }
							return !!(snap && snap.phase === 'ready' && snap.byId && snap.byId[key] !== undefined)
						}, catalogReady, catalogWaitTimedOut, GRACE_MS)
					} else {
						/* panel：selectPanel 对未知键抛错且不改选中 → 条件轮询等注册表 */
						pollUntil(ctx, function () {
							try {
								var keys = new Set()
								ctx.slots.entries('main').forEach(function (entry) {
									var k = entry && entry.options && entry.options.key
									if (typeof k === 'string') keys.add(k)
								})
								return keys.has(key)
							} catch (e) { return false }
						}, function () {
							if (registry.disposed) return
							try {
								ctx.layout.selectPanel(key)
								finishNavigate()
							} catch (e) {
								console.warn(LOG + 'selectPanel 失败（停在会话视图）', e)
							}
						}, function () {
							console.warn(LOG + '嵌入面板目标长期未注册: ' + key + '（停在会话视图）')
							markNetBootDone()
						}, GRACE_MS)
					}
					/* frame 内联 style 被 React 重写（右栏开合等）→ attributes[style] 自愈重算 */
					var frameWatch = setInterval(function () {
						if (registry.disposed) { clearInterval(frameWatch); return }
						var frameEl = embeddedFrameEl || findFrameEl()
						if (frameEl && frameEl !== embeddedFrameEl) {
							embeddedFrameEl = frameEl
							var mo = observe(frameEl, { attributes: true, attributeFilter: ['style'] }, function () {
								applyEmbeddedColumns()
							})
							if (mo) applyEmbeddedColumns()
							clearInterval(frameWatch)
						}
					}, POLL_MS)
					registry.pollTimers.push(frameWatch)
					return function dispose() {
						teardownEmbedded()
					}
				}, PLUGIN_ID + ': embedded navigation')
				}
				var target0 = parseHashTarget()
				tr('apply target=' + target0 + ' href=' + location.href.slice(0, 120))
				if (target0) navigateTo(target0)
				else markNetBootDone() // 备用实例（无目标）：只启动不导航
				window.addEventListener('hashchange', function () {
					var t2 = parseHashTarget()
					if (!t2 || t2 === currentTarget) return
					tr('hashchange → ' + t2)
					navigateTo(t2)
				})
			}

			/* ══ 装配（loader 以对象插件装载本模块返回值）══ */
			return {
				inject: ['slots', 'layout', 'uiWorkspace', 'sessions', 'locale', 'contextMenus', 'loader'],
				apply: function (ctx) {
					if (EMBEDDED) runEmbedded(ctx)
					else runShell(ctx)
				},
			}
		},
	})
})()
