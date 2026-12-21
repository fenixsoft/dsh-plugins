# ADR-015：客户端插件变更宿主布局状态必须走宿主既有 store 动作通道

date: 2026-12-21
status: accepted

## Context

dsh web 客户端插件有时需要变更宿主拥有的布局状态（浮窗矩形、页签位置等）。这类状态由宿主包的活体 React store 管理，且宿主公开 API 面很窄：例如右侧栏浮窗布局引擎 dockkit 内联在 `@deepseek-ai/dsh-client-ui-dockkit` 包的模块加载器里（无独立模块 id，无法 require），公开服务 `ctx.sidebarRight.float()` 对已浮动的 tab 是 no-op——不存在调整浮窗矩形的公开 API；布局持久化在宿主自有 localStorage 键（如 `dsh.sidebar-right.v1.<sessionId>`）。可走的路只有三条：直写宿主持久化键、fork/patch 宿主包、或找到宿主组件内部既有的动作通道。

## Decision

客户端插件需要变更宿主布局状态时：(1) MUST 经宿主组件既有 store 动作通道下发——从注入 DOM 沿 React fiber 有界上行找到携带 BoundActions 的 props（如 `resizeFloat`），对命中 props 严格校验形状后调用，使操作进入宿主既有的布局历史、持久化与钳制约束，行为与用户手动拖拽完全一致；(2) MUST NOT 直接改写宿主包的 localStorage 布局键（绕过活体 store，React 下一次提交即回弹，且破坏宿主校验纪律）；(3) 插件自有的持久化状态（如还原矩形）存插件自有键，不与宿主键混写；(4) fiber 上取不到目标动作时零注入退出（宁缺毋滥）。

## Consequences

布局变更天然复用宿主的撤销 / 持久化 / 边界钳制，插件不维护平行布局状态、无状态分裂；代价是依赖宿主包内部 BoundActions 形状这一非公开契约，dsh 升级形状漂移时功能静默消失（配合 ADR-008 的零注入退出与重钉指引恢复），每个走此通道的插件必须守卫测试钉动作形状并维护升级复核文档。
