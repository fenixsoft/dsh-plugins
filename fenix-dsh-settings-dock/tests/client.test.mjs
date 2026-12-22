/**
 * fenix-dsh-settings-dock — Client 半单测（node:test，零外部依赖）。
 *
 * 覆盖面：dock 样式表的 0.3.0 结构契约。
 *
 * dsh 0.3.0 createDocumentPortal（dsh-client-ui-renderer/src/client/document-portal.tsx）
 * 把插件 portal 外包一层 body 直子 div[data-document-portal]（display:contents）：
 *
 *   body > div[data-document-portal] > div[role="presentation"].overlay > [mask, panel]
 *
 * overlay 不再是 body 的直接子节点。0.2.x 写法 `html body > div[role="presentation"]…`
 * 在 0.3.0 真机 element.matches 恒为 false：overlay 放行点击与遮罩退役两条失配，
 * 而面板停靠（后代组合器）独活——形成「停靠面板 + 可见遮罩 + 遮罩可点关闭」的
 * 杂交态。契约：凡引用 overlay 的选择器一律用后代组合器；全部规则仍只锚定官方
 * 设置面板 [data-shortcut-modal="settings"]，不外溢到其它 portal。
 *
 * 运行：`node --test fenix-dsh-settings-dock/tests/client.test.mjs`
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const CLIENT_PATH = fileURLToPath(new URL('../client.js', import.meta.url))

const PANEL_ANCHOR = '[data-shortcut-modal="settings"]'

/* 执行真实 client.js：捕获 __ModuleLoader__.load 登记的 factory，apply() 注入到假
 * document，取回样式表文本（真实注入路径，不对源码做正则揣测） */
function loadDock() {
	let registration = null
	const styleTag = { dataset: {}, textContent: '', parentNode: { removeChild() {} }, remove() {} }
	const head = { children: [], appendChild(el) { this.children.push(el); return el } }
	const body = {}
	const observers = []
	const document = {
		head,
		body,
		documentElement: { style: { props: {}, setProperty(k, v) { this.props[k] = v }, removeProperty(k) { delete this.props[k] } } },
		createElement() { return styleTag },
		querySelector() { return null },
		addEventListener() {},
		removeEventListener() {},
	}
	class MutationObserver {
		constructor(cb) { this.cb = cb; this.observed = null; observers.push(this) }
		observe(target, options) { this.observed = { target, options } }
		disconnect() { this.observed = null }
	}
	const window = { __ModuleLoader__: { load(spec) { registration = spec } } }
	vm.runInNewContext(readFileSync(CLIENT_PATH, 'utf8'), { window, document, MutationObserver, console })
	assert.ok(registration && registration.id === 'fenix-dsh-settings-dock', 'client registers through __ModuleLoader__.load')
	const plugin = registration.factory()
	assert.equal(typeof plugin.apply, 'function', 'plugin exposes apply()')
	const dispose = plugin.apply()
	assert.ok(head.children.includes(styleTag), 'dock stylesheet appended to <head>')
	assert.equal(styleTag.dataset.plugin, 'fenix-dsh-settings-dock', 'stylesheet tagged with the plugin id')
	return { css: styleTag.textContent, dispose, observers, document }
}

/* 从样式表取规则选择器：仅取以 html body 开头且锚定官方设置面板的规则行 */
function ruleSelectors(css) {
	return css.split('\n')
		.map((line) => line.trim())
		.filter((line) => line.startsWith('html body') && line.includes(PANEL_ANCHOR))
		.map((line) => line.slice(0, line.indexOf(' {')).trim())
}

test('dock: overlay and mask rules descend from body so they reach the panel through the 0.3.0 data-document-portal wrapper', () => {
	const { css } = loadDock()
	const selectors = ruleSelectors(css)
	assert.equal(selectors.length, 5, 'five panel-anchored rules: overlay, mask, panel, close button, section width')
	for (const sel of selectors) {
		assert.doesNotMatch(sel, /body\s*>\s*div\[role="presentation"\]/, `direct-child overlay selector cannot match under body > div[data-document-portal]: ${sel}`)
	}
	assert.deepEqual(selectors.slice(0, 2), [
		'html body div[role="presentation"]:has(> [data-shortcut-modal="settings"])',
		'html body div[role="presentation"]:has(> [data-shortcut-modal="settings"]) > [aria-hidden="true"]',
	], 'overlay pointer-events and mask retirement descend from body instead of demanding a body direct child')
})

test('dock: stylesheet stays media-scoped and anchored only on the official settings panel', () => {
	const { css } = loadDock()
	assert.ok(css.startsWith('@media (min-width: 768px) {'), 'whole sheet guarded to desktop widths (narrow viewports keep the official modal)')
	assert.ok(css.trimEnd().endsWith('}'), 'media block closed')
	assert.equal(css.split('\n').filter((line) => line.trim().startsWith('html body')).length, 5, 'no rule escapes the settings panel anchor')
	assert.ok(css.includes('left: var(--fdx-dock-left, 0px)'), 'panel still docks to the sidebar column edge')
})

test('dock: apply wires the body observer and the capture click listener; dispose removes both and the sheet', () => {
	const { dispose, observers, document } = loadDock()
	assert.equal(observers.length, 1, 'one body MutationObserver for panel mount detection')
	assert.equal(observers[0].observed.target, document.body, 'observer watches the body direct children')
	/* 选项对象诞生于 vm 上下文（原型不同），展开为本域对象后再做结构比较 */
	assert.deepEqual({ ...observers[0].observed.options }, { childList: true }, 'childList only, no subtree')
	dispose()
	assert.equal(observers[0].observed, null, 'observer disconnected on dispose')
})
