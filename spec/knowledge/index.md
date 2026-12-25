# 知识真相源
> 最后更新：2026-12-21 19:54 UTC+8

本目录蒸馏各归档 SPEC 中仍然成立的当前业务规则，按能力域组织；架构级裁定见 [adr/index.md](adr/index.md)。

## 能力域

| 编号 | 能力域 | 简介 | 能力数量 | 更新时间 |
| --- | --- | --- | --- | --- |
| 1 | [provider-import](domains/provider-import/_domain.md) | provider 接入与治理：cc-switch 清单导入 dsh web、provider 路由重试策略配置 | 2 | 2026-12-21 19:54 |
| 2 | [maintree-stray-wip](domains/maintree-stray-wip/_domain.md) | 主树散件 WIP 盘点信号的收编口径（源码禁 untrack、兄弟文件随收编、复发跟踪项第 4 度起零触碰+转人工、merge-back 碰撞解阻塞例外） | 1 | 2026-12-25 18:35 |
| 3 | [session-search](domains/session-search/_domain.md) | 在全部工作区的历史会话中按自然语言描述定位目标会话 | 1 | 2026-11-13 18:46 |
| 4 | [plugin-rollout](domains/plugin-rollout/_domain.md) | 把本仓 dsh 插件装入真实 dsh web 实例并在真机上完成验收的能力 | 1 | 2026-11-16 14:16 |
| 5 | [sidebar-navigation](domains/sidebar-navigation/_domain.md) | dsh web 侧栏内容组织与导航形态定制（功能/工作区分区切换、功能菜单拖动排序） | 2 | 2026-12-21 17:32 |
| 6 | [chat-surface](domains/chat-surface/_domain.md) | dsh web 对话主区（消息列、输入框、hero 工作区）形态定制与用户级开关治理的能力 | 1 | 2026-12-21 17:32 |
| 7 | [dashboard-embed](domains/dashboard-embed/_domain.md) | fenix dashboard 以 iframe 嵌入 dsh web 的桥接能力（面板挂载与宿主↔iframe 通道契约） | 1 | 2026-12-02 10:27 |
| 8 | [pinned-views](domains/pinned-views/_domain.md) | dsh web 视图驻留与浮窗形态：固定页签常驻零重载、右侧栏浮窗一键铺满与还原 | 2 | 2026-12-21 19:54 |
| 9 | [plugin-interop](domains/plugin-interop/_domain.md) | 本仓 dsh 插件间跨包协作契约（client 半在场感知、设置联动行按在场显隐） | 1 | 2026-12-21 17:32 |
| 10 | [session-resilience](domains/session-resilience/_domain.md) | dsh 长时会话韧性：进程重启后自动识别中断会话并发送合成续接消息恢复回合 | 1 | 2026-12-21 19:54 |
