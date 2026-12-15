# ADR-013：多视图常驻走同源自嵌 iframe 与嵌入模式契约

date: 2026-12-15
status: accepted

## Context

dsh web 官方 MainPanel 的 keyed 插槽一次只渲染一个条目（entryKey = panelId ?? 'conversation'）：会话↔功能切换卸载重建，会话↔会话切换整段重渲染并丢滚动位置；官方会话视图绑定全局唯一的「当前会话」（根作用域 SessionProvider），同一 React 根内无法为 N 个会话渲染 N 个独立视图；客户端无 URL 路由。React 级多容器挂载不可行（强行介入 keyed 插槽渲染属宿主内部行为，升级即碎），「单挂载 + 状态快照恢复」不满足常驻不销毁。DSH 实践不建议「Host 出 HTML 页嵌 iframe」的理由是主题 token / 亮暗 / locale 不随宿主——该理由对嵌入外部页成立（ADR-011 需显式主题契约），对嵌入 dsh web 自身不成立：各实例读同一份宿主设置。

## Decision

凡需要多个 dsh 视图并存常驻（切换零重载、关闭才销毁）的能力，机制固定为：每视图一个同源 iframe 嵌入 dsh web 自身，全部常驻于注入官方主内容列的舞台容器，切换只做 display 级显隐。嵌入实例遵守嵌入模式契约：以 `window.top !== window` 判定嵌入态（即便 hash 缺失也不得再渲染宿主 UI，防嵌套递归）；目标经 URL hash 传递（同源、不进服务端日志）；导航走官方入口（会话 `uiWorkspace.openSession`、面板 `ctx.layout.selectPanel` 且等注册表含键）；隐藏 chrome = `toggleSidebar` 收起 + 以 `!important` 归零官方 frame 内联 `grid-template-columns` 首轨并隐藏侧栏列（归零失败降级仅收起、保留 56px 窄轨）；嵌入实例不得读写外层窗口 DOM。自嵌实例主题与 locale 原生跟随宿主，不适用 ADR-011 的跨仓主题契约。

## Consequences

- 每个常驻视图是一个完整 dsh web 客户端实例：内存与独立连接随视图数线性增长，由用户固定行为自控；休眠 / 回收 / 跨窗口同步属后续独立事项，不在本机制内隐含。
- 切换零重载，滚动 / 输入草稿 / 后台流式输出全保留；关闭 = iframe 从 DOM 移除即销毁，无确认。
- 嵌入实例内覆盖官方内联样式被限定在首轨归零一点；官方 frame 内联被 React 重写时须经 style 观察器重算，右栏开合才能自适应。
- 嵌入实例启动时官方自动恢复上次选中会话，与目标切换存在视图引用释放竞争：打开前须以自有引用等启动恢复会话的 body 就绪（或超时降级直开 + warn）。
- 舞台容器是官方无座席区域的命令式 DOM 注入（ADR-008 纪律），宿主 UI 部分仍应优先占官方插槽；`shell.bottom` 为 single 插槽，被抢先则按注册顺序取胜者。
