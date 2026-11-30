# ADR-010：跨插件功能开关联动 = 设置端持有状态真相源 + window CustomEvent 通知

date: 2026-11-30
status: accepted

## Context

展示层插件的用户级总开关集中在 fenix-dsh-chat-polish 的设置分区，而受控行为散落在其他插件：fenix-dsh-sidebar-tabs 需要一个注入总开关；更早已有 fenix-dsh-auth 经私有嵌入槽向 chat-polish 面板嵌入「快捷登录」组的跨插件协作先例。跨插件开关需要一个状态契约：状态真相源放谁家、变更如何通知、受控插件在设置端缺席时如何降级。备选方案：受控插件自持独立键（制造第二状态键，设置端停用后键陈旧、面板显示态与生效态背离）；受控插件经私有嵌入槽自行嵌开关行（新增私槽契约 + 受控插件增设设置 UI 半，单个开关行不值得改动面翻倍）。

## Decision

开关状态真相源归设置端插件（fenix-dsh-chat-polish）既有 localStorage 单键 `fenix-chat-polish.toggles`（featureId 白名单内，只记非默认项），受控插件同仓只读同键、严格判定禁用值（`=== false`），读取全路径 try/catch 容错、键缺失/损坏/存储异常一律按启用——不构成对设置端的反向硬依赖。变更通知走 `window` CustomEvent（实例：`fenix-sidebar-tabs:enabled`，detail `{ enabled: boolean }`），由设置端 toggleStore 在状态落盘后同步派发；事件名字面量在两插件各自定义为模块常量并注释互指，设置端单测断言事件名与 detail 形态。受控插件禁用态装配期早退零注入，运行期经与冷启动同源的 activate/deactivate 状态机即时挂载/卸载，卸载 teardown 与宿主 dispose 全清路径同源、零残留。

## Consequences

受控插件须容忍设置端存储格式演进（只读已知 featureId，JSON 契约由 chat-polish 能力页固化）；事件名字面量漂移风险以双端常量互指注释 + 设置端单测断言缓解；联动为单窗口内生效，跨标签页不同步（接受，刷新后自然一致）；开关行的 featureId 语义寄居设置端命名空间，受控插件不自持设置 UI、不做存在性探测（设置端缺席时开关行为预期降级）。后续同类跨插件开关联动按本契约选型，不再自建第二状态键或私槽嵌入行。
