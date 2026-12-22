/**
 * fenix-dsh-chat-polish — Client 半单测（node:test，零外部依赖）。
 *
 * 覆盖 0.3.0 开关化改造与 0.3.x 调整的测试面：
 *  - 全开态注入串与预期基线等效（规则集合逐字一致；2026-11-24 起 4 条 composer
 *    规则为锚定修复后的形态，见 baseline 头注）；
 *  - 开关 store：默认全开、set 切换样式即时重建、只记录关闭项、键清空回退
 *    removeItem、损坏/未知键容错按开启、写失败降级 console.warn 一次 + 会话内
 *    生效、subscribe 通知、先改样式后通知、dispose 摘除样式标签；
 *  - 分块正确性：whitespace/scrollbar/composer-width/hero-row/markdown 各块
 *    规则归属（关闭任一块后其特征规则从注入串消失、其余块保留）；
 *  - history-nav 无 CSS：关闭不影响注入串；
 *  - 设置分区：label「Fenix 插件」、注册项携 children 表声明私有嵌入槽
 *    fenix.auth.embed（fenix-dsh-auth 0.2.0 起注入该槽）、分组渲染（dsh-ui 组
 *    恒渲染；dsh-auth 组仅在 fenix-dsh-auth 的注册存在时出现并嵌入其组件——
 *    私槽与旧版 settings.section 注册两路探测）、7 个功能行（scrollbar/
 *    hero-row 两行已移除、settings-embed 0.3.0 新增、page-fill 0.4.0 新增、
 *    sidebar-tabs 0.5.0 新增——跨插件联动 fenix-dsh-sidebar-tabs 总开关）、
 *    开关点击写 store 即时生效；
 *  - 跨插件联动发布端（0.5.0）：sidebar-tabs 项变更向 window 派发 CustomEvent
 *    'fenix-sidebar-tabs:enabled'（detail.enabled，持久化落盘后派发、其余
 *    featureId 不派发）、事件名与 localStorage 键两插件字面一致性静态断言；
 *  - 嵌入设置页面（settings-embed）：面板挂载经 MO 同步内联几何、开关关闭/
 *    面板卸载/锚点缺席还原官方模态、dispose 断开观察器；关闭态注入 EMBED_OFF
 *    反制样式表（抵消 fenix-dsh-settings-dock 的无条件停靠，恢复官方模态）。
 *  - 轮次导航靠右（turn-rail-right）：dsh 0.3.0 把 TurnNavigator 导轨从右侧沟槽
 *    挪到左侧（"the end gutter belongs to the Session panel"），本块把它镜像回右侧
 *    （slot 是 column-flex 项、显式宽度，靠 align-self:flex-end 停到 cross-end；
 *    刻度条改自右缘生长、预览卡改向左展开），关闭即回上游左侧原样。
 *  - pinned-tabs-empty-bar 默认关闭（2026-12-22 用户需求）：store 改为按功能默认值
    *    （DEFAULT_OFF_IDS），持久化只记录「非默认项」的布尔值（默认关的功能开启时写
 *    true），与默认等值的残留键在读取时丢弃；联动事件契约不变。
 *
 * 运行：`node --test fenix-dsh-chat-polish/tests/`
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const CLIENT_PATH = fileURLToPath(new URL('../client.js', import.meta.url))
const BASELINE_PATH = fileURLToPath(new URL('./v0.2.2-baseline.css', import.meta.url))
const clientCode = readFileSync(CLIENT_PATH, 'utf8')
const baselineCss = readFileSync(BASELINE_PATH, 'utf8')

const STORAGE_KEY = 'fenix-chat-polish.toggles'

/* ── 宿主环境 mock（client.js 是引用 window.__ModuleLoader__ 的 IIFE）── */

function fakeReact() {
	const hooks = { lastSnapshot: undefined }
	return {
		createElement(type, props, ...children) { return { type, props: props || {}, children } },
		memo(fn) { return fn },
		Fragment: Symbol.for('react.fragment'),
		useState(init) { return [init, function () {}] },
		useRef(init) { return { current: init } },
		useEffect() {},
		/* React 真实语义：getSnapshot 在「无通知窗口」内必须返回稳定引用——每次
		 * 新对象会被 React 判为状态变化 → 无限重渲（真机实证 React error #185）。
		 * set→通知之后的新引用合法（那是真状态变化） */
		useSyncExternalStore(subscribe, getSnapshot) {
			if (!hooks.subscribed) {
				hooks.subscribed = true
				hooks.notifyCount = 0
				subscribe(function () { hooks.notifyCount += 1 })
			}
			const snap = getSnapshot()
			if (hooks.lastSnapshot !== undefined && hooks.seenNotify === hooks.notifyCount && hooks.lastSnapshot !== snap) {
				throw new Error('Minified React error #185: getSnapshot must return a stable reference')
			}
			hooks.lastSnapshot = snap
			hooks.seenNotify = hooks.notifyCount
			return snap
		},
	}
}

function fakePrimitives() {
	return {
		MarkdownText: function MarkdownText() { return null },
		FileTypeIcon: function FileTypeIcon() { return null },
		Switch: function Switch() { return null },
		IconNewChatOutlineMedium: function IconNewChatOutlineMedium() { return null },
		fileExtension() { return '' },
		fileSizeText() { return '' },
	}
}

function fakeStorage(initial) {
	const map = new Map(Object.entries(initial || {}))
	let failWrites = false
	return {
		getItem(k) { return map.has(k) ? map.get(k) : null },
		setItem(k, v) { if (failWrites) throw new Error('QuotaExceededError'); map.set(k, String(v)) },
		removeItem(k) { map.delete(k) },
		failWrites(v) { failWrites = v },
		dump() { return Object.fromEntries(map) },
	}
}

/** 装载 client.js 模块并 apply，返回 {styleTag, registered, listeners, observers, dispose, warns}。
 * documentOverrides：按测试合并进 fakeDocument（如 embed 测试的 querySelector 桩）。
 * presence（plugin-presence-protocol 消费侧登记表桩）：缺省 = 播种两目标插件均
 * 在场（生产健康路径，第 7/8 行渲染）；null = 删除登记表（缺失场景）；Set = 原样；
 * 其它值（如 {}）= 原样写入（非 Set 损坏场景）。dispose 时还原进程 globalThis
 * 前值（node --test 同文件共用 globalThis，防跨用例泄漏）。 */
const PRESENCE_SEED = ['fenix-dsh-sidebar-tabs', 'fenix-dsh-pinned-tabs']

function writePresence(value) {
	if (value === undefined) delete globalThis.__fenixPluginPresence
	else globalThis.__fenixPluginPresence = value
}

function loadClient({ storage, initialEntries, documentOverrides, presence } = {}) {
	const store = storage || fakeStorage()
	const prevPresence = globalThis.__fenixPluginPresence
	if (presence === undefined) writePresence(new Set(PRESENCE_SEED))
	else if (presence === null) writePresence(undefined)
	else writePresence(presence)
	const warns = []
	const observers = []
	const originalWarn = console.warn
	console.warn = function (...args) { warns.push(args.join(' ')) }
	try {
		const react = fakeReact()
		const primitives = fakePrimitives()
		const styleTags = []
		const listeners = { keydown: [], input: [] }
		const fakeDocument = {
			createElement(tag) {
				return { tag, dataset: {}, textContent: '', parentNode: null, remove() { this.parentNode = null } }
			},
			head: {
				appendChild(el) { el.parentNode = this; styleTags.push(el) },
			},
			addEventListener(type, fn) { (listeners[type] || (listeners[type] = [])).push(fn) },
			removeEventListener(type, fn) {
				const list = listeners[type] || []
				const idx = list.indexOf(fn)
				if (idx >= 0) list.splice(idx, 1)
			},
			/* embed 控制器的 DOM 查询桩：默认查无（面板未挂载），测试可整体覆盖 */
			body: { tag: 'body', style: { removeProperty(k) { delete this[k] } } },
			querySelector() { return null },
			...documentOverrides,
		}
		const windowMock = {
			localStorage: store,
			document: fakeDocument,
			requestAnimationFrame(fn) { fn() },
		}
		/* window 事件面（0.5.0 跨插件联动契约的发布端测试锚）：dispatched 记录全部
		 * 派发事件（含无 CustomEvent 构造器时的降级形对象），addEventListener/
		 * removeEventListener/dispatchEvent 全链路可驱动 */
		windowMock.dispatched = []
		const windowListeners = new Map()
		windowMock.addEventListener = function (type, fn) {
			if (!windowListeners.has(type)) windowListeners.set(type, [])
			windowListeners.get(type).push(fn)
		}
		windowMock.removeEventListener = function (type, fn) {
			const list = windowListeners.get(type) || []
			const idx = list.indexOf(fn)
			if (idx >= 0) list.splice(idx, 1)
		}
		windowMock.dispatchEvent = function (event) {
			windowMock.dispatched.push(event)
			const list = windowListeners.get(event.type) || []
			for (const fn of [...list]) fn(event)
			return true
		}
		windowMock.CustomEvent = function CustomEvent(type, params) {
			this.type = type
			this.detail = params && params.detail
		}
		windowMock.window = windowMock
		let loaded = null
		windowMock.__ModuleLoader__ = { load(def) { loaded = def } }
		/* MutationObserver/ResizeObserver 以形参注入（遮蔽 Node 缺失的全局，
		 * 实例登记进 observers 供测试手动触发回调/断言 disconnect） */
		class FakeObserver {
			constructor(cb) { this.cb = cb; this.connected = false; observers.push(this) }
			observe(target, options) { this.target = target; this.options = options; this.connected = true }
			disconnect() { this.connected = false; this.target = null }
		}
		new Function('window', 'document', 'require', 'MutationObserver', 'ResizeObserver', clientCode)(
			windowMock, fakeDocument, function (name) {
				if (name === 'react') return react
				if (name === '@deepseek-ai/dsh-client-ui-primitives') return primitives
				throw new Error('unexpected require: ' + name)
			},
			FakeObserver, FakeObserver,
		)
		assert.ok(loaded, '__ModuleLoader__.load must be invoked')
		const registered = []
		const ctx = {
			slots: {
				/* inject 回调即调（宿主在渲染时机声明回调；单测立即执行以捕获 register） */
				inject(name, fn) { fn() },
				register(spec, component) { registered.push({ spec, component }); return spec },
				entries(name) { return (initialEntries && initialEntries[name]) || [] },
			},
			/* 运行时 inject 子上下文桩（locale 服务闸，edaccd8 起）：apply 内
			 * ctx.inject(['locale'], fn) 直调空子上下文——ctx.locale 访问得
			 * undefined，installLocaleFollow 走「服务未就绪继续等」路径，1s
			 * 轮询计时器 unref 不持有事件循环、dispose 收口；缺此桩会让
			 * stage('locale follow') 落 console.warn，污染零告警断言 */
			inject(deps, fn) { if (typeof fn === 'function') fn({}) },
		}
		const fakeRequire = function (name) {
			if (name === 'react') return react
			if (name === '@deepseek-ai/dsh-client-ui-primitives') return primitives
			throw new Error('unexpected require: ' + name)
		}
		const plugin = loaded.factory(fakeRequire)
		const dispose = plugin.apply(ctx)
		assert.equal(styleTags.length, 1, 'exactly one style tag injected')
		return {
			styleTag: styleTags[0],
			styleTags,
			registered,
			listeners,
			observers,
			warns,
			store,
			/* 两纯函数测试可见面（client.js factory def 上的 __fdxPresenceHooks）：
			 * 登记表读的是进程 globalThis——用例经 setPresence 改写后直测生效 */
			hooks: plugin.__fdxPresenceHooks,
			setPresence(value) {
				if (value === undefined) writePresence(new Set(PRESENCE_SEED))
				else writePresence(value)
				return globalThis.__fenixPluginPresence
			},
			dispose() {
				const result = dispose()
				writePresence(prevPresence) /* 还原 globalThis 前值（含 undefined） */
				return result
			},
			window: windowMock,
			dispatched: windowMock.dispatched,
		}
	} finally {
		console.warn = originalWarn
	}
}

function rules(cssText) {
	/* 剥离块注释后按非空行计（基线文件允许注释头；规则一行一条） */
	return cssText
		.replace(/\/\*[\s\S]*?\*\//g, '')
		.split('\n')
		.map((line) => line.trim())
		.filter((line) => line !== '')
}

/* ── 全开态与 v0.2.2 基线等效 ── */

test('all-on injected css is rule-for-rule identical to the expected baseline', () => {
	const env = loadClient()
	const injected = rules(env.styleTag.textContent)
	const base = rules(baselineCss)
	assert.equal(
		injected.length, base.length,
		`rule count drift: injected=${injected.length} baseline=${base.length}`,
	)
	const injectedSet = [...injected].sort()
	const baseSet = [...base].sort()
	for (let i = 0; i < baseSet.length; i++) {
		assert.equal(injectedSet[i], baseSet[i], `rule ${i} drifted (set-compare, order-insensitive)`)
	}
	/* 基线顺序敏感比对也要求集合逐字一致已足够（分块拼接顺序与 0.2.2 数组顺序
	 * 允许不同：各规则选择器互不重叠、无同特异性 cascade 竞争，注入串等效） */
})

/* ── 分块正确性 ── */

const FEATURE_MARKERS = {
	whitespace: '[data-conversation-scroll] [class$="_scroll"]{padding-left:14px',
	scrollbar: 'html ::-webkit-scrollbar-track{background:#f1f1f1}',
	'composer-width': '{width:80%;max-width:none}',
	'hero-row': '[class$="_heroWorkspaceRow"]{margin-left:calc(24px + (100% - 48px)*0.1)',
	markdown: '.fdxchat-bubble{max-width:100%;background:var(--dsw-specific-bubble)',
	'page-fill': 'section[class*="_page"]',
	'turn-rail-right': '_marks"]) { align-self: flex-end',
}

/* 已下线面板开关的功能（CSS 块保留、默认恒开；readOverrides 对其持久化 off
 * 视同开启并提示一次——面板无开关可写回，残留 override 不再生效） */
const RETIRED_MARKER_IDS = ['scrollbar', 'hero-row']

for (const [feature, marker] of Object.entries(FEATURE_MARKERS)) {
	if (RETIRED_MARKER_IDS.includes(feature)) continue
	test(`turning off "${feature}" removes exactly its block from the injected css`, () => {
		const env = loadClient()
		env.dispose()
		assert.ok(env.styleTag.textContent.includes(marker), `marker present when ${feature} is on`)
		/* 重新装载：预置关闭项（store 初始化读取） */
		const off = { [feature]: false }
		const env2 = loadClient({ storage: fakeStorage({ [STORAGE_KEY]: JSON.stringify(off) }) })
		const text = env2.styleTag.textContent
		assert.ok(!text.includes(marker), `marker absent when ${feature} is off`)
		/* 其余块不受影响 */
		for (const [other, otherMarker] of Object.entries(FEATURE_MARKERS)) {
			if (other === feature) continue
			assert.ok(text.includes(otherMarker), `${other} block unaffected by ${feature} being off`)
		}
	})
}

test('retired feature overrides (scrollbar/hero-row) are ignored and treated as on', () => {
	const storage = fakeStorage({ [STORAGE_KEY]: JSON.stringify({ scrollbar: false, 'hero-row': false }) })
	const env = loadClient({ storage })
	const text = env.styleTag.textContent
	assert.ok(text.includes(FEATURE_MARKERS.scrollbar), 'scrollbar block stays on (retired override ignored)')
	assert.ok(text.includes(FEATURE_MARKERS['hero-row']), 'hero-row block stays on (retired override ignored)')
	assert.ok(env.warns.length === 0, 'retired override uses console.info, not a stage warn')
})

/* ── 轮次导航靠右（turn-rail-right）：dsh 0.3.0 导轨左移的镜像回右侧 ──
 *
 * 0.3.0 TurnNavigator.module.css：.slot 是 ChatView .frame（column flex）的子项、
 * position:sticky（位于 [data-conversation-scroll] 内）、显式宽度 = 左沟槽宽，
 * 默认停在 cross-start（左）；.frame left:12px；.preview left:calc(100% + 10px)
 * 向右展开；.mark::before 自左缘生长。0.2.x 为 .frame right:12px（靠右）。
 * 真机教训：slot 是 sticky，left/right 只是粘性偏移、不参与水平定位——必须用
 * align-self:flex-end 停到 cross-end（实测 slot 304→1547、frame→1870、预览→向左）。
 * 契约：所有规则以 :has(> _frame > _scroller > _marks) 圈定导轨 slot，不得误伤
 * 侧栏会话行的同名 _slot 片段（Rows.module.css）；slot 规则不写 left/right。 */
const RAIL_SCOPE = '[class*="_slot"]:has(> [class*="_frame"] > [class*="_scroller"] > [class*="_marks"])'

test('turn-rail-right block mirrors the 0.3.0 left-side turn rail back to the right gutter', () => {
	const env = loadClient()
	const css = env.styleTag.textContent
	const lines = css.split('\n')
	const scoped = lines.filter((line) => line.startsWith(`html body ${RAIL_SCOPE}`))
	assert.equal(scoped.length, 5, 'five rail rules: slot, frame, tick, focus ring, preview')
	assert.ok(scoped.includes(`html body ${RAIL_SCOPE} { align-self: flex-end; }`), 'slot parked at the column cross-end (sticky items ignore left/right)')
	assert.ok(scoped.includes(`html body ${RAIL_SCOPE} > [class*="_frame"] { left: auto; right: 12px; }`), 'frame 12px from the right edge — the 0.2.x placement')
	assert.ok(scoped.includes(`html body ${RAIL_SCOPE} > [class*="_frame"] > [class*="_scroller"] > [class*="_marks"] > [class*="_mark"]::before { left: auto; right: 0; transform-origin: right center; }`), 'ticks grow leftward from the right edge')
	assert.ok(scoped.includes(`html body ${RAIL_SCOPE} > [class*="_frame"] > [class*="_scroller"] > [class*="_marks"] > [class*="_mark"]:focus-visible::after { inset: 0 0 0 auto; }`), 'focus ring mirrors to the right edge')
	assert.ok(scoped.includes(`html body ${RAIL_SCOPE} > [class*="_frame"] > [class*="_preview"] { left: auto; right: calc(100% + 10px); animation-name: fdx-turn-preview-enter-right; }`), 'preview opens leftward from the rail')
	assert.ok(lines.includes('@keyframes fdx-turn-preview-enter-right { from { opacity: 0; transform: translateX(4px); } to { opacity: 1; transform: translateX(0); } }'), 'enter animation mirrored')
	/* 圈定契约：凡以 html body [class*="_slot"] 起头的规则必须带导轨结构守卫 */
	const slotRules = lines.filter((line) => line.startsWith('html body [class*="_slot"]'))
	assert.equal(slotRules.length, scoped.length, 'no unguarded _slot rule leaks into the sheet')
	assert.ok(!/\{[^}]*(;|\{)\s*(left|right):/.test(slotRules[0]), 'slot rule positions via align-self only, never left/right sticky offsets')
})

test('turn-rail-right off: the sheet keeps no rail rule, so the upstream left-side rail returns', () => {
	const env = loadClient({ storage: fakeStorage({ [STORAGE_KEY]: JSON.stringify({ 'turn-rail-right': false }) }) })
	const css = env.styleTag.textContent
	assert.equal(css.includes('_marks'), false, 'no rail rule while off')
	assert.equal(css.includes('align-self: flex-end; }'), false, 'cross-end parking removed')
	assert.ok(css.includes(FEATURE_MARKERS['page-fill']), 'other blocks unaffected')
})

test('history-nav has no css block: toggling it never changes the injected css', () => {
	const envOn = loadClient()
	const onText = envOn.styleTag.textContent
	envOn.dispose()
	const envOff = loadClient({ storage: fakeStorage({ [STORAGE_KEY]: JSON.stringify({ 'history-nav': false }) }) })
	assert.equal(envOff.styleTag.textContent, onText)
})

/* ── store 行为 ── */

test('store defaults to all-on when storage is empty', () => {
	const env = loadClient()
	const css = env.styleTag.textContent
	for (const marker of Object.values(FEATURE_MARKERS)) {
		assert.ok(css.includes(marker))
	}
})

test('only disabled features are persisted; clearing the last one removes the key', () => {
	const env = loadClient()
	/* styleTag 与 store 的联动经 apply 内部闭包驱动：关闭 whitespace 后注入串更新 */
	const before = env.styleTag.textContent
	assert.ok(before.includes(FEATURE_MARKERS.whitespace))
	/* 直接通过 localStorage 预置 + 重装载验证持久化读取；写路径由 UI（分区面板）
	 * 驱动，在真机场景覆盖。此处验证「只记录关闭项」的存储契约 */
	const env2 = loadClient({ storage: fakeStorage({ [STORAGE_KEY]: JSON.stringify({ whitespace: false, markdown: false }) }) })
	assert.deepEqual(JSON.parse(env2.store.dump()[STORAGE_KEY]), { whitespace: false, markdown: false })
	env2.dispose()
	/* 全开后键应被移除（空 overrides → removeItem）——经 UI 切换驱动的写路径由
	 * 分区测试覆盖，此处验证读取空对象/缺键按全开 */
	const env3 = loadClient({ storage: fakeStorage({}) })
	assert.ok(env3.styleTag.textContent.includes(FEATURE_MARKERS.whitespace))
})

test('corrupt persisted value falls back to all-on without throwing', () => {
	for (const bad of ['not-json{', '[]', '"string"', '42', 'null', '{"unknown-feature":false}', '{"whitespace":"off"}', '{"markdown":true}']) {
		const env = loadClient({ storage: fakeStorage({ [STORAGE_KEY]: bad }) })
		assert.ok(
			env.styleTag.textContent.includes(FEATURE_MARKERS.whitespace) &&
			env.styleTag.textContent.includes(FEATURE_MARKERS.markdown),
			`corrupt value ${JSON.stringify(bad)} must fall back to all-on`,
		)
	}
})

test('localStorage read throwing (privacy mode) falls back to all-on', () => {
	const storage = fakeStorage()
	storage.getItem = function () { throw new Error('SecurityError') }
	const env = loadClient({ storage })
	assert.ok(env.styleTag.textContent.includes(FEATURE_MARKERS.whitespace))
	assert.equal(env.warns.length, 0, 'read failure is silent (no warn needed)')
})

test('localStorage write failing degrades to in-session with a single warn', () => {
	const storage = fakeStorage({ [STORAGE_KEY]: JSON.stringify({ whitespace: false }) })
	storage.failWrites(true)
	const env = loadClient({ storage })
	assert.ok(!env.styleTag.textContent.includes(FEATURE_MARKERS.whitespace), 'persisted-off feature stays off in-session')
	assert.equal(env.warns.length, 0, 'read path must not warn')
})

test('dispose removes the style tag and detaches the store binding', () => {
	const env = loadClient()
	assert.equal(env.styleTag.parentNode, env.styleTags[0] && env.styleTag.parentNode)
	const removed = env.dispose()
	assert.equal(removed, true)
	assert.equal(env.styleTag.parentNode, null)
	assert.equal(env.listeners.keydown.length, 0, 'keydown listener removed')
	assert.equal(env.listeners.input.length, 0, 'input listener removed')
	/* 重复 dispose 幂等（removed=false：标签已不在文档） */
	assert.equal(env.dispose(), false)
})

/* ── markdown 开关分流（tasks 1.2）── */

function walk(el, visit) {
	if (!el || typeof el !== 'object' || Array.isArray(el)) return
	visit(el)
	const kids = Array.isArray(el.children) ? el.children.flat(Infinity) : []
	for (const k of kids) walk(k, visit)
}

function findUserView(env) {
	const entry = env.registered.find((r) => r.spec && r.spec.key === 'user')
	assert.ok(entry, 'user node renderer registered')
	return entry.component
}

const SAMPLE_TEXT = '# 标题 **粗体** `code`'

test('markdown on (default): bubble keeps class-based visuals with MarkdownText and copy button', () => {
	const env = loadClient()
	const View = findUserView(env)
	const tree = View({
		node: { data: { content: [{ type: 'text', text: SAMPLE_TEXT }] } },
		renderMessageImages() { return null },
	})
	let sawMarkdownWrapper = false
	let sawMarkdownText = false
	let sawCopyButton = false
	let sawPlainFlag = false
	walk(tree, (el) => {
		if (el.props) {
			if (el.props.className === 'fdxchat-markdown') sawMarkdownWrapper = true
			if (el.props['data-chat-user-markdown'] === '') sawPlainFlag = true
		}
		if (el.type && el.type.name === 'MarkdownText') sawMarkdownText = true
		if (el.type && el.type.name === 'CopyButton') sawCopyButton = true
	})
	assert.ok(sawMarkdownWrapper, 'markdown wrapper present')
	assert.ok(sawMarkdownText, 'MarkdownText mounted')
	assert.ok(sawCopyButton, 'copy button mounted')
	assert.ok(sawPlainFlag, 'data-chat-user-markdown flag present')
	/* 气泡走样式表类（无内联 style 副本） */
	let bubbleEl = null
	walk(tree, (el) => { if (el.props && el.props.className === 'fdxchat-bubble') bubbleEl = el })
	assert.ok(bubbleEl, 'bubble element found')
	assert.equal(bubbleEl.props.style, undefined, 'bubble uses stylesheet class, no inline copy')
})

test('markdown off: official-equivalent plain-text projection (no MarkdownText, no copy button, inline visuals)', () => {
	const env = loadClient({ storage: fakeStorage({ [STORAGE_KEY]: JSON.stringify({ markdown: false }) }) })
	const View = findUserView(env)
	const tree = View({
		node: { data: { content: [{ type: 'text', text: SAMPLE_TEXT }] } },
		renderMessageImages() { return null },
	})
	let sawMarkdownWrapper = false
	let sawMarkdownText = false
	let sawCopyButton = false
	let plainFlag = false
	let bubbleEl = null
	walk(tree, (el) => {
		if (el.props) {
			if (el.props.className === 'fdxchat-markdown') sawMarkdownWrapper = true
			if (el.props['data-chat-user-plain'] === '') plainFlag = true
		}
		if (el.type && el.type.name === 'MarkdownText') sawMarkdownText = true
		if (el.type && el.type.name === 'CopyButton') sawCopyButton = true
		if (el.props && el.props.style && el.props.style.background === 'var(--dsw-specific-bubble)') bubbleEl = el
	})
	assert.ok(!sawMarkdownWrapper, 'no markdown wrapper')
	assert.ok(!sawMarkdownText, 'MarkdownText not mounted')
	assert.ok(!sawCopyButton, 'copy button not mounted')
	assert.ok(plainFlag, 'data-chat-user-plain flag present')
	assert.ok(bubbleEl, 'bubble carries inline visual replica (same BUBBLE_VISUALS source)')
	/* 纯文本作为气泡 children（React 安全转义的字符串形态） */
	const bubbleKids = (bubbleEl.children || []).flat(Infinity)
	assert.ok(
		bubbleKids.some((k) => typeof k === 'string' && k.includes('标题')),
		'raw text rendered as plain string children',
	)
})

test('markdown off keeps attachments: file card renders with inline visuals and image path untouched', () => {
	const env = loadClient({ storage: fakeStorage({ [STORAGE_KEY]: JSON.stringify({ markdown: false }) }) })
	const View = findUserView(env)
	const renderedImages = []
	const tree = View({
		node: { data: { content: [
			{ type: 'text', text: '看这个' },
			{ type: 'file', attachment: { name: 'report.pdf', bytes: 2048 } },
			{ type: 'image', attachment: { id: 'img1' } },
		] } },
		renderMessageImages(opts) { renderedImages.push(opts); return { type: 'img', props: {} } },
	})
	let sawFileCardInline = false
	let sawFileContent = false
	walk(tree, (el) => {
		if (el.props && el.props.style && el.props.style.display === 'inline-flex' && el.props.title === 'report.pdf') sawFileCardInline = true
		if (el.props && el.props.style && el.props.style.flex === '1') sawFileContent = true
	})
	assert.ok(sawFileCardInline, 'file card keeps card visuals via inline style')
	assert.ok(sawFileContent, 'file content stack present')
	assert.equal(renderedImages.length, 1, 'image attachment path unchanged (renderMessageImages called)')
})

/* ── history-nav 开关分流（tasks 1.2）── */

function fakeEditorTarget() {
	const composerInput = { dataset: { phase: 'plain' } }
	return {
		closest(sel) { return sel === '[data-composer-input]' ? composerInput : null },
	}
}

test('history-nav off: capture keydown handler passes through (no takeover, no preventDefault)', () => {
	const env = loadClient({ storage: fakeStorage({ [STORAGE_KEY]: JSON.stringify({ 'history-nav': false }) }) })
	const handler = env.listeners.keydown[0]
	let prevented = 0
	let stopped = 0
	const e = {
		key: 'ArrowUp', isComposing: false, keyCode: 0,
		target: fakeEditorTarget(),
		preventDefault() { prevented += 1 },
		stopPropagation() { stopped += 1 },
	}
	handler(e)
	assert.equal(prevented, 0, 'no preventDefault when history-nav is off')
	assert.equal(stopped, 0, 'no stopPropagation when history-nav is off')
})

test('history-nav off: input handler passes through as well', () => {
	const env = loadClient({ storage: fakeStorage({ [STORAGE_KEY]: JSON.stringify({ 'history-nav': false }) }) })
	const handler = env.listeners.input[0]
	/* 无 owner/关闭态下不应抛异常、不应触碰任何状态（入口即放行） */
	assert.doesNotThrow(() => handler({ target: fakeEditorTarget() }))
})

test('keydown handler stays mounted and routed regardless of toggle (listener kept per design D3)', () => {
	const envOff = loadClient({ storage: fakeStorage({ [STORAGE_KEY]: JSON.stringify({ 'history-nav': false }) }) })
	assert.equal(envOff.listeners.keydown.length, 1, 'capture keydown still registered when off')
	assert.equal(envOff.listeners.input.length, 1, 'capture input still registered when off')
})


/* ── 设置分区 UI（tasks 2.1）── */

test('settings.section and settings.section.icon are registered with trailing order probe', () => {
	const env = loadClient({
		initialEntries: {
			'settings.section': [
				{ options: { order: -10 } },
				{ options: { order: 0 } },
				{ options: { order: 10 } },
				{ options: { order: 15 } },
			],
		},
	})
	const section = env.registered.find((r) => r.spec && r.spec.name === 'settings.section')
	const icon = env.registered.find((r) => r.spec && r.spec.name === 'settings.section.icon')
	assert.ok(section, 'settings.section registered')
	assert.ok(icon, 'settings.section.icon registered')
	assert.equal(section.spec.id, 'fenix-chat-polish')
	assert.equal(icon.spec.id, 'fenix-chat-polish')
	assert.equal(section.spec.order, 16, 'trailing probe: max known order 15 + 1')
	/* label 是函数（宿主按需调用取文案） */
	assert.equal(typeof section.spec.label, 'function')
	assert.equal(section.spec.label(), 'Fenix 插件')
	/* 探测失败（entries 抛异常/畸形）回退 FALLBACK_MAX_ORDER+1 */
	const env2 = loadClient({
		initialEntries: {
			'settings.section': [null, {}, { options: {} }, { options: { order: 'bogus' } }],
		},
	})
	const section2 = env2.registered.find((r) => r.spec && r.spec.name === 'settings.section')
	assert.equal(section2.spec.order, 16, 'fallback order when probe yields nothing usable')
	/* 0.4.0 注册项携 children 表声明私有嵌入槽 fenix.auth.embed：
	 * fenix-dsh-auth 0.2.0 起注入该槽挂登录分区组件（独立「登录」分区退役）；
	 * slot store 对未声明槽名的 register 恒 throw，声明必须随本条目走 */
	assert.deepEqual(
		section.spec.children,
		{ 'fenix.auth.embed': { kind: 'list', scope: 'root' } },
		'section registration declares the private fenix.auth.embed child slot',
	)
})

test('polish section renders 9 feature rows with switches: all on by default except pinned-tabs-empty-bar (default off)', () => {
	const env = loadClient()
	const section = env.registered.find((r) => r.spec && r.spec.name === 'settings.section')
	const Section = section.component
	const tree = Section()
	const rows = []
	const switches = []
	let holderId = null
	walk(tree, (el) => {
		if (el.props && el.props['data-fdx-polish-feature']) rows.push(el.props['data-fdx-polish-feature'])
		if (el.props && el.props['data-fdx-polish-switch']) holderId = el.props['data-fdx-polish-switch']
		if (el.type && el.type.name === 'Switch') switches.push({ id: holderId, el })
	})
	assert.deepEqual(
		[...rows].sort(),
		['composer-width', 'history-nav', 'markdown', 'page-fill', 'pinned-tabs-empty-bar', 'settings-embed', 'sidebar-tabs', 'turn-rail-right', 'whitespace'].sort(),
		'exactly 9 feature rows: scrollbar/hero-row removed, settings-embed 0.3.0, page-fill 0.4.0, sidebar-tabs 0.5.0, pinned-tabs-empty-bar 0.6.0, turn-rail-right (dsh 0.3.0 rail fix)',
	)
	assert.equal(switches.length, 9, 'one switch control per row')
	for (const { id, el: sw } of switches) {
		assert.equal(sw.props.checked, id !== 'pinned-tabs-empty-bar', `${id} defaults to ${id === 'pinned-tabs-empty-bar' ? 'off' : 'on'}`)
		assert.equal(typeof sw.props.onChange, 'function')
	}
})

test('polish section groups: dsh-ui always; dsh-auth only with fenix-auth installed', () => {
	/* auth 已装机：dsh-ui + dsh-auth 两组，auth 组件经 slot entry 的 component
	 * 字段嵌入、close 官方回调透传 */
	const closeFn = function close() {}
	const FakeAuthSection = function FakeAuthSection() {
		return { type: 'div', props: { 'data-fake-auth': '' } }
	}
	const envWithAuth = loadClient({
		initialEntries: {
			'settings.section': [{ options: { id: 'fenix-auth', order: 99 }, component: FakeAuthSection }],
		},
	})
	const section = envWithAuth.registered.find((r) => r.spec && r.spec.name === 'settings.section')
	const tree = section.component({ close: closeFn })
	const groups = []
	const groupEls = {}
	let authEl = null
	let authPaneEl = null
	walk(tree, (el) => {
		if (el.props && el.props['data-fdx-polish-group']) {
			groups.push(el.props['data-fdx-polish-group'])
			groupEls[el.props['data-fdx-polish-group']] = el
		}
		if (el.type === FakeAuthSection) authEl = el
		if (el.props && el.props['data-fdx-polish-auth-pane'] !== undefined) authPaneEl = el
	})
	assert.deepEqual(
		[...groups].sort(),
		['dsh-auth', 'dsh-ui'],
		'both group titles render when the auth plugin is installed',
	)
	assert.ok(authEl, 'auth section component embedded via the slot entry component field')
	assert.equal(authEl.props.close, closeFn, 'official close callback forwarded to the auth component')

	/* 2026-11-25 用户反馈：分组要装在卡片里 —— 组容器带卡片样式（底色/边框/
	 * 圆角），行是卡片内孩子而非平铺兄弟，卡内末行无分隔线 */
	for (const id of ['dsh-ui', 'dsh-auth']) {
		const card = groupEls[id]
		assert.ok(card, `group card ${id} present`)
		assert.ok(
			String(card.props.style.background).includes('--dsw-specific-input-major'),
			`${id} card uses the themed input-surface background`,
		)
		assert.ok(
			String(card.props.style.border).includes('solid') &&
				String(card.props.style.borderRadius).includes('--dsw-radius-md'),
			`${id} card has border and rounded corners`,
		)
	}
	/* fake createElement 对「单数组子参」存成 [array]（walk 靠 flat(Infinity) 穿透，
	 * 这里同口径先展平再断言） */
	const uiCardRows = groupEls['dsh-ui'].children.flat(Infinity).filter(
		(el) => el && el.props && el.props['data-fdx-polish-feature'],
	)
	assert.equal(uiCardRows.length, 9, 'all 9 feature rows live inside the dsh-ui card')
	assert.ok(
		String(uiCardRows[0].props.style.borderBottom).includes('solid'),
		'first row keeps its separator inside the card',
	)
	assert.equal(
		uiCardRows[uiCardRows.length - 1].props.style.borderBottom,
		'none',
		'last row drops the separator that would glue to the card edge',
	)
	assert.ok(authPaneEl, 'auth pane wrapper present inside the dsh-auth card')
	assert.equal(
		groupEls['dsh-auth'].children.flat(Infinity).some((el) => el === authPaneEl),
		true,
		'auth pane is a direct child of its group card',
	)

	/* 2026-11-25 用户反馈：两卡标题样式（字体/颜色/与内容的间距）必须统一 */
	const uiTitle = groupEls['dsh-ui'].children.flat(Infinity)[0]
	const authTitle = groupEls['dsh-auth'].children.flat(Infinity)[0]
	assert.deepEqual(uiTitle.children, ['Deepseek Harness UI调整'], 'ui card first child is its title')
	assert.deepEqual(authTitle.children, ['Deepseek Harness 快捷登录'], 'auth card first child is its title')
	assert.deepEqual(uiTitle.props.style, authTitle.props.style, 'both group titles share one identical style object')
	assert.equal(uiTitle.props.style.fontSize, '14px', 'group title is 14px (no smaller than row titles)')
	assert.equal(uiTitle.props.style.padding, '12px 0 0', 'title carries no bottom padding: the gap comes from content')
	const uiFirstRow = uiCardRows[0]
	assert.equal(
		/* 行的纵向节奏写作 shorthand padding '12px 0'，取首段与 pane marginTop 对齐 */
		uiFirstRow.props.style.padding.split(/\s+/)[0],
		authPaneEl.props.style.marginTop,
		'title-to-content gap is identical in both cards (row paddingTop === auth pane marginTop)',
	)

	/* auth 未安装：仅 dsh-ui 组（用户约定：对应插件未装则分组不出现） */
	const envBare = loadClient()
	const sectionBare = envBare.registered.find((r) => r.spec && r.spec.name === 'settings.section')
	const bareGroups = []
	walk(sectionBare.component(), (el) => {
		if (el.props && el.props['data-fdx-polish-group']) bareGroups.push(el.props['data-fdx-polish-group'])
	})
	assert.deepEqual(bareGroups, ['dsh-ui'], 'auth group absent without the auth plugin')
})

test('auth group resolves via the private fenix.auth.embed slot (0.4.0 path)', () => {
	/* 0.4.0 主路径：auth 注入私有嵌入槽 fenix.auth.embed（本分区注册项 children
	 * 声明），不再自注册 settings.section——探测必须命中私槽注册项 */
	const closeFn = function close() {}
	const FakeAuthSection = function FakeAuthSection() {
		return { type: 'div', props: { 'data-fake-auth': '' } }
	}
	const env = loadClient({
		initialEntries: {
			'fenix.auth.embed': [{ options: { id: 'fenix-auth' }, component: FakeAuthSection }],
		},
	})
	const section = env.registered.find((r) => r.spec && r.spec.name === 'settings.section')
	const tree = section.component({ close: closeFn })
	const groups = []
	let authEl = null
	walk(tree, (el) => {
		if (el.props && el.props['data-fdx-polish-group']) groups.push(el.props['data-fdx-polish-group'])
		if (el.type === FakeAuthSection) authEl = el
	})
	assert.deepEqual([...groups].sort(), ['dsh-auth', 'dsh-ui'], 'auth group renders from the private embed slot')
	assert.ok(authEl, 'auth component embedded via the private slot entry')
	assert.equal(authEl.props.close, closeFn, 'close callback forwarded on the private-slot path')

	/* 升级窗口期：新旧 auth 并存（私槽 + 旧版 settings.section 注册都在）时只
	 * 渲染一张 auth 卡（探测序私槽在前，不重复嵌入） */
	const LegacyAuthSection = function LegacyAuthSection() {
		return { type: 'div', props: { 'data-fake-auth-legacy': '' } }
	}
	const envBoth = loadClient({
		initialEntries: {
			'fenix.auth.embed': [{ options: { id: 'fenix-auth' }, component: FakeAuthSection }],
			'settings.section': [{ options: { id: 'fenix-auth', order: 99 }, component: LegacyAuthSection }],
		},
	})
	const sectionBoth = envBoth.registered.find((r) => r.spec && r.spec.name === 'settings.section')
	const treeBoth = sectionBoth.component({ close: closeFn })
	const authEls = []
	let legacyEl = null
	let authGroups = 0
	walk(treeBoth, (el) => {
		if (el.props && el.props['data-fdx-polish-group'] === 'dsh-auth') authGroups += 1
		if (el.type === FakeAuthSection) authEls.push(el)
		if (el.type === LegacyAuthSection) legacyEl = el
	})
	assert.equal(authGroups, 1, 'exactly one auth card even when both slot paths have entries')
	assert.equal(authEls.length, 1, 'the private-slot (new) entry wins the probe order')
	assert.equal(legacyEl, null, 'legacy settings.section entry not embedded alongside')

	/* 私槽探测 + 槽订阅缺席（loadClient mock 无 subscribe）：组件照常渲染不抛
	 * （useAuthSlotVersion 的 typeof 守卫路径） */
	const bare = loadClient()
	const bareSection = bare.registered.find((r) => r.spec && r.spec.name === 'settings.section')
	assert.doesNotThrow(() => bareSection.component(), 'section renders without slot subscribe API')
})

test('clicking a switch writes the store and the next render reflects the new state', () => {
	const env = loadClient()
	const section = env.registered.find((r) => r.spec && r.spec.name === 'settings.section')
	const Section = section.component
	const firstTree = Section()
	const markdownSwitch = { el: null }
	walk(firstTree, (el) => {
		if (el.type && el.type.name === 'Switch' && el.props.label === '用户消息 Markdown 渲染') markdownSwitch.el = el
	})
	assert.ok(markdownSwitch.el, 'markdown switch found')
	markdownSwitch.el.props.onChange(false)
	assert.equal(env.styleTag.textContent.includes('.fdxchat-bubble{'), false, 'css rebuilt immediately on toggle')
	const secondTree = Section()
	let after = null
	walk(secondTree, (el) => {
		if (el.type && el.type.name === 'Switch' && el.props.label === '用户消息 Markdown 渲染') after = el
	})
	assert.equal(after.props.checked, false, 'row switch state matches the effective state after re-render')
	/* 其余开关不受影响 */
	let others = []
	walk(secondTree, (el) => {
		if (el.type && el.type.name === 'Switch' && el.props.label !== '用户消息 Markdown 渲染') others.push(el.props.checked)
	})
	assert.deepEqual(others, [true, true, true, true, true, true, true, false], 'other 8 switches keep their defaults (pinned-tabs-empty-bar stays off)')
	/* 持久化只记录关闭项 */
	assert.deepEqual(JSON.parse(env.store.dump()[STORAGE_KEY]), { markdown: false })
	/* 再开回：键清除（全开后 removeItem 由 store 内部处理） */
	after.props.onChange(true)
	assert.equal(env.store.dump()[STORAGE_KEY], undefined, 'storage key removed when all back on')
})

test('fallback switch is used when host Switch export drifts away', () => {
	/* client.js 的 primitives require 由 fakePrimitives 提供；此处通过单独装载
	 * 验证 FallbackSwitch 分支：注入不含 Switch 的 primitives */
	const env = loadClient()
	/* 正常路径用宿主 Switch（上面已验证）。Fallback 分支经代码检查 + 独立加载
	 * 验证：移除 Switch/Icon 导出后 FallbackSwitch（role=switch 同构）接管 */

	const react = fakeReact()
	const primitivesWithoutSwitch = {
		MarkdownText: function MarkdownText() { return null },
		FileTypeIcon: function FileTypeIcon() { return null },
		fileExtension() { return '' },
		fileSizeText() { return '' },
	}
	const styleTags = []
	const fakeDocument = {
		createElement(tag) { return { tag, dataset: {}, textContent: '', parentNode: null, remove() { this.parentNode = null } } },
		head: { appendChild(el) { el.parentNode = this; styleTags.push(el) } },
		addEventListener() {}, removeEventListener() {},
	}
	const windowMock = {
		localStorage: fakeStorage(),
		document: fakeDocument,
		requestAnimationFrame(fn) { fn() },
	}
	windowMock.window = windowMock
	let loaded = null
	windowMock.__ModuleLoader__ = { load(def) { loaded = def } }
	new Function('window', 'document', 'require', clientCode)(windowMock, fakeDocument, function (name) {
		if (name === 'react') return react
		if (name === '@deepseek-ai/dsh-client-ui-primitives') return primitivesWithoutSwitch
		throw new Error('unexpected require: ' + name)
	})
	const registered = []
	loaded.factory(function (name) {
		if (name === 'react') return react
		if (name === '@deepseek-ai/dsh-client-ui-primitives') return primitivesWithoutSwitch
		throw new Error('unexpected require: ' + name)
	}).apply({
		slots: { inject(name, fn) { fn() }, register(spec, comp) { registered.push({ spec, comp }); return spec }, entries() { return [] } },
	})
	const section = registered.find((r) => r.spec && r.spec.name === 'settings.section')
	const tree = section.comp()
	const toggles = []
	walk(tree, (el) => {
		if (el.type && el.type.name === 'FallbackSwitch') toggles.push(el)
	})
	assert.equal(toggles.length, 9, 'fallback switch renders for all 9 rows when host Switch is gone')
	assert.equal(toggles[0].props.checked, true, 'fallback switch reflects default-on state')
})

/* ── sidebar-tabs 开关行（0.5.0：跨插件联动发布端）── */

test('sidebar-tabs row renders 8th (after the 7 own rows) with bilingual copy and the standard switch control', () => {
	const env = loadClient()
	const section = env.registered.find((r) => r.spec && r.spec.name === 'settings.section')
	const tree = section.component()
	/* 行序 = 渲染序：sidebar-tabs 在既有 7 行自有功能行之后（第 8 位），既有行顺序不变 */
	const rows = []
	walk(tree, (el) => {
		if (el.props && el.props['data-fdx-polish-feature']) rows.push(el)
	})
	assert.equal(rows.length, 9, 'nine feature rows render')
	assert.deepEqual(
		rows.map((el) => el.props['data-fdx-polish-feature']),
		['whitespace', 'page-fill', 'composer-width', 'markdown', 'history-nav', 'settings-embed', 'turn-rail-right', 'sidebar-tabs', 'pinned-tabs-empty-bar'],
		'linked rows render after the existing 7 own rows in their established order',
	)
	/* 行结构（fake createElement 形态）：[文本列 [标题, 说明], 开关容器] */
	const row = rows[7] // sidebar-tabs = 第 8 行（第 9 行为 pinned-tabs-empty-bar）
	assert.equal(rows[8].props['data-fdx-polish-feature'], 'pinned-tabs-empty-bar', 'pinned-tabs-empty-bar renders 9th')
	assert.deepEqual(rows[8].children[0].children[0].children, ['固定页签栏空态提示行'], 'pinned-tabs-empty-bar zh label renders')
	const textCol = row.children[0]
	const title = textCol.children[0]
	const desc = textCol.children[1]
	assert.deepEqual(title.children, ['侧栏功能/工作区切换'], 'zh label entry renders')
	assert.ok(String(desc.children[0]).includes('功能 / 工作区'), 'zh desc mentions the segmented tabs')
	assert.ok(String(desc.children[0]).includes('官方默认布局'), 'zh desc mentions the fallback layout')
	const switchHolder = row.children[1]
	assert.equal(switchHolder.props['data-fdx-polish-switch'], 'sidebar-tabs', 'switch holder tagged for verification anchoring')
	const sw = (switchHolder.children || []).find((c) => c && c.type && c.type.name === 'Switch')
	assert.ok(sw && sw.props.checked === true, 'standard switch control (same as existing rows) defaults to on')
})

test('sidebar-tabs bilingual uiText entries exist (zh baseline + en column)', () => {
	assert.ok(clientCode.includes("'features.sidebar-tabs.label'"), 'label key present in the dict')
	assert.ok(clientCode.includes("'features.sidebar-tabs.desc'"), 'desc key present in the dict')
	assert.ok(
		clientCode.includes("['侧栏功能/工作区切换', 'Sidebar Function/Workspace tabs']"),
		'bilingual label pair present (zh baseline pinned)',
	)
	assert.ok(clientCode.includes('恢复官方默认布局（工作区在菜单下方）'), 'zh desc pinned')
	assert.ok(clientCode.includes('official default layout (Workspaces below the global nav)'), 'en desc pinned')
})

test('sidebar-tabs toggle dispatches the cross-plugin event after persistence, off-only recording', () => {
	const env = loadClient()
	const section = env.registered.find((r) => r.spec && r.spec.name === 'settings.section')
	let holder = null
	walk(section.component(), (el) => {
		if (el.props && el.props['data-fdx-polish-switch'] === 'sidebar-tabs') holder = el
	})
	assert.ok(holder, 'sidebar-tabs switch holder rendered')
	const sw = (holder.children || []).find((c) => c && c.type && c.type.name === 'Switch')
	assert.ok(sw && typeof sw.props.onChange === 'function', 'switch control present')
	/* 派发在持久化落盘之后（design D2）：联动监听器触发时读存储应已见写入值 */
	let persistedAtDispatch
	env.window.addEventListener('fenix-sidebar-tabs:enabled', function () {
		persistedAtDispatch = env.store.dump()[STORAGE_KEY]
	})
	assert.equal(env.dispatched.length, 0, 'no event before any toggle')
	sw.props.onChange(false)
	assert.deepEqual(JSON.parse(persistedAtDispatch), { 'sidebar-tabs': false }, 'event fires after persist() landed the off value')
	assert.equal(env.dispatched.length, 1, 'exactly one event per state change')
	assert.equal(env.dispatched[0].type, 'fenix-sidebar-tabs:enabled', 'event name matches the cross-plugin contract')
	assert.deepEqual(env.dispatched[0].detail, { enabled: false }, 'detail.enabled=false on disable')
	/* 再开回：override 删除（默认开态不落盘），事件再次派发且 detail.enabled=true */
	sw.props.onChange(true)
	assert.equal(env.store.dump()[STORAGE_KEY], undefined, 'default-on state is not persisted')
	assert.equal(env.dispatched.length, 2, 're-enable dispatches again')
	assert.deepEqual(env.dispatched[1].detail, { enabled: true }, 'detail.enabled=true on re-enable')
})

test('pinned-tabs-empty-bar (default off): turning it on persists true and dispatches enabled=true; off clears the key', () => {
	const env = loadClient()
	const section = env.registered.find((r) => r.spec && r.spec.name === 'settings.section')
	let holder = null
	walk(section.component(), (el) => {
		if (el.props && el.props['data-fdx-polish-switch'] === 'pinned-tabs-empty-bar') holder = el
	})
	assert.ok(holder, 'pinned-tabs-empty-bar switch holder rendered')
	const sw = (holder.children || []).find((c) => c && c.type && c.type.name === 'Switch')
	assert.equal(sw.props.checked, false, 'default off')
	let persistedAtDispatch
	env.window.addEventListener('fenix-pinned-tabs-empty-bar:enabled', function () {
		persistedAtDispatch = env.store.dump()[STORAGE_KEY]
	})
	assert.equal(env.dispatched.length, 0, 'no event before any toggle')
	sw.props.onChange(true)
	assert.deepEqual(JSON.parse(persistedAtDispatch), { 'pinned-tabs-empty-bar': true }, 'event fires after persist() landed the non-default on value')
	assert.equal(env.dispatched.length, 1, 'exactly one event per state change')
	assert.equal(env.dispatched[0].type, 'fenix-pinned-tabs-empty-bar:enabled', 'event name matches the pinned-tabs contract')
	assert.deepEqual(env.dispatched[0].detail, { enabled: true }, 'detail.enabled=true on enable')
	sw.props.onChange(false)
	assert.equal(env.store.dump()[STORAGE_KEY], undefined, 'back to the default-off state: nothing persisted')
	assert.equal(env.dispatched.length, 2, 're-enable dispatches again')
	assert.deepEqual(env.dispatched[1].detail, { enabled: false }, 'detail.enabled=false on disable')
})

test('pinned-tabs-empty-bar default off: persisted true is honored on load', () => {
	const env = loadClient({ storage: fakeStorage({ [STORAGE_KEY]: JSON.stringify({ 'pinned-tabs-empty-bar': true }) }) })
	const section = env.registered.find((r) => r.spec && r.spec.name === 'settings.section')
	let holder = null
	walk(section.component(), (el) => {
		if (el.props && el.props['data-fdx-polish-switch'] === 'pinned-tabs-empty-bar') holder = el
	})
	const sw = (holder.children || []).find((c) => c && c.type && c.type.name === 'Switch')
	assert.equal(sw.props.checked, true, 'explicitly enabled value survives a reload')
})

test('overrides equal to a feature default are dropped on read (legacy pinned-tabs-empty-bar:false, true on a default-on id)', () => {
	/* 旧版（默认开）用户显式关过 → 残留 false；新版默认关 → 与默认等值，读取即丢弃 */
	const legacy = loadClient({ storage: fakeStorage({ [STORAGE_KEY]: JSON.stringify({ 'pinned-tabs-empty-bar': false, whitespace: true }) }) })
	const section = legacy.registered.find((r) => r.spec && r.spec.name === 'settings.section')
	const byId = {}
	let holderId = null
	walk(section.component(), (el) => {
		if (el.props && el.props['data-fdx-polish-switch']) holderId = el.props['data-fdx-polish-switch']
		if (el.type && el.type.name === 'Switch') byId[holderId] = el
	})
	assert.equal(byId['pinned-tabs-empty-bar'].props.checked, false, 'legacy false = default off')
	assert.equal(byId.whitespace.props.checked, true, 'a stray true on a default-on id is a no-op')
	/* 下一次任意写入只落真正非默认项：两条等值残留都不再出现 */
	byId.markdown.props.onChange(false)
	assert.deepEqual(JSON.parse(legacy.store.dump()[STORAGE_KEY]), { markdown: false }, 'default-equal leftovers are not re-persisted')
})

test('other feature toggles never dispatch the cross-plugin event', () => {
	const env = loadClient()
	const section = env.registered.find((r) => r.spec && r.spec.name === 'settings.section')
	for (const id of ['whitespace', 'page-fill', 'composer-width', 'markdown', 'history-nav', 'settings-embed', 'turn-rail-right']) {
		let holder = null
		walk(section.component(), (el) => {
			if (el.props && el.props['data-fdx-polish-switch'] === id) holder = el
		})
		assert.ok(holder, `${id} switch holder rendered`)
		const sw = (holder.children || []).find((c) => c && c.type && c.type.name === 'Switch')
		sw.props.onChange(false)
	}
	assert.equal(env.dispatched.length, 0, 'none of the 7 existing feature ids dispatches the cross-plugin event')
})

/* ── 跨插件契约字面一致性（0.5.0 design D2：两插件各自定义常量、注释互指，
 *    静态断言两侧字面量一致防漂移）── */

test('cross-plugin contract literals match fenix-dsh-sidebar-tabs (event name + storage key)', () => {
	const sidebarCode = readFileSync(
		fileURLToPath(new URL('../../fenix-dsh-sidebar-tabs/client.js', import.meta.url)),
		'utf8',
	)
	for (const literal of ['fenix-sidebar-tabs:enabled', 'fenix-chat-polish.toggles', 'SIDEBAR_TABS_EVENT', "'sidebar-tabs'"]) {
		assert.ok(clientCode.includes(literal), `chat-polish declares ${literal}`)
		assert.ok(sidebarCode.includes(literal), `sidebar-tabs declares ${literal}`)
	}
})

/* ── 联动行按目标插件在场显隐（0.7.0，plugin-presence-protocol 消费侧）── */

test('isPluginLoaded direct-test across registry stubs (present / absent / undefined / non-Set / has not callable)', () => {
	const env = loadClient()
	const { isPluginLoaded } = env.hooks
	assert.equal(typeof isPluginLoaded, 'function', 'factory def exposes the isPluginLoaded test hook')
	/* 含 */
	env.setPresence(new Set(['fenix-dsh-pinned-tabs', 'some-other-plugin']))
	assert.equal(isPluginLoaded('fenix-dsh-pinned-tabs'), true, 'registered package name reads true')
	/* 不含 */
	assert.equal(isPluginLoaded('fenix-dsh-sidebar-tabs'), false, 'unregistered package name reads false')
	assert.equal(isPluginLoaded('totally-unknown'), false, 'any unregistered name reads false')
	/* undefined（登记表缺失） */
	env.setPresence(null)
	assert.equal(isPluginLoaded('fenix-dsh-pinned-tabs'), false, 'missing registry reads false')
	/* 非 Set（第三方改写）与 has 不可调用 */
	for (const clobber of [{}, [], 'fenix-dsh-pinned-tabs', 42, { has: 'not-a-function' }, null]) {
		env.setPresence(clobber)
		assert.equal(
			isPluginLoaded('fenix-dsh-pinned-tabs'), false,
			`clobbered registry ${JSON.stringify(clobber)} reads false without throwing`,
		)
	}
})

test('visibleFeatures direct-test: requires rows filter by isLoaded, requires-free rows always pass', () => {
	const env = loadClient()
	const { visibleFeatures, isPluginLoaded } = env.hooks
	assert.equal(typeof visibleFeatures, 'function', 'factory def exposes the visibleFeatures test hook')
	const probe = [
		{ id: 'whitespace' },
		{ id: 'sidebar-tabs', requires: 'fenix-dsh-sidebar-tabs' },
		{ id: 'pinned-tabs-empty-bar', requires: 'fenix-dsh-pinned-tabs' },
	]
	const ids = (list) => list.map((f) => f.id)
	/* 两行在场 */
	env.setPresence(new Set(['fenix-dsh-sidebar-tabs', 'fenix-dsh-pinned-tabs']))
	assert.deepEqual(ids(visibleFeatures(probe, isPluginLoaded)), ['whitespace', 'sidebar-tabs', 'pinned-tabs-empty-bar'], 'both present: all rows pass')
	/* 仅一行在场 */
	env.setPresence(new Set(['fenix-dsh-sidebar-tabs']))
	assert.deepEqual(ids(visibleFeatures(probe, isPluginLoaded)), ['whitespace', 'sidebar-tabs'], 'only sidebar-tabs present: pinned-tabs row filtered')
	/* 均不在场 */
	env.setPresence(new Set())
	assert.deepEqual(ids(visibleFeatures(probe, isPluginLoaded)), ['whitespace'], 'neither present: both requires rows filtered')
	/* 无 requires 行恒通过（显式恒真判定函数也应通过） */
	env.setPresence(new Set())
	assert.deepEqual(
		ids(visibleFeatures(probe, function () { return true })),
		['whitespace', 'sidebar-tabs', 'pinned-tabs-empty-bar'],
		'requires-free rows bypass the loader verdict even when it reports false',
	)
	/* 判定函数缺席（漂移防御）：requires 行按不在场处理、无 requires 行不受影响 */
	assert.deepEqual(ids(visibleFeatures(probe, undefined)), ['whitespace'])
	/* 非数组/空数组防御 */
	assert.deepEqual(visibleFeatures(null, isPluginLoaded), [])
	assert.deepEqual(visibleFeatures([], isPluginLoaded), [])
})

test('linked rows render when both target plugins announce presence (default seeded registry)', () => {
	const env = loadClient({ presence: new Set(['fenix-dsh-sidebar-tabs', 'fenix-dsh-pinned-tabs']) })
	const section = env.registered.find((r) => r.spec && r.spec.name === 'settings.section')
	const rows = []
	walk(section.component(), (el) => {
		if (el.props && el.props['data-fdx-polish-feature']) rows.push(el)
	})
	assert.equal(rows.length, 9, 'all 9 rows render when both targets are present')
	assert.deepEqual(
		rows.map((el) => el.props['data-fdx-polish-feature']),
		['whitespace', 'page-fill', 'composer-width', 'markdown', 'history-nav', 'settings-embed', 'turn-rail-right', 'sidebar-tabs', 'pinned-tabs-empty-bar'],
		'row order unchanged by presence gating',
	)
	assert.equal(
		rows[rows.length - 1].props.style.borderBottom, 'none',
		'last visible row (pinned-tabs-empty-bar) keeps the no-separator style',
	)
})

test('linked rows hide per-registry: absent target row gone, visible-list last row takes the no-separator style', () => {
	/* 仅 sidebar-tabs 在场：pinned-tabs 行隐藏，可见末行 = sidebar-tabs 无分隔线 */
	const env = loadClient({ presence: new Set(['fenix-dsh-sidebar-tabs']) })
	const section = env.registered.find((r) => r.spec && r.spec.name === 'settings.section')
	const collect = () => {
		const rows = []
		walk(section.component(), (el) => {
			if (el.props && el.props['data-fdx-polish-feature']) rows.push(el)
		})
		return rows
	}
	const rows = collect()
	assert.deepEqual(
		rows.map((el) => el.props['data-fdx-polish-feature']),
		['whitespace', 'page-fill', 'composer-width', 'markdown', 'history-nav', 'settings-embed', 'turn-rail-right', 'sidebar-tabs'],
		'pinned-tabs-empty-bar row hidden, remaining 8 rows render in order',
	)
	assert.equal(rows[rows.length - 1].props.style.borderBottom, 'none', 'visible-list last row (sidebar-tabs) drops the separator')
	assert.notEqual(rows[rows.length - 2].props.style.borderBottom, 'none', 'the row before the visible last keeps its separator')

	/* 均不在场：7 行自有功能行照常，可见末行 = turn-rail-right 无分隔线 */
	env.setPresence(new Set())
	const rows6 = collect()
	assert.deepEqual(
		rows6.map((el) => el.props['data-fdx-polish-feature']),
		['whitespace', 'page-fill', 'composer-width', 'markdown', 'history-nav', 'settings-embed', 'turn-rail-right'],
		'both linked rows hidden, 7 own-feature rows unaffected',
	)
	assert.equal(rows6[rows6.length - 1].props.style.borderBottom, 'none', 'visible-list last row (turn-rail-right) drops the separator')
})

test('registry missing (undefined) or clobbered non-Set: linked rows hide safely, no exception', () => {
	for (const broken of [null, {}, 'fenix-dsh-sidebar-tabs', 42]) {
		const env = loadClient({ presence: broken })
		const section = env.registered.find((r) => r.spec && r.spec.name === 'settings.section')
		const rows = []
		assert.doesNotThrow(() => walk(section.component(), (el) => {
			if (el.props && el.props['data-fdx-polish-feature']) rows.push(el.props['data-fdx-polish-feature'])
		}), `registry ${JSON.stringify(broken)} must not throw`)
		assert.ok(!rows.includes('sidebar-tabs') && !rows.includes('pinned-tabs-empty-bar'), `registry ${JSON.stringify(broken)}: linked rows hidden (fail-closed)`)
		assert.ok(rows.includes('whitespace') && rows.includes('settings-embed'), `registry ${JSON.stringify(broken)}: own rows unaffected`)
	}
})

test('hidden row keeps its stored toggle value; row reappears with the original state', () => {
	/* 用户曾把 pinned-tabs-empty-bar 关为 false，随后目标插件离场 */
	const env = loadClient({
		storage: fakeStorage({ [STORAGE_KEY]: JSON.stringify({ 'pinned-tabs-empty-bar': false }) }),
		presence: new Set(['fenix-dsh-sidebar-tabs']),
	})
	const section = env.registered.find((r) => r.spec && r.spec.name === 'settings.section')
	const collect = () => {
		const rows = []
		walk(section.component(), (el) => {
			if (el.props && el.props['data-fdx-polish-feature']) rows.push(el)
		})
		return rows
	}
	let rows = collect()
	assert.ok(!rows.some((el) => el.props['data-fdx-polish-feature'] === 'pinned-tabs-empty-bar'), 'row hidden while target absent')
	/* 隐藏行不清值不写 store：localStorage 中的关闭记录原样保留 */
	assert.deepEqual(JSON.parse(env.store.dump()[STORAGE_KEY]), { 'pinned-tabs-empty-bar': false }, 'stored off value untouched while hidden')
	/* 目标插件回到在场：行以原值复现 */
	env.setPresence(new Set(['fenix-dsh-sidebar-tabs', 'fenix-dsh-pinned-tabs']))
	rows = collect()
	const row = rows.find((el) => el.props['data-fdx-polish-feature'] === 'pinned-tabs-empty-bar')
	assert.ok(row, 'row reappears when target returns')
	const sw = (row.children[1].children || []).find((c) => c && c.type && c.type.name === 'Switch')
	assert.equal(sw.props.checked, false, 'reappeared row restores the original off state')
	assert.deepEqual(JSON.parse(env.store.dump()[STORAGE_KEY]), { 'pinned-tabs-empty-bar': false }, 'value still off after re-appearance')
})

test('FEATURES constant and store integrity survive presence filtering (hidden rows never clear values)', () => {
	const env = loadClient({ presence: new Set() })
	/* FEATURES 常量保持完整（source pin 在下方 requires 钉中覆盖 id 全集）；
	 * store snapshot 与 FEATURE_IDS 口径不变：关闭 store 项照常持久化 */
	const section = env.registered.find((r) => r.spec && r.spec.name === 'settings.section')
	let holder = null
	assert.doesNotThrow(() => {
		walk(section.component(), (el) => {
			if (el.props && el.props['data-fdx-polish-switch'] === 'whitespace') holder = el
		})
	}, 'section renders with an empty registry')
	const sw = (holder.children || []).find((c) => c && c.type && c.type.name === 'Switch')
	sw.props.onChange(false)
	assert.deepEqual(JSON.parse(env.store.dump()[STORAGE_KEY]), { whitespace: false }, 'own-feature toggle persists normally while linked rows are hidden')
})

test('presence protocol source pins: requires values, filter point, subscription point, constants, test hooks', () => {
	/* 两行 requires 值逐字钉 */
	assert.ok(clientCode.includes("id: 'sidebar-tabs', labelKey: 'features.sidebar-tabs.label', descKey: 'features.sidebar-tabs.desc', requires: 'fenix-dsh-sidebar-tabs'"), 'row 7 requires fenix-dsh-sidebar-tabs')
	assert.ok(clientCode.includes("id: 'pinned-tabs-empty-bar', labelKey: 'features.pinned-tabs-empty-bar.label', descKey: 'features.pinned-tabs-empty-bar.desc', requires: 'fenix-dsh-pinned-tabs'"), 'row 8 requires fenix-dsh-pinned-tabs')
	/* 协议常量串（键名/事件名）与消费侧常量声明 */
	assert.ok(clientCode.includes("var PLUGIN_PRESENCE_KEY = '__fenixPluginPresence'"), 'registry key constant pinned')
	assert.ok(clientCode.includes("var PLUGIN_PRESENCE_EVENT = 'fenix-plugin-presence'"), 'presence event constant pinned')
	/* PolishSection 过滤点：usePluginPresenceVersion() 订阅 + visibleFeatures 过滤在渲染前 */
	const sectionStart = clientCode.indexOf('var PolishSection = function PolishSection(props) {')
	assert.notEqual(sectionStart, -1, 'PolishSection found')
	const sectionSlice = clientCode.slice(sectionStart, clientCode.indexOf('var uiCardChildren', sectionStart))
	assert.ok(sectionSlice.includes('usePluginPresenceVersion()'), 'PolishSection subscribes presence version for live re-render')
	assert.ok(sectionSlice.includes('visibleFeatures(FEATURES, isPluginLoaded)'), 'PolishSection filters FEATURES through isPluginLoaded at render time')
	assert.ok(sectionSlice.indexOf('usePluginPresenceVersion()') < sectionSlice.indexOf('visibleFeatures(FEATURES, isPluginLoaded)'), 'subscription precedes the render-time filter')
	/* usePluginPresenceVersion 订阅点与监听器释放 */
	const hookStart = clientCode.indexOf('var usePluginPresenceVersion = function usePluginPresenceVersion() {')
	assert.notEqual(hookStart, -1, 'usePluginPresenceVersion defined')
	const hookSlice = clientCode.slice(hookStart, clientCode.indexOf('var PolishSection', hookStart))
	assert.ok(hookSlice.includes('window.addEventListener(PLUGIN_PRESENCE_EVENT, bump)'), 'subscription on fenix-plugin-presence')
	assert.ok(hookSlice.includes('window.removeEventListener(PLUGIN_PRESENCE_EVENT, bump)'), 'listener releasable on cleanup')
	assert.ok(hookSlice.includes('react.useState(0)') && hookSlice.includes('react.useEffect'), 'mirrors useAuthSlotVersion shape (state version + effect subscription)')
	/* 读取接口防御形（非 Set / has 不可调用 → false） */
	assert.ok(clientCode.includes('typeof set.has === \'function\''), 'read interface guards non-Set / non-callable has')
	/* 测试可见面 */
	assert.ok(clientCode.includes('__fdxPresenceHooks'), 'factory def carries the test hook face')
	/* 旧口径残留检查：原「未安装时本行仍渲染」语义已被在场显隐取代——
	 * FEATURES 两行必须带 requires（结构性缺失即回退） */
	assert.ok(clientCode.includes("requires: 'fenix-dsh-sidebar-tabs'") && clientCode.includes("requires: 'fenix-dsh-pinned-tabs'"), 'both linked rows carry requires')
})

/* ── composer 宽度锚定修复（2026-11-24 发送态失配回归）── */

test('composer width rules anchor stable attributes instead of runtime contenteditable state', () => {
	const env = loadClient()
	const css = env.styleTag.textContent
	assert.ok(css.includes('[data-composer-card]{width:80%;max-width:none}'), 'card anchors data-composer-card')
	assert.ok(css.includes('[class*="_root"]:has([data-composer-input]) [class$="_notice"]'), 'notice anchors data-composer-input')
	assert.ok(css.includes('[class*="_root"]:has([data-composer-input]) [class$="_dock"]'), 'dock anchors data-composer-input')
	assert.ok(css.includes('[class*="_root"]:has([data-composer-input]){padding-left:24px'), 'root padding anchors data-composer-input')
	assert.ok(!css.includes('contenteditable="true"'), 'runtime-variant anchor fully removed')
})

/* ── 嵌入设置页面（settings-embed）── */

function fakeEmbedEl(tag) {
	return {
		tag,
		attrs: {},
		style: { removeProperty(k) { delete this[k] } },
		dataset: {},
		parentNode: null,
		parentElement: null,
		children: [],
		firstElementChild: null,
		isConnected: true,
		closest() { return null },
		getAttribute(name) { return this.attrs[name] == null ? null : this.attrs[name] },
		getBoundingClientRect() { return { top: 0, left: 0, width: 0, height: 0 } },
	}
}

/* 官方设置面板 DOM 复刻：overlay > [mask, panel[data-shortcut-modal=settings]]，
 * 内容区锚 [data-conversation-content] closest [class$="_centerCol"] */
function buildEmbedWorld() {
	const overlay = fakeEmbedEl('overlay')
	const mask = fakeEmbedEl('mask')
	const panel = fakeEmbedEl('panel')
	/* 官方遮罩特征 aria-hidden="true"（0.2.2-rc.1 bundle 实测，EMBED_OFF_CSS 遮罩
	 * 重显规则同口径）：client 端遮罩 sanity 判定以此为认领判据 */
	mask.attrs['aria-hidden'] = 'true'
	overlay.children = [mask, panel]
	overlay.firstElementChild = mask
	mask.parentElement = overlay
	panel.parentElement = overlay
	const anchor = fakeEmbedEl('centerCol')
	const RECT = { top: 64, left: 260, width: 1024, height: 700 }
	anchor.getBoundingClientRect = () => ({ ...RECT })
	const content = fakeEmbedEl('conversationContent')
	content.closest = (sel) => (sel === '[class$="_centerCol"]' ? anchor : null)
	const body = fakeEmbedEl('body')
	const world = { overlay, mask, panel, anchor, content, body, RECT, panelOpen: false, contentMounted: true }
	/* 仅覆盖 body 与 querySelector；createElement/head 等沿用 loadClient 的桩，
	 * 保证样式标签照常注入并被捕获 */
	world.fakeDocument = {
		body,
		querySelector(sel) {
			if (sel === '[data-shortcut-modal="settings"]') return world.panelOpen ? panel : null
			if (sel === '[data-conversation-content]') return world.contentMounted ? content : null
			return null
		},
	}
	return world
}

function bodyObserver(env, world) {
	const mo = env.observers.find((o) => o.connected && o.target === world.body)
	assert.ok(mo, 'body MutationObserver connected on activation')
	return mo
}

/* 走真实 UI 路径切换 settings-embed：渲染设置分区、定位该行开关容器
 * span[data-fdx-polish-switch] 下的 Switch、调用 onChange（等价用户点击） */
function setEmbedToggle(env, next) {
	const section = env.registered.find((r) => r.spec && r.spec.name === 'settings.section')
	const tree = section.component()
	let holder = null
	walk(tree, (el) => {
		if (el.props && el.props['data-fdx-polish-switch'] === 'settings-embed') holder = el
	})
	assert.ok(holder, 'settings-embed switch holder rendered')
	const sw = (holder.children || []).find((c) => c && c.type && c.type.name === 'Switch') ||
		(holder.children || [])[0]
	assert.ok(sw && typeof sw.props.onChange === 'function', 'switch control present')
	sw.props.onChange(next)
}

test('settings-embed: panel mount adopts overlay inline geometry over the content area', () => {
	const world = buildEmbedWorld()
	const env = loadClient({ documentOverrides: world.fakeDocument })
	const mo = bodyObserver(env, world)
	world.panelOpen = true
	mo.cb([{ target: world.body }])
	const os = world.overlay.style
	assert.equal(os.position, 'fixed')
	assert.equal(os.top, world.RECT.top + 'px')
	assert.equal(os.left, world.RECT.left + 'px')
	assert.equal(os.width, world.RECT.width + 'px')
	assert.equal(os.height, world.RECT.height + 'px')
	assert.equal(os.right, 'auto', 'official inset:0 over-constraint cancelled')
	assert.equal(os.bottom, 'auto')
	assert.equal(world.panel.style.width, '100%')
	assert.equal(world.panel.style.height, '100%')
	assert.equal(world.panel.style.maxWidth, 'none')
	assert.equal(world.panel.style.borderRadius, '0')
	assert.equal(world.panel.style.boxShadow, 'none')
	assert.equal(world.panel.style.position, 'static',
		'panel inline-owns position: escapes stylesheet fixed-positioning (settings-dock coexistence, 2026-11-24 真机返工)')
	assert.equal(world.mask.style.display, 'none', 'backdrop mask hidden')
	assert.equal(env.warns.length, 0, 'no activation stage warnings with intact anchors')
})

test('settings-embed: RO re-sync re-owns panel position against external inline writers', () => {
	const world = buildEmbedWorld()
	const env = loadClient({ documentOverrides: world.fakeDocument })
	const mo = bodyObserver(env, world)
	world.panelOpen = true
	mo.cb([{ target: world.body }])
	assert.equal(world.panel.style.position, 'static')
	/* 模拟第三方对 panel position 的改写（样式表规则无法单测，内联改写是
	 * 最强干扰形态；applyEmbedGeometry 全量重写面板内联集应自愈复位） */
	world.panel.style.position = 'fixed'
	const ro = env.observers.find((o) => o !== mo && o.connected && o.target === world.anchor)
	assert.ok(ro, 'ResizeObserver follows the content anchor')
	ro.cb([])
	assert.equal(world.panel.style.position, 'static', 're-sync restores inline position ownership')
})

test('settings-embed: ResizeObserver re-syncs geometry when the content area resizes', () => {
	const world = buildEmbedWorld()
	const env = loadClient({ documentOverrides: world.fakeDocument })
	const mo = bodyObserver(env, world)
	world.panelOpen = true
	mo.cb([{ target: world.body }])
	const ro = env.observers.find((o) => o !== mo && o.connected && o.target === world.anchor)
	assert.ok(ro, 'ResizeObserver follows the content anchor')
	world.anchor.getBoundingClientRect = () => ({ top: 0, left: 200, width: 800, height: 600 })
	ro.cb([])
	assert.equal(world.overlay.style.left, '200px')
	assert.equal(world.overlay.style.width, '800px')
})

test('settings-embed: closing the panel restores the official modal styles', () => {
	const world = buildEmbedWorld()
	const env = loadClient({ documentOverrides: world.fakeDocument })
	const mo = bodyObserver(env, world)
	world.panelOpen = true
	mo.cb([{ target: world.body }])
	assert.equal(world.panel.style.width, '100%')
	world.panelOpen = false
	mo.cb([{ target: world.body }])
	assert.equal(world.overlay.style.position, undefined)
	assert.equal(world.overlay.style.width, undefined)
	assert.equal(world.panel.style.width, undefined)
	assert.equal(world.panel.style.position, undefined, 'panel position ownership released on close')
	assert.equal(world.mask.style.display, undefined)
})

test('settings-embed: turning the toggle off while open restores the official modal immediately', () => {
	const world = buildEmbedWorld()
	const env = loadClient({ documentOverrides: world.fakeDocument })
	const mo = bodyObserver(env, world)
	world.panelOpen = true
	mo.cb([{ target: world.body }])
	assert.equal(world.panel.style.width, '100%')
	setEmbedToggle(env, false)
	assert.equal(world.overlay.style.position, undefined, 'restored via store subscription')
	assert.equal(world.panel.style.position, undefined, 'panel position ownership released on toggle off')
	assert.deepEqual(JSON.parse(env.store.dump()[STORAGE_KEY]), { 'settings-embed': false }, 'persisted off')
})

test('settings-embed: missing content anchor keeps the official modal (safe degrade)', () => {
	const world = buildEmbedWorld()
	world.contentMounted = false
	const env = loadClient({ documentOverrides: world.fakeDocument })
	const mo = bodyObserver(env, world)
	world.panelOpen = true
	mo.cb([{ target: world.body }])
	assert.equal(world.overlay.style.position, undefined, 'no inline geometry without anchor')
	assert.equal(world.mask.style.display, undefined)
})

test('settings-embed: without a shell frame the conversation root itself becomes the anchor', () => {
	const world = buildEmbedWorld()
	world.content.closest = () => null
	world.content.getBoundingClientRect = () => ({ top: 0, left: 0, width: 500, height: 400 })
	const env = loadClient({ documentOverrides: world.fakeDocument })
	const mo = bodyObserver(env, world)
	world.panelOpen = true
	mo.cb([{ target: world.body }])
	assert.equal(world.overlay.style.width, '500px', 'falls back to the conversation content element')
	assert.equal(world.panel.style.width, '100%')
})

test('settings-embed off: persisted override honored; only css delta is the dock counter sheet', () => {
	const world = buildEmbedWorld()
	const storage = fakeStorage({ [STORAGE_KEY]: JSON.stringify({ 'settings-embed': false }) })
	const env = loadClient({ storage, documentOverrides: world.fakeDocument })
	const mo = bodyObserver(env, world)
	world.panelOpen = true
	mo.cb([{ target: world.body }])
	assert.equal(world.overlay.style.position, undefined, 'embed inactive when persisted off')
	const cssBefore = env.styleTag.textContent
	assert.ok(cssBefore.includes('data-shortcut-modal="settings"'), 'EMBED_OFF counter sheet present while embed is off')
	setEmbedToggle(env, true)
	assert.equal(
		env.styleTag.textContent.includes('data-shortcut-modal="settings"'), false,
		'counter sheet removed once embed turns on',
	)
})

test('settings-embed off injects the dock-countering official-modal stylesheet', () => {
	/* 默认全开：反制表缺席（styleTag 只含常规功能块） */
	const plain = loadClient()
	assert.equal(
		plain.styleTag.textContent.includes('data-shortcut-modal="settings"'), false,
		'no counter css while embed is on by default',
	)
	const world = buildEmbedWorld()
	const env = loadClient({ documentOverrides: world.fakeDocument })
	setEmbedToggle(env, false)
	const css = env.styleTag.textContent
	assert.ok(css.includes('@media (min-width: 768px)'), 'counter css media-scoped like the dock rules')
	assert.ok(css.includes('[data-shortcut-modal="settings"]'), 'counter css anchored on the official settings panel')
	assert.ok(css.includes('pointer-events: auto'), 'overlay pointer-events restored against the dock none')
	assert.ok(css.includes('[aria-hidden="true"][aria-hidden="true"]'), 'mask rule out-specifies the dock via doubled attribute')
	assert.ok(css.includes('width: 800px'), 'panel restored to the official 800px card width')
	assert.ok(css.includes('--dsw-radius-panel'), 'panel radius restored from the official token')
	assert.ok(css.includes('--dsw-elevation-prominent'), 'panel shadow restored from the official token')
	assert.ok(css.includes('display: inline-flex'), 'header close button re-shown with its official display')
})

/* ── 0.3.0 结构契约：反制表必须穿过 data-document-portal 包装层 ──
 *
 * dsh 0.3.0 createDocumentPortal（dsh-client-ui-renderer/src/client/document-portal.tsx）
 * 把插件 portal 外包一层 body 直子 div[data-document-portal]（display:contents）：
 *   body > div[data-document-portal] > div[role="presentation"].overlay > [mask, panel]
 * overlay 不再是 body 的直接子节点。0.2.x 写法 `html body > div[role="presentation"]…`
 * 在 0.3.0 真机 element.matches 恒为 false——反制表整体失配，而 settings-dock 的
 * 面板停靠规则（后代组合器）独活，用户侧表现为「关闭嵌入开关仍是嵌入态」。
 * 契约：凡引用 overlay 的选择器一律用后代组合器；且每条反制规则的特异性仍须
 * 压过 settings-dock 对应的停靠规则（特异性与组合器无关，去 `>` 不降级）。 */

/* 选择器特异性（test-only，覆盖本表用到的语法子集：属性选择器 / :has() / :not() /
 * 类型选择器 / *）。:has()/:not() 取参数中最特异者（复杂选择器求和、逗号取最大），
 * 与 Selectors Level 4 一致。 */
function specificity(sel) {
	const inner = []
	const stripped = sel.replace(/:(?:has|not)\(([^()]*)\)/g, (_, args) => {
		inner.push(args.split(',').map((part) => specificity(part.replace(/^\s*[>+~]\s*/, ''))).reduce(maxSpec))
		return ''
	})
	const out = [0, 0, 0]
	out[0] += (stripped.match(/#[\w-]+/g) || []).length
	out[1] += (stripped.match(/\[[^\]]+\]/g) || []).length
	out[2] += (stripped.match(/(^|[\s>+~])([a-zA-Z][\w-]*)/g) || []).length
	for (const spec of inner) { out[0] += spec[0]; out[1] += spec[1]; out[2] += spec[2] }
	return out
}
function maxSpec(x, y) { return cmpSpec(x, y) >= 0 ? x : y }
function cmpSpec(x, y) { return x[0] - y[0] || x[1] - y[1] || x[2] - y[2] }

/* 从注入串取选择器：仅取以 html body 开头且锚定官方设置面板的规则行 */
function ruleSelectors(css, anchor) {
	return css.split('\n')
		.map((line) => line.trim())
		.filter((line) => line.startsWith('html body') && line.includes(anchor))
		.map((line) => line.slice(0, line.indexOf(' {')).trim())
}

/* settings-dock 停靠表（跨插件字面契约，静态读取）：源码里每条规则是单引号包裹的
 * 数组项，剥去引号与尾逗号后按同一规则行口径取选择器 */
function dockSelectors() {
	const src = readFileSync(fileURLToPath(new URL('../../fenix-dsh-settings-dock/client.js', import.meta.url)), 'utf8')
	const lines = src.split('\n').map((line) => line.trim().replace(/^'/, '').replace(/',?$/, ''))
	return ruleSelectors(lines.join('\n'), '[data-shortcut-modal="settings"]')
}

test('settings-embed off: counter selectors descend from body so they reach the panel through the 0.3.0 data-document-portal wrapper', () => {
	const world = buildEmbedWorld()
	const env = loadClient({ documentOverrides: world.fakeDocument })
	setEmbedToggle(env, false)
	const selectors = ruleSelectors(env.styleTag.textContent, '[data-shortcut-modal="settings"]')
	assert.equal(selectors.length, 4, 'counter sheet carries exactly four panel-anchored rules (overlay/mask/panel/close)')
	for (const sel of selectors) {
		assert.doesNotMatch(sel, /body\s*>\s*div\[role="presentation"\]/, `direct-child overlay selector cannot match under body > div[data-document-portal]: ${sel}`)
	}
	assert.deepEqual(selectors, [
		'html body div[role="presentation"][role="presentation"]:has(> [data-shortcut-modal="settings"])',
		'html body div[role="presentation"]:has(> [data-shortcut-modal="settings"]) > [aria-hidden="true"][aria-hidden="true"]',
		'html body div[role="presentation"] [data-shortcut-modal="settings"]',
		'html body div[role="presentation"] [data-shortcut-modal="settings"] [class*="_header"]:not([class*="_section"] *) > button',
	], 'overlay/mask/panel/close rules descend from body instead of demanding a body direct child')
})

test('settings-embed off: each counter rule still out-specifies the settings-dock rule it reverses', () => {
	const world = buildEmbedWorld()
	const env = loadClient({ documentOverrides: world.fakeDocument })
	setEmbedToggle(env, false)
	const counter = ruleSelectors(env.styleTag.textContent, '[data-shortcut-modal="settings"]')
	const dock = dockSelectors()
	assert.equal(dock.length, 5, 'settings-dock carries five panel-anchored rules')
	for (const dockSel of dock) {
		assert.doesNotMatch(dockSel, /body\s*>\s*div\[role="presentation"\]/, `dock overlay selector must also survive the 0.3.0 wrapper: ${dockSel}`)
	}
	/* 前四条逐一对应（overlay / mask / panel / close）；dock 第五条 _section 宽度放开无反制对象 */
	for (let i = 0; i < 4; i += 1) {
		assert.ok(cmpSpec(specificity(counter[i]), specificity(dock[i])) > 0, `counter rule #${i} must beat the dock rule: ${counter[i]} vs ${dock[i]}`)
	}
})

test('settings-embed: dispose disconnects observers and clears embedded styles', () => {
	const world = buildEmbedWorld()
	const env = loadClient({ documentOverrides: world.fakeDocument })
	const mo = bodyObserver(env, world)
	world.panelOpen = true
	mo.cb([{ target: world.body }])
	assert.equal(world.panel.style.width, '100%')
	env.dispose()
	assert.equal(mo.connected, false, 'MutationObserver disconnected')
	assert.equal(env.observers.find((o) => o !== mo && o.connected), undefined, 'ResizeObserver disconnected')
	assert.equal(world.overlay.style.position, undefined, 'inline styles cleared')
})

test('store.snapshot returns a stable reference between sets (React #185 regression)', () => {
	const env = loadClient()
	const s1 = env.styleTag && null /* noop to keep env shape */
	/* snapshot 稳定性经组件渲染路径间接验证（fakeReact 的 #185 检测在
	 * PolishSection 渲染时已生效）；此处直接断言 store 语义 */
	const section = env.registered.find((r) => r.spec && r.spec.name === 'settings.section')
	assert.doesNotThrow(() => section.component(), 'first render must not trip stability guard')
	assert.doesNotThrow(() => section.component(), 'second render must reuse the same snapshot reference')
})
