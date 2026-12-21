# 侧栏顶部功能/工作区双 Tab 切换
<!-- knowledge: capability=sidebar-tabs rev=3
     sources=spec/changes/add-sidebar-tabs-plugin,spec/changes/add-sidebar-tabs-toggle,spec/changes/add-plugin-presence-gated-toggles -->

dsh web 侧栏顶部「功能 / 工作区」双 tab 分段控件（插件 fenix-dsh-sidebar-tabs）：把全局功能导航与 Workspaces 区两类异质内容按使用心智分区直达，纯浏览器侧展示层注入、零破坏官方行为；带跨插件设置总开关控制注入整体启停。

## 规则

### 插件形态与注册

- fenix-dsh-sidebar-tabs 为零构建双半插件：`index.js` 空 `apply()`（Host 半仅需可加载）、`client.js` 纯浏览器侧注入、`cordis.patch.yml` 仅 `- insert:` 注册；`engines.dsh` 钉 0.2.x、`dsh.client.platform=web`、无新增依赖。

### 设置总开关（跨插件联动，契约见 [ADR-010](../../adr/ADR-010-cross-plugin-toggle-linkage-contract.md)）

- 总开关行由 fenix-dsh-chat-polish 承载：「Fenix 插件」设置分区「Deepseek Harness UI调整」分组卡片内、既有 6 个打磨功能行之后的第 7 行，featureId 固定 `sidebar-tabs`，名称与说明为中英双语词条、跟随宿主语言。该行按本插件 client 半在场显隐（协议见 [plugin-interop/plugin-presence-protocol.md](../plugin-interop/plugin-presence-protocol.md)）：client 半不在场（未安装、宿主清单停用、加载失败或旧版无在场公告）时该行隐藏且不报错；client 半存活即渲染——功能开关为关（门控禁用）不构成不在场，该行是重新启用的唯一入口，MUST NOT 因功能开关为关而隐藏。
- 开关状态真相源 = localStorage 键 `fenix-chat-polish.toggles`（chat-polish 所有）的 `sidebar-tabs` 项，只记录非默认（关闭）项，缺省即开启，向前兼容免迁移；持久化与损坏/存储不可用降级口径与该分组既有开关一致。
- 本插件 client 半接入跨插件在场公告：`apply` 装配入口即公告在场（判据 = client 半存活，与启用门控解耦），门控禁用态零注入轻常驻仍公告——否则开关行随功能关闭消失且无法再开启；运行期 deactivate（门控事件关）不撤销；dispose（含 HMR 换代）时撤销。
- sidebar-tabs 装配期只读门控（不写该键）：严格 `sidebar-tabs === false` 判禁用；键缺失/空串/值非 JSON 对象/无该键/值非布尔/localStorage 读取抛错——任一情形一律视为启用，与未装 chat-polish 时行为一致，不构成反向硬依赖。
- 门控为禁用时装配期早退零加载：不注 tab 栏与 style 标签、不启动任何 MutationObserver、不写任何 localStorage 键（含 `fenix-dsh-sidebar-tabs.tab`）、零 warn/error 日志，侧栏与未安装本插件一致（官方默认布局：全局导航在上、Workspaces 区在其下方同列滚动）。
- 运行中切换即时生效（无需刷新）：chat-polish toggleStore 在 `sidebar-tabs` 项落盘后向 `window` 同步派发 CustomEvent `fenix-sidebar-tabs:enabled`（detail `{ enabled: boolean }`；宿主缺 CustomEvent 构造器时降级普通事件对象派发），事件名常量在两插件各自定义、注释互指。
- 启用事件（false→true）：走与冷启动同源的装配路径（锚点发现 → 注入 style 与 tab 栏 → 启动自愈观察器 → 恢复记忆 tab 或缺省「工作区」），入口复位装配瞬态（15s 宽限起始时间戳、最近命中锚点快照）；锚点失配走既有失配回退语义（零注入、按锚点名限流 warn、15s 挂载宽限）。
- 禁用事件（true→false）：执行卸载 teardown——摘除 tab 栏与 style 标签、断开全部 MutationObserver 与定时器、清除两容器内联 display 与 footArea 钉底 margin-top、清除本插件挂载痕迹（dataset 等），侧栏恢复官方默认布局；卸载零残留（无 style 标签堆积、无 observer 泄漏、无内联样式残留）；往复切换幂等（同态重复事件忽略）。
- 卸载 teardown 与宿主 dispose 全清路径同源，但不置永久 disposed、不移除联动事件监听；宿主卸载本插件（ctx dispose）时既有 dispose 全清执行且联动监听一并移除。
- 运行期挂载/卸载 MUST NOT reparent 或破坏官方 React 管理子树，与 display 级切换纪律一致。
- 联动为单窗口内生效：其他标签页改开关不经 storage 事件联动，本页刷新后自然一致。

### 注入位置与锚点签名

- tab 分段控件注入在侧栏顶部：品牌区与「新会话」按钮之后、全局导航之前；标签中文直出「功能」「工作区」（role=tablist/tab + aria-selected，不走官方 i18n）。注入 MUST NOT 破坏上下相邻官方元素（品牌区、新会话按钮、全局导航、Account 菜单）的功能与点击行为。
- 全部锚点用 CSS-modules 键名子串匹配（类值带构建哈希前缀、升级漂移、键名稳定，禁钉哈希前缀）：侧栏列 `[class*="sidebarCol"]`、全局导航容器 `nav[class*="panelList"]`（侧栏根直下唯一 `<nav>`）、Workspaces 区容器 `[class*="regionArea"]`；另要求结构完整性——nav 的父元素包含 regionArea（即侧栏根识别成功）。
- 侧栏根（SidebarRoot）子元素顺序：品牌区 logoRow → 新会话按钮容器 controls → 全局导航 panelList → Workspaces regionArea → 底部 footArea；窄轨时 root 附加 collapsed 类。签名实证基线为 dsh 0.2.2-rc.1。
- 全部必需锚点命中才注入；缺任一即走失配回退。

### 分区切换与状态自愈

- tab 切换 = 两容器内联 display 级可见性切换（隐藏方 `display:none`、显示方移除内联 display），MUST NOT reparent 官方 React 管理子树；两区块保持各自独立纵向滚动位置，隐藏侧官方照常渲染，切换不改两区块内部官方交互行为。
- 「功能」tab = 全局导航 8 项可见、Workspaces 区互斥隐藏；「工作区」tab = 反向；Workspaces 区既有官方功能（搜索框、高级搜索入口、View options、Add workspace、会话树）在「工作区」tab 下全部可用。
- 注入态由 MutationObserver 双通道自愈：documentElement 子树 childList（官方重渲染重建 nav/regionArea 后重贴 display 状态并把 tab 栏重插回 nav 之前）+ 侧栏根 class 属性（收起/展开翻转同步）；一次 mutation burst 经 microtask 去抖合并为一次维护；锚点恢复命中后自动重新注入。

### 选择记忆

- localStorage 键 `fenix-dsh-sidebar-tabs.tab`，值 `'func'` 或 `'workspace'`；重启 dsh web 或刷新页面恢复上次选择。
- 无记录或值非法 → 缺省「工作区」；持久化失败（如存储被禁用）不抛错，退化为本次会话内记忆。

### 收起态与常显

- 侧栏收起 56px 窄轨时 tab 栏不渲染、两容器恢复官方现状可见性，窄轨行为与官方一致；展开后恢复记忆 tab。响应式视口收窄触发的窄轨同语义。
- 「新会话」按钮与底部 Account/设置区不在 display 切换目标内，两种 tab 态常显、位置行为不变。

### 失配回退、启动宽限与清单级停用

- 任一必需锚点未命中 → 零注入（不注 tab 栏、不注 style、不动任何官方元素）、零异常，侧栏保持官方原生形态。
- 失配告警为 warn 级且含失配锚点名，按锚点名限流：同锚只 warn 一次、命中恢复即复位、不同锚各自报；启动瞬态 MUST NOT 消耗限流吞掉真失配的锚点名。
- 侧栏列元素未挂载（应用启动中/无侧栏页面）走 15s 静默宽限期：首见缺失起表静默等待、超时仍缺才按失配告警；健康路径启动零告警噪声。
- 宿主插件清单级停用（`enabled=false`）零动作：loader 不装载插件，client 半不出现在 `/plugins/` 组合 bundle（该 URL 404），零注入、零样式、不写 localStorage，侧栏与未安装一致；与设置总开关禁用（门控早退）是两条独立停用路径。

### 主题与共装共存

- 颜色全部引用 dsh 官方 CSS 变量 token：轨道 浅 `--dsw-static-neutral-bluish-150`/暗 bluish-850；活动块 `--dsw-specific-sidebar-nav-item-active`（与官方导航项活动态同源）；文字 `--dsw-alias-label-*`；指示条 浅 `--dsw-static-deepseek-500`/暗 deepseek-400；暗主题标记 `body[data-ds-dark-theme]`，随官方暗/浅主题自适应。
- 与 fenix-dsh-settings-dock 共装：两者同用 `[class*="sidebarCol"]`；本插件只改官方容器 display、不改列几何，dock 的 rAF 重测自动跟随。
- 与 fenix-dsh-session-advanced-search 共装：其注入点在 Workspaces 区搜索框内；本插件只切 regionArea 的 display、不触碰其挂载点，「工作区」tab 下高级搜索入口原位可用。
- 三方 MutationObserver 各自只维护自有元素，MUST NOT 互写对方 DOM。

### 升级重钉纪律

- 失配表现 = 侧栏无 tab 控件 + console warn 含失配锚点名。重钉步骤：读 warn 锚点名 → 在安装版 bundle grep 核对 CSS-modules 键名（`SidebarRoot_module_css_default.*` 等）→ 修改 `client.js` 顶部 `SEL` 对应选择器（保持 `[class*="<键名>"]` 子串形态；结构顺序变化时同步调整 root 推导）→ `node --check` 后按 plugin-rollout 口径从零重装走查。
- 重钉步骤经失配演练验证有效：锚点键改写为不存在键时零注入/零样式/零存储写入/零异常，warn 精确含改写键名。

## 代码锚点

- 主实现：`fenix-dsh-sidebar-tabs/client.js`（锚点发现、注入、display 切换、记忆、自愈、失配回退全部逻辑；顶部 `SEL` 为升级重钉第一修缝点；`readGate()` 门控读取、`activate()`/`deactivate()` 可逆挂载/卸载状态机、`SIDEBAR_TABS_EVENT` 联动监听、`PRESENCE_KEY`/`PRESENCE_EVENT` 在场公告与撤销）。
- 联动契约发布端与开关行：`fenix-dsh-chat-polish/client.js`（FEATURES 第 7 行与 `requires`、`FEATURE_IDS` 白名单接入、toggleStore 对 `sidebar-tabs` 项的联动事件派发、按登记表过滤显隐）。
- 注册与形态：`fenix-dsh-sidebar-tabs/package.json`（exports 三入口、engines 钉 0.2.x、platform=web）、`fenix-dsh-sidebar-tabs/cordis.patch.yml`（insert 注册）、`fenix-dsh-sidebar-tabs/index.js`（Host 半空 `apply()`）。
- 守卫测试：`fenix-dsh-chat-polish/tests/client.test.mjs`（第 7 行渲染与双语词条、开关只记关闭项、派发事件名与 detail 形态断言）、`fenix-dsh-sidebar-tabs/tests/presence.test.mjs`（node:test 零依赖源码契约：apply 装配入口公告、dispose 撤销、常量串）。
- 签名字证与重钉指引：`fenix-dsh-sidebar-tabs/README.zh.md`（实锚命中记录、失配演练结果、重钉步骤、设置总开关段）；跨插件契约文档：`fenix-dsh-chat-polish/README.zh.md`（「跨插件联动契约」小节）。
- 真机验收证据：`.fenix/verify-evidence/add-sidebar-tabs-plugin/`（13 场景隔离 profile 走查快照/JSON/截图）、`.fenix/verify-evidence/add-sidebar-tabs-toggle/`（总开关联动全 Scenario 走查与共装回归证据）。

## 溯源

- 2026-11-24 add-sidebar-tabs-plugin（spec/changes/add-sidebar-tabs-plugin/）— 新建本页：tab 栏注入位置与锚点签名、display 级分区切换与自愈、选择记忆、收起态/常显、失配回退（按锚点名限流 + 侧栏列 15s 挂载宽限）与 enabled=false 停用语义。
- 2026-11-30 add-sidebar-tabs-toggle（spec/changes/add-sidebar-tabs-toggle/）— 修订本页：新增「设置总开关（跨插件联动）」规则组——开关行位置与语义、门控读取容错缺省启用、禁用态零加载、window CustomEvent 即时挂载/卸载与卸载零残留；废除「无业务配置项；唯一开关 = 插件清单 enabled」规则（清单级停用保留为独立停用路径）。
- 2026-12-21 add-plugin-presence-gated-toggles（spec/changes/add-plugin-presence-gated-toggles/）— 修订本页：开关行显隐口径改为按 client 半在场（不在场即隐藏且不报错；门控禁用不构成不在场，重开入口不死锁），废除「行恒渲染、不做存在性探测」口径；新增 client 半在场公告接入（apply 装配即公告、门控禁用仍公告、运行期 deactivate 不撤销、dispose 撤销）。
