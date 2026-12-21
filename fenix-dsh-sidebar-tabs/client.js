/**
 * fenix-dsh-sidebar-tabs — Client 半（零构建，形态对齐 fenix-dsh-settings-dock）。
 *
 * 在 dsh web 侧栏顶部（品牌区与「新会话」按钮之后、全局导航之前）注入
 * 「功能 / 工作区」双 tab 分段控件，把两类异质内容分区直达（dsh 0.2.2-rc.1
 * 安装版 bundle 实证，升级失配时零注入退出回官方形态）：
 *
 * 官方侧栏 DOM（SidebarRoot；rc.1 平铺结构 / rc.5 起滚动机包裹结构，两者实证）：
 *   div.<hash>_root                       ← 侧栏根（!wide 窄轨时附加 <hash>_collapsed）
 *     div.<hash>_logoRow                  ← 品牌区
 *     div.<hash>_newSessionRow/_controls  ← 新会话按钮容器（rc.5 改名 newSessionRow）
 *     [rc.5+] div.<hash>_scrollRegion > div.<hash>_scrollArea   ← 滚动机包裹（grid 容器，
 *                                           overflow-y:auto；rc.1 无此层）
 *       nav.<hash>_panelList              ← 全局导航容器（aria-label=panels.label，8 官方入口）
 *       div.<hash>_regionArea             ← Workspaces 区容器（renderSlot("sidebar.workspaces")
 *                                           挂载壳：搜索框/高级搜索入口/View options/树）
 *     div.<hash>_footArea                 ← 底部（footerActions + Account/⋯ More 设置区）
 *
 *   ★ tab 栏 MUST 放在侧栏根 flex 列（scrollRegion 之前），MUST NOT 进 scrollArea：
 *     scrollArea 是官方 grid 滚动容器，外来子元素会被 auto-flow 分到退化轨道
 *     （rc.5 实测 tab 栏被压成 6px 宽且扰动官方行轨道）。rc.1 无滚动机时回退
 *     插在 nav 之前（旧形态）。
 *   ★ 间距双版本自适应（live 曾在 rc.1 ↔ rc.5 间摆动）：按 scrollRegion 有无
 *     在注入时选 margin 组——rc.5（scrollRegion 在，自带 margin-top:4px、
 *     newSessionRow 无下边距）= 12px 12px -4px（2026-11-25 定稿）；rc.1
 *     （nav 为根列直子，旧 controls 自带 margin-bottom:10px）= 0 12px 8px
 *     （rc.1 期定稿）。内联 margin 覆盖类默认，placeTabbar 每次重贴幂等。
 *
 * 行为（对齐 SPEC specs/sidebar-tabs）：
 *   - 切换 = display 级可见性切换，MUST NOT reparent（官方 React
 *     管理子树，搬移与 reconciliation 冲突）；两容器保持各自独立滚动位置与官方更新能力；
 *   - 两个「更多」职责区分（2026-11-25 用户修正，推翻 2026-11-24 首版钉底）：
 *     nav 末项「更多」（dsw-icon-apps-add-outline-regular）是普通导航项——功能 tab
 *     按官方顺序正常显示、工作区 tab 随 nav 整体隐藏，不做任何特殊处理；
 *     footArea 内 Account 菜单触发钮「更多」（dsw-icon-ellipsis-outline-medium）
 *     才是常驻列底项；
 *   - footArea 钉底常显：展开态给 footArea margin-top:auto——功能 tab 下 regionArea
 *     display:none 后列内无 flex:1 元素，不补位则 footArea 随流上浮；工作区 tab 下
 *     regionArea flex:1 1 0% 吸满自由空间，auto margin 恒 0，统一贴 auto 无害；
 *     窄轨/teardown 清除复原；
 *   - 选择记忆：localStorage 键 fenix-dsh-sidebar-tabs.tab（'func'|'workspace'），
 *     缺失/非法值缺省 'workspace'；写入失败（存储禁用）不抛错、退化为会话内记忆；
 *   - 收起窄轨（root 带 collapsed 类）：tab 栏 display:none 不渲染、两容器恢复
 *     官方现状可见性、钉底 inline 清除；展开后恢复记忆 tab；
 *   - 启用门控（0.2.0）：读 fenix-dsh-chat-polish 开关 store 的 sidebar-tabs 项
 *     （缺省/解析失败/存储不可用一律视为启用，与 0.1.0 行为逐字一致）；禁用态
 *     零注入（不注 tab 栏与 style、不启动 MutationObserver、不写任何 localStorage
 *     键），侧栏与未装本插件一致；运行中经 window CustomEvent
 *     'fenix-sidebar-tabs:enabled' 即时挂载/卸载（事件名常量与 chat-polish 侧
 *     同名常量互指；卸载复用 dispose 式 teardown 恢复官方默认布局）；
 *   - 常显：新会话按钮（controls）与 Account/footArea 不在 display 切换目标内，
 *     两 tab 态天然常显、行为不变；footArea 仅作钉底参照软锚点（缺席只降级钉底，
 *     不触发失配回退）；
 *   - 自愈：MutationObserver（结构子树 + root class）监听官方重渲染/收起切换，
 *     重贴 display 状态与 tab 栏在位（对齐 fenix-dsh-session-advanced-search
 *     持续维护模式；失配后恢复命中则自动重注入）；
 *   - 失配零副作用：任一必需锚点未命中 → 不注入 tab 栏、不注入 style、不动任何
 *     官方元素、零异常；warn 含失配锚点名且按锚点名限流（同锚一次、命中恢复复位），
 *     侧栏列未挂载（启动中）走 15s 静默宽限期，健康路径启动零告警噪声；
 *   - 文案语言：tab 文案与 tablist aria-label 内嵌 zh/en 双键小词典，按 DSH 语言
 *     设置取档（读 ctx.locale 快照，口径移植 fenix-dsh-dashboard-bridge
 *     localeFollow：late provide 轮询 + locale/change 订阅实时刷新）；宿主语言
 *     能力缺席/不可读 → 回退 zh 直出（默认形态，不走官方 i18n 框架）。
 *
 * 主题：颜色全部引用官方 token —— 轨道/活动块/文字随暗（body[data-ds-dark-theme]）
 * 浅主题自适应（原型 specs/add-sidebar-tabs-plugin/prototype 仅视觉参照）：
 *   轨道 浅 bluish-150 / 暗 bluish-850；活动块背景 = 轨道上的增白区分块（2026-11-24
 *   用户反馈：去底部指示条、选中背景增白）——浅 bluish-00（白）/ 暗 bluish-700；
 *   文字 --dsw-alias-label-*。
 */
(function () {
	'use strict'

	window.__ModuleLoader__.load({
		id: 'fenix-dsh-sidebar-tabs',
		factory() {
			var PLUGIN_ID = 'fenix-dsh-sidebar-tabs'
			var CSS_MARKER = 'fenix-dsh-sidebar-tabs/tabs.css'
			var STORAGE_KEY = 'fenix-dsh-sidebar-tabs.tab'
			var TAB_FUNC = 'func'
			var TAB_WORKSPACE = 'workspace'

			/* —— 跨插件启用门控契约（0.2.0，design D2）：状态真相源 = fenix-dsh-chat-polish
			 *    开关 store 的 sidebar-tabs 项（本插件只读不写）。事件名常量
			 *    SIDEBAR_TABS_EVENT 与 fenix-dsh-chat-polish/client.js 顶部同名常量互指
			 *    （跨插件契约：改任一侧必须同步另一侧——chat-polish tests 有字面一致性
			 *    静态断言兜底）。 —— */
			var SIDEBAR_TABS_EVENT = 'fenix-sidebar-tabs:enabled'
			var CHAT_POLISH_TOGGLES_KEY = 'fenix-chat-polish.toggles'
			var GATE_FEATURE_ID = 'sidebar-tabs'

			/* —— 在场公告（plugin-presence-protocol，spec=add-plugin-presence-gated-toggles）——
			 * 跨插件「client 半已加载」登记表 + 变更事件，供 fenix-dsh-chat-polish 设置
			 * 分区按在场显隐联动行。协议常量（登记表键名 __fenixPluginPresence / 事件名
			 * fenix-plugin-presence）与消费侧 chat-polish、pinned-tabs 三处逐字一致
			 * （各插件 tests 源码钉兜底）；零共享模块内联实现（零构建插件无共享 npm 包）。
			 * 公告判据 = client 半存活（与启用门控解耦）：apply 装配入口即公告一次，先于
			 * `if (enabled) activate()` 门控分支——门控禁用态为零注入轻常驻，MUST 仍公告
			 * （联动行是重新启用的唯一入口，禁用态不公告将形成「关闭后无法再开启」死锁）。
			 * 撤销只在 apply 返回的 dispose（宿主停用 / HMR 换代）中执行；运行期
			 * deactivate()（门控事件关）不撤销——行须保持可见以支持再次启用；锚点失配
			 * 不撤销（client 半仍存活，恢复命中即自动重注入）。公告链路全 try/catch 零
			 * 异常外溢——本插件 MUST NOT 依赖消费侧存在。撤销 = 从登记表删除（design
			 * Risks 记录的简化口径：HMR 换代瞬窗内消费侧行隐藏一帧后随新半公告恢复）。 —— */
			var PRESENCE_KEY = '__fenixPluginPresence'
			var PRESENCE_EVENT = 'fenix-plugin-presence'

			/* —— tab 栏文案词典（zh/en 双列，键 <组件>.<语义>；zh 列与既有中文直出
			 *    串逐字一致——README 与真机验收证据钉此形态）。按宿主语言档取列：
			 *    未取得宿主语言（能力缺席/不可读）时 index 0 = zh 直出现状。 —— */
			var TAB_DICT = {
				'tab.func': ['功能', 'Features'],
				'tab.workspace': ['工作区', 'Workspaces'],
				'tab.ariaLabel': ['侧栏分区', 'Sidebar sections'],
			}

			/* —— 锚点签名（安装版 dsh 0.2.2-rc.1 bundle 实证；CSS-modules 键名子串匹配，
			 *    哈希前缀免疫。官方升级失配时第一修缝点，重钉指引见 README「签名字证」。） —— */
			var SEL = {
				/* 侧栏列：dsh-client-ui-layout 布局列（settings-dock 同锚，展开/窄轨通用） */
				col: '[class*="sidebarCol"]',
				/* 全局导航容器：SidebarRoot 直下唯一 <nav>（panels.label） */
				nav: 'nav[class*="panelList"]',
				/* Workspaces 区容器：sidebar.workspaces 槽位挂载壳 */
				workspaces: '[class*="regionArea"]',
				/* 底部区（footerActions + Account/⋯ More 菜单）：仅作钉底软锚点，
				 * 不入 ensure 内联锚点硬校验——footArea 缺席只降级钉底，不放弃整个插件 */
				foot: '[class*="footArea"]',
			}

			var TABS_CSS = [
				/* 分段控件轨道：原型分段控件（深色轨道 + 增白活动块，无指示条——
				 * 2026-11-24 用户反馈调整），高 30px tab、栏含 3px 内边距、左右 12px
				 * 边距；外边距不在此静态写死——双版本自适应由 placeTabbar 按结构
				 * 探测以内联样式注入（rc.1/rc.5 margin 组不同，见头部 ★ 间距节）；
				 * token 随官方暗/浅主题自适应 */
				'.fdx-sbt-bar { --fdx-sbt-track: var(--dsw-static-neutral-bluish-150); --fdx-sbt-active-bg: var(--dsw-static-neutral-bluish-00); flex: none; background: var(--fdx-sbt-track); border-radius: 8px; padding: 3px; display: grid; grid-template-columns: 1fr 1fr; gap: 2px; }',
				'body[data-ds-dark-theme] .fdx-sbt-bar { --fdx-sbt-track: var(--dsw-static-neutral-bluish-850); --fdx-sbt-active-bg: var(--dsw-static-neutral-bluish-700); }',
				/* 收起窄轨：tab 栏不渲染（窄轨内容与官方现状一致） */
				'.fdx-sbt-bar[data-rail="true"] { display: none; }',
				'.fdx-sbt-tab { all: unset; box-sizing: border-box; position: relative; height: 30px; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center; gap: 6px; color: var(--dsw-alias-label-secondary); font-size: 13px; font-weight: 500; font-family: inherit; cursor: pointer; }',
				'.fdx-sbt-tab:hover { color: var(--dsw-alias-label-primary); }',
				'.fdx-sbt-tab:focus-visible { outline: 2px solid var(--dsw-static-deepseek-400); outline-offset: -2px; }',
				'.fdx-sbt-tab[aria-selected="true"] { background: var(--fdx-sbt-active-bg); color: var(--dsw-alias-label-primary); }',
				'.fdx-sbt-tab svg { flex: none; opacity: .85; }',
			].join('\n')

			/* 原型几何内联 SVG（16 viewBox 细线，与官方图标笔画一致） */
			var ICON_FUNC =
				'<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><rect x="2" y="2" width="5" height="5" rx="1.2"/><rect x="9" y="2" width="5" height="5" rx="1.2"/><rect x="2" y="9" width="5" height="5" rx="1.2"/><rect x="9" y="9" width="5" height="5" rx="1.2"/></svg>'
			var ICON_WORKSPACE =
				'<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M1.5 4.5A1.5 1.5 0 0 1 3 3h3l1.5 2h5.5A1.5 1.5 0 0 1 14.5 6.5v5A1.5 1.5 0 0 1 13 13H3a1.5 1.5 0 0 1-1.5-1.5v-7Z"/></svg>'

			/* —— 选择记忆（localStorage 缺失/非法值缺省工作区；读写失败降级会话内记忆） —— */
			function readStoredTab() {
				try {
					var v = window.localStorage.getItem(STORAGE_KEY)
					return v === TAB_FUNC || v === TAB_WORKSPACE ? v : TAB_WORKSPACE
				} catch (e) {
					return TAB_WORKSPACE
				}
			}

			function persistTab(value) {
				try {
					window.localStorage.setItem(STORAGE_KEY, value)
				} catch (e) {
					/* 存储被禁用等持久化失败 MUST NOT 抛错：state 变量自身即会话内记忆 */
				}
			}

			/* —— 启用门控读取（0.2.0，design D2）：`sidebar-tabs === false` 判禁用
			 *    （严格布尔比较）；键缺失 / 值非 JSON 对象 / 无该键 / 值非布尔 /
			 *    localStorage 读取抛错——任一情形一律视为启用（缺省开启，与 0.1.0
			 *    无 chat-polish 时行为逐字一致，不构成反向硬依赖）。全路径
			 *    try/catch，无异常冒泡。 —— */
			function readGate() {
				try {
					var raw = window.localStorage.getItem(CHAT_POLISH_TOGGLES_KEY)
					if (typeof raw !== 'string' || raw === '') return true
					var parsed = JSON.parse(raw)
					if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return true
					return parsed[GATE_FEATURE_ID] !== false
				} catch (e) {
					return true
				}
			}

			/* 窄轨检测：SidebarRoot 上 !wide 时附加的 <hash>_collapsed 类（键名子串匹配） */
			function isRail(root) {
				var classes = root.classList
				for (var i = 0; i < classes.length; i++) {
					if (classes[i].indexOf('collapsed') !== -1) return true
				}
				return false
			}

			return {
				apply(ctx) {
					var disposed = false
					/* 在场公告（plugin-presence-protocol）：幂等旗标守卫——装配入口公告一次、
					 * dispose 撤销一次，重复事件不重复写表/派发 */
					var presenceAnnounced = false
					function announcePresence(loaded) {
						var next = loaded === true
						if (next === presenceAnnounced) return
						try {
							var set = (globalThis[PRESENCE_KEY] = globalThis[PRESENCE_KEY] || new Set())
							if (next) set.add(PLUGIN_ID)
							else set.delete(PLUGIN_ID)
							presenceAnnounced = next
							window.dispatchEvent(new CustomEvent(PRESENCE_EVENT, { detail: { name: PLUGIN_ID, loaded: next } }))
						} catch (e) { /* 登记表被第三方改写 / 事件面异常：公告是增强面，零异常外溢 */ }
					}
					/* 启用门控（readGate 容错缺省开启）与挂载状态机标记（0.2.0） */
					var enabled = readGate()
					var mounted = false
					/* 自愈观察器（0.2.0 起禁用态不创建：实例只由 activate() 装配） */
					var treeObserver = null
					var rootObserver = null
					/* 会话内 tab 状态（storage 只是它的持久化镜像） */
					var state = readStoredTab()
					var styleTag = null
					var tabbar = null
					var tabButtons = {}
					var tabTexts = {}
					var watchedRoot = null
					var warnedMissing = null
					var missingColSince = null
					var graceTimer = null
					var scheduled = false
					/* 上次完整维护成功时的关键状态快照（ensure 入口早退预检依据，
					 * 见 maintenanceUpToDate） */
					var lastGood = null
					/* 侧栏列挂载宽限期：超过此时长仍未见列元素按失配告警（健康路径
					 * ~1s 挂载；隔离实例冷启动首访需在线装配组合 bundle，实测可到
					 * 10s+，15s 覆盖之） */
					var LOAD_GRACE_MS = 15000
					/* 宿主语言档（'zh'|'en'；undefined = 未取得 → 词典 zh 列直出现状）。
					 * locale 服务 late provide（apply 时大概率未注入）→ 轮询兜底 +
					 * locale/change 订阅实时刷新，清理随 dispose。 */
					var hostLocale = undefined
					var localeTimer = null
					var unsubLocale = null
					var localeStopped = false

					function setDisplay(el, visible) {
						if (visible) {
							if (el.style.display) el.style.removeProperty('display')
						} else {
							el.style.setProperty('display', 'none')
						}
					}

					/* footArea 钉底常显（2026-11-25 用户修正：侧栏底部常驻列底的是
					 * footArea 内 Account 菜单触发钮「更多」（ellipsis 图标）；nav 末项
					 * 「更多」（apps-add 图标）是普通导航项，随导航整体显隐，不特殊处理）。
					 * root 官方即 flex column、footArea 为末位 flex 0 0 auto：功能 tab 下
					 * regionArea display:none 使列内失去唯一 flex 1 1 0% 元素，footArea
					 * 会随流上浮——margin-top:auto 补位钉回列底；工作区 tab 下 regionArea
					 * 吸满自由空间，auto margin 恒 0，两 tab 统一贴 auto 无害。零 reparent、
					 * 零 order 重排（DOM 序 logo,controls,tab栏,nav,region,foot 在两 tab
					 * 下各自只剩一方可见，天然即正确视觉序）。
					 * inline style 变更是 attribute 变更，不触发 childList treeObserver，
					 * 无反馈环；syncState 每轮自愈重贴，幂等。 */
					function applyFootPin(root) {
						var foot = root ? root.querySelector(SEL.foot) : null
						if (foot) foot.style.setProperty('margin-top', 'auto')
					}

					/* 清除钉底 inline（窄轨复原官方原生形态；teardown 同源） */
					function clearPinning(root) {
						var foot = root ? root.querySelector(SEL.foot) : null
						if (foot) foot.style.removeProperty('margin-top')
					}

					/* 按 D5 失配语义回退：移除 tab 栏、清掉全部本插件对官方元素的可见性改写 */
					function teardownDom() {
						if (tabbar && tabbar.parentNode) tabbar.remove()
						var col = document.querySelector(SEL.col)
						if (col) {
							var nav = col.querySelector(SEL.nav)
							var ws = col.querySelector(SEL.workspaces)
							clearPinning(nav ? sidebarRootOf(nav) : null)
							if (nav) nav.style.removeProperty('display')
							if (ws) ws.style.removeProperty('display')
						}
					}

					/* 失配告警（限流按失配锚点名：同锚只 warn 一次，命中恢复即复位；
					 * 不同锚各自报——启动瞬态不得吞掉真失配的锚点名，2026-11-24 真机
					 * 演练返工点：warn-once 全局限流曾把真失配告警吞掉）。 */
					function warnMissing(anchor) {
						teardownDom()
						if (warnedMissing !== anchor) {
							warnedMissing = anchor
							console.warn(
								'fenix-dsh-sidebar-tabs: 侧栏锚点失配（' +
									anchor +
									' 未命中），放弃注入 tab 控件，侧栏保持官方原生形态；官方 UI 升级后请按 README「签名字证与重钉指引」修缝',
							)
						}
					}

					function ensureStyle() {
						if (styleTag) return
						styleTag = document.createElement('style')
						styleTag.dataset.plugin = PLUGIN_ID
						styleTag.dataset.pluginCss = CSS_MARKER
						styleTag.textContent = TABS_CSS
						document.head.appendChild(styleTag)
					}

					function makeTab(value, label, iconSvg) {
						var b = document.createElement('button')
						b.type = 'button'
						b.className = 'fdx-sbt-tab'
						b.dataset.tab = value
						b.setAttribute('role', 'tab')
						b.setAttribute('aria-selected', state === value ? 'true' : 'false')
						var icon = document.createElement('span')
						icon.innerHTML = iconSvg
						var text = document.createElement('span')
						text.textContent = label
						b.appendChild(icon.firstChild)
						b.appendChild(text)
						b.addEventListener('click', function () {
							select(value)
						})
						tabButtons[value] = b
						/* 文案 span 登记进 tabTexts：语言档变化时定点刷新 textContent
						 * （tabbar 只构建一次，重贴靠这里而非重建） */
						tabTexts[value] = text
						return b
					}

					/* —— 宿主语言档（口径移植 fenix-dsh-dashboard-bridge localeFollow：
					 *    dsh-client-locale 快照原值 'zh'|'en' 经白名单归一，宽面防御
					 *    收容 -CN/-US 变体；白名单外/形状漂移一律 undefined——
					 *    缓存维持 last-known-good、词典回退 zh 列 = 既有现状）。 —— */

					/* 宿主语言快照原值 → 'zh'|'en'；白名单外 undefined。 */
					function normalizeHostLocale(value) {
						if (value === 'zh' || value === 'zh-CN') return 'zh'
						if (value === 'en' || value === 'en-US') return 'en'
						return undefined
					}

					/* 当前档词典取值（渲染期调用；未取得宿主语言 = zh 直出现状）。 */
					function tabText(key) {
						return TAB_DICT[key][hostLocale === 'en' ? 1 : 0]
					}

					/* tab 栏文案定点刷新（语言档变化时；tabbar 未建/已拆除则 no-op——
					 * buildTabbar 构建期经 tabText 取当时档，自愈重插复用同节点）。 */
					function refreshTabTexts() {
						if (!tabbar) return
						tabbar.setAttribute('aria-label', tabText('tab.ariaLabel'))
						var funcText = tabTexts[TAB_FUNC]
						var wsText = tabTexts[TAB_WORKSPACE]
						if (funcText) funcText.textContent = tabText('tab.func')
						if (wsText) wsText.textContent = tabText('tab.workspace')
					}

					/* 采纳宿主语言档：白名单外忽略（last-known-good），变化才刷新。 */
					function adoptLocale(raw) {
						var loc = normalizeHostLocale(raw)
						if (loc === undefined || loc === hostLocale) return
						hostLocale = loc
						refreshTabTexts()
					}

					/* 宿主语言跟随装配（localeFollow 极简镜像）：locale 服务 late
					 * provide（dsh-client-locale await __DSH_LOCALE__.read() 之后才
					 * provide，同步读必空）→ 1s 轮询直至就绪；空快照（settings 未回
					 * 同步）继续等；非空非白名单 = 坏值，「宁缺毋错」终局降级不订阅。
					 * 订阅 locale/change 实时刷新（宿主切换语言后 tab 栏即时换档）。
					 * 返回停止函数（停轮询 + 退订）随 dispose 清理。全读在 try/catch：
					 * cordis proxy 对缺失服务属性访问会抛错。 */
					/* 服务闸（2026-11-26 真机实证）：ctx.locale 只对「inject 声明过
					 * locale 的 fiber」放行（未声明属性访问恒抛 cannot get property
					 * "locale" without inject），本插件 apply ctx 不声明（fence 约束：
					 * 静态声明宿主缺服务 = 激活永远 pending）→ 装配经运行时 inject
					 * 子上下文（cc-import lib/client.js 同款形态）：子 fiber 持
					 * ['locale'] 声明，服务就绪后回调触发，属性访问过闸；早于回调的
					 * 原轮询路径保留作无害兜底。 */
					function installLocaleFollow(localeCtx) {
						/* 单轮接入：undefined = 未就绪继续等；true = 已取得；false = 坏值终局降级 */
						function attempt() {
							if (localeCtx === null || localeCtx === undefined) return false // 无 ctx（调用形态漂移防御）：终局降级 zh
							var service
							try {
								service = localeCtx.locale
							} catch (e) {
								return undefined // 服务未注入（cordis proxy 抛错）：等下一轮
							}
							if (service === null || service === undefined || typeof service.getSnapshot !== 'function') {
								return undefined
							}
							var raw
							try {
								var snap = service.getSnapshot()
								raw = snap === null || snap === undefined ? undefined : snap.active
							} catch (e) {
								return undefined // 快照读取抛错（形状漂移/未就绪）：继续等
							}
							if (raw === undefined || raw === null || raw === '') return undefined // 早期空快照：等 settings 回同步
							if (normalizeHostLocale(raw) === undefined) return false // 非空且非白名单：坏值，宁缺毋错
							adoptLocale(raw)
							return true
						}

						function subscribe() {
							if (localeCtx === null || localeCtx === undefined || typeof localeCtx.on !== 'function') return // 订阅面缺席：不跟随实时切换（初始档已生效）
							try {
								var dispose = localeCtx.on('locale/change', function (snapshot) {
									adoptLocale(snapshot === null || snapshot === undefined ? undefined : snapshot.active)
								})
								if (typeof dispose === 'function') unsubLocale = dispose
							} catch (e) {
								/* 订阅不可用：降级（初始档已取，缺实时刷新），无报错 */
							}
						}

						function poll() {
							if (localeStopped || disposed) return
							var result = attempt()
							if (result === undefined) {
								localeTimer = setTimeout(poll, 1000) // 未就绪：1s 后再试
								return
							}
							if (result === true) subscribe() // 仅成功取得初始档才订阅；坏值终局不订阅（宁缺毋错）
						}

						poll()
						return function () {
							localeStopped = true
						}
					}

					function buildTabbar() {
						var bar = document.createElement('div')
						bar.className = 'fdx-sbt-bar'
						bar.dataset.plugin = PLUGIN_ID
						bar.setAttribute('role', 'tablist')
						bar.setAttribute('aria-label', tabText('tab.ariaLabel'))
						tabButtons = {}
						tabTexts = {}
						bar.appendChild(makeTab(TAB_FUNC, tabText('tab.func'), ICON_FUNC))
						bar.appendChild(makeTab(TAB_WORKSPACE, tabText('tab.workspace'), ICON_WORKSPACE))
						return bar
					}

					function select(value) {
						state = value
						persistTab(value)
						scheduleEnsure()
					}

					function syncState(anchors) {
						var rail = isRail(anchors.root)
						if (tabbar) {
							tabbar.dataset.rail = rail ? 'true' : 'false'
							/* tab 活动态与当前 state 对齐（select 与自愈重贴共用此路径） */
							for (var v in tabButtons) {
								var selected = state === v ? 'true' : 'false'
								if (tabButtons[v].getAttribute('aria-selected') !== selected) {
									tabButtons[v].setAttribute('aria-selected', selected)
								}
							}
						}
						if (rail) {
							/* 窄轨：两容器恢复官方现状可见性、钉底 inline 全清
							 * （tab 切换与钉底语义只在展开形态生效） */
							setDisplay(anchors.nav, true)
							setDisplay(anchors.workspaces, true)
							clearPinning(anchors.root)
						} else {
							/* 分区互斥：功能 tab 显 nav（8 项按官方序，apps-add「更多」即
							 * 普通末项）、隐 regionArea；工作区 tab 整体隐藏 nav（含
							 * apps-add「更多」）、显 regionArea；footArea（⋯ More）两 tab
							 * 恒钉列底 */
							setDisplay(anchors.nav, state === TAB_FUNC)
							setDisplay(anchors.workspaces, state !== TAB_FUNC)
							applyFootPin(anchors.root)
						}
					}

					function watchRoot(root) {
						if (watchedRoot === root) return
						if (rootObserver) rootObserver.disconnect()
						rootObserver = new MutationObserver(scheduleEnsure)
						rootObserver.observe(root, { attributes: true, attributeFilter: ['class'] })
						watchedRoot = root
					}

					/* 侧栏根推导：nav 的最近 root 类祖先（rc.1/rc.5 通用——rc.5 起nav
					 * 被包进 scrollRegion/scrollArea 滚动机，nav.parentElement 不再是
					 * 侧栏根而是官方 grid 滚动容器，误用会连锁破坏 tab 栏放置、窄轨
					 * collapsed 监测与 footArea 钉底软锚点）。 */
					function sidebarRootOf(nav) {
						return nav.closest('[class*="root"]') || nav.parentElement
					}

					/* tab 栏放置：侧栏根 flex 列内、nav 的滚动区祖先（scrollRegion）
					 * 之前；rc.1 无滚动区时回退 nav 之前（旧形态）。MUST NOT 插进
					 * scrollArea（官方 grid 滚动容器，见头部说明）。外边距双版本
					 * 自适应：scrollRegion 在（rc.5 滚动机结构）贴 12px 12px -4px
					 * （上补 newSessionRow 失去的下边距、下负 margin 精确抵消
					 * scrollRegion 自带 margin-top:4px）；不在（rc.1，nav 为根列
					 * 直子、旧 controls 自带 margin-bottom:10px）贴 0 12px 8px。
					 * 内联样式每次重贴，幂等。 */
					function placeTabbar(anchors) {
						if (!tabbar) tabbar = buildTabbar()
						var region = anchors.nav.closest('[class*="scrollRegion"]')
						var target = region || anchors.nav
						tabbar.style.margin = region ? '12px 12px -4px' : '0 12px 8px'
						if (tabbar.parentElement !== target.parentElement || tabbar.nextSibling !== target) {
							target.parentElement.insertBefore(tabbar, target)
						}
					}

					/* 廉价早退预检（上次成功维护快照 vs 当前现实）：快照内关键元素全部
					 * 仍连接、tab 栏位置/内联显示态与期望一致时，本轮完整维护必为幂等
					 * 零差异，直接跳过 querySelector/closest/重贴——documentElement 子树
					 * 观察会把官方内容区流式渲染等无关高频变更也唤醒进来（不收敛的
					 * 常驻维护成本，对齐 settings-embed 的窄口径意图；观察面与 microtask
					 * 去抖口径不变）。任一元素失连、窄轨/选择/内联态不一致、软锚 foot
					 * 快照缺席或失连，一律落穿完整维护——自愈零回归。 */
					function maintenanceUpToDate(c) {
						if (c.state !== state) return false /* tab 选择变化：需重贴 aria-selected */
						if (watchedRoot !== c.root) return false /* root 属性观察未跟上：重建 */
						if (!c.col.isConnected || !c.nav.isConnected || !c.ws.isConnected || !c.root.isConnected) return false
						if (!c.root.contains(c.nav) || !c.root.contains(c.ws)) return false
						if (!tabbar || !tabbar.isConnected || !c.root.contains(tabbar)) return false
						if (!styleTag || !styleTag.isConnected) return false
						if (!c.foot || !c.foot.isConnected) return false
						var rail = isRail(c.root)
						if (rail !== c.rail) return false /* 收起翻转：需重贴 dataset.rail/钉底 */
						if (tabbar.dataset.rail !== (rail ? 'true' : 'false')) return false
						if (tabbar.style.margin !== c.margin) return false
						if (tabbar.parentElement !== c.parent || tabbar.nextSibling !== c.next) return false
						/* nav/regionArea 内联显示期望态（窄轨两容器全显；展开态按当前选择互斥） */
						if (c.nav.style.display !== (rail || state === TAB_FUNC ? '' : 'none')) return false
						if (c.ws.style.display !== (rail || state !== TAB_FUNC ? '' : 'none')) return false
						if (c.foot.style.marginTop !== (rail ? '' : 'auto')) return false
						return true
					}

					function ensure() {
						if (disposed || !mounted) return
						if (lastGood && maintenanceUpToDate(lastGood)) return
						var col = document.querySelector(SEL.col)
						if (!col) {
							/* 侧栏列未挂载（应用启动中/无侧栏页面）：静默宽限等待挂载，
							 * 超时（LOAD_GRACE_MS）仍未出现按失配告警——启动瞬态 MUST
							 * NOT 消耗失配限流（真失配的锚点名必须能进日志）。 */
							if (missingColSince === null) {
								missingColSince = Date.now()
								graceTimer = setTimeout(scheduleEnsure, LOAD_GRACE_MS)
								/* 首见缺失：静默起表等待挂载（MUST NOT 落穿到告警——
								 * 落穿即「首次 miss 必告警」，宽限期形同虚设，
								 * 2026-11-24 真机演练返工点） */
								return
							}
							if (Date.now() - missingColSince < LOAD_GRACE_MS) {
								return
							}
							warnMissing('sidebarCol(' + SEL.col + ')')
							return
						}
						missingColSince = null
						if (graceTimer) {
							clearTimeout(graceTimer)
							graceTimer = null
						}
						var nav = col.querySelector(SEL.nav)
						if (!nav) {
							warnMissing('panelList(' + SEL.nav + ')')
							return
						}
						var ws = col.querySelector(SEL.workspaces)
						if (!ws) {
							warnMissing('regionArea(' + SEL.workspaces + ')')
							return
						}
						var root = sidebarRootOf(nav)
						if (!root || !root.contains(ws)) {
							warnMissing('sidebarRoot(nav.closest([class*="root"]))')
							return
						}
						/* 命中恢复：失配限流复位（失配→修复→再失配可再次告警） */
						warnedMissing = null
						var anchors = { col: col, nav: nav, root: root, workspaces: ws }
						watchRoot(anchors.root)
						ensureStyle()
						placeTabbar(anchors)
						syncState(anchors)
						/* 记录快照供后续 burst 的早退预检（软锚 foot 缺席时快照记 null，
						 * 预检遇 null 必落穿完整维护直至 foot 可见） */
						var foot = root.querySelector(SEL.foot)
						lastGood = {
							col: col,
							nav: nav,
							ws: ws,
							root: root,
							foot: foot || null,
							rail: isRail(root),
							state: state,
							margin: tabbar.style.margin,
							parent: tabbar.parentElement,
							next: tabbar.nextSibling,
						}
					}

					/* 官方重渲染（会话增删/布局切换/收起展开）后自愈：结构类变更走
					 * documentElement 子树观察，root class 翻转（collapsed/quietBars）走
					 * root 属性观察；一次 mutation burst 去抖为一次 ensure。
					 * （0.2.0：观察器实例的创建与 observe 移入 activate()——禁用态
					 * 零观察器，treeObserver/rootObserver 声明上移至 var 块。） */

					function scheduleEnsure() {
						if (scheduled || disposed || !mounted) return
						scheduled = true
						queueMicrotask(function () {
							scheduled = false
							ensure()
						})
					}

					/* 语言跟随装配桥（0.1.0 的 apply 顶层 try/inject 体原样提入 activate
					 * 调用链，语义逐字不变）：宿主 inject 缝缺失/调用抛错只降级语言
					 * 跟随（tab 文案回落 zh），不牵连上方 tab 注入主链路（失配零
					 * 异常契约收口；口径对齐 session-advanced-search hostFollow）。
					 * 重入（0.2.0 开关往复）先复位停止旗标与订阅/定时器句柄——重复
					 * 注册的子 fiber disposer 随宿主 dispose 级联清理，量级=切换次数
					 * （design D3 取舍已接受）。 */
					function installLocaleFollowBridge() {
						localeStopped = false
						unsubLocale = null
						localeTimer = null
						try {
							if (ctx !== null && ctx !== undefined && typeof ctx.inject === 'function') {
								ctx.inject(['locale'], function (localeCtx) {
									return installLocaleFollow(localeCtx)
								})
							}
						} catch (e) {
							console.warn(
								'fenix-dsh-sidebar-tabs: 语言跟随 inject 装配失败（' + (e && e.message ? e.message : e) + '），放弃跟随宿主语言，tab 文案降级 zh',
							)
						}
					}

					/* 启用装配（0.2.0 design D3）：0.1.0 的 IIFE 顶层「观察器启动 →
					 * ensure() → 语言跟随」装配体原样提为可重入 activate()——冷启动
					 * 启用态与运行期启用事件共用同一路径，失配回退、15s 宽限、锚点
					 * 限流语义逐字不变。入口复位装配瞬态：缺则禁用事件打断宽限期后再
					 * 激活时，陈旧 missingColSince 时间戳会跳过 15s 宽限直接消耗失配
					 * 限流（违反「启动瞬态不消耗限流」不变量，client.js 487-496 既有
					 * 注释），teardown 后陈旧 lastGood 快照会误判维护已到位跳过重贴。
					 * 已挂载幂等早退（同态重复启用事件无害）。 */
					function activate() {
						if (disposed || mounted) return
						mounted = true
						missingColSince = null
						lastGood = null
						if (graceTimer) {
							clearTimeout(graceTimer)
							graceTimer = null
						}
						/* 禁用期零观察器（禁用启动 MUST NOT 有 MutationObserver 运行）：
						 * 实例只在启用装配时创建；去活 disconnect 后同实例可重观察 */
						if (!treeObserver) treeObserver = new MutationObserver(scheduleEnsure)
						treeObserver.observe(document.documentElement, { childList: true, subtree: true })
						ensure()
						installLocaleFollowBridge()
					}

					/* 禁用卸载（0.2.0 design D3）：与宿主 dispose 同源 teardown（树/根
					 * 观察器断开、locale/grace 定时器清理、teardownDom、styleTag 摘除）
					 * 但不置永久 disposed、不移除联动监听——再次启用可重新 activate()。
					 * teardownDom 保证两容器内联 display 与 footArea 钉底 margin-top
					 * 清空（官方默认布局零残留）；watchedRoot 复位使重挂载重新 watch
					 * 官方根。已卸载幂等早退（同态重复禁用事件无害）。 */
					function deactivate() {
						if (disposed || !mounted) return
						mounted = false
						localeStopped = true
						if (localeTimer) {
							clearTimeout(localeTimer)
							localeTimer = null
						}
						if (unsubLocale) {
							unsubLocale()
							unsubLocale = null
						}
						if (treeObserver) treeObserver.disconnect()
						if (rootObserver) rootObserver.disconnect()
						watchedRoot = null
						if (graceTimer) {
							clearTimeout(graceTimer)
							graceTimer = null
						}
						teardownDom()
						if (styleTag && styleTag.parentNode) styleTag.remove()
						styleTag = null
						tabbar = null
					}

					/* 联动事件状态机（0.2.0 design D3/D4）：detail.enabled === true 且
					 * 未挂载 → activate()（此刻锚点失配走既有零注入回退：静默宽限/
					 * 按锚点名限流 warn，不抛错）；=== false 且已挂载 → deactivate()；
					 * 同态重复事件幂等忽略；detail 形状漂移（缺 detail / enabled 非布尔）
					 * 不动作。handler 全 try/catch：联动链路任何异常 MUST NOT 冒泡为
					 * 未处理异常（开关切换永不产生页面报错；状态机异常卡死时刷新仍
					 * 按持久化门控恢复）。 */
					function handleGateEvent(event) {
						try {
							var detail = event && event.detail
							if (!detail || typeof detail.enabled !== 'boolean') return
							if (detail.enabled === true) {
								if (!mounted) activate()
							} else if (mounted) {
								deactivate()
							}
						} catch (e) {
							/* 联动异常不外抛 */
						}
					}

					/* 联动监听装配期即挂（design D4：早于任何 DOM 等待，门控读取同步
					 * 完成）。禁用启动态为轻常驻（零注入零观察器，仅此一 window
					 * 监听器），宿主 dispose 时摘除。 */
					window.addEventListener(SIDEBAR_TABS_EVENT, handleGateEvent)

					/* 在场公告：apply 装配入口即公告一次，先于门控分支——门控禁用态
					 * （下方 if (enabled) 不成立，零注入轻常驻）MUST 仍公告：chat-polish
					 * 联动行是重新启用的唯一入口，禁用态不公告将死锁 */
					announcePresence(true)

					/* 冷启动：门控启用走与运行期启用事件同源的 activate()；禁用态零
					 * 注入（无观察器/无 style/无 tab 栏/无任何 localStorage 写入，
					 * 侧栏与未装本插件一致），仅留联动监听等待运行期启用事件 */
					if (enabled) activate()

					return function dispose() {
						/* 宿主卸载 = 永久全清（0.2.0：在既有全清之上额外摘除联动监听器） */
						disposed = true
						try {
							window.removeEventListener(SIDEBAR_TABS_EVENT, handleGateEvent)
						} catch (e) {
							/* 摘除路径防御：disposed 后 handler 仍幂等早退，无泄漏风险 */
						}
						announcePresence(false) /* 撤销随宿主 dispose / HMR 换代收敛；运行期 deactivate()（门控事件关）不撤销 */
						deactivate()
					}
				},
			}
		},
	})
})()
