## ADDED Requirements

### Requirement: 联动开关按目标插件在场显隐

chat-polish 设置分区中带 `requires: '<插件包名>'` 的联动行 SHALL 仅在登记表含该包名时渲染：`sidebar-tabs` 行 `requires: 'fenix-dsh-sidebar-tabs'`，`pinned-tabs-empty-bar` 行 `requires: 'fenix-dsh-pinned-tabs'`。无 `requires` 的本插件自有功能行 MUST 恒按既有规则渲染。分区 SHALL 订阅 `fenix-plugin-presence` 事件实时重渲染（不刷新页面）。隐藏行 MUST NOT 清除或改写 localStorage 中既有的开关值——目标插件回到在场时该行以原值复现。末行样式（去除底部分隔线）MUST 按**过滤后**的可见行列表判定。`FEATURES` 常量与 `FEATURE_IDS` MUST 保持完整（toggleStore 初始化与 id 校验口径不变），过滤只在渲染期发生。

#### Scenario: 目标插件不在场时行隐藏

- **WHEN** `globalThis.__fenixPluginPresence` 不含 `fenix-dsh-pinned-tabs`
- **THEN** 设置分区不渲染 `data-fdx-polish-feature="pinned-tabs-empty-bar"` 行；其余行照常

#### Scenario: 目标插件在场时行显示

- **WHEN** 登记表含 `fenix-dsh-pinned-tabs` 与 `fenix-dsh-sidebar-tabs`
- **THEN** 第 7 / 8 两行均渲染，开关状态与行为与既有口径一致

#### Scenario: 运行中公告到达即时出现

- **WHEN** 分区已渲染（pinned-tabs 行隐藏）后收到 `fenix-plugin-presence` `{ name: 'fenix-dsh-pinned-tabs', loaded: true }`
- **THEN** pinned-tabs 行在不刷新页面的情况下出现；收到 `loaded: false` 后消失

#### Scenario: 隐藏行保值

- **WHEN** 用户曾把 `pinned-tabs-empty-bar` 关为 `false`，随后目标插件离场（行隐藏）再回到在场
- **THEN** 行复现时开关仍为关（localStorage `fenix-chat-polish.toggles` 中的值未被清除或改写）

#### Scenario: 末行样式按可见行判定

- **WHEN** `pinned-tabs-empty-bar`（FEATURES 末行）被隐藏
- **THEN** 可见列表的末行（`sidebar-tabs` 或其前一行）取末行样式，无悬空分隔线

#### Scenario: 登记表不可用时安全隐藏

- **WHEN** `globalThis.__fenixPluginPresence` 为 `undefined` 或非 `Set`
- **THEN** 两联动行隐藏，分区其余行正常渲染，无异常

#### Scenario: 旧版目标插件（无协议）配新版 chat-polish

- **WHEN** 目标插件为不包含协议公告的旧版
- **THEN** 对应联动行隐藏（判据取不到在场即隐藏），不抛异常
