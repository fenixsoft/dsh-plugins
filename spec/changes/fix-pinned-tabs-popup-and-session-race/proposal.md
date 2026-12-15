# 提案：修复固定页签弹层可点性与会话打开竞争（fix-pinned-tabs-popup-and-session-race）

## Why

add-pinned-tabs-bar 于 2026-12-15 以 29/33 通过态收口（用户裁决「接受现状收口」），其真机验证暴露的 3 个产品候选项与 1 个主题跟随覆盖缺口被透明延后到本 SPEC 承接：① 页签右键菜单项（`.fdx-ptb-menu-item`「关闭右侧全部」）与 ② ▾ 全部页签列表项（`.fdx-ptb-list-item`）均已渲染但 5s 内始终不可点（Playwright 判定不稳定/被关闭，两者同症状、疑似同根因）；③ 拖拽会话行到页签栏时控制台报官方 `Sidebar Session opening failed: Error: Session reference … is released`（官方侧栏与嵌入 iframe 同时打开同一会话的引用释放竞争）；④ `ptb-dark-theme-follow` 场景设计与 SPEC 冲突（活动页签时官方主面板按 SPEC 隐藏，场景却在主面板内找「深色」切换主题），主题跟随缺少可执行的验收场景。①② 直接影响「关闭右侧全部 / ▾ 列表直达」两个日常操作，③ 是控制台级错误信号，④ 是验收覆盖缺口——都该在插件进入日常使用前补齐。

## What Changes

- **弹层可点性修复**：页签右键菜单与 ▾ 全部页签列表的条目在渲染后 MUST 立即可被真实指针点击——隔离 profile 实证根因（持续动画导致几何不稳定 / 渲染后被全局 pointerdown 或官方 context-menu 关闭 / 定位遮挡三者之一）后对症修复，不改菜单项集合与语义。
- **拖拽固定的会话打开竞争修复**：拖拽会话行落点为页签栏时，MUST 不产生官方 `Session reference … is released` 控制台错误——实证竞争链路（官方行 drop 默认打开会话 vs 嵌入实例 `openSession`）后，以「落点为页签栏时不触发官方行的打开语义」或「嵌入实例导航串行化/延迟到引用可用」之一消除，落点在会话树内的官方重排语义不变。
- **主题跟随补验收场景**：给出可执行的暗/亮主题跟随验收路径（无活动页签的空态提示行 + 官方主题切换入口，或经官方设置页切换后断言页签栏 token 跟随），写入 README 验收小节并真机走查。
- 不改 SPEC `pinned-tabs` 的既有语义（页签形态、固定方式、常驻/销毁、共存分流均不变）；无数据迁移；不做设置开关。

## Capabilities

### New Capabilities

（无）

### Modified Capabilities

- `pinned-tabs`：对既有四条 Requirement 补强规范性约束与验收场景——「溢出、排序与全部页签列表」补「▾ 列表项渲染后立即可点」；「激活、关闭与销毁语义」补「页签右键菜单项渲染后立即可点」；「拖拽固定到页签栏」补「拖拽固定零官方会话打开错误、落点语义不外溢」；「主题与共装共存」补「主题跟随的可执行验收路径」。既有文字与场景全部保留（MODIFIED 块整体回填）。

## Impact

- **代码**：仅 `fenix-dsh-pinned-tabs/client.js`（弹层渲染/关闭时机、拖放落点处理、可能的动画与定位），不触碰官方 dsh 与仓内其他插件。
- **文档**：`fenix-dsh-pinned-tabs/README.zh.md`（根因实证记录、修复说明、新增验收场景与实测记录）。
- **验证**：plugin-rollout 口径隔离 profile 真机走查 4 个延后场景（原场景 ID 复用）+ 原 29 个通过场景中抽验核心 10 条回归；断言真实运行时实测值 + 条件轮询。
- **风险面**：弹层根因未实证前的修复可能偏移（先复现再修，任务顺序锁定）；拖放落点语义与 fenix-dsh-sidebar-menu-order 共用拖拽手势（落点分离纪律不变，回归覆盖）。

## Docs Impact

```yaml
impacted_docs: []        # docs/help/ 下无受影响页：修复说明与新增验收场景落插件 README（Deliverables modify）
knowledge_pages: []      # pinned-tabs 能力页尚未由框架蒸馏产出（add-pinned-tabs-bar 未归档），无既有页需实现者修订
no_impact: "本 SPEC 只改 fenix-dsh-pinned-tabs/client.js 与其 README.zh.md（均为 Deliverables 声明的既有文件）；docs/help/ 无交集，知识面由框架在两 SPEC 归档后统一蒸馏"
```
