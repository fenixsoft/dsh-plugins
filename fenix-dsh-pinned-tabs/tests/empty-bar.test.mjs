/**
 * fenix-dsh-pinned-tabs — 空态栏显示开关读取侧契约（node:test，零外部依赖）。
 *
 * 真相源 = fenix-dsh-chat-polish 设置行 featureId 'pinned-tabs-empty-bar'，持久化键
 * fenix-chat-polish.toggles（JSON，只记录非默认项的布尔值）。2026-12-22 起该功能
 * **默认关闭**（用户需求）：本插件读取侧的缺省必须同步翻转为「缺省隐藏」——
 * 键缺席 / 损坏 / 非 true 一律隐藏，仅 persisted === true 显示。两侧缺省不一致
 * 会出现「设置面板显示关、空态栏却照常渲染」的分裂态，故以本测钉死。
 *
 * 运行：`node --test fenix-dsh-pinned-tabs/tests/`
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

test('empty-bar gate: hidden unless the chat-polish toggle is persisted as true (default off)', () => {
	const reader = slice('function readEmptyBarHidden()', 'get: function () { return hidden }')
	assert.ok(reader.includes("parsed[EMPTY_BAR_FEATURE] === true"), 'only an explicit persisted true shows the empty bar')
	assert.ok(!reader.includes('=== false'), 'no legacy "false hides" branch remains')
	/* 键缺席 / 损坏 → 隐藏（缺省）：两处早返回都为 true */
	const returns = [...reader.matchAll(/return (true|false)/g)].map((m) => m[1])
	assert.deepEqual(returns, ['true', 'true'], 'absent key and broken storage both fall back to hidden')
})

test('empty-bar gate: the cross-plugin event still drives the store with enabled=false → hidden', () => {
	const listener = slice("listen(window, EMPTY_BAR_EVENT,", '})')
	assert.ok(listener.includes('e.detail.enabled === false'), 'enabled=false maps to hidden')
	assert.ok(src.includes("var EMPTY_BAR_EVENT = 'fenix-pinned-tabs-empty-bar:enabled'"), 'event name unchanged (contract with chat-polish)')
	assert.ok(src.includes("window.localStorage.getItem('fenix-chat-polish.toggles')"), 'storage key unchanged (contract with chat-polish)')
})
