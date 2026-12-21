# 浮窗最大化
<!-- knowledge: capability=float-maximize rev=1
     sources=spec/changes/add-float-maximize-and-session-resume -->

为 dsh web 右侧栏浮窗（文件右键「在悬浮窗打开」等入口打开的浮动面板）提供标题栏一键铺满视口 / 还原原矩形的能力，纯客户端插件（client.js + 空 apply 的 index.js）实现。

## 规则

### 按钮注入

- 每个浮窗标题栏注入一个最大化按钮，位置在既有「侧边栏」（收回停靠）与「关闭」按钮左侧，从左到右依次为：最大化、侧边栏、关闭。
- 视觉样式（尺寸、圆角、悬停态、图标描边风格）与两个既有按钮一致，带「最大化」文字提示（title/tooltip 与 aria-label）；实现方式是深拷贝既有按钮节点后替换内部 SVG 与提示文字，dsh 升级改样式时克隆自动跟随。
- 注入走仓库既定 DOM 缝模式：锚定标题栏既有按钮 + MutationObserver 跟随浮窗创建与销毁；MUST NOT 修改 dsh 宿主包文件。
- 锚定失败（dsh 升级导致 DOM 结构变化找不到锚点），或沿 React fiber 取不到 `resizeFloat` 动作时，静默退出：不注入、页面无可见异常，仅控制台输出一条诊断日志。

### 最大化与还原

- 点击最大化按钮：经 dockkit 既有 store 动作把浮窗矩形调整为覆盖整个视口的铺满矩形（与宿主浮窗层叠规则兼容），并记录最大化前矩形；按钮原地替换为还原按钮（同位置同样式，图标换还原形态，提示「还原」）。
- 点击还原按钮：浮窗恢复为记录的最大化前矩形（位置与尺寸一致），按钮换回最大化形态。
- 同一时刻至多一个浮窗处于最大化：已有浮窗最大化时，对另一浮窗点击最大化会先还原前者（回到其各自记录的矩形）再最大化新浮窗。
- 最大化状态下视口尺寸变化，浮窗重新铺满变化后的视口；还原记录不受视口变化影响，还原仍回到最初记录的矩形。

### 状态持久与清理

- 还原矩形按会话与浮窗持久化在插件自有 localStorage 键 `dsh.float-maximize.v1.<sessionId>`（按 paneId 存矩形与时间戳），MUST NOT 写宿主布局键 `dsh.sidebar-right.v1.*`。
- 最大化态判定 = 插件键存在该 paneId 记录且 kit 当前矩形在 epsilon 内近似铺满；用户在最大化后手动拖动 / 缩放（矩形偏离铺满超 epsilon）视为接管，丢弃记录、按钮回到最大化形态。
- 刷新页面后浮窗以铺满矩形恢复的，仍显示还原按钮且可正常还原。
- 浮窗被收回停靠（点「侧边栏」按钮）或关闭（元素移除）时，对应还原记录被清除，不残留影响后续同名浮窗。

### 布局语义

- 最大化 / 还原 MUST 经 dockkit 既有布局动作（`resizeFloat`）实现，使操作进入宿主既有的布局历史与持久化通道——行为与手动拖拽出的同尺寸矩形完全一致，无状态分裂。
- MUST NOT 直接改写宿主包的 localStorage 布局键，MUST NOT 绕过宿主矩形约束（最小尺寸、屏幕边界钳制）产生越界矩形。

## 代码锚点

- 主实现：`fenix-dsh-float-maximize/client.js`（按钮注入、fiber 取 BoundActions、矩形计算与还原记录）。
- 单源符号：`resizeFloat`（dockkit 经 sidebar-right 包 BoundActions 下发给浮窗组件的布局动作，插件沿 React fiber 有界上行取得并严格校验形状）。
- 消费方：dsh web 右侧栏浮窗标题栏（`@deepseek-ai/dsh-client-ui-sidebar-right` 渲染的浮动面板头部）。
- 守卫测试：`fenix-dsh-float-maximize/tests/maximize-logic.test.mjs`。
- 装配与文档：`fenix-dsh-float-maximize/cordis.patch.yml`（insert 条目）、`fenix-dsh-float-maximize/README.zh.md`（冒烟清单）。

## 溯源

- 2026-12-21 add-float-maximize-and-session-resume（spec/changes/add-float-maximize-and-session-resume/）：新建本页——按钮注入位置与样式一致性、最大化/还原切换、单实例互斥、视口跟随、还原矩形持久化与清理、锚定失败静默退出、布局动作通道纪律。
