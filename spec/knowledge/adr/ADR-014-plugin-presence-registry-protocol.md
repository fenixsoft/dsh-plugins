# ADR-014：跨插件在场感知走 globalThis 登记表协议

date: 2026-12-21
status: accepted

## Context

chat-polish 设置分区承载寄居本插件命名空间的跨插件开关行（`sidebar-tabs`、`pinned-tabs-empty-bar`），此前恒显示：目标插件未安装或未加载时，开关对着一个不在场的插件，用户据此误判「插件没生效 / 没打包」，需要让联动 UI 按目标插件真实在场显隐。DSH 没有面向 client 插件的公开「已安装插件」查询服务（官方 plugin-manager 经内部远端取数，非公开 client Service）；备选的「消费方 import 目标插件模块探测」会引入硬依赖与加载序问题。

## Decision

跨插件在场感知采用自公告登记表协议：判据 = 目标插件 **client 半已加载**（而非「已安装」——已装未加载时对应开关同样无效，隐藏更准确）；登记表挂 globalThis 键 `__fenixPluginPresence`（`Set<string>`，元素为插件包名；挂 globalThis 因 HMR 换代下模块级单例每代各自一份、跨 bundle 不可见，同 dashboard-bridge `fiberLive.ts` 委托注册表范式），变更经 window `CustomEvent('fenix-plugin-presence')`（`detail: { name, loaded }`）通知消费方重渲染；协议以内联片段存在于各参与插件，不引入共享模块与构建步。公告时机按插件形态取点：注入型插件（pinned-tabs）锚定「注入生效」，装配型插件（sidebar-tabs）锚定「装配存活」并与启用门控解耦——门控禁用态仍公告，避免「关闭后无法再开启」死锁；撤销一律绑 dispose / 锚点失配路径。消费侧渲染期读登记表 + 订阅事件重渲染，取不到在场一律隐藏（fail-closed）。

## Consequences

- 协议常量（登记表键名 / 事件名）在全部参与插件处逐字一致，靠各自守卫测试钉常量串防漂移；内联重复是零构建约束下的设计内代价。
- 公告侧与消费侧须同版发布；旧版目标插件配新版消费方 → 联动项隐藏（fail-closed，比显示一个无效开关更贴近用户裁决，「找不到开关」风险由 README 注明与同版发布兜底）；新版目标插件配旧版消费方 → 旧行为照旧。
- HMR 换代瞬窗内消费侧联动项隐藏一帧后恢复，可接受；登记表为包名 Set，多实例并存时任一实例公告即在场、最后一个实例撤销才真正消失。
- 未来跨插件 UI 显隐类需求复用本协议与 FEATURES 行 `requires` 字段，不再各自探测存在性。
