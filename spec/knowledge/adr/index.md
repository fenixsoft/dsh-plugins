# ADR 索引

| 编号 | 状态 | 摘要 |
| --- | --- | --- |
| [ADR-001](ADR-001-plugin-single-package-dual-half.md) | accepted | dsh 插件采用单包双半结构，Host 半与 Client 半同包交付 |
| [ADR-002](ADR-002-write-side-in-client-half.md) | accepted | 写入权集中在 client 半走官方写入路径，Host 半零写权限 |
| [ADR-003](ADR-003-node-builtin-deps-first.md) | accepted | 插件依赖优先 Node 内置模块，避免新增原生依赖 |
| [ADR-004](ADR-004-client-bundle-prebuilt-dual-entry.md) | superseded | client 半统一 tsdown 双入口构建，产物预构建交付（已被 ADR-007 分型裁定取代） |
| [ADR-005](ADR-005-llm-stream-timeout-hard-decoupling.md) | accepted | LLM 流式调用超时必须 Promise.race 硬解耦，不依赖底层流闭合 |
| [ADR-006](ADR-006-plugin-verify-isolated-profile.md) | accepted | 插件真机验证走隔离 profile，live 实例只读、刷新为文档化人工步骤 |
| [ADR-007](ADR-007-plugin-build-form-typed-by-client-half.md) | accepted | 插件构建形态按 client 半性质分型：展示层注入零构建、含 Host 业务逻辑插件 tsdown 构建 |
| [ADR-008](ADR-008-web-ui-injection-dom-discipline.md) | accepted | dsh web 展示层注入纪律：CSS-modules 键名锚定、display 级重组禁 reparent、失配零注入退出 |
| [ADR-009](ADR-009-plugin-toggles-client-self-contained.md) | accepted | 插件功能开关 client 半自持（localStorage 单键 pub/sub store），插槽注册常驻、组件内部分流 |
| [ADR-010](ADR-010-cross-plugin-toggle-linkage-contract.md) | accepted | 跨插件功能开关联动：设置端持有 localStorage 真相源 + window CustomEvent 通知，受控插件只读缺省启用、可逆挂载/卸载零残留 |
| [ADR-011](ADR-011-cross-repo-theme-follow-contract.md) | accepted | 跨帧主题跟随走双仓显式契约（URL 初始参数 + postMessage 广播，Fenix Harness 侧钉死、桥接侧镜像），禁宿主 DOM 直读 |
| [ADR-012](ADR-012-official-subtree-presentation-level-reorder.md) | accepted | dsh web 官方子树视觉重排走呈现属性级干预：内联 CSS order 重排零 reparent、React 未管理属性补挂自愈重贴、容器级事件委托 |
| [ADR-013](ADR-013-same-origin-iframe-resident-views.md) | accepted | 多视图常驻走同源自嵌 iframe（dsh web 嵌自身）+ 嵌入模式契约（top 判定、hash 指定目标、官方 API 导航、首轨归零降级），自嵌实例主题原生不适用 ADR-011 |
| [ADR-014](ADR-014-plugin-presence-registry-protocol.md) | accepted | 跨插件在场感知走 globalThis 登记表协议：判据取 client 半已加载、自公告 Set + window 事件、公告时机按插件形态取点、消费侧 fail-closed |
| [ADR-015](ADR-015-host-layout-mutation-via-store-actions.md) | accepted | 客户端插件变更宿主布局状态必须经 React fiber 取宿主既有 store 动作（BoundActions）下发，禁直写宿主 localStorage 布局键 |
| [ADR-016](ADR-016-host-plugin-message-via-controller-admission.md) | accepted | 宿主插件编程注入会话用户消息必须走控制器 prompt 同款准入通道（agents 服务 + createUserMessage + agent.followup），禁自建 RPC 旁路、禁改控制器 |
