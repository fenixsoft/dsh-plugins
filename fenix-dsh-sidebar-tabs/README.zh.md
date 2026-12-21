# fenix-dsh-sidebar-tabs

dsh web 侧栏顶部「功能 / 工作区」双 Tab 切换插件。侧栏当前单列纵向堆叠两类异质内容——全局功能导航（概览/配置/Plugins/运维等 8 项）与 Workspaces 区（搜索框、高级搜索入口、View options、Add workspace、会话树）——功能入口与会话列表混杂、纵向滚动距离长。本插件在侧栏顶部（品牌区与「新会话」按钮之后、全局导航之前）注入一个双 tab 分段控件，把两块内容分区直达。

零构建双半插件（对齐 fenix-dsh-settings-dock 形态）：`index.js` 空 `apply()`（Host 半仅需可加载），`client.js` 纯浏览器侧注入，`cordis.patch.yml` 仅 `- insert:` 注册。不修改 dsh 本体、不引入依赖、不动任何官方元素内部行为。

## 机制

### 注入与锚点

client.js 启动时按「CSS-modules 键名子串匹配」（类值带构建哈希前缀、会漂移，键名稳定）解析侧栏结构，全部必需锚点命中才注入：

| 锚点 | 选择器 | 官方元素 |
| --- | --- | --- |
| 侧栏列 | `[class*="sidebarCol"]` | dsh-client-ui-layout 布局列（settings-dock 同锚，展开/窄轨通用） |
| 全局导航容器 | `nav[class*="panelList"]` | SidebarRoot 直下唯一 `<nav>`（`aria-label=panels.label`，8 官方入口） |
| Workspaces 区容器 | `[class*="regionArea"]` | `renderSlot("sidebar.workspaces")` 挂载壳（搜索框/高级搜索/树） |

注入位置 = tab 栏插在侧栏根 flex 列、内容滚动区（`scrollRegion`）之前（dsh ≥0.2.2-rc.5；rc.1 等无滚动机的旧形态回退为 `nav.panelList` 之前）。**MUST NOT 进入 `scrollArea`**——它是官方 `display:grid` 滚动容器，外来子元素会被 auto-flow 分到退化轨道压扁（实测 6px 宽）且扰动官方行轨道。官方侧栏结构（dsh-client-ui-sidebar `SidebarRoot`，rc.5 实证）：

```
div.<hash>_root            ← 侧栏根（!wide 窄轨时附加 <hash>_collapsed）
  div.<hash>_logoRow       ← 品牌区
  div.<hash>_newSessionRow ← 新会话按钮容器（rc.1 时代键名 controls）
  .fdx-sbt-bar             ← ★ 本插件 tab 栏（根列直子，scrollRegion 之前）
  div.<hash>_scrollRegion  ← 官方滚动区壳（margin-top 4px、flex 1 1 0%）
    div.<hash>_scrollArea  ← 官方 display:grid 滚动容器（禁入）
      nav.<hash>_panelList ← 全局导航（8 项）
      div.<hash>_regionArea← Workspaces 区
  div.<hash>_footArea      ← 底部（footerActions + Account/设置区，根列末位 flex 0 0 auto）
```

### 分区切换（纯 display 切换，不搬移、无 order 重排）

点击 tab 切换两容器的内联 `display`（隐藏方 `display:none`、显示方移除内联 display），MUST NOT reparent——全局导航与 Workspaces 区均为官方 React 管理子树，搬移与 reconciliation 冲突。两容器互斥可见，侧栏根 flex 列的官方 DOM 序（logo→新会话→tab栏→导航→工作区→Account）在各自 tab 下天然即正确视觉序，**无 order 重排**（2026-11-25 修订：首版 order 1/2/3 重排经真机复核属多余，已撤销）。display 级切换天然保持两区块各自独立滚动位置与官方更新能力（隐藏时官方仍正常渲染）。

- 「工作区」tab：导航容器整体隐藏（8 项含末项「更多」，与其他导航项同逻辑、无特殊处理）；Workspaces 区完整可见。
- 「功能」tab：导航 8 项按官方顺序完整可见，导航容器保持官方原生 flex（不拉伸）。

### footArea「更多」钉底常显

侧栏存在**两个「更多」**（2026-11-25 用户修正，推翻 2026-11-24 首版对导航末项的钉底处理）：

- 全局导航末项「更多」（`dsw-icon-apps-add-outline-regular` 图标）= **普通导航项**：功能 tab 按官方顺序正常显示、工作区 tab 随导航整体隐藏，不做任何特殊处理；
- footArea 内 Account 菜单触发钮「更多」（`dsw-icon-ellipsis-outline-medium` 图标；footArea=footerActions+settingsArea 实证）= **常驻列底项**：两个 tab 态下 SHALL 常显并钉在侧栏列底、两态同位。

实现 = 展开态给 footArea 内联 `margin-top:auto`：

- 功能 tab 下 regionArea `display:none` 使列内失去唯一 `flex:1 1 0%` 伸缩元素，auto margin 补位钉底（否则 footArea 随流上浮，实测修复前 footTop=468 → 修复后钉列底 714/720）；工作区 tab 下 regionArea 吸满自由空间、auto margin 恒 0，两 tab 统一贴 auto 无害；
- 全部内联样式，零 reparent、零 order 重排、零 absolute/pointer-events hack；
- 窄轨/teardown 清除钉底内联，恢复官方原生形态。

### 选择记忆

- localStorage 键 `fenix-dsh-sidebar-tabs.tab`，值 `'func'` 或 `'workspace'`；重启/刷新后恢复。
- 无记录或值非法 → 缺省「工作区」。
- 持久化失败（如浏览器禁用存储）不抛错，退化为本次会话内记忆。

### 收起态与常显

- 侧栏收起为 56px 窄轨（root 附加 `collapsed` 类）：tab 栏 `display:none` 不渲染，两容器恢复官方现状可见性，钉底内联全清（全部容器官方原生排列）；展开后恢复记忆 tab 与钉底。
- 「新会话」按钮（`controls`）与底部 Account/设置区（`footArea`，含「更多」触发钮）不在切换目标内，两种 tab 态下常显、位置与行为不变；footArea 仅作钉底软锚点（缺席只降级钉底，不触发失配回退）。

### 状态自愈

MutationObserver 双通道维护（对齐 fenix-dsh-session-advanced-search 持续维护模式）：

- `documentElement` 子树 `childList`：官方重渲染（会话增删、面板重挂载）重建 nav/regionArea 元素后，重贴 display 与钉底状态并把 tab 栏重插回 nav 之前；
- 侧栏根元素 `attributes[class]`：收起/展开翻转时同步 tab 栏渲染、两容器可见性与钉底态。

一次 mutation burst 经 microtask 去抖合并为一次维护。失配后锚点恢复命中（如官方热修）会自动重新注入。

### 失配回退与停用

- 任一必需锚点未命中：不注入 tab 栏、不注入任何 `<style>`、不改动任何官方元素、零异常；`console.warn` 含失配锚点名，**按锚点名限流**（同锚只 warn 一次，命中恢复即复位，不同锚各自报）。侧栏列元素本身未挂载（应用启动中/无侧栏页面）走 **15s 静默宽限期**，超时仍缺才按失配告警——健康路径启动零告警噪声。
- 插件配置 `enabled=false`：loader 不装载本插件（client 半不出现在 `/plugins/` 组合 bundle，实测该 URL 404），零动作——不加载、不注入、不写 localStorage，侧栏与未安装一致。

## 设置总开关（0.2.0）

「Fenix 插件」设置分区 →「Deepseek Harness UI调整」分组 →「侧栏功能/工作区切换」
行（由 fenix-dsh-chat-polish 渲染，featureId `sidebar-tabs`）是本插件注入行为
的**总开关**：开（缺省）= 按本 README 全部既有行为运行；关 = 注入整体停用，
侧栏恢复 dsh 官方默认布局（无 tab 控件、Workspaces 区在全局导航下方）。

### 门控读取与容错缺省

门控真相源 = localStorage 键 `fenix-chat-polish.toggles`（JSON，fenix-dsh-chat-polish
所有，本插件只读）的 `sidebar-tabs` 项。装配期同步读取，容错口径 **严格
`=== false` 判禁用，其余一切值=启用**，全路径 try/catch 无异常冒泡，不构成
对 fenix-dsh-chat-polish 的反向硬依赖（只装本插件、未装 chat-polish 时行为
与 0.1.0 逐字一致）：

| `fenix-chat-polish.toggles` 状态 | 门控结果 |
| --- | --- |
| 键不存在 / chat-polish 未安装 | 启用（与 0.1.0 行为逐字一致） |
| 值损坏（非 JSON / JSON 数组 / 非对象） | 启用 |
| JSON 对象但无 `sidebar-tabs` 键 | 启用 |
| `sidebar-tabs` 值非布尔 | 启用 |
| `sidebar-tabs: false` | **禁用** |
| localStorage 读取抛错（隐私模式等） | 启用 |

状态独立持久：chat-polish 卸除后残留键仍生效（这正是期望语义——状态持久独立
于设置面板存在；清空开关状态的正规路径是在设置分区把开关开回默认态）。

### 禁用态零加载清单

门控为禁用时，client 半在注入任何内容前退出：

- 不注入 tab 栏与 `<style>` 标签；
- 不启动任何 MutationObserver（documentElement 子树与 root class 观察均不建）；
- 不写任何 localStorage 键（含选择记忆键 `fenix-dsh-sidebar-tabs.tab`）；
- 不产生 warn/error 日志；
- DOM 无本插件痕迹（无 `fdx-sbt-*` 类、无 `data-plugin` 标记），侧栏与未装
  本插件一致。

### 即时挂载/卸载（跨插件联动事件）

开关切换**不要求刷新页面**。fenix-dsh-chat-polish 的 toggleStore 在 `sidebar-tabs`
项变更持久化落盘后向 `window` 同步派发
`CustomEvent('fenix-sidebar-tabs:enabled', { detail: { enabled: <bool> } })`；
本插件装配期即挂监听（早于任何 DOM 等待），事件名常量 `SIDEBAR_TABS_EVENT`
与 chat-polish 侧同名常量互指——**跨插件契约：事件名
`fenix-sidebar-tabs:enabled`、状态键 `fenix-chat-polish.toggles`，改任一侧必须
同步另一侧**（chat-polish tests 有字面一致性静态断言兜底）。状态机：

- `detail.enabled === true` 且未挂载 → 走与冷启动同源的 `activate()` 装配
  （锚点发现 → 注入 style/tab 栏 → 观察器/语言跟随启动；恢复记忆 tab，无记忆
  缺省「工作区」）；此刻锚点失配走既有失配回退（零注入、按锚点名限流 warn、
  15s 挂载宽限——宽限与限流计数在每次激活入口复位，启动瞬态不消耗限流）；
- `detail.enabled === false` 且已挂载 → `deactivate()`：与宿主 dispose 同源的
  teardown（树/根观察器断开、locale/grace 定时器清理、teardownDom、styleTag
  摘除），两容器内联 display 与 footArea 钉底 `margin-top` 全清，侧栏恢复官方
  默认布局；卸载零残留（无 style 堆积、无 observer 泄漏、无内联样式残留）且
  保留联动监听支持再次启用；
- 同态重复事件幂等忽略；handler 全 try/catch，不抛未处理异常；
- 卸载/重挂载零 reparent、不破坏官方 React 管理子树（与既有 display 级切换
  纪律一致）；
- 宿主停用/卸载本插件（ctx dispose）时执行既有全清并**额外摘除联动监听器**。

不做跨标签页同步：其他标签页改开关不经 storage 事件联动本标签页，刷新后
自然一致。

### 在场公告（0.7.0，`plugin-presence-protocol`）

本插件 client 半向跨插件「已加载」登记表公告自身，供 fenix-dsh-chat-polish 设置
分区判定第 7 行「侧栏功能/工作区切换」（featureId `sidebar-tabs`）的显隐（取代
0.6.x「未安装时该行仍渲染」口径——开关对着不在场的插件会让用户误判「插件没
生效 / 没打包」）：

- **公告时机 = apply 装配入口，先于启用门控分支**：判据 = client 半存活（与启用
  门控解耦）——门控禁用态（零注入轻常驻，仅留联动监听器）仍公告：第 7 行正是
  重新启用的唯一入口，禁用态不公告将形成「关闭后无法再开启」死锁；
- **撤销时机 = apply 返回的 dispose**（宿主停用 / HMR 换代收敛）；运行期
  `deactivate()`（门控事件关）**不撤销**——第 7 行须保持可见以支持再次启用；
  锚点失配不撤销（client 半仍存活，恢复命中即自动重注入）；
- **协议常量**（与消费侧 chat-polish、公告侧 fenix-dsh-pinned-tabs 三处逐字一致，
  各插件 tests 源码钉兜底）：登记表 `globalThis.__fenixPluginPresence`
  （`Set<插件包名>`）、事件 `window` CustomEvent `fenix-plugin-presence`
  （`detail: { name, loaded }`）；
- **对 chat-polish 无反向依赖**：公告链路全 try/catch 零异常外溢；只装本插件、
  未装 chat-polish 时公告照常写入登记表（无人消费，无害），行为与 0.1.0 逐字
  一致。

## 配置项

业务配置仅一项：上方「设置总开关」（0.2.0，经 fenix-dsh-chat-polish 设置分区
渲染）。dsh 插件清单里本插件的 `enabled` 仍是更底层的宿主级开关（停用零动作，
见「失配回退与停用」）。

## 签名字证与重钉指引

**实证快照**（签名字证的版本基线，升级 dsh 后首先复核本节）：

- dsh `@deepseek-ai/dsh` **0.2.2-rc.5**（2026-11-25 真机基线；rc.1 基线记录见下方实锚表），CSS-modules 哈希前缀形如 `hHd-Xa_`/`bhn1Oq_`（升级漂移、键名稳定）。
- 侧栏结构自 dsh-client-ui-sidebar bundle 的 `SidebarRoot_module_css_default.*` 键名实证：`root/logoRow/newSessionRow/scrollRegion/scrollArea/panelList/regionArea/footArea/collapsed/newSession`（rc.1：`controls` 代替 `newSessionRow`，无 `scrollRegion`/`scrollArea` 包裹——nav/region 为 root 直子）；侧栏列 `sidebarCol` 来自 dsh-client-ui-layout。
- **rc.5 结构改版要点**（升级适配记录）：①新会话容器改名 `controls`→`newSessionRow` 且不再自带下边距；②内容区包上滚动机 `scrollRegion(margin-top:4px, flex:1 1 0%) > scrollArea(display:grid, overflow:auto)`，nav/region 移入其中；③侧栏根推导不能用 `nav.parentElement`（会拿到 scrollArea），用 `nav.closest('[class*="root"]')`；④tab 栏放根列、scrollRegion 之前（禁入 scrollArea，理由见上方结构图）；⑤间距双版本自适应（2026-11-26）：bar 外边距不静态写死，由 placeTabbar 按结构探测内联注入——scrollRegion 在（rc.5 滚动机结构）贴 `12px 12px -4px`（上 12px 呼吸、下 -4px 精确抵消 scrollRegion 自带 `margin-top:4px`，2026-11-25 用户定稿值）；scrollRegion 不在（rc.1 旧结构）贴 `0 12px 8px`（旧 controls 自带 margin-bottom:10px 提供上间隙）。两版本几何均已真机验证。
- 主题 token 自 dsh-client-ui-theme bundle 实证（暗主题标记 = `body[data-ds-dark-theme]`）：轨道 浅 `--dsw-static-neutral-bluish-150` / 暗 `bluish-850`；选中活动块 = 轨道上的增白区分块（2026-11-24 用户反馈：去底部品牌色指示条、选中背景增白）——浅 `bluish-00`（白）/ 暗 `bluish-700`；文字 `--dsw-alias-label-primary/secondary`。

**真机实锚命中记录**（隔离 profile 实测 2026-11-24 dsh 0.2.2-rc.1；live 实测 2026-11-25 dsh 0.2.2-rc.5）：

| 锚点 | 运行时类值（哈希前缀实例） | 命中形态 |
| --- | --- | --- |
| 侧栏列 `sidebarCol` | rc.1 `bhn1Oq_sidebarCol` / rc.5 同键名（布局列，56px 窄轨/展开全形态在位） | 命中（两版） |
| 全局导航 `panelList` | `nav.hHd-Xa_panelList`（rc.1 SidebarRoot 直下；rc.5 移入 scrollArea，仍唯一 `<nav>`，8 子元素） | 命中（两版） |
| Workspaces 区 `regionArea` | `div.hHd-Xa_regionArea`（搜索框/高级搜索入口/View options/Add workspace/会话树挂载壳） | 命中（两版） |
| 注入位置 | rc.1：bar 前邻 `newSession` 后邻 `nav.panelList`；rc.5：bar 挂根列、前邻 `newSessionRow` 后邻 `scrollRegion` | 命中（两版） |
| 钉底锚 `footArea` | rc.5 `footArea` 根列末位（footerActions+settingsArea，软锚点） | 命中 |
| 窄轨标记 | root 附加 `hHd-Xa_collapsed`（56px 列宽实测），tab 栏 `data-rail=true` display:none | 命中（两版） |

**失配模拟演练结果**（2026-11-24，隔离 profile）：

- 把 Workspaces 区锚点键改写为不存在键（`fdxMissingWorkspaceKey`）链入重启：tab 栏零注入、零样式注入、localStorage 零写入、零未捕获异常，侧栏官方原生形态完整（导航 8 项/新会话/搜索框均在位）；console warn 精确含失配锚点名（`fdxMissingWorkspaceKey([class*="fdxMissingWorkspaceKey"]) 未命中`）。
- 演练曾抓到一个实现缺陷并已修复：失配告警原为「全局 warn-once」，client 早于侧栏布局挂载的启动瞬态（列未命中）会把限流消耗掉，真失配的锚点名反而进不了日志。现行为：侧栏列未挂载走 **15s 静默宽限期**（首见缺失起表、超时才按失配告警；含首见分支漏 `return` 落穿告警的返工），列存在后的失配**按锚点名限流**（同锚只 warn 一次，命中恢复复位，不同锚各自报）。修复后健康路径启动零告警、失配路径 warn 精确含改写键名。

**升级失配重钉步骤**（表现 = 侧栏无 tab 控件 + console warn 含失配锚点名）：

1. 打开 dsh web，console 读 warn 里的失配锚点名（形如 `regionArea([class*="regionArea"]) 未命中`）。
2. 在安装版 bundle 中核对键名：`grep -o 'SidebarRoot_module_css_default\.[A-Za-z0-9_]*' /usr/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-client-ui-sidebar/lib/client.js | sort -u`（或对应包），确认旧键名是否改名、结构顺序是否变化。
3. 修改 `client.js` 顶部 `SEL` 中对应选择器为新键名（保持 `[class*="<键名>"]` 子串匹配形态，勿钉哈希前缀）；若结构顺序变化（nav 不再是 root 直子），同步调整 `ensure()` 的 root 推导。
4. `node --check client.js` 后按下方「验收」从零重装走查；warn 消失、tab 控件出现即重钉完成。

## 与共装注入插件的共存

- `fenix-dsh-settings-dock`：同用 `[class*="sidebarCol"]` 测量列几何定位。本插件只改官方容器 display，不改列几何；dock 的 rAF 重测自动跟随。
- `fenix-dsh-session-advanced-search`：注入点在 Workspaces 区搜索框内。本插件只切换 `regionArea` 的 display，不触碰其挂载点；「工作区」tab 下高级搜索入口原位可用。
- 三方 MutationObserver 各自只维护自有元素，互不写对方 DOM。

## 验收（plugin-rollout 口径）

真机安装与验收沿用 `spec/knowledge/domains/plugin-rollout/` 能力口径：隔离验证 profile（临时 `DSH_HOME` + 独立端口、`pnpm add link:` 链接本分支、`cordis.patch.yml` 以 `- insert:` 注册、复刻 live 关键面含 `dsh-plugin-loopback-trust` 与 `--trusted-host` 参数）+ playwright-cli 全 Scenario 走查；断言一律真实运行时实测值 + 条件轮询。

验收清单（对应 specs/sidebar-tabs，**2026-11-24 隔离 profile 全部实测通过**，13 场景）：

1. 注入成功+无记忆缺省：展开态侧栏顶部出现「功能 / 工作区」控件（前邻新会话按钮、后邻全局导航）；缺省「工作区」活动态；品牌区、新会话按钮、全局导航 8 项、Account 菜单行为不变；零控制台错误。
2. 切到功能：导航 8 项完整可见可点（点击「配置」实测主面板切换）、Workspaces 区互斥隐藏、aria-selected 翻转、localStorage 记忆写入。
3. 切到工作区：搜索框/高级搜索入口/View options/Add workspace/会话树完整可见可交互、导航整体隐藏（8 项含末项「更多」，2026-11-25 修订）。
4. 独立滚动保持：工作区列表 scrollTop=80 → 切功能 → 切回，scrollTop 保持 80、DOM 节点同一（内容稳定窗口内实测；对照实验证实官方列表自身有内容churn导致的归零，与切换无关）。
5. 官方重渲染后状态维持：功能活动态下新建会话（官方重渲染）后 tab 栏在位、状态不被冲掉。
6. 收起态隐藏+展开恢复：显式「Collapse sidebar」收起（root 带 collapsed 类、列宽 56px 实测）tab 栏 display:none（data-rail=true）、窄轨官方内容正常；展开后恢复记忆 tab。响应式视口收窄触发的窄轨同行为。
7. 刷新恢复：选「功能」→ reload → 「功能」恢复活动态。
8. 非法值缺省：localStorage 写入 `bogus-value` → reload → 缺省「工作区」。
9. 常显保障+高级搜索可用：两态切换中新会话按钮与 Account 菜单始终可见；高级搜索入口点击在内容区打开 iframe 视图（`/session-advanced-search`，1120px 宽实测）。
10. 共装回归：settings-dock 样式注入两态在位；dock 停靠几何完好（Settings 模态 dockLeftVar=280px=侧栏列右缘实测）；advanced-search 挂载点经两态反复切换不破坏。
11. localStorage 禁用降级：阻断 `Storage.setItem` 后点击「功能」不抛错（零 pageerror）、会话内切态生效；重载回缺省「工作区」（无持久化）。
12. 部分失配回退：Workspaces 区锚点键改写为不存在键 → 零注入/零样式/零存储写入/零异常，warn 精确含失配锚点名（见上方演练结果）。
13. `enabled=false` 零动作：loader 清单移除 insert 条目重启 → `/plugins/??fenix-dsh-sidebar-tabs/client.js` 404、页面无 tab 栏、无样式注入、localStorage 无键。

钉底常显回归（**2026-11-25 live 真机实测通过**；2026-11-24 首版误将导航末项钉底，2026-11-25 用户澄清两「更多」职责后重做）：

14. 两「更多」职责区分：功能 tab 下导航 8 项按官方序聚簇（apps-add「更多」为普通末项，无钉底）；工作区 tab 下导航整体隐藏（apps-add「更多」不可见）；footArea「更多」（ellipsis 图标，Account 菜单触发钮）两态常显。
15. footArea 钉底同位：功能/工作区两 tab 态下 footArea bottom 均为 714（列底 720，1280×720 实测）；功能 tab 无上浮（首版缺陷 footTop=468 不复现）。
16. footArea「更多」可点性：点击正常弹出 Account 菜单，Escape 关闭。
17. 窄轨往返：Collapse→窄轨全容器官方原生排列、钉底内联全清；Open sidebar→展开后钉底重贴、记忆 tab 恢复。
18. 控制台零新增告警（仅既有插件 advanced-search/dashboard-bridge 的锚点告警，与本插件无关）。

原始证据（快照/JSON/截图）存档：`.fenix/verify-evidence/add-sidebar-tabs-plugin/`。

设置总开关走查（**2026-11-30 隔离 profile 实测通过**，dsh 0.2.2-rc.5 装机面，
specs/sidebar-tabs 本 delta 全 Scenario，证据 `.fenix/verify-evidence/add-sidebar-tabs-toggle/`）：

- 缺省启用与 0.1.0 一致（注入在位、缺省「工作区」、零存储写入）；第 7 行渲染于既有 6 行之后；
- 开→关即时卸载（tab 栏与 style 消失、工作区回菜单下方、两容器内联 display 与
  footArea 钉底 margin 全清、`fenix-dsh-sidebar-tabs.tab` 零新增写入）；关→开即时
  重挂载（记忆 tab func/workspace 双向恢复实测）；关→开→关往复 2 轮零残留
  （style 恒 1/0、`fdx-sbt-*` 节点归零、内联全清）；
- 禁用态刷新零加载（DOM 零痕迹、无 style、记忆键不写入、console 零告警）；持久化跨刷新保持；
- 门控容错真机实测：损坏 JSON / 非对象（`[]`）/ 非布尔（`"off"`）均按启用完整运行；
- 宿主清单移除（loader 不装载）零加载零痕迹；sidebar-tabs 缺席时开关行死开关
  降级无报错（关闭记录写盘、其余行不受影响）；
- 共装回归（settings-dock / session-advanced-search / auth / 本插件新版 +
  chat-polish 0.5.0）：既有 6 开关与快捷登录组在本开关往复前后互不破坏，dock 停靠在位。

## 已知限制

- 官方若对 Workspaces 区做条件卸载/虚拟化，自愈重贴可能闪断一帧，属可接受视觉抖动；不阻塞官方渲染。
- tab 文案为中文直出（「功能」「工作区」，不走官方 i18n），与仓内插件先例一致。
- 官方未来自带侧栏 tab 化时会出现双份 UI，届时停用本插件即可（`enabled=false` 零动作）。
