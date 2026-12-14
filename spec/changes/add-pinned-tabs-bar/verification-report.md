# 验证报告：add-pinned-tabs-bar

> ⚠️ 本报告由框架于 2026-12-14T09:48:30Z 自动合成（裁决 Agent 未写报告，已由框架合成），内容为结构化验证产物（report.json / .fenix-run-result.json）的忠实渲染。
> 报告时效标记（判定本报告是否属上一轮）：合成源轮次指纹：report.json@2026-12-14T09:45:47.411782+00:00+run-result@mtime1797241703169846514

## 结论：✅ 通过（verified）

**状态：verified — 3/34 场景通过，31 失败，0 错误（结构化数据存在失败明细，终局判定以 verification.verdict 为准）**

34 场景：3 PASS（ptb-top-window-no-embedded-logic / ptb-cli-skeleton-registry / ptb-cli-static-discipline）；31 个 web 场景全部为 env（验证实例未装载被测插件 fenix-dsh-pinned-tabs/fenix-dsh-sidebar-tabs：页面 HTML 插件引用=0、profile deps 与 cordis.patch.yml insert 均无、verify-web-bridge.sh prepare 仅 add 4 个无关插件），按跨轮复用清单原样写回既有裁决（env→warning 不阻塞，量测+窗口外对照双要件齐全，指纹比对一致未重取证）。零产品 Bug、零场景文件修复（静态情报 4 项 double_han 经源码核实为误报：目标为插件自绘 .fdx-ptb-empty/.fdx-ptb-tab 容器长句子串（client.js:159/1152/1188），非 antd Button，不受 autoInsertSpace 影响，已在写回 evidence 中说明）。遗留缺口：verify.yaml/verify-web-bridge.sh prepare 装配链未包含本轮被测插件，自动化窗口无法功能实证；功能覆盖已由 7.1 轮隔离 profile 真机走查（26 场景通过，git 22f6f8f/b0414d9）窗口外实证，若后续窗口 prepare 仍不装配，warning 连击将按框架升级路径处置。

| 指标 | 数量 |
| --- | --- |
| 通过 | 3 |
| 失败 | 31 |
| 错误 | 0 |
| 产品 Bug | 0 |
| 本链增量 Token（输入） | 14.28M |
| 本链增量 Token（输出） | 0.20M |


## 场景结果

| 场景 | 描述 | 状态 | 失败断言 | 分类 |
| --- | --- | --- | --- | --- |
| ptb-empty-state-hint-line | 空态提示行：固定集合为空时页签栏缩为 30px 提示行，文案说明三种固定方式（悬停📌/右键/拖拽）与「关闭才销毁」语义，尾部计数区隐藏 （出处：specs/pinned-tabs/spec.md:15-17；选择器实证 fenix-dsh-sidebar-menu-order/README.zh.md:88） | fail | 2/4 | env |
| ptb-bar-renders-after-first-pin | 有页签时页签栏渲染于三列下方：固定一个功能面板后 shell.bottom 行出现横跨全宽页签栏（固定图标引导区+页签序列+尾部计数+▾），官方主内容列仍可用 （出处：specs/pinned-tabs/spec.md:11-13） | fail | - | env |
| ptb-hover-pin-session-row | 悬停会话行出现固定按钮并固定：hover 未固定会话行→📌 可见→点击后该会话追加到固定集合末尾并激活，行标记已固定（按钮常显品牌色），官方行未被选中（stopPropagation） （出处：specs/pinned-tabs/spec.md:39-41；📌 按钮 data-fdx-pinned-tabs=pin 出处 spec.md:37；会话行选择器 [data-row-key^=session:] 实证 dsh-client-ui-workspace/lib/client.js） | fail | - | env |
| ptb-hover-pin-nav-row | 悬停导航行固定功能面板：hover nav[class*=panelList] 导航行→点击其📌→panel 页签出现且激活，功能页签无状态点 （出处：specs/pinned-tabs/spec.md:39-41 与 spec.md:141） | fail | - | env |
| ptb-pin-selfheal-after-rerender | 官方重渲染后📌按钮自愈：固定一个页签后点击「新建会话」触发官方会话树重渲染，全部会话行与导航行📌重新在位、已固定标记与页签不被冲掉 （出处：specs/pinned-tabs/spec.md:43-45；新建会话按钮 aria-label 实证 dsh-client-ui-sidebar/lib/client.js） | fail | - | env |
| ptb-duplicate-pin-activates-existing | 重复固定激活既有页签：对已固定面板再次执行悬停📌固定→不新增页签、既有页签被激活并闪烁高亮、固定集合顺序不变 （出处：specs/pinned-tabs/spec.md:27-29） | fail | - | env |
| ptb-contextmenu-pin-and-unpin | 右键菜单固定与取消固定：未固定会话行右键含「固定到页签栏」（官方其余条目重命名/删除同菜单照常）；固定后右键含「跳到已固定页签」+「取消固定（关闭页签）」，点击取消固定后页签关闭且 iframe 销毁 （出处：specs/pinned-tabs/spec.md:51-57） | fail | - | env |
| ptb-drag-session-row-to-bar | 拖拽未固定会话行到页签栏插入位：拖到第 2/3 页签之间松开→新页签出现在该位置并激活、来源行标记已固定、指示线消失（HTML5 DnD 执行期以合成 dragstart/dragover/drop 驱动） （出处：specs/pinned-tabs/spec.md:63-65） | fail | - | env |
| ptb-drag-empty-bar-drop-hint | 空栏落点提示：固定集合为空时拖合法来源进入页签栏→显示「松开固定到这里」虚线落点提示，松开后成为首个页签并激活 （出处：specs/pinned-tabs/spec.md:67-69） | fail | - | env |
| ptb-drag-foreign-source-ignored | 不可解析来源忽略：拖入非侧栏行元素（如主区面板头部）到页签栏→栏不响应（无指示线、不新增页签） （出处：specs/pinned-tabs/spec.md:71-73） | fail | - | env |
| ptb-tab-switch-iframe-discipline | 切换页签不重载 iframe：两个页签间反复切换→舞台内 iframe 数量恒定、非活动 iframe 从 DOM 移除计数不变、活动 iframe 可见、零 console error（iframe 内草稿/滚动保留与 src 不重设由本场景实现轮注记核验+真机走查兜底：引擎无法穿透 iframe 断言内部 DOM） （出处：specs/pinned-tabs/spec.md:79-81） | fail | - | env |
| ptb-active-tab-hides-mainpanel | 激活页签时官方主面板隐藏：活动页签期间 [class*=mainPanel] 内联 display:none（节点仍在 DOM）、舞台占满主内容列；全部页签失活后恢复可见、舞台隐藏 （出处：specs/pinned-tabs/spec.md:83-85） | fail | - | env |
| ptb-stage-selfheal-after-rerender | 官方重渲染后舞台自愈：活动页签期间触发主列重渲染（切换全局面板）→舞台 [data-fdx-pinned-tabs=stage] 重挂回 [class*=centerCol] 末位（dom_structure）、活动 iframe 仍可见未被重载 （出处：specs/pinned-tabs/spec.md:87-89） | fail | - | env |
| ptb-embedded-mode-hash-contract | 嵌入模式 hash 契约外层证据链：固定会话页签后舞台内 iframe 存在且可见；iframe src=origin+pathname+#fenix-pinned-tabs=<id> 契约由实现轮注记核验（引擎 attribute_match 等值断言无法匹配执行期 origin，src 内容核验+iframe 内导航成功/侧栏隐藏由真机走查兜底） （出处：specs/pinned-tabs/spec.md:95-97；hash 出处 design.md:56） | fail | - | env |
| ptb-top-window-no-embedded-logic | 顶层实例不受嵌入逻辑影响：顶层窗口 navigate 到带 #fenix-pinned-tabs=panel:plugins 的 URL（window.top===window）→不收起侧栏（sidebarCol 可见）、无 embedded 样式节点（data-fdx-pinned-tabs=embedded 不存在） （出处：specs/pinned-tabs/spec.md:103-105；panelId plugins 实证 menu-order README.zh.md:88） | pass | 0/3 | - |
| ptb-close-inactive-tab-destroys-iframe | 关闭非活动页签：页签 A 活动时关闭页签 B→B 的 iframe 从 DOM 移除（舞台 iframe 计数减一）、A 仍活动未被重载、页签计数减一 （出处：specs/pinned-tabs/spec.md:111-113） | fail | - | env |
| ptb-close-active-tab-right-neighbor | 关闭活动页签邻位规则（右邻）：三页签 A/B/C 中间页签 B 活动时关闭 B → 右邻 C 被激活、B 的 iframe 移除（出处：specs/pinned-tabs/spec.md:115-117） | fail | - | env |
| ptb-close-tabs-to-empty-official-view | 关闭至空回官方视图：继续关闭右邻（无更右则左邻）直至唯一页签被关闭 → 全部失活、主区回官方视图、空态提示行出现（出处：specs/pinned-tabs/spec.md:115-117） | fail | - | env |
| ptb-tab-contextmenu-close-others-right | 页签右键批量关闭：页签右键菜单「关闭其他」→仅该页签保留其余 iframe 全移除；「关闭右侧全部」→右侧依次关闭、该页签仍活动 （出处：specs/pinned-tabs/spec.md:119-121） | fail | - | env |
| ptb-session-delete-auto-closes-tab | 会话被删除自动关闭：已固定会话在官方侧栏删除（右键删除，confirm accept）→其页签自动关闭（iframe 移除）、按邻位规则激活、侧栏行已固定标记消失 （出处：specs/pinned-tabs/spec.md:123-125） | fail | - | env |
| ptb-click-pinned-row-activates-tab | 点击已固定会话行激活页签：侧栏点击已固定会话行→对应页签激活（主区显示其 iframe 视图）、不新增页签、官方选中照常完成 （出处：specs/pinned-tabs/spec.md:131-133） | fail | - | env |
| ptb-click-unfixed-deactivates-all | 点击未固定目标全部失活：活动页签时点击未固定功能导航项→全部页签失活、主区回官方视图显示该目标、页签栏常驻；再点击任一页签回到常驻视图 （出处：specs/pinned-tabs/spec.md:135-137） | fail | - | env |
| ptb-session-rename-follows-tab-title | 会话重命名跟随：已固定会话在官方右键菜单重命名 → 页签标题在官方目录推送后更新（text_match 断页签栏内持久 DOM 的标题文本，非弹窗内元素），页签 id 与顺序不变（出处：specs/pinned-tabs/spec.md:31-33） | fail | - | env |
| ptb-panel-tab-no-status-dot | 功能页签不渲染状态点：固定功能面板页签→页签标题右侧无状态点元素（状态点容器不存在） （出处：specs/pinned-tabs/spec.md:141） | fail | - | env |
| ptb-overflow-shrink-and-dropdown | 多页签溢出收缩与全部页签列表：固定 8 个功能面板页签溢出→页签收缩省略号标题、无横向溢出（no_overflow）、计数与▾在位；点击▾列出全部页签并激活 （出处：specs/pinned-tabs/spec.md:151-153） | fail | - | env |
| ptb-tab-reorder-persists | 页签拖动排序持久化：把页签 C 拖到页签 A 之后→顺序更新、活动页签不变；刷新页面后顺序保持 （出处：specs/pinned-tabs/spec.md:155-157） | fail | - | env |
| ptb-refresh-restore-collection | 刷新恢复固定集合：固定三个功能页签且中间页签活动后刷新→按序恢复、活动页签保持、iframe 各自重载（舞台 iframe 计数=3） （出处：specs/pinned-tabs/spec.md:163-165） | fail | - | env |
| ptb-restore-drops-missing-session | 恢复时丢弃已删除会话：seed 持久化键含不存在会话页签+合法功能页签→navigate 后仅功能页签恢复（页签数=1）、持久化值修正（目录失配等待官方目录首推后判定，15s 未就绪保留并 warn） （出处：specs/pinned-tabs/spec.md:167-169） | fail | 2/4 | env |
| ptb-corrupt-storage-empty-set | 存储损坏按空集：seed 非法 JSON 到 fenix-pinned-tabs.v1→navigate 后按空集处理（空态提示行出现）、零 console error （出处：specs/pinned-tabs/spec.md:171-173） | fail | 1/3 | env |
| ptb-coexist-sidebar-tabs-pin-both-modes | 共装 sidebar-tabs 两态下固定入口可用：切「功能」态导航行📌在位可固定；切「工作区」态会话行📌在位；分段控件行为不变 （出处：specs/pinned-tabs/spec.md:191-193） | fail | - | env |
| ptb-coexist-menu-order-drop-semantics | 共装 menu-order 拖拽落点语义分离：拖导航行落导航列表内仅排序（无新页签）；拖导航行落页签栏仅新增页签（导航顺序不变） （出处：specs/pinned-tabs/spec.md:195-197） | fail | - | env |
| ptb-dark-theme-follow | 暗色主题跟随：切官方暗色主题后页签栏仍可见且零 console error（颜色全部官方 token，不写字面色值由 cli 静态场景断言） （出处：specs/pinned-tabs/spec.md:187-189；暗主题标记 body[data-ds-dark-theme] 出处 sidebar-tabs 能力页） | fail | - | env |
| ptb-cli-skeleton-registry | 插件包骨架与注册形态：5 个新交付文件在场、package.json/cordis.patch.yml 可被解析、exports 三入口、engines 钉 0.2.x、platform=web、cordis.patch.yml 仅 insert 注册（tasks.md Deliverables 与 1.1） | pass | 0/8 | - |
| ptb-cli-static-discipline | 静态纪律守卫：node --check 通过 index.js/client.js、client.js 无字面色值（全部 --dsw-* token）、无 document.body.appendChild、gen_plugin_docs.py --check 退出码 0（tasks.md 6.1/5.3） | pass | 0/2 | - |


## 断言级豁免清单

以下失败断言被归类为非产品缺陷（不记产品 Bug），逐条列出供人工复核豁免是否掩盖真实缺陷（场景级一句话归因不足以复核）。

| 场景 | 断言 | 归类 | 豁免理由 | 证据 |
| --- | --- | --- | --- | --- |
| ptb-empty-state-hint-line | element_visible 空态提示行可见（ptb-empty-state-hint-line） | env | 环境因素（非产品缺陷） | 场景 ptb-empty-state-hint-line：验证实例未装载被测插件：页面HTML插件引用无 pinned-tabs/sidebar-tabs，profile deps 与 cordis.patch.yml insert 均无；console error=0 佐证 client.js 从未执行；断言目... |
| ptb-empty-state-hint-line | text_contains 提示行说明固定方式（ptb-empty-state-hint-line） | env | 环境因素（非产品缺陷） | 场景 ptb-empty-state-hint-line：验证实例未装载被测插件：页面HTML插件引用无 pinned-tabs/sidebar-tabs，profile deps 与 cordis.patch.yml insert 均无；console error=0 佐证 client.js 从未执行；断言目... |
| ptb-bar-renders-after-first-pin | click nav[class*="panelList"] > div[class*="panelEntry"]:nth-of-type(2) [data-fdx-pinned-tabs="pin"]（ptb-bar-renders-after-first-pin 步骤4） | env | 环境因素（非产品缺陷） | 场景 ptb-bar-renders-after-first-pin：被测插件未装载进验证实例（页面HTML插件引用无 pinned-tabs/sidebar-tabs；profile deps 与 insert 均无）→ nav[class*="panelList"] > div[class*="panelEn... |
| ptb-hover-pin-session-row | click [class*="regionArea"] [data-row-key^="session:"] [data-fdx-pinned-tabs="pin"]（ptb-hover-pin-session-row 步骤6） | env | 环境因素（非产品缺陷） | 场景 ptb-hover-pin-session-row：被测插件未装载进验证实例（页面HTML插件引用无 pinned-tabs/sidebar-tabs；profile deps 与 insert 均无）→ [class*="regionArea"] [data-row-key^="session:"] [d... |
| ptb-hover-pin-nav-row | click nav[class*="panelList"] > div[class*="panelEntry"]:nth-of-type(2) [data-fdx-pinned-tabs="pin"]（ptb-hover-pin-nav-row 步骤4） | env | 环境因素（非产品缺陷） | 场景 ptb-hover-pin-nav-row：被测插件未装载进验证实例（页面HTML插件引用无 pinned-tabs/sidebar-tabs；profile deps 与 insert 均无）→ nav[class*="panelList"] > div[class*="panelEntry"]:nth-... |
| ptb-pin-selfheal-after-rerender | click nav[class*="panelList"] > div[class*="panelEntry"]:nth-of-type(2) [data-fdx-pinned-tabs="pin"]（ptb-pin-selfheal-after-rerender 步骤4） | env | 环境因素（非产品缺陷） | 场景 ptb-pin-selfheal-after-rerender：被测插件未装载进验证实例（页面HTML插件引用无 pinned-tabs/sidebar-tabs；profile deps 与 insert 均无）→ nav[class*="panelList"] > div[class*="panelEn... |
| ptb-duplicate-pin-activates-existing | click nav[class*="panelList"] > div[class*="panelEntry"]:nth-of-type(2) [data-fdx-pinned-tabs="pin"]（ptb-duplicate-pin-activates-existing 步骤4） | env | 环境因素（非产品缺陷） | 场景 ptb-duplicate-pin-activates-existing：被测插件未装载进验证实例（页面HTML插件引用无 pinned-tabs/sidebar-tabs；profile deps 与 insert 均无）→ nav[class*="panelList"] > div[class*="pa... |
| ptb-contextmenu-pin-and-unpin | click [role="menuitem"]:has-text("固定到页签栏")（ptb-contextmenu-pin-and-unpin 步骤6） | env | 环境因素（非产品缺陷） | 场景 ptb-contextmenu-pin-and-unpin：被测插件未装载进验证实例（页面HTML插件引用无 pinned-tabs/sidebar-tabs；profile deps 与 insert 均无）→ [role="menuitem"]:has-text("固定到页签栏") 从未渲染（wait_... |
| ptb-drag-session-row-to-bar | click nav[class*="panelList"] > div[class*="panelEntry"]:nth-of-type(2) [data-fdx-pinned-tabs="pin"]（ptb-drag-session-row-to-bar 步骤6） | env | 环境因素（非产品缺陷） | 场景 ptb-drag-session-row-to-bar：被测插件未装载进验证实例（页面HTML插件引用无 pinned-tabs/sidebar-tabs；profile deps 与 insert 均无）→ nav[class*="panelList"] > div[class*="panelEntry"... |
| ptb-drag-empty-bar-drop-hint | drag [class*="regionArea"] [data-row-key^="session:"]（ptb-drag-empty-bar-drop-hint 步骤5） | env | 环境因素（非产品缺陷） | 场景 ptb-drag-empty-bar-drop-hint：被测插件未装载进验证实例（页面HTML插件引用无 pinned-tabs/sidebar-tabs；profile deps 与 insert 均无）→ [class*="regionArea"] [data-row-key^="session:"]... |
| ptb-drag-foreign-source-ignored | click nav[class*="panelList"] > div[class*="panelEntry"]:nth-of-type(2) [data-fdx-pinned-tabs="pin"]（ptb-drag-foreign-source-ignored 步骤4） | env | 环境因素（非产品缺陷） | 场景 ptb-drag-foreign-source-ignored：被测插件未装载进验证实例（页面HTML插件引用无 pinned-tabs/sidebar-tabs；profile deps 与 insert 均无）→ nav[class*="panelList"] > div[class*="panelEn... |
| ptb-tab-switch-iframe-discipline | click nav[class*="panelList"] > div[class*="panelEntry"]:nth-of-type(2) [data-fdx-pinned-tabs="pin"]（ptb-tab-switch-iframe-discipline 步骤4） | env | 环境因素（非产品缺陷） | 场景 ptb-tab-switch-iframe-discipline：被测插件未装载进验证实例（页面HTML插件引用无 pinned-tabs/sidebar-tabs；profile deps 与 insert 均无）→ nav[class*="panelList"] > div[class*="panelE... |
| ptb-active-tab-hides-mainpanel | click nav[class*="panelList"] > div[class*="panelEntry"]:nth-of-type(2) [data-fdx-pinned-tabs="pin"]（ptb-active-tab-hides-mainpanel 步骤4） | env | 环境因素（非产品缺陷） | 场景 ptb-active-tab-hides-mainpanel：被测插件未装载进验证实例（页面HTML插件引用无 pinned-tabs/sidebar-tabs；profile deps 与 insert 均无）→ nav[class*="panelList"] > div[class*="panelEnt... |
| ptb-stage-selfheal-after-rerender | click nav[class*="panelList"] > div[class*="panelEntry"]:nth-of-type(2) [data-fdx-pinned-tabs="pin"]（ptb-stage-selfheal-after-rerender 步骤4） | env | 环境因素（非产品缺陷） | 场景 ptb-stage-selfheal-after-rerender：被测插件未装载进验证实例（页面HTML插件引用无 pinned-tabs/sidebar-tabs；profile deps 与 insert 均无）→ nav[class*="panelList"] > div[class*="panel... |
| ptb-embedded-mode-hash-contract | click [class*="regionArea"] [data-row-key^="session:"] [data-fdx-pinned-tabs="pin"]（ptb-embedded-mode-hash-contract 步骤6） | env | 环境因素（非产品缺陷） | 场景 ptb-embedded-mode-hash-contract：被测插件未装载进验证实例（页面HTML插件引用无 pinned-tabs/sidebar-tabs；profile deps 与 insert 均无）→ [class*="regionArea"] [data-row-key^="session... |
| ptb-close-inactive-tab-destroys-iframe | click nav[class*="panelList"] > div[class*="panelEntry"]:nth-of-type(2) [data-fdx-pinned-tabs="pin"]（ptb-close-inactive-tab-destroys-iframe 步骤4） | env | 环境因素（非产品缺陷） | 场景 ptb-close-inactive-tab-destroys-iframe：被测插件未装载进验证实例（页面HTML插件引用无 pinned-tabs/sidebar-tabs；profile deps 与 insert 均无）→ nav[class*="panelList"] > div[class*="... |
| ptb-close-active-tab-right-neighbor | click nav[class*="panelList"] > div[class*="panelEntry"]:nth-of-type(2) [data-fdx-pinned-tabs="pin"]（ptb-close-active-tab-right-neighbor 步骤4） | env | 环境因素（非产品缺陷） | 场景 ptb-close-active-tab-right-neighbor：被测插件未装载进验证实例（页面HTML插件引用无 pinned-tabs/sidebar-tabs；profile deps 与 insert 均无）→ nav[class*="panelList"] > div[class*="pan... |
| ptb-close-tabs-to-empty-official-view | click nav[class*="panelList"] > div[class*="panelEntry"]:nth-of-type(2) [data-fdx-pinned-tabs="pin"]（ptb-close-tabs-to-empty-official-view 步骤4） | env | 环境因素（非产品缺陷） | 场景 ptb-close-tabs-to-empty-official-view：被测插件未装载进验证实例（页面HTML插件引用无 pinned-tabs/sidebar-tabs；profile deps 与 insert 均无）→ nav[class*="panelList"] > div[class*="p... |
| ptb-tab-contextmenu-close-others-right | click nav[class*="panelList"] > div[class*="panelEntry"]:nth-of-type(2) [data-fdx-pinned-tabs="pin"]（ptb-tab-contextmenu-close-others-right 步骤4） | env | 环境因素（非产品缺陷） | 场景 ptb-tab-contextmenu-close-others-right：被测插件未装载进验证实例（页面HTML插件引用无 pinned-tabs/sidebar-tabs；profile deps 与 insert 均无）→ nav[class*="panelList"] > div[class*="... |
| ptb-session-delete-auto-closes-tab | click [class*="regionArea"] [data-row-key^="session:"] [data-fdx-pinned-tabs="pin"]（ptb-session-delete-auto-closes-tab 步骤6） | env | 环境因素（非产品缺陷） | 场景 ptb-session-delete-auto-closes-tab：被测插件未装载进验证实例（页面HTML插件引用无 pinned-tabs/sidebar-tabs；profile deps 与 insert 均无）→ [class*="regionArea"] [data-row-key^="sess... |
| ptb-click-pinned-row-activates-tab | click [class*="regionArea"] [data-row-key^="session:"] [data-fdx-pinned-tabs="pin"]（ptb-click-pinned-row-activates-tab 步骤6） | env | 环境因素（非产品缺陷） | 场景 ptb-click-pinned-row-activates-tab：被测插件未装载进验证实例（页面HTML插件引用无 pinned-tabs/sidebar-tabs；profile deps 与 insert 均无）→ [class*="regionArea"] [data-row-key^="sess... |
| ptb-click-unfixed-deactivates-all | click nav[class*="panelList"] > div[class*="panelEntry"]:nth-of-type(2) [data-fdx-pinned-tabs="pin"]（ptb-click-unfixed-deactivates-all 步骤4） | env | 环境因素（非产品缺陷） | 场景 ptb-click-unfixed-deactivates-all：被测插件未装载进验证实例（页面HTML插件引用无 pinned-tabs/sidebar-tabs；profile deps 与 insert 均无）→ nav[class*="panelList"] > div[class*="panel... |
| ptb-session-rename-follows-tab-title | click [class*="regionArea"] [data-row-key^="session:"] [data-fdx-pinned-tabs="pin"]（ptb-session-rename-follows-tab-title 步骤6） | env | 环境因素（非产品缺陷） | 场景 ptb-session-rename-follows-tab-title：被测插件未装载进验证实例（页面HTML插件引用无 pinned-tabs/sidebar-tabs；profile deps 与 insert 均无）→ [class*="regionArea"] [data-row-key^="se... |
| ptb-panel-tab-no-status-dot | click nav[class*="panelList"] > div[class*="panelEntry"]:nth-of-type(2) [data-fdx-pinned-tabs="pin"]（ptb-panel-tab-no-status-dot 步骤4） | env | 环境因素（非产品缺陷） | 场景 ptb-panel-tab-no-status-dot：被测插件未装载进验证实例（页面HTML插件引用无 pinned-tabs/sidebar-tabs；profile deps 与 insert 均无）→ nav[class*="panelList"] > div[class*="panelEntry"... |
| ptb-overflow-shrink-and-dropdown | click nav[class*="panelList"] > div[class*="panelEntry"]:nth-of-type(1) [data-fdx-pinned-tabs="pin"]（ptb-overflow-shrink-and-dropdown 步骤4） | env | 环境因素（非产品缺陷） | 场景 ptb-overflow-shrink-and-dropdown：被测插件未装载进验证实例（页面HTML插件引用无 pinned-tabs/sidebar-tabs；profile deps 与 insert 均无）→ nav[class*="panelList"] > div[class*="panelE... |
| ptb-tab-reorder-persists | click nav[class*="panelList"] > div[class*="panelEntry"]:nth-of-type(2) [data-fdx-pinned-tabs="pin"]（ptb-tab-reorder-persists 步骤4） | env | 环境因素（非产品缺陷） | 场景 ptb-tab-reorder-persists：被测插件未装载进验证实例（页面HTML插件引用无 pinned-tabs/sidebar-tabs；profile deps 与 insert 均无）→ nav[class*="panelList"] > div[class*="panelEntry"]:n... |
| ptb-refresh-restore-collection | click nav[class*="panelList"] > div[class*="panelEntry"]:nth-of-type(2) [data-fdx-pinned-tabs="pin"]（ptb-refresh-restore-collection 步骤4） | env | 环境因素（非产品缺陷） | 场景 ptb-refresh-restore-collection：被测插件未装载进验证实例（页面HTML插件引用无 pinned-tabs/sidebar-tabs；profile deps 与 insert 均无）→ nav[class*="panelList"] > div[class*="panelEnt... |
| ptb-restore-drops-missing-session | element_count 仅合法功能页签恢复（ptb-restore-drops-missing-session） | env | 环境因素（非产品缺陷） | 场景 ptb-restore-drops-missing-session：验证实例未装载被测插件：页面HTML插件引用无 pinned-tabs/sidebar-tabs，profile deps 与 cordis.patch.yml insert 均无；console error=0 佐证 client.js ... |
| ptb-restore-drops-missing-session | text_contains 恢复的是 panel:plugins（显示名实证 menu-order README:88）（ptb-restore-drops-missing-session） | env | 环境因素（非产品缺陷） | 场景 ptb-restore-drops-missing-session：验证实例未装载被测插件：页面HTML插件引用无 pinned-tabs/sidebar-tabs，profile deps 与 cordis.patch.yml insert 均无；console error=0 佐证 client.js ... |
| ptb-corrupt-storage-empty-set | element_visible 按空集处理（空态提示行出现）（ptb-corrupt-storage-empty-set） | env | 环境因素（非产品缺陷） | 场景 ptb-corrupt-storage-empty-set：验证实例未装载被测插件：页面HTML插件引用无 pinned-tabs/sidebar-tabs，profile deps 与 cordis.patch.yml insert 均无；console error=0 佐证 client.js 从未执行... |
| ptb-coexist-sidebar-tabs-pin-both-modes | click [role="tab"]:has-text("功能")（ptb-coexist-sidebar-tabs-pin-both-modes 步骤3） | env | 环境因素（非产品缺陷） | 场景 ptb-coexist-sidebar-tabs-pin-both-modes：被测插件未装载进验证实例（页面HTML插件引用无 pinned-tabs/sidebar-tabs；profile deps 与 insert 均无）→ [role="tab"]:has-text("功能") 从未渲染（wait... |
| ptb-coexist-menu-order-drop-semantics | drag nav[class*="panelList"] > div[class*="panelEntry"]:nth-of-type(4)（ptb-coexist-menu-order-drop-semantics 步骤5） | env | 环境因素（非产品缺陷） | 场景 ptb-coexist-menu-order-drop-semantics：被测插件未装载进验证实例（页面HTML插件引用无 pinned-tabs/sidebar-tabs；profile deps 与 insert 均无）→ nav[class*="panelList"] > div[class*="p... |
| ptb-dark-theme-follow | click nav[class*="panelList"] > div[class*="panelEntry"]:nth-of-type(2) [data-fdx-pinned-tabs="pin"]（ptb-dark-theme-follow 步骤4） | env | 环境因素（非产品缺陷） | 场景 ptb-dark-theme-follow：被测插件未装载进验证实例（页面HTML插件引用无 pinned-tabs/sidebar-tabs；profile deps 与 insert 均无）→ nav[class*="panelList"] > div[class*="panelEntry"]:nth-... |

## 本轮场景集变更

当前稳定场景集共 34 个（第 1 轮）。

- 首轮写入 34 个场景

