/**
 * fenix-dsh-float-maximize — 纯逻辑单测(Node 直跑,零依赖)。
 *
 * 被测对象:client.js 抽出的铺满矩形计算、最大化判定(epsilon)、
 * 点击决策、互斥决策、记录清理与持久化编解码。
 * 运行:`node fenix-dsh-float-maximize/tests/maximize-logic.test.mjs`
 * 全绿 exit 0;任一失败 exit 1。
 */
import '../client.js'

const logic = globalThis.__fenixFloatMaximizeLogic
if (!logic) {
	console.error('FAIL: client.js 未暴露 __fenixFloatMaximizeLogic(Node 装载路径断裂)')
	process.exit(1)
}

const { EPS_PX, fillRect, isViewportFilling, planMaximizeClick, decideFloatState, planMutualRestore, planDisposeDrop, planTakeOverDrop, dropRecord, encodeRecords, decodeRecords } = logic

let passed = 0
let failed = 0
/** 单个用例:断言失败计失败并打印,不中断后续用例。 */
function test(name, fn) {
	try {
		fn()
		passed += 1
		console.log(`ok - ${name}`)
	} catch (error) {
		failed += 1
		console.error(`FAIL - ${name}`)
		console.error(`    ${error && error.message ? error.message : String(error)}`)
	}
}

function assert(condition, message) {
	if (!condition) throw new Error(message)
}

function assertDeepEqual(actual, expected, message) {
	const a = JSON.stringify(actual)
	const b = JSON.stringify(expected)
	assert(a === b, `${message}: 期望 ${b},实际 ${a}`)
}

const VIEWPORT = { width: 1920, height: 1080 }

/* ── fillRect:铺满矩形计算 ── */

test('fillRect 给出视口原点与视口尺寸', () => {
	assertDeepEqual(fillRect(VIEWPORT), { x: 0, y: 0, width: 1920, height: 1080 }, '铺满矩形')
})

test('fillRect 对非整数视口保持原值', () => {
	assertDeepEqual(fillRect({ width: 1512.5, height: 982.25 }), { x: 0, y: 0, width: 1512.5, height: 982.25 }, '非整数视口')
})

/* ── isViewportFilling:最大化判定(epsilon) ── */

test('精确铺满矩形判定为最大化', () => {
	assert(isViewportFilling(fillRect(VIEWPORT), VIEWPORT, {}), '精确铺满应为 true')
})

test('epsilon 内的亚像素偏差仍判定为最大化', () => {
	const near = { x: 0.5, y: 0, width: 1920 - 0.5, height: 1080 - EPS_PX }
	assert(isViewportFilling(near, VIEWPORT, {}), 'epsilon 内偏差应为 true')
})

test('宽度偏离超 epsilon 判定为非最大化(用户接管)', () => {
	const narrowed = { x: 0, y: 0, width: 1920 - EPS_PX - 1, height: 1080 }
	assert(!isViewportFilling(narrowed, VIEWPORT, {}), '宽度缺口超 epsilon 应为 false')
})

test('高度偏离超 epsilon 判定为非最大化', () => {
	const shortened = { x: 0, y: 0, width: 1920, height: 1080 - EPS_PX - 1 }
	assert(!isViewportFilling(shortened, VIEWPORT, {}), '高度缺口超 epsilon 应为 false')
})

test('x 偏移超 epsilon 判定为非最大化', () => {
	const shifted = { x: EPS_PX + 1, y: 0, width: 1920 - EPS_PX - 1, height: 1080 }
	assert(!isViewportFilling(shifted, VIEWPORT, {}), 'x 偏移应为 false')
})

test('y 偏移在 topSlack 内仍判定为最大化(Windows 标题栏钳制)', () => {
	const clamped = { x: 0, y: 30, width: 1920, height: 1080 }
	assert(!isViewportFilling(clamped, VIEWPORT, {}), '无 topSlack 时 y=30 应为 false')
	assert(isViewportFilling(clamped, VIEWPORT, { topSlack: 32 }), 'topSlack=32 时 y=30 应为 true')
})

test('topSlack 不足时仍判定为非最大化', () => {
	const clamped = { x: 0, y: 30, width: 1920, height: 1080 }
	assert(!isViewportFilling(clamped, VIEWPORT, { topSlack: 10 }), 'topSlack=10 时 y=30 应为 false')
})

test('空矩形与非有限值判定为非最大化', () => {
	assert(!isViewportFilling(null, VIEWPORT, {}), 'null 矩形应为 false')
	assert(!isViewportFilling({ x: Number.NaN, y: 0, width: 1920, height: 1080 }, VIEWPORT, {}), 'NaN 应为 false')
	assert(!isViewportFilling(fillRect(VIEWPORT), null, {}), 'null 视口应为 false')
})

/* ── planMaximizeClick:点击决策 ── */

test('无记录时点击 → maximize,preMaxRect 取当前矩形', () => {
	const current = { x: 1200, y: 80, width: 700, height: 500 }
	const plan = planMaximizeClick({ record: null, currentRect: current, viewport: VIEWPORT, topSlack: 0 })
	assertDeepEqual(plan, { action: 'maximize', preMaxRect: current }, '最大化计划')
})

test('记录存在且当前铺满 → restore,preMaxRect 取记录矩形', () => {
	const preMax = { x: 1200, y: 80, width: 700, height: 500 }
	const plan = planMaximizeClick({
		record: { rect: preMax, maximizedAt: 1 },
		currentRect: fillRect(VIEWPORT),
		viewport: VIEWPORT,
		topSlack: 0
	})
	assertDeepEqual(plan, { action: 'restore', preMaxRect: preMax }, '还原计划')
})

test('记录存在但当前偏离铺满(接管态)→ 重新 maximize', () => {
	const drifted = { x: 40, y: 40, width: 1600, height: 900 }
	const plan = planMaximizeClick({
		record: { rect: { x: 0, y: 0, width: 100, height: 100 }, maximizedAt: 1 },
		currentRect: drifted,
		viewport: VIEWPORT,
		topSlack: 0
	})
	assertDeepEqual(plan, { action: 'maximize', preMaxRect: drifted }, '接管后重最大化')
})

/* ── decideFloatState:扫描期状态判定 ── */

test('无记录 → idle 且记录为空', () => {
	const decision = decideFloatState({ record: null, currentRect: fillRect(VIEWPORT), viewport: VIEWPORT, topSlack: 0 })
	assertDeepEqual(decision, { state: 'idle', record: null }, '空闲判定')
})

test('记录 + 铺满 → maximized 且记录保留', () => {
	const record = { rect: { x: 10, y: 10, width: 300, height: 200 }, maximizedAt: 42 }
	const decision = decideFloatState({ record, currentRect: fillRect(VIEWPORT), viewport: VIEWPORT, topSlack: 0 })
	assertDeepEqual(decision, { state: 'maximized', record }, '最大化态保留记录')
})

test('记录 + 偏离铺满(接管)→ idle 且记录丢弃', () => {
	const decision = decideFloatState({
		record: { rect: { x: 10, y: 10, width: 300, height: 200 }, maximizedAt: 42 },
		currentRect: { x: 40, y: 40, width: 1600, height: 900 },
		viewport: VIEWPORT,
		topSlack: 0
	})
	assertDeepEqual(decision, { state: 'idle', record: null }, '接管丢弃记录')
})

test('刷新后按持久化布局铺满恢复 → maximized(还原按钮)', () => {
	const record = { rect: { x: 12, y: 90, width: 640, height: 480 }, maximizedAt: 7 }
	const decision = decideFloatState({
		record,
		currentRect: { x: 0, y: 0, width: VIEWPORT.width - 1, height: VIEWPORT.height },
		viewport: VIEWPORT,
		topSlack: 0
	})
	assert(decision.state === 'maximized', '刷新恢复铺满应为 maximized')
	assert(decision.record === record, '记录应原样保留(还原到此矩形)')
})

/* ── planMutualRestore:单实例互斥决策 ── */

test('无最大化浮窗时不需要互斥还原', () => {
	assert(planMutualRestore(null, 's1', 'float2') === false, '无 ref 应为 false')
})

test('最大化同一浮窗(重复点击)不需要互斥还原', () => {
	const ref = { sessionId: 's1', paneId: 'float1' }
	assert(planMutualRestore(ref, 's1', 'float1') === false, '同 pane 应为 false')
})

test('最大化第二个浮窗前需要还原第一个(跨 pane)', () => {
	const ref = { sessionId: 's1', paneId: 'float1' }
	assert(planMutualRestore(ref, 's1', 'float2') === true, '跨 pane 应为 true')
})

test('最大化第二个浮窗前需要还原第一个(跨 session)', () => {
	const ref = { sessionId: 's1', paneId: 'float1' }
	assert(planMutualRestore(ref, 's2', 'float1') === true, '跨 session 应为 true')
})

/* ── planDisposeDrop:延迟处置触发时的丢弃复核 ── */

test('处置复核:容器在场且浮窗真消失(收回停靠/关闭)应丢弃记录', () => {
	const decision = planDisposeDrop({ paneVisible: false, sessionAlive: true, unloading: false })
	assert(decision.drop === true, '真收回应 drop')
})

test('处置复核:卸载竞态期(reload/关页)应保留记录', () => {
	const decision = planDisposeDrop({ paneVisible: false, sessionAlive: false, unloading: true })
	assert(decision.drop === false, 'unloading 应保留')
})

test('处置复核:会话容器已断连(页面拆连/会话侧栏卸载)应保留记录', () => {
	const decision = planDisposeDrop({ paneVisible: false, sessionAlive: false, unloading: false })
	assert(decision.drop === false, '容器断连应保留(刷新恢复依赖)')
})

test('处置复核:宽限期内 pane 重建(元素重建/瞬态)应保留记录', () => {
	const decision = planDisposeDrop({ paneVisible: true, sessionAlive: true, unloading: false })
	assert(decision.drop === false, 'pane 重新在场应保留')
})

test('处置复核:卸载优先于在场判定', () => {
	const decision = planDisposeDrop({ paneVisible: true, sessionAlive: true, unloading: true })
	assert(decision.drop === false, 'unloading 优先')
})

/* ── planTakeOverDrop:接管宽限复核 ── */

test('接管复核:触发时矩形已回铺满(刷新重挂瞬态收敛)应保留记录', () => {
	const decision = planTakeOverDrop({ nowFilling: true })
	assert(decision.drop === false, '瞬态收敛应保留')
})

test('接管复核:触发时仍偏离铺满(用户手动拖动/缩放)应丢弃记录', () => {
	const decision = planTakeOverDrop({ nowFilling: false })
	assert(decision.drop === true, '持续偏离应 drop')
})

/* ── dropRecord:记录清理 ── */

test('dropRecord 只删除目标 pane 的记录', () => {
	const byPane = {
		float1: { rect: { x: 0, y: 0, width: 1, height: 1 }, maximizedAt: 1 },
		float2: { rect: { x: 2, y: 0, width: 1, height: 1 }, maximizedAt: 2 }
	}
	const next = dropRecord(byPane, 'float1')
	assert(!('float1' in next), 'float1 应被删除')
	assert('float2' in next, 'float2 应保留')
	assert(!('float1' in byPane) === false, '原映射不被修改(纯函数)')
})

test('dropRecord 对缺失 pane 返回原引用(调用方跳过写盘)', () => {
	const byPane = { float1: { rect: { x: 0, y: 0, width: 1, height: 1 }, maximizedAt: 1 } }
	assert(dropRecord(byPane, 'float9') === byPane, '缺失时应返回原引用')
})

test('dropRecord 清空后返回空映射', () => {
	const byPane = { float1: { rect: { x: 0, y: 0, width: 1, height: 1 }, maximizedAt: 1 } }
	assertDeepEqual(dropRecord(byPane, 'float1'), {}, '清空映射')
})

/* ── encode/decodeRecords:持久化编解码 ── */

test('encode → decode 往返一致', () => {
	const byPane = { float1: { rect: { x: 12, y: 90, width: 640, height: 480 }, maximizedAt: 42 } }
	const decoded = decodeRecords(encodeRecords(byPane))
	assertDeepEqual(decoded, byPane, '往返一致')
})

test('损坏 JSON 解码为空映射(自愈,不抛错)', () => {
	assertDeepEqual(decodeRecords('{not json'), {}, '坏 JSON → {}')
	assertDeepEqual(decodeRecords(null), {}, 'null → {}')
})

test('形状漂移(缺 byPane)解码为空映射', () => {
	assertDeepEqual(decodeRecords('{"version":1}'), {}, '缺 byPane → {}')
})

test('非法矩形条目被过滤,合法条目保留', () => {
	const raw = JSON.stringify({
		version: 1,
		byPane: {
			float1: { rect: { x: 1, y: 2, width: 3, height: 4 }, maximizedAt: 5 },
			float2: { rect: { x: 1, y: 2, width: 0, height: 4 }, maximizedAt: 5 },
			float3: { rect: { x: 1, y: 2, width: 'big', height: 4 }, maximizedAt: 5 },
			float4: { rect: null, maximizedAt: 5 },
			float5: { maximizedAt: 5 }
		}
	})
	const decoded = decodeRecords(raw)
	assert('float1' in decoded, '合法条目应保留')
	assert(!('float2' in decoded), '零宽矩形应被过滤')
	assert(!('float3' in decoded), '非数值宽度应被过滤')
	assert(!('float4' in decoded), 'null 矩形应被过滤')
	assert(!('float5' in decoded), '缺矩形应被过滤')
})

test('缺 maximizedAt 解码补 0', () => {
	const raw = JSON.stringify({ version: 1, byPane: { float1: { rect: { x: 1, y: 2, width: 3, height: 4 } } } })
	const decoded = decodeRecords(raw)
	assert(decoded.float1 && decoded.float1.maximizedAt === 0, 'maximizedAt 缺省为 0')
})

/* ── readIntents:fiber 锚定(宿主 r$ depth=1 契约,2026-12-03 验证修复轮) ── */

const { readIntents, readIntentsFromFiber, FIBER_WALK_MAX_DEPTH } = logic

/** 构造 fiber 节点替身。 */
function makeFiber(props, parentReturn) {
	return { memoizedProps: props, return: parentReturn || null }
}

/** 构造宿主 grip header 元素替身:DOM props(__reactProps$)无 intents。 */
function makeHeaderEl(fiber) {
	return {
		'__reactFiber$abc123': fiber,
		'__reactProps$abc123': { className: 'grip', 'data-dockkit-float-grip': '', onPointerDown: () => {} }
	}
}

const BOUND = { resizeFloat: () => {}, moveFloat: () => {} }

test('readIntents:depth=1 契约——intents 在 fiber.return 的 r$ memoizedProps 上命中', () => {
	const intents = { resizeFloat: () => {} }
	const paneFiber = makeFiber({ paneId: 'float5', tab: {}, labels: {}, intents })
	const headerFiber = makeFiber(
		{ className: 'grip', 'data-dockkit-float-grip': '', onPointerDown: () => {} },
		paneFiber
	)
	assert(readIntents(makeHeaderEl(headerFiber), 'float5') === intents, 'depth=1 命中 r$ 的 intents')
})

test('readIntents:旧缺陷形态(仅 __reactProps$ 带 intents)必败——回归守卫', () => {
	const legacy = { '__reactProps$abc123': { paneId: 'float5', intents: { resizeFloat: () => {} } } }
	assert(readIntents(legacy, 'float5') === undefined, '直读 __reactProps$ 的旧锚定必须失效(2026-12-03 缺陷形态)')
})

test('readIntents:无 __reactFiber$ key → undefined', () => {
	assert(readIntents({ '__reactProps$x': { intents: BOUND } }, 'p') === undefined, '无 fiber key 返回 undefined')
})

test('readIntents:非对象元素/null → undefined 不抛错', () => {
	assert(readIntents(null, 'p') === undefined, 'null 安全')
	assert(readIntents(undefined, 'p') === undefined, 'undefined 安全')
})

test('readIntents:fiber 链断(.return 缺失)且本层无 intents → undefined', () => {
	assert(readIntents(makeHeaderEl(makeFiber({ className: '' })), 'p') === undefined, '链断返回 undefined')
})

test('readIntents:paneId 与浮窗 data-dockkit-float 不一致 → 拒配(跨 pane 防误配)', () => {
	const paneFiber = makeFiber({ paneId: 'float-other', intents: { resizeFloat: () => {} } })
	const headerFiber = makeFiber({ className: '' }, paneFiber)
	assert(readIntents(makeHeaderEl(headerFiber), 'float-mine') === undefined, '跨 pane intents 拒配')
})

test('readIntentsFromFiber:上限内(depth=2 包装层)仍可取得(防御面)', () => {
	const target = makeFiber({ paneId: 'p2', intents: BOUND })
	const w1 = makeFiber({}, target)
	const w0 = makeFiber({ className: '' }, w1)
	assert(readIntentsFromFiber(w0, 'p2') === BOUND, 'depth=2 命中')
})

test('readIntentsFromFiber:超出深度上限不可达(有界终止)', () => {
	const target = makeFiber({ paneId: 'p', intents: BOUND })
	let above = target
	for (let i = 0; i <= FIBER_WALK_MAX_DEPTH; i++) above = { memoizedProps: { i }, return: above }
	assert(readIntentsFromFiber(above, 'p') === undefined, '超限返回 undefined')
})

test('readIntentsFromFiber:fiber.return 自引用环有界终止(不死循环)', () => {
	const cyc = makeFiber({ className: '' })
	cyc.return = cyc
	const t0 = Date.now()
	assert(readIntentsFromFiber(cyc, 'p') === undefined, '环返回 undefined')
	assert(Date.now() - t0 < 500, '有界终止不挂起')
})

test('readIntentsFromFiber:本层形状不符(resizeFloat 缺失)继续上行,上层命中', () => {
	const target = makeFiber({ paneId: 'p', intents: BOUND })
	const mid = makeFiber({ intents: { moveFloat: () => {} } }, target)
	assert(readIntentsFromFiber(mid, 'p') === BOUND, '跳过不符层,上层命中')
})

/* ── 汇总 ── */

console.log(`\n${passed} passed, ${failed} failed`)
process.exitCode = failed === 0 ? 0 : 1
