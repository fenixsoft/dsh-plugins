# 提案：新增主区下方常驻固定页签栏（add-pinned-tabs-bar）

## Why

dsh web 主内容区一次只挂载一个视图：会话 ↔ 功能面板切换直接卸载重建，会话 ↔ 会话切换虽不卸载但整段重渲染并丢失滚动位置。当前工作区 10+、会话总数数百、多会话并行时，在「盯几个运行中的会话」与「去 Plugins/配置等功能页办事」之间来回切换既慢又丢上下文，没有任何「把常用目标钉住、一键切回且不重新加载」的浏览器页签级体验。

## What Changes

- **新增插件 fenix-dsh-pinned-tabs（零构建双半，client 半承载全部逻辑）**：在 dsh web 三列下方注入横排**固定页签栏**——占位官方根插槽 `shell.bottom`（单一占位者、横跨全宽、占位者自控高度，默认为空），以 React 组件注册，主题 token / locale / 亮暗跟随全部原生，零 DOM 注入。
- **固定对象两类**：工作区会话（`session:<sessionId>`）与功能区全局导航项（`panel:<panelId>`，官方 8 个入口）；同一目标至多一个页签（重复固定 = 激活既有页签）。
- **三种固定方式**：① 悬停侧栏会话行 / 导航行右侧浮现 📌 按钮；② 官方右键菜单贡献条目「固定到页签栏 / 跳到已固定页签 / 取消固定」（经 `ctx.contextMenus` 官方扩展点，不压制官方菜单）；③ HTML5 拖拽行到页签栏（插入指示线，空栏显示落点提示）。
- **常驻不销毁 DOM**：每个页签对应一个同源 iframe（嵌入 dsh web 实例，经 URL hash 指定目标、隐藏自身侧栏与页签栏），全部常驻于注入主内容列的「舞台」容器；切换页签只做 display 级显隐，滚动位置 / 输入草稿 / 后台流式全部保留，**只有关闭页签才移除 iframe（销毁）**。
- **页签栏交互**：单击激活；关闭 = 页签 × / 鼠标中键 / 页签右键菜单（关闭页签 / 关闭其他 / 关闭右侧全部）；关闭活动页签激活右邻、无则左邻、再无则回官方视图；拖动排序；溢出先收缩出省略号再横向滚动，尾部计数 + ▾ 全部页签列表；会话页签状态点（运行中 / 待处理 / 刚完成）；会话被删除 → 页签自动关闭。
- **与官方导航共存**：页签栏不拦截官方点击。官方选中项变为已固定目标 → 激活对应页签（官方主面板保持隐藏）；变为非固定目标 → 全部页签失活、主区回官方视图，页签栏仍常驻。
- **持久化**：localStorage 单键 `fenix-pinned-tabs.v1`（页签有序列表 + 活动页签），刷新后恢复页签并各自重开目标；存储损坏按空集、存储不可用降级会话内记忆。
- **不做设置总开关**（后续独立 SPEC，沿 ADR-010 跨插件开关联动契约）；停用 = 插件清单 `enabled=false`（loader 不装载，零动作）。无数据迁移。

## Capabilities

### New Capabilities

- `pinned-tabs`：主区下方常驻固定页签能力——页签栏形态与插槽占位、固定对象与标识、三种固定方式、iframe 常驻舞台与 display 级切换、嵌入模式契约（hash 指定目标 + 隐藏 chrome）、激活/关闭/销毁语义、与官方导航的共存分流、状态标记、溢出与排序、持久化与恢复、失配回退/停用/卸载、主题与共装约束。

### Modified Capabilities

（无——`sidebar-tabs` 与 `sidebar-menu-order` 既有规则不变，本变更只新增共存约束，落在 `pinned-tabs` 内）

## Impact

- **代码**：全部在新目录 `fenix-dsh-pinned-tabs/`（`client.js` 唯一逻辑载体，`window.__ModuleLoader__.load` 模块形态；`index.js` 空 `apply()`；`cordis.patch.yml` 仅 insert 注册），不触碰仓内既有插件与官方 dsh。
- **文档**：`fenix-dsh-pinned-tabs/README.zh.md`（机制、嵌入模式 hash 契约、锚点签名实证与升级重钉指引、资源代价、降级形态、验收口径）；`docs/install-dsh-plugins.md` 的插件清单块由 `scripts/gen_plugin_docs.py` 重生成（PR 守卫 `--check`）。
- **验证**：无单测目录（对齐 sidebar-tabs / sidebar-menu-order 零构建先例），`node --check` + plugin-rollout 口径隔离 profile 真机走查全部 Scenario；共装回归覆盖 fenix-dsh-sidebar-tabs（功能/工作区切换两态）、fenix-dsh-sidebar-menu-order（导航拖拽排序与拖拽固定的落点语义）、fenix-dsh-settings-dock、fenix-dsh-session-advanced-search。
- **风险面**：每个页签是一个完整 dsh web 客户端实例（内存 / 独立连接，README 标注并实测）；嵌入模式把官方侧栏轨道归零依赖覆盖官方内联 `grid-template-columns`（降级 = 保留官方 56px 窄轨）；`shell.bottom` 为单一占位者插槽；dsh 升级锚点漂移（失配零注入 + warn + 重钉指引）。
- **界面参照**：`specs/add-pinned-tabs-bar/prototype/`（plain 层仿样，**视觉参照、无约束力**；几何与交互决策以 `specs/pinned-tabs` 文字为准）。

## Docs Impact

```yaml
impacted_docs: []        # docs/help/ 下无受影响页：新插件的安装步骤由自动生成的 docs/install-dsh-plugins.md 清单块承载（Deliverables modify），机制文档为新建 README（Deliverables new）
knowledge_pages: []      # 无需实现者修订的既有知识页：新能力页由框架归档后的知识蒸馏产出，sidebar-navigation 既有页规则不变
no_impact: "既有 docs/help/ 页均为特定插件安装/验证指南，与本插件无交集；新插件文档随 Deliverables 新建（README.zh.md）与自动重生成（docs/install-dsh-plugins.md，非 docs/help/ 路径，不进 impacted_docs）；知识面仅新增能力页，由框架蒸馏，不改既有页"
```
