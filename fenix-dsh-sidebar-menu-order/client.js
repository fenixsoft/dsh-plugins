/**
 * fenix-dsh-sidebar-menu-order — Client 半（零构建，形态对齐 fenix-dsh-sidebar-tabs）。
 *
 * 在 dsh web 侧栏「功能」页全局导航菜单（nav.panelList）上提供面板入口行拖动排序
 * （dsh 0.2.2-rc.5 安装版 bundle 实证，升级失配时零注入退出回官方形态）：
 *
 * 官方侧栏 nav DOM（SidebarRoot.tsx panelList 渲染，rc.5 实证）：
 *   nav.<hash>_panelList（aria-label=panels.label，flex column 容器，gap:2px）
 *     div.<hash>_panelEntry（± panelEntryWide/panelEntryActive）× N   ← 面板入口行
 *       Tooltip > button.<hash>_panelRow（aria-label=面板 label，onClick=selectPanel）
 *       [wide] button.<hash>_panelUnpin（aria-label=unpin，onClick=setPinned(id,false)）
 *     div.<hash>_moreAnchor > button[aria-haspopup="menu"]            ← 「更多」行（恒末位）
 *
 *   ★ 行元素（div.panelEntry）无任何面板 id 载体：panel id 只进 React props
 *     （PanelRow({id,label,...})）与 icon 工厂槽（sidebar.panel.icon {id}）。
 *     行标识三级来源：① React fiber（__reactFiber$ 键 → return 链上 PanelRow
 *     memoizedProps.id，真实面板 id 如 'plugins'；只读不写，零侵入）；
 *     ② 官方图标 data-icon 属性（glyph 内 use[data-icon]，i18n 无关，
 *     plugin-rollout 知识页实证「官方图标无 class、data-icon 是唯一稳定锚」）；
 *     ③ 行按钮 aria-label（i18n 相关，末位兜底）。前缀 'icon:'/'label:' 防跨
 *     形态撞名。标识取得为 null 的行视为「未收录」：按官方 DOM 序追加在已
 *     收录项之后，不写入记忆数组；以之为拖/落方的 drop 直接放弃（无稳定
 *     标识无法可靠落位）。
 *
 * 行为（对齐 SPEC specs/sidebar-menu-order）：
 *   - 拖动 = HTML5 DnD 原生事件委托：官方行未设 draggable（PanelRow 无该 prop），
 *     插件在行元素补 draggable="true"（React diff 不管理该属性，行节点被官方
 *     重建后由自愈重贴）；dragstart/dragover/drop/dragend/dragleave 全部挂在
 *     nav 容器（capture 委托），行集合变化零重绑；拖起 dataTransfer 写行标识、
 *     effectAllowed='move'，拖动预览用浏览器原生拖影（被拖行快照）；
 *   - 上/下半判定（复刻官方 workspace Rows.tsx rowHalf）：光标在目标行上半 →
 *     行上缘 before 指示线、下半 → 行下缘 after 指示线；指示线视觉逐字复刻
 *     官方 .sessionRow.dropBefore/dropAfter 伪元素（55deg/125deg 斜纹虚线 +
 *     2px 实线层，颜色 token --dsw-alias-state-business-primary，暗浅主题随
 *     官方变量自适应）；仅行元素可作落置目标，「更多」行不出现指示线；
 *   - 落位：drop 时以当前 nav 内实存行按标识重新解析（官方重渲染竞态缓解：
 *     目标行已不存在即放弃本次落位，不写存储）；新序 = 当前视觉序摘除被拖行 →
 *     目标行 before/after 插入；dragend/dragleave/无效 drop 全量清理拖动态；
 *   - 点击与拖动隔离（D10）：HTML5 DnD 由浏览器拖动阈值区分 click 与 drag
 *     （拖起释放不派发 click），官方行 onClick=selectPanel 天然不受影响；
 *     插件不拦截任何 click；
 *   - 「更多」行恒末位：不可拖（不补 draggable）、不可落（不进落置判定，
 *     光标悬停零指示线）；CSS order 默认值为 0 —— 行元素贴「负序」
 *     -N..-1（N=行数），「更多」行等零序元素按源序天然排在全部负序行之后，
 *     恒居末位且官方「更多」元素零写入（design D4「更多不贴 order」语义的
 *     可达成实现：正序 1..n 会使零序的「更多」排到全部行之前，与 SPEC
 *     「更多恒末位」矛盾——SPEC 要求优先，取负序，README 已记此实现注记）；
 *   - 视觉重排零 reparent：仅更新行元素内联 style.order（panelList 为 flex
 *     column 容器），不搬移官方 React 管理的 DOM 节点；样式/属性变更不触发
 *     childList 观察器，自愈无反馈环；幂等重贴（值不变零写入）；
 *   - 顺序持久化：localStorage 键 fenix-dsh-sidebar-menu-order.order，值 =
 *     面板标识 JSON 有序数组（不含「更多」）；读取容错：键缺失/JSON 损坏/
 *     非数组/任一元素非字符串 → 整体视为无记忆回官方序；写入失败（存储
 *     禁用抛错）→ 静默降级会话内记忆（内存变量），不抛错；无有效记忆时不
 *     贴 order（官方源序零样式残留），首次拖动落位起记忆生效；
 *   - 自愈：MutationObserver（documentElement 子树 childList）监听官方重渲染/
 *     nav 重建，microtask 去抖合并 burst 为一次维护：重贴 draggable/order、
 *     nav 自身被重建则重发现锚点重挂监听；pin/unpin（行集变化）后顺序收敛：
 *     记忆保留未展示面板的槽位，重新 pin 回导航即回记忆位置；
 *   - 失配零注入回退：必需锚点（nav、≥1 行）任一未命中 → 不贴 order、不补
 *     draggable、不挂监听、不写 localStorage、零异常；warn 含失配锚点名且按
 *     锚点名限流（同锚一次、命中恢复复位）；nav 未挂载（应用启动中）走 15s
 *     静默宽限期（首见缺失静默起表，超时才告警），健康路径启动零告警噪声；
 *     「更多」行为软锚点（缺席只降级更多行处理，不触发整体退出——rows 拖动
 *     语义在无更多行的 nav 上依然完整成立）；
 *   - 无设置开关（用户确认始终启用）：无门控读取、无 CustomEvent 联动；停用
 *     唯一路径 = 插件清单 enabled=false（loader 不装载，零动作）；
 *   - 共装约束：不触碰 regionArea/tab 栏/搜索框/footArea；与 sidebar-tabs 共装
 *     时其 tab 切换只改 nav/regionArea display——nav 隐藏时拖动交互天然不可达；
 *     与 settings-dock（侧栏列几何）、advanced-search（Workspaces 区内）无
 *     容器交集，四方 observer 各管各的、互不写对方 DOM。
 *
 * 主题：指示线颜色全部引用官方 token（自安装版 workspace bundle 提取的
 * dropBefore/dropAfter 伪元素样式逐字复刻），暗（body[data-ds-dark-theme]）
 * 浅主题随 --dsw-alias-state-business-primary 自适应。
 */
(function () {
	'use strict'

	window.__ModuleLoader__.load({
		id: 'fenix-dsh-sidebar-menu-order',
		factory() {
			var PLUGIN_ID = 'fenix-dsh-sidebar-menu-order'
			var CSS_MARKER = 'fenix-dsh-sidebar-menu-order/order.css'
			var STORAGE_KEY = 'fenix-dsh-sidebar-menu-order.order'

			/* —— 锚点签名（安装版 dsh 0.2.2-rc.5 bundle 实证；CSS-modules 键名子串
			 *    匹配，哈希前缀免疫。官方升级失配时第一修缝点，重钉指引见 README
			 *    「签名字证与重钉指引」。） —— */
			var SEL = {
				/* 全局导航容器：侧栏内唯一 panels.label <nav>（sidebar-tabs 同键名） */
				nav: 'nav[class*="panelList"]',
				/* 面板入口行：nav 直子 div（± Wide/Active 修饰键共享 panelEntry 子串） */
				row: '[class*="panelEntry"]',
				/* 「更多」行触发钮（soft 锚：缺席只降级更多行处理） */
				moreBtn: 'button[aria-haspopup="menu"]',
			}

			/* 指示线样式：逐字复刻官方 workspace .sessionRow.dropBefore/dropAfter
			 * 伪元素（安装版 bundle 提取），仅换类名；left/right 偏移沿用官方
			 * --dsh-sidebar-paint-inset 变量（附 0px 兜底，变量缺席时不破版）。 */
			var ORDER_CSS = [
				'.fdx-smo-dropBefore, .fdx-smo-dropAfter { position: relative; }',
				'.fdx-smo-dropBefore::before, .fdx-smo-dropAfter::after { content: ""; position: absolute; z-index: 1; pointer-events: none; height: 12px; left: calc(-1 * var(--dsh-sidebar-paint-inset, 0px)); right: calc(4px - var(--dsh-sidebar-paint-inset, 0px)); background: linear-gradient(55deg, transparent calc(50% - 1px), var(--dsw-alias-state-business-primary) calc(50% - 1px) calc(50% + 1px), transparent calc(50% + 1px)) 0 0 / 5px 7px no-repeat, linear-gradient(125deg, transparent calc(50% - 1px), var(--dsw-alias-state-business-primary) calc(50% - 1px) calc(50% + 1px), transparent calc(50% + 1px)) 0 5px / 5px 7px no-repeat, linear-gradient(var(--dsw-alias-state-business-primary) 0 0) 4px 5px / calc(100% - 4px) 2px no-repeat; }',
				'.fdx-smo-dropBefore::before { top: -7px; }',
				'.fdx-smo-dropAfter::after { bottom: -7px; }',
			].join('\n')

			/* 侧栏列挂载宽限期：超过此时长仍未见 nav 按失配告警（健康路径 ~1s 挂载；
			 * 隔离实例冷启动首访需在线装配组合 bundle，实测可到 10s+，15s 覆盖之） */
			var LOAD_GRACE_MS = 15000

			/* —— 顺序记忆（localStorage 缺失/损坏/非数组/元素非字符串 → 无记忆；
			 *    读写失败降级会话内记忆，不抛错） —— */
			function readStoredOrder() {
				try {
					var raw = window.localStorage.getItem(STORAGE_KEY)
					if (typeof raw !== 'string' || raw === '') return []
					var parsed = JSON.parse(raw)
					if (!Array.isArray(parsed)) return []
					for (var i = 0; i < parsed.length; i++) {
						if (typeof parsed[i] !== 'string' || parsed[i] === '') return []
					}
					return parsed
				} catch (e) {
					return []
				}
			}

			function persistOrder(orderMem) {
				try {
					window.localStorage.setItem(STORAGE_KEY, JSON.stringify(orderMem))
				} catch (e) {
					/* 存储被禁用等持久化失败 MUST NOT 抛错：orderMem 变量自身即会话内记忆 */
				}
			}

			return {
				apply() {
					var disposed = false
					/* 会话内顺序记忆（storage 只是它的持久化镜像） */
					var orderMem = readStoredOrder()
					var treeObserver = new MutationObserver(scheduleEnsure)
					var boundNav = null
					var styleTag = null
					var warnedMissing = null
					var missingNavSince = null
					var graceTimer = null
					var scheduled = false
					/* 拖动中状态（drop 按标识对当前实存行重新解析，不信任起点元素；
					 * dragging 三态旗标区分「拖动中」与「拖动已结束/未开始」——被拖行
					 * 自身标识可为 null（未收录行），不能拿 dragId 当拖动旗标） */
					var dragging = false
					var dragEl = null
					var dragId = null
					var pendingDrop = null /* { id, half } 或 null */

					/* —— 行标识（三级来源，见头部注释；null = 未收录行） —— */

					function fiberPropsOf(el) {
						var keys = Object.keys(el)
						for (var i = 0; i < keys.length; i++) {
							if (keys[i].lastIndexOf('__reactFiber$', 0) !== 0) continue
							var fiber = el[keys[i]]
							for (var hop = 0; hop < 6 && fiber; hop++) {
								var p = fiber.memoizedProps || fiber.pendingProps
								/* PanelRow 签名：{id, label, wide, ...}——双字段约束防误配 */
								if (p && typeof p.id === 'string' && p.id && typeof p.label === 'string') return p
								fiber = fiber.return
							}
							return null
						}
						return null
					}

					function rowIdOf(row) {
						try {
							var p = fiberPropsOf(row)
							if (p) return p.id
						} catch (e) {
							/* fiber 形态漂移：降级下一来源 */
						}
						try {
							var use = row.querySelector('[data-icon]')
							if (use) {
								var icon = use.getAttribute('data-icon')
								if (icon) return 'icon:' + icon
							}
						} catch (e) {}
						try {
							var btn = row.querySelector('button[aria-label]')
							if (btn) {
								var label = btn.getAttribute('aria-label')
								if (label) return 'label:' + label
							}
						} catch (e) {}
						return null
					}

					/* —— 锚点与行集合 —— */

					function rowListOf(nav) {
						var rows = []
						var children = nav.children
						for (var i = 0; i < children.length; i++) {
							var el = children[i]
							if (el.nodeType === 1 && el.matches(SEL.row) && !el.querySelector(SEL.moreBtn)) rows.push(el)
						}
						return rows
					}

					/* 事件源 → 行元素（仅 nav 直子行；「更多」行返回 null） */
					function rowFromNode(nav, node) {
						if (!node || node.nodeType !== 1 || !nav.contains(node)) return null
						var el = node.closest(SEL.row)
						if (!el || el.parentElement !== nav || el.querySelector(SEL.moreBtn)) return null
						return el
					}

					/* —— 视觉序与 order 重排（零 reparent；负序实现见头部注释） —— */

					/* 当前视觉序：内联 order 升序、DOM 源序次之 */
					function visualSeq(rows) {
						var seq = []
						for (var i = 0; i < rows.length; i++) {
							var o = parseFloat(rows[i].style.order)
							seq.push({ el: rows[i], i: i, o: isFinite(o) ? o : 0 })
						}
						seq.sort(function (a, b) {
							return a.o - b.o || a.i - b.i
						})
						return seq
					}

					function applyOrders(rows, idOf) {
						var seq = visualSeq(rows)
						/* 重复标识（icon:/label: 兜底锚同名异行）不作记忆寻址锚：
						 * elById 只留首个会让同名异行张冠李戴——重复标识行与未收录
						 * 行同待遇（按当前视觉序追加在已收录项之后），标识恢复唯一
						 * （同名行被官方移除）后记忆槽位即恢复生效 */
						var idCount = new Map()
						for (var i = 0; i < rows.length; i++) {
							var id = idOf.get(rows[i])
							if (id !== null) idCount.set(id, (idCount.get(id) || 0) + 1)
						}
						var elById = new Map()
						for (var i = 0; i < rows.length; i++) {
							var id = idOf.get(rows[i])
							if (id !== null && idCount.get(id) === 1) elById.set(id, rows[i])
						}
						/* 目标序 = 记忆中在场的已收录行在前 + 未收录行按当前视觉序追加在后 */
						var used = new Set()
						var orderedRows = []
						for (var m = 0; m < orderMem.length; m++) {
							var el = elById.get(orderMem[m])
							if (el && !used.has(el)) {
								orderedRows.push(el)
								used.add(el)
							}
						}
						for (var s = 0; s < seq.length; s++) {
							if (!used.has(seq[s].el)) {
								orderedRows.push(seq[s].el)
								used.add(seq[s].el)
							}
						}
						var hasMemory = false
						for (var k = 0; k < orderMem.length; k++) {
							if (elById.has(orderMem[k])) {
								hasMemory = true
								break
							}
						}
						var total = orderedRows.length
						for (var r = 0; r < rows.length; r++) {
							var row = rows[r]
							if (!hasMemory) {
								/* 无有效记忆：官方源序零样式残留（清历史 order） */
								if (row.style.order !== '') row.style.removeProperty('order')
								continue
							}
							var want = String(orderedRows.indexOf(row) - total) /* -total..-1 */
							if (row.style.order !== want) row.style.setProperty('order', want)
						}
					}

					function applyDraggable(rows) {
						for (var i = 0; i < rows.length; i++) {
							if (rows[i].getAttribute('draggable') !== 'true') rows[i].setAttribute('draggable', 'true')
						}
					}

					/* —— 拖动指示线（官方 dropBefore/dropAfter 同视觉语言） —— */

					var indicatedRow = null

					function setIndicator(row, half) {
						var cls = half === 'before' ? 'fdx-smo-dropBefore' : 'fdx-smo-dropAfter'
						if (indicatedRow === row && row.classList.contains(cls)) return
						clearIndicator()
						indicatedRow = row
						row.classList.add(cls)
					}

					function clearIndicator() {
						if (!indicatedRow) return
						indicatedRow.classList.remove('fdx-smo-dropBefore', 'fdx-smo-dropAfter')
						indicatedRow = null
					}

					function cleanupDrag() {
						dragging = false
						dragEl = null
						dragId = null
						pendingDrop = null
						clearIndicator()
					}

					/* —— nav 容器事件委托（capture；行集合变化零重绑） —— */

					function rowHalf(e, row) {
						var rect = row.getBoundingClientRect()
						return e.clientY - rect.top < rect.height / 2 ? 'before' : 'after'
					}

					function onDragStart(e) {
						if (disposed || !boundNav) return
						var row = rowFromNode(boundNav, e.target)
						if (!row) return
						dragging = true
						dragEl = row
						dragId = rowIdOf(row)
						pendingDrop = null
						try {
							e.dataTransfer.setData('text/plain', dragId === null ? '' : dragId)
							e.dataTransfer.effectAllowed = 'move'
						} catch (err) {
							/* dataTransfer 不可用：拖动语义降级（指示线仍可显示） */
						}
					}

					function onDragOver(e) {
						if (disposed || !boundNav || !dragging) return
						var row = rowFromNode(boundNav, e.target)
						if (!row || row === dragEl) {
							/* 悬停空白/「更多」行/被拖行自身：不出现指示线、不可落置 */
							if (pendingDrop) {
								pendingDrop = null
								clearIndicator()
							}
							return
						}
						var half = rowHalf(e, row)
						e.preventDefault()
						try {
							e.dataTransfer.dropEffect = 'move'
						} catch (err) {}
						setIndicator(row, half)
						pendingDrop = { id: rowIdOf(row), half: half }
					}

					function onDragLeave(e) {
						if (disposed || !boundNav || !dragging) return
						var to = e.relatedTarget
						if (!to || !boundNav.contains(to)) {
							pendingDrop = null
							clearIndicator()
						}
					}

					function onDrop(e) {
						if (disposed || !boundNav || !dragging) return
						var drop = pendingDrop
						var srcId = dragId
						cleanupDrag()
						if (!drop) return
						e.preventDefault()
						/* 以当前 nav 内实存行按标识重新解析（官方重渲染竞态缓解）：
						 * 目标/被拖行任一已不存在或无稳定标识即放弃本次落位，不写存储 */
						if (srcId === null || drop.id === null) return
						var rows = rowListOf(boundNav)
						var idOf = new Map()
						for (var i = 0; i < rows.length; i++) idOf.set(rows[i], rowIdOf(rows[i]))
						var seq = visualSeq(rows)
						var ids = []
						for (var s = 0; s < seq.length; s++) ids.push(idOf.get(seq[s].el))
						var dragPos = ids.indexOf(srcId)
						var targetPos = ids.indexOf(drop.id)
						if (dragPos < 0 || targetPos < 0) return
						/* 标识非全局唯一（icon:/label: 兜底锚同名异行）时 indexOf 只命中
						 * 首个匹配，摘除/插入位置都会算错——与既有「无稳定标识无法
						 * 可靠落位即放弃」同义，放弃本次落位、不写存储 */
						if (ids.lastIndexOf(srcId) !== dragPos || ids.lastIndexOf(drop.id) !== targetPos) return
						var without = ids.slice()
						without.splice(dragPos, 1)
						var t2 = without.indexOf(drop.id)
						var insertAt = drop.half === 'before' ? t2 : t2 + 1
						var next = without.slice()
						next.splice(insertAt, 0, srcId)
						/* 记忆只收字符串标识（未收录行不入记忆，按官方序追加） */
						var mem = []
						for (var n = 0; n < next.length; n++) {
							if (typeof next[n] === 'string' && mem.indexOf(next[n]) === -1) mem.push(next[n])
						}
						if (mem.join('\n') === orderMem.join('\n')) return
						orderMem = mem
						persistOrder(orderMem)
						applyOrders(rows, idOf)
					}

					function onDragEnd() {
						cleanupDrag()
					}

					var LISTENERS = [
						['dragstart', onDragStart],
						['dragover', onDragOver],
						['drop', onDrop],
						['dragend', onDragEnd],
						['dragleave', onDragLeave],
					]

					function bindNav(nav) {
						if (boundNav === nav) return
						unbindNav()
						for (var i = 0; i < LISTENERS.length; i++) {
							nav.addEventListener(LISTENERS[i][0], LISTENERS[i][1], true)
						}
						boundNav = nav
					}

					function unbindNav() {
						if (!boundNav) return
						for (var i = 0; i < LISTENERS.length; i++) {
							boundNav.removeEventListener(LISTENERS[i][0], LISTENERS[i][1], true)
						}
						boundNav = null
					}

					/* 注入残留清理（失配回退/宿主 dispose 同源）：仅清本插件写入的
					 * draggable/order/指示线类，不触碰官方其余形态 */
					function clearInjections(nav) {
						cleanupDrag()
						if (!nav) return
						var rows = nav.querySelectorAll(SEL.row)
						for (var i = 0; i < rows.length; i++) {
							rows[i].removeAttribute('draggable')
							rows[i].classList.remove('fdx-smo-dropBefore', 'fdx-smo-dropAfter')
							rows[i].style.removeProperty('order')
						}
					}

					function ensureStyle() {
						if (styleTag) return
						styleTag = document.createElement('style')
						styleTag.dataset.plugin = PLUGIN_ID
						styleTag.dataset.pluginCss = CSS_MARKER
						styleTag.textContent = ORDER_CSS
						document.head.appendChild(styleTag)
					}

					/* 失配告警（限流按失配锚点名：同锚只 warn 一次，命中恢复即复位；
					 * 不同锚各自报——启动瞬态不得吞掉真失配的锚点名，对齐 sidebar-tabs） */
					function warnMissing(anchor) {
						clearInjections(boundNav)
						unbindNav()
						if (warnedMissing !== anchor) {
							warnedMissing = anchor
							console.warn(
								'fenix-dsh-sidebar-menu-order: 侧栏锚点失配（' +
									anchor +
									' 未命中），放弃注入拖动排序，侧栏保持官方原生形态；官方 UI 升级后请按 README「签名字证与重钉指引」修缝',
							)
						}
					}

					function ensure() {
						if (disposed) return
						var nav = document.querySelector(SEL.nav)
						if (!nav) {
							/* 侧栏未挂载（应用启动中/无侧栏页面）：静默宽限等待挂载，
							 * 超时（LOAD_GRACE_MS）仍未出现按失配告警——启动瞬态 MUST
							 * NOT 消耗失配限流（对齐 sidebar-tabs：首见缺失静默起表） */
							if (missingNavSince === null) {
								missingNavSince = Date.now()
								graceTimer = setTimeout(scheduleEnsure, LOAD_GRACE_MS)
								return
							}
							if (Date.now() - missingNavSince < LOAD_GRACE_MS) return
							warnMissing('panelList(' + SEL.nav + ')')
							return
						}
						missingNavSince = null
						if (graceTimer) {
							clearTimeout(graceTimer)
							graceTimer = null
						}
						var rows = rowListOf(nav)
						if (rows.length === 0) {
							warnMissing('panelEntry(' + SEL.row + ')')
							return
						}
						/* 命中恢复：失配限流复位（失配→修复→再失配可再次告警） */
						warnedMissing = null
						bindNav(nav)
						applyDraggable(rows)
						ensureStyle()
						var idOf = new Map()
						for (var i = 0; i < rows.length; i++) idOf.set(rows[i], rowIdOf(rows[i]))
						applyOrders(rows, idOf)
					}

					/* 官方重渲染（会话增删/pin/unpin/布局切换/nav 重建）后自愈：一次
					 * mutation burst 去抖为一次 ensure（microtask 合并）。样式/属性
					 * 变更不触发 childList 观察器，重贴无反馈环。 */
					function scheduleEnsure() {
						if (scheduled || disposed) return
						scheduled = true
						queueMicrotask(function () {
							scheduled = false
							ensure()
						})
					}

					treeObserver.observe(document.documentElement, { childList: true, subtree: true })
					ensure()

					return function dispose() {
						disposed = true
						try {
							treeObserver.disconnect()
						} catch (e) {}
						if (graceTimer) {
							clearTimeout(graceTimer)
							graceTimer = null
						}
						unbindNav()
						try {
							clearInjections(document.querySelector(SEL.nav))
						} catch (e) {}
						if (styleTag && styleTag.parentNode) styleTag.remove()
						styleTag = null
					}
				},
			}
		},
	})
})()
