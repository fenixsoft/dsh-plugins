# sidebar-tabs — 侧栏功能/工作区切换（delta：设置总开关）

> 仓库根无 `DESIGN.md`：界面约束来源 = 既有「Deepseek Harness UI调整」分组行形态（功能名 + 一句话说明 + 开关控件，client.js §设置分区 UI）+ DSH 官方主题令牌。开关行不加新视觉语言，只复用既有行组件与分组卡片。

## ADDED Requirements

### Requirement: 设置总开关行（UI调整分组）

fenix-dsh-chat-polish 的「Fenix 插件」设置分区 SHALL 在「Deepseek Harness UI调整」分组卡片（`data-fdx-polish-group='dsh-ui'`）内、既有 6 个功能行之后新增第 7 个开关行，featureId 固定 `sidebar-tabs`：行内含功能名与一句话说明（中英双语，跟随宿主语言设置，与既有 `uiText` 词条机制同构）与开关控件（复用既有 ToggleControl）。该行语义：**开（缺省）= fenix-dsh-sidebar-tabs 的侧栏「功能 / 工作区」双 tab 分段控件按其既有行为运行；关 = 该插件注入行为整体停用，侧栏恢复 dsh web 官方默认布局（无 tab 控件、Workspaces 区在全局导航下方）**。

开关状态接入既有 toggleStore（localStorage 键 `fenix-chat-polish.toggles`，JSON 只记录非默认（关闭）项；缺省即开启，向前兼容免迁移），并 SHALL 满足：

- 切换即时生效：无需刷新页面，开关后侧栏形态立即切换（联动机制见「运行中即时挂载与卸载」需求）；
- 持久化与降级口径与既有 6 开关完全一致：持久化值跨刷新与浏览器重启保持；JSON 损坏/未知键按开启容错；localStorage 不可用时降级为当前会话内生效并一次性 console.warn，不抛未处理异常；
- fenix-dsh-sidebar-tabs 未安装或在宿主清单中停用时，该行仍渲染且不报错（切换无可见效果，属预期降级，不做存在性探测）；
- 既有 6 个功能行、「快捷登录」嵌入组、其余设置分区行为 MUST NOT 因本行新增而改变。

#### Scenario: 开关行渲染与位置

- **WHEN** 用户打开「Fenix 插件」设置分区
- **THEN** 「Deepseek Harness UI调整」分组卡片内出现第 7 个开关行，位于既有 6 行之后，名称与说明为双语词条（zh：「侧栏功能/工作区切换」；en 对应英文），开关控件与既有行同款
- **AND** 既有 6 行文案、顺序、开关状态与「快捷登录」组（若在装）不受影响

#### Scenario: 开关切换即时生效并持久化

- **WHEN** 用户切换 `sidebar-tabs` 开关
- **THEN** 侧栏形态立即切换（无需刷新），状态写入 `fenix-chat-polish.toggles` 且只记录关闭态（默认开态不落盘）
- **AND** 刷新页面后侧栏形态与关闭前一致

#### Scenario: 存储降级

- **WHEN** localStorage 不可用（隐私模式/配额满）
- **THEN** 开关降级为当前会话内生效，控制台仅一次性 warn，无未处理异常；刷新后回缺省开启

#### Scenario: sidebar-tabs 缺席降级

- **WHEN** 宿主未安装或停用 fenix-dsh-sidebar-tabs，用户切换该开关
- **THEN** 分区面板无报错、其余行行为不变，侧栏无可见变化

### Requirement: 启用门控与禁用态零加载（sidebar-tabs 半）

fenix-dsh-sidebar-tabs 的 client 半 SHALL 在装配期读取启用门控：localStorage 键 `fenix-chat-polish.toggles`（JSON）的 `sidebar-tabs` 项。读取 SHALL 容错：键不存在、值非 JSON 对象、无 `sidebar-tabs` 键、值非布尔、localStorage 读取抛错——以上任一情形一律视为**启用**（与 0.1.0 行为逐字一致，不形成对 fenix-dsh-chat-polish 的反向硬依赖）。

门控为禁用（值为 `false`）时，client 半 SHALL 在注入任何内容前退出：不注入 tab 栏与 style 标签、不启动任何 MutationObserver、不写任何 localStorage 键（含 `fenix-dsh-sidebar-tabs.tab`）、不产生 warn/error 日志，侧栏与未安装本插件时一致（官方默认布局：全局导航在上、Workspaces 区在其下同列滚动）。

#### Scenario: 缺省启用与现状一致

- **WHEN** 全新环境安装本插件（`fenix-chat-polish.toggles` 无 `sidebar-tabs` 记录）
- **THEN** 侧栏出现「功能 / 工作区」双 tab 分段控件，注入位置、切换、记忆、自愈、失配回退行为与 0.1.0 逐字一致

#### Scenario: 禁用态启动零加载

- **WHEN** 开关为关（持久化值为 `false`）时刷新或重启 dsh web
- **THEN** 侧栏无 tab 分段控件、无本插件 style 标签，DOM 无本插件痕迹
- **AND** 官方默认布局生效：全局导航在上、Workspaces 区（搜索框/高级搜索/View options/Add workspace/会话树）在其下方
- **AND** 无 MutationObserver 运行、`fenix-dsh-sidebar-tabs.tab` 未被写入、console 无本插件 warn/error

#### Scenario: 门控读取容错

- **WHEN** `fenix-chat-polish.toggles` 值为损坏 JSON、非对象、或 localStorage 抛异常
- **THEN** 按启用处理，插件完整形态运行，无异常冒泡

### Requirement: 运行中即时挂载与卸载

开关切换 MUST NOT 要求刷新页面。fenix-dsh-chat-polish 的 toggleStore 在 `sidebar-tabs` 项变更时 SHALL 向 `window` 派发 CustomEvent（事件常量名见 design.md D2，`detail` 携带 `{ enabled: boolean }`）；fenix-dsh-sidebar-tabs SHALL 监听该事件并在运行期维护挂载/卸载状态机：

- **启用事件（false → true）**：执行与冷启动同源的装配路径（锚点发现 → 注入 style 与 tab 栏 → 启动 MutationObserver 自愈 → 恢复记忆 tab 或缺省「工作区」）；锚点失配时走既有失配回退语义（零注入、按锚点名限流 warn、15s 挂载宽限）。
- **禁用事件（true → false）**：执行卸载 teardown——摘除 tab 栏与 style 标签、断开全部 MutationObserver 与定时器、清除两容器内联 display 与 footArea 钉底 margin-top、清除本插件挂载痕迹（dataset 等），侧栏恢复官方默认布局；卸载后 MUST 残留零痕迹（无内联样式残留、无 observer 泄漏），且保留联动事件监听以支持再次启用。
- 卸载/重挂载 MUST NOT reparent 或破坏官方 React 管理子树，与既有「display 级切换、MUST NOT reparent」纪律一致。
- 宿主卸载本插件（ctx dispose）时，联动事件监听器 SHALL 一并移除，执行既有 dispose 全清路径。

#### Scenario: 运行中开→关即时卸载

- **WHEN** 插件运行中（tab 控件可见），用户在设置分区把 `sidebar-tabs` 开关切到关
- **THEN** tab 分段控件与注入 style 立即消失，全局导航与 Workspaces 区恢复官方默认可见性与布局（工作区在菜单下方），侧栏视觉与未装插件一致
- **AND** 官方导航、Workspaces 区、Account/footArea、新会话按钮功能与点击行为完好

#### Scenario: 运行中关→开即时挂载

- **WHEN** 禁用态下用户把 `sidebar-tabs` 开关切到开
- **THEN** tab 分段控件立即注入并生效（恢复记忆 tab；无记忆则「工作区」），自愈观察器启动
- **AND** 若此刻锚点失配（如官方升级），走既有失配回退：零注入、限流 warn，不抛错

#### Scenario: 卸载零残留与再次启用

- **WHEN** 开关关→开→关往复切换多次
- **THEN** 每次关闭后侧栏均恢复官方默认布局，无 style 标签堆积、无 observer 泄漏、无内联 display/margin 残留
- **AND** 每次开启后功能完整可用

#### Scenario: 插件宿主卸载清理

- **WHEN** dsh 宿主停用/卸载 fenix-dsh-sidebar-tabs 插件（ctx dispose）
- **THEN** 既有 dispose 全清执行（观察器断开、DOM teardown、style 摘除），联动事件监听器同步移除，无泄漏
