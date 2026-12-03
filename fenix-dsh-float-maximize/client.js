/**
 * fenix-dsh-float-maximize — dsh web 右侧栏浮窗标题栏最大化/还原按钮。
 *
 * 问题:文件右键「在悬浮窗打开」等入口打开的浮动面板,标题栏右上角只有
 * 「侧边栏」(收回停靠,data-dockkit-float-dock)与「关闭」(data-dockkit-float-close)
 * 两个按钮,调整大小只能拖拽边缘,大屏上无法一键铺满视口。
 *
 * 机制(design D1/D2/D3):
 *   - DOM 缝注入:MutationObserver 跟随浮窗创建销毁;锚定浮窗头部既有
 *     「侧边栏」按钮,cloneNode(true) 深拷贝后替换图标与提示,插入其左侧——
 *     类名/主题变量/悬停态/深浅色与既有按钮逐字节一致,dsh 升级改样式时
 *     克隆自动跟随。
 *   - 最大化/还原走 dockkit 既有 store 动作:注入前沿 React fiber 校验可取
 *     得 intents.resizeFloat,取不到不注入(宁缺毋滥)。fiber 契约(0.2.x
 *     dist 实证,2026-12-03 验证轮 judge/admin 双取证):宿主
 *     r$({paneId,tab,labels,intents,...}) 渲染 <header data-dockkit-float-grip>
 *     时 intents/paneId 不进 DOM props(header 的 __reactProps$ 仅
 *     className、data 属性、onPointerDown、children,外层 div[data-dockkit-float]
 *     同样无 intents),只挂在该组件 fiber 的 memoizedProps——即 header 元素
 *     fiber 的 .return(depth=1)。故从 __reactFiber$ 起沿 .return 有界上行,
 *     严格校验(resizeFloat 函数 + paneId 与 data-dockkit-float 一致,近者
 *     优先)后取 BoundActions。点击经 intents.resizeFloat(paneId, rect) 下发
 *     矩形——与宿主拖拽/缩放手势同一通道,操作自然进入宿主布局历史
 *     与 localStorage 持久化(dsh.sidebar-right.v1.<sessionId>,插件不写)。
 *   - 还原矩形持久化在插件自有键 dsh.float-maximize.v1.<sessionId>
 *     (byPane: { [paneId]: { rect, maximizedAt } }),绝不写宿主布局键。
 *   - 最大化判定 = 插件键存在记录 且 kit 当前矩形 ≈ 铺满矩形(epsilon 内;
 *     topSlack 吸收 Windows 标题栏模式的 --dsh-dockkit-float-top 钳制)。
 *     用户在最大化后手动拖动/缩放(kit 矩形偏离铺满超 epsilon)视为接管,
 *     丢弃记录、按钮回到最大化形态。
 *   - 单实例互斥:内存 maximizedRef 记「当前最大化 pane」;最大化 B 前先
 *     还原 A(按 A 记录的矩形)。viewport resize 时最大化浮窗跟随铺满。
 *   - 清理(延迟处置 + 触发时复核,2026-12-03 验证第 4 轮实证设计):扫描按
 *     「可见浮窗普查(census)」判定失联——被跟踪浮窗不在普查中(元素断连、
 *     dock-back 变身隐藏 cell、或被宿主隐藏)即调度延迟处置(700ms);定时器
 *     触发时复核三个反证再落盘:pane 已重新在场(元素重建/瞬态)→ 取消;
 *     会话容器已断连(页面拆连/会话侧栏卸载)→ 取消(记录留给刷新恢复);
 *     pagehide 后 → 取消(卸载竞态)。三者皆否 = 容器在场而浮窗真消失
 *     (收回停靠/关闭)→ 删记录。延迟是刚性的:reload 拆页时定时器随页面
 *     死亡,记录天然幸存;真收回时 700ms 后必清,dock-back 后 UI 静默
 *     (无后续 mutation 触发 scan)也必清——修复实证缺陷:旧实现依赖
 *     「后续 mutation 触发的下一次 scan 才清理」,dock-back 后静默 UI 下
 *     记录永久滞留(真机实证),刷新恢复与收回清理契约被同族竞态破坏。
 *   - 接管判定同宽限:扫描期「记录在而矩形偏离铺满」(用户手动拖动/缩放,
 *     或刷新重挂瞬态未及应用持久化矩形)只调度延迟复核,触发时矩形已回
 *     铺满 → 保留记录(刷新重挂瞬态),仍偏离 → 确认接管、删记录。
 *   - 刷新后:dsh 按自身持久化布局把浮窗以铺满矩形恢复,插件扫描命中
 *     「记录存在 + 当前矩形 ≈ 铺满」→ 按钮呈还原形态,可正常还原。
 *
 * DOM 锚点(0.2.x 前端 bundle 实证,均为宿主自有 data 属性,无类名依赖):
 *   - 浮窗元素(可见浮层,唯一含 grip 头部):[data-dockkit-float="<paneId>"]
 *     且内部含 header[data-dockkit-float-grip]
 *   - 会话容器:[data-sidebar-right-session="<sessionId>"]
 *   - 既有按钮:button[data-dockkit-float-dock](侧边栏/收回)、
 *     button[data-dockkit-float-close](关闭)
 *   坐标空间:浮窗元素 position:fixed(样式经 --dsh-dockkit-float-x/y/width/
 *   height 注入),FloatRect 即视口坐标系,铺满矩形 = {0,0,innerWidth,innerHeight}
 *   (宿主自身的钳制规则保持生效,插件不越界)。
 *
 * 降级:锚定失败(dsh 升级改版找不到既有按钮)或 fiber 上取不到 resizeFloat
 * → 仅该浮窗不注入 + 一条诊断日志(全局只记一次),页面无任何残留/可见异常,
 * 后续浮窗继续尝试——不做全局永久停机(2026-12-03 验证轮实证:首浮窗缝失配
 * 即全局停机会把单点失配放大成整插件 dead-on-arrival)。
 *
 * 纯逻辑(fillRect/isViewportFilling/planMaximizeClick/decideFloatState/
 * dropRecord/encode/decodeRecords)挂 globalThis.__fenixFloatMaximizeLogic,
 * tests/maximize-logic.test.mjs 在 Node 直跑。
 */
(function () {
	'use strict'

	/* ────────────────────────── 纯逻辑(无 DOM 依赖) ────────────────────────── */

	/** 矩形相等判定 epsilon(px):吸收亚像素取整与宿主钳制的边缘误差。 */
	var EPS_PX = 4

	/**
	 * readIntents 沿 fiber.return 上行的深度上限。depth=1 即宿主 r$ 浮窗
	 * pane 组件(0.2.x dist 实证契约);上限只作防御(链异常拉长/环引用时
	 * 有界终止),严格形状校验保证命中者必为 intents 携带者。
	 */
	var FIBER_WALK_MAX_DEPTH = 6

	/** 铺满视口矩形(视口坐标系,与浮窗 position:fixed 一致)。 */
	function fillRect(viewport) {
		return { x: 0, y: 0, width: viewport.width, height: viewport.height }
	}

	/**
	 * 最大化判定:矩形是否(近似)铺满视口。
	 * @param rect 待判定矩形 {x,y,width,height}
	 * @param viewport {width,height}
	 * @param options {eps?, topSlack?} topSlack 吸收 Windows 标题栏模式宿主把
	 *   top 钳到 --dsh-dockkit-float-top 的偏移(铺满矩形 y=0 被钳到 topSlack)。
	 */
	function isViewportFilling(rect, viewport, options) {
		var eps = options && Number.isFinite(options.eps) ? options.eps : EPS_PX
		var topSlack = options && Number.isFinite(options.topSlack) && options.topSlack > 0 ? options.topSlack : 0
		if (!rect || !viewport) return false
		return (
			Number.isFinite(rect.x) && Number.isFinite(rect.y) &&
			Number.isFinite(rect.width) && Number.isFinite(rect.height) &&
			rect.width >= viewport.width - eps &&
			rect.height >= viewport.height - eps &&
			rect.x <= eps &&
			rect.y <= topSlack + eps
		)
	}

	/**
	 * 最大化按钮点击决策。
	 * @param input {record, currentRect, viewport, topSlack}
	 *   record: 插件键中该 pane 的现有记录({rect,maximizedAt})或 null
	 * @returns {action:'restore'|'maximize', preMaxRect}
	 *   restore: 当前处于最大化态 → 还原到 record.rect(preMaxRect 携带它)
	 *   maximize: 进入最大化 → 先记录 preMaxRect(当前矩形)再下发铺满
	 */
	function planMaximizeClick(input) {
		var record = input.record
		var filling = record !== null && record !== undefined &&
			isViewportFilling(input.currentRect, input.viewport, { topSlack: input.topSlack })
		if (filling) return { action: 'restore', preMaxRect: record.rect }
		return { action: 'maximize', preMaxRect: input.currentRect }
	}

	/**
	 * 扫描期状态判定(注入后每次同步调用)。
	 * @returns {state:'idle'|'maximized', record}
	 *   idle: 无记录(呈最大化按钮)或接管(记录被丢弃,呈最大化按钮)
	 *   maximized: 记录存在且当前矩形 ≈ 铺满(呈还原按钮)
	 */
	function decideFloatState(input) {
		var record = input.record
		if (record === null || record === undefined) return { state: 'idle', record: null }
		if (isViewportFilling(input.currentRect, input.viewport, { topSlack: input.topSlack })) {
			return { state: 'maximized', record: record }
		}
		/* 记录存在但 kit 矩形偏离铺满 → 用户接管(手动拖动/缩放),丢弃记录 */
		return { state: 'idle', record: null }
	}

	/**
	 * 互斥决策:最大化 target 前是否需要先还原其它浮窗。
	 * @returns 需要先还原时返回 true(target 已是最大化者时返回 false)。
	 */
	function planMutualRestore(maximizedRef, sessionId, paneId) {
		if (!maximizedRef) return false
		return maximizedRef.sessionId !== sessionId || maximizedRef.paneId !== paneId
	}

	/**
	 * 处置期丢弃复核(纯逻辑):延迟处置定时器触发时的最终裁决。
	 * @param input {paneVisible, sessionAlive, unloading}
	 *   paneVisible: 触发时该 (sessionId,paneId) 仍是可见浮窗(元素重建/普查瞬态)
	 *   sessionAlive: 该会话容器([data-sidebar-right-session])仍连在文档中
	 *   unloading: 页面正在卸载(pagehide 之后)
	 * @returns {drop: boolean} 是否落盘删除该 pane 的还原记录。
	 *   卸载中/pane 重新在场/会话容器已断连(页面拆连或会话侧栏整体卸载,
	 *   浮窗将由宿主持久化布局恢复)三者任一 → 保留记录,把竞态窗内的误判
	 *   (拆页、重建、瞬态隐藏)挡在落盘之前;其余即「容器在场而浮窗真消失」
	 *   = 收回停靠/关闭 → drop。
	 */
	function planDisposeDrop(input) {
		if (input.unloading) return { drop: false }
		if (input.paneVisible) return { drop: false }
		if (!input.sessionAlive) return { drop: false }
		return { drop: true }
	}

	/**
	 * 接管丢弃复核(纯逻辑):扫描期「记录在而矩形偏离铺满」的延迟裁决。
	 * @param input {nowFilling} 触发时矩形是否已回到铺满。
	 * @returns {drop: boolean} nowFilling(刷新重挂瞬态已收敛)→ 保留;
	 *   仍偏离(用户接管:手动拖动/缩放,偏离持续超宽限)→ 丢弃。
	 */
	function planTakeOverDrop(input) {
		return { drop: !input.nowFilling }
	}

	/**
	 * 记录清理:从 byPane 映射中删除指定 pane 的记录(浮窗收回/关闭时)。
	 * @returns 新映射(无该记录时返回原引用,调用方可据此跳过写盘)。
	 */
	function dropRecord(byPane, paneId) {
		if (!byPane || !(paneId in byPane)) return byPane
		var next = {}
		for (var key in byPane) if (key !== paneId) next[key] = byPane[key]
		return next
	}

	/** 记录映射 → 持久化 JSON(形状恒定,便于排障与迁移)。 */
	function encodeRecords(byPane) {
		return JSON.stringify({ version: 1, byPane: byPane })
	}

	/** 持久化 JSON → 记录映射(损坏/形状漂移一律返回空映射,自愈)。 */
	function decodeRecords(raw) {
		var out = {}
		if (typeof raw !== 'string') return out
		try {
			var parsed = JSON.parse(raw)
			var byPane = parsed && typeof parsed === 'object' ? parsed.byPane : null
			if (!byPane || typeof byPane !== 'object') return out
			for (var paneId in byPane) {
				var rec = byPane[paneId]
				var rect = rec && typeof rec === 'object' ? rec.rect : null
				if (
					rect && typeof rect === 'object' &&
					Number.isFinite(rect.x) && Number.isFinite(rect.y) &&
					Number.isFinite(rect.width) && rect.width > 0 &&
					Number.isFinite(rect.height) && rect.height > 0
				) {
					out[paneId] = {
						rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
						maximizedAt: rec && Number.isFinite(rec.maximizedAt) ? rec.maximizedAt : 0
					}
				}
			}
			return out
		} catch (_invalidJson) {
			return out
		}
	}

	/* 纯逻辑导出(Node 直跑测试入口);随后浏览器装载段再挂 DOM 逻辑。 */
	if (typeof globalThis !== 'undefined') {
		globalThis.__fenixFloatMaximizeLogic = {
			EPS_PX: EPS_PX,
			FIBER_WALK_MAX_DEPTH: FIBER_WALK_MAX_DEPTH,
			fillRect: fillRect,
			isViewportFilling: isViewportFilling,
			planMaximizeClick: planMaximizeClick,
			decideFloatState: decideFloatState,
			planMutualRestore: planMutualRestore,
			planDisposeDrop: planDisposeDrop,
			planTakeOverDrop: planTakeOverDrop,
			dropRecord: dropRecord,
			encodeRecords: encodeRecords,
			decodeRecords: decodeRecords,
			readIntentsFromFiber: readIntentsFromFiber,
			readIntents: readIntents
		}
	}

	/* ────────────────────────── fiber 锚定(纯对象操作,Node 可测) ────────────────────────── */

	/**
	 * 沿 React fiber 有界上行取浮窗 pane 组件的 BoundActions(含 resizeFloat)。
	 *
	 * 宿主契约(0.2.x dist 实证,2026-12-03 验证轮 judge/admin 双取证):
	 * r$({paneId,tab,labels,intents,...}) 渲染 grip header 时 intents/paneId
	 * 不进 DOM props,只挂在该组件 fiber 的 memoizedProps——即 header 元素
	 * fiber 的 .return(depth=1)。对命中 props 严格校验形状(resizeFloat 函数
	 * + paneId 字符串且与 data-dockkit-float 属性一致),近者优先,杜绝把
	 * 其它层级的同名结构或邻近浮窗的 intents 误配给本浮窗。
	 *
	 * @param fiber 起点 fiber(元素自身;depth=0 即 DOM props,合法地无 intents,
	 *   校验不过自然继续上行)
	 * @param expectedPaneId 期望 paneId(取自 data-dockkit-float 属性;缺省时
	 *   仅做形状校验)
	 * @returns intents 或 undefined(链断/超限/形状不符)。
	 */
	function readIntentsFromFiber(fiber, expectedPaneId) {
		var depth = 0
		while (fiber && depth <= FIBER_WALK_MAX_DEPTH) {
			var props = fiber.memoizedProps
			if (props && typeof props === 'object') {
				var intents = props.intents
				if (
					intents && typeof intents.resizeFloat === 'function' &&
					typeof props.paneId === 'string' &&
					(expectedPaneId === undefined || props.paneId === expectedPaneId)
				) return intents
			}
			fiber = fiber.return
			depth++
		}
		return undefined
	}

	/**
	 * 沿 React fiber 取浮窗头部的 BoundActions(含 resizeFloat)。
	 * 从 headerEl 的 __reactFiber$ 起沿 .return 上行——header 自身
	 * __reactProps$ 无 intents(旧实现即栽在直读 __reactProps$:首浮窗即判
	 * 失配、retireOnce 全局停机,最大化按钮永不注入,2026-12-03 验证轮实证)。
	 * @param headerEl grip header 元素
	 * @param expectedPaneId 期望 paneId(data-dockkit-float 属性值)
	 * @returns intents 或 undefined(无 fiber key/形状漂移/无 resizeFloat)。
	 */
	function readIntents(headerEl, expectedPaneId) {
		try {
			if (!headerEl || typeof headerEl !== 'object') return undefined
			var keys = Object.keys(headerEl)
			for (var i = 0; i < keys.length; i++) {
				if (keys[i].indexOf('__reactFiber$') !== 0) continue
				var intents = readIntentsFromFiber(headerEl[keys[i]], expectedPaneId)
				if (intents) return intents
			}
		} catch (_fiberUnavailable) { /* 保持 undefined */ }
		return undefined
	}

	/* ────────────────────────── 浏览器 DOM 缝(仅浏览器装载) ────────────────────────── */

	if (typeof window === 'undefined' || !window.__ModuleLoader__) return

	var PLUGIN_ID = 'fenix-dsh-float-maximize'
	var STORAGE_PREFIX = 'dsh.float-maximize.v1.'
	var BTN_ATTR = 'data-fenix-float-maximize'

	/* 两态图标(描边风格,对齐宿主图标的 stroke 语义;克隆的 svg 保留其类名)。 */
	var ICON_MAXIMIZE = '<rect x="4.5" y="4.5" width="15" height="15" rx="1.5"/>'
	var ICON_RESTORE =
		'<rect x="4.5" y="8.5" width="11" height="11" rx="1.5"/>' +
		'<path d="M8.5 8.5V6A1.5 1.5 0 0 1 10 4.5h8A1.5 1.5 0 0 1 19.5 6v8a1.5 1.5 0 0 1-1.5 1.5h-2.5"/>'

	var scheduled = false
	/** 诊断日志已输出(全局一次,不刷屏)。 */
	var diagnosed = false
	/**
	 * 延迟处置宽限(ms):失联浮窗的记录丢弃前等待期。下界=盖过刷新重挂的
	 * 瞬态(拆连→重建在一帧内,负载下可能拉长到数百 ms);上界=远小于
	 * dock-back 后经右键菜单重开浮窗的最短人手路径(≥3s),保证收回清理
	 * 在重开前必然落盘。
	 */
	var DISPOSE_GRACE_MS = 700
	/** 页面正在卸载(pagehide 后置位;bfcache 恢复时复位)。卸载竞态期禁止落盘删除。 */
	var unloading = false
	/** 当前最大化浮窗 {sessionId, paneId, rect, intents}(互斥与 resize 跟随锚点)。 */
	var maximizedRef = null
	/** section 元素 → 跟踪项。 */
	var tracked = new Map()
	var removalObserver = null

	/**
	 * 缝失配诊断:全局只记一次。仅该浮窗不注入,后续浮窗继续尝试——
	 * 不做全局永久停机(见文件头「降级」段)。
	 */
	function diagnoseOnce(reason) {
		if (diagnosed) return
		diagnosed = true
		try {
			console.warn('[' + PLUGIN_ID + '] ' + reason)
		} catch (_consoleUnavailable) { /* 静默 */ }
	}

	function storageKey(sessionId) {
		return STORAGE_PREFIX + sessionId
	}

	function loadRecords(sessionId) {
		try {
			var raw = window.localStorage.getItem(storageKey(sessionId))
			return raw === null ? {} : decodeRecords(raw)
		} catch (_storageUnavailable) {
			return {}
		}
	}

	function saveRecords(sessionId, byPane) {
		try {
			var empty = true
			for (var _k in byPane) { empty = false; break }
			if (empty) window.localStorage.removeItem(storageKey(sessionId))
			else window.localStorage.setItem(storageKey(sessionId), encodeRecords(byPane))
		} catch (_storageWriteFailed) { /* 配额/隐私模式:最大化仍当轮生效,仅不持久 */ }
	}

	/** 测量浮窗当前矩形(position:fixed → 视口坐标系,含宿主钳制后的实际形态)。 */
	function measureRect(sectionEl) {
		var rect = sectionEl.getBoundingClientRect()
		return { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
	}

	/** Windows 标题栏模式的宿主钳制偏移(--dsh-dockkit-float-top),非该模式为 0。 */
	function topSlackOf(sectionEl) {
		try {
			var value = window.getComputedStyle(sectionEl).getPropertyValue('--dsh-dockkit-float-top')
			var parsed = parseFloat(value)
			return Number.isFinite(parsed) && parsed > 0 ? parsed : 0
		} catch (_styleUnavailable) {
			return 0
		}
	}

	function viewportNow() {
		return { width: window.innerWidth, height: window.innerHeight }
	}

	function findFloatSection(sessionId, paneId) {
		try {
			return document.querySelector(
				'[data-sidebar-right-session="' + cssEscape(sessionId) + '"] [data-dockkit-float="' + cssEscape(paneId) + '"]'
			)
		} catch (_selectorFailed) {
			return null
		}
	}

	function findSessionContainer(sessionId) {
		try {
			return document.querySelector('[data-sidebar-right-session="' + cssEscape(sessionId) + '"]')
		} catch (_selectorFailed) {
			return null
		}
	}

	/** 可见浮层判定(FloatLayer 产物:有 grip 头部、未被 hidden/aria-hidden 隐藏)。 */
	function isVisibleFloat(sectionEl) {
		return !!sectionEl.querySelector('header[data-dockkit-float-grip]') &&
			!sectionEl.closest('[hidden],[aria-hidden="true"]')
	}

	/** 查该 (sessionId,paneId) 当前的可见浮窗 section;不存在/不可见返回 null。 */
	function visibleFloatSection(sessionId, paneId) {
		var section = findFloatSection(sessionId, paneId)
		return section && isVisibleFloat(section) ? section : null
	}

	function cssEscape(value) {
		return (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') ? CSS.escape(value) : String(value).replace(/"/g, '\\"')
	}

	/** 下发矩形(dockkit resizeFloat store 动作;与宿主缩放手势同一通道)。 */
	function dispatchResize(intents, paneId, rect) {
		try {
			intents.resizeFloat(paneId, rect)
		} catch (error) {
			try {
				console.warn('[' + PLUGIN_ID + '] resizeFloat 下发失败(pane ' + String(paneId) + '):' + String(error))
			} catch (_consoleUnavailable) { /* 静默 */ }
		}
	}

	function setIcon(button, state) {
		var svg = button.tagName === 'svg' ? button : button.querySelector('svg')
		if (!svg) return
		var path = state === 'restore' ? ICON_RESTORE : ICON_MAXIMIZE
		svg.setAttribute('viewBox', '0 0 24 24')
		svg.innerHTML =
			'<g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' +
			path +
			'</g>'
	}

	function setButtonState(button, state) {
		var maximized = state === 'maximized'
		button.setAttribute(BTN_ATTR, maximized ? 'restore' : 'maximize')
		button.setAttribute('aria-label', maximized ? '还原' : '最大化')
		button.setAttribute('title', maximized ? '还原' : '最大化')
		setIcon(button, maximized ? 'restore' : 'maximize')
	}

	/**
	 * 注入最大化按钮:深拷贝「侧边栏」按钮(类名/主题/悬停态逐字节一致),
	 * 换最大化图标与提示,插入其左侧。注入前先校验 fiber 可取得 resizeFloat。
	 * @returns 注入的按钮,或 null(锚点缺失/fiber 不符,不注入)。
	 */
	function ensureButton(sectionEl, sessionId, paneId) {
		var header = sectionEl.querySelector('header[data-dockkit-float-grip]')
		var dockBtn = header ? header.querySelector('button[data-dockkit-float-dock]') : null
		if (!header || !dockBtn) return null
		var intents = readIntents(header, paneId)
		if (!intents) {
			diagnoseOnce('浮窗头部 React fiber 上取不到含 resizeFloat 的 BoundActions(dockkit 内部结构变更?),本浮窗不注入')
			return null
		}
		var existing = header.querySelector('[' + BTN_ATTR + ']')
		if (existing) return existing
		var button = dockBtn.cloneNode(true)
		button.removeAttribute('data-dockkit-float-dock')
		/* React 受控属性清干净:克隆体归插件管,宿主更新不会误触 */
		if (button.tagName === 'BUTTON') button.type = 'button'
		setButtonState(button, 'idle')
		button.addEventListener('pointerdown', function (event) { event.stopPropagation() })
		button.addEventListener('click', function (event) {
			event.stopPropagation()
			onMaximizeClick(sectionEl, sessionId, paneId, button)
		})
		dockBtn.parentNode.insertBefore(button, dockBtn)
		return button
	}

	function clearMaximizedRef(sessionId, paneId) {
		if (maximizedRef && maximizedRef.sessionId === sessionId && maximizedRef.paneId === paneId) maximizedRef = null
	}

	/** 还原互斥锚点指向的浮窗(按其记录矩形;DOM 查找优先,失联退回捕获的 intents)。 */
	function restoreMaximized(ref) {
		var byPane = loadRecords(ref.sessionId)
		var next = dropRecord(byPane, ref.paneId)
		if (next !== byPane) saveRecords(ref.sessionId, next)
		var section = findFloatSection(ref.sessionId, ref.paneId)
		var intents = null
		if (section) {
			var header = section.querySelector('header[data-dockkit-float-grip]')
			if (header) intents = readIntents(header, ref.paneId)
		}
		if (!intents && ref.intents) intents = ref.intents
		if (intents) dispatchResize(intents, ref.paneId, ref.rect)
		maximizedRef = null
	}

	function onMaximizeClick(sectionEl, sessionId, paneId, button) {
		var header = sectionEl.querySelector('header[data-dockkit-float-grip]')
		var intents = header ? readIntents(header, paneId) : undefined
		if (!intents) {
			diagnoseOnce('点击时浮窗头部 fiber 不可达(intents/resizeFloat 缺失),本次点击不动作')
			return
		}
		var viewport = viewportNow()
		var byPane = loadRecords(sessionId)
		var record = Object.prototype.hasOwnProperty.call(byPane, paneId) ? byPane[paneId] : null
		var plan = planMaximizeClick({
			record: record,
			currentRect: measureRect(sectionEl),
			viewport: viewport,
			topSlack: topSlackOf(sectionEl)
		})
		if (plan.action === 'restore') {
			/* 先落记录再下发:style 变更观察器回读时记录已不在,零回环 */
			var restored = dropRecord(byPane, paneId)
			if (restored !== byPane) saveRecords(sessionId, restored)
			clearMaximizedRef(sessionId, paneId)
			setButtonState(button, 'idle')
			dispatchResize(intents, paneId, plan.preMaxRect)
			return
		}
		/* 单实例互斥:最大化 B 前先还原 A */
		if (planMutualRestore(maximizedRef, sessionId, paneId)) restoreMaximized(maximizedRef)
		byPane[paneId] = { rect: plan.preMaxRect, maximizedAt: Date.now() }
		saveRecords(sessionId, byPane)
		maximizedRef = { sessionId: sessionId, paneId: paneId, rect: plan.preMaxRect, intents: intents }
		setButtonState(button, 'maximized')
		dispatchResize(intents, paneId, fillRect(viewport))
	}

	/** 注入后每次同步:按「记录 + 当前矩形」刷新按钮形态,接管时丢弃记录。 */
	function syncState(sectionEl, entry) {
		/* React 重渲染可能移除插件注入的外来按钮:失联即重注入(ensureButton
		   幂等——先查 header 内已有注入钮再克隆,零重复)。 */
		if (!entry.button || !entry.button.isConnected) {
			entry.button = ensureButton(sectionEl, entry.sessionId, entry.paneId)
			if (!entry.button) return
		}
		var byPane = loadRecords(entry.sessionId)
		var has = Object.prototype.hasOwnProperty.call(byPane, entry.paneId)
		var record = has ? byPane[entry.paneId] : null
		var decision = decideFloatState({
			record: record,
			currentRect: measureRect(sectionEl),
			viewport: viewportNow(),
			topSlack: topSlackOf(sectionEl)
		})
		if (record !== null && decision.record === null) {
			/* 疑似用户接管(或刷新重挂瞬态):延迟复核再落盘——700ms 后矩形
			   已回铺满 = 重挂瞬态收敛,保留记录;仍偏离 = 确认接管,丢弃。 */
			scheduleTakeOverDrop(entry)
		}
		if (decision.state === 'maximized') {
			/* intents 沿用注入期捕获的引用(store 动作闭包与重渲染无关) */
			maximizedRef = {
				sessionId: entry.sessionId,
				paneId: entry.paneId,
				rect: decision.record.rect,
				intents: entry.intents || undefined
			}
		} else {
			clearMaximizedRef(entry.sessionId, entry.paneId)
		}
		if (entry.button) setButtonState(entry.button, decision.state)
	}

	/**
	 * 失联处置:断观察器、移出跟踪表、清互斥锚点;记录删除走延迟复核
	 * (planDisposeDrop)——同步删除会把三类竞态误判落盘:reload 拆页
	 * (定时器随页面死亡,记录天然幸存)、浮窗元素重建(触发时 pane 重新
	 * 在场,取消)、会话侧栏整体卸载(容器断连,保留给宿主布局恢复)。
	 * 收回停靠/关闭 = 容器在场而浮窗真消失,宽限期后必然落盘——不依赖
	 * 「后续 mutation 再触发一次 scan」(真机实证:dock-back 后静默 UI 下
	 * 旧实现的清理永不运行,还原记录永久滞留)。
	 */
	function detachTracked(sectionEl, entry) {
		try { entry.attrObserver.disconnect() } catch (_alreadyDisconnected) { /* 忽略 */ }
		tracked.delete(sectionEl)
		clearMaximizedRef(entry.sessionId, entry.paneId)
		if (entry.disposeTimer) { window.clearTimeout(entry.disposeTimer) }
		entry.disposeTimer = window.setTimeout(function () {
			entry.disposeTimer = null
			var container = findSessionContainer(entry.sessionId)
			var decision = planDisposeDrop({
				paneVisible: !!visibleFloatSection(entry.sessionId, entry.paneId),
				sessionAlive: !!(container && container.isConnected),
				unloading: unloading
			})
			if (!decision.drop) return
			var byPane = loadRecords(entry.sessionId)
			var next = dropRecord(byPane, entry.paneId)
			if (next !== byPane) saveRecords(entry.sessionId, next)
		}, DISPOSE_GRACE_MS)
	}

	/** 接管宽限复核:触发时重测矩形,已回铺满即保留记录(见 planTakeOverDrop)。 */
	function scheduleTakeOverDrop(entry) {
		if (entry.takeOverTimer) { window.clearTimeout(entry.takeOverTimer) }
		entry.takeOverTimer = window.setTimeout(function () {
			entry.takeOverTimer = null
			if (unloading) return
			var section = visibleFloatSection(entry.sessionId, entry.paneId)
			if (!section) return /* 已失联:交由 detachTracked 的处置复核 */
			var byPane = loadRecords(entry.sessionId)
			if (!Object.prototype.hasOwnProperty.call(byPane, entry.paneId)) return
			var decision = planTakeOverDrop({
				nowFilling: isViewportFilling(measureRect(section), viewportNow(), { topSlack: topSlackOf(section) })
			})
			if (!decision.drop) return
			var next = dropRecord(byPane, entry.paneId)
			if (next !== byPane) saveRecords(entry.sessionId, next)
		}, DISPOSE_GRACE_MS)
	}

	function ensureTracked(sectionEl, sessionId, paneId) {
		var entry = tracked.get(sectionEl)
		if (entry && entry.paneId === paneId) {
			syncState(sectionEl, entry)
			return
		}
		if (entry) detachTracked(sectionEl, entry)
		var button = ensureButton(sectionEl, sessionId, paneId)
		var header = sectionEl.querySelector('header[data-dockkit-float-grip]')
		var intents = header ? readIntents(header, paneId) : undefined
		var attrObserver = new MutationObserver(function () { scheduleScan() })
		attrObserver.observe(sectionEl, { attributes: true, attributeFilter: ['style', 'data-dockkit-float'] })
		entry = { sessionId: sessionId, paneId: paneId, button: button, intents: intents, attrObserver: attrObserver }
		tracked.set(sectionEl, entry)
		syncState(sectionEl, entry)
	}

	/** 全量扫描:按可见浮窗普查(census)跟踪与处置失联。rAF 合并 DOM 变更。 */
	function scan() {
		var containers
		try {
			containers = document.querySelectorAll('[data-sidebar-right-session]')
		} catch (_selectorFailed) {
			return
		}
		var seen = new Set()
		for (var i = 0; i < containers.length; i++) {
			var container = containers[i]
			var sessionId = container.getAttribute('data-sidebar-right-session')
			if (!sessionId) continue
			var floats = container.querySelectorAll('[data-dockkit-float]')
			for (var j = 0; j < floats.length; j++) {
				var section = floats[j]
				/* 仅跟踪可见浮层(FloatLayer 产物,唯一含 grip 头部);
				   TabCell 的保留 cell(hidden/无头部)不跟踪 */
				if (!isVisibleFloat(section)) continue
				var paneId = section.getAttribute('data-dockkit-float')
				if (!paneId) continue
				seen.add(section)
				ensureTracked(section, sessionId, paneId)
			}
		}
		/* 处置:被跟踪浮窗不在普查中(元素断连=收回停靠/关闭/拆页,或被宿主
		   隐藏/变身保留 cell)→ 延迟复核处置。以普查而非仅 isConnected 判定:
		   dock-back 可能原地变身元素而非移除,静默 UI 下不再有 mutation 兜底 */
		tracked.forEach(function (entry, section) {
			if (!seen.has(section)) detachTracked(section, entry)
		})
	}

	function scheduleScan() {
		if (scheduled) return
		scheduled = true
		window.requestAnimationFrame(function () {
			scheduled = false
			scan()
		})
	}

	/** 视口尺寸变化:最大化浮窗跟随铺满新视口。 */
	function onViewportResize() {
		if (!maximizedRef) return
		var ref = maximizedRef
		var section = findFloatSection(ref.sessionId, ref.paneId)
		if (!section) return
		var header = section.querySelector('header[data-dockkit-float-grip]')
		var intents = header ? readIntents(header, ref.paneId) : undefined
		if (!intents) return
		dispatchResize(intents, ref.paneId, fillRect(viewportNow()))
	}

	function start() {
		removalObserver = new MutationObserver(scheduleScan)
		removalObserver.observe(document.body, { childList: true, subtree: true })
		window.addEventListener('resize', onViewportResize)
		/* 卸载竞态守卫:pagehide 起禁止延迟处置落盘删除(reload/关闭页签时
		   记录留给刷新恢复);bfcache 恢复(pageshow persisted)复位。 */
		window.addEventListener('pagehide', function () { unloading = true })
		window.addEventListener('beforeunload', function () { unloading = true })
		window.addEventListener('pageshow', function (event) {
			if (event && event.persisted) unloading = false
		})
		scan()
	}

	window.__ModuleLoader__.load({
		id: PLUGIN_ID,
		factory: function () {
			if (document.body) start()
			else document.addEventListener('DOMContentLoaded', start, { once: true })
			/* client 模块本身也是 cordis 插件:loader 要求 factory 返回含 apply 的
			   对象(对齐 clipboard-fallback 先例);全部逻辑已在监听器就位。 */
			return { apply: function () {} }
		}
	})
})()
