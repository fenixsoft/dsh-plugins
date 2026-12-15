/**
 * 插件 fiber 存活探测 + 工作区名称导航跨实例委托注册表（2026-12-14，HMR
 * 换代僵尸自愈）。
 *
 * 背景（真机复现 3/3）：dsh web 的 client HMR（插件 bundle 重建 → `rebuilt`
 * 帧 → ClientModules.replace → tearDownEntryFiber + entry.refresh）会让本插件
 * 的 fiber 换代，且实测多代生命周期重叠——旧代 fiber 的宿主上下文已失效
 * （ctx.layout 抛 `cannot get required service "layout" in inactive context`）
 * 而其命令式外挂 DOM（名称导航拦截层）仍留在侧栏里；新一代实例 rescan 时
 * `ensureOverlay` 的「同项目名既有层存活即幂等返回」判据会把这份旧层当自己
 * 的采纳，于是点击永远落到旧代的失效闭包 → 切换面板失败 → 刷新页面才恢复。
 *
 * 修复口径：拦截层的事件处理器**不再**闭包直调本实例的 deps，而是在事件期
 * 经本注册表解析「最新存活实例」委托执行——无论层是哪一代挂的，点击/悬停都
 * 落到当前存活实例的 ctx 上；全部实例都失效（宿主换代空窗/插件整体卸载）则
 * 不拦截（原生行为兜底）。存活判据读 `ctx.fiber`（cordis 在 `parent.extend
 * ({ fiber })` 时定义为 ctx 自有属性，读取不经服务解析、失效上下文不抛）：
 * `uid !== null`（未 dispose）且 `state` 为 LOADING(1)/ACTIVE(2)。
 *
 * 注册表挂 globalThis（而非模块级）：HMR 换代会重新执行 bundle，模块级单例
 * 每代各自一份，跨代不可见；globalThis 键跨 bundle 执行共享，键名带插件域
 * 前缀防撞。纯函数面全部 node 可测（vitest 无 DOM）。
 */

/** cordis FiberState 数值镜像（const enum 不可跨包运行时导入，对齐 lib/types/fiber.d.ts）。 */
const FIBER_LOADING = 1
const FIBER_ACTIVE = 2

/** fiber 最小结构面（真实 cordis Fiber 天然满足；测试桩按形状构造）。 */
interface FiberLike {
  readonly uid: number | null
  readonly state: number
}

/**
 * 宿主 fiber 存活探测：无 fiber 信息（测试桩 / 形状漂移）或读取抛错一律按
 * 「存活」处理——本探测只用于把「确证失效」的实例排除，宁可多留一代也不误杀
 * 活实例（误杀会让导航整体停摆）。
 */
export function fiberLive(ctx: unknown): boolean {
  try {
    const fiber = (ctx as { fiber?: unknown } | null | undefined)?.fiber
    if (fiber === undefined || fiber === null) return true
    const f = fiber as FiberLike
    return f.uid !== null && (f.state === FIBER_LOADING || f.state === FIBER_ACTIVE)
  } catch {
    return true
  }
}

/** 名称导航事件委托面（installWorkspaceNav 每实例一份，事件期经注册表解析）。 */
export interface WsnavDelegate {
  /** 名称点击：切换主面板为该项目 iframe（index.ts 注入的 projectPanelSelector）。 */
  readonly selectProject: (name: string) => void
  /** 悬停进入：富提示（锚定到事件目标拦截层元素）。 */
  readonly tipEnter: (name: string, anchor: Element) => void
  /** 悬停离开：收卡。 */
  readonly tipLeave: () => void
  /** 实例存活判据（installWorkspaceNav 注入 `!stopped && fiberLive(ctx)`）。 */
  readonly isLive: () => boolean
}

/** globalThis 注册表键（插件域前缀，防与其它插件/宿主全局撞名）。 */
export const WSNAV_DELEGATES_KEY = '__fenixDashboardBridgeWsnavDelegates__'

type DelegateHost = { [WSNAV_DELEGATES_KEY]?: WsnavDelegate[] }

function delegates(): WsnavDelegate[] {
  const host = globalThis as DelegateHost
  return (host[WSNAV_DELEGATES_KEY] ??= [])
}

/** 注册表快照（测试隔离/诊断用；返回新数组）。 */
export function wsnavDelegates(): readonly WsnavDelegate[] {
  return [...delegates()]
}

/**
 * 登记一个实例委托；返回注销函数（幂等）。登记顺序即实例安装顺序，末位最新。
 * 登记时顺带清退已失效条目（HMR 换代僵尸的 disposer 未跑成、永不自注，
 * 不清退会随换代次数无界累积；清退判据与解析判据同为 isLive，一个 HMR
 * 周期只跑一次、零开销顾虑）。
 */
export function registerWsnavDelegate(delegate: WsnavDelegate): () => void {
  const list = delegates()
  for (let index = list.length - 1; index >= 0; index -= 1) {
    if (!list[index]?.isLive()) list.splice(index, 1)
  }
  list.push(delegate)
  return () => {
    const index = list.lastIndexOf(delegate)
    if (index >= 0) list.splice(index, 1)
  }
}

/**
 * 事件期解析：自末位（最新实例）向前取首个存活委托；全灭返回 null（调用方
 * 不拦截事件，原生行为兜底）。`self` 仅用于注册表被清空（如测试 reset）时
 * 的回落——自身存活则自办。
 */
export function resolveWsnavDelegate(self: WsnavDelegate): WsnavDelegate | null {
  const list = delegates()
  for (let index = list.length - 1; index >= 0; index -= 1) {
    const candidate = list[index]
    if (candidate === undefined) continue
    if (candidate.isLive()) return candidate
  }
  return self.isLive() ? self : null
}
