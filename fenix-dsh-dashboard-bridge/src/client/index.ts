/**
 * fenix-dsh-dashboard-bridge Client 半（dsh.client, platform web）：
 * 向 `sidebar.panellist` 列表插槽注册 5 个固定菜单条目（概览/指挥中心/配置/
 * 运维/帮助，order 10–18；「Fenix 项目」曾于 2026-11-11 上午挂上左侧 rail，
 * 同日 m02220 用户纠正「侧边栏」语义——指对话界面右上角的面板列（右缘
 * dock，工作区文件/代码审查变更所在），非左侧菜单栏——遂移除 rail 条目，
 * 改由 rightTab.tsx 在右侧边栏注册「Fenix 项目」页签）并以 priority -10
 * 遮蔽重排官方 Plugins/自动化任务 条目（reorderOfficialPanels，零改 dist）；
 * 在 layout `main` keyed 插槽挂对应 iframe
 * 面板（hash 深链直达）；启动时拉取 `<prefix>/api/projects` 驱动每项目 main
 * keyed 面板（深链 `#/projects/<name>` 契约不变）与官方工作区行「名称导航」
 * （installWorkspaceNav：fenix 项目工作区行名称点击 = 回该项目首页即 SPEC 列表，
 * 经 projectHomeOpener → 路由器 navigatePanel；2026-12-18 起不再裸调
 * selectPanel——地址栏带内页路由时会被按深链保留而停在 SPEC 详情，
 * 行首图标维持原生展开/收缩），60s 周期 + window focus 重拉并幂等同步
 * （含工作区自动对齐：新项目经 workspaces.create 自动注册，见 projectSync.ts）。
 * 另注册 dsh 文件右键菜单「在 <项目名> 项目定位」（registerFileContextMenu，
 * 2026-11-11 用户需求：文件路径 → 项目前缀匹配 → 优先右侧边栏「Fenix 项目」
 * 页签 openTab 深链直达该文件，sidebarRight 缺席回退 main 面板路径）。
 * boot 后等工作区列表就绪调 startSession() 落新会话
 * 界面（bootToNewSession，进入/刷新不再落入上次会话视图，2026-11-05 二次
 * 定调覆盖同日「落概览」先行指令）。
 *
 * 注册形态对照发行包 @deepseek-ai/dsh-client-ui-plugin-manager/lib/client.js：
 * `ctx.slots.inject(slotName, factory)` + `ctx.slots.register(options, component)`，
 * 侧栏条目组件为图标组件（props {size, active}），main 条目以 `key` 注册。
 * 程序化面板切换入口 = `ctx.layout.selectPanel(id)`（见 src/types/dsh-runtime.d.ts
 * 类型缝注释）。插件卸载时：固定条目由 inject 工厂返回的 disposer 注销；项目
 * main 面板由同步停止函数统一 dispose；名称导航拦截层由其停止函数移除；右键
 * 菜单贡献由其 unregister 注销；右侧边栏页签由 registerFenixRightTab 的组合
 * disposer 注销。
 */
import type { Context } from '@deepseek-ai/cordis'
import { buildPanelSrc, resolveBridgeConfig } from '../shared/config.js'
import type { BridgeConfigInput } from '../shared/config.js'
import { alertCountStore, fetchChainCount, startAlertCountSync } from './alertCount.js'
import type { AlertCountFetcher } from './alertCount.js'
import { DashboardPanel, fixedEntryLabelThunk, fixedIconComponent, installWorkspaceNav, projectGroupStore } from './panels.js'
import type { FixedEntryId } from './panels.js'
import { registerFileContextMenu } from './locate.js'
import { currentThemeScheme, installThemeFollow } from './themeFollow.js'
import type { ThemeFollowContext } from './themeFollow.js'
import { currentLocaleScheme, installLocaleFollow } from './localeFollow.js'
import type { LocaleFollowContext } from './localeFollow.js'
import { installUrlRouter, normalizeRoute, parseViewHash } from './urlRouter.js'
import type { UrlRouter } from './urlRouter.js'
import { fiberLive } from './fiberLive.js'

/** cordis 运行时 inject 回调缝（cc-import src/client/index.ts:26 同款结构化
 * 断言）：ctx.inject 为 registry 运行时 mixin，类型面未声明（cordis context.ts
 * 仅注释说明），按运行时形态断言（实现 = ctx.plugin({ inject, apply: callback })，
 * cordis lib/index.js:1672）。 */
interface ContextWithInject {
  inject(inject: string[], apply: (ctx: unknown) => unknown): unknown
}
import {
  createSidebarProjectOpener,
  LOCATE_ICON_KEY,
  registerFenixRightTab,
  registerLocateMenuIcon,
} from './rightTab.js'
import {
  DEFAULT_POLL_INTERVAL_MS,
  parseProjectNames,
  parseProjectPath,
  startProjectSync,
} from './projectSync.js'
import type {
  ProjectEntrySink,
  ProjectListFetcher,
  ProjectRowsFetcher,
  SyncTimer,
  WorkspaceItemLike,
} from './projectSync.js'

/** 本插件消费的 client 服务键（无 RPC 需求，不引 api-remotes）：sessions
 * （文件右键解析会话 workspace 根，dsh-client-ui-session）、contextMenus
 * （文件右键菜单贡献，dsh-client-ui-context-menu）2026-11-11 追加；
 * sidebarRight/sidebarRightTabs（右侧边栏页签，dsh-client-ui-sidebar-right）
 * 同日 m02220 语义纠正后追加——「Fenix 项目」落对话界面右缘 dock。
 *
 * 声明口径（2026-11-26 review 0920849798c7 核实结论）：cordis 静态 inject 键 =
 * 「激活前等待该服务存在」（真机实测 fence 约束，cc-import contract.ts 同源
 * 口径：声明宿主不提供的服务即 boot 报 waiting for service、激活永远
 * pending），故只声明宿主 web 必装的硬依赖；可选增强服务一律不入——theme
 * （dsh-client-ui-theme，2026-11-24 主题跟随 SPEC add-bridge-theme-channel）
 * 与 locale（i18n 宿主语言跟随轮，从未入列）在旧版宿主可能缺席，声明 'theme'
 * 会让整个 client 插件激活永远 pending（菜单/面板/导航全不可用），D4 降级
 * 永不触发。二者同走 installThemeFollow / installLocaleFollow 运行时探测 +
 * late-provide 轮询（服务缺席的属性访问抛错在各自 try/catch 内吞掉）。 */
export const inject = [
  'slots',
  'layout',
  'uiWorkspace',
  'workspaces',
  'sessions',
  'contextMenus',
  'sidebarRight',
  'sidebarRightTabs',
]

/** 5 个固定条目：id 与深链一一对应，order 10–18（「Fenix 项目」已移入右侧
 * 边栏页签，见 rightTab.tsx）。 */
export interface FixedEntry {
  readonly id: FixedEntryId
  readonly label: string
  readonly route: string
  readonly order: number
}

export const FIXED_ENTRIES: readonly FixedEntry[] = [
  // order 段位（2026-11-05 用户指令重排）：概览 10 / 配置 13 为桥接原段位；
  // 运维 15、指挥中心 16、帮助 18——插件菜单（官方 order 0，经下方
  // OFFICIAL_PANEL_REORDER 遮蔽改写为 14）落到配置之后，指挥中心(16)与自动
  // 化任务（官方 order 10，遮蔽改写为 17）落到运维之后。
  // 设置条目名「配置」（2026-11-05 用户指令）：避让 dsh web 既有「设置」官方菜单。
  { id: 'fenix-overview', label: '概览', route: '#/overview', order: 10 },
  { id: 'fenix-command-center', label: '指挥中心', route: '#/command-center', order: 16 },
  { id: 'fenix-settings', label: '配置', route: '#/settings', order: 13 },
  { id: 'fenix-activities', label: '运维', route: '#/activities', order: 15 },
  { id: 'fenix-help', label: '帮助', route: '#/help', order: 18 },
]

/**
 * 官方面板重排表（2026-11-05 用户指令）：sidebar.panellist 为 list 槽——cell
 * 键 = options.id，entries 按 priority 升序稳定重排后每 cell 取首个
 * （dsh-client-ui-slots entriesOfSlot 契约）——以更低 priority 重注册同 id 即
 * 遮蔽官方注册，仅改写 order 落位；label/icon 组件复用官方 entry 的引用
 * （渲染观感零变化）。零改 dist：官方注册保持原样，宿主升级不破坏本表语义
 * （官方 id 漂移时重排项自动缺席、降级为官方排位，不崩）。
 */
const OFFICIAL_PANEL_REORDER: readonly { readonly id: string; readonly order: number }[] = [
  // 插件（官方 plugin-manager 注册 order 0 排首位）→ 挪到配置(13)之后
  { id: 'plugins', order: 14 },
  // 自动化任务（官方 schedule 注册 order 10）→ 挪到指挥中心(16)之后
  { id: 'schedules', order: 17 },
]

/**
 * 官方面板遮蔽重排：订阅 panellist 变更，官方 id 在场（entriesOfSlot 胜出者）
 * 即以 priority -10 重注册同 id 改写 order，label/icon 复用官方 entry 引用；
 * 全部到位后自动退订。事件驱动零时序假设——官方注册无论先于还是晚于本插件
 * apply 都会在下一次条目变更后被捕获。id 漂移（升级改 id）时对应项静默缺席
 * （降级为官方排位），已到位项不受影响。
 *
 * @returns 收口函数（逐条 dispose 遮蔽注册 + 退订含未到位项的等待订阅；插件
 *   卸载统一收口）。
 */
export function reorderOfficialPanels(ctx: Context): () => void {
  // 形状漂移/测试桩自守：facade 缺 entriesOfSlot/subscribe（dsh 升级改名或桩
  // 上下文）时整体跳过（降级官方排位），不产生未处理异常（design Risks 条款）。
  if (typeof ctx.slots.entriesOfSlot !== 'function' || typeof ctx.slots.subscribe !== 'function') {
    return () => {}
  }
  const done = new Set<string>()
  // 遮蔽注册 disposer 逐条保存（2026-12-02 review 285fcb053b61）：与
  // installOpsAlertBadge/installMenuLocaleRefresher 的 shadowDispose 纪律对齐
  // ——卸载时只退订不清遮蔽注册，残留条目携带陈旧 order/组件引用，且重激活
  // 以同 id 同 priority(-10) 再注册必撞 slots 冲突（e8a287ba1bee 契约），重排
  // 沦为一次性 warn。
  const disposers = new Map<string, () => void>()
  // unsubscribe 声明提前并给安全初值：attempt 末尾「全部到位即退订」引用本
  // 变量，而部分事件总线对已有状态做同步首播（subscribe 注册后即刻回调
  // attempt）——彼时若两个官方条目都已登场，const 后置声明会踩 TDZ 抛
  // ReferenceError（apply 调用点无 try/catch，整个插件激活失败）。
  let unsubscribe: () => void = () => {}
  const attempt = () => {
    let entries: ReturnType<Context['slots']['entriesOfSlot']>
    try {
      entries = ctx.slots.entriesOfSlot('sidebar.panellist')
    } catch {
      return // 插槽未声明（形状漂移）：等下一次变更再试
    }
    for (const target of OFFICIAL_PANEL_REORDER) {
      if (done.has(target.id)) continue
      // 单 entry 形状漂移自守（workspaceItemsFrom 同款逐项口径）：options 缺失/
      // 非对象的畸形条目按「不命中」跳过，异常不沿 find 回调外溢（apply 调用
      // 点与 subscribe 分发均无 try/catch，打断即整个插件激活失效）。
      const found = entries.find((entry) => entry?.options?.id === target.id)
      if (found === undefined) continue
      try {
        // set 置于 try 内：register 抛错（同 id 同 priority 恒定冲突等）时不落
        // map——失败条目无 disposer，收口时自然跳过（installMenuLocaleRefresher
        // 同款写法）。
        disposers.set(
          target.id,
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: target.id,
              order: target.order,
              priority: -10,
              label: found.options.label,
            },
            found.component,
          ),
        )
        done.add(target.id)
      } catch (error) {
        console.warn(
          `[fenix-dsh-dashboard-bridge] 官方面板 ${target.id} 重排注册失败：${
            error instanceof Error ? error.message : String(error)
          }`,
        )
        done.add(target.id) // 失败也不重试（同 id 同 priority 冲突等恒定错误）
      }
    }
    // [fenix-ignore:b38525adeef1] 同步首播命中 no-op 初值时，行 190 在真退订函数赋值后立即重入 attempt（done 已满），本行即以真退订兑现，订阅不悬挂到下一次变更。
    if (done.size >= OFFICIAL_PANEL_REORDER.length) unsubscribe()
  }
  unsubscribe = ctx.slots.subscribe('sidebar.panellist', attempt)
  attempt() // 官方先于本插件注册时首轮即中
  // 收口先逐条 dispose 遮蔽注册再退订订阅（285fcb053b61）：官方基注册（原
  // order/priority）自然回胜，卸载不留陈旧遮蔽条目，重激活不再自撞 -10 位。
  return () => {
    for (const dispose of disposers.values()) dispose()
    disposers.clear()
    unsubscribe()
  }
}

/**
 * 菜单语言跟随刷新器（i18n 宿主语言跟随轮）：语言切换时对固定条目做「先收旧
 * 遮蔽、再以 priority -10 重注册」——panellist 变更驱动宿主 syncPanels 重读
 * label thunk，菜单立即显新档（不等下一次告警计数/交互重渲染）。
 *
 * - label thunk 本身已是渲染期实时求值（pluginT 当前档），重注册只为**触发**
 *   宿主重读，不再承担取值职责——两处语义解耦。
 * - fenix-activities 跳过（2026-11-26 review e8a287ba1bee）：该 id 的 -10 遮蔽
 *   位归 installOpsAlertBadge 独占（slots 契约同 id 同 priority 注册冲突抛错，
 *   两处并发遮蔽互相撞车 → 运维条目语言即时刷新与告警重注册互斥失效）；其
 *   语言切换重注册由 installOpsAlertBadge 订阅 locale/change 承担。
 * - icon 用模块级单例复用（组件身份稳定，重注册零 remount/零闪烁）。
 * - -10 优先于基注册缺省 priority（entriesOfSlot 升序取首，OFFICIAL_PANEL_
 *   REORDER 同款语义）；收口时逐条 dispose 遮蔽注册，基注册（词典 thunk）
 *   自然回胜，语言跟随能力保留。
 * - 降级：ctx.locale 缺席/订阅抛错（旧版宿主/测试桩）→ 不订阅零开销。
 *
 * @returns 收口函数（退订 + 清全部遮蔽注册；插件卸载统一收口）。
 */
export function installMenuLocaleRefresher(
  ctx: LocaleFollowContext & Pick<Context, 'slots'>,
): () => void {
  const icons = new Map<string, ReturnType<typeof fixedIconComponent>>()
  const disposers = new Map<string, () => void>()
  // 停止位（2026-12-14，HMR 换代僵尸自愈）：① 收口置位后，已入事件循环队列的
  // poll 回调不得再续期（finally 盲续期会让僵尸每秒刷「inactive context」warn，
  // 真机实测旧代轮询在换代后持续 8 分钟以上）；② 宿主 fiber 已失效（apply
  // disposer 未跑成的僵尸）→ 自停：refresh 再注册必抛 inactive context，重试无意义。
  let stopped = false
  const stopPoll = (): void => {
    stopped = true
    if (pollTimer !== undefined) clearTimeout(pollTimer)
    pollTimer = undefined
  }
  const refresh = (): void => {
    if (stopped) return
    if (!fiberLive(ctx)) {
      stopPoll() // 失效实例：停轮询，不留每秒 warn 刷屏
      return
    }
    for (const entry of FIXED_ENTRIES) {
      // fenix-activities 的 -10 遮蔽位归 installOpsAlertBadge 独占（同 id 同
      // priority 注册冲突抛错，e8a287ba1bee）：此处 dispose 会拆掉告警徽标的
      // 在册遮蔽、register 又与徽标重注册撞车；语言切换重注册由徽标侧订阅
      // locale/change 承担（label 同为词典 thunk，重注册即取新档文案）。
      if (entry.id === 'fenix-activities') continue
      // icon 工厂单独设防（2026-11-29 review d5ffada66456）：单 entry 形状漂移
      // 只损失该条目本次重注册，异常不再沿 refresh 外溢打断轮询兜底与
      // locale/change 订阅回调；此路径旧 disposer 未被触碰仍有效，按「map 只存
      // 仍有效 disposer」原则保留，待工厂恢复后下轮正常 dispose+重注册。
      let icon = icons.get(entry.id)
      if (icon === undefined) {
        try {
          icon = fixedIconComponent(entry.id)
        } catch (error) {
          console.warn(
            `[fenix-dsh-dashboard-bridge] 固定条目 ${entry.id} icon 工厂失败，本轮跳过：${
              error instanceof Error ? error.message : String(error)
            }`,
          )
          continue
        }
        icons.set(entry.id, icon)
      }
      try {
        disposers.get(entry.id)?.()
        disposers.set(
          entry.id,
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: entry.id,
              order: entry.order,
              priority: -10,
              label: fixedEntryLabelThunk(entry.id),
            },
            icon,
          ),
        )
      } catch (error) {
        // 恒定错误（同 id 冲突等）：吞掉——label thunk 实时求值兜底，仅失去
        // 「立即刷新」，语言档在宿主下一次 syncPanels 时仍会跟上。旧 disposer
        // 上一行刚被 dispose 已失效，同步 delete 防 map 残留失效注销函数被
        // 后续轮次重复调用（2026-11-29 review fef7c0167f01）；warn 留痕。
        disposers.delete(entry.id)
        console.warn(
          `[fenix-dsh-dashboard-bridge] 固定条目 ${entry.id} 重注册失败：${
            error instanceof Error ? error.message : String(error)
          }`,
        )
      }
    }
  }
  let stop: () => void = () => {}
  let pollTimer: ReturnType<typeof setTimeout> | undefined
  let lastScheme: string | undefined
  try {
    if (typeof ctx.on === 'function') {
      const unsubscribe = ctx.on('locale/change', refresh)
      if (typeof unsubscribe === 'function') stop = unsubscribe as () => void
    }
  } catch {
    stop = () => {}
  }
  // 档变化轮询兜底：locale 服务 late provide（async apply 晚于本插件同步 apply）
  // 场景没有初始 locale/change 事件前的档跳变可依赖；每秒比对 currentLocaleScheme()
  // 与上次值，变化（undefined → 'en-US' 等即 late provide 首次拿到档）即刷新菜单。
  // 开销：每秒一次字符串比较，零负担。事件订阅保留（即时性），轮询兜底（时序鲁棒）。
  const poll = (): void => {
    // finally 收口续期（2026-11-29 review d5ffada66456）：scheme 读取/refresh
    // 任何异常都不再吞掉兜底续期，轮询链每秒自愈、不静默停摆。
    try {
      // 失效实例自停先于档比对（2026-12-14）：档未变时不会进 refresh，若只在
      // refresh 里探活，僵尸的 1s 轮询会一直空转。
      if (!fiberLive(ctx)) {
        stopPoll()
        return
      }
      const scheme = currentLocaleScheme()
      if (scheme !== lastScheme) {
        lastScheme = scheme
        refresh()
      }
    } catch (error) {
      // 降级留痕（2026-12-01 review c9418e9e18d7）：finally 只兜续期不吞异常，
      // 首轮同步首跑抛错会沿 apply 打断整个插件激活、setTimeout 重入抛错则成
      // uncaught exception 刷控制台——此处 catch 与同文件 refresh 各段 try/catch
      // 降级口径一致，warn 留痕后本轮降级，finally 续期照常自愈。
      console.warn(
        `[fenix-dsh-dashboard-bridge] 菜单语言轮询本轮失败：${
          error instanceof Error ? error.message : String(error)
        }`,
      )
    } finally {
      // 续期前查停止位：收口已置位则不再续期（见 stopPoll 注释①）。
      if (!stopped) pollTimer = setTimeout(poll, 1000)
    }
  }
  // node 环境（vitest 单测）window 缺席不启动轮询链——与同文件 bootToNewSession /
  // installDashboardSessionRequests 的 window 缺席跳过口径一致（2026-12-01 review
  // 2b36a8583a62）：1s setTimeout 链在测试进程内存续期产计时器泄漏；事件订阅
  // （即时性主路径）不受影响，单测仍经 locale/change 驱动 refresh 全语义。
  if (typeof window !== 'undefined') poll()
  return () => {
    stopPoll()
    try {
      stop()
    } catch {
      /* 收口自守 */
    }
    for (const dispose of disposers.values()) dispose()
    disposers.clear()
  }
}

/**
 * boot 落点（2026-11-05 用户指令二次定调「进入/刷新默认停留在新会话界面」，
 * 覆盖同日先行指令「落概览」；2026-12-14 URL 路由器轮起深链全面优先）：工作区
 * 模块的 restoreSelection 在 boot 链路把 mainReference 重开到上次会话（持久化
 * `dsh.sessions.current` 恢复 + recentWorkspace 兜底，两条路都绕不开），默认落点
 * 是上次会话视图。本插件 boot 后短轮询调 `uiWorkspace.startSession()`——原生侧栏
 * New Session 按钮逐键路径（新建/复用空白会话，blank 会话即新会话界面）。
 *
 * 深链优先于默认落点（urlRouter.ts 三种形态）：
 * - `#session=<id>`：会话在列表中且未归档 → `openSession` 直达（刷新/分享链接
 *   停在该会话，取代「刷新落新会话」）；失效（不存在/已归档）→ warn 后回落默认
 *   落点，URL 由 settleBoot 规范化为真实落点；
 * - `#panel=<id>[&route=]`：selectPanel 直达（经路由器包装采纳 route）；未注册
 *   （boot 早期项目面板尚未同步注册）→ 宽限轮询（PANEL_DEEP_LINK_GRACE_MS）等
 *   注册即直达，超时才 warn 回落 startSession（深链失效，URL 规范化为真实落点）；
 * - 无深链：startSession 默认落点。
 * 落点完成后调 `router.settleBoot()`：此前路由器零写入（启动恢复链路的会话
 * 换手不得冲掉用户带来的深链），之后视图变化才 push 历史。
 *
 * 门禁：工作区 list 与会话 list 相位均 'ready' 后才触发（过早调用 target 解析
 * 不到会 clearMain 落「选择工作区」空态，与按钮点击观感不符；会话列表未就绪
 * 时深链会话会被误判失效）；250ms ×40 上限；node 环境（vitest 单测）无 window
 * 整段跳过，不产计时器泄漏。
 */
export function bootToNewSession(ctx: Context, router: UrlRouter): () => void {
  if (typeof window === 'undefined') return () => {}
  // 嵌入实例（fenix-dsh-pinned-tabs 页签 iframe）不落默认新会话：宿主已按 hash 目标
  // openSession，boot 落点若在此 startSession 会把页签视图顶回「新会话」页（与
  // urlRouter 的嵌入 no-op 同口径，2026-12-15 live 实证）。
  if (window.top !== undefined && window.top !== window) return () => {}
  let tries = 0
  /** 面板深链宽限阶段：待注册的面板视图与宽限起点（null = 尚未进入）。 */
  let pending: { readonly panelId: string } | null = null
  let graceStart = 0
  const timer = setInterval(() => {
    if (pending !== null) {
      // 面板深链宽限轮询：面板晚于 boot 注册（项目面板等首轮项目同步）是常态，
      // 就绪首拍未命中不立刻回落——每 250ms 重试 selectPanel，注册即直达；
      // 超过 PANEL_DEEP_LINK_GRACE_MS 仍未注册才回落默认落点（期间路由器零写入，URL 上
      // 的深链原样保留）。
      if (trySelectPanel(ctx, pending.panelId)) {
        clearInterval(timer)
        router.settleBoot()
        return
      }
      if (Date.now() - graceStart >= PANEL_DEEP_LINK_GRACE_MS) {
        clearInterval(timer)
        // 未注册：warn 后回落 startSession 默认落点；settleBoot 把 URL 规范化为
        // 真实落点（深链失效，地址栏不说谎）。
        console.warn(`[fenix-dsh-dashboard-bridge] 深链面板 ${pending.panelId} 未注册，维持默认落点`)
        router.settleBoot()
        startSessionSafely(ctx)
      }
      return
    }
    tries += 1
    // 失效上下文自守（2026-12-02 review d1cf3bd6d5f9）：ctx 是 cordis 代理，
    // 插件卸载后属性读取恒抛 'in inactive context'——读取原本不在任何 try 内，
    // 每 250ms 抛一次未捕获异常，且 40 次上限计数够不着（tries 自增后即抛，
    // clearInterval 永远执行不到）。catch 即 clearInterval 止损：失效上下文是
    // 恒定错误，重试无意义。
    let ui: Context['uiWorkspace']
    try {
      ui = ctx.uiWorkspace
    } catch {
      clearInterval(timer)
      return
    }
    if (ui === undefined) {
      clearInterval(timer)
      return
    }
    let phase: string | undefined
    let sessionsPhase: string | undefined
    try {
      phase = ui.workspaces?.list?.getSnapshot?.().phase
      sessionsPhase = ctx.sessions?.list?.getSnapshot?.().phase
    } catch {
      // 快照形状漂移（getSnapshot 缺席返回 undefined/非对象或抛错）：按未就绪
      // 相位走既有重试/告警路径，不产生未处理异常（design Risks 条款）。
      phase = undefined
    }
    // 会话服务缺席（桩上下文）不设门；在场则须就绪（深链会话判定依赖完整列表）。
    const sessionsReady = sessionsPhase === undefined || sessionsPhase === 'ready'
    if ((phase !== 'ready' || !sessionsReady) && tries < 40) return
    if (phase !== 'ready' || !sessionsReady) {
      clearInterval(timer)
      console.warn('[fenix-dsh-dashboard-bridge] boot 落点失败：工作区/会话列表未就绪')
      router.settleBoot() // 落点缺席，但 URL 同步照常启用（之后视图变化仍进地址栏）
      return
    }
    const view = parseViewHash(window.location.hash)
    if (view.kind === 'session') {
      clearInterval(timer)
      if (router.openSessionDeepLink(view.sessionId)) {
        router.settleBoot()
        return // 会话深链直达：默认新会话落点让位
      }
      // 失效会话深链（warn 已留痕）：继续落默认落点，settleBoot 把 URL 规范化
      startSessionSafely(ctx)
      router.settleBoot()
      return
    }
    if (view.kind === 'panel') {
      // 深链优先：URL 带 #panel=<id> 直达该面板，默认新会话落点让位。宿主
      // layout 侧 hasMainPanel 校验未注册 id 会抛错（dsh-runtime.d.ts 缝注释）
      // ——转入宽限轮询等待注册（见上方 pending 分支）。
      if (trySelectPanel(ctx, view.panelId)) {
        clearInterval(timer)
        router.settleBoot()
        return // 深链直达成功：新会话默认落点让位
      }
      pending = { panelId: view.panelId }
      graceStart = Date.now()
      return
    }
    clearInterval(timer)
    startSessionSafely(ctx)
    router.settleBoot()
  }, 250)
  return () => {
    clearInterval(timer)
  }
}

/** 面板深链宽限上限（ms）：超过后面板仍未注册回落默认落点。 */
export const PANEL_DEEP_LINK_GRACE_MS = 10_000

/** selectPanel 一次尝试：未注册抛错返回 false，成功返回 true（其它异常同 false）。 */
function trySelectPanel(ctx: Context, panelId: string): boolean {
  try {
    ctx.layout?.selectPanel?.(panelId)
    return true
  } catch {
    return false
  }
}

/** startSession 容错包装：失败 warn 不外溢。 */
function startSessionSafely(ctx: Context): void {
  try {
    ctx.uiWorkspace?.startSession()
  } catch (error) {
    console.warn(
      `[fenix-dsh-dashboard-bridge] boot 落新会话失败：${
        error instanceof Error ? error.message : String(error)
      }`,
    )
  }
}

/** 项目 main 面板键前缀。 */
const PROJECT_PANEL_PREFIX = 'fenix-project-'

/** 项目 main 面板键：`fenix-project-<name>`（与旧顶层条目 id 一致，深链契约不变）。 */
export function projectIdFor(name: string): string {
  return `${PROJECT_PANEL_PREFIX}${name}`
}

/** 项目面板深链：`#/projects/<name>`（name 经 URI 编码）。 */
export function projectRouteFor(name: string): string {
  return `#/projects/${encodeURIComponent(name)}`
}

/** apply 的可注入选项：prefix 供测试/定制，其余注入点仅供单测桩用。 */
export interface ClientPluginOptions extends BridgeConfigInput {
  /** 项目列表拉取桩（缺省 fetch `<prefix>api/projects`）。 */
  readonly fetchProjects?: ProjectListFetcher
  /** 告警计数拉取桩（缺省 fetch `<prefix>api/chain/count`；add-dsh-ops-alert-badge 立项、2026-12-04 口径跟随 Fenix Harness 仓改定）。 */
  readonly fetchChainCount?: AlertCountFetcher
  /** 轮询周期（缺省 60s；项目同步与告警计数同步共用）。 */
  readonly intervalMs?: number
  /** 计时/焦点钩子桩（缺省真实定时器 + window focus）。 */
  readonly timer?: SyncTimer
}

/**
 * dsh 0.3.0 兼容：loader 传给 client apply 的 options 可能是惰性 proxy——
 * 未声明 schema 的字段访问返回空对象（≠ undefined），直接 `options?.x?.call()`
 * 会把假对象当真值用而炸（`.trim is not a function` 族）。
 * 入口一次性按真实类型收窄洗出干净 options：只保留类型吻合的字段，
 * proxy 假字段全部回落 undefined 走代码默认值。host 侧（node 端 loader
 * 传参形态正常）经同一函数无害。
 */
function sanitizeClientOptions(input?: ClientPluginOptions | null): ClientPluginOptions {
  if (!input || typeof input !== 'object') return {}
  const timer = input.timer
  return {
    ...(typeof input.upstream === 'string' ? { upstream: input.upstream } : {}),
    ...(typeof input.prefix === 'string' ? { prefix: input.prefix } : {}),
    ...(typeof input.fetchProjects === 'function' ? { fetchProjects: input.fetchProjects } : {}),
    ...(typeof input.fetchChainCount === 'function' ? { fetchChainCount: input.fetchChainCount } : {}),
    ...(typeof input.intervalMs === 'number' ? { intervalMs: input.intervalMs } : {}),
    ...(timer && typeof timer === 'object'
      && typeof timer.setInterval === 'function'
      && typeof timer.clear === 'function'
      && typeof timer.onFocus === 'function' ? { timer } : {}),
  }
}

/** 默认项目列表拉取超时（毫秒）：悬挂请求超时后 abort，不让同步循环永久停摆。 */
const FETCH_PROJECTS_TIMEOUT_MS = 10_000

/**
 * 默认拉取公共内核：GET `<prefix>api/projects` → 原始 JSON 应答（AbortController
 * + 10s 超时 + !ok 抛错单点维护）。defaultFetchProjects / defaultFetchProjectPath /
 * defaultFetchProjectRows 三个入口只保留各自的解析步，超时口径与错误文案改一处即全量生效。
 */
async function fetchProjectRowsWithTimeout(prefix: string): Promise<unknown> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), FETCH_PROJECTS_TIMEOUT_MS)
  try {
    const response = await fetch(`${prefix}api/projects`, {
      headers: { accept: 'application/json' },
      signal: controller.signal,
    })
    if (!response.ok) {
      throw new Error(`fenix-dsh-dashboard-bridge: 拉取项目列表失败 HTTP ${response.status}`)
    }
    return await response.json()
  } finally {
    clearTimeout(timeout)
  }
}

/** 默认项目列表拉取：GET `<prefix>api/projects` → parseProjectNames（10s 超时）。 */
export function defaultFetchProjects(prefix: string): ProjectListFetcher {
  return async () => parseProjectNames(await fetchProjectRowsWithTimeout(prefix))
}

/**
 * 激活项目 main keyed 面板（裸调，不带路由意图）：`ctx.layout.selectPanel(projectId)`
 * （未注册面板会抛错——吞掉并 warn，不产生未处理异常）；layout 服务缺失
 * （异常环境）时保持静默降级。
 *
 * 现仅剩文件右键「在 Fenix 项目中定位」的 main 面板回退链路消费
 * （locate.ts → deps.selectProject）：openProjectAt 先经 router.navigatePanel 把
 * 文件深链路由写进 URL，这里裸调 selectPanel 让路由器包装按「URL 已点名同面板
 * 带 route → 保留」兑现深链——MUST NOT 改为回首页。工作区行名称点击自
 * 2026-12-18 起走 projectHomeOpener（见下）。
 */
export function projectPanelSelector(ctx: Context): (name: string) => void {
  return (name: string) => {
    try {
      ctx.layout?.selectPanel?.(projectIdFor(name))
    } catch (error) {
      console.warn(
        `[fenix-dsh-dashboard-bridge] 切换项目面板失败：${
          error instanceof Error ? error.message : String(error)
        }`,
      )
    }
  }
}

/**
 * 工作区行名称点击 → 项目首页（SPEC 列表；2026-12-18 用户报障修复）：经 URL
 * 路由器 `navigatePanel(fenix-project-<name>, #/projects/<name>)` 显式携带
 * 首页路由，不再裸调 layout.selectPanel。裸调时路由器包装只能看地址栏推断
 * 意图——地址栏已点名同面板带内页路由（正停在 SPEC 详情，或以该 URL 打开/
 * 刷新）时被按「深链保留」处理，点工作区名停在详情回不到列表。
 *
 * navigatePanel 语义（urlRouter.ts）：当前就在该面板（iframe 在册）→ 驱动
 * iframe 回首页并 replace 对账 URL 为 `#panel=<id>`（默认首页省略 &route=，
 * 不增历史条目）；未在该面板 → 与原先一致 push `#panel=<id>` 后按首页挂载。
 * 深链/前进后退/项目面板晚注册补切的「URL 点名同面板带 route → 保留」口径
 * 不受影响（那些入口不经本函数）。
 *
 * 降级：navigatePanel 抛错（面板未注册——项目同步尚未注册到位，或 HMR 换代
 * 瞬窗）→ console.warn，不产生未处理异常（与 projectPanelSelector 同口径）。
 */
export function projectHomeOpener(router: Pick<UrlRouter, 'navigatePanel'>): (name: string) => void {
  return (name: string) => {
    try {
      router.navigatePanel(projectIdFor(name), projectRouteFor(name))
    } catch (error) {
      console.warn(
        `[fenix-dsh-dashboard-bridge] 工作区名称点击回项目首页失败（${name}）：${
          error instanceof Error ? error.message : String(error)
        }`,
      )
    }
  }
}

/** 项目行「新建会话」action 的可注入依赖（测试桩用）。 */
export interface SessionStarterDeps {
  /** 项目目录路径查询桩（缺省 GET `<prefix>api/projects` 解析 exists 行）。 */
  readonly fetchProjectPath?: (name: string) => Promise<string | null>
}

/**
 * 项目行「新建会话」action：已有对应 dsh 工作区 → 原生
 * `uiWorkspace.startSession(workspaceId)`（新建/复用空白会话并把主面板切回
 * 会话视图，与工作区行 rowActions 的 + 按钮行为逐键相同）；无对应工作区 →
 * 按项目目录自动建工作区（原生 addWorkspace adoptDirectory 的
 * `workspaces.create({ path })` 同键）后同样 startSession——fenix 项目即
 * 目录，注册过 dashboard 的项目必可落成工作区。服务缺失（异常环境/测试桩）、
 * 目录不可得（exists=false）或创建失败时 console.warn 降级，不产生未处理
 * 异常。async 内核 fire-and-forget：点击回调保持同步签名。
 */
export function projectSessionStarter(
  ctx: Context,
  prefix: string,
  deps?: SessionStarterDeps,
): (name: string) => void {
  const fetchPath = deps?.fetchProjectPath ?? defaultFetchProjectPath(prefix)
  return (name: string) => {
    void startProjectSessionInner(ctx, fetchPath, name)
  }
}

/** 新建会话主流程（全量错误路径 warn 落日志，不外溢）。`prompt` 缺省为无
 * draft options（原生空白新会话）；非空时经 `startSession(ws, { prompt })`
 * 预填新会话输入框首行（新会话 draft 恒空必 applied）——dashboard 内嵌页
 * 「新会话」按钮（installDashboardSessionRequests）的「对于 XXXX SPEC：」
 * 前缀即走此参数。 */
async function startProjectSessionInner(
  ctx: Context,
  fetchPath: (name: string) => Promise<string | null>,
  name: string,
  prompt?: string,
): Promise<void> {
  try {
    const ui = ctx.uiWorkspace
    if (ui === undefined) {
      console.warn('[fenix-dsh-dashboard-bridge] uiWorkspace 服务不可用，无法新建会话')
      return
    }
    // 空串/纯空白 prompt 视同未携带（不产生空 draft options）。
    const draftOptions = prompt !== undefined && prompt.trim() !== '' ? { prompt } : undefined
    const existing = resolveWorkspaceIdForProject(ui.workspaces.list.getSnapshot().items, name)
    if (existing !== null) {
      ui.startSession(existing, draftOptions)
      return
    }
    const workspaces = ctx.workspaces
    if (workspaces === undefined) {
      console.warn(
        `[fenix-dsh-dashboard-bridge] 项目 ${name} 无对应工作区且 workspaces 服务不可用，无法自动建工作区`,
      )
      return
    }
    const path = await fetchPath(name)
    if (path === null) {
      console.warn(`[fenix-dsh-dashboard-bridge] 项目 ${name} 无可用目录（未注册或目录不存在），无法新建会话`)
      return
    }
    const created = await workspaces.create({ path })
    ui.startSession(created.workspaceId, draftOptions)
  } catch (error) {
    console.warn(
      `[fenix-dsh-dashboard-bridge] 新建会话失败：${
        error instanceof Error ? error.message : String(error)
      }`,
    )
  }
}

/** 默认项目目录查询：GET `<prefix>api/projects` → parseProjectPath（10s 超时，同主链路口径）。 */
export function defaultFetchProjectPath(prefix: string): (name: string) => Promise<string | null> {
  return async (name) => parseProjectPath(await fetchProjectRowsWithTimeout(prefix), name)
}

/**
 * 项目名 → dsh 工作区 id 解析（纯函数，可独立单测）：title 精确匹配优先，
 * 回落 path 末段（'/' 或 '\\' 分隔的 basename）匹配——fenix 项目名即工作区
 * 目录名，两种口径覆盖 title 被用户改名过的工作区。未命中返回 null。
 */
export function resolveWorkspaceIdForProject(
  items: readonly { workspaceId: string; path: string; title: string }[],
  name: string,
): string | null {
  const basenameOf = (path: string): string => {
    const segments = path.split(/[\\/]/)
    return segments[segments.length - 1] ?? ''
  }
  const byTitle = items.find((item) => item.title === name)
  if (byTitle !== undefined) return byTitle.workspaceId
  const byBasename = items.find((item) => basenameOf(item.path) === name)
  return byBasename?.workspaceId ?? null
}

/* ============ dashboard 内嵌页「新会话」请求通道（add-dsh-new-session-button） ============ */

/** iframe → 宿主「新建会话」消息 kind 常量（dashboard 侧镜像值：Fenix Harness
 *  core/dashboard/static/src/utils/embedBridge.ts HOST_NEW_SESSION_KIND——
 *  双仓字面量必须逐字节一致，任一侧改动必改另一侧，两侧单测各自钉值）。 */
export const HOST_NEW_SESSION_KIND = 'fenix-dashboard:new-session'

/** 解析通过的请求载荷（project 必填非空；prompt 可选任意非受限字符串）。 */
export interface HostNewSessionRequest {
  readonly project: string
  readonly prompt?: string
}

/**
 * 消息形状校验（纯函数，独立单测）：非对象/kind 不符/project 非空串/
 * prompt 非串（含 undefined 合法）→ null（吞）。kind 常量单点鉴别——宿主
 * window 上可能并存其它插件的 message 监听，本桥只认自己的信封。
 */
export function parseHostNewSessionMessage(data: unknown): HostNewSessionRequest | null {
  if (typeof data !== 'object' || data === null) return null
  const record = data as Record<string, unknown>
  if (record.kind !== HOST_NEW_SESSION_KIND) return null
  if (typeof record.project !== 'string' || record.project === '') return null
  if (record.prompt !== undefined && typeof record.prompt !== 'string') return null
  return record.prompt === undefined
    ? { project: record.project }
    : { project: record.project, prompt: record.prompt }
}

/**
 * dashboard 内嵌页「新会话」按钮宿主半（2026-11-11 用户需求）：监听同源
 * dashboard iframe 的 postMessage（`{ kind, project, prompt? }`，形状见
 * parseHostNewSessionMessage；kind 与载荷契约在 dashboard 侧 embedBridge.ts
 * 双仓镜像），命中后走 startProjectSessionInner——以 project 定位/自动建
 * 工作区并原生新建会话，prompt 预填输入框首行（SPEC 详情页「对于 XXXX
 * SPEC：」前缀）。
 *
 * 安全口径：iframe 经 `/fenix-dashboard/` 同源前缀反代嵌入，event.origin
 * 必须等于宿主 origin（跨源一律忽略）；载荷形状校验兜底；执行结果不经
 * 通道回传，主面板视图切换本身即用户可见反馈（fire-and-forget，与按钮
 * 侧口径一致）。window 缺席（node 环境/异常宿主）→ no-op 降级注册。
 *
 * @returns 注销函数（幂等安全：removeEventListener 重复调用零副作用）。
 */
export function installDashboardSessionRequests(
  ctx: Context,
  prefix: string,
  deps?: SessionStarterDeps,
): () => void {
  // window 缺席（node 单测/SSR）静默降级 no-op——与同文件 bootToNewSession /
  // deepLinkPanels / panelIdFromHash 的 window 缺席口径一致（降级属预期行为，
  // 不打 warn 污染 node 测试日志）。
  if (typeof window === 'undefined') return () => {}
  const fetchPath = deps?.fetchProjectPath ?? defaultFetchProjectPath(prefix)
  const onMessage = (event: MessageEvent): void => {
    if (event.origin !== window.location.origin) return
    const request = parseHostNewSessionMessage(event.data)
    if (request === null) return
    void startProjectSessionInner(ctx, fetchPath, request.project, request.prompt)
  }
  window.addEventListener('message', onMessage)
  return () => {
    window.removeEventListener('message', onMessage)
  }
}

/** 默认项目行拉取：GET `<prefix>api/projects` → 原始应答（工作区对齐步逐行
 * 解析用；10s 超时同主链路口径）。 */
export function defaultFetchProjectRows(prefix: string): ProjectRowsFetcher {
  return async () => fetchProjectRowsWithTimeout(prefix)
}

/**
 * ctx → 工作区快照枚举（对齐步输入；uiWorkspace 服务缺席返回 undefined 禁用
 * 对齐）。items 形状漂移（非数组/快照抛错）按空表处理，不产生未处理异常。
 */
function workspaceItemsFrom(ctx: Context): (() => readonly WorkspaceItemLike[]) | undefined {
  const list = ctx.uiWorkspace?.workspaces?.list
  if (list === undefined) return undefined
  return () => {
    try {
      const items = list.getSnapshot().items
      return Array.isArray(items) ? items : []
    } catch {
      return []
    }
  }
}

/** ctx → 工作区注册（workspaces 服务缺席返回 undefined 禁用对齐）。注意
 * MUST 以「workspaces.create(...)」方法形态调用（receiver = 服务实例）：
 * 摘引用散调用会丢 this（WorkspaceController.create 内读 this.model 抛
 * TypeError——真实环境已踩）。 */
function createWorkspaceFrom(
  ctx: Context,
): ((input: { readonly path: string }) => Promise<{ readonly workspaceId: string }>) | undefined {
  const workspaces = ctx.workspaces
  if (workspaces === undefined) return undefined
  return (input) => workspaces.create(input)
}

/**
 * 项目 main 面板汇：ctx.slots 上 keyed 注册/注销，支持整体清理。
 * （spec 2026-10 分组化：侧栏不再逐项目注册 panellist 条目。）
 */
export function projectEntrySink(
  ctx: Context,
  prefix: string,
  router: UrlRouter,
): ProjectEntrySink & { disposeAll(): void } {
  const disposers = new Map<string, () => void>()
  const registerProjectPanel = (name: string, route: string): void => {
    // 防御自守：重名重复 add 先注销旧注册，避免旧 disposer 被覆盖后无法注销（泄漏）。
    disposers.get(name)?.()
    // 渲染期惰性拼串（URL 路由器轮起，与固定条目面板同口径）：面板内路由经
    // router.srcRouteFor 取——URL 深链（#panel=fenix-project-X&route=…）/ 后退
    // 前进恢复的路由先于挂载进入路由器，注册期拼串会把它丢掉；挂载期 srcRouteFor
    // 固定为挂载时路由，宿主重渲染不改 src（否则 iframe 整页重载）。主题/语言
    // 缓存同固定条目面板取法（installThemeFollow / installLocaleFollow 接入点
    // 先于本注册，首轮项目面板即注入宿主当前档，design D3）。
    const panelId = projectIdFor(name)
    const disposePanel = ctx.slots.register({ name: 'main', key: panelId }, () =>
      DashboardPanel({
        panelId,
        router,
        src: buildPanelSrc(prefix, router.srcRouteFor(panelId) ?? route, currentThemeScheme(), currentLocaleScheme()),
      }),
    )
    disposers.set(name, disposePanel)
  }
  return {
    addProject(name) {
      registerProjectPanel(name, projectRouteFor(name))
      // boot 深链补切挂点：bootToNewSession 早期 selectPanel 项目深链常因面板
      // 未注册抛错回落新会话落点（项目面板要等首轮项目同步注册）。面板注册到
      // 位时若外层 hash 仍指向本面板（分享/书签 #panel=fenix-project-X），此处
      // 补一次 selectPanel 兑现深链；hash 已被用户改动/清除（如 startSession 的
      // selectPanel(null) 已清 hash）则不切，尊重用户中途选择。addProject 仅在
      // 项目新增/消失后重现时触发（reconcileProjects 指纹幂等），常规 60s 轮询
      // 不会重入把用户拽回深链面板。未注册/抛错吞掉（urlRouter 读向同口径：
      // 维持当前视图）。
      const pending = panelIdFromHash()
      if (pending === projectIdFor(name)) {
        try {
          ctx.layout?.selectPanel?.(pending)
        } catch {
          // 形状漂移等恒定错误：静默维持当前视图，等 hashchange 自然重试。
        }
      }
    },
    openProjectAt(name, route) {
      // 文件右键「在 Fenix 项目中定位」落点：dispose 旧 + 重注册（面板无
      // keep-alive，重注册是唯一让在册 iframe 载入新 hash 的途径），再经路由器
      // navigatePanel 保留深链路由切到该面板——URL 带 &route=、挂载 src 取该
      // 路由（selectProject 由 locate 的 run 链路后续调用时 URL 已点名同面板带
      // route，包装按保留口径处理）。
      registerProjectPanel(name, route)
      const panelId = projectIdFor(name)
      router.navigatePanel(panelId, route)
    },
    removeProject(name) {
      const dispose = disposers.get(name)
      if (dispose !== undefined) {
        dispose()
        disposers.delete(name)
      }
      // 名称导航映射随 projectGroupStore.setProjects 收敛（删除项目行失去
      // 拦截层回退原生），此处无残留态。
    },
    setProjects(names) {
      projectGroupStore.setProjects(names)
    },
    setProjectRows(rows) {
      // 2026-11-11 修复：此前 sink 漏实现本方法——alignWorkspaces 的可选调用
      // `options.sink.setProjectRows?.(rows)` 被静默跳过，projectGroupStore 的
      // projectRows 恒为空，文件右键「在 Fenix 项目中定位」与名称导航路径判据
      // 全部失效（类型面可选方法逃过了 tsc，桩齐活的全量测试也未暴露）。
      projectGroupStore.setProjectRows(rows)
    },
    setProjectSummaries(summaries) {
      projectGroupStore.setSummaries(summaries)
    },
    disposeAll() {
      for (const dispose of disposers.values()) dispose()
      disposers.clear()
    },
  }
}

/**
 * 面板深链 hash 解析（外层文档 URL：`#panel=<id>`，兼容 `&route=` 附加段——
 * 只取 id）。与 iframe 内部的 dashboard hash 路由（#/overview 等）互不相干
 * ——iframe 有独立 URL 命名空间。无 hash / 非面板形态 / 非法百分号序列
 * （decodeURIComponent 抛 URIError）均返回 null。
 */
export function panelIdFromHash(): string | null {
  if (typeof window === 'undefined') return null
  const view = parseViewHash(window.location.hash)
  return view.kind === 'panel' ? view.panelId : null
}

/**
 * 运维条目告警计数装配（add-dsh-ops-alert-badge → 2026-11-13 菜单文字后显示
 * 改版）：启动计数同步循环（60s + window focus，失败/超时保留现值），订阅
 * alertCountStore——计数变更时以 priority -10 遮蔽重注册 fenix-activities
 * 条目（reorderOfficialPanels 先例形态：panellist 为 list 槽，同 id 更低
 * priority 胜出，旧注册被遮蔽而非卸载，无闪断）。图标与 label 组件均是无
 * hook 纯函数（不订阅 store；label 为 thunk、求值读当前快照），重注册是让
 * 宿主重渲染图标圆点、重读 label pill 的唯一触发面。
 *
 * 重注册纪律：
 * - fenix-activities 的 -10 遮蔽位归本函数独占（2026-11-26 review e8a287ba1bee，
 *   installMenuLocaleRefresher 的 refresh 已跳过该 id——slots 契约同 id 同
 *   priority 注册冲突抛错，两处并发遮蔽互相撞车会让语言即时刷新与告警重注册
 *   互斥失效）；语言档变化（locale/change）同样走 reregister——label 为词典
 *   thunk（求值读当前档），重注册即宿主重读、运维菜单立即显新档。计数≤0 时
 *   reregister 走零告警隐匿路径零注册，文案随基注册（词典 thunk）在其余条目
 *   重注册驱动的下一次 syncPanels 跟上。
 * - 有告警（count>0）：先 dispose 上一次遮蔽注册再注册（60s 轮询 + focus 下
 *   计数会多次变更，不逐次 dispose 旧注册会致 slots 同 id entries 无界堆积；
 *   尚无在册遮蔽注册则跳过 dispose）。
 * - 零告警/尚无成功拉取（count≤0/null）：徽标隐匿——dispose 在册遮蔽注册
 *   （若有）同样触发宿主重渲染，原注册图标重读快照同样无徽标；尚无在册则
 *   零操作（boot 早期首轮拉取零告警时 slots 里不堆遮蔽条目）。
 * - 注册抛错仅 console.warn 本轮放弃，不产生未处理异常（与
 *   reorderOfficialPanels「恒定错误不重试」不同：计数与语言档是持续变化源，
 *   失败非恒定，后续变更自然再试，MUST NOT 因一次失败永久禁用重注册）。
 *
 * @returns 停止函数：停计数同步、退订 store 与 locale/change、dispose 在册
 *   遮蔽注册（幂等）。
 */
export function installOpsAlertBadge(
  ctx: Context,
  prefix: string,
  options?: ClientPluginOptions,
): () => void {
  const entry = FIXED_ENTRIES.find((item) => item.id === 'fenix-activities')
  if (entry === undefined) return () => {}
  // icon 工厂单独设防（2026-11-29 review d5ffada66456 同源风险，与
  // installMenuLocaleRefresher 同款逐 entry 口径）：形状漂移抛错降级为无徽标
  // （返回 no-op 停止函数），异常不再沿 apply 同步链外溢打断整个插件激活
  // （apply 调用点无 try/catch，见 reorderOfficialPanels 注释）。
  let icon: ReturnType<typeof fixedIconComponent>
  try {
    icon = fixedIconComponent(entry.id)
  } catch (error) {
    console.warn(
      `[fenix-dsh-dashboard-bridge] 固定条目 ${entry.id} icon 工厂失败，徽标降级停用：${
        error instanceof Error ? error.message : String(error)
      }`,
    )
    return () => {}
  }
  let shadowDispose: (() => void) | undefined
  let stopped = false

  const reregister = (): void => {
    if (stopped) return
    // 宿主 fiber 已失效（HMR 换代僵尸）：自停计数同步并退订——再注册必抛
    // inactive context，60s 轮询只剩刷屏（2026-12-14）。
    if (!fiberLive(ctx)) {
      stopped = true
      stopSync()
      unsubscribeStore()
      unsubscribeLocale()
      return
    }
    const { count } = alertCountStore.getSnapshot()
    // 先收上一次遮蔽注册（尚无在册则跳过 dispose）——两态路径共用，保证
    // slots 同 id 遮蔽条目至多一条。
    shadowDispose?.()
    shadowDispose = undefined
    if (count === null || count <= 0) return // 零告警隐匿：dispose 即触发重渲染
    try {
      shadowDispose = ctx.slots.register(
        {
          name: 'sidebar.panellist',
          id: entry.id,
          order: entry.order,
          priority: -10,
          // label 用词典 thunk（i18n 宿主语言跟随轮）：固定条目 label 已全量
          // thunk 化，此处遮蔽注册（-10 胜出）必须同词典求值，否则告警在场时
          // 英文档会被静态 zh 钉串拉回中文。求值读 alertCountStore 当前快照，
          // 本重注册即宿主重读 label/重渲染图标圆点的触发面。
          label: fixedEntryLabelThunk(entry.id),
        },
        icon,
      )
    } catch (error) {
      shadowDispose = undefined
      console.warn(
        `[fenix-dsh-dashboard-bridge] 运维徽标条目重注册失败（本轮放弃，计数变更时重试）：${
          error instanceof Error ? error.message : String(error)
        }`,
      )
    }
  }

  const unsubscribeStore = alertCountStore.subscribe(reregister)
  // 语言切换即时刷新（e8a287ba1bee，见上方重注册纪律首条）：本函数独占
  // fenix-activities 的 -10 遮蔽位，语言档变化由这里重注册取新档文案；
  // locale 服务缺席/订阅抛错（旧版宿主/测试桩）→ 不订阅零开销（与
  // installMenuLocaleRefresher 同款降级口径）。
  let unsubscribeLocale: () => void = () => {}
  try {
    if (typeof ctx.on === 'function') {
      const unsubscribe = ctx.on('locale/change', reregister)
      if (typeof unsubscribe === 'function') unsubscribeLocale = unsubscribe as () => void
    }
  } catch {
    unsubscribeLocale = () => {}
  }
  const stopSync = startAlertCountSync({
    fetchCount: options?.fetchChainCount ?? (() => fetchChainCount(prefix)),
    intervalMs: options?.intervalMs,
    timer: options?.timer,
  })

  return () => {
    stopped = true
    stopSync()
    unsubscribeStore()
    unsubscribeLocale()
    shadowDispose?.()
    shadowDispose = undefined
  }
}

/**
 * 面板默认首页路由（路由器省略 `&route=` 的判据；规范形态 `/overview`）：固定
 * 条目取其 route，项目面板取 `#/projects/<name>`；官方面板（plugins/schedules
 * 等，无 iframe）返回 undefined。
 */
function panelDefaultRoute(panelId: string): string | undefined {
  const fixed = FIXED_ENTRIES.find((entry) => entry.id === panelId)
  if (fixed !== undefined) return normalizeRoute(fixed.route)
  if (panelId.startsWith(PROJECT_PANEL_PREFIX)) {
    try {
      return normalizeRoute(projectRouteFor(decodeURIComponent(panelId.slice(PROJECT_PANEL_PREFIX.length))))
    } catch {
      return undefined // 非法百分号序列的手输 id：按无默认路由
    }
  }
  return undefined
}

/**
 * Client 插件体：注册固定条目与 main 面板，启动项目列表同步（含工作区自动
 * 对齐）与工作区行名称导航。slot 形状漂移（dsh 升级改名）时注册不生效、
 * 页面不崩（design Risks）。
 *
 * @returns 停止函数：撤名称导航拦截层、停同步循环并 dispose 全部项目 main
 * 面板（固定条目由 inject 工厂 disposer 随插件卸载注销）。
 */
export function apply(ctx: Context, options?: ClientPluginOptions): () => void {
  options = sanitizeClientOptions(options)
  const resolved = resolveBridgeConfig(options)
  const prefix = resolved.prefix

  // 宿主主题跟随（SPEC add-bridge-theme-channel）：接入点 MUST 先于固定条目
  // 注入与项目同步——projectEntrySink 的 src 在 registerProjectPanel 时即拼串
  // （非渲染惰性求值），晚装入会让首轮项目面板取到未初始化缓存（design D3）。
  // 宿主主题服务缺席/未就绪（旧版 dsh web / late provide）→ installThemeFollow
  // 运行时探测 + 1s 轮询等待；订阅面缺席/坏值终局降级：缓存 undefined（三
  // 挂载点注入档为空，输出与现状逐字符一致）、不订阅。
  // 服务闸（2026-11-26 真机实证）：ctx.theme / ctx.locale 属性访问只对
  // 「inject 声明过该服务的 fiber」放行（未声明恒抛 cannot get property …
  // without inject），而本插件静态 inject 不声明 theme/locale（fence 约束：
  // 静态声明宿主缺服务 = 激活永远 pending，见上方 inject 声明口径注释）→
  // 二者装配改经运行时 inject 子上下文（cc-import src/client/index.ts:241
  // 同款形态）：子 fiber 持声明，服务就绪后回调触发、属性访问过闸，早于任何
  // 槽位工厂/项目同步（微任务级，快于原 1s 轮询发现路径）；卸载随本插件
  // fiber 级联，返回的停止函数按对象插件 apply 约定作 disposer，ref 收口链
  // 保留（回调早于 dispose 到达时仍显式清理）。原轮询路径原样保留作兜底。
  const stopThemeFollowRef: { current: () => void } = { current: () => {} }
  const stopLocaleFollowRef: { current: () => void } = { current: () => {} }
  try {
    ;(ctx as unknown as ContextWithInject).inject(['theme'], (themeCtx) => {
      const stop = installThemeFollow(themeCtx as unknown as ThemeFollowContext)
      stopThemeFollowRef.current = stop
      return stop
    })
  } catch {
    // 桩 ctx（单测）无 logger：降级留痕须容忍缺席（真实宿主 ctx.logger 恒在）
    ctx.logger?.warn('fenix-dsh-dashboard-bridge: theme follow install rejected (theme follow degraded)')
  }

  // 宿主语言跟随（i18n 宿主跟随轮）：接入点与主题跟随同位同序（注册期
  // 拼串取缓存，MUST 先于固定条目注入与项目同步，design D3 同款纪律）。
  // 宿主语言 API 缺席（旧版 dsh web / dsh-client-locale 未装）→
  // installLocaleFollow 内部降级：缓存 undefined（三挂载点注入档为空，输出
  // 与现状逐字符一致）、不订阅。服务闸同上（运行时 inject 子上下文）。
  try {
    ;(ctx as unknown as ContextWithInject).inject(['locale'], (localeCtx) => {
      const stop = installLocaleFollow(localeCtx as unknown as LocaleFollowContext)
      stopLocaleFollowRef.current = stop
      return stop
    })
  } catch {
    ctx.logger?.warn('fenix-dsh-dashboard-bridge: locale follow install rejected (locale follow degraded)')
  }

  // 菜单语言即时刷新（i18n 宿主语言跟随轮）：固定条目 label 虽为渲染期实时
  // thunk，但宿主 syncPanels 只在注册变更/交互时重读——语言切换后需一次
  // 遮蔽重注册把「重读」立即触发。接入点紧随 installLocaleFollow（词典档
  // 喂入先于刷新回调，事件订阅序天然正确）。
  const stopMenuLocale = installMenuLocaleRefresher(ctx)

  // 固定侧栏条目（order 10–18，线性图标）；「Fenix 项目」总览入口在右侧
  // 边栏页签（m02220 语义纠正，见 rightTab.tsx），不在左侧 rail。
  ctx.slots.inject('sidebar.panellist', () => {
    const disposers = FIXED_ENTRIES.map((entry) => {
      // icon 工厂逐 entry 设防（2026-11-29 review d5ffada66456 同源风险，与
      // installMenuLocaleRefresher 同款口径）：单 entry 形状漂移只损失该条目
      // （失败 entry 落 no-op disposer，收口时自然跳过），异常不再沿 inject
      // 工厂外溢打断本槽其余固定条目注册。
      let icon: ReturnType<typeof fixedIconComponent>
      try {
        icon = fixedIconComponent(entry.id)
      } catch (error) {
        console.warn(
          `[fenix-dsh-dashboard-bridge] 固定条目 ${entry.id} icon 工厂失败，本轮跳过：${
            error instanceof Error ? error.message : String(error)
          }`,
        )
        return () => {}
      }
      return ctx.slots.register(
        {
          name: 'sidebar.panellist',
          id: entry.id,
          order: entry.order,
          // label 全量 thunk 化（i18n 宿主语言跟随轮）：求值期经 pluginT 取
          // 菜单词典当前档（宿主 resolveSlotLabel 每次 syncPanels 求值）；
          // 运维条目求值含告警计数 pill（原 2026-11-13 形态，词典文字）。
          // FIXED_ENTRIES.label 保持 zh 钉串（深链/order/文案契约不变）。
          label: fixedEntryLabelThunk(entry.id),
        },
        icon,
      )
    })
    return () => {
      for (const dispose of disposers) dispose()
    }
  })

  // URL 路由器（页面/会话切换同步 URL，urlRouter.ts；2026-12-14 用户需求）：
  // 须先于 main 面板注册装配——面板 src 经 router.srcRouteFor 取挂载路由
  // （URL 深链 / 后退前进恢复的面板内路由）。取代 deepLinkPanels（首层面板
  // 双向桥），会话视图与面板内路由一并进 hash。
  const router = installUrlRouter(ctx, { defaultRouteOf: panelDefaultRoute })

  // main keyed 插槽：与侧栏条目同 id 的 iframe 面板（深链直达）。每项目面板
  // `fenix-project-<name>` 由项目同步注册（名称导航目标，契约不变）。
  // 「Fenix 项目」总览入口在右侧边栏页签（registerFenixRightTab），不在 main。
  ctx.slots.inject('main', () => {
    const disposers = FIXED_ENTRIES.map((entry) =>
      ctx.slots.register({ name: 'main', key: entry.id }, () =>
        // 渲染期同步取主题/语言缓存（固定条目面板为渲染惰性求值，注入档恒为
        // 宿主最近档）；缓存 undefined（宿主 API 缺席）→ 无 theme/locale 段。
        // 面板内路由经路由器取（挂载期固定，宿主重渲染不改 src）。
        DashboardPanel({
          panelId: entry.id,
          router,
          src: buildPanelSrc(prefix, router.srcRouteFor(entry.id) ?? entry.route, currentThemeScheme(), currentLocaleScheme()),
        }),
      ),
    )
    return () => {
      for (const dispose of disposers) dispose()
    }
  })

  // 官方面板遮蔽重排 + boot 落点（深链优先）+ 工作区行名称导航
  // （2026-11-05 / 2026-11-09 用户指令，见各函数注释）。
  const stopReorder = reorderOfficialPanels(ctx)
  const stopBootSwitch = bootToNewSession(ctx, router)
  // 工作区行名称点击 = 回项目首页（projectHomeOpener 经路由器带首页路由；裸调
  // selectPanel 会被包装按地址栏推断成「深链保留」而停在 SPEC 详情）。
  const stopWorkspaceNav = installWorkspaceNav(ctx, { selectProject: projectHomeOpener(router) })
  // dashboard 内嵌页「新会话」按钮宿主半（2026-11-11 用户需求）：SPEC 列表/
  // 详情页 filters 槽位按钮（仅 embed 态渲染）postMessage → 本监听新建会话
  // （prompt 前缀预填），见 installDashboardSessionRequests 注释。
  const stopHostSessionRequests = installDashboardSessionRequests(ctx, prefix)

  // 项目数据同步：main keyed 面板差异注册 + 名称导航数据源整体替换 + 工作区
  // 自动对齐（60s 周期 + window focus 幂等同步）。对齐依赖（uiWorkspace/
  // workspaces 服务）在 ctx 上装配，服务缺席整段禁用（测试桩零动作零网络）。
  const sink = projectEntrySink(ctx, prefix, router)
  const stopSync = startProjectSync({
    fetchProjects: options?.fetchProjects ?? defaultFetchProjects(prefix),
    sink,
    intervalMs: options?.intervalMs ?? DEFAULT_POLL_INTERVAL_MS,
    timer: options?.timer,
    fetchProjectRows: defaultFetchProjectRows(prefix),
    workspaceItems: workspaceItemsFrom(ctx),
    createWorkspace: createWorkspaceFrom(ctx),
  })

  // 运维条目待裁决告警徽标（add-dsh-ops-alert-badge）：`GET <prefix>api/chain/count`
  // 60s + focus 轮询 → alertCountStore → 计数变更时 priority -10 遮蔽重注册
  // fenix-activities 条目（徽标渲染于图标 svg 内，见 panels.tsx）。
  const stopAlertBadge = installOpsAlertBadge(ctx, prefix, options)

  // 右侧边栏「Fenix 项目」页签（2026-11-11 用户需求 + m02220 语义纠正：
  // 「侧边栏」指对话界面右上角的面板列，非左侧菜单栏）：guide 菜单落项目
  // 总览，body iframe 承载 dashboard；服务缺席注册 no-op（rightTab.tsx）。
  const stopRightTab = registerFenixRightTab(ctx, prefix)

  // 文件右键「在 Fenix 项目中定位」（2026-11-11 用户需求）：resolve 期按
  // projectGroupStore 快照做路径前缀匹配（60s 同步滞后容忍——未同步到路径行
  // 时菜单项不出现，零污染）；命中后优先右侧边栏页签 openTab 深链
  // （createSidebarProjectOpener），sidebarRight 缺席回退 main 面板路径；
  // 服务缺失 registerFileContextMenu 内部降级 no-op。
  // 定位菜单图标（contextMenu.icon keyed slot，2026-11-11 用户需求：菜单项
  // 与原生项一致带图标）；服务缺失内部降级 no-op。
  const stopLocateIcon = registerLocateMenuIcon(ctx)
  const stopLocateMenu = registerFileContextMenu(
    ctx,
    {
      getProjectRows: () => projectGroupStore.getSnapshot().projectRows,
      openSidebarProjectTab: createSidebarProjectOpener(ctx),
      openProjectAt: sink.openProjectAt ?? (() => {}),
      selectProject: projectPanelSelector(ctx),
      iconKey: LOCATE_ICON_KEY,
    },
  )

  return () => {
    // 收口序防线：先停轮询与面板注销（sync/disposeAll 持有唯一活动 interval 与
    // slots 注册表）。若放在后面，任一前置 stop 在失效上下文里抛错会中断本
    // disposer，interval 逃逸成 zombie（每 60s 重抛 inactive context 刷屏）。
    // 逐段隔离（2026-12-02 review d1cf3bd6d5f9）：失效上下文中 ctx 代理调用恒抛
    // 'in inactive context'（projectSync 自愈闸同款匹配），直调链任一段抛错即
    // 中断其后全部收口——boot 轮询 250ms interval、window message/hashchange
    // 监听与 deepLink 包装尽数残留。每段 try/catch warn 留痕后继续下一段（收口
    // 自守写法同 installMenuLocaleRefresher），调用顺序不变。
    const guarded = (name: string, stop: () => void): void => {
      try {
        stop()
      } catch (error) {
        console.warn(
          `[fenix-dsh-dashboard-bridge] 收口段 ${name} 抛错已跳过：${
            error instanceof Error ? error.message : String(error)
          }`,
        )
      }
    }
    guarded('stopSync', stopSync)
    guarded('sink.disposeAll', () => sink.disposeAll())
    guarded('stopLocateIcon', stopLocateIcon)
    guarded('stopLocateMenu', stopLocateMenu)
    guarded('stopRightTab', stopRightTab)
    guarded('stopWorkspaceNav', stopWorkspaceNav)
    guarded('stopHostSessionRequests', stopHostSessionRequests)
    guarded('stopBootSwitch', stopBootSwitch)
    guarded('router.dispose', () => router.dispose())
    guarded('stopReorder', stopReorder)
    guarded('stopAlertBadge', stopAlertBadge)
    guarded('stopThemeFollow', () => stopThemeFollowRef.current()) // 面板注销后再退订 theme/change + 清缓存（收口序，防悬空广播）
    guarded('stopLocaleFollow', () => stopLocaleFollowRef.current()) // 同收口序：退订 locale/change + 清缓存（i18n 宿主跟随轮）
    guarded('stopMenuLocale', stopMenuLocale) // 收菜单遮蔽注册 + 退订（label thunk 实时求值兜底保留）
  }
}
