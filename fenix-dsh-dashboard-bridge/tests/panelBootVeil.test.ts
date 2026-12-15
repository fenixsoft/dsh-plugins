/**
 * 启动遮罩（dashboard-loading-veil，2026-11-25 用户反馈）单测：
 * DashboardPanel 元素树携带遮罩标记态初始显示、CSS 合同（类名/变量口径/
 * keyframes/reduced-motion）、wireBootVeil 状态机（接线显→load 隐→src 深链
 * 换页显→解线摘监听断观察器）。node 环境纯对象桩，MutationObserver 经
 * observeSrcAttr 缝注入。
 */
import { describe, expect, it } from 'vitest'
import {
  BOOT_VEIL_CLASS,
  DashboardPanel,
  PANEL_BOOT_VEIL_CSS,
  attachBootVeil,
  wireBootVeil,
} from '../src/client/panels.js'
import type { BootVeilIframeLike, BootVeilVeilLike } from '../src/client/panels.js'

/* ============ 元素树桩（无 DOM，照 srcContract.test.ts ElementLike 风格） ============ */

interface ElementLike {
  readonly type?: unknown
  readonly props?: { readonly [key: string]: unknown }
}

const asElement = (node: unknown): ElementLike => node as ElementLike

const kidsOf = (el: ElementLike): ElementLike[] => {
  const children = el.props?.children
  return (Array.isArray(children) ? children : [children]).map(asElement)
}

const findByClass = (nodes: ElementLike[], className: string): ElementLike | undefined =>
  nodes.find((node) => node.props?.className === className)

/** 记录型 iframe 桩：load 监听可手动触发，计数可见；可选模拟 src 属性与文档状态。 */
function iframeStub(opts?: { src?: string | null; docHref?: string | null }) {
  let currentSrc = opts?.src ?? null
  const listeners = new Map<string, Array<() => void>>()
  const stub = {
    addEventListener: (type: string, fn: () => void): void => {
      listeners.set(type, [...(listeners.get(type) ?? []), fn])
    },
    removeEventListener: (type: string, fn: () => void): void => {
      listeners.set(type, (listeners.get(type) ?? []).filter((it) => it !== fn))
    },
    fire: (type: string): void => {
      for (const fn of listeners.get(type) ?? []) fn()
    },
    listenerCount: (type: string): number => (listeners.get(type) ?? []).length,
    // src 属性读取口（attachBootVeil 判 src 变更用）；setSrc 模拟宿主深链换页就地改属性。
    getAttribute: (name: string): string | null => (name === 'src' ? currentSrc : null),
    setSrc: (src: string | null): void => {
      currentSrc = src
    },
    // 文档状态口（attachBootVeil 判文档是否已加载用）：docHref 缺省 = 无文档
    // （极新节点）；'about:blank' = 初始空白文档（真实文档未开始）；其余 = 已加载。
    contentDocument:
      opts?.docHref === undefined ? null : { readyState: 'complete', location: { href: opts.docHref } },
  }
  return stub
}

/** 记录型遮罩桩：标记态写入序列可见。 */
function veilStub() {
  const states: boolean[] = []
  const stub: BootVeilVeilLike & { readonly states: boolean[] } = {
    setActive: (active) => states.push(active),
    states,
  }
  return stub
}

/** 记录型 src 属性观察桩：替代 MutationObserver，回调可手动触发。 */
function observerStub() {
  let onSrcChange: (() => void) | null = null
  let disconnected = false
  const stub = {
    observe: (_target: BootVeilIframeLike, cb: () => void): void => {
      onSrcChange = cb
    },
    // 真 MutationObserver.disconnect 后不再派发：封回调。
    disconnect: (): void => {
      disconnected = true
      onSrcChange = null
    },
    fireSrcChange: (): void => onSrcChange?.(),
    isDisconnected: (): boolean => disconnected,
  }
  return stub
}

/* ============ DashboardPanel 元素树 ============ */

describe('DashboardPanel 启动遮罩元素树', () => {
  it('容器 relative + 遮罩初始 data-active=true 盖住 iframe 首帧空白', () => {
    const tree = asElement(DashboardPanel({ src: 'http://127.0.0.1:8787/?embed=1#/projects' }))
    expect(tree.props?.style).toMatchObject({ position: 'relative' })
    const kids = kidsOf(tree)
    const veil = findByClass(kids, BOOT_VEIL_CLASS)
    expect(veil).toBeDefined()
    expect(veil?.props?.['data-active']).toBe('true')
    expect(veil?.props?.['aria-hidden']).toBe('true')
    // 遮罩顶部按窗口控件带让位，与容器 paddingTop 同口径。
    expect(veil?.props?.style).toMatchObject({
      top: 'var(--dsh-frame-leading-clearance, 0px)',
    })
    // 环 + 文案两层结构，文案即「加载中」。
    const veilKids = kidsOf(veil as ElementLike)
    expect(findByClass(veilKids, `${BOOT_VEIL_CLASS}-ring`)).toBeDefined()
    const label = findByClass(veilKids, `${BOOT_VEIL_CLASS}-label`)
    expect(label?.props?.children).toBe('加载中')
  })

  it('iframe 兄弟节点序：遮罩排在 iframe 之后（z 序由 CSS 保证，结构先 iframe 后遮罩）', () => {
    const tree = asElement(DashboardPanel({ src: 'http://127.0.0.1:8787/' }))
    const kids = kidsOf(tree)
    const iframeIndex = kids.findIndex((node) => node.type === 'iframe')
    const veilIndex = kids.findIndex((node) => node.props?.className === BOOT_VEIL_CLASS)
    expect(iframeIndex).toBeGreaterThanOrEqual(0)
    expect(veilIndex).toBeGreaterThan(iframeIndex)
  })
})

/* ============ PANEL_BOOT_VEIL_CSS 合同 ============ */

describe('PANEL_BOOT_VEIL_CSS 合同', () => {
  it('主选择器与元素树类名一致（同源常量拼接）', () => {
    expect(PANEL_BOOT_VEIL_CSS).toContain(`.${BOOT_VEIL_CLASS} {`)
    expect(PANEL_BOOT_VEIL_CSS).toContain(`.${BOOT_VEIL_CLASS}-ring`)
    expect(PANEL_BOOT_VEIL_CSS).toContain(`.${BOOT_VEIL_CLASS}-label`)
  })

  it('隐藏态走 data-active=false 属性选择器（opacity+visibility+pointer-events 三连）', () => {
    expect(PANEL_BOOT_VEIL_CSS).toContain(`.${BOOT_VEIL_CLASS}[data-active='false']`)
    expect(PANEL_BOOT_VEIL_CSS).toContain('opacity: 0')
    expect(PANEL_BOOT_VEIL_CSS).toContain('visibility: hidden')
    expect(PANEL_BOOT_VEIL_CSS).toContain('pointer-events: none')
    expect(PANEL_BOOT_VEIL_CSS).toContain('transition: opacity 0.2s')
  })

  it('颜色全部宿主变量口径随主题换档，hex 仅兜底', () => {
    expect(PANEL_BOOT_VEIL_CSS).toContain('var(--dsw-specific-sidebar-fill, #fff)')
    expect(PANEL_BOOT_VEIL_CSS).toContain('var(--dsw-specific-button-major, #0f1115)')
    expect(PANEL_BOOT_VEIL_CSS).toContain('var(--dsw-alias-label-tertiary, #adb2b8)')
    expect(PANEL_BOOT_VEIL_CSS).toContain('var(--dsw-font-family,')
  })

  it('自带 keyframes 与 reduced-motion 降级', () => {
    expect(PANEL_BOOT_VEIL_CSS).toContain('@keyframes fenix-bridge-veil-spin')
    expect(PANEL_BOOT_VEIL_CSS).toContain('animation: fenix-bridge-veil-spin 0.9s linear infinite')
    expect(PANEL_BOOT_VEIL_CSS).toContain('@media (prefers-reduced-motion: reduce)')
  })
})

/* ============ wireBootVeil 状态机 ============ */

describe('wireBootVeil 状态机', () => {
  it('接线即显示 → iframe load 淡出 → src 属性变化（宿主深链换页）重新拉起 → load 再淡出', () => {
    const iframe = iframeStub()
    const veil = veilStub()
    const observer = observerStub()
    wireBootVeil(iframe, veil, { observeSrcAttr: (target, cb) => (observer.observe(target, cb), () => observer.disconnect()) })
    expect(veil.states).toEqual([true])
    iframe.fire('load')
    expect(veil.states).toEqual([true, false])
    observer.fireSrcChange()
    expect(veil.states).toEqual([true, false, true])
    iframe.fire('load')
    expect(veil.states).toEqual([true, false, true, false])
  })

  it('解线口：摘 load 监听 + 断开 src 观察器，触发不再改标记态', () => {
    const iframe = iframeStub()
    const veil = veilStub()
    const observer = observerStub()
    const detach = wireBootVeil(iframe, veil, {
      observeSrcAttr: (target, cb) => (observer.observe(target, cb), () => observer.disconnect()),
    })
    expect(iframe.listenerCount('load')).toBe(1)
    detach()
    expect(iframe.listenerCount('load')).toBe(0)
    expect(observer.isDisconnected()).toBe(true)
    iframe.fire('load')
    observer.fireSrcChange()
    expect(veil.states).toEqual([true]) // 解线后无新写入
  })

  it('重复 load 事件（重定向/历史导航）只反复落 false，不抬遮罩', () => {
    const iframe = iframeStub()
    const veil = veilStub()
    wireBootVeil(iframe, veil, { observeSrcAttr: () => () => {} })
    for (let round = 0; round < 3; round += 1) {
      iframe.fire('load')
    }
    expect(veil.states[0]).toBe(true)
    expect(veil.states.slice(1).every((state) => state === false)).toBe(true)
    expect(veil.states.at(-1)).toBe(false)
  })
})

/* ======== attachBootVeil 幂等重挂（深链 boot 竞态，2026-12-03 用户反馈） ======== */
/*
 * React 内联 ref 每渲染翻转（detach(null)→attach(element)）会对同一 iframe
 * 重挂遮罩状态机：已加载完成的元素（同元素同 src 不再触发 load）被无条件
 * 重拉遮罩 → veil 永卡 data-active=true → 深链 boot 路径（面板早挂载、后续
 * 项目同步重渲染踩中）无限「加载中」。菜单点击路径面板晚于插件同步收敛
 * 挂载、无后续重渲染，不受影响。修复口径：仅文档仍是初始 about:blank
 * （真实文档未开始）或 src 属性已变（宿主深链换页）才允许初始拉起。
 */

describe('attachBootVeil 幂等重挂', () => {
  const SRC = 'http://127.0.0.1:3080/fenix-dashboard/?embed=1#/activities'
  const stubWiring = () => ({ observeSrcAttr: () => () => {} })

  it('已加载元素重挂（同元素同 src，渲染翻转 ref 重调）不重拉遮罩——修复主场景', () => {
    const iframe = iframeStub({ src: SRC, docHref: SRC })
    const veil = veilStub()
    const detach = attachBootVeil(iframe, veil, stubWiring())
    iframe.fire('load')
    expect(veil.states).toEqual([true, false])
    detach() // 模拟 ref(null)（旧渲染闭包解线）
    attachBootVeil(iframe, veil, stubWiring()) // 渲染翻转：ref(同一元素) 重挂
    expect(veil.states).toEqual([true, false]) // 关键：不得再拉起
    expect(iframe.listenerCount('load')).toBe(1) // 旧监听已摘、新监听重臂
    iframe.fire('load')
    expect(veil.states.at(-1)).toBe(false) // 后续 load 只落不抬
  })

  it('src 深链换页重挂：重新拉起，load 再落（换页遮罩语义保持）', () => {
    const iframe = iframeStub({ src: SRC, docHref: SRC })
    const veil = veilStub()
    attachBootVeil(iframe, veil, stubWiring())
    iframe.fire('load')
    expect(veil.states).toEqual([true, false])
    iframe.setSrc('http://127.0.0.1:3080/fenix-dashboard/?embed=1#/projects')
    attachBootVeil(iframe, veil, stubWiring())
    expect(veil.states).toEqual([true, false, true])
    iframe.fire('load')
    expect(veil.states).toEqual([true, false, true, false])
  })

  it('加载中途重挂（文档仍 about:blank）：维持拉起，load 后落——初始遮罩语义保持', () => {
    const iframe = iframeStub({ src: SRC, docHref: 'about:blank' })
    const veil = veilStub()
    attachBootVeil(iframe, veil, stubWiring())
    expect(veil.states).toEqual([true])
    attachBootVeil(iframe, veil, stubWiring()) // 渲染翻转重挂
    expect(veil.states).toEqual([true, true])
    iframe.fire('load')
    expect(veil.states).toEqual([true, true, false])
  })

  it('新元素重挂（面板重挂载，WeakMap 未命中）：初始拉起不受影响', () => {
    const veil = veilStub()
    const first = iframeStub({ src: SRC, docHref: 'about:blank' })
    attachBootVeil(first, veil, stubWiring())
    first.fire('load')
    const second = iframeStub({ src: SRC, docHref: 'about:blank' }) // 新节点
    attachBootVeil(second, veil, stubWiring())
    expect(veil.states).toEqual([true, false, true])
  })

  it('无文档元素（contentDocument null）保守缺省：重挂仍拉起，宁多盖不漏白', () => {
    const iframe = iframeStub({ src: SRC })
    const veil = veilStub()
    attachBootVeil(iframe, veil, stubWiring())
    attachBootVeil(iframe, veil, stubWiring())
    expect(veil.states).toEqual([true, true])
  })
})
