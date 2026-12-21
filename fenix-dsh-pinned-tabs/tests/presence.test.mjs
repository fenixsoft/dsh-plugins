/**
 * fenix-dsh-pinned-tabs — 在场公告源码契约钉（node:test，零外部依赖）。
 *
 * spec=add-plugin-presence-gated-toggles（plugin-presence-protocol）：本插件
 * client 半以 globalThis.__fenixPluginPresence 登记表 + window
 * CustomEvent('fenix-plugin-presence') 向消费侧（fenix-dsh-chat-polish 设置
 * 分区）公告「client 半已加载」。零构建单文件 IIFE 无法逐函数导出，按 design
 * D6 口径用源码钉：公告/撤销的落点（函数与分支）以切片 + 序断言钉死，防回退。
 *
 * 覆盖面：
 *  - 协议常量串（登记表键名 / 事件名）逐字钉——与 chat-polish / sidebar-tabs
 *    三处 MUST 逐字一致，漂移在此先炸；
 *  - 公告点位于 maintain stageOk 分支注入调用（ensureShellStyle/ensureStage/
 *    applyActiveState）完成之后，且 anchorStore 订阅回调内无公告（MUST NOT
 *    抢在注入前公告——anchorStore.set(true) 先于注入）；
 *  - 撤销位于失配路径（maintain else 分支）与 ctx.effect 清理路径（teardown，
 *    即 shell activation effect 的 dispose 体）；
 *  - 失配零注入退出路径无公告调用（announcePresence(true) 不进 else 分支）；
 *  - 公告链路全 try/catch 零异常外溢、登记表经 globalThis 键写入。
 *
 * 运行：`node --test tests/presence.test.mjs`
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const CLIENT_PATH = fileURLToPath(new URL('../client.js', import.meta.url))
const src = readFileSync(CLIENT_PATH, 'utf8')

/* —— 源码切片辅助：按起止标记截取（标记缺失即测试失败，显式暴露结构漂移） —— */
function slice(from, to) {
	const start = src.indexOf(from)
	assert.notEqual(start, -1, `slice start marker not found: ${JSON.stringify(from)}`)
	const end = to === undefined ? src.length : src.indexOf(to, start + from.length)
	assert.notEqual(end, -1, `slice end marker not found: ${JSON.stringify(to)}`)
	return src.slice(start, end)
}

test('presence protocol constants are pinned verbatim', () => {
	assert.ok(src.includes("var PRESENCE_KEY = '__fenixPluginPresence'"), 'registry key constant must read __fenixPluginPresence')
	assert.ok(src.includes("var PRESENCE_EVENT = 'fenix-plugin-presence'"), 'event name constant must read fenix-plugin-presence')
})

test('announce shape: registry write via globalThis key + CustomEvent detail { name, loaded }', () => {
	const fn = slice('function announcePresence(loaded) {', '══ 空态栏显示开关')
	assert.ok(fn.includes('globalThis[PRESENCE_KEY]'), 'registry must be written via the globalThis key')
	assert.ok(fn.includes('new CustomEvent(PRESENCE_EVENT'), 'notification must be a CustomEvent on the protocol event name')
	assert.ok(/detail:\s*\{\s*name:\s*PLUGIN_ID,\s*loaded:/.test(fn), 'event detail must carry { name, loaded }')
	/* 零异常外溢：公告链路整体 try/catch */
	assert.ok(fn.includes('try {') && fn.includes('} catch'), 'announce body must be fully wrapped in try/catch (zero exceptions out)')
})

test('announce point: maintain stageOk branch, AFTER the injection calls (anchorStore.set must not pre-announce)', () => {
	const maintain = slice('function maintain(ctx) {', 'function scheduleMaintain(ctx)')
	const okStart = maintain.indexOf('if (stageOk) {')
	const elseStart = maintain.indexOf('} else {', okStart)
	assert.notEqual(okStart, -1, 'maintain must keep its stageOk branch')
	assert.notEqual(elseStart, -1, 'maintain must keep its mismatch else branch')
	const okBranch = maintain.slice(okStart, elseStart)
	const elseBranch = maintain.slice(elseStart, maintain.length)

	/* 序断言：anchorStore.set(true) → ensureShellStyle → ensureStage → applyActiveState → 公告 */
	const order = [
		['anchorStore.set(true)', okBranch.indexOf('anchorStore.set(true)')],
		['ensureShellStyle()', okBranch.indexOf('ensureShellStyle()')],
		['ensureStage(a.center)', okBranch.indexOf('ensureStage(a.center)')],
		['applyActiveState()', okBranch.indexOf('applyActiveState()')],
		['announcePresence(true)', okBranch.indexOf('announcePresence(true)')],
	]
	for (const [name, idx] of order) assert.notEqual(idx, -1, `stageOk branch must contain ${name}`)
	for (let i = 1; i < order.length; i++) {
		assert.ok(
			order[i - 1][1] < order[i][1],
			`${order[i - 1][0]} must precede ${order[i][0]} (announce strictly after injection calls)`,
		)
	}
	assert.ok(/announcePresence\(true\)\s*\/\*/.test(okBranch), 'announce call keeps its inline rationale comment')

	/* 撤销在失配路径；失配分支（零注入退出）绝无公告 */
	assert.ok(elseBranch.includes('announcePresence(false)'), 'mismatch branch must revoke when previously announced')
	assert.ok(!elseBranch.includes('announcePresence(true)'), 'mismatch zero-inject exit path MUST NOT announce presence')
})

test('anchorStore subscriber does not announce (set(true) fires before injection; no pre-injection announce)', () => {
	const anchorStore = slice('var anchorStore = (function () {', '══ 在场公告')
	assert.ok(!anchorStore.includes('announcePresence'), 'anchorStore subscription callbacks must not announce presence')
})

test('revoke is wired into the ctx.effect dispose path (teardown, called by shell activation effect dispose)', () => {
	const teardown = slice('function teardown() {', 'function PinnedTabsBar(props)')
	assert.ok(teardown.includes('announcePresence(false)'), 'teardown (effect dispose body) must revoke presence')
	/* dispose 体确实经 shell activation ctx.effect 收敛：effect 返回的 dispose 调 teardown */
	const effect = slice('return function dispose() {', "}, PLUGIN_ID + ': shell activation')")
	assert.ok(/function dispose\(\)\s*\{\s*teardown\(\)/.test(effect), 'ctx.effect dispose must call teardown()')
})
