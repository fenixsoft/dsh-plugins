## Context

chat-polish（零构建单文件 `client.js` IIFE）设置分区 `PolishSection` 以静态 `FEATURES` 数组渲染开关行，经 `useToggles()`（`useSyncExternalStore` 直连 store）取值；第 7 / 8 行是跨插件寄居行（add-chat-polish-settings-toggles design D1：featureId 寄居本插件命名空间，本插件无对应 CSS 分块），变更后向 window 派发 `fenix-sidebar-tabs:*` / `fenix-pinned-tabs-empty-bar:enabled` 事件由目标插件消费。`PolishSection` 已有 `useAuthSlotVersion()` 这一「订阅外部版本号强制重渲染」的先例。

目标插件形态：pinned-tabs / sidebar-tabs 均为零构建单文件 client.js，各自有「锚点签名 → 探测 → 失配零注入退出」纪律（pinned-tabs 有 `anchorStore` pub/sub 驱动页签栏组件渲染空 / 正常）。dashboard-bridge `fiberLive.ts` 已验证 globalThis 登记表对 HMR 换代的必要性（模块级单例每代各自一份、跨 bundle 不可见）。

DSH 侧没有面向 client 插件的公开「已安装插件」查询：官方 plugin-manager UI 经内部 `createPluginReferenceSource` 远端取数，不是公开 client Service（client Service 目录仅 layout / locale / sessions / slots / theme / timer / uiWorkspace / workspaces）。

## Goals / Non-Goals

**Goals:**
- 目标插件 client 半不在场时，其对应开行在设置页消失；在场时恢复显示，期间实时（无需刷新）。
- 跨插件零硬依赖：无共享模块、无构建步；任何一侧缺席/旧版都不抛异常。
- 隐藏行的开关值不丢。

**Non-Goals:**
- 不区分「已安装未加载」与「未安装」的提示文案。
- 不改 toggleStore / localStorage 单键数据模型。
- 不为其它插件提供通用「设置项注册」框架——只服务现有两行，`requires` 字段可被未来行复用。

## Decisions

### D1 判据 = 「client 半已加载」，用登记表而非查询安装清单

备选 ① 经 plugin-manager 远端查「已安装」——否决：非公开 API、耦合官方 UI 内部实现、且「已装未加载」时开关同样无效。
备选 ② chat-polish 直接 import 目标插件 client 模块探测——否决：引入硬依赖与加载序问题。
登记表方案：目标插件自己最清楚自己是否真的在工作，由它公告。公告判据按插件形态取点：pinned-tabs 锚定「注入生效」（锚点命中、组件已注入）；sidebar-tabs 锚定「装配存活」——其启用门控关闭态若不公告，联动行会随功能关闭而消失，而该行是重新启用的唯一入口，形成「关闭后无法再开启」死锁，故门控禁用态仍公告，判据退为「client 半存活」并与门控语义解耦。

### D2 协议形状：globalThis `__fenixPluginPresence`（`Set<string>`，元素为插件包名）+ window `CustomEvent('fenix-plugin-presence')`，`detail: { name, loaded: boolean }`

登记表挂 globalThis 的理由同 fiberLive（HMR 换代可见）；事件用于消费侧实时重渲染（登记表本身不可订阅）。两侧各内联约 6 行（零构建插件无共享模块，重复是设计内的代价），读取接口：`globalThis.__fenixPluginPresence?.has(name) === true`。

### D3 公告时机按插件形态取点：pinned-tabs 绑「注入生效」，sidebar-tabs 绑「装配存活」；撤销绑 dispose

pinned-tabs：公告点在 `maintain` 的 stageOk 分支**注入调用完成之后**（`ensureShellStyle` / `ensureStage` / `applyActiveState` 之后）——`anchorStore.set(true)` 先于注入发生，MUST NOT 在订阅回调内抢在注入前公告；转 `false` 或 dispose 时撤销。sidebar-tabs：`apply` 装配入口即公告一次（先于 `if (enabled) activate()` 门控分支）——门控禁用态为零注入轻常驻（仅留联动监听器），此时 MUST 仍公告：联动行是重新启用的唯一入口，禁用态不公告将死锁；`apply` 返回的 dispose（或 `ctx.effect` 清理）中撤销；运行期 `deactivate()`（门控事件关）不撤销——行须保持可见以支持再次启用。失配零注入退出路径（仅 pinned-tabs，此时开关对用户无意义）MUST NOT 公告。公告/撤销随各自既有生命周期收敛钩子（`ctx.effect` / apply 返回 dispose），保证 HMR 换代与插件停用自动收敛。

### D4 chat-polish 过滤点在 `FEATURES` 渲染处，订阅用 `usePluginPresenceVersion()` 镜像 `useAuthSlotVersion`

`FEATURES` 行新增可选 `requires`；`PolishSection` 渲染前 `visibleFeatures = FEATURES.filter(f => !f.requires || isPluginLoaded(f.requires))`，末行样式（`index === length - 1`）按 `visibleFeatures` 判定。隐藏行不写 store、不清值；插件回来时 `useToggles()` 原值复现。过滤在 render 期做而非改 `FEATURES` 常量——常量被 toggleStore 初始化与 FEATURE_IDS 校验复用，改它会误伤「隐藏行保值」。

### D5 两侧同版发布；单侧旧版的行为明确且可接受

公告侧（pinned-tabs / sidebar-tabs）与消费侧（chat-polish）在同一 release（v0.1.13）落地。旧版目标插件（无公告）+ 新版 chat-polish → 联动行隐藏（判据取不到在场即隐藏，fail-closed）——比「显示一个无效开关」更贴近用户裁决。新版目标插件 + 旧版 chat-polish → 行恒显示（旧行为），无异常。

### D6 测试口径：零构建插件用源码契约钉，纯函数可直测的直测

chat-polish：`isPluginLoaded` / 过滤逻辑若可写成模块级纯函数则 `tests/client.test.mjs` 直测（registry 桩：设/不设/撤销三态），并源码钉 `requires` 两行与订阅点；pinned-tabs / sidebar-tabs：各新增 `tests/presence.test.mjs`（node:test，零依赖）源码钉——公告在注入生效之后、`ctx.effect` 内、撤销在 dispose/失配路径、事件名与登记表键名常量。协议常量（键名 / 事件名）三处 MUST 逐字一致，测试各自钉自己的常量串。

## Risks / Trade-offs

- [三处内联协议常量漂移（键名/事件名写错一处）] → 各插件测试钉常量串；README「跨插件联动契约」节列明两常量。
- [HMR 换代瞬窗：旧半撤销后新半尚未公告] → 消费侧按事件重渲染，瞬窗内行隐藏一帧后恢复；可接受。
- [多实例（同插件多 client 半并存）] → 登记表为包名 Set，任一实例公告即在場；最后一个实例撤销才真正消失——实现用引用计数或「撤销仅当无其它存活实例」需在 pinned-tabs HMR 路径核实；若复杂度过高，允许「撤销 = 删除」并在 Risks 记录（HMR 瞬窗同上）。
- [旧版目标插件配新 chat-polish 行隐藏，用户找不到开关] → 两侧同版发布；README 注明。

## Migration Plan

无配置迁移。发布后设置页可能少一行（目标插件不在场），属预期。

## Open Questions

无。
