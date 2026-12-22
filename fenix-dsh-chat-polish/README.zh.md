# fenix-dsh-chat-polish

dsh web 对话区打磨插件（纯 client 半，零构建，先例 `dsh-plugin-loopback-trust`）。

**0.3.0 起**核心功能在官方设置页「Fenix 插件」分区内带独立开关，默认全开
（等于安装即用形态；**0.7.0 起「固定页签栏空态提示行」默认关闭**），关闭某项即时回退官方原生形态，无需刷新页面——见下文
[设置页独立开关](#设置页独立开关030-起)。0.3.x 起设置页可经「嵌入设置页面」
开关由弹出模态改为嵌入内容区的整页形态。**0.4.0 起**新增「独立页铺满内容
区域」开关（自 fenix-dsh-settings-dock 0.2.0 附带样式迁入，dock 0.3.0 起不再
附带）；「快捷登录」卡片改由私有嵌入槽 `fenix.auth.embed` 驱动（fenix-dsh-auth
0.2.0 起退役独立「登录」分区）。

## 功能

1. **对话列左右留白固定（2026-11-25：左 14px / 右 24px）**
   - 官方布局把消息列锁在 `--dsh-chat-content-width`（最大 920px）居中，宽屏两侧留白巨大；
   - 覆盖后：消息列与输入卡对齐铺满；原先两侧各留 24px，2026-11-25 按用户要求
     滚动容器左内边距收窄至 14px（消息更贴近左侧栏；右侧保持 24px，贴边滚动条
     不受影响；列为填充布局，右缘不变）；
   - 列宽拖拽把手隐藏（固定留白后无拖拽空间，且防止拖拽写入 localStorage 宽度偏好）；
   - 「回到底部」浮钮同步对齐；
   - **嵌入形态豁免**：Fenix Harness dashboard 嵌入（root 带 `.embeddedBody`）不受影响。

2. **滚动条对齐 dashboard 观感**（0.2.0-rc.2 的 dsh 自绘滚动条太淡太细且无箭头；
   0.3.x 起不再在设置面板暴露开关，功能默认保持开启）
   - dsh 滚动条全走 body 级变量（`--dsh-scrollbar-thumb/width`），`html body` 抬特异性覆盖；
   - 亮色 thumb `#a0a0a0`（hover `#8c8c8c`）/轨道 `#f1f1f1`，暗色按 dsh 自身的
     `body[data-ds-dark-theme]` 模式翻转（thumb `#969696`/轨道 `#202124`）；
   - 宽度 5px → 10px（`--dsh-scrollbar-width` 同时驱动 composer overlay 的滚动条
     让位偏移，随变量自适应）；
   - 2026-11-25 按用户要求收敛箭头按钮：四向 SVG 箭头只保留在会话滚动容器
     （`[data-conversation-scroll]` 作用域）上，其余滚动条（侧栏等）不再绘制；
   - 同日修复「底部 ▲▼ 两枚箭头叠排」：Chromium 对自定义滚动条按钮按老 Mac
     双按钮风格布局——decrement/increment 在顶、底两端各渲染一份。用
     `:start`/`:end` 隐藏错位副本（vertical end:decrement / start:increment、
     horizontal 同构），只留顶部 ▲ + 底部 ▼ 各一枚；底部 ▼ 按钮加高
     （11→16px）且三角上移（`background-position:center 3px`），箭头下方多留
     白、不贴页面底缘；
   - 同日把会话滚动条钉住页面最右缘：官方 ChatView root 右 padding 24px +
     scrollBody 自身 margin-right 2px，滚动条距页缘 26px，加
     `margin-right:-24px` 让滚动条贴住视口右缘（root/body overflow 可见、
     centerCol 右缘即视口右缘，无裁切）。

3. **输入框 80% 宽度居中**：`.card` 设 `width:80%`（InputBar 根节点本身
   `align-items:center` 自动居中），提示条与队列坞卡同步 80% 同轴。2026-11-24
   修复发送态宽度骤缩：按回车发送后 `machineBusy` 使输入面变
   `contenteditable="false"`，原 `:has([contenteditable="true"])` 锚失配 →
   输入卡回落官方 712px 上限、回合结束又弹回。现全部改锚官方恒定的稳定结构
   属性（输入卡 `[data-composer-card]`、输入面 `[data-composer-input]`，
   textarea 分支保留兜底），浏览/编辑/发送/hero 各态恒匹配。

4. **用户消息按 Markdown 渲染**
   - 官方只给 assistant 走 MarkdownText，用户气泡是纯文本投影；
   - 本插件经 keyed 插槽 `conversation.chat.node` 的 **priority 遮蔽**（ui-slots 契约：
     同 key 不同 priority 共存、最低优先级渲染）以 `priority: -10` 注册自定义渲染器，
     遮蔽官方 `UserMessageNodeView`（`user` 与 `steering` 两键）；
   - Markdown 渲染复用基线包 `@deepseek-ai/dsh-client-ui-primitives` 的 `MarkdownText`
     （GFM + TeX + 代码高亮，丢弃 raw HTML，与 assistant 同源安全模型）；
   - 气泡宽度占对话列 85%（官方原值 `min(content-width×0.702, 82%)` 太窄，此值有意
     偏离官方），附件视觉按官方 `MessageItem.module.css` 同值复刻，图片/文件卡行为一致；
   - 气泡悬停出现「复制」按钮（官方 MessageIconActions 无法跨 bundle 复用，此处补齐
     复制面；时间戳图标未保留）；
   - 渲染器崩溃经宿主 abdicate 机制自动退位回官方渲染器，不会白屏；
   - 提交回声与 pending steering 气泡仍由官方渲染（transient 节点，消息落定后即换
     本渲染器）。

5. **hero 工作区行左右缘对齐输入卡**（2026-11-10；0.3.x 起不再在设置面板暴露
   开关，功能默认保持开启）
   - `.wSkVaW_heroWorkspaceRow` 补与左缘同式的 `margin-right`，行右缘=输入卡右缘；
   - git 分支 / New worktree 复选（`.wSkVaW_heroOptions` 原生 `margin-left:auto`）
     随之落到对话框右上角，与左上的工作区/模式切换成对称布局。

6. **输入框历史消息导航**（2026-11-10，↑/↓ 召回已发送消息）
   - 在 `conversation.input.overlay`（list，session 作用域）注册 headless 控制器，
     session 条目自动收 `inputActions`（官方 `setDraft` 写草稿通道）、`useInput`、
     `useChat` 标准注入面，无任何私有 API；
   - 非浏览态仅当光标已在**首行**（DOM Range 几何对比）按 ↑ 才召回上一条已发送
     消息，多行文本的行间 ↑ 导航不受影响；
   - 浏览态内 ↑=更旧、↓=更新，↓ 越过最新一条 → 恢复进浏览态前缓存的未发送草稿
     并退出；Escape 同效；
   - 浏览态中任何编辑/发送（composer input 事件）静默退出，不留幽灵状态；
   - 历史源 = `useChat` 快照 `order → nodes` 过滤 `kind: user/steering` 按
     `data.seq` 排序，取 `type:'text'` 块拼接，相邻重复折叠；
   - 召回后光标置首（连按 ↑ 连续导航），↓/恢复后置末；IME 组合期（keyCode 229）
     与非 plain 相位不接管；
   - 监听为 document 捕获阶段单例，先于 Lexical 命令处理；组件异常由宿主
     SlotErrorBoundary/abdicate 兜底。

7. **嵌入设置页面**（0.3.x 新增，**默认开启**）
   - 官方设置页是 `createPortal` 到 body 的弹出模态对话框（overlay + 遮罩 +
     800px 居中面板）；开启后改为**嵌入内容区**的整页形态；
   - 实现为 JS 内联几何接管（不 reparent、不碰 React 内部）：面板挂载时把
     overlay 定位到内容区（`[data-conversation-content]` 所在
     `[class$="_centerCol"]` 主内容列）矩形上、面板铺满 100%、圆角/投影/遮罩
     清除；内容区尺寸变化经 `ResizeObserver` 跟随重算；
   - Fenix Harness dashboard embed 等无外壳 frame 的形态自动回退锚定对话根节点本身；
   - 关闭开关 / 面板卸载 / 内容区缺席（安全降级）时清除全部内联样式，即时
     恢复官方模态；Escape 与 header 关闭钮恢复可用；
   - **与 fenix-dsh-settings-dock 的共存反制**（2026-11-25）：settings-dock 的
     样式表会无条件把面板停靠铺满内容区（含遮罩隐藏、关闭钮隐藏），使「关闭
     = 回退官方模态」形同虚设。本插件在关闭态注入 EMBED_OFF 反制样式表（特异
     性逐条压过 dock），按官方 `VOzbGW_*` 声明值还原弹出模态；dock 未装机时
    反制值 = 官方值，无副作用。dock 的停靠职责已被本开关完全覆盖，可卸载。
    - **dsh 0.3.0 结构修缝（2026-12-22）**：0.3.0 把插件 portal 外包一层 body 直子
      `div[data-document-portal]`（display:contents），overlay 不再是 body 直接子节点；
      反制表与 dock 停靠表里的 `html body > div[role="presentation"]` 直子选择器全部
      失配（表现为「关了开关仍是嵌入态」）。两表 overlay 规则已改为后代组合器
      `html body div[role="presentation"]`，特异性不变、压制关系不变。

8. **独立页铺满内容区域**（0.4.0 新增，**默认开启**；自 fenix-dsh-settings-dock
   迁入，dock 0.3.0 起不再附带）
   - dsh 0.2.2-rc.5 起「插件」「自动化任务」等原设置分区改为独立页，官方把页面
     内容列锁在 960px 居中；开启后 `_pageBody`/`_pageBar > _pageHead`/
     `_pageContent` 各片段放开 `max-width`，内容列自适应铺满停靠宽度（右缘仅
     剩 24px 内边距）；
   - 四条规则带 `@media (min-width: 768px)` 守卫，窄视口（<768px）保持官方形态；
   - 关闭开关即时恢复官方 960px 居中上限，无需刷新页面。

9. **轮次导航靠右**（2026-12-22 dsh 0.3.0 修缝新增，**默认开启**）
   - 会话右侧的轮次导轨（`aria-label="轮次导航"`：刻度条 + 悬停预览卡）在 0.2.x
     停靠右侧；dsh 0.3.0 为给右上角会话面板让位把它挪到了左侧（上游注释原话
     *"The start edge: the end gutter belongs to the Session panel"*），开启后镜像回
     右侧：导轨 slot 经 `align-self: flex-end` 停到 column cross-end（它是 sticky
     项，`left/right` 只是粘性偏移、不参与水平定位——真机实证），frame 贴右缘 12px，
     刻度条改自右缘向左生长、焦点环镜像，预览卡改向左展开；
   - 全部规则以 `:has(> _frame > _scroller > _marks)` 圈定导轨 slot，不误伤侧栏
     会话行的同名 `_slot` 片段；
   - 关闭开关即时回上游左侧原样，无需刷新页面。

## 设置页独立开关（0.3.0 起）

### 设置页入口

打开 dsh web **设置页**，左侧分区导航在既有分区（账户/通用/模型/内置插件）
之后出现**「Fenix 插件」**条目（带对话气泡图标），点击进入分区面板。面板按
DSH 语境**分组渲染，每个分组整体装在一张圆角卡片里**（主题变量着色，暗色由
宿主接管）：

- **Deepseek Harness UI调整** —— 本插件的 7 个功能行（0.5.0 起含第 7 行跨插件
  语义行「侧栏功能/工作区切换」，见「跨插件联动契约」节），每行含功能名、
  一句话说明与独立开关控件（复用宿主基线包 `Switch`，宿主升级致导出漂移时
  降级为同构自绘 toggle）；
- **Deepseek Harness 快捷登录** —— 检测到 `fenix-dsh-auth` 0.2.0+ 在装时，把其
  登录设置组件嵌入本面板渲染（auth 0.2.0 起退役官方「登录」独立分区，改注册
  本插件分区条目以官方 children 表声明的私有嵌入槽 `fenix.auth.embed`，组内
  直接可用，无需切分区；用户名/密码输入框横向 100% 宽度，与 fenix 配置页输入框
  一致；升级窗口期旧版 auth ≤0.1.x 自注册的官方 `settings.section` 也保留兼容
  扫描，私槽命中优先、两者并存不重复嵌入）；**auth 未安装时该分组整体不出现**。

### 功能行开关（0.5.0 起 7 行，0.6.0 起 8 行；dsh 0.3.0 修缝起 9 行）

0.3.x 起面板不再暴露「滚动条样式」（`scrollbar`）与「hero 工作区行对齐」
（`hero-row`）两行——两项功能**默认保持开启**，且不再读取历史残留的关闭
override（视同开启，console 提示一次，残留键在下次开关写入时自然清除）；如需
恢复官方形态可手工写 localStorage 键（见持久化小节）。

| 功能行 | 开关 id | 关闭后的官方回退形态 |
| --- | --- | --- |
| 会话铺满内容区域 | `whitespace` | 官方 920px 居中布局恢复、列宽把手重新可见 |
| 独立页铺满内容区域（0.4.0） | `page-fill` | 插件/自动化任务等独立页恢复官方 960px 居中上限 |
| 输入框 80% 宽度居中 | `composer-width` | 官方宽度轴（952px 上限） |
| 用户消息 Markdown 渲染 | `markdown` | 官方等效纯文本投影气泡（附件/图片卡不变） |
| 输入框 ↑/↓ 历史导航 | `history-nav` | ↑/↓ 光标原生行为 |
| 嵌入设置页面 | `settings-embed` | 官方弹出模态对话框 |
| 轮次导航靠右（dsh 0.3.0 修缝） | `turn-rail-right` | 轮次导轨回上游 0.3.0 的左侧原样（刻度条与预览卡向右展开） |
| 侧栏功能/工作区切换（0.5.0，跨插件） | `sidebar-tabs` | 侧栏恢复官方默认布局（无「功能/工作区」tab 控件、Workspaces 区在全局导航下方）——开关的是 fenix-dsh-sidebar-tabs 的注入，见下节；**目标插件不在场时整行隐藏**（0.7.0，见下节） |
| 固定页签栏空态提示行（0.6.0，跨插件；**0.7.0 起默认关**） | `pinned-tabs-empty-bar` | **默认关** = fenix-dsh-pinned-tabs 在无页签时不渲染空态提示行（界面与未安装该插件一致；已有页签照常显示）；开 = 显示空态提示行，见下节；**目标插件不在场时整行隐藏**（0.7.0，见下节） |

任一开关切换**即时生效**（无需刷新页面）：关闭 = 该功能即时回退官方原生形态，
开启 = 恢复插件形态；其余功能互不影响。全部开关关闭 = 对话区呈现官方原生形态
（嵌入形态豁免除外）。

### 持久化与降级口径

- 开关状态持久化于 **localStorage** 键 `fenix-chat-polish.toggles`（JSON
  `{功能ID: bool}`，**只记录非默认项**——缺省开启的功能记 `false`、`DEFAULT_OFF_IDS` 内
  缺省关闭的功能（0.7.0 起 `pinned-tabs-empty-bar`）记 `true`；与默认等值的残留键读取即丢弃）；
- 刷新页面 / 重开浏览器后状态保持（按浏览器持久化，不跨浏览器、不进宿主 settings）；
- 存储值**损坏**（非 JSON / 未知功能键 / true 值）→ 忽略损坏部分按全开处理，
  页面正常加载、无未处理异常；
- localStorage **不可用**（隐私模式 / 配额满）→ 开关降级为会话内生效，控制台仅留
  一条降级告警，刷新后回默认（`pinned-tabs-empty-bar` 默认关，其余默认开），无未处理异常。

### 跨插件联动契约（0.5.0：`sidebar-tabs` 行；0.6.0 增 `pinned-tabs-empty-bar` 行）

「侧栏功能/工作区切换」行是 **fenix-dsh-sidebar-tabs 注入总开关**的跨插件语义
行（featureId `sidebar-tabs` 寄居本插件命名空间，本插件自身无对应 CSS 分块，
不入注入串）：

- 状态真相源：localStorage 键 `fenix-chat-polish.toggles` 的 `sidebar-tabs` 项
  （本插件所有，sidebar-tabs 只读）；持久化/降级口径与既有 6 开关完全一致
  （只记非默认项、损坏按默认容错）；
- 变更通知：toggleStore 在 `sidebar-tabs` 项变更**持久化落盘之后**向 `window`
  同步派发 `CustomEvent('fenix-sidebar-tabs:enabled', { detail: { enabled: <bool> } })`
  （事件名常量 `SIDEBAR_TABS_EVENT` 与 fenix-dsh-sidebar-tabs/client.js 顶部
  同名常量互指，改任一侧必须同步另一侧）；**其余 featureId 变更不派发**；
- 缺省口径：无记录 / 损坏 / 存储不可用一律按开启；只装 sidebar-tabs、未装本
  插件时其门控读不到关闭记录，行为与未加开关时一致（不存在反向硬依赖）；
- **行显隐按目标插件在场判定（0.7.0，`plugin-presence-protocol`）**：见下文
  「联动行按目标插件在场显隐」小节——`fenix-dsh-sidebar-tabs` client 半不在场
  时本行整体隐藏（取代旧「未安装时本行仍渲染」口径）；
- 不做跨标签页同步：其他标签页改开关不经 storage 事件联动本标签页，刷新后
  自然一致。

联动真机回归（2026-11-30 隔离 profile，dsh 0.2.2-rc.5）：第 7 行渲染序与双语
词条、开关即时生效、持久化只记关闭项、事件驱动卸载/重挂载（与
fenix-dsh-sidebar-tabs 0.2.0 联动）、sidebar-tabs 缺席死开关降级、与既有 6 开关
及快捷登录组互不破坏——均实测通过（证据
`.fenix/verify-evidence/add-sidebar-tabs-toggle/`）。


0.6.0 第 8 行「固定页签栏空态提示行」沿用同一契约：featureId `pinned-tabs-empty-bar`
寄居本插件命名空间（无 CSS 分块），真相源 `fenix-chat-polish.toggles` 的该项（**0.7.0 起缺省关闭** =
无页签时零渲染；持久化 `true` = 显示；读取侧 fenix-dsh-pinned-tabs 0.2.3 起同步为「非 true 即隐藏」），变更落盘后派发 `CustomEvent('fenix-pinned-tabs-empty-bar:enabled',
{ detail: { enabled: <bool> } })`（`LINKED_FEATURE_EVENTS` 表派发，`SIDEBAR_TABS_EVENT` 常量不变），
fenix-dsh-pinned-tabs 只读门控 + 事件即时挂载/卸载空态栏；该插件 client 半不在场时
本行整体隐藏（0.7.0 起按在场显隐，见下节）。

#### 联动行按目标插件在场显隐（0.7.0，`plugin-presence-protocol`）

第 7 / 8 两行是「寄居」本插件命名空间的跨插件开关，开关对着一个不在场的插件会让
用户误判「插件没生效 / 没打包」。0.7.0 起两行按目标插件 **client 半已加载**（在场）
显隐：

- **判据 = client 半已加载，而非「已安装」**：目标插件 client 半在注入生效后向
  globalThis 登记表 `__fenixPluginPresence`（`Set<插件包名>`）写入自身包名并派发
  `CustomEvent('fenix-plugin-presence', { detail: { name, loaded } })`。已装但没加载
  成功（版本门拒载 / 宿主清单停用 / 锚点失配零注入退出）时开关同样无效，隐藏更
  准确；DSH 没有面向 client 插件的公开「已安装插件」查询服务，故由目标插件自己
  公告（登记表键名 `__fenixPluginPresence` 与事件名 `fenix-plugin-presence` 三处
  逐字一致：本插件消费侧、pinned-tabs / sidebar-tabs 公告侧，各插件 tests 源码钉
  兜底）；
- **`sidebar-tabs` 门控禁用态仍算在场**：fenix-dsh-sidebar-tabs 的功能开关（本
  分区第 7 行）为关时其 client 半仍存活、仍公告在场——该行正是重新启用的唯一
  入口，若按「未注入 = 不在场」隐藏将形成「关闭后无法再开启」死锁；
- **实现口径**：FEATURES 第 7 / 8 行带可选 `requires`（`sidebar-tabs` →
  `fenix-dsh-sidebar-tabs`，`pinned-tabs-empty-bar` → `fenix-dsh-pinned-tabs`）；
  分区渲染前按登记表过滤（无 `requires` 的本插件自有功能行不受影响），并订阅
  `fenix-plugin-presence` 事件实时重渲染——目标插件公告/撤销后对应行即时出现/
  消失，无需刷新页面；末行样式（去除底部分隔线）按**过滤后**的可见行列表判定，
  不留悬空分隔线；
- **隐藏行保值**：行隐藏只是不渲染，不清除也不改写 localStorage
  `fenix-chat-polish.toggles` 中的既有开关值；目标插件回到在场时该行以原值复现；
- **兼容口径（两侧同版发布）**：旧版目标插件（无在场公告）配新版本插件时，判据
  取不到在场即隐藏（fail-closed）——比「显示一个无效开关」更贴近语义；新版本
  目标插件 + 旧版本本插件 → 行恒显示（旧行为），无异常。若设置页少了两行而
  功能疑似未生效，先确认目标插件版本已更新。
### 插槽失配降级行为

设置分区经官方 keyed 插槽 `settings.section` / `settings.section.icon` 注册；
0.4.0 起分区注册项还以官方 children 表附带声明私有嵌入槽 `fenix.auth.embed`
（auth 0.2.0+ 登录组件的注册面——store 对未声明槽名的 register 恒拒绝，槽名
必须随本分区条目存续，auth 插件加载顺序无关，声明卸载时其注册项由 store 连带
注销）。
dsh 升级致槽契约漂移时：**仅设置分区菜单缺席**（console 留一条降级告警），各
功能的默认行为不受影响、不出现页面报错；此前经 localStorage 关闭的功能保持关闭
（开关 store 独立于分区 UI）。**嵌入形态**（Fenix Harness dashboard embed，root 带
`.embeddedBody`）整体验免不受任何开关影响。

## 版本韧性（0.2.1 起）

留白覆盖选择器**不再钉扎构建哈希**。CSS-modules 类名 = 构建哈希前缀 + 语义后缀，
后缀（`_scroll`/`_column`/`_card`…）源自组件源码类名、跨版本稳定，因此 0.2.1 起
一律用**语义后缀匹配** `[class$="_suffix"]` + 结构锚点（`[data-conversation-scroll]`、
`:has(textarea)`）书写，dsh 升级不再静默失效：

| 语义后缀 | 来源组件（rc.1 实证） | 锚点保障 |
| --- | --- | --- |
| `_scroll` `_column` `_toBottomSlot` | ChatView | `[data-conversation-scroll]` 后代限定 |
| `_root` `_card` `_notice` `_dock` | InputBar/QueueDock | `:has(textarea)` 限定（构建内 composer 是唯一 textarea），card 限直接子级 |
| `_userStack` | MessageItem | 后缀全构建唯一；宽度变量钉回官方 fallback 748px，气泡不受全宽化影响 |
| `_composerHero` `_heroWorkspaceRow` `_embeddedBody` | ConversationRoot | 后缀全构建唯一 |

0.2.0 及之前按 rc.2 构建哈希钉扎（`EvIC1a`/`uV2eYG`/`_7yHdaG`/`wSkVaW` 前缀），
dsh 升级后哈希漂移 → 覆盖静默失效回官方布局（部署实证 2026-11-17：新装机 dsh
非 rc.1/rc.2 时会话回到 920px 居中）。若未来某规则因上游改名失效，仅该条覆盖
降级，其余不受影响；届时按新版构建产物的类映射核对语义后缀是否变化。

## 安装（web profile）

1. `/root/.dsh/profiles/web/package.json` 增加依赖：
   `"fenix-dsh-chat-polish": "link:/root/dsh-plugins/fenix-dsh-chat-polish"`
2. `node_modules/fenix-dsh-chat-polish` 建到插件目录的 symlink（同仓内其他插件）；
3. `/root/.dsh/profiles/web/cordis.patch.yml` 的 `insert:` 清单加入
   `{id: fenix-dsh-chat-polish, name: fenix-dsh-chat-polish}`
   （教训：`dsh plugin add` 不自动插清单，缺失则 loader 不实例化）；
4. `systemctl restart dsh-web.service`。

## 验证配方

```bash
# 宿主侧：日志无 "entry did not activate" 新增
grep -i "did not activate" /var/log/dsh-web.log | tail -1
# 浏览器侧（playwright）：
# - [data-width-handle] computed display == none
# - .EvIC1a_scroll computed padding-left == 14px (left) / 24px (right)
# - 输入卡宽度 == 消息列宽度
# - [data-chat-user-markdown] 节点内含 _markdown_* 类（MarkdownText 已挂载）
# - 设置分区：nav 含「Fenix 插件」条目；面板含「Deepseek Harness UI调整」分组
#   七行（auth 0.2.0+ 在装时另有「Deepseek Harness 快捷登录」分组），行内
#   [role="switch"][aria-checked] 与实际生效状态一致
# - page-fill 开启：「插件」「自动化任务」独立页内容列铺满停靠宽度；关闭开关
#   即时回弹官方 960px 居中
# - 嵌入设置页面开启：设置面板 overlay 覆盖内容区（panel 100%×100%、无圆角/
#   投影/遮罩），关闭开关即时回弹官方 800px 居中模态（含遮罩与关闭钮——
#   settings-dock 在装时由 EMBED_OFF 反制样式表还原）
# - 发送态宽度：按回车发送后（输入面 contenteditable="false"）输入卡仍保持
#   80% 宽度不骤缩
# - markdown 关闭态：[data-chat-user-plain] 节点为纯文本气泡（无 MarkdownText）
```
