# 跨插件在场协议
<!-- knowledge: capability=plugin-presence-protocol rev=1
     sources=spec/changes/add-plugin-presence-gated-toggles -->

跨插件「client 半在场」感知机制：目标插件向全局登记表公告自身是否真的在工作并派发变更事件，消费方（如 chat-polish 设置分区）据此把跨插件联动 UI 按目标插件真实在场显隐。判据刻意取「client 半已加载」而非「已安装」——已装但没加载成功（版本门拒载 / 宿主清单停用 / 锚点失配零注入退出）时对应开关同样无效，隐藏更准确；DSH 也没有面向 client 插件的公开「已安装」查询服务。

## 规则

### 登记表与事件

- 唯一登记表 = globalThis 键 `__fenixPluginPresence`，值为 `Set<string>`、元素为插件包名；变更通知 = window `CustomEvent('fenix-plugin-presence')`，`detail: { name: <插件包名>, loaded: boolean }`。
- 读取接口固定为 `globalThis.__fenixPluginPresence?.has(name) === true`；登记表缺失、非 Set、`has` 不可调用或被第三方改写时，读取任意包名一律得 `false` 且不抛异常。
- 协议以内联片段存在于各参与插件：无共享模块、无构建步；登记表键名与事件名在全部参与处 MUST 逐字一致，靠各自守卫测试钉常量串防漂移。
- 任一参与插件缺席、为旧版（无协议）或自身抛错时，其它参与插件 MUST NOT 受影响。

### 公告时机（按插件形态取点）

- fenix-dsh-pinned-tabs 锚定「注入生效」：必需锚点全部命中且舞台与 style 注入完成后才公告（公告点在注入调用之后，不得在锚点转 OK 与注入之间抢跑）；锚点失配零注入退出路径不公告；已公告后锚点转失配或插件 dispose（含 HMR 换代）时撤销。
- fenix-dsh-sidebar-tabs 锚定「装配存活」：`apply` 装配入口即公告，判据 = client 半存活，与启用门控解耦——门控禁用态（零注入轻常驻）仍公告（联动行是重新启用的唯一入口，禁用态不公告会形成「关闭后无法再开启」死锁）；运行期 deactivate（门控事件关）不撤销；dispose（含 HMR 换代）时撤销。
- 公告与撤销随各插件既有生命周期收敛钩子（`ctx.effect` 或 apply 返回的 dispose）收敛，保证 HMR 换代与插件停用自动收敛。
- 公告方 MUST NOT 依赖 chat-polish 或任何消费侧存在。

### 消费侧订阅

- 消费方在渲染期读登记表判定显隐，并订阅 `fenix-plugin-presence` 事件触发重渲染（登记表本身不可订阅）；订阅 MUST 可释放（随 dispose / HMR 换代收敛）。
- 登记表暂不可用按不在场处理（隐藏），不抛异常；目标插件为旧版（无公告）→ 同不在场（fail-closed）。

## 关键行为

- 公告侧与消费侧同版发布；单侧旧版行为明确：旧版目标插件配新版消费方 → 联动项隐藏（比显示一个无效开关更贴近用户裁决）；新版目标插件配旧版消费方 → 旧行为照旧，无异常。
- HMR 换代瞬窗（旧半撤销后新半尚未公告）内消费侧联动项隐藏一帧后恢复，属可接受代价。
- 多实例语义：登记表为包名 Set，任一实例公告即在场，最后一个实例撤销才真正消失。

## 代码锚点

- 公告侧内联片段：`fenix-dsh-pinned-tabs/client.js`、`fenix-dsh-sidebar-tabs/client.js`（各自 `PRESENCE_KEY` / `PRESENCE_EVENT` 常量与公告 / 撤销调用）。
- 消费侧：`fenix-dsh-chat-polish/client.js`（`PLUGIN_PRESENCE_KEY` / `PLUGIN_PRESENCE_EVENT` 常量、`isPluginLoaded` 读取接口、`usePluginPresenceVersion` 事件订阅强制重渲染、`visibleFeatures` 渲染期过滤）。
- 守卫测试：`fenix-dsh-pinned-tabs/tests/presence.test.mjs`、`fenix-dsh-sidebar-tabs/tests/presence.test.mjs`（node:test 零依赖源码契约，各钉自己侧的常量串与公告 / 撤销位置）、`fenix-dsh-chat-polish/tests/client.test.mjs`（requires 行、过滤与订阅源码钉）。
- 契约文档：三插件各自 `README.zh.md` 的「跨插件联动契约」节（列明登记表键名与事件名）。

## 溯源

- 2026-12-21 add-plugin-presence-gated-toggles（spec/changes/add-plugin-presence-gated-toggles/）— 新建本页：登记表与事件协议（键名 / 事件名 / 读取接口 / 容错）、pinned-tabs 与 sidebar-tabs 两处公告接入时机、消费侧订阅重渲染、旧版 fail-closed 口径。
