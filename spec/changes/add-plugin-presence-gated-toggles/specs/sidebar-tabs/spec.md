# sidebar-tabs — 侧栏功能/工作区切换（delta：联动行按 client 半在场显隐）

> 本 delta 修订活跃快照 `spec/changes/add-sidebar-tabs-toggle/specs/sidebar-tabs/spec.md` 中「设置总开关行（UI调整分组）」需求与第 7 行显隐相关的条款、场景：原「未安装或在宿主清单中停用时，该行仍渲染且不报错（……不做存在性探测）」口径被按 client 半在场显隐取代（评审修补：原口径与本变更目标直接矛盾）。在场公告协议本身见本变更 `specs/plugin-presence-protocol/spec.md`。

## MODIFIED Requirements

### Requirement: 设置总开关行（UI调整分组）

fenix-dsh-chat-polish 的「Fenix 插件」设置分区 SHALL 在「Deepseek Harness UI调整」分组卡片（`data-fdx-polish-group='dsh-ui'`）内、既有 6 个功能行之后新增第 7 个开关行，featureId 固定 `sidebar-tabs`：行内含功能名与一句话说明（中英双语，跟随宿主语言设置，与既有 `uiText` 词条机制同构）与开关控件（复用既有 ToggleControl）。该行语义：**开（缺省）= fenix-dsh-sidebar-tabs 的侧栏「功能 / 工作区」双 tab 分段控件按其既有行为运行；关 = 该插件注入行为整体停用，侧栏恢复 dsh web 官方默认布局（无 tab 控件、Workspaces 区在全局导航下方）**。

开关状态接入既有 toggleStore（localStorage 键 `fenix-chat-polish.toggles`，JSON 只记录非默认（关闭）项；缺省即开启，向前兼容免迁移），并 SHALL 满足：

- 切换即时生效：无需刷新页面，开关后侧栏形态立即切换（联动机制见「运行中即时挂载与卸载」需求）；
- 持久化与降级口径与既有 6 开关完全一致：持久化值跨刷新与浏览器重启保持；JSON 损坏/未知键按开启容错；localStorage 不可用时降级为当前会话内生效并一次性 console.warn，不抛未处理异常；
- fenix-dsh-sidebar-tabs 的 client 半不在场（未安装、宿主清单停用、加载失败或旧版无在场公告）时，该行隐藏且不报错；client 半存活时该行渲染——**功能开关为关（门控禁用）不构成不在场**，该行是重新启用的唯一入口，MUST NOT 因功能开关为关而隐藏（在场公告协议见本变更 `plugin-presence-protocol`）；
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

#### Scenario: sidebar-tabs client 半不在场隐藏

- **WHEN** 宿主未安装或停用 fenix-dsh-sidebar-tabs（client 半未加载或已 dispose），用户打开设置分区
- **THEN** 该行不渲染，分区面板无报错、其余行行为不变

#### Scenario: 门控禁用态行仍渲染（重开入口不死锁）

- **WHEN** fenix-dsh-sidebar-tabs client 半存活但功能开关为关（门控禁用零注入轻常驻）
- **THEN** 该行渲染，切换为开即时启用（走既有联动激活路径）
