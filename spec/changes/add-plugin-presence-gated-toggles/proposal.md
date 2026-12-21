## Why

chat-polish 设置页的第 7 / 8 行是「寄居」本插件命名空间的跨插件开关（`sidebar-tabs` = fenix-dsh-sidebar-tabs 注入总开关；`pinned-tabs-empty-bar` = fenix-dsh-pinned-tabs 空态栏开关），只要 chat-polish 在就恒显示。实证（2026-12-21）：dsh-plugins v0.1.12 首次携带 pinned-tabs，用户另一台机器更新后 pinned-tabs 未进 profile，设置页却出现「固定页签栏空态提示行」开关——开关对着一个不在场的插件，用户据此误判「插件没生效 / 没打包」。用户裁决（见 request.md）：要在 chat-polish 中设置一个机制，如果某个插件没有安装，它对应的设置项应当被自动隐藏。

## What Changes

- **跨插件在场协议**（新能力 `plugin-presence-protocol`）：目标插件的 client 半在注入生效后向 globalThis 登记表写入自身包名并派发 `fenix-plugin-presence` 事件；锚点失配零注入退出与 dispose 时撤销。登记表挂 globalThis（HMR 换代跨 bundle 可见，与 dashboard-bridge `fiberLive.ts` 委托注册表同范式），事件走 window（与现有 `fenix-pinned-tabs-empty-bar:enabled` 联动事件同通道）。协议内联在各插件（零构建插件无共享模块），不引入构建依赖。
- **fenix-dsh-pinned-tabs / fenix-dsh-sidebar-tabs 接入公告**：公告时机按插件形态取点——pinned-tabs 在必需锚点命中、舞台与 style 注入完成后公告在场，锚点失配零注入退出与 dispose 时撤销；sidebar-tabs 在 `apply` 装配入口即公告（判据 = client 半存活，与启用门控解耦——门控禁用态零注入轻常驻仍公告，联动行是重新启用的唯一入口），dispose（含 HMR 换代）时撤销，运行期 deactivate（门控事件关）不撤销。
- **chat-polish 联动行按在场显隐**：FEATURES 行新增可选 `requires: '<包名>'`（`sidebar-tabs` → `fenix-dsh-sidebar-tabs`，`pinned-tabs-empty-bar` → `fenix-dsh-pinned-tabs`）；设置分区按登记表过滤，订阅 `fenix-plugin-presence` 事件实时重渲染；隐藏行保留 localStorage 中的开关值（插件回来时原值复现），末行样式按过滤后列表判定。无 `requires` 的本插件自有功能行不受影响。
- 判据为「目标插件 **client 半已加载**」而非「已安装」：已装但没加载成功（版本门拒载 / 宿主清单停用 / pinned-tabs 锚点失配零注入退出）时开关同样无效，隐藏更准确；sidebar-tabs 自身功能开关（门控）为关时 client 半仍存活、行仍显示——该行正是重新启用的唯一入口，若按「未注入 = 不在场」隐藏将形成「关闭后无法再开启」死锁。且 DSH 没有面向 client 插件的公开「已安装插件」查询服务。

非目标：不引入共享 npm 包或构建步；不改 chat-polish 开关数据模型（localStorage 单键 JSON 不变）；不为「已安装但未加载」提供单独提示。

## Capabilities

### New Capabilities

- `plugin-presence-protocol`: 跨插件「client 半在场」登记表与事件协议——键名、事件名、公告/撤销时机、读取接口，以及 pinned-tabs / sidebar-tabs 两处接入。

### Modified Capabilities

- `chat-polish-feature-toggles`（活跃快照 `spec/changes/add-chat-polish-settings-toggles/specs/chat-polish-feature-toggles/spec.md`）：新增「联动开关按目标插件在场显隐」要求（行级 `requires`、过滤与实时重渲染、隐藏行保值、末行样式口径）。
- `sidebar-tabs`（活跃快照 `spec/changes/add-sidebar-tabs-toggle/specs/sidebar-tabs/spec.md`）：该快照「设置总开关行（UI调整分组）」需求中「未安装或在宿主清单中停用时，该行仍渲染且不报错（……不做存在性探测）」条款与「sidebar-tabs 缺席降级」场景，被本变更为按 client 半在场显隐的口径取代——详见本变更 `specs/sidebar-tabs/spec.md` delta。

## Impact

- `fenix-dsh-pinned-tabs/client.js`（公告接入）、`fenix-dsh-sidebar-tabs/client.js`（公告接入）、`fenix-dsh-chat-polish/client.js`（`requires` + 过滤 + 订阅重渲染）。
- 测试：chat-polish `tests/client.test.mjs` 增源码钉；pinned-tabs / sidebar-tabs 各新增零依赖 node:test 源码契约测试。
- README：三插件 README.zh.md 的「跨插件联动契约」节同步。
- 兼容：公告侧与消费侧同版发布（v0.1.13），旧版目标插件（无公告）配新版 chat-polish 时联动行隐藏——可接受，见 design D5。

## Docs Impact

```yaml
impacted_docs: []
knowledge_pages: []
no_impact: "dsh-plugins 的 docs/help 为各插件安装/人工验证指南，不涉及 chat-polish 设置行与跨插件联动契约；本变更的用户面说明随三插件目录内 README.zh.md 交付（见 Deliverables）。"
```
