/**
 * 菜单语言即时刷新单测（i18n 宿主跟随轮）：fixedEntryLabelThunk 求值档随
 * pluginLocale 切换；installMenuLocaleRefresher 在 locale/change 时对 4 条目
 * 遮蔽重注册（priority -10 + 词典 thunk label + icon 单例；fenix-activities 的
 * -10 遮蔽位归 installOpsAlertBadge 独占、由其订阅 locale/change 自行重注册，
 * 见 2026-11-26 review e8a287ba1bee），收口清注册退订。
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fixedEntryLabelThunk } from '../src/client/panels.js'
import { installMenuLocaleRefresher } from '../src/client/index.js'
import { resetPluginLocale, setPluginLocale } from '../src/client/pluginLocale.js'

afterEach(() => resetPluginLocale())

describe('fixedEntryLabelThunk', () => {
  it('普通条目求值=词典当前档（string）；运维条目求值含计数 pill（ReactElement）', () => {
    expect(fixedEntryLabelThunk('fenix-overview')()).toBe('概览')
    setPluginLocale('en')
    expect(fixedEntryLabelThunk('fenix-overview')()).toBe('Overview')
    const ops = fixedEntryLabelThunk('fenix-activities')()
    expect(typeof ops).toBe('object')
    expect(JSON.stringify(ops)).toContain('Ops')
  })
})

type RegisteredEntry = { options: Record<string, unknown>; component: unknown }

function makeStubCtx() {
  const registered: RegisteredEntry[] = []
  const disposed: RegisteredEntry[] = []
  let listener: ((snapshot: unknown) => void) | undefined
  const ctx = {
    slots: {
      register: (options: Record<string, unknown>, component: unknown) => {
        const entry = { options, component }
        registered.push(entry)
        return () => disposed.push(entry)
      },
    },
    locale: { getSnapshot: () => ({ active: 'zh' }) },
    on: (_event: 'locale/change', fn: (snapshot: unknown) => void) => {
      listener = fn
      return () => {
        listener = undefined
      }
    },
    fire: (snapshot: unknown) => listener?.(snapshot),
  }
  return { ctx, registered, disposed }
}

describe('installMenuLocaleRefresher', () => {
  it('locale/change → 4 条目遮蔽重注册（-10 + 词典 thunk，跳过 fenix-activities）；en 档求值即英文', () => {
    const { ctx, registered, disposed } = makeStubCtx()
    const stop = installMenuLocaleRefresher(ctx as never)
    // 真实装配链：installLocaleFollow 先于本刷新器订阅并在其回调喂
    // setPluginLocale——本桩按同一语义先喂档再触发事件。
    setPluginLocale('en')
    ctx.fire({ active: 'en' })
    expect(registered).toHaveLength(4)
    for (const entry of registered) {
      expect(entry.options.priority).toBe(-10)
      expect(typeof entry.options.label).toBe('function')
      expect(entry.options.id).not.toBe('fenix-activities')
    }
    const labels = registered.map((e) => (e.options.label as () => unknown)())
    expect(labels[0]).toBe('Overview')
    expect(labels[2]).toBe('Config')
    expect(labels[3]).toBe('Help')
    stop()
  })

  it('重注册幂等：再次切换先收旧遮蔽再注册；收口清全部遮蔽注册', () => {
    const { ctx, registered, disposed } = makeStubCtx()
    const stop = installMenuLocaleRefresher(ctx as never)
    ctx.fire({ active: 'en' })
    ctx.fire({ active: 'zh' })
    expect(registered).toHaveLength(8) // 4 × 2 轮
    expect(disposed).toHaveLength(4) // 每轮先收上一轮
    expect(String((registered[4]?.options.label as () => unknown)())).toBe('概览')
    stop()
    expect(disposed).toHaveLength(8) // 收口清本轮全部
    ctx.fire({ active: 'en' }) // 退订后事件不再触发
    expect(registered).toHaveLength(8)
  })

  /* ============ HMR 换代僵尸自愈（2026-12-14） ============ */

  it('宿主 fiber 已失效（apply disposer 未跑成的僵尸）：locale/change 不再重注册并自停', () => {
    const { ctx, registered } = makeStubCtx()
    ;(ctx as unknown as { fiber: unknown }).fiber = { uid: null, state: 2 } // fiber.dispose 已置位
    const stop = installMenuLocaleRefresher(ctx as never)
    ctx.fire({ active: 'en' })
    expect(registered).toHaveLength(0) // 此前此处必抛 inactive context → 每秒 warn
    stop()
  })

  it('fiber 存活（ACTIVE/LOADING）不触发自守：重注册照常', () => {
    const { ctx, registered } = makeStubCtx()
    ;(ctx as unknown as { fiber: unknown }).fiber = { uid: 3, state: 2 }
    const stop = installMenuLocaleRefresher(ctx as never)
    ctx.fire({ active: 'en' })
    expect(registered).toHaveLength(4)
    stop()
  })

  it('stop 后已入队的 poll 回调不再续期（finally 盲续期会让僵尸轮询永不停表）', () => {
    vi.useFakeTimers()
    ;(globalThis as { window?: unknown }).window = {} // 有 window 才启动 1s 轮询链
    try {
      const { ctx } = makeStubCtx()
      const stop = installMenuLocaleRefresher(ctx as never)
      expect(vi.getTimerCount()).toBe(1) // 首轮同步 poll 已续期一次
      vi.advanceTimersByTime(1000)
      expect(vi.getTimerCount()).toBe(1) // 轮询正常续期
      stop()
      expect(vi.getTimerCount()).toBe(0) // 清掉在册定时器
      // 模拟「stop 与已入队回调同拍」：即便有回调在 stop 后才执行，也不得再续期
      vi.advanceTimersByTime(5000)
      expect(vi.getTimerCount()).toBe(0)
      stop() // 幂等
    } finally {
      delete (globalThis as { window?: unknown }).window
      vi.useRealTimers()
    }
  })

  it('宿主 fiber 失效时轮询自停：推进 1s 后不再续期', () => {
    vi.useFakeTimers()
    ;(globalThis as { window?: unknown }).window = {}
    try {
      const { ctx } = makeStubCtx()
      ;(ctx as unknown as { fiber: unknown }).fiber = { uid: 3, state: 2 }
      const stop = installMenuLocaleRefresher(ctx as never)
      expect(vi.getTimerCount()).toBe(1)
      // 换代：宿主 fiber 失效（订阅仍活、apply disposer 未跑成）
      ;(ctx as unknown as { fiber: unknown }).fiber = { uid: null, state: 5 }
      vi.advanceTimersByTime(1000)
      expect(vi.getTimerCount()).toBe(0) // 自停，不再每秒 warn
      stop()
    } finally {
      delete (globalThis as { window?: unknown }).window
      vi.useRealTimers()
    }
  })
})
