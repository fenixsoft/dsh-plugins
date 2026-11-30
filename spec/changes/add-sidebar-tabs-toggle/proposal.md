# 提案：侧栏功能/工作区切换总开关（add-sidebar-tabs-toggle）

## Why

fenix-dsh-sidebar-tabs 注入的侧栏「功能 / 工作区」双 tab 分段控件目前**恒开启、无任何用户级开关**（该插件无业务配置项，唯一开关是 dsh 插件清单 enabled，普通用户在 dsh web 内不可达）。用户希望在「Fenix 插件」设置分区的「Deepseek Harness UI调整」分组下有一个总开关：开 = 出现该 tab 控件、菜单功能与工作区分区直达；关 = 这部分代码完全不加载/完全卸载，侧栏回到 dsh web 官方默认布局（工作区在菜单下方），与未装该插件时一致。

## What Changes

- **fenix-dsh-chat-polish（0.4.0 → 0.5.0）**：「Deepseek Harness UI调整」分组卡片新增第 7 个开关行 `sidebar-tabs`（中英双语名称与说明），接入既有 toggleStore（`fenix-chat-polish.toggles`，只记非默认项，默认开）；开关切换即时生效；toggleStore 对该 featureId 的变更向 `window` 派发 CustomEvent，作为跨插件联动契约的发布端。
- **fenix-dsh-sidebar-tabs（0.1.0 → 0.2.0）**：新增启用门控——启动时读 `fenix-chat-polish.toggles` 的 `sidebar-tabs` 项（缺省/解析失败/存储不可用一律视为启用，行为与现状完全一致）；禁用时**零注入**（不注 tab 栏、不注 style、不启动 MutationObserver、不写任何 localStorage 键）；运行中收到联动事件即时挂载/卸载（卸载复用既有 dispose 式 teardown，恢复官方默认布局）；插件被宿主卸载（dispose）时联动监听一并移除。
- 无数据迁移；不改两插件的注册形态（cordis.patch.yml 不动）；不改官方 dsh 行为的其他部分；6 个既有打磨开关与「快捷登录」嵌入组不受影响。
- 不改 fenix-dsh-sidebar-tabs 的注入位置、锚点签名、display 切换、选择记忆、失配回退等既有行为（门控仅决定"这套行为是否运行"）。

## Capabilities

### New Capabilities

（无）

### Modified Capabilities

- `sidebar-tabs`：能力新增「设置总开关」需求组——开关行位置与语义、禁用态零加载与卸载恢复官方布局、启用门控读取与降级缺省、即时挂载/卸载联动、既有行为回归约束。既有能力快照：`spec/changes/add-sidebar-tabs-plugin/specs/sidebar-tabs/spec.md`（活跃）+ 知识页 `spec/knowledge/domains/sidebar-navigation/sidebar-tabs.md`（其「无业务配置项；唯一开关 = 插件清单 enabled」规则自本 SPEC 起修订，归档时回填知识页）。

## Impact

- 代码：`fenix-dsh-chat-polish/client.js`（FEATURES 清单、uiText 词条、toggleStore 派发联动事件）、`fenix-dsh-sidebar-tabs/client.js`（启动门控、挂载/卸载状态机、事件监听）。
- 文档与测试：两插件 `README.zh.md` 开关口径更新；`fenix-dsh-chat-polish/tests/client.test.mjs` 增补第 7 行与联动事件用例；sidebar-tabs 沿用真机走查验收（无单测目录），按 plugin-rollout 能力页口径出验收证据。
- 契约：跨插件 localStorage 契约键 `fenix-chat-polish.toggles`（featureId `sidebar-tabs`）+ window CustomEvent 联动事件（命名见 design.md D2）；fenix-dsh-chat-polish 未安装/键缺失时 sidebar-tabs 行为与 0.1.0 完全一致（缺省启用），不存在反向硬依赖。
- 风险面：sidebar-tabs 的挂载/卸载若不彻底会残留 display 内联或钉底 margin（回归官方布局失败）——验收清单含显式恢复断言；无其他系统受影响。
