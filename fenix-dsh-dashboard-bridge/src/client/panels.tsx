/**
 * Client 半：iframe 面板、侧栏图标与官方工作区行「名称导航」外挂拦截层。
 *
 * - `DashboardPanel`：主面板内嵌 iframe——src 经 buildPanelSrc 拼装（hash 深链
 *   直达），铺满面板、无边框，并按 layout 契约预留顶部 clearance
 *   （`--dsh-frame-leading-clearance`，macOS 窗口控件带占位，缺省 0）；
 * - `fixedIconComponent`：固定条目的线性图标组件（svg stroke 线性风格），
 *   props 对齐 ui-sidebar 的 SidebarPanelIconOwnerProps（size/active）；
 * - `installWorkspaceNav`：官方工作区行的项目名称导航（SPEC
 *   move-project-nav-to-workspace-rows，2026-11-09 用户裁决）——「项目」菜单
 *   条目与内嵌分区整体退役后，项目导航收敛进官方工作区列表：对命中匹配判据
 *   （matchWorkspaceForProject，D2 路径身份优先）的工作区行，在其名称文本
 *   rect 上挂透明拦截层（absolute + stopPropagation + preventDefault →
 *   deps.selectProject(name)），行首图标区不遮挡（原生 folder→chevron hover
 *   交换与展开/收缩语义保留），行尾 rowActions（菜单/新会话按钮）自带
 *   stopPropagation 不受影响。拦截层是插件命令式外挂 DOM，宿主 React 重渲染
 *   可能使其失挂——经 projectGroupStore 订阅 + ui.workspaces.list 订阅 +
 *   MutationObserver 三通道触发重扫，重扫前校验锚点与既有拦截层存活，缺失
 *   才补挂（幂等，D1 再挂载策略）；锚点不可达（data-row-key 漂移/名称文本
 *   定位失败）→ 该行不装层并 warn 一次，无未处理异常（静默降级，原生行为
 *   兜底）。
 *
 * 组件 factory 返回的外层组件为无 hook 纯函数（服务端/测试可直接求值元素树）；
 * 名称导航纯判定面（findNameTextElement；判据在 projectSync.ts）以 node 桩
 * 替身单测，不依赖真实 DOM。数据源 `projectGroupStore`（轻量模块级 store）
 * 由 index.ts 的项目同步循环驱动（setProjects 名称列表 / setProjectRows
 * 路径行）。
 */
import type { Context } from '@deepseek-ai/cordis'
import type { ReactElement } from 'react'
import { alertCountStore } from './alertCount.js'
import { pluginT } from './pluginLocale.js'
import { buildProjectRowMap, compareNames } from './projectSync.js'
import type { ProjectRowInfo, ProjectSummaryProjection, WorkspaceItemLike } from './projectSync.js'
import { createNativeTipSuppressor, createWorkspaceTipController } from './wsTooltip.js'
import type { WorkspaceTipController } from './wsTooltip.js'
import { registerPanelWindow, unregisterPanelWindow } from './themeFollow.js'
import type { UrlRouter } from './urlRouter.js'
import { fiberLive, registerWsnavDelegate, resolveWsnavDelegate } from './fiberLive.js'
import type { WsnavDelegate } from './fiberLive.js'

/** ui-sidebar 传给图标组件的 owner props（SidebarPanelIconOwnerProps 子集）。 */
export interface PanelIconProps {
  /** 请求的正方形边长（px；宽列 16 / 收起轨 18）。 */
  readonly size?: number
  /** 本面板是否处于选中态。 */
  readonly active?: boolean
}

/** 固定条目 id（与深链一一对应，见 client/index.ts FIXED_ENTRIES；5 项——
 * 「Fenix 项目」曾于 2026-11-11 上午挂上左侧 rail（order 12 + main 面板），
 * 同日 m02220 用户纠正「侧边栏」语义（指对话界面右缘 dock，非左侧菜单栏）
 * 后移除，改由 rightTab.tsx 在右侧边栏挂「Fenix 项目」页签；2026-11-09 退役
 * 的逐项目「项目」内嵌分区（move-project-nav-to-workspace-rows）语义不变）。 */
export type FixedEntryId =
  | 'fenix-overview'
  | 'fenix-command-center'
  | 'fenix-settings'
  | 'fenix-activities'
  | 'fenix-help'

/** 线性图标 path 数据（24×24 viewBox，stroke 线性风格）。 */
const FIXED_GLYPHS: Record<FixedEntryId, readonly string[]> = {
  'fenix-overview': ['M3 3h7v7H3z', 'M14 3h7v7h-7z', 'M3 14h7v7H3z', 'M14 14h7v7h-7z'],
  // 指挥中心：指挥屏意象——外框显示器 + 屏内折线态势 + 底座支架（线性风格）。
  'fenix-command-center': [
    'M3 4h18a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z',
    'M6 12l3-3 2.5 2.5L15 8l3 3',
    'M9 20h6',
    'M12 16v4',
  ],
  'fenix-settings': [
    'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    'M12 2v3',
    'M12 19v3',
    'M2 12h3',
    'M19 12h3',
    'M4.9 4.9l2.1 2.1',
    'M17 17l2.1 2.1',
    'M19.1 4.9L17 7',
    'M7 17l-2.1 2.1',
  ],
  'fenix-activities': ['M3 12h4l2-7 4 14 2-7h6'],
  'fenix-help': [
    'M12 22a10 10 0 1 0 0-20 10 10 0 1 0 0 20z',
    'M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.6-3 4',
    'M12 17.5h.01',
  ],
}

/* ============ 运维条目告警徽标（add-dsh-ops-alert-badge） ============ */

/**
 * 图标存在圆点几何（viewBox 24×24 坐标系钉值）：右上角无文字小圆点，圆域
 * [cx±r, cy±r] = [15.5,22.5]×[1.5,8.5] 完全落于 viewBox 之内（闭边界包含，
 * tests/opsBadge.test.ts 元素树断言钉值；svg 内绘制天然落在图标盒内，免疫
 * 宿主侧栏条目容器 overflow:hidden 裁剪——spec 防裁剪条款延续）。
 *
 * 2026-11-13 用户指令改版：图标角标数字在 16-18px 图标渲染尺寸下实高仅
 * 3-6px 不可读，计数改由条目 label 文字后红底 pill 承载（opsAlertLabelElement，
 * 宿主以 14px 文字渲染清晰可读）；图标只保留无文字存在圆点——窄态折叠侧栏
 * （collapsed 仅显图标、不渲染 label）仍有「有告警」存在指示。原
 * OPS_BADGE_CIRCLE cx18,cy6,r6 + opsBadgeFontSize 三档缩排已随数字角标移除。
 */
export const OPS_BADGE_DOT = { cx: 19, cy: 5, r: 3.5 } as const

/** 徽标红底色钉值（图标圆点与 label pill 共用，spec「徽标渲染与零值隐匿」）。 */
export const OPS_BADGE_RED = '#e5484d'

/** 超百截断阈值：计数 > 99 显示 `99+`（label pill 同阈值）。 */
export const OPS_BADGE_MAX = 99

/** 告警计数标识 testid（图标圆点与 label pill 共用；元素树断言锚点）。 */
export const OPS_BADGE_TESTID = 'fenix-ops-alert-badge'

/** 计数文案：>99 显示 `99+`（spec 超百截断），其余原样十进制。 */
export function opsBadgeLabel(count: number): string {
  return count > OPS_BADGE_MAX ? '99+' : String(count)
}

/**
 * 图标存在圆点 `<g>`（无文字）：红底，表达「有待裁决告警」存在性；具体计数
 * 由 label pill 承载（窄态折叠侧栏不渲染 label，圆点是该形态下唯一指示）。
 * 调用方保证 count > 0（0/尚无成功拉取不产生任何元素——零告警隐匿）。
 */
export function opsAlertDotElement(): ReactElement {
  const { cx, cy, r } = OPS_BADGE_DOT
  return (
    <g data-testid={OPS_BADGE_TESTID}>
      <circle cx={cx} cy={cy} r={r} fill={OPS_BADGE_RED} stroke="none" />
    </g>
  )
}

/**
 * 条目 label 元素：「运维」文字 + 红底白字计数徽标（2026-11-13 用户指令：
 * 计数移到菜单文字后显示；2026-11-17 用户指令两连改：①缩小并成圆形——
 * 单字计数锁正圆盒（width=height=14、padding 0、borderRadius 50%、flex none
 * 防宿主 flex 拉伸撑宽），多字计数（10..99/99+）退短胶囊（borderRadius 9999、
 * padding 0 4px）；②上对齐——verticalAlign text-top 把徽标顶边抬到与文字
 * 顶边对齐（inline-flex 默认基线对齐会整体下沉，实测底边超出文字 2px）。
 * 宿主侧栏把 label 原样作为 14px 文字 span children 渲染（dsh-client-ui-sidebar
 * panelTitle），徽标 inline 排布、无绝对定位裁剪面。
 * count≤0/尚无成功拉取回落纯文字（零告警隐匿）。
 */
export function opsAlertLabelElement(text: string, count: number | null): ReactElement {
  if (count === null || count <= 0) return <span>{text}</span>
  const label = opsBadgeLabel(count)
  const circle = label.length === 1
  return (
    <span>
      {text}
      <span
        data-testid={OPS_BADGE_TESTID}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          verticalAlign: 'text-top',
          marginLeft: 5,
          flex: 'none',
          minWidth: circle ? undefined : 14,
          width: circle ? 14 : undefined,
          height: 14,
          padding: circle ? 0 : '0 4px',
          borderRadius: circle ? '50%' : 9999,
          background: OPS_BADGE_RED,
          color: '#fff',
          fontSize: 10,
          fontWeight: 600,
          lineHeight: '14px',
          fontVariantNumeric: 'tabular-nums',
          whiteSpace: 'nowrap',
        }}
      >
        {label}
      </span>
    </span>
  )
}

/**
 * label thunk 工厂：宿主 resolveSlotLabel 对 function label 每次 syncPanels
 * 求值（dsh-client-ui-slots lib/index.js 契约），此处读 alertCountStore 当前
 * 快照——计数变更经 index.ts 遮蔽重注册触发宿主重读后 pill 即新值。
 * FIXED_ENTRIES label 保持字符串钉值（深链/order/文案契约断言不变），仅注册
 * 面对运维条目换 thunk。
 */
export function opsAlertLabelThunk(text: string): () => ReactElement {
  // 薄包装（code-review 1d532e858261）：运维条目 label/pill 求值单源收敛到
  // fixedEntryLabelThunk('fenix-activities')（词典当前档 + opsAlertLabelElement
  // pill），本出口不再保留第二条求值路径；生产代码全部经 fixedEntryLabelThunk，
  // 此处仅供测试消费（tests/opsBadge.test.ts）。text 参数保留旧签名兼容（zh 档
  // 词典值与测试钉串逐字一致），pill 形态变更只改 opsAlertLabelElement 一处。
  void text
  const thunk = fixedEntryLabelThunk('fenix-activities')
  return () => thunk() as ReactElement
}

/**
 * 固定条目 label 工厂（i18n 宿主语言跟随轮增强）：全部条目 thunk 化，求值期
 * 经 pluginT 取菜单词典当前档（宿主 resolveSlotLabel 对 function label 每次
 * syncPanels 求值——dsh-client-ui-slots lib/index.js:28 契约）；运维条目求值
 * 仍含告警计数 pill（opsAlertLabelElement）。词典缺省 zh=FIXED_ENTRIES 钉串
 * （零回归）；locale/change 后 installMenuLocaleRefresher 遮蔽重注册触发宿主
 * 重读即显新档。
 */
export function fixedEntryLabelThunk(id: FixedEntryId): () => string | ReactElement {
  const key = `menu.${id}`
  return () => {
    const text = pluginT(key)
    return id === 'fenix-activities'
      ? opsAlertLabelElement(text, alertCountStore.getSnapshot().count)
      : text
  }
}

/** 固定条目线性图标组件工厂（每个条目 id 一枚）。 */
export function fixedIconComponent(id: FixedEntryId): (props: PanelIconProps) => ReactElement {
  const glyph = FIXED_GLYPHS[id]
  return function FixedIcon({ size = 18 }: PanelIconProps) {
    // 运维条目叠加待裁决告警存在圆点（2026-11-13 用户指令改版）：无 hook 纯
    // 函数读 alertCountStore 快照求值——计数变更经 index.ts 遮蔽重注册触发宿主
    // 重渲染后此快照即新值（组件自身不订阅，仓库纪律：服务端/测试可直接求值
    // 元素树）。count>0 渲染无文字圆点（具体计数在 label pill）；0 或尚无成功
    // 拉取（null）不渲染任何元素。
    const count = id === 'fenix-activities' ? alertCountStore.getSnapshot().count : null
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {glyph.map((d) => (
          <path key={d} d={d} />
        ))}
        {count !== null && count > 0 ? opsAlertDotElement() : null}
      </svg>
    )
  }
}

/**
 * iframe 面板组件：src 由调用方经 buildPanelSrc 拼装后传入。
 *
 * 安全前提（同源完全信任，显式声明）：src 均为 `/fenix-dashboard/` 同源
 * 前缀反代下发的自家静态资源，内容可信——故本 iframe 有意不加 sandbox：
 * 同源文档与宿主页面完全同权（iframe 内脚本可直读 parent.document 与
 * 宿主全局状态），该信任模型是本插件安全边界的单点假设。宿主侧消息通道
 * （installDashboardSessionRequests，client/index.ts）对 event.origin 做
 * 了严格校验（非宿主 origin 一律忽略），但那只是通道准入判定，并不构成
 * 对 iframe 内容的能力隔离。若信任前提被破坏（反代路径可能注入第三方
 * 内容），MUST 改造为 sandbox + postMessage 通道方案（注意
 * allow-same-origin 与脚本并存时 sandbox 形同虚设，需同步收窄 iframe 能
 * 力并把跨帧通信全量改走 postMessage）。
 */
export function DashboardPanel({
  src,
  panelId,
  router,
}: {
  readonly src: string
  /** main keyed 面板 id；缺席（右缘页签等非 main 面板）不接 URL 路由观察。 */
  readonly panelId?: string
  /** URL 路由器（index.ts 装配）；与 panelId 同在才接线。 */
  readonly router?: UrlRouter
}): ReactElement {
  // 主题广播注册表接线（SPEC add-bridge-theme-channel D2）：callback ref 无
  // hook 化（本组件维持「无 hook 纯函数」纪律，服务端/测试可直接求值元素树）
  // ——attach 登记当前 contentWindow、detach 注销闭包记下的窗口（React 卸载
  // 序先于窗口销毁，注销先于销毁）；每渲染新 ref 闭包产生 detach→attach 对称
  // 翻转，注册表 Set 去重后净效果恒为「挂载期间在册」。iframe 暂无
  // contentWindow 的瞬态两侧均静默跳过。
  // URL 路由观察（urlRouter.ts）：挂载/卸载对称驱动 attachIframe/detachIframe
  // （面板内路由轮询 + 挂载期 src 路由记忆），翻转重挂经 src 属性恢复挂载路由。
  let attachedWindow: Window | null = null
  let attachedIframe: HTMLIFrameElement | null = null
  let detachBootVeil: (() => void) | null = null
  const attachPanelWindow = (iframe: HTMLIFrameElement | null): void => {
    if (iframe !== null) {
      attachedIframe = iframe
      if (panelId !== undefined && router !== undefined) router.attachIframe(panelId, iframe)
      const win = iframe.contentWindow
      if (win !== null && win !== undefined) {
        attachedWindow = win
        registerPanelWindow(win)
      }
      // 启动遮罩（dashboard-loading-veil）：挂载即显示（标记态初始 true），
      // iframe load 后淡出——load 含同步脚本执行完毕，此刻 dashboard 内部
      // loading.tsx 已在渲染，两层过渡无缝衔接；src 深链换页时 MutationObserver
      // 重新拉起遮罩盖住旧文档，直至新文档 load。经 attachBootVeil 幂等重挂：
      // 渲染翻转（ref 重调）不再重拉已加载元素的遮罩（否则同元素同 src 不再
      // 触发 load，veil 永卡 true——深链 boot 路径竞态，2026-12-03 用户反馈）。
      // iframe 节点移除时 load 监听与观察器随节点消亡/显式断开，无泄漏。
      const veil = iframe.parentElement?.querySelector(`.${BOOT_VEIL_CLASS}`)
      if (veil !== null && veil !== undefined) {
        // Element → BootVeilVeilLike 适配：标记态落 data-active 属性（CSS 按
        // 属性选择器换档，React 状态不介入，无 hook 纪律维持）。
        detachBootVeil = attachBootVeil(iframe, {
          setActive: (active) => veil.setAttribute('data-active', active ? 'true' : 'false'),
        })
      }
      return
    }
    if (attachedIframe !== null && panelId !== undefined && router !== undefined) {
      router.detachIframe(panelId, attachedIframe)
    }
    attachedIframe = null
    if (attachedWindow !== null) {
      unregisterPanelWindow(attachedWindow)
      attachedWindow = null
    }
    if (detachBootVeil !== null) {
      detachBootVeil()
      detachBootVeil = null
    }
  }
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: '100%',
        minHeight: 0,
        boxSizing: 'border-box',
        position: 'relative',
        // layout 契约：主面板内容触顶时按窗口控件带让位（缺省 0）。
        paddingTop: 'var(--dsh-frame-leading-clearance, 0px)',
      }}
    >
      <iframe
        ref={attachPanelWindow}
        src={src}
        title="Fenix Dashboard"
        style={{
          width: '100%',
          height: '100%',
          flex: 1,
          minHeight: 0,
          border: 'none',
          display: 'block',
          // 底色随宿主主题走变量口径，缺省回退纯白。
          backgroundColor: 'var(--dsw-specific-sidebar-fill, #fff)',
        }}
      />
      <div
        className={BOOT_VEIL_CLASS}
        data-active="true"
        aria-hidden="true"
        style={{ top: 'var(--dsh-frame-leading-clearance, 0px)' }}
      >
        <div className={`${BOOT_VEIL_CLASS}-ring`} />
        <div className={`${BOOT_VEIL_CLASS}-label`}>{pluginT('common.loading')}</div>
      </div>
    </div>
  )
}

/* ============ 启动遮罩（dashboard-loading-veil，2026-11-25 用户反馈） ============ */

/**
 * 面板挂载到 iframe 首帧之间的空白窗口（经隧道时 2-3s，SPEC 深链尤甚），
 * 用户易误判系统故障。遮罩形态与 dashboard 内层 loading.tsx 同语言（居中
 * 主色 spinner + 次级文案，dashboard 侧见 Fenix Harness 仓 global.less 启动加载
 * 过渡块），颜色全部走宿主 --dsw-* 变量随主题换档、hex 仅作降级兜底。
 * 标记态驱动（data-active）而非 React 状态：本组件无 hook 纪律维持。
 */
export const BOOT_VEIL_CLASS = 'fenix-dashboard-boot-veil'

export const PANEL_BOOT_VEIL_CSS = [
  `.${BOOT_VEIL_CLASS} { position: absolute; inset: 0; z-index: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; background: var(--dsw-specific-sidebar-fill, #fff); opacity: 1; transition: opacity 0.2s ease; }`,
  `.${BOOT_VEIL_CLASS}[data-active='false'] { opacity: 0; visibility: hidden; pointer-events: none; }`,
  `.${BOOT_VEIL_CLASS}-ring { width: 30px; height: 30px; border: 2.5px solid transparent; border-radius: 50%; border-top-color: var(--dsw-specific-button-major, #0f1115); border-right-color: var(--dsw-specific-button-major, #0f1115); opacity: 0.9; animation: fenix-bridge-veil-spin 0.9s linear infinite; }`,
  `.${BOOT_VEIL_CLASS}-label { font-family: var(--dsw-font-family, -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif); font-size: 12.5px; letter-spacing: 0.04em; color: var(--dsw-alias-label-tertiary, #adb2b8); }`,
  '@keyframes fenix-bridge-veil-spin { to { transform: rotate(360deg); } }',
  '@media (prefers-reduced-motion: reduce) { .fenix-dashboard-boot-veil-ring { animation: none; } }',
].join('\n')

/** 注入样式单例的 data-plugin-css 标识（幂等重挂防重）。 */
const PANEL_BOOT_VEIL_CSS_TAG = 'fenix-dsh-dashboard-bridge/panel-boot-veil.css'

function injectPanelBootVeilCss(): void {
  if (typeof document === 'undefined') return
  if (document.querySelector(`style[data-plugin-css="${PANEL_BOOT_VEIL_CSS_TAG}"]`) !== null) return
  const tag = document.createElement('style')
  tag.dataset.plugin = 'fenix-dsh-dashboard-bridge'
  tag.dataset.pluginCss = PANEL_BOOT_VEIL_CSS_TAG
  tag.textContent = PANEL_BOOT_VEIL_CSS
  document.head?.appendChild(tag)
}
injectPanelBootVeilCss()

/** 遮罩接线最小消费面（node 测试以桩替身满足；真实 DOM 结构兼容）。 */
export interface BootVeilIframeLike {
  addEventListener(type: string, fn: () => void): void
  removeEventListener(type: string, fn: () => void): void
  /** src 属性读取（attachBootVeil 判 src 变更用；缺失时保守按「已变更」）。 */
  getAttribute?(name: string): string | null
  /** 文档状态口（判真实文档是否已开始/加载；文档/location/href 缺失皆保守按「未加载」）。 */
  contentDocument?: { location?: { readonly href: string | null } } | null
}

export interface BootVeilVeilLike {
  /** data-active 标记态写入（true=遮罩显示，false=淡出隐藏）。 */
  setActive(active: boolean): void
}

export interface BootVeilWiringOptions {
  /** src 属性观察缝（缺省 MutationObserver；node 测试注入桩观察器）。 */
  observeSrcAttr?(target: BootVeilIframeLike, onSrcChange: () => void): () => void
  /**
   * 初始接线是否拉起遮罩（缺省 true）。attachBootVeil 幂等重挂按文档状态/
   * src 变更判定后传入：已加载元素重挂（渲染翻转 ref 重调）传 false，
   * 维持现状不再拉起。
   */
  initialActive?: boolean
}

/**
 * 遮罩状态机接线：接线即显示 → iframe load 淡出 → src 属性变化（宿主深链
 * 换页，React 就地改 attribute 不换节点）重新拉起 → 新文档 load 再淡出。
 * 返回解线口：摘 load 监听 + 断开观察器（面板卸载时调用，防观察器持节点
 * 引用泄漏）。
 */
export function wireBootVeil(
  iframe: BootVeilIframeLike,
  veil: BootVeilVeilLike,
  options?: BootVeilWiringOptions,
): (() => void) {
  if (options?.initialActive !== false) veil.setActive(true)
  const onLoad = (): void => veil.setActive(false)
  iframe.addEventListener('load', onLoad)
  const observe =
    options?.observeSrcAttr ??
    ((target, onSrcChange): (() => void) => {
      const observer = new MutationObserver(onSrcChange)
      observer.observe(target as Element, { attributes: true, attributeFilter: ['src'] })
      return () => observer.disconnect()
    })
  const disconnect = observe(iframe, () => veil.setActive(true))
  return () => {
    iframe.removeEventListener('load', onLoad)
    disconnect()
  }
}

/** 元素级接线记忆（attachBootVeil 幂等重挂判据）：上次解线口 + 接线时 src。 */
const bootVeilWiring = new WeakMap<BootVeilIframeLike, { detach(): void; src: string | null }>()

/**
 * 遮罩接线幂等入口（2026-12-03 深链 boot 竞态修复）：本组件 ref 为内联函数，
 * 每渲染新闭包致 React 更新时翻转重调（旧 ref(null) → 新 ref(element)）——
 * 接线中的同一 iframe 会被重复 attach。已加载完成的元素（同元素同 src 不再
 * 触发 load）若照旧无条件重拉遮罩，veil 将永卡 data-active=true，表现为深链
 * boot 路径无限「加载中」（菜单点击路径面板晚于插件同步收敛挂载、无后续
 * 渲染翻转，故不受影响）。判定口径：仅当文档仍是初始 about:blank（真实
 * 文档未开始）或 src 属性已变（宿主深链换页，React 就地改 attribute）才
 * 允许初始拉起；已加载元素重挂静默续线（load 监听与 src 观察器照常重臂，
 * 遮罩维持现状）。无 getAttribute/contentDocument 的元素保守按「可能未
 * 加载」拉起（宁多盖不漏白）。WeakMap 按元素记忆接线，随元素 GC，无泄漏；
 * 返回解线口（ref(null) 卸载路径调用；内部先解旧线，与闭包口重入幂等）。
 */
export function attachBootVeil(
  iframe: BootVeilIframeLike,
  veil: BootVeilVeilLike,
  options?: BootVeilWiringOptions,
): (() => void) {
  const previous = bootVeilWiring.get(iframe)
  if (previous !== undefined) previous.detach()
  const src = typeof iframe.getAttribute === 'function' ? iframe.getAttribute('src') : null
  const doc = iframe.contentDocument
  // 文档仍处初始态（无文档/location 未定/href 空/about:blank）= 真实文档未开始，遮罩须盖；
  // 已是真实 URL = 真实文档在位（加载中或已完成，load 监听管后续）。
  const docHref = doc === null || doc === undefined ? null : doc.location?.href ?? null
  const docPending = docHref === null || docHref === 'about:blank'
  const srcChanged = previous === undefined || previous.src !== src
  const detach = wireBootVeil(iframe, veil, { ...options, initialActive: docPending || srcChanged })
  bootVeilWiring.set(iframe, { detach, src })
  return detach
}

/* ================== 官方工作区列表滚动条（注入式 CSS，既有 polish 维持） ================== */

/**
 * 官方 Workspaces 列表滚动条定制（2026-11-06 用户指令：与项目卡片一致——
 * 只留滑块，去上下箭头与轨道底色，滑块 6px 收窄；dsh 全局滚动条为 10px +
 * Chrome 默认箭头/轨道底）。「项目」内嵌分区已随 move-project-nav-to-workspace-rows
 * 退役，本样式表仅保留官方 regionArea 列表规则（既有 polish 不回退）。
 * 宿主类名是 CSS modules 哈希（如 bhn1Oq_list），哈希前缀随构建变、
 * _regionArea/_list 语义段源自源文件类名稳定——属性包含匹配 + regionArea
 * 后代限定，不外溢到宿主其他 _list。注入形态对齐 dsh 官方插件 CSS
 * （style[data-plugin-css] 单例）；node 测试环境无 document，注入跳过；
 * CSS 文本导出供合同测试断言。
 */
export const PROJECT_ROW_CSS = [
  '[class*="_regionArea"] [class*="_list"]::-webkit-scrollbar { width: 6px; }',
  '[class*="_regionArea"] [class*="_list"]::-webkit-scrollbar-thumb { border: 0; border-radius: 3px; background-color: var(--dsh-scrollbar-thumb); background-image: none; background-clip: padding-box; }',
  '[class*="_regionArea"] [class*="_list"]::-webkit-scrollbar-thumb:hover { background-color: var(--dsh-scrollbar-thumb-hover); }',
  '[class*="_regionArea"] [class*="_list"]::-webkit-scrollbar-track { background-color: transparent; }',
  '[class*="_regionArea"] [class*="_list"]::-webkit-scrollbar-button { display: none; }',
].join('\n')

/** 注入样式单例的 data-plugin-css 标识（幂等重挂防重）。 */
const PROJECT_ROW_CSS_TAG = 'fenix-dsh-dashboard-bridge/project-rows.css'

function injectProjectRowCss(): void {
  if (typeof document === 'undefined') return
  if (document.querySelector(`style[data-plugin-css="${PROJECT_ROW_CSS_TAG}"]`) !== null) return
  const tag = document.createElement('style')
  tag.dataset.plugin = 'fenix-dsh-dashboard-bridge'
  tag.dataset.pluginCss = PROJECT_ROW_CSS_TAG
  tag.textContent = PROJECT_ROW_CSS
  // head 缺失（极端时序）静默放弃：模块加载期 head 恒在，防御性兜底即可。
  document.head?.appendChild(tag)
}
injectProjectRowCss()

/* ===================== 项目数据源（名称导航共享 store） ===================== */

/** 名称导航共享快照（模块级轻量 store，跨渲染持久）。 */
export interface ProjectGroupSnapshot {
  /** 项目名列表（去重、码点序）。 */
  readonly projects: readonly string[]
  /** 项目路径行（对齐拉取沉淀；滞后容忍，缺行按路径不可得走标题兜底）。 */
  readonly projectRows: readonly ProjectRowInfo[]
  /** ProjectSummary 精简投影（tooltip 富提示数据源；滞后容忍，缺行回退原生）。 */
  readonly summaries: readonly ProjectSummaryProjection[]
}

type Listener = () => void

function createProjectGroupStore() {
  let snapshot: ProjectGroupSnapshot = { projects: [], projectRows: [], summaries: [] }
  const listeners = new Set<Listener>()
  const emit = (): void => {
    // 逐监听者异常隔离（对齐 chat-polish toggleStore 口径）：单个订阅者抛错
    // （如差分清理回调内 removeOverlaysOfName 的选择器构造抛 SyntaxError）不
    // 中断其余订阅者通知，也不阻断抛错回调自身后续逻辑之外的邻居。
    for (const listener of listeners) {
      try {
        listener()
      } catch {
        // 订阅者异常不阻断其余通知
      }
    }
  }
  const sameList = (a: readonly string[], b: readonly string[]): boolean =>
    a.length === b.length && a.every((name, index) => name === b[index])
  const sameRows = (a: readonly ProjectRowInfo[], b: readonly ProjectRowInfo[]): boolean =>
    a.length === b.length &&
    a.every((row, index) => {
      const other = b[index]
      return other !== undefined && row.name === other.name && row.path === other.path
    })
  const sameCounts = (
    a: Readonly<Record<string, number>> | null,
    b: Readonly<Record<string, number>> | null,
  ): boolean => {
    if (a === null || b === null) return a === b
    const keys = Object.keys(a)
    if (keys.length !== Object.keys(b).length) return false
    return keys.every((key) => b[key] === a[key])
  }
  const sameSummaries = (a: readonly ProjectSummaryProjection[], b: readonly ProjectSummaryProjection[]): boolean =>
    a.length === b.length &&
    a.every((row, index) => {
      const other = b[index]
      return (
        other !== undefined &&
        row.name === other.name &&
        row.path === other.path &&
        row.description === other.description &&
        row.daemon === other.daemon &&
        row.hosting === other.hosting &&
        row.exists === other.exists &&
        row.discovered === other.discovered &&
        row.error === other.error &&
        row.task_done === other.task_done &&
        row.task_total === other.task_total &&
        row.active_runs === other.active_runs &&
        sameCounts(row.status_counts, other.status_counts)
      )
    })
  return {
    getSnapshot: (): ProjectGroupSnapshot => snapshot,
    subscribe(listener: Listener): () => void {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    /** 整体替换项目列表：去重 + 码点序；无变化零通知。 */
    setProjects(names: readonly string[]): void {
      const projects = [...new Set(names)].sort(compareNames)
      if (sameList(snapshot.projects, projects)) return
      snapshot = { projects, projectRows: snapshot.projectRows, summaries: snapshot.summaries }
      emit()
    },
    /** 整体替换项目路径行（对齐拉取成功时驱动）；无变化零通知。 */
    setProjectRows(rows: readonly ProjectRowInfo[]): void {
      if (sameRows(snapshot.projectRows, rows)) return
      snapshot = { projects: snapshot.projects, projectRows: [...rows], summaries: snapshot.summaries }
      emit()
    },
    /** 整体替换项目投影（tooltip 富提示数据源）；无变化零通知。 */
    setSummaries(summaries: readonly ProjectSummaryProjection[]): void {
      if (sameSummaries(snapshot.summaries, summaries)) return
      snapshot = { projects: snapshot.projects, projectRows: snapshot.projectRows, summaries: [...summaries] }
      emit()
    },
    /** 测试隔离用：恢复初始快照（不动订阅者）。 */
    reset(): void {
      snapshot = { projects: [], projectRows: [], summaries: [] }
      emit()
    },
  }
}

/** 项目数据源 store 单例（名称导航消费；sync 循环驱动）。 */
export const projectGroupStore = createProjectGroupStore()

/* ================= 名称导航（工作区行项目导航，2026-11-09 用户裁决） ================= */

/** 官方工作区行的 data-row-key 键前缀（dsh-client-ui-workspace ProjectRow）。 */
export const WORKSPACE_ROW_KEY_PREFIX = 'workspace:'

/** 名称导航行锚点选择器：data-row-key 前缀 workspace:（语义锚点，非 CSS 哈希）。 */
export const WORKSPACE_ROW_SELECTOR = '[data-row-key^="workspace:"]'

/** 拦截层标记属性（幂等补挂的存活校验锚；值=项目名）。 */
export const WORKSPACE_NAV_OVERLAY_ATTR = 'data-fenix-wsnav'

/** 拦截层「事件期委托」代际标记（值为 '1'）：带此标的层 click/hover 经
 * resolveWsnavDelegate 解析存活实例；不带的层是本修复落地前的旧代码所挂
 * （闭包直调已失效 ctx，点击必失败）——rescan 遇到即换层，升级后免刷新自愈。 */
export const WORKSPACE_NAV_DELEGATE_ATTR = 'data-fenix-wsnav-delegate'

/** 宿主重渲染重扫去抖（ms）：吸收侧栏过渡动画与列表增量更新的 DOM 抖动。 */
export const WORKSPACE_NAV_RESCAN_DEBOUNCE_MS = 300

/** 名称文本元素最小结构面（真实 Element 天然满足；node 桩按形状构造）。 */
export interface NameTextLike {
  readonly textContent: string | null
  readonly children: { readonly length: number }
}

/** 行元素最小结构面（真实 Element 天然满足；node 桩按形状构造）。 */
export interface RowQueryLike {
  querySelectorAll(selectors: string): { readonly length: number; [index: number]: NameTextLike | undefined }
}

/**
 * 名称文本候选判据：无元素子节点，或仅含拦截层子节点——拦截层由 ensureOverlay
 * append 进名称文本内部，严格无子判据会让挂层后的名称文本永久失明、rescan
 * 无法再命中，ensureOverlay 的换层分支（同文本位项目名变化）不可达。node 桩
 * 替身的 children 只有 length、无从检子元素属性，一律按「有非层子元素」处理
 * （既有替身行为不变）。
 */
function isNameTextCandidate(node: NameTextLike): boolean {
  if (node.children.length === 0) return true
  const children = node.children as unknown as readonly unknown[]
  for (let index = 0; index < children.length; index += 1) {
    const child = children[index] as { getAttribute?: (name: string) => string | null } | undefined
    const attribute = child?.getAttribute?.(WORKSPACE_NAV_OVERLAY_ATTR)
    if (attribute === undefined || attribute === null) return false
  }
  return true
}

/**
 * 行内名称文本定位（D1 锚点链第二步）：遍历行内全部元素，取「无子元素（或
 * 仅含拦截层子元素，见 isNameTextCandidate）且文本内容（trim 后）与项目名
 * 精确相等」的元素——官方行名称结构为 span.projectText > span.title 双层，
 * 无子元素约束天然命中内层 title；挂层后的 title 经拦截层子元素例外维持
 * 命中（同文本位项目名变化时换层分支可达）。MUST NOT 依赖 CSS module 哈希
 * 类名。未命中返回 null（该行不装层，静默降级）。
 */
export function findNameTextElement(row: RowQueryLike, name: string): NameTextLike | null {
  let found: NameTextLike | null = null
  const nodes = row.querySelectorAll('*')
  for (let index = 0; index < nodes.length; index += 1) {
    const node = nodes[index]
    if (node === null || node === undefined) continue
    if (!isNameTextCandidate(node)) continue
    if ((node.textContent ?? '').trim() !== name) continue
    found = node // 文档序持续覆盖：同文本嵌套时取最深命中
  }
  return found
}

/** 名称导航装配依赖（index.ts 注入，避免 panels → index 循环依赖）。 */
export interface WorkspaceNavDeps {
  /**
   * 名称点击回调：回该项目首页（SPEC 列表）——index.ts 注入
   * projectHomeOpener(router)（经 URL 路由器带首页路由；地址栏带内页路由时也
   * 回得到列表，2026-12-18）。
   */
  readonly selectProject: (name: string) => void
}

/** 侧栏工作区 list 服务最小结构面（ctx.uiWorkspace 形状漂移防御）。 */
interface WorkspaceListSource {
  getSnapshot?(): { items?: unknown } | undefined
  subscribe?(listener: () => void): () => void
}

/**
 * 工作区行名称导航装配（命令式外挂 DOM，无 React）：
 * - 扫描：官方工作区行（data-row-key 前缀 workspace:）× 项目↔行映射
 *   （buildProjectRowMap，D2 判据）命中行 → 名称文本定位 → 挂透明拦截层
 *   （absolute inset:0，基准=名称文本 span 置 relative，随滚动自动跟随）；
 *   点击 stopPropagation + preventDefault → deps.selectProject(name)；
 *   行首图标区/行尾 rowActions 不在层内，原生语义零侵入。
 * - 再挂载（D1）：三通道触发重扫——projectGroupStore 订阅（sync 数据到齐）、
 *   ui.workspaces.list 订阅（工作区增删，防御缺席）、MutationObserver 去抖
 *   （行 React 重渲染替换名称文本等 DOM 变化）；重扫幂等（既有拦截层存活
 *   校验，缺失才补挂）。残留层清理由 store.projects 差分驱动（项目从列表
 *   移除按名清层），扫描轮零清理——映射失效行不清层（防瞬窗震荡，见
 *   removeOverlaysOfName）。
 * - 降级：项目列表未就绪/工作区行未挂载 → 清层零动作；data-row-key 枚举
 *   整体失效 → warn 一次后降级原生；单行名称文本定位失败 → 该行不装层
 *   warn 一次；全部错误路径 warn-only，无未处理异常。
 * - 跨代委托（2026-12-14，HMR 换代僵尸自愈）：client HMR 换代时多代 fiber
 *   生命周期实测重叠，旧代 fiber 宿主上下文已失效而其拦截层仍在侧栏 DOM；
 *   新代 rescan 的幂等存活判据会采纳这份旧层（同项目名即返回），点击便落
 *   到失效闭包（`inactive context`，刷新才恢复）。故拦截层的 click /
 *   mouseenter / mouseleave **不在事件期直调本实例闭包**，而是经
 *   `resolveWsnavDelegate` 取「最新存活实例」执行（fiberLive.ts）；全部实例
 *   失效 → 不拦截（原生行为兜底）。本实例安装即登记委托、停止即注销。
 *   层归属：带委托代际标（WORKSPACE_NAV_DELEGATE_ATTR）的层跨代共存不换层
 *   ——僵尸实例的 MutationObserver 仍在，双方互换会形成挂↔清震荡（见
 *   removeOverlaysOfName 注释的实测教训）；不带代际标的层是本修复前的旧
 *   代码所挂（闭包直调失效 ctx），rescan 遇到即换层（升级落地免刷新自愈）。
 *
 * @returns 停止函数：断开观察器、退订、移除全部拦截层；node 环境（无
 * document，vitest 单测/SSR）返回 no-op。
 */
export function installWorkspaceNav(ctx: Context, deps: WorkspaceNavDeps): () => void {
  if (typeof document === 'undefined') return () => {}
  let stopped = false
  let disposed = false
  let debounce: ReturnType<typeof setTimeout> | undefined
  const warnedRows = new Set<string>()
  let warnedRowEnum = false

  const list = (ctx.uiWorkspace as { workspaces?: { list?: WorkspaceListSource } } | undefined)?.workspaces?.list

  const itemsFromSnapshot = (): readonly WorkspaceItemLike[] => {
    try {
      const items = list?.getSnapshot?.()?.items
      return Array.isArray(items) ? (items as readonly WorkspaceItemLike[]) : []
    } catch {
      return [] // 快照抛错（形状漂移/桩缺方法）：按空表处理（不装层），不外溢
    }
  }

  const warnOnceForRow = (key: string, reason: string): void => {
    if (warnedRows.has(key)) return
    warnedRows.add(key)
    console.warn(`[fenix-dsh-dashboard-bridge] 工作区行 ${key} 名称导航未装配（${reason}），维持原生行为`)
  }

  // 富提示控制器（add-workspace-row-project-tooltip D2）：数据源 = 本模块
  // projectGroupStore.summaries；node 环境（无 document）整体 no-op。
  const tip: WorkspaceTipController = createWorkspaceTipController({
    getSummaries: () => projectGroupStore.getSnapshot().summaries,
  })

  // 已装层项目名集合（常驻消解器的命中名单）：与拦截层存亡严格同步——
  // ensureOverlay 换层/新挂写入，removeAllOverlays 清空，removeOverlaysOfName
  // 按名移除。消解器只对「确有拦截层的行」隐藏原生提示（非 fenix 行不误伤）。
  const installedNames = new Set<string>()

  // 原生提示互斥手段②（fix-workspace-tip-overlap）：安装期常驻启动，不随富
  // 提示显隐启停——原生 tooltip 与富提示同为 500ms 延迟，show 时才挂观察器
  // 会输掉竞速（落地缺陷实测：两卡同显）。
  const nativeTipSuppressor = createNativeTipSuppressor(() => Array.from(installedNames))
  nativeTipSuppressor.start()

  // 跨实例委托登记（fiberLive.ts）：拦截层事件期经 resolveWsnavDelegate 取最新
  // 存活实例执行，层无论哪一代挂的，点击/悬停都落到当前存活 ctx。存活判据 =
  // 未停止 && 宿主 fiber 未失效。富提示进入时把项目名并入本实例消解名单：
  // 委托可能接管的是别代挂的层（本实例 installedNames 未必含该名），原生提示
  // 互斥名单按「正在显示富提示的行」语义补齐，防双卡同显。
  const delegate: WsnavDelegate = {
    selectProject: (name: string) => deps.selectProject(name),
    tipEnter: (name: string, anchor: Element) => {
      installedNames.add(name)
      nativeTipSuppressor.refresh()
      tip.enter(name, anchor)
    },
    tipLeave: () => tip.leave(),
    isLive: () => !stopped && fiberLive(ctx),
  }
  const unregisterDelegate = registerWsnavDelegate(delegate)

  const removeAllOverlays = (): void => {
    for (const overlay of Array.from(document.querySelectorAll(`[${WORKSPACE_NAV_OVERLAY_ATTR}]`))) {
      overlay.remove()
    }
    installedNames.clear()
    tip.leave() // 行卸载/清残留时富提示随收（overlay DOM 移除不再派发 mouseleave）
  }

  /** 挂装/幂等保活单行拦截层：既有同项目层存活即返回；缺失补挂；项目名变化换层。 */
  const ensureOverlay = (nameText: Element, name: string): void => {
    const parent = nameText.parentElement
    if (parent === null) return
    const existing = parent.querySelector(`[${WORKSPACE_NAV_OVERLAY_ATTR}]`)
    if (existing !== null) {
      const existingName = existing.getAttribute(WORKSPACE_NAV_OVERLAY_ATTR)
      // 存活幂等：同项目名且带委托代际标（本修复后的层，事件期自解析存活实例）。
      // 旧代码挂的层（无代际标）闭包直调已失效 ctx，同项目名也换层——升级落地
      // 后首次 rescan 即把存量坏层换成新层，用户无需刷新。
      if (existingName === name && existing.getAttribute(WORKSPACE_NAV_DELEGATE_ATTR) === '1') return
      if (existingName !== null) installedNames.delete(existingName) // 换层：旧名退出消解名单
      existing.remove() // 同文本位项目名变化（改名/换映射）或旧代码存量层：换层
      tip.leave() // 旧层移除：富提示随收（防残卡挂失锚）
      nativeTipSuppressor.refresh() // 旧名的存量原生提示解Hide
    }
    // 新挂分支同样先收旧卡：宿主重渲染连 overlay 一并替换时 mouseleave 随
    // 节点消失，已显示的富提示卡失去回收事件（与上方换层分支防残卡防护一致）。
    tip.leave()
    installedNames.add(name) // 新挂/换层：该行原生提示进入互斥名单
    const overlay = document.createElement('span')
    overlay.setAttribute(WORKSPACE_NAV_OVERLAY_ATTR, name)
    overlay.setAttribute(WORKSPACE_NAV_DELEGATE_ATTR, '1')
    overlay.setAttribute('data-testid', 'fenix-wsnav-overlay')
    // 透明命中区，零新增视觉（D6：拦截层样式零新增）；cursor 提示名称可点。
    overlay.style.cssText = 'position:absolute;inset:0;background:transparent;cursor:pointer;'
    // 事件期解析存活委托（不直调 deps——闭包可能随 HMR 换代失效）：无存活实例
    // 时不拦截，原生行为兜底（stopPropagation/preventDefault 均不发）。
    overlay.addEventListener('click', (event) => {
      const live = resolveWsnavDelegate(delegate)
      if (live === null) return
      event.stopPropagation()
      event.preventDefault()
      live.selectProject(name)
    })
    // 富提示悬停（500ms 延迟显示，见 wsTooltip.ts）：数据失效/非 fenix 行由
    // 控制器判定零动作（回退原生提示）。
    overlay.addEventListener('mouseenter', (event) => {
      const live = resolveWsnavDelegate(delegate)
      if (live === null) return
      event.stopPropagation()
      live.tipEnter(name, overlay)
    })
    overlay.addEventListener('mouseleave', (event) => {
      event.stopPropagation()
      const live = resolveWsnavDelegate(delegate)
      if (live !== null) live.tipLeave()
      else tip.leave() // 无存活实例：至少收掉本实例自己可能挂出的卡
    })
    // 原生提示互斥手段①（D2）：hover 链事件在拦截层吞噬、不上达宿主监听器
    // （React 合成 onMouseEnter 靠 mouseover/out 代理，原生层 stopPropagation
    // 即断；CSS :hover 不经 JS、行 hover 高亮不受影响）。点击导航行为不变。
    for (const type of ['mouseover', 'mouseout', 'mousemove'] as const) {
      overlay.addEventListener(type, (event) => event.stopPropagation())
    }
    // 定位基准：名称文本 span 置 relative（static→relative 无布局位移），
    // 拦截层 inset:0 精确覆盖文本 rect 且随滚动自动跟随。
    if (nameText instanceof HTMLElement && getComputedStyle(nameText).position === 'static') {
      nameText.style.position = 'relative'
    }
    nameText.appendChild(overlay)
  }

  const rescan = (): void => {
    if (stopped) return
    try {
      const snapshot = projectGroupStore.getSnapshot()
      const rowElements = Array.from(document.querySelectorAll<HTMLElement>(WORKSPACE_ROW_SELECTOR))
      if (snapshot.projects.length === 0 || rowElements.length === 0) {
        // 项目列表未就绪（boot 早期）或工作区行整体未挂载/选择器漂移：清残留层。
        removeAllOverlays()
        if (rowElements.length === 0 && snapshot.projects.length > 0 && itemsFromSnapshot().length > 0 && !warnedRowEnum) {
          warnedRowEnum = true
          console.warn(
            '[fenix-dsh-dashboard-bridge] 工作区行枚举为空（data-row-key 锚点漂移），名称导航降级为原生行为',
          )
        }
        return
      }
      const items = itemsFromSnapshot()
      if (items.length === 0) {
        // 工作区快照未就绪（boot 早期/宿主刷新空窗——实测 dsh Remote model
        // 周期性重载时 items 瞬空）：判定面不可信，本轮不动层（幂等保活）。
        return
      }
      const map = buildProjectRowMap(items, snapshot.projects, snapshot.projectRows)
      for (const row of rowElements) {
        const key = row.getAttribute('data-row-key') ?? ''
        const workspaceId = key.startsWith(WORKSPACE_ROW_KEY_PREFIX)
          ? key.slice(WORKSPACE_ROW_KEY_PREFIX.length)
          : ''
        const name = workspaceId.length > 0 ? map.get(workspaceId) : undefined
        if (name === undefined) continue // 扫描轮零清理（清理由下方 store 差分驱动）
        const nameText = findNameTextElement(row, name)
        if (nameText === null || !(nameText instanceof Element)) {
          // 行内既有层在场时不 warn（瞬窗行文本瞬空时层仍挂原 span、rect 归零
          // 无害；真缺层 + 定位失败才是锚点漂移信号）。
          if (row.querySelector(`[${WORKSPACE_NAV_OVERLAY_ATTR}]`) === null) {
            warnOnceForRow(key, '名称文本定位失败（锚点漂移）')
          }
          continue
        }
        ensureOverlay(nameText, name)
      }
    } catch (error) {
      // 扫描链路整体防御（DOM 异常/形状漂移）：warn 降级原生，无未处理异常。
      console.warn(
        `[fenix-dsh-dashboard-bridge] 工作区名称导航扫描失败（本轮跳过）：${
          error instanceof Error ? error.message : String(error)
        }`,
      )
    }
  }

  /**
   * 清理唯一入口 = store.projects 差分（稳定面）：项目从 sync 列表移除时按名
   * 清其拦截层（项目删除行保留、失去导航回退原生）。扫描轮不清层——实测宿主
   * 工作区快照周期性瞬变（items 行内容/行文本瞬空），任何依赖行/快照瞬态的
   * 逐轮清理判据都会被瞬窗击穿，与补挂循环形成挂↔清震荡（实测 7↔0 @ ~670ms）。
   */
  let knownProjects = projectGroupStore.getSnapshot().projects
  const removeOverlaysOfName = (name: string): void => {
    const escaped = typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(name) : name
    let overlays: Element[]
    try {
      overlays = Array.from(document.querySelectorAll(`[${WORKSPACE_NAV_OVERLAY_ATTR}="${escaped}"]`))
    } catch {
      // 选择器构造抛错（CSS.escape 缺席且项目名含引号/方括号等属性选择器元
      // 字符 → SyntaxError）：降级全量遍历按属性值比对，语义等价、不外溢。
      overlays = Array.from(document.querySelectorAll(`[${WORKSPACE_NAV_OVERLAY_ATTR}]`)).filter(
        (overlay) => overlay.getAttribute(WORKSPACE_NAV_OVERLAY_ATTR) === name,
      )
    }
    for (const overlay of overlays) {
      overlay.remove()
    }
    tip.leave()
    installedNames.delete(name)
    nativeTipSuppressor.refresh() // 项目移除：对应存量原生提示解Hide（删除行保留、回退原生）
  }
  const unsubscribeStore = projectGroupStore.subscribe(() => {
    const snapshot = projectGroupStore.getSnapshot()
    for (const name of knownProjects) {
      if (!snapshot.projects.includes(name)) removeOverlaysOfName(name)
    }
    knownProjects = snapshot.projects
    nativeTipSuppressor.refresh() // 快照兜底：名单与存量隐藏态对齐（换层路径之外的漂移）
    rescan()
  })

  const scheduleRescan = (): void => {
    if (stopped) return
    if (debounce !== undefined) clearTimeout(debounce)
    debounce = setTimeout(rescan, WORKSPACE_NAV_RESCAN_DEBOUNCE_MS)
  }

  // 通道1（store 订阅含 projects 差分清理，见上方 removeOverlaysOfName）。
  // 通道2：工作区快照变化（新建/删除/重命名）→ 去抖重扫（服务缺席防御跳过）。
  const unsubscribeList =
    typeof list?.subscribe === 'function' ? list.subscribe(scheduleRescan) : () => {}
  // 通道3：宿主 DOM 变化（行重渲染替换名称文本、列表增量更新）→ 去抖重扫。
  let observer: MutationObserver | undefined
  if (typeof MutationObserver === 'function' && document.body !== null) {
    observer = new MutationObserver(scheduleRescan)
    observer.observe(document.body, { childList: true, subtree: true })
  }

  rescan() // 立即首扫（boot 已就绪时零延迟生效）

  return () => {
    if (disposed) return
    disposed = true
    stopped = true
    unregisterDelegate() // 先退出委托名单：之后别代层的事件不再落到本实例
    unsubscribeStore()
    unsubscribeList()
    observer?.disconnect()
    if (debounce !== undefined) clearTimeout(debounce)
    removeAllOverlays()
    nativeTipSuppressor.stop() // 全量解Hide：卸载后原生行为完整还原
    tip.dispose()
  }
}
