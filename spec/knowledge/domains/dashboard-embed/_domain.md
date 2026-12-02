# dashboard-embed
> 最后更新：2026-12-02 10:27 UTC+8

fenix dashboard 嵌入 dsh web 的桥接能力域：fenix-dsh-dashboard-bridge 以同源反代 + hash 深链把 dashboard 装进宿主页面，并维护宿主↔iframe 的跨帧通道契约（初始参数注入与实时广播）。

## 能力页

| 能力页 | 简介 | 更新时间 |
| --- | --- | --- |
| [bridge-theme-channel](bridge-theme-channel.md) | 宿主侧主题跟随：URL 初始 `theme` 参数注入、theme/change postMessage 实时广播、面板窗口注册表生命周期与宿主 API 缺席降级 | 2026-12-02 10:27 |
