/**
 * fiber 存活探测 + 名称导航跨实例委托注册表单测（fiberLive.ts，2026-12-14
 * HMR 换代僵尸自愈）：
 * - fiberLive：无 fiber 信息按存活（测试桩/形状漂移不误杀）；uid 为 null
 *   （已 dispose）或 state 非 LOADING/ACTIVE（FAILED/DISPOSED/UNLOADING）判
 *   失效；属性读取抛错按存活；
 * - 委托注册表：登记顺序即安装顺序、末位最新；事件期解析取最新存活者、跳过
 *   失效者；注销幂等；全灭返回 null（调用方不拦截）；globalThis 键跨实例共享。
 */
import { afterEach, describe, expect, it } from 'vitest'
import {
  WSNAV_DELEGATES_KEY,
  fiberLive,
  registerWsnavDelegate,
  resolveWsnavDelegate,
  wsnavDelegates,
} from '../src/client/fiberLive.js'
import type { WsnavDelegate } from '../src/client/fiberLive.js'

afterEach(() => {
  delete (globalThis as { [WSNAV_DELEGATES_KEY]?: unknown })[WSNAV_DELEGATES_KEY]
})

describe('fiberLive：宿主 fiber 存活探测', () => {
  it('无 fiber 信息（测试桩 / 形状漂移）按存活——宁多留一代不误杀', () => {
    expect(fiberLive({})).toBe(true)
    expect(fiberLive({ fiber: undefined })).toBe(true)
    expect(fiberLive(null)).toBe(true)
    expect(fiberLive(undefined)).toBe(true)
  })

  it('真实 cordis Fiber 形态：ACTIVE(2)/LOADING(1) 存活；FAILED(3)/DISPOSED(4)/UNLOADING(5)/PENDING(0) 失效', () => {
    expect(fiberLive({ fiber: { uid: 7, state: 2 } })).toBe(true)
    expect(fiberLive({ fiber: { uid: 7, state: 1 } })).toBe(true) // apply 执行中（_reload 期 state=1）
    expect(fiberLive({ fiber: { uid: 7, state: 3 } })).toBe(false)
    expect(fiberLive({ fiber: { uid: 7, state: 4 } })).toBe(false)
    expect(fiberLive({ fiber: { uid: 7, state: 5 } })).toBe(false)
    expect(fiberLive({ fiber: { uid: 7, state: 0 } })).toBe(false)
  })

  it('uid 为 null（fiber.dispose 已置位）即失效，无论 state', () => {
    expect(fiberLive({ fiber: { uid: null, state: 2 } })).toBe(false)
    expect(fiberLive({ fiber: { uid: null, state: 5 } })).toBe(false)
  })

  it('fiber 属性读取抛错（代理陷阱等）按存活，不外溢', () => {
    const hostile = {
      get fiber(): never {
        throw new Error('cannot get property "fiber" without inject')
      },
    }
    expect(fiberLive(hostile)).toBe(true)
  })
})

function makeDelegate(id: string, live: () => boolean): WsnavDelegate & { calls: string[] } {
  const calls: string[] = []
  return {
    calls,
    selectProject: (name) => {
      calls.push(`${id}:select:${name}`)
    },
    tipEnter: (name) => {
      calls.push(`${id}:enter:${name}`)
    },
    tipLeave: () => {
      calls.push(`${id}:leave`)
    },
    isLive: live,
  }
}

describe('Wsnav 委托注册表', () => {
  it('登记顺序即安装顺序（末位最新），注销幂等且只移除自身', () => {
    const a = makeDelegate('a', () => true)
    const b = makeDelegate('b', () => true)
    const unregisterA = registerWsnavDelegate(a)
    registerWsnavDelegate(b)
    expect(wsnavDelegates()).toEqual([a, b])
    unregisterA()
    unregisterA() // 幂等
    expect(wsnavDelegates()).toEqual([b])
  })

  it('事件期解析：取最新存活实例（新代优先），层由旧代挂也落到新代', () => {
    const old = makeDelegate('old', () => true)
    const fresh = makeDelegate('fresh', () => true)
    registerWsnavDelegate(old)
    registerWsnavDelegate(fresh)
    const resolved = resolveWsnavDelegate(old) // 旧代挂的层发起解析
    expect(resolved).toBe(fresh)
    resolved?.selectProject('fenix-harness')
    expect(fresh.calls).toEqual(['fresh:select:fenix-harness'])
    expect(old.calls).toEqual([])
  })

  it('最新实例已失效则跳过，落到更早的存活实例（HMR 换代空窗）', () => {
    const old = makeDelegate('old', () => true)
    const zombie = makeDelegate('zombie', () => false)
    registerWsnavDelegate(old)
    registerWsnavDelegate(zombie)
    expect(resolveWsnavDelegate(zombie)).toBe(old)
    expect(resolveWsnavDelegate(old)).toBe(old)
  })

  it('全部失效 → null：调用方不拦截（原生行为兜底），不落到失效闭包', () => {
    const a = makeDelegate('a', () => false)
    const b = makeDelegate('b', () => false)
    registerWsnavDelegate(a)
    registerWsnavDelegate(b)
    expect(resolveWsnavDelegate(a)).toBeNull()
    expect(resolveWsnavDelegate(b)).toBeNull()
  })

  it('注册表为空时自身存活则自办（注册表被外部清空的回落）', () => {
    const self = makeDelegate('self', () => true)
    expect(resolveWsnavDelegate(self)).toBe(self)
    const dead = makeDelegate('dead', () => false)
    expect(resolveWsnavDelegate(dead)).toBeNull()
  })

  it('注册表挂 globalThis：跨 bundle 执行（HMR 换代重执行模块）共享同一份', () => {
    const a = makeDelegate('a', () => true)
    registerWsnavDelegate(a)
    const viaGlobal = (globalThis as { [WSNAV_DELEGATES_KEY]?: WsnavDelegate[] })[WSNAV_DELEGATES_KEY]
    expect(viaGlobal).toBeDefined()
    expect(viaGlobal).toContain(a)
  })

  it('新实例登记时清退已失效条目（僵尸 disposer 未跑成永不自注，不随换代次数累积）', () => {
    const zombieA = makeDelegate('zombieA', () => false)
    const live = makeDelegate('live', () => true)
    const zombieB = makeDelegate('zombieB', () => false)
    registerWsnavDelegate(zombieA)
    registerWsnavDelegate(live) // 登记 live 时 zombieA 已失效 → 清退
    expect(wsnavDelegates()).toEqual([live])
    registerWsnavDelegate(zombieB)
    expect(wsnavDelegates()).toEqual([live, zombieB]) // live 保留；zombieB 刚登记（登记后才会失效）
    const fresh = makeDelegate('fresh', () => true)
    registerWsnavDelegate(fresh) // 登记 fresh 时 zombieB 已失效 → 清退
    expect(wsnavDelegates()).toEqual([live, fresh])
    expect(resolveWsnavDelegate(zombieB)).toBe(fresh)
  })
})
