# 验证报告：add-pinned-tabs-bar

> ⚠️ 本报告由框架于 2026-12-15T03:44:57Z 自动合成（裁决 Agent 未写报告，已由框架合成），内容为结构化验证产物（report.json / .fenix-run-result.json）的忠实渲染。
> 报告时效标记（判定本报告是否属上一轮）：合成源轮次指纹：report.json@2026-12-15T03:44:57.533102+00:00+run-result@mtime1797306297750685021

## 结论：✅ 通过（verified）

**状态：verified — 30/30 场景通过，0 失败，0 错误（全部场景通过）**

全绿快道: 30/30 场景通过、0 失败 0 警告——无分类对象，跳过 judge 机械 verified

| 指标 | 数量 |
| --- | --- |
| 通过 | 30 |
| 失败 | 0 |
| 错误 | 0 |
| 产品 Bug | 0 |
| 本链增量 Token（输入） | 54.33M |
| 本链增量 Token（输出） | 0.65M |


## 场景结果

| 场景 | 描述 | 状态 | 失败断言 | 分类 |
| --- | --- | --- | --- | --- |
| ptb-empty-state-hint-line | 空态提示行：固定集合为空时页签栏缩为 30px 提示行，文案说明三种固定方式（悬停📌/右键/拖拽）与「关闭才销毁」语义，尾部计数区隐藏 （出处：specs/pinned-tabs/spec.md:15-17；选择器实证 fenix-dsh-sidebar-menu-order/README.zh.md:88） | pass | 0/4 | - |
| ptb-bar-renders-after-first-pin | 有页签时页签栏渲染于三列下方：固定一个功能面板后 shell.bottom 行出现横跨全宽页签栏（固定图标引导区+页签序列+尾部计数+▾），官方主内容列仍可用 （出处：specs/pinned-tabs/spec.md:11-13） | pass | 0/5 | - |
| ptb-hover-pin-session-row | 悬停会话行出现固定按钮并固定：hover 未固定会话行→📌 可见→点击后该会话追加到固定集合末尾并激活，行标记已固定（按钮常显品牌色），官方行未被选中（stopPropagation） （出处：specs/pinned-tabs/spec.md:39-41；📌 按钮 data-fdx-pinned-tabs=pin 出处 spec.md:37；会话行选择器 [data-row-key^=session:] 实证 dsh-client-ui-workspace/lib/client.js） | pass | 0/5 | - |
| ptb-hover-pin-nav-row | 悬停导航行固定功能面板：hover nav[class*=panelList] 导航行→点击其📌→panel 页签出现且激活，功能页签无状态点 （出处：specs/pinned-tabs/spec.md:39-41 与 spec.md:141） | pass | 0/5 | - |
| ptb-pin-selfheal-after-rerender | 官方重渲染后📌按钮自愈：固定一个页签后点击「新建会话」触发官方会话树重渲染，全部会话行与导航行📌重新在位、已固定标记与页签不被冲掉 （出处：specs/pinned-tabs/spec.md:43-45；新建会话按钮 aria-label 实证 dsh-client-ui-sidebar/lib/client.js） | pass | 0/4 | - |
| ptb-duplicate-pin-activates-existing | 重复固定幂等与已固定唤回：固定功能面板后点击未固定导航行走官方视图（全部失活），再次交互已固定导航行→不新增页签、既有页签被激活、集合顺序不变（📌 对已固定行=取消固定属另一契约由取消固定场景覆盖；真机探针实证重复📌点击=集合清空，与 spec 悬停固定按钮条款一致）（出处：specs/pinned-tabs/spec.md:27-29,37） | pass | 0/3 | - |
| ptb-contextmenu-pin-and-unpin | 官方 ⋯ 会话菜单固定与取消固定：hover 会话行→点 ⋯ 菜单→「固定到页签栏」→再次 ⋯→「取消固定（关闭页签）」点击后页签关闭且 iframe 销毁；右键守卫验证插件不自绘菜单（宿主官方上下文菜单为行 hover ⋯ 菜单，右键在该宿主不存在——2026-12-15 裁决修复触发路径，断言全保留）（出处：specs/pinned-tabs/spec.md:51-57） | pass | 0/4 | - |
| ptb-drag-empty-bar-drop-hint | 空栏落点提示：经 composer 发首条消息使新建会话脱离 blank 态（官方 blank 行 draggable=false 不启动原生拖拽），拖该会话行进入空页签栏→显示「松开固定到这里」虚线落点提示，松开后成为首个页签并激活（2026-12-15 裁决补发消息步骤，断言全保留）（出处：specs/pinned-tabs/spec.md:67-69） | pass | 0/3 | - |
| ptb-drag-foreign-source-ignored | 不可解析来源忽略：拖入非侧栏行元素（如主区面板头部）到页签栏→栏不响应（无指示线、不新增页签） （出处：specs/pinned-tabs/spec.md:71-73） | pass | 0/3 | - |
| ptb-tab-switch-iframe-discipline | 切换页签不重载 iframe：两个页签间反复切换→舞台内 iframe 数量恒定、非活动 iframe 从 DOM 移除计数不变、活动 iframe 可见、零 console error（iframe 内草稿/滚动保留与 src 不重设由本场景实现轮注记核验+真机走查兜底：引擎无法穿透 iframe 断言内部 DOM） （出处：specs/pinned-tabs/spec.md:79-81） | pass | 0/3 | - |
| ptb-active-tab-hides-mainpanel | 激活页签时官方主面板隐藏：活动页签期间 [class*=mainPanel] 内联 display:none（节点仍在 DOM）、舞台占满主内容列；全部页签失活后恢复可见、舞台隐藏 （出处：specs/pinned-tabs/spec.md:83-85） | pass | 0/4 | - |
| ptb-stage-selfheal-after-rerender | 官方重渲染后舞台自愈：活动页签期间触发主列重渲染（切换全局面板）→舞台 [data-fdx-pinned-tabs=stage] 重挂回 [class*=centerCol] 末位（dom_structure）、活动 iframe 仍可见未被重载 （出处：specs/pinned-tabs/spec.md:87-89） | pass | 0/4 | - |
| ptb-embedded-mode-hash-contract | 嵌入模式 hash 契约外层证据链：固定会话页签后舞台内 iframe 存在且可见；iframe src=origin+pathname+#fenix-pinned-tabs=<id> 契约由实现轮注记核验（引擎 attribute_match 等值断言无法匹配执行期 origin，src 内容核验+iframe 内导航成功/侧栏隐藏由真机走查兜底） （出处：specs/pinned-tabs/spec.md:95-97；hash 出处 design.md:56） | pass | 0/3 | - |
| ptb-top-window-no-embedded-logic | 顶层实例不受嵌入逻辑影响：顶层窗口 navigate 到带 #fenix-pinned-tabs=panel:plugins 的 URL（window.top===window）→不收起侧栏（sidebarCol 可见）、无 embedded 样式节点（data-fdx-pinned-tabs=embedded 不存在） （出处：specs/pinned-tabs/spec.md:103-105；panelId plugins 实证 menu-order README.zh.md:88） | pass | 0/3 | - |
| ptb-close-inactive-tab-destroys-iframe | 关闭非活动页签：页签 A 活动时关闭页签 B→B 的 iframe 从 DOM 移除（舞台 iframe 计数减一）、A 仍活动未被重载、页签计数减一 （出处：specs/pinned-tabs/spec.md:111-113） | pass | 0/3 | - |
| ptb-close-active-tab-right-neighbor | 关闭活动页签邻位规则（右邻）：三页签 A/B/C 中间页签 B 活动时关闭 B → 右邻 C 被激活、B 的 iframe 移除（出处：specs/pinned-tabs/spec.md:115-117） | pass | 0/3 | - |
| ptb-close-tabs-to-empty-official-view | 关闭至空回官方视图：继续关闭右邻（无更右则左邻）直至唯一页签被关闭 → 全部失活、主区回官方视图、空态提示行出现（出处：specs/pinned-tabs/spec.md:115-117） | pass | 0/4 | - |
| ptb-click-pinned-row-activates-tab | 点击已固定会话行激活页签：侧栏点击已固定会话行→对应页签激活（主区显示其 iframe 视图）、不新增页签、官方选中照常完成 （出处：specs/pinned-tabs/spec.md:131-133） | pass | 0/4 | - |
| ptb-click-unfixed-deactivates-all | 点击未固定目标全部失活：活动页签时点击未固定功能导航项→全部页签失活、主区回官方视图显示该目标、页签栏常驻；再点击任一页签回到常驻视图 （出处：specs/pinned-tabs/spec.md:135-137） | pass | 0/3 | - |
| ptb-session-rename-follows-tab-title | 会话重命名跟随：经 composer 发首条消息使新建会话脱离官方 blank 态后固定，再经官方 ⋯ 菜单「重命名」→对话框改名→页签标题在官方目录推送后更新（text_match 断页签栏内持久 DOM 的标题文本），页签 id 与顺序不变（blank 行无 ⋯/不可拖/双击改名禁用——2026-12-15 裁决修复触发路径，断言全保留）（出处：specs/pinned-tabs/spec.md:31-33） | pass | 0/3 | - |
| ptb-panel-tab-no-status-dot | 功能页签不渲染状态点：固定功能面板页签→页签标题右侧无状态点元素（状态点容器不存在） （出处：specs/pinned-tabs/spec.md:141） | pass | 0/3 | - |
| ptb-tab-reorder-persists | 页签拖动排序持久化：把页签 C 拖到页签 A 之后→顺序更新、活动页签不变；刷新页面后顺序保持 （出处：specs/pinned-tabs/spec.md:155-157） | pass | 0/3 | - |
| ptb-refresh-restore-collection | 刷新恢复固定集合：固定三个功能页签且中间页签活动后刷新→按序恢复、活动页签保持、iframe 各自重载（舞台 iframe 计数=3） （出处：specs/pinned-tabs/spec.md:163-165） | pass | 0/3 | - |
| ptb-restore-drops-missing-session | 恢复时丢弃已删除会话：seed 持久化键含不存在会话页签+合法功能页签→navigate 后仅功能页签恢复（页签数=1）、持久化值修正（目录失配等待官方目录首推后判定，15s 未就绪保留并 warn） （出处：specs/pinned-tabs/spec.md:167-169） | pass | 0/4 | - |
| ptb-corrupt-storage-empty-set | 存储损坏按空集：seed 非法 JSON 到 fenix-pinned-tabs.v1→navigate 后按空集处理（空态提示行出现）、零 console error （出处：specs/pinned-tabs/spec.md:171-173） | pass | 0/3 | - |
| ptb-coexist-sidebar-tabs-pin-both-modes | 共装 sidebar-tabs 两态下固定入口可用：切「功能」态导航行📌在位可固定；切「工作区」态会话行📌在位；分段控件行为不变 （出处：specs/pinned-tabs/spec.md:191-193） | pass | 0/4 | - |
| ptb-coexist-menu-order-drop-semantics | 共装 menu-order 拖拽落点语义分离：拖导航行落导航列表内仅排序（无新页签）；拖导航行落页签栏仅新增页签（导航顺序不变） （出处：specs/pinned-tabs/spec.md:195-197） | pass | 0/4 | - |
| ptb-cli-skeleton-registry | 插件包骨架与注册形态：5 个新交付文件在场、package.json/cordis.patch.yml 可被解析、exports 三入口、engines 钉 0.2.x、platform=web、cordis.patch.yml 仅 insert 注册（tasks.md Deliverables 与 1.1） | pass | 0/8 | - |
| ptb-cli-static-discipline | 静态纪律守卫：node --check 通过 index.js/client.js、client.js 无字面色值（全部 --dsw-* token）、无 document.body.appendChild、gen_plugin_docs.py --check 退出码 0（tasks.md 6.1/5.3） | pass | 0/2 | - |
| ptb-dark-theme-follow | 暗色主题跟随：官方设置（账号菜单→设置弹窗）切暗色主题后页签栏仍可见且零 console error（颜色全部官方 token，随 body[data-ds-dark-theme] 自适应；不写字面色值由 cli 静态场景断言） （出处：specs/pinned-tabs/spec.md:187-189；暗主题标记 body[data-ds-dark-theme] 出处 sidebar-tabs 能力页；2026-12-15 裁决真机探针实证：panelEntry 导航行无设置行，设置入口=账号菜单弹窗，弹窗默认视图含 浅色/深色/跟随系统官方 themeCube 按钮） | pass | 0/3 | - |

## 本轮场景集变更

当前稳定场景集共 33 个（第 1 轮）。

- 无理由缺失 3 个场景，已以持久化集补齐：ptb-drag-session-row-to-bar、ptb-tab-contextmenu-close-others-right、ptb-overflow-shrink-and-dropdown
- 无理由缺失且备份缺定义的场景 3 个定义不可恢复，已剔除：ptb-drag-session-row-to-bar、ptb-overflow-shrink-and-dropdown、ptb-tab-contextmenu-close-others-right

> ⚠️ 本轮 planner 产出缺少既有场景且无理由，已以持久化集补齐后继续验证（不中断验证）。

