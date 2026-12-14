# pinned-tabs 变更规格

> 界面参照：`specs/add-pinned-tabs-bar/prototype/index.html`（plain 层仿样，视觉参照、**无约束力**）。几何数值与交互决策以本文件为准；冲突时以 Scenario 为准。

## ADDED Requirements

### Requirement: 页签栏占位官方 shell.bottom 插槽

插件 client 半 SHALL 以 React 组件注册到官方根插槽 `shell.bottom`（`kind: single, scope: root`），页签栏横跨三列下方全宽、高度 38px（空态 30px），颜色/字体/圆角一律引用 dsh 官方 CSS 变量 token（`--dsw-alias-*` / `--dsw-specific-sidebar-*` / `--dsw-static-deepseek-*`），随 `body[data-ds-dark-theme]` 亮暗自适应。可见文案 SHALL 经 `ctx.locale` 注册中英词典（宿主语言 zh 缺省中文、en 英文）。舞台必需锚点（`[class*="centerCol"]`、`[class*="mainPanel"]`）任一未命中时页签栏组件 MUST 渲染为空（不渲染页签栏与空态提示），按锚点名限流 `console.warn`，侧栏列未挂载走 15s 静默宽限；MUST NOT 向 `document.body` 追加第二个应用根。

#### Scenario: 有页签时页签栏渲染于三列下方
- **WHEN** 固定集合非空且舞台锚点全部命中
- **THEN** `shell.bottom` 行出现 38px 高、横跨侧栏列 + 主内容列全宽的页签栏；栏内自左至右为固定图标引导区（34px）、页签序列、尾部「页签数 + ▾」区；主内容列高度相应减少 38px

#### Scenario: 空态提示行
- **WHEN** 固定集合为空
- **THEN** 页签栏缩为 30px 提示行，文案说明三种固定方式（悬停 📌 / 右键「固定到页签栏」/ 拖拽到栏）与「关闭才销毁」语义；尾部区隐藏

#### Scenario: 舞台锚点失配零渲染
- **WHEN** `[class*="centerCol"]` 或 `[class*="mainPanel"]` 在 15s 宽限后仍未命中
- **THEN** 页签栏组件渲染为空、不注入舞台与任何 `<style>`、不写 localStorage、零异常；`console.warn` 含失配锚点名且同锚只告警一次

### Requirement: 固定对象与页签标识

页签目标 SHALL 仅为两类：工作区会话 `session:<sessionId>`、功能区全局导航项 `panel:<panelId>`（panelId 取官方 `main` 插槽已注册的全局面板键，即全局导航 `nav[class*="panelList"]` 各行对应的面板）。页签 id 即目标标识，同一目标在固定集合中 MUST 至多出现一次。会话页签标题 SHALL 实时取官方会话目录的会话标题（重命名跟随），功能页签标题取官方面板注册的显示名；二者缺失时回退为标识符本身。插件 MUST NOT 固定工作区本身、右侧栏工具面板或任何非全局导航的面板。

#### Scenario: 重复固定激活既有页签
- **WHEN** 对已固定的会话 S 再次执行任一固定操作（非拖拽排序）
- **THEN** 不新增页签，既有页签被激活并闪烁一次高亮；固定集合顺序不变

#### Scenario: 会话重命名跟随
- **WHEN** 已固定会话 S 在官方任意处被重命名
- **THEN** 对应页签标题在官方目录推送后更新，页签 id 与顺序不变

### Requirement: 悬停固定按钮注入

插件 SHALL 在侧栏全局导航各行（`nav[class*="panelList"]` 的直接导航项）与 Workspaces 区会话树各行（`[class*="regionArea"]` 内的会话行）注入自有的 📌 按钮（22×22px，`data-fdx-pinned-tabs="pin"`），仅在行 hover / 键盘聚焦时可见；已固定行的按钮常显并使用品牌色，点击已固定行的按钮 = 取消固定（关闭页签）。按钮点击 MUST `stopPropagation`，不触发官方行的点击 / 选中 / 拖拽行为。注入 MUST NOT reparent 或改写官方行的子树结构（只追加自有子节点）；官方重渲染（会话增删、树虚拟化滚动、面板切换）后由 MutationObserver（documentElement 子树 childList + 侧栏根 class 属性，microtask 去抖）重贴，并维护「行元素 → 目标标识」映射供拖拽固定使用。

#### Scenario: 悬停会话行出现固定按钮并固定
- **WHEN** 鼠标悬停未固定会话行并点击其 📌
- **THEN** 该会话被追加到固定集合末尾并激活；行被标记为已固定（按钮常显品牌色）；官方行自身未被选中、未触发拖拽

#### Scenario: 官方重渲染后按钮自愈
- **WHEN** 固定集合非空时新建一个会话触发官方会话树重渲染
- **THEN** 全部会话行与导航行的 📌 按钮重新在位，已固定标记与既有页签状态不被冲掉

### Requirement: 官方右键菜单贡献固定条目

插件 SHALL 经官方 `ctx.contextMenus` 扩展点为会话目标贡献右键菜单条目：未固定时「固定到页签栏」，已固定时「跳到已固定页签」与「取消固定（关闭页签）」；功能导航项若存在等价右键目标种类则同样贡献，否则该入口对功能项缺席（悬停 📌 与拖拽仍可用）。插件 MUST NOT 自绘替代菜单、MUST NOT `preventDefault` 压制官方菜单的其他条目（重命名 / 删除 / 归档等照常可用）；条目文案经 `ctx.locale` 中英词典。

#### Scenario: 右键固定会话
- **WHEN** 在未固定会话行右键并点击「固定到页签栏」
- **THEN** 该会话被追加到固定集合并激活；官方菜单其余条目在同一菜单内照常可用

#### Scenario: 已固定会话右键菜单
- **WHEN** 在已固定会话行右键
- **THEN** 菜单含「跳到已固定页签」与「取消固定（关闭页签）」；点击取消固定后页签关闭且视图销毁

### Requirement: 拖拽固定到页签栏

插件 SHALL 以 document 捕获阶段 `dragstart` 监听记录拖拽来源（经「行元素 → 目标标识」映射解析为 `session:*` 或 `panel:*`；来源不可解析则忽略）。页签栏 SHALL 作为 HTML5 拖放目标：`dragover` 按各页签中点判定插入位并显示 2px 品牌色插入指示线，固定集合为空时显示「松开固定到这里」虚线落点；`drop` 将目标按插入位加入固定集合并激活，已固定目标拖入 = 移动到插入位（不新增）。导航行 SHALL 由插件补挂 `draggable="true"` 并随重渲染自愈；会话行沿用官方自身 draggable（官方仅在可重排时提供 draggable，此时拖拽固定可用，否则该入口对会话行自然缺席、不报错）。`dragleave` / `dragend` / `drop` 后 MUST 清除指示线与落点提示。

#### Scenario: 拖拽未固定会话行到页签栏
- **WHEN** 把可拖拽的未固定会话行拖到页签栏第 2 与第 3 个页签之间并松开
- **THEN** 新页签出现在该位置并被激活；来源行标记为已固定；指示线消失

#### Scenario: 空栏落点提示
- **WHEN** 固定集合为空且有合法拖拽来源进入页签栏
- **THEN** 栏内显示虚线落点提示；松开后目标成为首个页签并激活

#### Scenario: 不可解析来源忽略
- **WHEN** 拖入页签栏的数据不是可解析的侧栏行（如外部文件、其他区域元素）
- **THEN** 页签栏不响应（不显示指示线、不新增页签），浏览器默认行为不被阻止以外无副作用

### Requirement: iframe 常驻舞台与 display 级切换

插件 SHALL 在官方主内容列 `[class*="centerCol"]` 内、官方主面板 `[class*="mainPanel"]` 之后追加自有舞台容器 `<div data-fdx-pinned-tabs="stage">`（flex 子项、`position: relative`、默认 `display: none`），为每个页签维护恰好一个 `<iframe>`（`position: absolute; inset: 0; border: 0`，`src` = `location.origin + location.pathname + '#fenix-pinned-tabs=' + encodeURIComponent(页签 id)`），仅活动页签的 iframe 可见，其余 `display: none`。页签激活时舞台显示、官方主面板内联 `display: none`；全部页签失活时反向恢复（移除内联 display）。切换 MUST NOT 重设 iframe `src`、MUST NOT 从 DOM 移除非关闭页签的 iframe、MUST NOT reparent 官方任何节点；滚动位置、输入草稿、后台流式输出在切换前后原样保留。官方重渲染重建主列后由 MutationObserver 重贴舞台与内联 display。

#### Scenario: 切换页签不重新加载
- **WHEN** 在会话页签 A 的输入框输入草稿并滚动会话记录后切到页签 B 再切回 A
- **THEN** A 的 iframe 元素为同一节点、`src` 不变、草稿与滚动位置原样保留，A 内未完成的流式输出在切走期间持续推进

#### Scenario: 激活页签时官方主面板隐藏
- **WHEN** 存在活动页签
- **THEN** 官方主面板为内联 `display: none`（节点仍在 DOM），舞台占满主内容列；全部页签失活后内联 display 被移除、舞台 `display: none`

#### Scenario: 官方重渲染后舞台自愈
- **WHEN** 活动页签期间官方重建主内容列（如打开/关闭右侧栏触发列重排、切换全局面板）
- **THEN** 舞台重新挂回主列末位、活动 iframe 仍可见且未被重载、官方主面板重新被隐藏

### Requirement: 嵌入模式（iframe 内）契约

client 半启动时 SHALL 以 `window.top !== window` 判定嵌入模式：嵌入实例 MUST NOT 注册页签栏、不注入舞台 / 固定按钮 / 监听器（不出现嵌套页签），不写 `fenix-pinned-tabs.v1`。URL hash 含 `fenix-pinned-tabs=<页签 id>` 时，嵌入实例 SHALL 解析目标并在官方注册表就绪后导航：会话 → 官方「按 id 打开会话」入口（安装版 `uiWorkspace.openSession(sessionId)`，服务名以实现期实证为准）；面板 → `ctx.layout.selectPanel(panelId)`（注册表尚无该键时按条件轮询等待，超时后 `console.warn` 一次并停在会话视图）。导航完成后 SHALL 隐藏自身 chrome：经 `ctx.layout.toggleSidebar()` 收起侧栏，再注入 `<style data-fdx-pinned-tabs="embedded">` 把官方 frame 的 `grid-template-columns` 首轨以 `!important` 归零并隐藏 `[class*="sidebarCol"]`，使主内容列占满 iframe；若归零后在真机验收中破坏右侧栏轨道或官方布局，MUST 降级为仅收起（保留官方 56px 窄轨）并在 README 记录降级形态。嵌入实例 MUST NOT 再读取或改写外层窗口的 DOM。

#### Scenario: 嵌入实例打开指定会话并隐藏侧栏
- **WHEN** 页签 `session:S` 的 iframe 加载完成
- **THEN** iframe 内 dsh web 当前会话为 S、侧栏列不可见、主内容列占满 iframe 宽度、iframe 内无页签栏与固定按钮、外层 `fenix-pinned-tabs.v1` 未被该实例写入

#### Scenario: 嵌入实例打开指定面板
- **WHEN** 页签 `panel:P` 的 iframe 加载完成且面板 P 已注册
- **THEN** iframe 内 `activePanelId` 为 P、侧栏列不可见；若 P 在注册表长期不存在，iframe 停在会话视图并 `console.warn` 一次

#### Scenario: 顶层实例不受嵌入逻辑影响
- **WHEN** 用户在顶层窗口正常使用 dsh web（`window.top === window`）
- **THEN** 不执行任何嵌入模式逻辑（不收起侧栏、不注入 embedded 样式）

### Requirement: 激活、关闭与销毁语义

单击页签 SHALL 激活之（舞台显示其 iframe、其余隐藏）。关闭页签（页签 × 按钮、鼠标中键单击页签、页签右键菜单「关闭页签」、取消固定、会话被删除）SHALL 把该页签从固定集合移除并**从 DOM 移除其 iframe**（嵌入实例随之卸载、其连接关闭）——这是唯一的视图销毁路径，关闭不弹确认。关闭活动页签时 SHALL 激活原位置的右邻页签，无右邻则左邻，集合为空则全部失活（主区回官方视图）。页签右键菜单 SHALL 提供「关闭页签 / 关闭其他 / 关闭右侧全部」，后两者对集合内其余页签执行同一关闭路径。固定集合中的会话在官方目录中消失（被删除）时，其页签 SHALL 自动关闭并 `console.info` 一次。

#### Scenario: 关闭非活动页签
- **WHEN** 页签 A 活动时关闭页签 B
- **THEN** B 的 iframe 节点从 DOM 移除、A 仍活动且未被重载、页签计数减一

#### Scenario: 关闭活动页签的邻位规则
- **WHEN** 关闭活动页签且其右侧仍有页签
- **THEN** 右邻页签被激活；若其右侧无页签则左邻被激活；若其为唯一页签则主区回官方视图且空态提示行出现

#### Scenario: 中键关闭与右键批量关闭
- **WHEN** 中键单击页签 B，随后在页签 A 右键选择「关闭右侧全部」
- **THEN** B 立即关闭；A 右侧全部页签依次关闭且各自 iframe 移除；A 仍活动

#### Scenario: 会话被删除自动关闭
- **WHEN** 已固定会话 S 在官方任意处被删除
- **THEN** S 的页签自动关闭（iframe 移除）；若 S 为活动页签则按邻位规则激活；侧栏对应行不再显示已固定标记

### Requirement: 与官方导航共存分流

插件 MUST NOT 拦截官方侧栏点击 / 选中行为。插件 SHALL 订阅官方选中变化（当前会话与 `activePanelId`）并分流：新选中目标为已固定页签 → 激活该页签（官方主面板保持隐藏，官方视图在隐藏状态下照常更新）；新选中目标不是已固定页签 → 全部页签失活（主区显示官方视图）、页签栏仍常驻。页签激活 MUST NOT 反向改写官方选中项（零副作用）。侧栏顶部既有「功能 / 工作区」分段控件（fenix-dsh-sidebar-tabs）与导航拖动排序（fenix-dsh-sidebar-menu-order）行为 MUST 不受影响。

#### Scenario: 点击已固定会话行
- **WHEN** 用户在侧栏点击已固定会话 S 的行
- **THEN** S 的页签被激活（主区显示 S 的 iframe 视图），不新增页签；官方选中照常完成

#### Scenario: 点击未固定目标
- **WHEN** 存在活动页签时用户在侧栏点击未固定会话或功能导航项
- **THEN** 全部页签失活、主区回官方视图并显示该目标，页签栏与固定集合不变；再点击任一页签即回到常驻视图

### Requirement: 页签状态标记

会话页签 SHALL 在标题右侧渲染 8px 状态点，取值与官方会话目录同源：运行中 = 绿色（`--dsw-static-green-*`）脉冲；待处理（存在待审批 / 待回答等用户交互）= 琥珀色（`--dsw-static-amber-*`）静态；刚完成（完成后提醒未被查看）= 品牌色静态；其余不渲染状态点。功能页签 MUST NOT 渲染状态点。状态变化 SHALL 随官方目录推送实时更新，不轮询。

#### Scenario: 运行中与待处理状态点
- **WHEN** 已固定会话 S 进入运行态、已固定会话 T 产生待审批交互
- **THEN** S 页签出现绿色脉冲点、T 页签出现琥珀点；S 结束运行后其状态点按目录状态消失或变为刚完成

### Requirement: 溢出、排序与全部页签列表

页签宽度 SHALL 在 76px–240px 间弹性收缩（超出时标题省略号），收缩至最小宽度后页签栏横向滚动（隐藏滚动条）；尾部 SHALL 显示页签计数与 ▾ 按钮，▾ 打开列表（标题 + 状态点 + 当前标记）点击项激活对应页签。页签 SHALL 可拖动排序（HTML5 DnD，插入指示线），新顺序即时生效并持久化。

#### Scenario: 多页签溢出
- **WHEN** 固定集合达到页签栏无法以最小宽度容纳的数量
- **THEN** 页签收缩为省略号标题，页签栏可横向滚动，计数与 ▾ 在位；点击 ▾ 列出全部页签并可直接激活被滚出视野的页签

#### Scenario: 拖动排序
- **WHEN** 把页签 C 拖到页签 A 之后松开
- **THEN** 顺序变为 A、C、…，活动页签不变；刷新页面后顺序保持

### Requirement: 持久化与恢复

固定集合（有序页签 id 列表）与活动页签 id SHALL 持久化到 localStorage 单键 `fenix-pinned-tabs.v1`（JSON 对象 `{ tabs: string[], active: string | null }`，ADR-009 client 半自持口径），集合为空时 MUST 不写键（缺省即空）。启动时 SHALL 恢复：按序重建页签与 iframe，丢弃官方目录中已不存在的会话页签，`active` 非法则回官方视图。「目录中已不存在」的失配判定 SHALL 等待官方会话目录首次推送就绪后执行（条件轮询，同嵌入模式导航的注册表等待约定）；目录未就绪前 MUST NOT 以「目录中不存在」为由丢弃任何会话页签，目录等待超过 15s（与舞台锚点宽限同量级）则保留全部会话页签并 `console.warn` 一次。存储不可用或写入抛错时 MUST 降级为会话内记忆且零异常；值损坏（非 JSON / 非对象 / 字段非法）按空集处理并覆盖写回。页面刷新即浏览器重启语义：iframe 重新加载并各自重开目标。

#### Scenario: 刷新恢复固定集合
- **WHEN** 固定 A、B、C 且 B 活动后刷新页面
- **THEN** 页签栏按 A、B、C 顺序恢复，B 活动且其余隐藏；各 iframe 重新加载并打开各自目标

#### Scenario: 恢复时丢弃已删除会话
- **WHEN** 持久化集合含会话 X 而刷新后官方目录中 X 已不存在
- **THEN** X 页签不恢复、其余页签照常恢复、持久化值被修正

#### Scenario: 存储不可用降级
- **WHEN** `Storage.setItem` 抛错（隐私模式等）
- **THEN** 固定 / 关闭 / 排序在本次会话内照常生效、零 pageerror；刷新后回到空集

### Requirement: 停用、卸载与零残留

插件清单 `enabled=false` 时 loader 不装载，零动作（与未安装一致）。宿主 dispose 本插件（ctx dispose）或 `shell.bottom` 组件卸载时 SHALL 执行完整 teardown：断开全部 MutationObserver 与监听器、移除舞台与全部 iframe、移除全部自有 `<style>`、移除官方主面板内联 display 与侧栏行内已固定标记 / 📌 按钮、清除 `data-fdx-pinned-tabs` 痕迹，官方布局与未安装时一致；teardown 往返幂等。

#### Scenario: 停用零动作
- **WHEN** 清单移除本插件 insert 条目后重启
- **THEN** 组合 bundle 不含本插件 client 半，页面无页签栏、无舞台、无 `<style>`、不写 localStorage

#### Scenario: dispose 零残留
- **WHEN** 宿主 dispose 本插件
- **THEN** 页签栏 / 舞台 / iframe / 自有 style / 📌 按钮全部消失，官方主面板内联 display 被移除、侧栏行标记清除；console 零新增告警

### Requirement: 主题与共装共存

页签栏与固定按钮 SHALL 只引用官方 token，不写字面色值（状态点取官方 green / amber / deepseek 静态色）；亮暗主题切换跟随 `body[data-ds-dark-theme]`。与 fenix-dsh-sidebar-tabs 共装：页签栏独立于「功能 / 工作区」分段控件，两态下导航行 / 会话行的 📌 按钮均在位。与 fenix-dsh-sidebar-menu-order 共装：导航行拖拽落点在导航内 = 排序（官方语义不变），落点在页签栏 = 固定，两者互不触发对方语义。与 fenix-dsh-settings-dock、fenix-dsh-session-advanced-search 共装：本插件不改侧栏列几何与 Workspaces 区挂载点。各插件 MutationObserver 只维护自有元素。

#### Scenario: 两态下固定入口可用
- **WHEN** 安装 fenix-dsh-sidebar-tabs 且切到「功能」态
- **THEN** 全局导航各行悬停出现 📌、可固定为功能页签；切回「工作区」态会话行 📌 同样在位；分段控件行为不变

#### Scenario: 导航拖拽落点语义
- **WHEN** 同时安装 fenix-dsh-sidebar-menu-order，拖动导航行
- **THEN** 落在导航列表内仅触发排序、不新增页签；落在页签栏仅新增 / 排序页签、不改变导航顺序
