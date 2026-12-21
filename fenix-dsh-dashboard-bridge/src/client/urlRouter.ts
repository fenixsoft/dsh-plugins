/**
 * URL 路由器（页面/会话切换同步 URL，SPEC「页面/会话切换同步 URL」设计定稿）。
 *
 * 外层文档 URL 的 hash 是宿主视图的完整表达（dsh 静态服务对不存在的路径返回
 * 404，路径型深链不可用，只能落 hash；`?token=` 登录查询串原样保留）：
 *
 *   #panel=<id>                     首层面板（与 deepLinkPanels 时代逐字兼容）
 *   #panel=<id>&route=/specs/<id>   面板内 dashboard 路由（等于面板默认首页时省略）
 *   #session=<sessionId>            会话视图
 *
 * 三种形态互斥：面板视图下当前会话保持不变但不进 URL（面板选中不改会话）。
 *
 * 写向（视图 → URL）：
 * - 当前会话 = `sessions.list` 中 `retainedBy.mainView > 0` 的那一行（官方
 *   DocumentTitle 同一事实源，任何导航路径都经 ui-workspace replaceMain 落到
 *   这里）；面板选中 = `layout.panelInfo.activePanelId`。二者任一变化 → 重算
 *   hash → 与当前不同才写：boot 落点完成后 push（后退可回上一个会话/面板）。
 * - boot 落点（settleBoot）之前零写入：启动恢复链路（restoreSelection →
 *   bootToNewSession）会把会话换来换去，期间改写 URL 会把用户带来的深链冲掉。
 *   settleBoot 把 URL 规范化为真实落点（失效深链不让地址栏说谎）。
 * - 面板内路由（dashboard → 宿主）：dashboard 是 umi4 pushState 导航、不发
 *   hashchange，宿主在面板 iframe 挂载期间轮询同源 contentWindow 的
 *   location.hash，变化后 replaceState 写 `&route=`——不 push：iframe 自己的
 *   pushState 已产生一条联合历史条目，宿主再 push 会让后退键变成「退半步」。
 * - 面板 src 稳定：挂载期 `srcRouteFor` 固定返回挂载时路由（宿主重渲染不改变
 *   src 属性，否则 iframe 整页重载）；卸载后回到最新观察到的路由（再挂载/后退
 *   前进按 URL 恢复）。
 * - 面板内历史收编（attachIframe 内接管 iframe 窗口的 history）：iframe 的
 *   pushState 改为 replaceState——联合历史的子条目随 iframe 销毁而失效，面板
 *   卸载后浏览器后退落入失效子条目会被 Chrome 静默拒绝（后退键卡死在旧内页）；
 *   收编后顶层条目只由宿主的面板/会话切换产生，面板内导航历史改为宿主自管的
 *   路由栈，iframe 的 history.back/forward/go 重定向为栈内步进（drive 到目标
 *   路由：同源 replaceState 改 hash + 派发 popstate/hashchange），dashboard 内
 *   「返回」按钮语义不变。
 * - 同面板条目间的后退/前进（Firefox/Safari 对失效子条目的处理与 Chrome 不同）：
 *   在册 iframe 仍在旧路由时宿主同样驱动到目标路由，地址栏与画面一致。
 *
 * 读向（URL → 视图）：hashchange（后退/前进/手输）→ 解析 → `selectPanel` /
 * `uiWorkspace.openSession`（当前会话未变但面板在显示时 `selectPanel(null)` 回
 * 会话视图）；未注册面板、不存在/已归档会话 → warn 并把 URL 规范化回真实视图。
 * 无 hash（手输根地址）不驱动任何导航。读向导航期间宿主状态换手不写历史，结束
 * 后一次 replace 对账（被拒绝深链/非规范写法收敛到真实视图）。回写与读向经
 * 「hash 相同即不写」收敛，无循环。
 *
 * selectPanel 包装（面板内路由的重置/保留）：
 * - 用户经侧栏切到别的面板 → 该面板 route 重置为默认首页（URL 不带 &route）；
 * - URL 已点名同一面板且带 route（深链/补切）→ 保留；
 * - `navigatePanel(id, route)`（文件右键「在 Fenix 项目中定位」等外挂深链）→
 *   经 pending route 保留进 URL 与挂载 src。工作区行名称点击回项目首页亦走此
 *   入口（2026-12-18）：pending 优先于地址栏，不被「URL 点名同面板带 route →
 *   保留」分支吞掉——停在 SPEC 详情 / 以详情 URL 打开时点名称都能回到列表。
 *
 * 形状漂移/测试自守：无 window（node 单测）整体 no-op；panelInfo/sessions 订阅
 * 面缺席时退化为仅 selectPanel 包装驱动；全部宿主调用 try/catch，无未处理异常。
 *
 * 失效实例自守（2026-12-14，HMR 换代僵尸）：client HMR 换代实测多代路由器
 * 并存——旧代 fiber 宿主上下文已失效但订阅从未退掉，每次 panelInfo/sessions
 * 通知都把地址栏 push 成 `/`（computeView 读不到会话 → none），与新代路由器
 * 互搏（地址栏 `/` ↔ `#session=` 闪变、历史条目污染、后退键失灵）。写向与
 * 读向入口先探 `fiberLive(ctx)`：失效即自 dispose（退订 + 摘 hashchange），
 * 不再触碰地址栏。
 */
import { fiberLive } from './fiberLive.js'

/** hash 中编码的宿主视图：三种互斥形态。 */
export type UrlView =
  | { readonly kind: 'session'; readonly sessionId: string }
  | { readonly kind: 'panel'; readonly panelId: string; readonly route: string | undefined }
  | { readonly kind: 'none' }

/** 路由器消费的 dsh client 服务最小面（类型缝见 src/types/dsh-runtime.d.ts）。 */
export interface UrlRouterContext {
  readonly layout: {
    selectPanel(id: string | null): void
    panelInfo?: {
      getSnapshot(): { readonly activePanelId: string | null }
      subscribe?(listener: () => void): unknown
    }
  }
  readonly sessions?: {
    readonly list: {
      getSnapshot(): {
        readonly byId: Readonly<Record<string, { readonly retainedBy?: { readonly mainView?: number } } | undefined>>
      }
      subscribe?(listener: () => void): unknown
    }
  }
  readonly uiWorkspace?: {
    openSession?(sessionId: string): void
    workspaces?: { readonly list?: { getSnapshot(): { readonly archivedSessionIds?: readonly string[] } } }
  }
}

export interface UrlRouterOptions {
  /** 面板默认首页路由（无 iframe 的官方面板返回 undefined）。 */
  readonly defaultRouteOf?: (panelId: string) => string | undefined
  /** iframe 路由轮询周期（ms）。@default 250 */
  readonly pollMs?: number
}

/** 面板 iframe 的 history 最小结构面（接管面板内历史用）。 */
export interface IframeHistoryLike {
  state?: unknown
  replaceState(state: unknown, title: string, url?: string): void
  pushState(state: unknown, title: string, url?: string): void
  back?(): void
  forward?(): void
  go?(delta?: number): void
}

/** 面板 iframe 的 contentWindow 最小结构面（驱动路由用）。 */
export interface IframeWindowLike {
  readonly location: { hash: string; pathname: string; search: string }
  readonly history?: IframeHistoryLike
  readonly PopStateEvent?: new (type: string) => { readonly type: string }
  readonly HashChangeEvent?: new (type: string) => { readonly type: string }
  addEventListener?(type: string, listener: () => void): void
  removeEventListener?(type: string, listener: () => void): void
  dispatchEvent?(event: { readonly type: string }): boolean
}

/** 面板 iframe 元素最小结构面（真实 HTMLIFrameElement 天然满足；node 桩按形状构造）。 */
export interface IframeLike {
  readonly contentWindow: IframeWindowLike | null
  getAttribute(name: string): string | null
  addEventListener?(type: string, listener: () => void): void
  removeEventListener?(type: string, listener: () => void): void
}

export interface UrlRouter {
  /** 面板 src 应用的路由：挂载期固定为挂载时路由，否则取已知路由，再退默认首页。 */
  srcRouteFor(panelId: string): string | undefined
  /**
   * 带路由切面板（外挂深链 / 工作区行名称点击回首页）：保留路由而非重置为
   * 默认首页；目标面板已是当前面板时按面板内导航处理（驱动在册 iframe 到该
   * 路由 + replace 对账 URL，不增历史条目）；未注册面板照原生抛错。
   */
  navigatePanel(panelId: string, route: string): void
  /**
   * 会话深链（boot 落点 / hashchange 共用）：会话在列表中且未归档 →
   * `uiWorkspace.openSession` 并返回 true；否则 warn（可选静默）返回 false。
   */
  openSessionDeepLink(sessionId: string, options?: { readonly warn?: boolean }): boolean
  /** 面板 iframe 挂载（DashboardPanel callback ref 驱动）。 */
  attachIframe(panelId: string, iframe: IframeLike): void
  /** 面板 iframe 卸载：停轮询、释放挂载路由记忆。 */
  detachIframe(panelId: string, iframe: IframeLike | null): void
  /**
   * boot 落点完成：之后视图变化 push 历史；同时把 URL 规范化为真实落点
   * （失效深链不让地址栏说谎）。
   */
  settleBoot(): void
  dispose(): void
}

interface HostWindow {
  readonly location: { hash: string; pathname: string; search: string }
  /** 顶层窗口引用（浏览器恒有；测试桩可缺省，缺省按顶层处理）。 */
  readonly top?: unknown
  readonly history: {
    /** 当前历史条目上宿主壳可能存储的状态；写历史时原样透传不覆盖。 */
    state?: unknown
    pushState(state: unknown, title: string, url?: string): void
    replaceState(state: unknown, title: string, url?: string): void
  }
  addEventListener(type: string, listener: () => void): void
  removeEventListener(type: string, listener: () => void): void
}

interface Watcher {
  readonly iframe: IframeLike
  readonly timer: ReturnType<typeof setInterval>
  readonly check: () => void
  readonly detachListeners: () => void
}

const LOG_PREFIX = '[fenix-dsh-dashboard-bridge]'

function currentWindow(): HostWindow | undefined {
  if (typeof window === 'undefined') return undefined
  return window as unknown as HostWindow
}

/** dashboard hash（`#/specs/x`）→ 路由（`/specs/x`）；空 hash 返回 undefined。 */
export function normalizeRoute(hash: string): string | undefined {
  const body = hash.startsWith('#') ? hash.slice(1) : hash
  if (body === '') return undefined
  return body.startsWith('/') ? body : `/${body}`
}

/** 从 iframe src 属性取初始路由（`…?embed=1…#/overview` → `/overview`）。 */
function routeFromSrc(src: string | null): string | undefined {
  if (src === null) return undefined
  const hashAt = src.indexOf('#')
  return hashAt === -1 ? undefined : normalizeRoute(src.slice(hashAt))
}

export function parseViewHash(hash: string): UrlView {
  const params = parseHashParams(hash)
  const session = params.get('session')
  if (session !== undefined) return { kind: 'session', sessionId: session }
  const panelId = params.get('panel')
  if (panelId !== undefined) return { kind: 'panel', panelId, route: params.get('route') }
  return { kind: 'none' }
}

/**
 * hash 查询串解析：`#k=v&k2=v2` → Map（值经 decodeURIComponent）。空值键、非法
 * 百分号序列（decodeURIComponent 抛 URIError，如分享/手输链接 `#panel=100%`）
 * 的键按缺席处理——不让异常沿 hashchange/boot 轮询回调外溢。
 */
function parseHashParams(hash: string): Map<string, string> {
  const params = new Map<string, string>()
  const body = hash.startsWith('#') ? hash.slice(1) : hash
  if (body === '') return params
  for (const pair of body.split('&')) {
    const eq = pair.indexOf('=')
    if (eq <= 0) continue
    const key = pair.slice(0, eq)
    const raw = pair.slice(eq + 1)
    if (raw === '') continue
    try {
      params.set(key, decodeURIComponent(raw))
    } catch {
      // 非法百分号序列：该键按缺席处理
    }
  }
  return params
}

export function formatViewHash(view: UrlView): string {
  if (view.kind === 'none') return ''
  if (view.kind === 'session') return `#session=${encodeURIComponent(view.sessionId)}`
  if (view.route === undefined || view.route === '') return `#panel=${encodeURIComponent(view.panelId)}`
  // 路由保留裸斜杠（`&route=/specs/abc` 可读；encodeURIComponent 会把 / 编成 %2F）
  const route = encodeURIComponent(view.route).replace(/%2F/gi, '/')
  return `#panel=${encodeURIComponent(view.panelId)}&route=${route}`
}

/** 面板内路由栈（按 iframe Window 对象记忆：真实导航换新 Window 即重置，ref 翻转重挂沿用）。 */
interface RouteStack {
  readonly stack: string[]
  index: number
}

const routeStacks = new WeakMap<IframeWindowLike, RouteStack>()

function routeStackOf(frameWin: IframeWindowLike): RouteStack {
  let entry = routeStacks.get(frameWin)
  if (entry === undefined) {
    entry = { stack: [], index: -1 }
    routeStacks.set(frameWin, entry)
  }
  return entry
}

/** 记录一次面板内导航（截断前进分支后入栈；与当前栈顶相同则零动作）。 */
function rememberRoute(entry: RouteStack, route: string | undefined): void {
  if (route === undefined || entry.stack[entry.index] === route) return
  entry.stack.splice(entry.index + 1, entry.stack.length - entry.index - 1, route)
  entry.index = entry.stack.length - 1
}

/** 接管窗口上的 history 方法是否已由本路由器安装（ref 翻转重挂同一窗口时防二次包装）。 */
const TAKEN_OVER = Symbol.for('fenix-dsh-dashboard-bridge.urlRouter.history')

/**
 * 装配 URL 路由器：订阅当前会话与面板选中、包装 layout.selectPanel、挂
 * hashchange 读向；返回路由器面（面板 src 路由 / 外挂深链 / iframe 挂载卸载 /
 * boot 落点 / 收口）。node 环境（无 window）返回 no-op 路由器。
 */
export function installUrlRouter(ctx: UrlRouterContext, options: UrlRouterOptions = {}): UrlRouter {
  const hostWindow = currentWindow()
  if (hostWindow === undefined) return noopRouter()
  // 嵌入实例（fenix-dsh-pinned-tabs 页签 iframe：window.top !== window）整体 no-op：
  // 路由器的 boot 规范化会把 `#fenix-pinned-tabs=<目标>` 改写成 `#session=…`、落点
  // 新会话压过宿主的 openSession（2026-12-15 live 实证：页签每次点开都回「新会话」页）。
  // 嵌入实例的导航由宿主经 hash 目标驱动，不接管 history、不写 hash、不挂 hashchange。
  if (hostWindow.top !== undefined && hostWindow.top !== hostWindow) return noopRouter()
  // 非空类型别名：TS 的 undefined 收窄不进入闭包，嵌套函数统一经 win 读取。
  const win: HostWindow = hostWindow
  const defaultRouteOf = options.defaultRouteOf ?? ((): undefined => undefined)
  const pollMs = options.pollMs ?? 250

  let disposed = false
  let bootSettled = false
  /** 读向导航进行中：期间宿主状态的换手不得写历史（导航结束时一次 replace 对账）。 */
  let navigating = false
  let activePanelId = readActivePanel()
  let currentSessionId = readMainViewSession()
  /** 每面板最新已知路由（URL / iframe 观察）。 */
  const routeByPanel = new Map<string, string>()
  /** 挂载期路由（src 稳定性）：面板 iframe 在册期间 srcRouteFor 固定取此值。 */
  const mountRouteByPanel = new Map<string, string>()
  /** navigatePanel 的一次性保留路由（被 selectPanel 包装消费）。 */
  const pendingRoute = new Map<string, string>()
  const watchers = new Map<string, Watcher>()

  /* ===================== 宿主读取（全部防御，形状漂移按缺席） ===================== */

  function readActivePanel(): string | null {
    try {
      const id = ctx.layout.panelInfo?.getSnapshot().activePanelId
      return typeof id === 'string' ? id : null
    } catch {
      return null
    }
  }

  function readMainViewSession(): string | undefined {
    try {
      const byId = ctx.sessions?.list.getSnapshot().byId
      if (byId === undefined) return undefined
      for (const [id, row] of Object.entries(byId)) {
        if ((row?.retainedBy?.mainView ?? 0) > 0) return id
      }
    } catch {
      // 快照形状漂移：按无当前会话
    }
    return undefined
  }

  function archivedSessionIds(): readonly string[] {
    try {
      const ids = ctx.uiWorkspace?.workspaces?.list?.getSnapshot().archivedSessionIds
      return Array.isArray(ids) ? ids : []
    } catch {
      return []
    }
  }

  /** 会话可打开：在列表中且未归档（官方口径：归档行不可打开）。 */
  function canOpenSession(sessionId: string): boolean {
    try {
      if (ctx.sessions?.list.getSnapshot().byId[sessionId] === undefined) return false
    } catch {
      return false
    }
    return !archivedSessionIds().includes(sessionId)
  }

  /* ===================== 写向（视图 → URL） ===================== */

  /**
   * 实例存活闸：已 dispose 或宿主 fiber 已失效（HMR 换代僵尸，订阅仍活着
   * 但 ctx 读不到服务）→ 自 dispose 退订并返回 false，调用方零动作。
   * `router` 为同作用域后置 const，本闸只在安装完成后的事件期被调用。
   */
  function alive(): boolean {
    if (disposed) return false
    if (fiberLive(ctx)) return true
    router.dispose()
    return false
  }

  function computeView(): UrlView {
    if (activePanelId !== null) {
      const route = routeByPanel.get(activePanelId)
      const effective = route === undefined || route === defaultRouteOf(activePanelId) ? undefined : route
      return { kind: 'panel', panelId: activePanelId, route: effective }
    }
    if (currentSessionId !== undefined) return { kind: 'session', sessionId: currentSessionId }
    return { kind: 'none' }
  }

  function writeView(mode: 'push' | 'replace'): void {
    if (!alive()) return
    const hash = formatViewHash(computeView())
    if (win.location.hash === hash) return
    const url = win.location.pathname + win.location.search + hash
    // history.state 原样透传：不覆盖宿主壳可能存储的条目状态。
    const state = win.history.state
    try {
      if (mode === 'replace') win.history.replaceState(state, '', url)
      else win.history.pushState(state, '', url)
    } catch {
      // 历史操作失败不致命（隐私模式等）
    }
  }

  /** 视图变化同步：boot 落点前零写入；读向导航期间不写（结束统一对账）；之后 push。 */
  function sync(): void {
    if (!bootSettled || navigating) return
    writeView('push')
  }

  /* ===================== 读向（URL → 视图） ===================== */

  let layout: UrlRouterContext['layout']
  let original: (panelId: string | null) => void
  try {
    layout = ctx.layout
    original = layout.selectPanel
    if (typeof original !== 'function') throw new Error('layout.selectPanel is not a function')
  } catch {
    // 失效上下文 / 形状漂移：无写向可包装，读向无从驱动——整体 no-op
    return noopRouter()
  }
  const hasPanelInfo = typeof ctx.layout.panelInfo?.subscribe === 'function'

  function onHashChange(): void {
    if (!alive()) return
    const view = parseViewHash(win.location.hash)
    if (view.kind === 'none') return
    navigating = true
    try {
      if (view.kind === 'panel') {
        // 目标面板内路由：URL 带 route 用之，否则面板默认首页（无 iframe 的官方面板为 undefined）
        const target = view.route ?? defaultRouteOf(view.panelId)
        if (view.route === undefined) routeByPanel.delete(view.panelId)
        else routeByPanel.set(view.panelId, view.route)
        if (view.panelId !== readActivePanel()) {
          // 切到目标面板：iframe 异步挂载，挂载 src 经 srcRouteFor 取 URL 路由，此处无需驱动
          try {
            original.call(layout, view.panelId)
          } catch (error) {
            console.warn(`${LOG_PREFIX} 深链面板 ${view.panelId} 未注册，维持当前视图：${errorText(error)}`)
          }
        } else if (target !== undefined) {
          // 同面板条目间后退/前进（含 iframe 重挂后联合历史恢复不到旧内页的情形）：
          // 在册 iframe 仍在旧路由时由宿主驱动到目标路由，否则地址栏说内页、画面停旧页
          driveMountedIframe(view.panelId, target)
        }
      } else if (view.sessionId !== readMainViewSession()) {
        openSessionDeepLink(view.sessionId)
      } else if (readActivePanel() !== null) {
        // 面板视图下后退/前进到当前会话的条目：面板选中不改会话，会话已是它，
        // 但视图仍在面板上——须显式回到会话视图（否则地址栏说会话、画面是面板）。
        try {
          original.call(layout, null)
        } catch (error) {
          console.warn(`${LOG_PREFIX} 回到会话视图失败，维持当前视图：${errorText(error)}`)
        }
      }
    } finally {
      navigating = false
    }
    // 对账（replace，不产历史条目）：被拒绝的深链 / 非规范写法（如 &route=<默认首页>）
    // 一律规范化回真实视图；boot 落点前零写入（落点时 settleBoot 统一规范化）。
    if (bootSettled) writeView('replace')
  }

  /**
   * 驱动在册面板 iframe 到目标路由：同源 contentWindow 上 replaceState 改 hash
   * （不增联合历史条目），再派发 popstate/hashchange——dashboard 为 umi4
   * popstate 驱动的 hash 路由（pushState 导航不发 hashchange，仅靠 hashchange
   * 不会响应），hashchange 兼顾普通 hash 路由。iframe 未挂载/已在目标路由/跨源
   * 抛错均静默跳过。
   */
  function driveMountedIframe(panelId: string, route: string): void {
    const watcher = watchers.get(panelId)
    const frameWin = watcher?.iframe.contentWindow
    if (watcher === undefined || frameWin === null || frameWin === undefined) return
    const target = `#${route.startsWith('/') ? route : `/${route}`}`
    try {
      if (frameWin.location.hash === target) return
      const url = frameWin.location.pathname + frameWin.location.search + target
      frameWin.history?.replaceState(frameWin.history.state, '', url)
      rememberRoute(routeStackOf(frameWin), normalizeRoute(target))
      if (typeof frameWin.PopStateEvent === 'function' && typeof frameWin.dispatchEvent === 'function') {
        frameWin.dispatchEvent(new frameWin.PopStateEvent('popstate'))
      }
      if (typeof frameWin.HashChangeEvent === 'function' && typeof frameWin.dispatchEvent === 'function') {
        frameWin.dispatchEvent(new frameWin.HashChangeEvent('hashchange'))
      }
    } catch {
      // 跨源 / 窗口已销毁：跳过（轮询随后以 iframe 实际路由回写 URL）
    }
  }

  /** 会话深链打开：可打开则 openSession 返回 true；否则按选项 warn 并返回 false。 */
  function openSessionDeepLink(sessionId: string, options: { readonly warn?: boolean } = {}): boolean {
    if (!canOpenSession(sessionId)) {
      if (options.warn !== false) {
        console.warn(`${LOG_PREFIX} 深链会话 ${sessionId} 不存在或已归档，维持当前视图`)
      }
      return false
    }
    try {
      ctx.uiWorkspace?.openSession?.(sessionId)
      return true
    } catch (error) {
      if (options.warn !== false) {
        console.warn(`${LOG_PREFIX} 深链会话 ${sessionId} 打开失败，维持当前视图：${errorText(error)}`)
      }
      return false
    }
  }

  /** selectPanel 包装：切面板时决定面板内路由重置/保留，再走原生。 */
  const wrapped = (panelId: string | null): void => {
    if (panelId !== null) {
      const pending = pendingRoute.get(panelId)
      const fromUrl = parseViewHash(win.location.hash)
      if (pending !== undefined) {
        routeByPanel.set(panelId, pending)
        pendingRoute.delete(panelId)
      } else if (fromUrl.kind === 'panel' && fromUrl.panelId === panelId && fromUrl.route !== undefined) {
        // URL 已点名同面板带 route（深链 / 项目面板晚注册补切）：采纳并保留
        routeByPanel.set(panelId, fromUrl.route)
      } else {
        // 用户切换（侧栏点击等）：面板内路由重置为默认首页
        routeByPanel.delete(panelId)
      }
    }
    original.call(layout, panelId)
    if (!hasPanelInfo) {
      activePanelId = panelId
      sync()
    }
  }

  /* ===================== 订阅 ===================== */

  let unsubscribePanels: (() => void) | undefined
  if (hasPanelInfo) {
    try {
      const dispose = ctx.layout.panelInfo?.subscribe?.(() => {
        activePanelId = readActivePanel()
        sync()
      })
      if (typeof dispose === 'function') unsubscribePanels = dispose as () => void
    } catch {
      // 订阅不可用：仅 selectPanel 包装驱动
    }
  }

  let unsubscribeSessions: (() => void) | undefined
  try {
    const dispose = ctx.sessions?.list.subscribe?.(() => {
      currentSessionId = readMainViewSession()
      sync()
    })
    if (typeof dispose === 'function') unsubscribeSessions = dispose as () => void
  } catch {
    // 订阅不可用：会话视图不同步 URL（面板路由仍工作）
  }

  try {
    win.addEventListener('hashchange', onHashChange)
  } catch {
    // 监听不可用：读向降级
  }

  /* ===================== 面板 iframe 路由观察 ===================== */

  function observeRoute(panelId: string, route: string): void {
    if (routeByPanel.get(panelId) === route) return
    routeByPanel.set(panelId, route)
    if (readActivePanel() === panelId) writeView('replace')
  }

  function attachIframe(panelId: string, iframe: IframeLike): void {
    if (disposed) return
    detachIframe(panelId, null)
    const srcRoute = routeFromSrc(iframe.getAttribute('src')) ?? routeByPanel.get(panelId) ?? defaultRouteOf(panelId)
    if (srcRoute !== undefined) {
      mountRouteByPanel.set(panelId, srcRoute)
      // 最新已知路由只在本面板尚无记录时由 src 播种：ref 翻转重挂（每渲染新闭包
      // detach→attach）时 src 属性仍是挂载时路由，而 iframe 内可能已导航到内页，
      // 不得把观察结果倒拨回首页。
      if (!routeByPanel.has(panelId)) routeByPanel.set(panelId, srcRoute)
    }
    const check = (): void => {
      if (disposed) return
      let frameWin: IframeWindowLike | null | undefined
      let hash: string | undefined
      try {
        frameWin = iframe.contentWindow
        hash = frameWin?.location.hash
      } catch {
        return // 跨源/已销毁窗口：本轮跳过
      }
      const route = normalizeRoute(hash ?? '')
      if (route === undefined) return
      if (frameWin !== null && frameWin !== undefined) rememberRoute(routeStackOf(frameWin), route)
      observeRoute(panelId, route)
    }
    /**
     * 面板内历史收编：iframe 的 pushState 接管为 replaceState——联合历史的子条目
     * 随 iframe 销毁而失效，面板卸载（切会话/切面板）后浏览器后退落入失效子条目
     * 会被 Chrome 静默拒绝（后退键卡死在旧内页）；收编后顶层条目只由宿主的面板/
     * 会话切换产生，面板内导航历史改为宿主自管的路由栈，iframe 的
     * history.back/forward/go 重定向为栈内步进（drive 到目标路由），dashboard
     * 内「返回」按钮语义不变。同一 Window 只接管一次；detach 还原原生方法。
     */
    const stepRoutes = (frameWin: IframeWindowLike, delta: number): void => {
      const entry = routeStackOf(frameWin)
      const next = entry.index + delta
      if (next < 0 || next >= entry.stack.length) return
      entry.index = next
      driveMountedIframe(panelId, entry.stack[next] as string)
    }
    const takeoverHistory = (frameWin: IframeWindowLike): (() => void) => {
      const hist = frameWin.history
      if (hist === undefined || hist === null || typeof hist.pushState !== 'function') return () => {}
      const marked = hist as IframeHistoryLike & { [TAKEN_OVER]?: boolean }
      if (marked[TAKEN_OVER] === true) return () => {}
      marked[TAKEN_OVER] = true
      const originals = {
        pushState: hist.pushState,
        back: hist.back,
        forward: hist.forward,
        go: hist.go,
      }
      hist.pushState = (state: unknown, title: string, url?: string): void => {
        hist.replaceState(state, title, url)
        rememberRoute(routeStackOf(frameWin), normalizeRoute(frameWin.location.hash))
      }
      if (typeof originals.back === 'function') hist.back = () => stepRoutes(frameWin, -1)
      if (typeof originals.forward === 'function') hist.forward = () => stepRoutes(frameWin, 1)
      if (typeof originals.go === 'function') {
        hist.go = (delta?: number): void => {
          if (delta === undefined || delta === 0) originals.go?.call(hist, delta)
          else stepRoutes(frameWin, delta)
        }
      }
      return () => {
        hist.pushState = originals.pushState
        if (typeof originals.back === 'function') hist.back = originals.back
        if (typeof originals.forward === 'function') hist.forward = originals.forward
        if (typeof originals.go === 'function') hist.go = originals.go
        delete marked[TAKEN_OVER]
      }
    }
    // 窗口级监听与 history 接管：真实导航会换新 Window 对象，必须在每次 load 后
    // 挂到当时的窗口上；首次 attach 也挂（同源首载复用初始 about:blank 的 Window
    // 时即生效）。
    let listenedWindow: IframeWindowLike | null = null
    let restoreHistory = (): void => {}
    const attachFrameListeners = (): void => {
      detachFrameListeners()
      listenedWindow = iframe.contentWindow
      try {
        listenedWindow?.addEventListener?.('hashchange', check)
        listenedWindow?.addEventListener?.('popstate', check)
        if (listenedWindow !== null && listenedWindow !== undefined) restoreHistory = takeoverHistory(listenedWindow)
      } catch {
        // 监听/接管不可用：仅轮询
      }
    }
    function detachFrameListeners(): void {
      try {
        listenedWindow?.removeEventListener?.('hashchange', check)
        listenedWindow?.removeEventListener?.('popstate', check)
        restoreHistory()
      } catch {
        // 收口自守
      }
      restoreHistory = () => {}
      listenedWindow = null
    }
    const onLoad = (): void => {
      attachFrameListeners()
      check()
    }
    attachFrameListeners()
    try {
      iframe.addEventListener?.('load', onLoad)
    } catch {
      // 监听不可用：仅轮询
    }
    // 栈底 = 挂载路由（iframe 文档加载后 onLoad 的 check 会再次对齐）
    try {
      const initialWin = iframe.contentWindow
      if (srcRoute !== undefined && initialWin !== null && initialWin !== undefined) rememberRoute(routeStackOf(initialWin), srcRoute)
    } catch {
      // 跨源/已销毁窗口：忽略
    }
    const timer = setInterval(check, pollMs)
    watchers.set(panelId, {
      iframe,
      timer,
      check,
      detachListeners: () => {
        detachFrameListeners()
        try {
          iframe.removeEventListener?.('load', onLoad)
        } catch {
          // 收口自守
        }
      },
    })
  }

  function detachIframe(panelId: string, iframe: IframeLike | null): void {
    const watcher = watchers.get(panelId)
    if (watcher === undefined) {
      mountRouteByPanel.delete(panelId)
      return
    }
    if (iframe !== null && watcher.iframe !== iframe) return
    clearInterval(watcher.timer)
    watcher.detachListeners()
    watchers.delete(panelId)
    mountRouteByPanel.delete(panelId)
  }

  /* ===================== 路由器面 ===================== */

  const router: UrlRouter = {
    srcRouteFor(panelId: string): string | undefined {
      return mountRouteByPanel.get(panelId) ?? routeByPanel.get(panelId) ?? defaultRouteOf(panelId)
    },
    navigatePanel(panelId: string, route: string): void {
      if (disposed) return
      const normalized = normalizeRoute(route) ?? route
      // 目标面板已是当前面板 = 面板内导航（工作区行名称点击回项目首页等）。宿主
      // store 对同值 selectPanel 不通知订阅者（dsh-client-store action 经 immer
      // produce，同值赋值无改动 → zustand Object.is 判等跳过监听），不能指望订阅
      // 把 URL 对账；且轮询观察以 routeByPanel 已是新路由而零写入。故此处显式
      // replace 对账（不产顶层历史条目，与 iframe 路由观察写 &route= 同口径——
      // push 会让后退键「退半步」回到内页）；期间置 navigating，订阅若通知
      // （测试桩/宿主形态变化）同样不 push。
      const inPanel = readActivePanel() === panelId
      pendingRoute.set(panelId, normalized)
      routeByPanel.set(panelId, normalized)
      if (inPanel) navigating = true
      try {
        wrapped(panelId)
      } finally {
        if (inPanel) navigating = false
      }
      // 面板已在册（如重注册被 React 合并无重挂）：直接驱动 iframe 到新路由
      driveMountedIframe(panelId, normalized)
      if (inPanel) writeView('replace')
    },
    openSessionDeepLink(sessionId: string, options?: { readonly warn?: boolean }): boolean {
      if (disposed) return false
      return openSessionDeepLink(sessionId, options)
    },
    attachIframe,
    detachIframe,
    settleBoot(): void {
      if (disposed || bootSettled) return
      bootSettled = true
      writeView('replace')
    },
    dispose(): void {
      if (disposed) return
      disposed = true
      try {
        win.removeEventListener('hashchange', onHashChange)
      } catch {
        // 收口自守
      }
      unsubscribePanels?.()
      unsubscribeSessions?.()
      for (const panelId of [...watchers.keys()]) detachIframe(panelId, null)
      try {
        layout.selectPanel = original
      } catch {
        // 收口自守
      }
    },
  }
  try {
    layout.selectPanel = wrapped
  } catch {
    // 包装不可用（冻结对象等）：读向仍可驱动，写向退化为订阅驱动
  }
  return router
}

function noopRouter(): UrlRouter {
  return {
    srcRouteFor: () => undefined,
    navigatePanel: () => {},
    openSessionDeepLink: () => false,
    attachIframe: () => {},
    detachIframe: () => {},
    settleBoot: () => {},
    dispose: () => {},
  }
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
