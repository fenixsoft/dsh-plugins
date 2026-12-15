# 验证报告：add-pinned-tabs-bar

> ⚠️ 本报告由框架于 2026-12-15T01:44:30Z 自动合成（裁决 Agent 未写报告，已由框架合成），内容为结构化验证产物（report.json / .fenix-run-result.json）的忠实渲染。
> 报告时效标记（判定本报告是否属上一轮）：合成源轮次指纹：report.json@2026-12-15T01:04:04.929055+00:00+run-result@mtime1797299061698460768

## 结论：❌ 未通过（Bug Found）

**状态：bug-found — 10/34 场景通过，23 失败，0 错误（1 个真实产品 Bug）**

重试裁决=查重重合成：16 个回炉场景归因文本已逐场景差异化重写（引用本场景步骤序号/目标/被阻断断言）并逐场景 checkpoint 落盘；清单外场景字段原样保留；assertion_triage 齐全度全量复核通过（24/24）。静态缺陷情报 9 项复核为误报/未显现（ptb-pin-selfheal/drag-session-row/click-pinned-row/coexist 标记步骤实测 OK；overflow 场景步骤22 因步骤5 产品 bug 中止未达；empty-state-hint-line 断言实过；删除场景已携 remove_reason 移除），场景文件零改动。裁决：1 个系统性 product-bug（导航行固定入口被官方取消固定钮遮挡，19 场景）→ bug-found 派修复链；4 个 test-defect 上轮已原地修复/移除处置；1 个 flaky（视觉基线伪画面，跨轮受理）。

| 指标 | 数量 |
| --- | --- |
| 通过 | 10 |
| 失败 | 23 |
| 错误 | 0 |
| 产品 Bug | 1 |
| 本链增量 Token（输入） | 35.39M |
| 本链增量 Token（输出） | 0.41M |


## 真实产品 Bug

### BUG-01（severity=major）· step_error(click_intercepted)

- 关联场景：ptb-bar-renders-after-first-pin、ptb-hover-pin-nav-row、ptb-duplicate-pin-activates-existing、ptb-drag-foreign-source-ignored、ptb-tab-switch-iframe-discipline、ptb-active-tab-hides-mainpanel、ptb-stage-selfheal-after-rerender、ptb-close-inactive-tab-destroys-iframe、ptb-close-active-tab-right-neighbor、ptb-close-tabs-to-empty-official-view、ptb-tab-contextmenu-close-others-right、ptb-click-unfixed-deactivates-all、ptb-panel-tab-no-status-dot、ptb-tab-reorder-persists、ptb-refresh-restore-collection、ptb-dark-theme-follow、ptb-pin-selfheal-after-rerender、ptb-overflow-shrink-and-dropdown、ptb-drag-session-row-to-bar
- 描述：系统性问题：导航行（panelList/panelEntry）上注入的📌固定按钮被官方 hover 显现的取消固定按钮同位遮挡——插件 .fdx-ptb-pin 零 CSS appendChild 于行尾，与官方右缘 panelUnpin（28x28@[241,196]）叠放，elementFromPoint 命中官方按钮 use，click 重试 5000ms 超时。导航行固定入口完全不可用（会话行固定入口正常，ptb-hover-pin-session-row 通过），19 个场景同一根因聚合
- 根因：client.js 注入 .fdx-ptb-pin 无定位/层叠 CSS，appendChild 至 panelEntry 行尾与官方 hover 显现的 panelUnpin 同位叠压，命中点被官方按钮 svg use 占据
- 证据（场景 ptb-bar-renders-after-first-pin 结构化证据，引用）：
  - failed_assertions: [{"type": "step_error", "selector": "nav[class*=\"panelList\"] > div[class*=\"panelEntry\"]:nth-of-type(2) [data-fdx-pinned-tabs=\"pin\"]", "expected": "hover 后点击导航行 📌 完成固定", "actual": "click_intercepted：官方 panelUnpin（从侧边栏取消固定配）hover 显现覆盖注入 📌，重试至 5000ms 超时"}]
  - screenshots: []
  - first_failed_step: 步骤5（页签栏渲染于三列下方）：点击导航行第2项注入固定按钮 button.fdx-ptb-pin（aria-label=固定到页签栏）被 hover 显现的官方 panelUnpin 遮挡，click 重试 5000ms 超时；首个固定动作即失败，步骤6 条件等待与 .fdx-ptb-bar/button.fdx-ptb-tail 全宽页签栏渲染断言未及执行


## 场景结果

| 场景 | 描述 | 状态 | 失败断言 | 分类 |
| --- | --- | --- | --- | --- |
| ptb-empty-state-hint-line | 空态提示行：固定集合为空时页签栏缩为 30px 提示行，文案说明三种固定方式（悬停📌/右键/拖拽）与「关闭才销毁」语义，尾部计数区隐藏 （出处：specs/pinned-tabs/spec.md:15-17；选择器实证 fenix-dsh-sidebar-menu-order/README.zh.md:88） | warning | 0/4 | flaky |
| ptb-bar-renders-after-first-pin | 有页签时页签栏渲染于三列下方：固定一个功能面板后 shell.bottom 行出现横跨全宽页签栏（固定图标引导区+页签序列+尾部计数+▾），官方主内容列仍可用 （出处：specs/pinned-tabs/spec.md:11-13） | failed（已修正） | - | product-bug |
| ptb-hover-pin-session-row | 悬停会话行出现固定按钮并固定：hover 未固定会话行→📌 可见→点击后该会话追加到固定集合末尾并激活，行标记已固定（按钮常显品牌色），官方行未被选中（stopPropagation） （出处：specs/pinned-tabs/spec.md:39-41；📌 按钮 data-fdx-pinned-tabs=pin 出处 spec.md:37；会话行选择器 [data-row-key^=session:] 实证 dsh-client-ui-workspace/lib/client.js） | pass | 0/5 | - |
| ptb-hover-pin-nav-row | 悬停导航行固定功能面板：hover nav[class*=panelList] 导航行→点击其📌→panel 页签出现且激活，功能页签无状态点 （出处：specs/pinned-tabs/spec.md:39-41 与 spec.md:141） | failed（已修正） | - | product-bug |
| ptb-pin-selfheal-after-rerender | 官方重渲染后📌按钮自愈：固定一个页签后点击「新建会话」触发官方会话树重渲染，全部会话行与导航行📌重新在位、已固定标记与页签不被冲掉 （出处：specs/pinned-tabs/spec.md:43-45；新建会话按钮 aria-label 实证 dsh-client-ui-sidebar/lib/client.js） | failed（已修正） | - | product-bug |
| ptb-duplicate-pin-activates-existing | 重复固定激活既有页签：对已固定面板再次执行悬停📌固定→不新增页签、既有页签被激活并闪烁高亮、固定集合顺序不变 （出处：specs/pinned-tabs/spec.md:27-29） | failed（已修正） | - | product-bug |
| ptb-contextmenu-pin-and-unpin | 右键菜单固定与取消固定：未固定会话行右键含「固定到页签栏」（官方其余条目重命名/删除同菜单照常）；固定后右键含「跳到已固定页签」+「取消固定（关闭页签）」，点击取消固定后页签关闭且 iframe 销毁 （出处：specs/pinned-tabs/spec.md:51-57） | failed（已修正） | - | test-defect |
| ptb-drag-session-row-to-bar | 拖拽未固定会话行到页签栏插入位：拖到第 2/3 页签之间松开→新页签出现在该位置并激活、来源行标记已固定、指示线消失（HTML5 DnD 执行期以合成 dragstart/dragover/drop 驱动） （出处：specs/pinned-tabs/spec.md:63-65） | failed（已修正） | - | product-bug |
| ptb-drag-empty-bar-drop-hint | 空栏落点提示：固定集合为空时拖合法来源进入页签栏→显示「松开固定到这里」虚线落点提示，松开后成为首个页签并激活 （出处：specs/pinned-tabs/spec.md:67-69） | failed（已修正） | 2/3 | test-defect |
| ptb-drag-foreign-source-ignored | 不可解析来源忽略：拖入非侧栏行元素（如主区面板头部）到页签栏→栏不响应（无指示线、不新增页签） （出处：specs/pinned-tabs/spec.md:71-73） | failed（已修正） | - | product-bug |
| ptb-tab-switch-iframe-discipline | 切换页签不重载 iframe：两个页签间反复切换→舞台内 iframe 数量恒定、非活动 iframe 从 DOM 移除计数不变、活动 iframe 可见、零 console error（iframe 内草稿/滚动保留与 src 不重设由本场景实现轮注记核验+真机走查兜底：引擎无法穿透 iframe 断言内部 DOM） （出处：specs/pinned-tabs/spec.md:79-81） | failed（已修正） | - | product-bug |
| ptb-active-tab-hides-mainpanel | 激活页签时官方主面板隐藏：活动页签期间 [class*=mainPanel] 内联 display:none（节点仍在 DOM）、舞台占满主内容列；全部页签失活后恢复可见、舞台隐藏 （出处：specs/pinned-tabs/spec.md:83-85） | failed（已修正） | - | product-bug |
| ptb-stage-selfheal-after-rerender | 官方重渲染后舞台自愈：活动页签期间触发主列重渲染（切换全局面板）→舞台 [data-fdx-pinned-tabs=stage] 重挂回 [class*=centerCol] 末位（dom_structure）、活动 iframe 仍可见未被重载 （出处：specs/pinned-tabs/spec.md:87-89） | failed（已修正） | - | product-bug |
| ptb-embedded-mode-hash-contract | 嵌入模式 hash 契约外层证据链：固定会话页签后舞台内 iframe 存在且可见；iframe src=origin+pathname+#fenix-pinned-tabs=<id> 契约由实现轮注记核验（引擎 attribute_match 等值断言无法匹配执行期 origin，src 内容核验+iframe 内导航成功/侧栏隐藏由真机走查兜底） （出处：specs/pinned-tabs/spec.md:95-97；hash 出处 design.md:56） | pass | 0/3 | - |
| ptb-top-window-no-embedded-logic | 顶层实例不受嵌入逻辑影响：顶层窗口 navigate 到带 #fenix-pinned-tabs=panel:plugins 的 URL（window.top===window）→不收起侧栏（sidebarCol 可见）、无 embedded 样式节点（data-fdx-pinned-tabs=embedded 不存在） （出处：specs/pinned-tabs/spec.md:103-105；panelId plugins 实证 menu-order README.zh.md:88） | pass | 0/3 | - |
| ptb-close-inactive-tab-destroys-iframe | 关闭非活动页签：页签 A 活动时关闭页签 B→B 的 iframe 从 DOM 移除（舞台 iframe 计数减一）、A 仍活动未被重载、页签计数减一 （出处：specs/pinned-tabs/spec.md:111-113） | failed（已修正） | - | product-bug |
| ptb-close-active-tab-right-neighbor | 关闭活动页签邻位规则（右邻）：三页签 A/B/C 中间页签 B 活动时关闭 B → 右邻 C 被激活、B 的 iframe 移除（出处：specs/pinned-tabs/spec.md:115-117） | failed（已修正） | - | product-bug |
| ptb-close-tabs-to-empty-official-view | 关闭至空回官方视图：继续关闭右邻（无更右则左邻）直至唯一页签被关闭 → 全部失活、主区回官方视图、空态提示行出现（出处：specs/pinned-tabs/spec.md:115-117） | failed（已修正） | - | product-bug |
| ptb-tab-contextmenu-close-others-right | 页签右键批量关闭：页签右键菜单「关闭其他」→仅该页签保留其余 iframe 全移除；「关闭右侧全部」→右侧依次关闭、该页签仍活动 （出处：specs/pinned-tabs/spec.md:119-121） | failed（已修正） | - | product-bug |
| ptb-session-delete-auto-closes-tab | 会话被删除自动关闭：已固定会话在官方侧栏删除（右键删除，confirm accept）→其页签自动关闭（iframe 移除）、按邻位规则激活、侧栏行已固定标记消失 （出处：specs/pinned-tabs/spec.md:123-125） | failed（已修正） | - | test-defect |
| ptb-click-pinned-row-activates-tab | 点击已固定会话行激活页签：侧栏点击已固定会话行→对应页签激活（主区显示其 iframe 视图）、不新增页签、官方选中照常完成 （出处：specs/pinned-tabs/spec.md:131-133） | pass | 0/4 | - |
| ptb-click-unfixed-deactivates-all | 点击未固定目标全部失活：活动页签时点击未固定功能导航项→全部页签失活、主区回官方视图显示该目标、页签栏常驻；再点击任一页签回到常驻视图 （出处：specs/pinned-tabs/spec.md:135-137） | failed（已修正） | - | product-bug |
| ptb-session-rename-follows-tab-title | 会话重命名跟随：已固定会话在官方右键菜单重命名 → 页签标题在官方目录推送后更新（text_match 断页签栏内持久 DOM 的标题文本，非弹窗内元素），页签 id 与顺序不变（出处：specs/pinned-tabs/spec.md:31-33） | failed（已修正） | - | test-defect |
| ptb-panel-tab-no-status-dot | 功能页签不渲染状态点：固定功能面板页签→页签标题右侧无状态点元素（状态点容器不存在） （出处：specs/pinned-tabs/spec.md:141） | failed（已修正） | - | product-bug |
| ptb-overflow-shrink-and-dropdown | 多页签溢出收缩与全部页签列表：固定 8 个功能面板页签溢出→页签收缩省略号标题、无横向溢出（no_overflow）、计数与▾在位；点击▾列出全部页签并激活 （出处：specs/pinned-tabs/spec.md:151-153） | failed（已修正） | - | product-bug |
| ptb-tab-reorder-persists | 页签拖动排序持久化：把页签 C 拖到页签 A 之后→顺序更新、活动页签不变；刷新页面后顺序保持 （出处：specs/pinned-tabs/spec.md:155-157） | failed（已修正） | - | product-bug |
| ptb-refresh-restore-collection | 刷新恢复固定集合：固定三个功能页签且中间页签活动后刷新→按序恢复、活动页签保持、iframe 各自重载（舞台 iframe 计数=3） （出处：specs/pinned-tabs/spec.md:163-165） | failed（已修正） | - | product-bug |
| ptb-restore-drops-missing-session | 恢复时丢弃已删除会话：seed 持久化键含不存在会话页签+合法功能页签→navigate 后仅功能页签恢复（页签数=1）、持久化值修正（目录失配等待官方目录首推后判定，15s 未就绪保留并 warn） （出处：specs/pinned-tabs/spec.md:167-169） | pass | 0/4 | - |
| ptb-corrupt-storage-empty-set | 存储损坏按空集：seed 非法 JSON 到 fenix-pinned-tabs.v1→navigate 后按空集处理（空态提示行出现）、零 console error （出处：specs/pinned-tabs/spec.md:171-173） | pass | 0/3 | - |
| ptb-coexist-sidebar-tabs-pin-both-modes | 共装 sidebar-tabs 两态下固定入口可用：切「功能」态导航行📌在位可固定；切「工作区」态会话行📌在位；分段控件行为不变 （出处：specs/pinned-tabs/spec.md:191-193） | pass | 0/4 | - |
| ptb-coexist-menu-order-drop-semantics | 共装 menu-order 拖拽落点语义分离：拖导航行落导航列表内仅排序（无新页签）；拖导航行落页签栏仅新增页签（导航顺序不变） （出处：specs/pinned-tabs/spec.md:195-197） | pass | 0/4 | - |
| ptb-dark-theme-follow | 暗色主题跟随：切官方暗色主题后页签栏仍可见且零 console error（颜色全部官方 token，不写字面色值由 cli 静态场景断言） （出处：specs/pinned-tabs/spec.md:187-189；暗主题标记 body[data-ds-dark-theme] 出处 sidebar-tabs 能力页） | failed（已修正） | - | product-bug |
| ptb-cli-skeleton-registry | 插件包骨架与注册形态：5 个新交付文件在场、package.json/cordis.patch.yml 可被解析、exports 三入口、engines 钉 0.2.x、platform=web、cordis.patch.yml 仅 insert 注册（tasks.md Deliverables 与 1.1） | pass | 0/8 | - |
| ptb-cli-static-discipline | 静态纪律守卫：node --check 通过 index.js/client.js、client.js 无字面色值（全部 --dsw-* token）、无 document.body.appendChild、gen_plugin_docs.py --check 退出码 0（tasks.md 6.1/5.3） | pass | 0/2 | - |


## 断言级豁免清单

以下失败断言被归类为非产品缺陷（不记产品 Bug），逐条列出供人工复核豁免是否掩盖真实缺陷（场景级一句话归因不足以复核）。

| 场景 | 断言 | 归类 | 豁免理由 | 证据 |
| --- | --- | --- | --- | --- |
| ptb-empty-state-hint-line | visual baseline_rejected (ptb-empty-state-hint-line_baseline) | flaky | 不稳定复现（非产品缺陷） | 功能断言 4/4 通过（.fdx-ptb-empty 可见、「固定」文本命中 checked_elements=1、无 iframe、零 console error）；仅截图健全性门拒收：pixel_std=0.0748/dominant=0.765 低对比伪画面属捕获时加载态污染，重试干净截图即可建立基线；豁免... |
| ptb-contextmenu-pin-and-unpin | step_error[步骤7(click [role="menuitem"]:has-text("固定到页签栏"))] | test-defect | 测试用例自身缺陷（非产品缺陷） | 场景文件缺陷：步骤7 右键触发宿主不存在（会话行无 contextmenu 处理器，菜单从未弹出致 menuitem 超时）；插件 contextMenus 贡献实况渲染于行 hover ⋯ 菜单且可用（unpin 点击后 iframe 销毁实测） |
| ptb-drag-empty-bar-drop-hint | element_count [data-fdx-pinned-tabs=stage] iframe expected=1 | test-defect | 测试用例自身缺陷（非产品缺陷） | 场景文件缺陷：blank 会话行官方 draggable=false（!row.blank 门控）致 dragstart 不触发；实况脱离 blank 后同手势拖拽建签成功 |
| ptb-drag-empty-bar-drop-hint | element_visible [data-fdx-pinned-tabs=stage]（且被激活） | test-defect | 测试用例自身缺陷（非产品缺陷） | 同根因级联：无页签则舞台保持空态隐藏；脱离 blank 后实测 stage 可见 iframe=1 |
| ptb-session-delete-auto-closes-tab | step_error[步骤10(click [role="menuitem"]:has-text("删除"))] | test-defect | 测试用例自身缺陷（非产品缺陷） | 场景文件缺陷：步骤10 官方 UI 无会话删除动作可驱动（⋯ 菜单实况七条目=置顶/重命名/复刻/复制ID/固定到页签栏/打开方式/归档，无删除；全 bundle i18n 零 delete.session）；场景前提在该宿主版本不存在，已携 remove_reason 移除 |
| ptb-session-rename-follows-tab-title | step_error[步骤10(click [role="menuitem"]:has-text("重命名"))] | test-defect | 测试用例自身缺陷（非产品缺陷） | 场景文件缺陷：步骤10 右键触发不存在且新建 blank 会话行无 ⋯ 菜单（!row.blank 守卫）；修复后 hover+⋯→重命名→dialog 输入→确认→页签标题跟随实况全链路通过 |

## 本轮场景集变更

场景集与持久化集一致，无变更。

