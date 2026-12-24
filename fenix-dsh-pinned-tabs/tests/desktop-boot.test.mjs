/**
 * fenix-dsh-pinned-tabs — 桌面版嵌入实例启动桥 + 两处随之修正的源码契约钉（node:test，零外部依赖）。
 *
 * 2026-12-24 dsh Desktop 0.3.0-rc.5（Windows 真机，win-test 工位）实证根因：桌面版页面经
 * dsh-app:// 协议装载，启动注入（__ModuleLoader__ 门面 / client-modules / __DSH_BOOT__ 等）
 * 由主框架 preload 暴露的 window.dshDesktopBoot.ready() 向主进程索取；Electron 子框架无
 * preload → 嵌入 iframe 的 web 入口停在协议注入的 __DSH_BOOT_READY__ 门闩上永不出队，
 * 嵌入实例永停「Loading plugins…」、页签永久「正在打开」。零构建单文件 IIFE 无法逐函数导出，
 * 按仓内口径（presence.test.mjs 同款）用切片 + 序断言钉死修缝落点，防回退。
 *
 * 覆盖面：
 *  - Desktop 判定 = window.dshDesktopBoot.ready 为函数（web 无此桥 → 桥零动作）；
 *  - 桥挂在两条 iframe 创建路径（预热 spare 与常规挂载）上，且在设置 src 之前；
 *  - 桥体：门闩缺席 / 已启动 → 只放行不注入；重放 ready() 的注入行（global / script /
 *    script-src / style / html，script-preload 忽略）、同款 __DSH_TRANSPORT__、preload 桥按引用
 *    共享但 dshDesktop 剔除 textures（单消费者）、复制 data-platform 而不复制 data-windows-titlebar、
 *    末尾放行门闩、失败拒决门闩 + 限流 warn、dispose 中止；
 *  - 导航让位：selectPanel(null) 在原方法返回后按官方当前会话判定（点已固定会话行不再被净失活）；
 *  - 嵌入视图校验比对源 = SessionSummary.title（非 displayTitle，否则未命名会话页签永不就绪）。
 *
 * 运行：`node --test tests/desktop-boot.test.mjs`
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const CLIENT_PATH = fileURLToPath(new URL('../client.js', import.meta.url))
const src = readFileSync(CLIENT_PATH, 'utf8')

function slice(from, to) {
	const start = src.indexOf(from)
	assert.notEqual(start, -1, `slice start marker not found: ${JSON.stringify(from)}`)
	const end = to === undefined ? src.length : src.indexOf(to, start + from.length)
	assert.notEqual(end, -1, `slice end marker not found: ${JSON.stringify(to)}`)
	return src.slice(start, end)
}

test('desktop detection keys on dshDesktopBoot.ready (web has no bridge → proxy is a no-op)', () => {
	const det = slice('var DESKTOP_BOOT = (function () {', 'var DESKTOP_PRELOAD_GLOBALS')
	assert.ok(det.includes("typeof window.dshDesktopBoot === 'object'"), 'detection must require the preload bridge object')
	assert.ok(det.includes("typeof window.dshDesktopBoot.ready === 'function'"), 'detection must require ready() to be callable')
	const attach = slice('function attachDesktopBootProxy(f) {', 'function desktopBootProxy(f) {')
	assert.ok(attach.includes('if (!DESKTOP_BOOT || !f) return'), 'attach must be a no-op outside Desktop (web zero-change)')
	assert.ok(attach.includes("addEventListener('load'"), 'proxy must be driven by the iframe load event')
})

test('proxy is attached on both iframe creation paths, before the src is assigned', () => {
	const spare = slice('function ensureSpare(el) {', 'function mountFrame(id, title) {')
	const spareCreate = spare.indexOf("var f = document.createElement('iframe')")
	assert.notEqual(spareCreate, -1, 'ensureSpare must create the spare iframe')
	assert.ok(spare.indexOf('attachDesktopBootProxy(f)', spareCreate) !== -1, 'ensureSpare must attach the proxy')
	assert.ok(spare.indexOf('attachDesktopBootProxy(f)', spareCreate) < spare.indexOf("f.src = frameSrc('spare')"), 'spare proxy must be attached before src is set')
	const mount = slice('function mountFrame(id, title) {', 'function destroyFrame(id) {')
	const fresh = mount.indexOf("f = document.createElement('iframe')")
	assert.notEqual(fresh, -1, 'mountFrame must keep its fresh-iframe path')
	assert.ok(mount.indexOf('attachDesktopBootProxy(f)', fresh) !== -1, 'mountFrame fresh path must attach the proxy')
	assert.ok(mount.indexOf('attachDesktopBootProxy(f)', fresh) < mount.indexOf('f.src = frameSrc(id)'), 'mountFrame proxy must be attached before src is set')
	/* 备用复用路径不重建元素：spare 已挂的监听沿用，MUST NOT 二次挂载（否则重复重放注入） */
	const reuse = mount.slice(0, fresh)
	assert.ok(!reuse.includes('attachDesktopBootProxy'), 'spare reuse path must not attach a second proxy')
})

test('proxy body: gate-gated, replays ready() injections, shares preload bridges minus textures, releases the gate last', () => {
	const body = slice('function desktopBootProxy(f) {', '/* 预置值还原')
	assert.ok(body.includes('if (registry.disposed || !f.isConnected) return'), 'proxy must bail out when disposed or detached')
	assert.ok(body.includes('gate = w.__DSH_BOOT_READY__'), 'proxy must read the protocol-injected boot gate')
	assert.ok(body.includes("if (!gate || typeof gate.resolve !== 'function') return"), 'proxy must no-op without a resolvable gate')
	const bootedIdx = body.indexOf('if (booted)')
	assert.ok(bootedIdx !== -1 && body.slice(bootedIdx, body.indexOf('var doc = w.document')).includes('gate.resolve()'), 'already-booted documents must only release the gate')
	assert.ok(body.includes('return window.dshDesktopBoot.ready()'), 'injections must be replayed from the same desktop.ready() handshake')
	assert.ok(body.includes('w.__DSH_TRANSPORT__ = { ownsHost: true, streamBaseUrl: ready.streamBaseUrl }'), 'transport must mirror the entry desktop branch')
	/* 注入行种类与入口 applyIndexInjections 同语义 */
	for (const kind of ['global', 'script', 'script-src', 'style', 'html']) assert.ok(body.includes(`case '${kind}':`), `injection row kind ${kind} must be handled`)
	assert.ok(body.includes("case 'script-src': return new Promise("), 'script-src rows must be awaited before the gate opens')
	assert.ok(!/case 'script-preload'/.test(body), 'script-preload rows must be ignored (same as the entry)')
	/* preload 桥按引用共享；dshDesktop 单独处理且剔除 textures */
	const globals = slice('var DESKTOP_PRELOAD_GLOBALS = [', 'var desktopBootWarned')
	assert.ok(!globals.includes("'dshDesktop'"), 'dshDesktop must not be shared wholesale')
	for (const k of ['__DSH_LOCALE__', 'dshPlatform', '__DSH_DIRECTORY_PICKER__', '__DSH_HOST_PATHS__', 'dshOnboarding', 'dshDesktopBoot']) assert.ok(globals.includes(`'${k}'`), `preload bridge ${k} must be shared`)
	assert.ok(body.includes("if (key === 'textures') continue"), 'dshDesktop member copy must skip textures (single consumer in the main frame)')
	assert.ok(body.includes("w.dshDesktop = copy"), 'dshDesktop must be a member-wise copy object')
	/* 平台标记：复制 data-platform，不复制 data-windows-titlebar（页签内不该有 40px 拖拽标题条） */
	assert.ok(body.includes("root.setAttribute('data-platform', plat)"), 'data-platform must be mirrored like preload markDocumentPlatform')
	assert.ok(!/setAttribute\('data-windows-titlebar'/.test(body), 'data-windows-titlebar must not be copied into the embedded document')
	/* 放行在注入链之后；失败拒决门闩 + 限流 warn */
	const chainIdx = body.indexOf('return chain')
	const resolveIdx = body.lastIndexOf('gate.resolve()')
	assert.ok(chainIdx !== -1 && resolveIdx > chainIdx, 'gate must be released only after the injection chain settles')
	assert.ok(body.includes('.catch(function (err) {'), 'proxy failures must be caught')
	assert.ok(body.includes('gate.reject('), 'a failed replay must reject the gate so the entry surfaces the boot failure')
	assert.ok(body.includes('desktopBootWarn('), 'failures must warn through the rate-limited logger')
	const warn = slice('function desktopBootWarn(msg, err) {', 'function attachDesktopBootProxy(f) {')
	assert.ok(warn.includes('if (desktopBootWarned) return'), 'desktop boot warnings must be rate-limited to once')
})

test('navigation guard: selectPanel(null) yields after the call from the official current session', () => {
	const guard = slice('function attachNavigationGuard(ctx) {', '/* ══ 官方导航共存分流')
	assert.ok(guard.includes('var wrapped = function () {'), 'guard must keep its wrapper factory')
	assert.ok(guard.includes("if (target === null && method === 'selectPanel') {"), 'null targets of selectPanel must be resolved from official state')
	assert.ok(guard.includes('currentSessionIdOf(ctx.sessions.list.getSnapshot())'), 'the post-call resolution must read the official current session')
	assert.ok(guard.includes("target = cur === null ? null : 'session:' + cur"), 'pinned official current must map to its session tab, else main view')
	assert.ok(guard.includes("if (target !== null || method !== 'selectPanel') yieldNow()"), 'non-null targets keep the pre-call yield')
	assert.ok(guard.includes("if (target === null && method === 'selectPanel') yieldNow()"), 'selectPanel(null) must yield after the original call')
	assert.ok(guard.indexOf('var result = orig.apply(this, arguments)') < guard.lastIndexOf('yieldNow()'), 'post-call yield must run after the original method')
	assert.ok(guard.includes("wrap(ctx.layout, 'selectPanel',"), 'selectPanel must remain wrapped')
	assert.ok(guard.includes("wrap(ctx.uiWorkspace, 'openSession',"), 'openSession must remain wrapped')
})

test('embedded view check compares the durable title (DocumentTitle source), not displayTitle', () => {
	const view = slice('function viewShowsTarget(snap) {', 'function startGuard() {')
	assert.ok(view.includes('var dt = node && node.title'), 'view check must compare SessionSummary.title (what DocumentTitle projects)')
	assert.ok(!view.includes('node.displayTitle'), 'view check must not compare displayTitle (falls back to the workspace basename for untitled sessions)')
	assert.ok(view.includes("if (!dt) return true"), 'a target without a durable title must fall back to the selection state')
	assert.ok(view.includes("return (document.title || '').indexOf(dt) !== -1"), 'titled targets keep the document.title containment check')
})
