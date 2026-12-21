/**
 * URL 路由器单测（urlRouter.ts，SPEC「页面/会话切换同步 URL」）：
 * - hash 编解码：三种互斥形态（#panel / #panel&route / #session）的解析与
 *   格式化，老链接 `#panel=<id>` 逐字兼容，非法百分号序列按无深链处理；
 * - 视图 → URL：boot 期不写、settle 后 push、同值零写、route 等于面板默认
 *   首页时省略、`?token=` 查询串保留；
 * - URL → 视图：hashchange 驱动 selectPanel / openSession，未注册/归档吞错；
 * - selectPanel 包装：用户切换重置面板内 route、navigatePanel 保留 route、
 *   URL 已点名同面板时保留 route（项目面板晚注册补切口径）；
 * - iframe 路由观察：挂载期轮询 replaceState 写 `&route=`、srcRouteFor 挂载期
 *   稳定（宿主重渲染不改 src）、卸载停轮询。
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { bootToNewSession } from '../src/client/index.js'
import { formatViewHash, installUrlRouter, parseViewHash } from '../src/client/urlRouter.js'
import type { UrlRouter, UrlRouterContext, UrlView } from '../src/client/urlRouter.js'

describe('parseViewHash / formatViewHash：hash 编解码', () => {
  it('空 hash / 仅 # / 非本路由器键 → 无视图', () => {
    expect(parseViewHash('')).toEqual({ kind: 'none' })
    expect(parseViewHash('#')).toEqual({ kind: 'none' })
    expect(parseViewHash('#foo=bar')).toEqual({ kind: 'none' })
  })

  it('老链接 #panel=<id> 逐字兼容：无 route', () => {
    expect(parseViewHash('#panel=plugins')).toEqual({ kind: 'panel', panelId: 'plugins', route: undefined })
  })

  it('#panel=<id>&route=<r> 解析出面板内路由（%2F 编码与裸斜杠等价）', () => {
    expect(parseViewHash('#panel=fenix-overview&route=/specs/abc')).toEqual({
      kind: 'panel',
      panelId: 'fenix-overview',
      route: '/specs/abc',
    })
    expect(parseViewHash('#panel=fenix-overview&route=%2Fspecs%2Fabc')).toEqual({
      kind: 'panel',
      panelId: 'fenix-overview',
      route: '/specs/abc',
    })
  })

  it('#session=<id> 解析出会话视图', () => {
    expect(parseViewHash('#session=session-0fd78f0b')).toEqual({ kind: 'session', sessionId: 'session-0fd78f0b' })
  })

  it('非法百分号序列（分享/手输链接 #panel=100%）按无深链处理，不抛 URIError', () => {
    expect(() => parseViewHash('#panel=100%')).not.toThrow()
    expect(parseViewHash('#panel=100%')).toEqual({ kind: 'none' })
  })

  it('空值（#panel= / #session=）按无视图', () => {
    expect(parseViewHash('#panel=')).toEqual({ kind: 'none' })
    expect(parseViewHash('#session=')).toEqual({ kind: 'none' })
  })

  it('格式化：无视图为空串；会话/面板/面板+路由三种形态', () => {
    expect(formatViewHash({ kind: 'none' })).toBe('')
    expect(formatViewHash({ kind: 'session', sessionId: 'session-123' })).toBe('#session=session-123')
    expect(formatViewHash({ kind: 'panel', panelId: 'plugins', route: undefined })).toBe('#panel=plugins')
    expect(formatViewHash({ kind: 'panel', panelId: 'fenix-overview', route: '/specs/abc' })).toBe(
      '#panel=fenix-overview&route=/specs/abc',
    )
  })

  it('格式化再解析回到同一视图（规范形态往返）', () => {
    const views: UrlView[] = [
      { kind: 'none' },
      { kind: 'session', sessionId: 'session-123' },
      { kind: 'panel', panelId: 'plugins', route: undefined },
      { kind: 'panel', panelId: 'fenix-overview', route: '/specs/abc?x=1' },
    ]
    for (const view of views) {
      expect(parseViewHash(formatViewHash(view))).toEqual(view)
    }
  })
})

/* ===================== 路由器测试台（window/history/ctx 桩） ===================== */

interface HistoryCall {
  readonly method: 'pushState' | 'replaceState'
  readonly url: string
  readonly state: unknown
}

interface FakeWindow {
  readonly location: { hash: string; pathname: string; search: string }
  readonly history: {
    state: unknown
    replaceState(state: unknown, title: string, url?: string): void
    pushState(state: unknown, title: string, url?: string): void
  }
  readonly calls: HistoryCall[]
  readonly listeners: Map<string, Array<() => void>>
  /** 模拟浏览器历史步进：改 hash 并派发 hashchange。 */
  traverse(hash: string): void
}

function installFakeWindow(hash = '', search = ''): FakeWindow {
  const calls: HistoryCall[] = []
  const listeners = new Map<string, Array<() => void>>()
  const location = { hash, pathname: '/', search }
  const apply = (method: 'pushState' | 'replaceState', url: string | undefined, state: unknown): void => {
    calls.push({ method, url: url ?? '', state })
    if (url !== undefined && url !== '') {
      const queryAt = url.indexOf('?')
      const hashAt = url.indexOf('#')
      location.pathname = url.slice(0, queryAt === -1 ? (hashAt === -1 ? url.length : hashAt) : queryAt)
      location.search = queryAt === -1 ? '' : url.slice(queryAt, hashAt === -1 ? url.length : hashAt)
      location.hash = hashAt === -1 ? '' : url.slice(hashAt)
    }
  }
  const win: FakeWindow = {
    location,
    calls,
    listeners,
    history: {
      state: null as unknown,
      replaceState: (state: unknown, _t: string, url?: string) => apply('replaceState', url ?? '', state),
      pushState: (state: unknown, _t: string, url?: string) => apply('pushState', url ?? '', state),
    },
    traverse(next: string): void {
      location.hash = next
      for (const fn of listeners.get('hashchange') ?? []) fn()
    },
  }
  ;(globalThis as { window?: unknown }).window = {
    location,
    history: win.history,
    addEventListener: (type: string, fn: () => void) => {
      const list = listeners.get(type) ?? []
      list.push(fn)
      listeners.set(type, list)
    },
    removeEventListener: (type: string, fn: () => void) => {
      const list = listeners.get(type) ?? []
      listeners.set(
        type,
        list.filter((item) => item !== fn),
      )
    },
  }
  return win
}

afterEach(() => {
  delete (globalThis as { window?: unknown }).window
  vi.useRealTimers()
  vi.restoreAllMocks()
})

interface SessionRow {
  readonly retainedBy?: { readonly mainView?: number }
  readonly archived?: boolean
}

/** 最小 ctx 桩：layout（selectPanel + panelInfo）、uiWorkspace、sessions.list，全部可观测。 */
function stubContext(
  options: {
    sessions?: Record<string, SessionRow>
    activePanel?: string | null
    phase?: string
    /**
     * 镜像真实宿主 store 的同值重选语义（dsh-client-store：action 经 immer
     * produce，同值赋值无改动 → zustand Object.is 判等不通知订阅者）：置 true
     * 时 selectPanel 仅在 activePanelId 实际变化时通知。缺省保持「恒通知」
     * （既有用例口径）。
     */
    quietReselect?: boolean
  } = {},
) {
  const state = {
    activePanelId: (options.activePanel ?? null) as string | null,
    sessions: { ...(options.sessions ?? {}) } as Record<string, SessionRow>,
    phase: options.phase ?? 'ready',
  }
  const panelListeners = new Set<() => void>()
  const sessionListeners = new Set<() => void>()
  const calls = {
    selectPanel: [] as (string | null)[],
    openSession: [] as string[],
    startSession: 0,
  }
  /** 宿主侧改变当前会话（retainedBy.mainView 归属）并通知订阅者。 */
  function selectSession(id: string | undefined): void {
    for (const row of Object.values(state.sessions)) delete (row as { retainedBy?: unknown }).retainedBy
    if (id !== undefined && state.sessions[id] !== undefined) {
      state.sessions[id] = { ...state.sessions[id], retainedBy: { mainView: 1 } }
    }
    for (const fn of sessionListeners) fn()
  }
  const registered = new Set<string>()
  const layout = {
    selectPanel(id: string | null): void {
      // 先登记尝试再校验：未注册 id 的深链尝试可被断言（错误随后抛出由路由器吞掉）
      calls.selectPanel.push(id)
      if (id !== null && !registered.has(id)) throw new Error(`layout.selectPanel: main panel "${id}" is not registered`)
      const changed = state.activePanelId !== id
      state.activePanelId = id
      if (changed || options.quietReselect !== true) for (const fn of panelListeners) fn()
    },
    panelInfo: {
      getSnapshot: () => ({ activePanelId: state.activePanelId }),
      subscribe(listener: () => void): () => void {
        panelListeners.add(listener)
        return () => panelListeners.delete(listener)
      },
    },
  }
  const sessionsList = {
    getSnapshot: () => ({
      phase: state.phase,
      ids: Object.keys(state.sessions),
      byId: state.sessions,
    }),
    subscribe(listener: () => void): () => void {
      sessionListeners.add(listener)
      return () => sessionListeners.delete(listener)
    },
  }
  const uiWorkspace = {
    /** 镜像原生 openSession：retain(target,{source:'mainView'}) → 列表通知 → selectPanel(null)。 */
    openSession(id: string): void {
      calls.openSession.push(id)
      selectSession(id)
      layout.selectPanel(null)
    },
    startSession(): void {
      calls.startSession += 1
    },
    workspaces: {
      list: {
        getSnapshot: () => ({
          phase: state.phase,
          items: [],
          archivedSessionIds: Object.keys(state.sessions).filter((id) => state.sessions[id]?.archived === true),
        }),
      },
    },
  }
  const ctx: UrlRouterContext = { layout, sessions: { list: sessionsList }, uiWorkspace }
  return {
    ctx,
    calls,
    registered,
    state,
    selectSession,
  }
}

describe('视图 → URL 同步', () => {
  it('boot 落点未完成前不写 URL（深链不得被恢复过程覆盖）', () => {
    const win = installFakeWindow('#session=session-deep')
    const stub = stubContext({ sessions: { 'session-a': {}, 'session-deep': {} } })
    const router = installUrlRouter(stub.ctx, { defaultRouteOf: () => undefined })
    stub.selectSession('session-a')
    expect(win.calls).toEqual([])
    expect(win.location.hash).toBe('#session=session-deep')
    router.dispose()
  })

  it('settle 后：当前会话（retainedBy.mainView）变化 → pushState #session=<id>，查询串保留', () => {
    const win = installFakeWindow('', '?token=abc')
    const stub = stubContext({ sessions: { 'session-a': {}, 'session-b': {} } })
    const router = installUrlRouter(stub.ctx, { defaultRouteOf: () => undefined })
    stub.selectSession('session-a')
    router.settleBoot()
    expect(win.calls).toEqual([{ method: 'replaceState', url: '/?token=abc#session=session-a', state: null }])
    stub.selectSession('session-b')
    expect(win.calls).toEqual([
      { method: 'replaceState', url: '/?token=abc#session=session-a', state: null },
      { method: 'pushState', url: '/?token=abc#session=session-b', state: null },
    ])
    router.dispose()
  })

  it('同一状态的重复通知零写入（不产生垃圾历史条目）', () => {
    const win = installFakeWindow()
    const stub = stubContext({ sessions: { 'session-a': {} } })
    const router = installUrlRouter(stub.ctx, { defaultRouteOf: () => undefined })
    router.settleBoot()
    stub.selectSession('session-a')
    stub.selectSession('session-a')
    expect(win.calls.filter((call) => call.url.includes('session-a'))).toHaveLength(1)
    router.dispose()
  })

  it('面板选中 → #panel=<id>（route 等于面板默认首页时省略）；回到会话 → #session=<当前会话>', () => {
    const win = installFakeWindow()
    const stub = stubContext({ sessions: { 'session-a': {} } })
    stub.registered.add('fenix-overview')
    const router = installUrlRouter(stub.ctx, {
      defaultRouteOf: (id) => (id === 'fenix-overview' ? '/overview' : undefined),
    })
    stub.selectSession('session-a')
    router.settleBoot()
    stub.ctx.layout.selectPanel('fenix-overview')
    expect(win.location.hash).toBe('#panel=fenix-overview')
    router.attachIframe('fenix-overview', fakeIframe('#/overview'))
    expect(win.location.hash).toBe('#panel=fenix-overview')
    stub.ctx.layout.selectPanel(null)
    expect(win.location.hash).toBe('#session=session-a')
    expect(win.calls.map((call) => call.method)).toEqual(['replaceState', 'pushState', 'pushState'])
    router.dispose()
  })
})

/* ===================== 失效实例自守（HMR 换代僵尸） ===================== */

describe('失效实例自守：宿主 fiber 失效后不再写 URL、不再驱动导航并自 dispose', () => {
  /** 给桩 ctx 挂可变 fiber（真实 cordis 在 parent.extend 时定义为自有属性）。 */
  function withFiber(stub: ReturnType<typeof stubContext>, fiber: { uid: number | null; state: number }): void {
    ;(stub.ctx as unknown as { fiber: unknown }).fiber = fiber
  }

  it('僵尸路由器（订阅仍活着）：panelInfo/sessions 通知不再 pushState("/")，与新代互搏止住', () => {
    const win = installFakeWindow('#session=session-a')
    const stub = stubContext({ sessions: { 'session-a': {}, 'session-b': {} } })
    const fiber: { uid: number | null; state: number } = { uid: 1, state: 2 }
    withFiber(stub, fiber)
    const router = installUrlRouter(stub.ctx, { defaultRouteOf: () => undefined })
    stub.selectSession('session-a')
    router.settleBoot()
    const baseline = win.calls.length // settle 对账（hash 已是当前会话 → 同值零写）
    // 宿主 fiber 失效（HMR 换代：apply disposer 未跑成、订阅未退）
    fiber.uid = null
    stub.selectSession('session-b')
    expect(win.calls).toHaveLength(baseline) // 零写入：此前实测此处 pushState('/')
    expect(win.location.hash).toBe('#session=session-a')
    expect(stub.calls.selectPanel).toEqual([])
    // 自 dispose：hashchange 监听已摘、订阅已退（再通知也零动作）
    expect(win.listeners.get('hashchange') ?? []).toHaveLength(0)
    win.traverse('#session=session-b')
    expect(win.calls).toHaveLength(baseline)
    expect(stub.calls.openSession).toEqual([])
    expect(() => router.dispose()).not.toThrow() // 幂等
  })

  it('UNLOADING(5)/FAILED(3) 同判失效；LOADING(1)（apply 执行中）仍存活', () => {
    const win = installFakeWindow('#session=session-a')
    const stub = stubContext({ sessions: { 'session-a': {}, 'session-b': {} } })
    const fiber: { uid: number | null; state: number } = { uid: 1, state: 1 }
    withFiber(stub, fiber)
    const router = installUrlRouter(stub.ctx, { defaultRouteOf: () => undefined })
    stub.selectSession('session-a')
    router.settleBoot()
    expect(win.listeners.get('hashchange') ?? []).toHaveLength(1) // LOADING 不自守
    fiber.state = 5
    stub.selectSession('session-b')
    expect(win.location.hash).toBe('#session=session-a')
    expect(win.listeners.get('hashchange') ?? []).toHaveLength(0)
  })

  it('无 fiber 信息（测试桩/形状漂移）不触发自守：路由器照常工作', () => {
    const win = installFakeWindow()
    const stub = stubContext({ sessions: { 'session-a': {}, 'session-b': {} } })
    const router = installUrlRouter(stub.ctx, { defaultRouteOf: () => undefined })
    stub.selectSession('session-a')
    router.settleBoot()
    stub.selectSession('session-b')
    expect(win.location.hash).toBe('#session=session-b')
    router.dispose()
  })
})

/* ===================== iframe 桩（contentWindow.location.hash 可变） ===================== */

/** 假 iframe 窗口：location.hash 可变、history 方法可被接管、事件监听/派发记录。 */
interface FakeHistory {
  state: unknown
  /** 联合历史条目数（原生 pushState 增 1，replaceState 不变）。 */
  length: number
  replaceState(state: unknown, title: string, url?: string): void
  pushState(state: unknown, title: string, url?: string): void
  back(): void
  forward(): void
  go(delta?: number): void
}

/** 假 iframe 窗口：location.hash 可变、history.replaceState 记录、事件监听/派发记录。 */
interface FakeFrameWindow {
  readonly location: { hash: string; pathname: string; search: string }
  readonly history: FakeHistory
  readonly PopStateEvent: new (type: string) => { type: string }
  readonly HashChangeEvent: new (type: string) => { type: string }
  readonly replaced: string[]
  readonly pushed: string[]
  readonly dispatched: string[]
  /** 原生 back/forward/go 的联合历史步进记录（接管后应不再出现）。 */
  readonly nativeSteps: number[]
  addEventListener(type: string, listener: () => void): void
  removeEventListener(type: string, listener: () => void): void
  dispatchEvent(event: { type: string }): boolean
  /** 浏览器派发（真实 popstate/hashchange）驱动登记的监听。 */
  emit(type: string): void
}

interface FakeIframe {
  contentWindow: FakeFrameWindow
  getAttribute(name: string): string | null
  addEventListener(type: string, listener: () => void): void
  removeEventListener(type: string, listener: () => void): void
  /** 模拟 dashboard 内 pushState 导航：改 contentWindow 的 hash（不发事件）。 */
  navigate(hash: string): void
  /** 模拟 iframe 文档加载：换新 Window 对象（真实导航换 global）并派发 load。 */
  reload(hash: string): void
}

function fakeFrameWindow(hash: string): FakeFrameWindow {
  const listeners = new Map<string, Array<() => void>>()
  const replaced: string[] = []
  const pushed: string[] = []
  const dispatched: string[] = []
  const nativeSteps: number[] = []
  const location = { hash, pathname: '/fenix-dashboard/', search: '?embed=1' }
  class FakeEvent {
    constructor(readonly type: string) {}
  }
  const applyUrl = (url: string | undefined): void => {
    if (url !== undefined) location.hash = url.slice(url.indexOf('#'))
  }
  const history: FakeHistory = {
    state: null,
    length: 1,
    replaceState: (_state: unknown, _title: string, url?: string) => {
      replaced.push(url ?? '')
      applyUrl(url)
    },
    pushState: (state: unknown, _title: string, url?: string) => {
      history.length += 1
      history.state = state
      pushed.push(url ?? '')
      applyUrl(url)
    },
    back: () => nativeSteps.push(-1),
    forward: () => nativeSteps.push(1),
    go: (delta) => nativeSteps.push(delta ?? 0),
  }
  const win: FakeFrameWindow = {
    location,
    history,
    PopStateEvent: FakeEvent,
    HashChangeEvent: FakeEvent,
    replaced,
    pushed,
    dispatched,
    nativeSteps,
    addEventListener: (type, listener) => {
      const list = listeners.get(type) ?? []
      list.push(listener)
      listeners.set(type, list)
    },
    removeEventListener: (type, listener) => {
      const list = listeners.get(type) ?? []
      listeners.set(
        type,
        list.filter((item) => item !== listener),
      )
    },
    dispatchEvent: (event) => {
      dispatched.push(event.type)
      return true
    },
    emit: (type) => {
      for (const fn of [...(listeners.get(type) ?? [])]) fn()
    },
  }
  return win
}

function fakeIframe(srcHash: string): FakeIframe {
  const frameListeners = new Map<string, Array<() => void>>()
  let contentWindow = fakeFrameWindow('')
  const iframe: FakeIframe = {
    get contentWindow(): FakeFrameWindow {
      return contentWindow
    },
    getAttribute: (name) => (name === 'src' ? `/fenix-dashboard/?embed=1${srcHash}` : null),
    addEventListener: (type, listener) => {
      const list = frameListeners.get(type) ?? []
      list.push(listener)
      frameListeners.set(type, list)
    },
    removeEventListener: (type, listener) => {
      const list = frameListeners.get(type) ?? []
      frameListeners.set(
        type,
        list.filter((item) => item !== listener),
      )
    },
    navigate(hash: string): void {
      contentWindow.location.hash = hash
    },
    reload(hash: string): void {
      contentWindow = fakeFrameWindow(hash)
      for (const fn of [...(frameListeners.get('load') ?? [])]) fn()
    },
  }
  return iframe
}

describe('iframe 路由观察（dashboard → 宿主）', () => {
  it('面板内导航被轮询捕获 → replaceState 写 &route=（不 push，联合历史已由 iframe 产生）', () => {
    vi.useFakeTimers()
    const win = installFakeWindow('#panel=fenix-overview')
    const stub = stubContext({ activePanel: 'fenix-overview' })
    stub.registered.add('fenix-overview')
    const router = installUrlRouter(stub.ctx, { defaultRouteOf: () => '/overview' })
    router.settleBoot()
    const iframe = fakeIframe('#/overview')
    router.attachIframe('fenix-overview', iframe)
    iframe.contentWindow.location.hash = '#/overview'
    vi.advanceTimersByTime(300)
    expect(win.calls).toEqual([])
    iframe.navigate('#/specs/abc')
    vi.advanceTimersByTime(300)
    expect(win.calls).toEqual([{ method: 'replaceState', url: '/#panel=fenix-overview&route=/specs/abc', state: null }])
    router.dispose()
  })

  it('srcRouteFor 挂载期固定为挂载时路由（宿主重渲染不得改 src 触发 iframe 重载）', () => {
    vi.useFakeTimers()
    const win = installFakeWindow()
    const stub = stubContext({ activePanel: 'fenix-overview' })
    const router = installUrlRouter(stub.ctx, { defaultRouteOf: () => '/overview' })
    router.settleBoot()
    const iframe = fakeIframe('#/overview')
    router.attachIframe('fenix-overview', iframe)
    iframe.navigate('#/specs/abc')
    vi.advanceTimersByTime(300)
    expect(router.srcRouteFor('fenix-overview')).toBe('/overview')
    router.detachIframe('fenix-overview', iframe)
    expect(router.srcRouteFor('fenix-overview')).toBe('/specs/abc')
    router.dispose()
  })

  it('卸载后停止轮询：iframe 后续变化不再写 URL', () => {
    vi.useFakeTimers()
    const win = installFakeWindow('#panel=fenix-overview')
    const stub = stubContext({ activePanel: 'fenix-overview' })
    const router = installUrlRouter(stub.ctx, { defaultRouteOf: () => '/overview' })
    router.settleBoot()
    const iframe = fakeIframe('#/overview')
    router.attachIframe('fenix-overview', iframe)
    router.detachIframe('fenix-overview', iframe)
    iframe.navigate('#/specs/abc')
    vi.advanceTimersByTime(600)
    expect(win.calls).toEqual([])
    router.dispose()
  })
})

describe('URL → 视图（hashchange 读向）', () => {
  it('#panel=<id> → layout.selectPanel(id)；未注册 id 抛错被吞，维持当前视图', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const win = installFakeWindow()
      const stub = stubContext({ sessions: { 'session-a': {} } })
      stub.registered.add('fenix-overview')
      const router = installUrlRouter(stub.ctx, { defaultRouteOf: () => '/overview' })
      win.traverse('#panel=fenix-overview')
      expect(stub.calls.selectPanel).toEqual(['fenix-overview'])
      win.traverse('#panel=fenix-projects')
      expect(stub.calls.selectPanel).toEqual(['fenix-overview', 'fenix-projects'])
      router.dispose()
    } finally {
      warn.mockRestore()
    }
  })

  it('#panel=<id>&route=<r> → 选中面板且挂载 src 取该路由', () => {
    const win = installFakeWindow()
    const stub = stubContext({ sessions: { 'session-a': {} } })
    stub.registered.add('fenix-overview')
    const router = installUrlRouter(stub.ctx, { defaultRouteOf: () => '/overview' })
    win.traverse('#panel=fenix-overview&route=/specs/abc')
    expect(stub.calls.selectPanel).toEqual(['fenix-overview'])
    expect(router.srcRouteFor('fenix-overview')).toBe('/specs/abc')
    router.dispose()
  })

  it('#session=<id> → uiWorkspace.openSession(id)；已归档会话不打开', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const win = installFakeWindow()
      const stub = stubContext({ sessions: { 'session-a': {}, 'session-arch': { archived: true } } })
      const router = installUrlRouter(stub.ctx, { defaultRouteOf: () => undefined })
      win.traverse('#session=session-arch')
      expect(stub.calls.openSession).toEqual([])
      win.traverse('#session=session-a')
      expect(stub.calls.openSession).toEqual(['session-a'])
      router.dispose()
    } finally {
      warn.mockRestore()
    }
  })

  it('无 hash（手输根地址）不驱动任何导航', () => {
    const win = installFakeWindow('#session=session-a')
    const stub = stubContext({ sessions: { 'session-a': {} } })
    const router = installUrlRouter(stub.ctx, { defaultRouteOf: () => undefined })
    win.traverse('')
    expect(stub.calls.openSession).toEqual([])
    expect(stub.calls.selectPanel).toEqual([])
    router.dispose()
  })

  it('面板视图下后退到当前会话的 #session= 条目 → 回到会话视图（会话不变也要 selectPanel(null)）', () => {
    const win = installFakeWindow('#panel=plugins')
    const stub = stubContext({ sessions: { 'session-a': {} }, activePanel: 'plugins' })
    stub.selectSession('session-a')
    stub.registered.add('plugins')
    const router = installUrlRouter(stub.ctx, { defaultRouteOf: () => undefined })
    win.traverse('#session=session-a')
    // 面板选中不改会话：会话仍是 a，但视图必须从 plugins 面板回到会话
    expect(stub.calls.openSession).toEqual([])
    expect(stub.calls.selectPanel).toEqual([null])
    expect(win.location.hash).toBe('#session=session-a')
    router.dispose()
  })
})

describe('selectPanel 包装语义（面板内 route 的重置与保留）', () => {
  it('用户经侧栏切换到曾访问过内页的面板 → route 重置为默认首页', () => {
    vi.useFakeTimers()
    const win = installFakeWindow()
    const stub = stubContext({ activePanel: 'fenix-overview' })
    stub.registered.add('fenix-overview')
    stub.registered.add('plugins')
    const router = installUrlRouter(stub.ctx, { defaultRouteOf: () => '/overview' })
    router.settleBoot()
    const iframe = fakeIframe('#/overview')
    router.attachIframe('fenix-overview', iframe)
    iframe.navigate('#/specs/abc')
    vi.advanceTimersByTime(300)
    // 前置：内页确实被观察到并进了 URL（否则下方「重置」断言无从成立）。
    expect(win.location.hash).toBe('#panel=fenix-overview&route=/specs/abc')
    router.detachIframe('fenix-overview', iframe)
    stub.ctx.layout.selectPanel('plugins')
    expect(win.location.hash).toBe('#panel=plugins')
    stub.ctx.layout.selectPanel('fenix-overview')
    expect(win.location.hash).toBe('#panel=fenix-overview')
    expect(router.srcRouteFor('fenix-overview')).toBe('/overview')
    router.dispose()
  })

  it('navigatePanel(id, route)（文件定位等外挂深链）保留路由进 URL 与挂载 src', () => {
    const win = installFakeWindow()
    const stub = stubContext({ activePanel: null })
    stub.registered.add('fenix-project-demo')
    const router = installUrlRouter(stub.ctx, { defaultRouteOf: () => '/projects/demo' })
    router.settleBoot()
    router.navigatePanel('fenix-project-demo', '/projects/demo/specs/abc')
    expect(stub.calls.selectPanel).toEqual(['fenix-project-demo'])
    expect(win.location.hash).toBe('#panel=fenix-project-demo&route=/projects/demo/specs/abc')
    expect(router.srcRouteFor('fenix-project-demo')).toBe('/projects/demo/specs/abc')
    router.dispose()
  })

  // 工作区行名称点击（index.ts projectHomeOpener → navigatePanel 到项目首页）：
  // 2026-12-18 用户报障——地址栏已点名同面板带内页路由（停在 SPEC 详情，或以该
  // URL 打开/刷新）时再点工作区名，被 selectPanel 包装按「深链保留」处理而停在
  // 详情，回不到 SPEC 列表。名称点击语义 = 回项目首页：URL 规范化为 #panel=<id>
  // （默认首页省略 &route=），在册 iframe 驱动回首页。
  // 宿主 store 两种同值重选形态（真实宿主 immer 无改动不通知 / 桩恒通知）都必须
  // 成立，且写入是 replace——面板内导航不产顶层历史条目（与 iframe 路由轮询写
  // &route= 同口径；push 会让后退键「退半步」回到详情）。
  it.each([
    ['不通知', true],
    ['通知', false],
  ])('navigatePanel 到当前面板首页：URL 规范化、iframe 驱动回首页、replace 对账（宿主同值重选%s订阅者）', (_label, quietReselect) => {
    vi.useFakeTimers()
    const win = installFakeWindow('#panel=fenix-project-demo')
    const stub = stubContext({ activePanel: 'fenix-project-demo', quietReselect })
    stub.registered.add('fenix-project-demo')
    const router = installUrlRouter(stub.ctx, { defaultRouteOf: () => '/projects/demo' })
    router.settleBoot()
    const iframe = fakeIframe('#/projects/demo')
    router.attachIframe('fenix-project-demo', iframe)
    iframe.navigate('#/projects/demo/specs/abc')
    vi.advanceTimersByTime(300)
    // 前置：内页路由确实进了 URL（否则「规范化」断言无从成立）。
    expect(win.location.hash).toBe('#panel=fenix-project-demo&route=/projects/demo/specs/abc')
    win.calls.length = 0

    router.navigatePanel('fenix-project-demo', '#/projects/demo')

    expect(iframe.contentWindow.replaced).toEqual(['/fenix-dashboard/?embed=1#/projects/demo'])
    expect(win.location.hash).toBe('#panel=fenix-project-demo')
    expect(win.calls.map((call) => call.method)).toEqual(['replaceState'])
    expect(router.srcRouteFor('fenix-project-demo')).toBe('/projects/demo')
    router.dispose()
  })

  it('URL 已点名同面板带 route 时的 selectPanel（宽限期内面板注册补切）保留 route', () => {
    const win = installFakeWindow('#panel=fenix-project-demo&route=/projects/demo/specs/abc')
    const stub = stubContext({ activePanel: null })
    stub.registered.add('fenix-project-demo')
    const router = installUrlRouter(stub.ctx, { defaultRouteOf: () => '/projects/demo' })
    // boot 宽限期内（尚未 settle，路由器零写入）面板注册到位 → 补切 selectPanel
    stub.ctx.layout.selectPanel('fenix-project-demo')
    expect(win.location.hash).toBe('#panel=fenix-project-demo&route=/projects/demo/specs/abc')
    // 补切后 URL 已与视图一致：零写入
    expect(win.calls).toEqual([])
    expect(router.srcRouteFor('fenix-project-demo')).toBe('/projects/demo/specs/abc')
    router.dispose()
  })

  it('settleBoot 缺省把 URL 规范化为真实落点（失效深链不让地址栏说谎）', () => {
    const win = installFakeWindow('#session=session-arch')
    const stub = stubContext({ sessions: { 'session-arch': { archived: true } } })
    stub.selectSession(undefined)
    const router = installUrlRouter(stub.ctx, { defaultRouteOf: () => undefined })
    router.settleBoot()
    expect(win.calls).toEqual([{ method: 'replaceState', url: '/', state: null }])
    router.dispose()
  })
})

describe('boot 落点：深链优先于默认新会话', () => {
  function boot(
    hash: string,
    sessions: Record<string, SessionRow>,
    registeredPanels: readonly string[] = [],
  ): ReturnType<typeof stubContext> & {
    readonly win: FakeWindow
    readonly router: UrlRouter
    /** 再推进一轮 boot 轮询（250ms）。 */
    tick(ms?: number): void
    stop(): void
  } {
    vi.useFakeTimers()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const win = installFakeWindow(hash)
    const stub = stubContext({ sessions })
    for (const id of registeredPanels) stub.registered.add(id)
    const router = installUrlRouter(stub.ctx, { defaultRouteOf: () => '/overview' })
    const stop = bootToNewSession(stub.ctx as never, router)
    vi.advanceTimersByTime(250)
    const restoreWarn = (): void => warn.mockRestore()
    return Object.assign(stub, {
      win,
      router,
      tick: (ms = 250) => vi.advanceTimersByTime(ms),
      stop: () => {
        stop()
        restoreWarn()
      },
    })
  }

  it('#session=<有效会话> → openSession 直达，不落新会话', () => {
    const h = boot('#session=session-a', { 'session-a': {}, 'session-b': {} })
    expect(h.calls.openSession).toEqual(['session-a'])
    expect(h.calls.startSession).toBe(0)
    expect(h.win.location.hash).toBe('#session=session-a')
    h.stop()
    h.router.dispose()
  })

  it('#session=<不存在/已归档> → 回落 startSession，URL 规范化为真实落点', () => {
    const h = boot('#session=session-missing', { 'session-a': {}, 'session-arch': { archived: true } })
    expect(h.calls.openSession).toEqual([])
    expect(h.calls.startSession).toBe(1)
    expect(h.win.location.hash).toBe('')
    h.stop()
    h.router.dispose()
  })

  it('#session=<已归档> → 不打开归档会话，回落 startSession', () => {
    const h = boot('#session=session-arch', { 'session-arch': { archived: true } })
    expect(h.calls.openSession).toEqual([])
    expect(h.calls.startSession).toBe(1)
    h.stop()
    h.router.dispose()
  })

  it('#panel=<已注册>&route= → selectPanel 直达并保留 route，不落新会话', () => {
    const h = boot('#panel=fenix-overview&route=/specs/abc', {}, ['fenix-overview'])
    expect(h.calls.selectPanel).toEqual(['fenix-overview'])
    expect(h.calls.startSession).toBe(0)
    expect(h.win.location.hash).toBe('#panel=fenix-overview&route=/specs/abc')
    expect(h.router.srcRouteFor('fenix-overview')).toBe('/specs/abc')
    h.stop()
    h.router.dispose()
  })

  it('#panel=<晚注册> → 宽限轮询期内面板注册即直达（含 route），不落新会话、URL 不被改写', () => {
    const h = boot('#panel=fenix-project-demo&route=/projects/demo/specs/abc', {})
    // 首轮：面板未注册 → 进入宽限等待，尚未回落、URL 原样
    expect(h.calls.startSession).toBe(0)
    expect(h.win.location.hash).toBe('#panel=fenix-project-demo&route=/projects/demo/specs/abc')
    h.registered.add('fenix-project-demo')
    h.tick()
    expect(h.calls.selectPanel).toEqual(['fenix-project-demo', 'fenix-project-demo'])
    expect(h.calls.startSession).toBe(0)
    expect(h.win.location.hash).toBe('#panel=fenix-project-demo&route=/projects/demo/specs/abc')
    expect(h.router.srcRouteFor('fenix-project-demo')).toBe('/projects/demo/specs/abc')
    h.stop()
    h.router.dispose()
  })

  it('#panel=<未注册> → 宽限期（10s）内未注册才回落 startSession，URL 随之改写为真实落点', () => {
    const h = boot('#panel=fenix-project-demo', {})
    expect(h.calls.startSession).toBe(0)
    h.tick(9_000)
    expect(h.calls.startSession).toBe(0)
    // 宽限期内路由器零写入：URL 原样（深链等待兑现）
    expect(h.win.location.hash).toBe('#panel=fenix-project-demo')
    h.tick(1_500)
    expect(h.calls.startSession).toBe(1)
    // 宽限超时：深链失效，URL 规范化为真实落点（桩无会话 → 无 hash），地址栏不说谎
    expect(h.win.location.hash).toBe('')
    h.stop()
    h.router.dispose()
  })

  it('工作区/会话列表 10s 内未就绪 → 落点失败告警，但路由器照常 settle（之后视图变化仍同步 URL）', () => {
    vi.useFakeTimers()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const win = installFakeWindow('')
    const stub = stubContext({ sessions: { 'session-a': {} }, phase: 'pending' })
    const router = installUrlRouter(stub.ctx, { defaultRouteOf: () => undefined })
    const stop = bootToNewSession(stub.ctx as never, router)
    vi.advanceTimersByTime(250 * 41)
    stop()
    warn.mockRestore()
    expect(stub.calls.startSession).toBe(0)
    stub.selectSession('session-a')
    expect(win.calls.map((call) => call.url)).toEqual(['/#session=session-a'])
    router.dispose()
  })

  it('无深链 → startSession 默认落点', () => {
    const h = boot('', {})
    expect(h.calls.openSession).toEqual([])
    expect(h.calls.selectPanel).toEqual([])
    expect(h.calls.startSession).toBe(1)
    h.stop()
    h.router.dispose()
  })
})

describe('评审修复：历史形状与 iframe 驱动', () => {
  it('面板在显示时后退到另一个会话的 #session= 条目 → 切会话回会话视图，不产生垃圾历史条目', () => {
    const win = installFakeWindow('#panel=plugins')
    const stub = stubContext({ sessions: { 'session-a': {}, 'session-b': {} }, activePanel: 'plugins' })
    stub.registered.add('plugins')
    stub.selectSession('session-b')
    const router = installUrlRouter(stub.ctx, { defaultRouteOf: () => undefined })
    router.settleBoot()
    win.traverse('#session=session-a')
    expect(stub.calls.openSession).toEqual(['session-a'])
    expect(stub.calls.selectPanel).toContain(null)
    expect(win.location.hash).toBe('#session=session-a')
    // 读向导航期间的状态换手不得写历史：零 push、零 replace
    expect(win.calls.filter((call) => call.url.includes('#panel=plugins') || call.url.includes('session-'))).toEqual([])
    router.dispose()
  })

  it('同面板条目间后退（iframe 已重挂，仍在旧路由）→ 驱动在册 iframe 到目标路由，不写顶层历史', () => {
    vi.useFakeTimers()
    const win = installFakeWindow('#panel=fenix-overview&route=/specs/abc')
    const stub = stubContext({ activePanel: 'fenix-overview' })
    const router = installUrlRouter(stub.ctx, { defaultRouteOf: () => '/overview' })
    router.settleBoot()
    win.calls.length = 0 // settle 的规范化写入不在本断言范围
    const iframe = fakeIframe('#/specs/abc')
    router.attachIframe('fenix-overview', iframe)
    win.traverse('#panel=fenix-overview&route=/specs')
    // 联合历史恢复不到重挂后的 iframe：宿主驱动它到目标路由（replace 不增条目），并派发 popstate/hashchange 让 umi 路由响应
    expect(iframe.contentWindow.replaced).toEqual(['/fenix-dashboard/?embed=1#/specs'])
    expect(iframe.contentWindow.dispatched).toEqual(['popstate', 'hashchange'])
    expect(iframe.contentWindow.location.hash).toBe('#/specs')
    expect(router.srcRouteFor('fenix-overview')).toBe('/specs/abc') // 挂载路由不变（src 稳定）
    expect(win.calls).toEqual([])
    vi.advanceTimersByTime(300)
    expect(win.calls).toEqual([]) // 轮询看到 iframe 已在目标路由：不回写
    router.dispose()
  })

  it('同面板条目且 iframe 已在目标路由 → 不驱动', () => {
    const win = installFakeWindow('#panel=fenix-overview&route=/specs')
    const stub = stubContext({ activePanel: 'fenix-overview' })
    const router = installUrlRouter(stub.ctx, { defaultRouteOf: () => '/overview' })
    router.settleBoot()
    const iframe = fakeIframe('#/specs')
    iframe.reload('#/specs')
    router.attachIframe('fenix-overview', iframe)
    win.traverse('#panel=fenix-overview&route=/specs')
    // iframe 已在目标路由：零驱动（驱动会把 popstate 派发给 umi，徒增一次渲染）
    expect(iframe.contentWindow.replaced).toEqual([])
    expect(iframe.contentWindow.dispatched).toEqual([])
    router.dispose()
  })

  it('无 route 的面板条目（默认首页）而 iframe 在内页 → 驱动回默认首页', () => {
    const win = installFakeWindow('#panel=fenix-overview&route=/specs/abc')
    const stub = stubContext({ activePanel: 'fenix-overview' })
    const router = installUrlRouter(stub.ctx, { defaultRouteOf: () => '/overview' })
    router.settleBoot()
    win.calls.length = 0 // settle 的规范化写入不在本断言范围
    const iframe = fakeIframe('#/specs/abc')
    router.attachIframe('fenix-overview', iframe)
    win.traverse('#panel=fenix-overview')
    expect(iframe.contentWindow.replaced).toEqual(['/fenix-dashboard/?embed=1#/overview'])
    expect(win.calls).toEqual([])
    router.dispose()
  })

  it('navigatePanel 到已挂载面板 → 驱动在册 iframe 到新路由（URL 带 &route=）', () => {
    const win = installFakeWindow('#panel=fenix-project-demo')
    const stub = stubContext({ activePanel: 'fenix-project-demo' })
    stub.registered.add('fenix-project-demo')
    const router = installUrlRouter(stub.ctx, { defaultRouteOf: () => '/projects/demo' })
    router.settleBoot()
    const iframe = fakeIframe('#/projects/demo')
    router.attachIframe('fenix-project-demo', iframe)
    router.navigatePanel('fenix-project-demo', '/projects/demo/specs/abc')
    expect(iframe.contentWindow.replaced).toEqual(['/fenix-dashboard/?embed=1#/projects/demo/specs/abc'])
    expect(win.location.hash).toBe('#panel=fenix-project-demo&route=/projects/demo/specs/abc')
    router.dispose()
  })

  it('iframe 文档加载后换新 Window：路由监听挂到加载后的窗口，popstate 即时触发路由核对', () => {
    vi.useFakeTimers()
    const win = installFakeWindow('#panel=fenix-overview')
    const stub = stubContext({ activePanel: 'fenix-overview' })
    const router = installUrlRouter(stub.ctx, { defaultRouteOf: () => '/overview' })
    router.settleBoot()
    const iframe = fakeIframe('#/overview')
    router.attachIframe('fenix-overview', iframe)
    iframe.reload('#/overview') // 真实导航：新 Window 对象
    const loaded = iframe.contentWindow
    // 新窗口内 pushState 导航 + popstate（浏览器后退）→ 不等 250ms 轮询即同步
    loaded.location.hash = '#/specs/abc'
    loaded.emit('popstate')
    expect(win.location.hash).toBe('#panel=fenix-overview&route=/specs/abc')
    router.dispose()
  })

  it('ref 翻转重挂（渲染重调 ref）：已观察到的内页路由不倒拨回挂载路由，src 仍为挂载路由', () => {
    vi.useFakeTimers()
    const win = installFakeWindow('#panel=fenix-overview')
    const stub = stubContext({ activePanel: 'fenix-overview' })
    const router = installUrlRouter(stub.ctx, { defaultRouteOf: () => '/overview' })
    router.settleBoot()
    const iframe = fakeIframe('#/overview')
    router.attachIframe('fenix-overview', iframe)
    iframe.navigate('#/specs/abc')
    vi.advanceTimersByTime(300)
    expect(win.location.hash).toBe('#panel=fenix-overview&route=/specs/abc')
    router.attachIframe('fenix-overview', iframe) // 旧 ref(null)→新 ref(el) 对称翻转
    vi.advanceTimersByTime(300)
    expect(win.location.hash).toBe('#panel=fenix-overview&route=/specs/abc')
    expect(router.srcRouteFor('fenix-overview')).toBe('/overview')
    router.dispose()
  })

  it('history.state 原样透传（不覆盖宿主壳可能存储的状态）', () => {
    const win = installFakeWindow('')
    ;(win.history as { state: unknown }).state = { host: 'keep' }
    const stub = stubContext({ sessions: { 'session-a': {} } })
    const router = installUrlRouter(stub.ctx, { defaultRouteOf: () => undefined })
    router.settleBoot()
    stub.selectSession('session-a')
    expect(win.calls.at(-1)).toEqual({ method: 'pushState', url: '/#session=session-a', state: { host: 'keep' } })
    router.dispose()
  })

  it('失效上下文（cordis 代理属性读取恒抛）装配不抛错，返回 no-op 路由器', () => {
    installFakeWindow()
    const dead = new Proxy(
      {},
      {
        get() {
          throw new Error('in inactive context')
        },
      },
    )
    const router = installUrlRouter(dead as never, { defaultRouteOf: () => undefined })
    expect(() => router.srcRouteFor('x')).not.toThrow()
    expect(router.srcRouteFor('x')).toBeUndefined()
    expect(() => router.dispose()).not.toThrow()
  })

  it('iframe 内 pushState 被接管为 replaceState（不产生联合历史子条目）并记录路由栈', () => {
    vi.useFakeTimers()
    const win = installFakeWindow('#panel=fenix-overview')
    const stub = stubContext({ activePanel: 'fenix-overview' })
    const router = installUrlRouter(stub.ctx, { defaultRouteOf: () => '/overview' })
    router.settleBoot()
    const iframe = fakeIframe('#/overview')
    iframe.reload('#/overview')
    router.attachIframe('fenix-overview', iframe)
    const fw = iframe.contentWindow
    // umi 式导航：history.pushState（无事件）
    fw.history.pushState({ idx: 1 }, '', '/fenix-dashboard/?embed=1#/projects/demo')
    fw.history.pushState({ idx: 2 }, '', '/fenix-dashboard/?embed=1#/projects/demo/specs/abc')
    vi.advanceTimersByTime(300)
    expect(fw.history.length).toBe(1) // 联合历史零增长：面板内导航不再制造随 iframe 销毁而失效的子条目
    expect(fw.pushed).toEqual([])
    expect(fw.replaced.slice(-2)).toEqual([
      '/fenix-dashboard/?embed=1#/projects/demo',
      '/fenix-dashboard/?embed=1#/projects/demo/specs/abc',
    ])
    expect(fw.location.hash).toBe('#/projects/demo/specs/abc')
    expect(win.location.hash).toBe('#panel=fenix-overview&route=/projects/demo/specs/abc')
    router.dispose()
  })

  it('iframe 内 history.back()/forward()/go(-1) → 宿主路由栈内步进（drive），不穿越顶层联合历史', () => {
    vi.useFakeTimers()
    const win = installFakeWindow('#panel=fenix-overview')
    const stub = stubContext({ activePanel: 'fenix-overview' })
    const router = installUrlRouter(stub.ctx, { defaultRouteOf: () => '/overview' })
    router.settleBoot()
    const iframe = fakeIframe('#/overview')
    iframe.reload('#/overview')
    router.attachIframe('fenix-overview', iframe)
    const fw = iframe.contentWindow
    fw.history.pushState({ idx: 1 }, '', '/fenix-dashboard/?embed=1#/projects/demo')
    fw.history.pushState({ idx: 2 }, '', '/fenix-dashboard/?embed=1#/projects/demo/specs/abc')
    fw.history.back() // dashboard 详情页「返回」按钮（history.back）
    expect(fw.location.hash).toBe('#/projects/demo')
    expect(fw.dispatched.filter((t) => t === 'popstate').length).toBeGreaterThan(0)
    expect(fw.nativeSteps).toEqual([]) // 从不穿越顶层历史
    fw.history.back() // 回到栈底（挂载路由 = 面板首页）
    expect(fw.location.hash).toBe('#/overview')
    fw.history.back() // 已在栈底：noop，不离开面板（原生 back 会穿越顶层联合历史）
    expect(fw.location.hash).toBe('#/overview')
    expect(fw.nativeSteps).toEqual([])
    fw.history.forward()
    expect(fw.location.hash).toBe('#/projects/demo')
    fw.history.go(1)
    expect(fw.location.hash).toBe('#/projects/demo/specs/abc')
    fw.history.go(-2)
    expect(fw.location.hash).toBe('#/overview')
    vi.advanceTimersByTime(300)
    expect(win.location.hash).toBe('#panel=fenix-overview')
    router.dispose()
  })

  it('detach 还原 iframe 窗口的原生 history 方法', () => {
    const win = installFakeWindow('#panel=fenix-overview')
    const stub = stubContext({ activePanel: 'fenix-overview' })
    const router = installUrlRouter(stub.ctx, { defaultRouteOf: () => '/overview' })
    router.settleBoot()
    const iframe = fakeIframe('#/overview')
    iframe.reload('#/overview')
    const fw = iframe.contentWindow
    const nativePush = fw.history.pushState
    const nativeBack = fw.history.back
    router.attachIframe('fenix-overview', iframe)
    expect(fw.history.pushState).not.toBe(nativePush)
    router.detachIframe('fenix-overview', iframe)
    expect(fw.history.pushState).toBe(nativePush)
    expect(fw.history.back).toBe(nativeBack)
    router.dispose()
  })

  it('dispose：还原原生 selectPanel、摘 hashchange 监听、停轮询', () => {
    vi.useFakeTimers()
    const win = installFakeWindow('#panel=fenix-overview')
    const stub = stubContext({ activePanel: 'fenix-overview', sessions: { 'session-a': {} } })
    const original = stub.ctx.layout.selectPanel
    const router = installUrlRouter(stub.ctx, { defaultRouteOf: () => '/overview' })
    router.settleBoot()
    const iframe = fakeIframe('#/overview')
    router.attachIframe('fenix-overview', iframe)
    router.dispose()
    expect(stub.ctx.layout.selectPanel).toBe(original)
    win.traverse('#session=session-a')
    expect(stub.calls.openSession).toEqual([])
    iframe.navigate('#/specs/abc')
    vi.advanceTimersByTime(600)
    expect(win.calls).toEqual([])
  })
})
