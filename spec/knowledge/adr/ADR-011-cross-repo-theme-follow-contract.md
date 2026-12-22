# ADR-011：跨帧主题跟随走双仓显式契约

date: 2026-12-02
status: accepted

## Context

fenix dashboard 以 iframe 嵌入 dsh web（fenix-dsh-dashboard-bridge 同源反代 + hash 深链），嵌入页面需跟随宿主明暗主题。主题真相源在 dsh web 宿主（ctx.theme 快照 + theme/change 事件），展示端在 Fenix Harness 仓 iframe，两侧分属两仓、各自发版。备选机制：iframe 侧直读宿主 DOM 样式推断主题，或双仓显式消息契约。

## Decision

主题跟随走双仓显式契约，由 Fenix Harness 侧 SPEC 钉死、本仓桥接侧单向对齐镜像：初始档经 URL 参数注入（`&theme=dark|light`，位于 apiBase 之后、hash 之前），实时档经 host→iframe postMessage `{kind:'fenix-theme', theme:'dark'|'light'}`（targetOrigin 为宿主页面自身 origin）。否决宿主 DOM 直读方案。后续改动契约形状必须双侧 SPEC 同步演进，不允许单侧漂移。

## Consequences

- 两侧契约互为镜像、可各自独立测试；代价是契约形状变更需双仓协同（Fenix Harness 侧与 bridge 侧成对改 SPEC 与实现）。
- 消息 kind 用独立命名空间 `fenix-theme`，与既有 iframe→host 消息（新会话请求）方向相反、互不干扰。
- 宿主主题 API 缺席（旧版 dsh web）时契约整体降级为不注入不广播，向后兼容、无前置条件。
