# 设计：fix-pinned-tabs-popup-and-session-race（修复固定页签弹层可点性与会话打开竞争）

## Context

- **来源**：add-pinned-tabs-bar 真机验证（隔离 profile，dsh 0.2.2-rc.5，2026-12-15 四轮）收口时延后的 4 项，证据在 `.fenix/verify-progress/add-pinned-tabs-bar/report.json`（03:58 报告：29 过 / 4 败）：
  1. `ptb-tab-contextmenu-close-others-right`：`.fdx-ptb-menu-item:has-text("关闭右侧全部")` 已解析到 `<button role="menuitem" class="fdx-ptb-menu-item">`，但 Playwright 5s 内反复「waiting for element to be visible, enabled and stable」直至超时——元素在场、不可操作。
  2. `ptb-overflow-shrink-and-dropdown`：`.fdx-ptb-list-item:has-text("插件")` 已解析到 `<button role="option" class="fdx-ptb-list-item">`，同一症状。两者同形态（插件自绘弹层 + 条目渲染成功 + 几何不稳定或瞬时关闭），疑似同根因。
  3. `ptb-drag-session-row-to-bar`：功能断言通过，但 `no_console_error` 失败——`[error] Sidebar Session opening failed: Error: Session reference "session-…" is released at ClientSessionReference.release`。时序上拖放落点为页签栏 → 插件固定并让嵌入 iframe `openSession(该会话)`，同时官方会话行自带的 drop 处理也在打开同一会话 → 其中一方持有的 `ClientSessionReference` 被释放后另一方继续使用。
  4. `ptb-dark-theme-follow`：场景在 `[class*="mainPanel"]` 内找「深色」切换主题，但有活动页签时主面板按 SPEC `display:none`，永不可见——场景与 SPEC 冲突；验证 DSL 无 JS 执行动作，无法在原场景集内修正。
- **约束**：ADR-008（display 级、禁 reparent、失配零注入）、ADR-009（开关自持）、ADR-012（容器级事件委托）；plugin-rollout 隔离 profile 验收口径；仓库根无 DESIGN.md（同 add-pinned-tabs-bar）。
- **实现现状**（主树 `fenix-dsh-pinned-tabs/client.js`）：页签右键菜单与 ▾ 列表为插件自绘弹层（`fdx-ptb-menu*` / `fdx-ptb-list-item`），经 document 级监听关闭；拖放由 document 捕获阶段 `dragstart` + 页签栏 `dragover/drop` 处理，不干预官方行的 drop 处理。

## Goals / Non-Goals

**Goals:**
- 两处弹层（页签右键菜单、▾ 全部页签列表）条目渲染后立即可被真实指针点击，且不无故自行关闭。
- 拖拽会话行到页签栏零官方会话打开错误，官方会话树重排语义在落点为树内时不变。
- 主题跟随有可执行的验收场景并真机走查通过，写入 README。

**Non-Goals:**
- 不改 `pinned-tabs` 既有语义（页签形态、固定方式、常驻/销毁、共存分流）。
- 不为弹层引入官方 context-menu 服务替换自绘菜单（页签栏是插件自有元素，自绘合理）。
- 不处理 add-pinned-tabs-bar 已通过的 29 个场景之外的任何新需求。

## Decisions

### D1：先复现定根因，再对症修（任务顺序锁定）
- 两个弹层症状一致，候选根因三类：(a) 条目或容器存在持续 CSS 动画（如脉冲 / 渐变循环）致几何永不稳定；(b) 打开即被 document 级「点击外部关闭」逻辑或官方 context-menu 系统的全局关闭误关（打开事件本身冒泡到关闭监听）；(c) 被舞台 iframe 或 `shell.bottom` 兄弟层遮挡（z-index / 层叠上下文）。
- 隔离 profile 用 Playwright 复现：对条目连续采样 `getBoundingClientRect`（判定 a）、监听 `pointerdown` 时序（判定 b）、`elementFromPoint` 命中测试（判定 c）。根因写入 README 后再改代码，避免盲修。

### D2：弹层关闭纪律与几何稳定
- 不论根因为何，修复后统一满足：弹层打开动画只允许一次性 ≤150ms 的透明度过渡、不得循环；「点击外部关闭」监听须跳过打开该弹层的同一事件（`stopPropagation` 于打开事件或以时间戳 / 事件标识去重）；弹层 `z-index` 高于舞台与 `shell.bottom` 行且不在被裁剪的层叠上下文内。
- 备选「改用官方 contextMenus 服务」：页签栏不是官方注册的 context-menu 目标种类（ContextMenuTargetMap 无「插件页签」），需自造目标种类，超出范围——弃。

### D3：拖放落点语义不外溢（二选一，以实证为准）
- 路径 A（优先）：页签栏 `drop` 处理时对事件 `preventDefault()` + `stopPropagation()`，并在捕获阶段拦截官方行 drop 处理对「落点为页签栏」的响应（官方行的 drop 监听若在行 / 树容器上，捕获阶段于 document 拦截即可阻止其打开语义；树内重排不受影响，因为落点不在页签栏时不拦截）。
- 路径 B（兜底）：若官方打开语义无法干净拦截，则嵌入实例的 `openSession` 延迟到顶层当前会话引用稳定后再执行（监听官方目录 `retainedBy.mainView` 变化或以条件轮询等待引用非 released），从根上消除竞争。
- 两条路径均不触碰官方会话树的拖拽排序实现（ADR-008 纪律：只拦截落点为页签栏的事件，不改官方 DOM）。

### D4：主题跟随验收路径改为可执行形态
- 在页签栏可见态（有页签）或空态提示行下，经官方主题入口或 `body[data-ds-dark-theme]` 属性探针切换亮暗，断言页签栏计算样式等于官方 token 对应取值；不再依赖主面板内的设置页。

### D5：零构建形态不变（ADR-007）
- 仅改 `client.js` 与 README，无新增依赖与构建。

## Risks / Trade-offs

- [弹层根因在 (b)——与官方 context-menu 全局关闭相关] → 拦截范围限定在插件自有弹层的事件路径，不影响官方菜单；回归覆盖官方会话行右键菜单照常可用。
- [拖放路径 A 的捕获拦截误伤官方树内重排] → 拦截条件严格绑定「落点在页签栏内」（`Element.contains` 判定），树内 drop 不进入拦截分支；回归覆盖 `ptb-drag-session-row-to-bar` 与 sidebar-menu-order 共装场景。
- [验证 DSL 无 JS 动作，主题场景仍可能受官方入口 hover 显隐影响] → 优先用 `body[data-ds-dark-theme]` 属性探针路径（引擎 `seed`/`wait` 可组合），并在 README 写明可复现步骤。
- [预算]：本 SPEC 范围限定 4 项，fast-track 单 Agent 完成；验证走隔离 profile，不触碰 live。

## Migration Plan

- 无迁移：merge-back 后按 plugin-rollout 口径重启 live dsh web 即生效（纯 client.js 改动在 live 的 symlink 形态下重载页面即载入，无需重启）。
- 回滚：`git revert` 本 SPEC 提交。

## Open Questions

- 弹层根因三类中具体为哪一类（任务 1.1 实证后钉入 README）。
- 拖放竞争采用路径 A 还是 B（任务 1.3 实证后决定，README 记录依据）。
