/**
 * fenix-dsh-sidebar-tabs — 在场公告源码契约钉（node:test，零外部依赖）。
 *
 * spec=add-plugin-presence-gated-toggles（plugin-presence-protocol）：本插件
 * client 半以 globalThis.__fenixPluginPresence 登记表 + window
 * CustomEvent('fenix-plugin-presence') 向消费侧（fenix-dsh-chat-polish 设置
 * 分区）公告「client 半已加载」，判据 = client 半存活（与启用门控解耦）。
 * 零构建单文件 IIFE 无法逐函数导出，按 design D6 口径用源码钉：公告/撤销的
 * 落点（函数与分支）以切片 + 序断言钉死，防回退。
 *
 * 覆盖面：
 *  - 协议常量串（登记表键名 / 事件名）逐字钉——与 chat-polish / pinned-tabs
 *    三处 MUST 逐字一致，漂移在此先炸；
 *  - 公告位于 apply 装配入口，且先于 `if (enabled) activate()` 门控分支——
 *    门控禁用态（零注入轻常驻）MUST 仍公告（联动行是重新启用的唯一入口，
 *    禁用态不公告将死锁）；
 *  - 撤销位于 apply 返回的 dispose（宿主停用 / HMR 换代收敛）；
 *  - 运行期 deactivate()（门控事件关）路径无撤销调用——行须保持可见以支持
 *    再次启用；handleGateEvent 状态机不公告不撤销；
 *  - 锚点失配路径（warnMissing/teardownDom）不撤销（client 半仍存活）；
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

test('announce shape: registry write via globalThis key + CustomEvent detail { name, loaded }, fully guarded', () => {
	const fn = slice('function announcePresence(loaded) {', '/* 启用门控（readGate 容错缺省开启）')
	assert.ok(fn.includes('globalThis[PRESENCE_KEY]'), 'registry must be written via the globalThis key')
	assert.ok(fn.includes('new CustomEvent(PRESENCE_EVENT'), 'notification must be a CustomEvent on the protocol event name')
	assert.ok(/detail:\s*\{\s*name:\s*PLUGIN_ID,\s*loaded:/.test(fn), 'event detail must carry { name, loaded }')
	assert.ok(fn.includes('try {') && fn.includes('} catch'), 'announce body must be fully wrapped in try/catch (zero exceptions out)')
})

test('announce point: apply assembly entry, BEFORE the `if (enabled) activate()` gate branch (disabled zero-inject mode still announces)', () => {
	const apply = slice('apply(ctx) {', '\t\t\t\t\t}\n\t\t\t\t},') /* 整个 apply 体（至 dispose 收尾） */
	const gateIdx = apply.indexOf('if (enabled) activate()')
	assert.notEqual(gateIdx, -1, 'apply must keep its cold-start gate branch')
	const announceIdx = apply.indexOf('announcePresence(true)')
	assert.notEqual(announceIdx, -1, 'apply must announce presence at assembly entry')
	assert.ok(announceIdx < gateIdx, 'announce must precede the gate branch (gate-disabled lightweight mode still announces)')
	assert.ok(/announcePresence\(true\)\s*\/\*/.test(apply), 'announce call keeps its inline rationale comment')
})

test('revoke only in the apply-returned dispose; runtime deactivate() and gate events never revoke', () => {
	const dispose = slice('return function dispose() {', '\t\t\t\t\t}\n\t\t\t\t},')
	assert.ok(dispose.includes('announcePresence(false)'), 'apply-returned dispose must revoke presence (host dispose / HMR generation)')

	const deactivate = slice('function deactivate() {', '/* 联动事件状态机')
	assert.ok(!deactivate.includes('announcePresence'), 'runtime deactivate() (gate off) MUST NOT revoke — the toggle row is the only re-enable entry')

	const handleGate = slice('function handleGateEvent(event) {', '/* 联动监听装配期即挂')
	assert.ok(!handleGate.includes('announcePresence'), 'gate event state machine neither announces nor revokes')

	/* 锚点失配路径（warnMissing → teardownDom）不撤销：client 半仍存活 */
	const warnMissing = slice('function warnMissing(anchor) {', 'function ensureStyle()')
	assert.ok(!warnMissing.includes('announcePresence'), 'anchor-mismatch fallback path must not revoke (client half still alive)')
})
