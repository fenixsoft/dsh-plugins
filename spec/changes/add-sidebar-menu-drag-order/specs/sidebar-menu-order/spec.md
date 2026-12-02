# SPEC：侧栏功能菜单拖动排序（sidebar-menu-order）

> 界面交互形式参照：「工作区」页会话行官方拖动排序（dsh `dsh-client-ui-workspace/src/client/rows/Rows.tsx` 整行拖动 + before/after 插入指示线）。能力域归属：sidebar-navigation。

## ADDED Requirements

### Requirement: 菜单行拖动排序交互
侧栏「功能」页全局导航菜单（`nav.panelList`）内的面板入口行 SHALL 支持整行拖动排序：用户按住任一面板入口行拖动（无独立拖拽把手），其他面板入口行 SHALL 保持可落置；光标位于目标行上半时该行上缘 SHALL 出现 before 插入指示线、下半时下缘 SHALL 出现 after 插入指示线；释放后被拖行 SHALL 落位到指示线位置。拖动落位 MUST NOT 改变任何入口行的点击、Tooltip、unpin 按钮行为。「更多」行（`button[aria-haspopup="menu"]` 所在行）MUST 固定在菜单末位：不可拖动、不可作为落置目标。

#### Scenario: 拖动入口行到目标行下半
- **WHEN** 用户把入口行 A 拖到入口行 B 的下半（after 指示线出现）并释放
- **THEN** A 落位到 B 之后，菜单视觉顺序立即更新，且本次拖动不触发任何面板打开

#### Scenario: 「更多」行不可拖不可落
- **WHEN** 用户尝试拖动「更多」行，或把任意入口行拖到「更多」行上释放
- **THEN** 「更多」行不出现在指示线、顺序不变化，「更多」行自身不发起拖动

### Requirement: 顺序持久化与降级
拖动落位后的菜单顺序 SHALL 写入 localStorage 键 `fenix-dsh-sidebar-menu-order.order`（值为面板 id 的 JSON 有序数组），刷新或重启 dsh web 后 SHALL 恢复该顺序。读取时遇键缺失、JSON 损坏、值类型非法 MUST 回退官方默认顺序且不抛错；localStorage 不可用（存储被禁用/写入抛错）MUST 降级为会话内记忆且不抛错。记忆数组未收录的面板 id（官方新增面板、pin/unpin 后重新出现的入口）MUST 按官方相对顺序追加在已收录项之后，「更多」行不进入记忆数组。

#### Scenario: 刷新后顺序保持
- **WHEN** 用户拖动菜单形成新顺序后刷新页面
- **THEN** 菜单按记忆顺序渲染，localStorage 中可读到拖动时写入的有序数组

#### Scenario: 记忆损坏回官方顺序
- **WHEN** `fenix-dsh-sidebar-menu-order.order` 的值为损坏 JSON 或非数组类型，页面加载
- **THEN** 菜单按官方默认顺序渲染，无异常抛出；下次拖动落位后记忆被新顺序覆写

#### Scenario: 存储不可用降级
- **WHEN** localStorage 读取或写入抛错（存储被禁用），用户在本次会话内拖动菜单
- **THEN** 本次会话内顺序按拖动结果保持、不抛错，刷新后回官方默认顺序

### Requirement: 显示层重排与状态自愈
视觉重排 SHALL 仅通过行元素内联 CSS `order` 实现（panelList 为 flex 列容器），MUST NOT reparent、搬移或插入删除官方 React 管理的 DOM 节点。`draggable` 属性与 `order` 内联样式由插件补挂，官方重渲染（会话增删、面板注册变化、布局切换等触发）冲掉后 MUST 经 MutationObserver 自愈重贴；官方重渲染完成后菜单 SHALL 保持记忆顺序且拖动能力不丢失。

#### Scenario: 官方重渲染后顺序与拖动能力保持
- **WHEN** 用户拖动排序后触发官方侧栏重渲染（如新建/删除会话、pin/unpin 操作）
- **THEN** 菜单仍按记忆顺序渲染，入口行仍可拖动，无样式或属性残留错乱

#### Scenario: pin/unpin 后顺序收敛
- **WHEN** 用户把已排序的入口行 unpin（进入「更多」菜单）再重新 pin 回导航
- **THEN** 该行回到记忆顺序中的相对位置；记忆中无其位置的（如官方新增面板）按官方相对顺序追加在已收录项之后

### Requirement: 官方行为零破坏
本插件 MUST NOT 改变官方侧栏任何既有行为：入口行点击打开面板、Tooltip、unpin 按钮、pin/unpin「更多」菜单、「更多」菜单内打开未 pin 入口、底部 Account/设置区、新会话按钮、「工作区」页会话树全部行为保持官方现状。收起窄轨（collapsed）形态下菜单为竖排图标行，拖动排序 SHALL 同样可用且与展开态共用同一份记忆顺序。

#### Scenario: 点击与拖动互不干扰
- **WHEN** 用户在入口行上执行普通点击（未达拖动阈值）
- **THEN** 对应面板正常打开，行为与未装本插件一致；拖动释放后不误触面板打开

#### Scenario: 收起窄轨拖动与展开恢复
- **WHEN** 侧栏收起为窄轨后在图标行上拖动排序，再展开侧栏
- **THEN** 窄轨拖动生效且写入同一记忆，展开后菜单按该顺序渲染

### Requirement: 锚点失配零注入回退
必需锚点（全局导航容器等，选择器以 CSS-modules 键名子串形态钉死）任一未命中时 MUST 零注入：不贴 order 样式、不补 draggable 属性、不挂任何事件监听、不写任何 localStorage 键、零异常，侧栏保持官方原生形态；失配告警 MUST 为 warn 级且含失配锚点名，按锚点名限流（同锚只报一次、命中恢复即复位）；侧栏列未挂载（应用启动中）走 15s 静默宽限期，健康路径启动零告警噪声。

#### Scenario: 锚点失配演练
- **WHEN** 把插件内某一锚点键名改写为不存在的键后加载页面
- **THEN** 零注入、零样式、零存储写入、零异常，console 出现含该失配锚点名的 warn 且只报一次

### Requirement: 共装共存
本插件 MUST 与仓内既有注入插件共存互不破坏：fenix-dsh-sidebar-tabs（功能/工作区 tab 切换只改 nav 与 Workspaces 区 display，nav 隐藏时拖动交互天然不可达，两 tab 态下记忆顺序一致）、fenix-dsh-settings-dock（侧栏列几何停靠）、fenix-dsh-session-advanced-search（Workspaces 区搜索框内注入）。各方 MutationObserver MUST 只维护自有元素，MUST NOT 互写对方 DOM。

#### Scenario: 与 sidebar-tabs 共装的 tab 切换回归
- **WHEN** 与 fenix-dsh-sidebar-tabs 共装，用户在功能/工作区两 tab 间往返切换后再拖动菜单
- **THEN** tab 切换行为与记忆 tab 恢复不受影响，功能 tab 下拖动排序正常且顺序与切换前一致

#### Scenario: 三插件共装回归
- **WHEN** fenix-dsh-settings-dock 与 fenix-dsh-session-advanced-search 同时启用
- **THEN** 设置坞停靠定位与高级搜索入口行为不变，菜单拖动排序互不干扰
