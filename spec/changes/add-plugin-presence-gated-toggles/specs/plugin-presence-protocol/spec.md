## ADDED Requirements

### Requirement: 在场登记表与事件协议

跨插件「client 半在场」SHALL 以 globalThis 键 `__fenixPluginPresence`（值为 `Set<string>`，元素为插件包名）为唯一登记表，并以 window `CustomEvent('fenix-plugin-presence')`（`detail: { name: <插件包名>, loaded: boolean }`）为变更通知。读取接口 SHALL 为 `globalThis.__fenixPluginPresence?.has(name) === true`；登记表缺失、非 Set 或被第三方改写时读取 MUST 得 `false` 且不抛异常。协议以内联片段形式存在于各参与插件（无共享模块、无构建步），键名与事件名三处 MUST 逐字一致。任一参与插件缺席、旧版（无协议）或抛错时，其它参与插件 MUST NOT 受影响。

#### Scenario: 公告写入登记表并派发事件

- **WHEN** 某插件 client 半执行公告 `loaded: true`
- **THEN** `globalThis.__fenixPluginPresence` 含该插件包名，且 window 收到 `fenix-plugin-presence` 事件、`detail.name` 为该包名、`detail.loaded === true`

#### Scenario: 撤销移除并派发事件

- **WHEN** 该插件随后执行撤销 `loaded: false`
- **THEN** 登记表不再含该包名，window 收到 `fenix-plugin-presence` 事件且 `detail.loaded === false`

#### Scenario: 登记表缺失或损坏时读取安全

- **WHEN** `globalThis.__fenixPluginPresence` 为 `undefined`、非 `Set` 或 `has` 不可调用
- **THEN** 读取任意包名均得 `false`，不抛异常

### Requirement: 目标插件公告时机

fenix-dsh-pinned-tabs 与 fenix-dsh-sidebar-tabs 的 client 半 SHALL 公告在场，公告时机按插件形态取点。fenix-dsh-pinned-tabs SHALL 在「注入生效」时公告：必需锚点全部命中、舞台与 style 注入完成后（公告点 MUST 在注入调用之后，不得在锚点转 OK 与注入之间）；锚点失配零注入退出路径 MUST NOT 公告；已公告后锚点转失配或插件 dispose（含 HMR 换代）时 MUST 撤销。fenix-dsh-sidebar-tabs SHALL 在 `apply` 装配入口即公告（判据 = client 半存活，与启用门控解耦）：门控禁用态（零注入轻常驻）MUST 仍公告——联动行是重新启用的唯一入口，禁用态不公告将形成「关闭后无法再开启」死锁；运行期 deactivate（门控事件关）MUST NOT 撤销；dispose（含 HMR 换代）时 MUST 撤销。公告与撤销 MUST 随各插件既有生命周期收敛钩子（`ctx.effect` 或 apply 返回的 dispose）收敛。两插件 MUST NOT 依赖 chat-polish 或任何消费侧存在。

#### Scenario: pinned-tabs 锚点命中后公告

- **WHEN** pinned-tabs 的 `anchorStore` 转 `ok === true` 且舞台与 style 注入完成
- **THEN** 登记表含 `fenix-dsh-pinned-tabs`，事件 `loaded: true` 派发一次

#### Scenario: pinned-tabs 锚点失配不公告、转失配撤销

- **WHEN** 页签栏必需锚点（centerCol/mainPanel）任一未命中而零注入退出
- **THEN** 不派发 `loaded: true`；若此前已公告，则派发 `loaded: false` 并从登记表移除

#### Scenario: sidebar-tabs 装配即公告、dispose 撤销

- **WHEN** sidebar-tabs `apply` 装配完成（含门控禁用态零注入轻常驻）
- **THEN** 登记表含 `fenix-dsh-sidebar-tabs`；随后 dispose（含 HMR 换代）时移除并派发 `loaded: false`

#### Scenario: sidebar-tabs 门控禁用态仍公告（重开入口不死锁）

- **WHEN** sidebar-tabs 以启用门控 = 关（`fenix-chat-polish.toggles` 的 `sidebar-tabs` 项为 `false`）冷启动，零注入轻常驻
- **THEN** 仍公告在场（登记表含该包名、事件 `loaded: true`），chat-polish 联动行可见、可再次开启

### Requirement: 消费侧订阅重渲染

消费协议的插件 SHALL 在渲染期读取登记表判定显隐，并订阅 `fenix-plugin-presence` 事件触发重渲染；订阅 MUST 可释放（随 dispose / HMR 换代收敛）。登记表暂不可用时 MUST 按不在场处理（隐藏），MUST NOT 抛异常。

#### Scenario: 事件到达即时重渲染

- **WHEN** 消费侧已渲染且目标插件随后公告在场
- **THEN** 对应 UI 在不刷新页面的情况下出现；撤销后消失

#### Scenario: 订阅释放

- **WHEN** 消费侧 dispose
- **THEN** `fenix-plugin-presence` 监听器被移除，后续事件不再触发其重渲染
