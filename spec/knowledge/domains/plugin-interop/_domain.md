# plugin-interop
> 最后更新：2026-12-21 17:32 UTC+8

本仓 dsh 插件之间的跨包协作契约能力域：插件间不共享模块、零构建依赖的松耦合协作机制——client 半在场感知、设置联动行按目标插件真实在场显隐等。

## 能力页

| 能力页 | 简介 | 更新时间 |
| --- | --- | --- |
| [plugin-presence-protocol](plugin-presence-protocol.md) | 跨插件「client 半在场」登记表与事件协议：globalThis `__fenixPluginPresence` + window `fenix-plugin-presence` 事件、公告时机按插件形态取点（注入生效 / 装配存活）、消费侧订阅重渲染、缺席或旧版 fail-closed | 2026-12-21 17:32 |
