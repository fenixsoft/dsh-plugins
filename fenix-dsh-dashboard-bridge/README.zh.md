# fenix-dsh-dashboard-bridge

把 Fenix Dashboard（`127.0.0.1:8787`）集成进 dsh web：左侧栏出现 dashboard 菜单（5 个固定条目 + 每项目动态条目），点击在主面板内嵌显示对应页面；右侧边栏（对话界面右缘 dock）有「Fenix 项目」页签可直达项目首页/文件浏览；文件右键可「在 Fenix 项目中定位」（在右侧边栏页签内深链打开项目并定位到该文件）；内容经 dsh web 同源反代，公网远程（frp + trusted-host 暴露面）可用，dashboard 的 SSE 自动刷新特性原样保留。

另承载 **URL 路由器**（`src/client/urlRouter.ts`，2026-12-14）：dsh web 的页面切换与会话切换同步进外层 URL 的 hash（`#panel=<id>&route=…` / `#session=<id>`），可分享、可刷新、可前进后退——发链接给别人即直达同一页面/会话，见下文「URL 同步」节。

## 插件形态

dsh 0.2.0-rc.2 双面插件（对齐 `cc-import` 先例）：

- **Host 半**（`src/host/`，`lib/index.js`，Node ESM）：cordis 插件类，向
  `@deepseek-ai/dsh-host-webserver` 的 WebServer 服务注册一条 `prefix` 路由
  （默认 `/fenix-dashboard/`），把前缀内请求剥离前缀后转发到上游 dashboard
  （默认 `http://127.0.0.1:8787`）：
  - 方法 / 查询串 / 请求体透传；请求头白名单拷贝（`host` 改写为上游 authority，
    追加 `x-forwarded-proto/path`）；
  - 响应状态 / 头原样回写（剥离 `content-length` / `transfer-encoding` 交由
    node 重算），响应体逐块 pipe 不聚合——SSE 事件块产出即达，无攒批延迟；
  - 不设请求超时（SSE 长连接）；客户端断开（响应流关闭）即终止对应上游请求
    （上游 dashboard 有常驻 SSE 连接数上限，防面板反复切换累积泄漏连接）；
  - 上游连接失败（拒绝/超时/DNS）返回 502 与可读 HTML 提示页（含「Fenix
    Dashboard 未启动」与启动指引），异常不外溢；错误日志（含 upstream 地址与
    原因）是远程侧定位问题的唯一抓手；
  - **无鉴权**（用户定调 2026-10-14）：不校验 dsh 浏览器会话 cookie，dashboard
    数据可达性完全等于 dsh web 网络可达性（信任边界 = frp 暴露面）。
  - **noVNC 实况流升级路由**（`src/host/upgrade.ts`）：另注册一条**固定**的
    WebSocket 升级路由 `<prefix>api/playgroup/viewer/websockify`——WebServer 只把
    升级请求交给精确路径的 `registerUpgrade` 路由（未命中直接销毁连接），HTTP
    prefix 反代不接手升级；而 viewer 的 websockify 路径逐轮不同。轮次端点名经
    查询串 `?endpoint=` 携带（dashboard 前端嵌入态给 noVNC 页面传 `path` 参数
    指向它），隧道把请求行改写回 dashboard 的动态路径
    `/api/playgroup/viewer/<endpoint>/websockify` 后做原始 TCP 双向搬运（握手与
    后续帧全透传）。端点名白名单不命中回 400 且不连上游（不是开放代理）；上游
    不可达回 502 并留错误日志；升级后的 socket 是半开语义，任一侧
    `end/close/error` 即销毁双方（只监听 `close` 两端都不关，实测泄漏）。
- **Client 半**（`src/client/`，`lib/client.js`，浏览器 CJS）：
  - `sidebar.panellist` 列表插槽注册 5 个固定条目（线性图标 + 中文名）：
    `fenix-overview→#/overview`（概览）、`fenix-settings→#/settings`（配置）、
    `fenix-activities→#/activities`（运维）、`fenix-command-center→#/command-center`
    （指挥中心）、`fenix-help→#/help`（帮助），order 10–18（曾短期加挂
    `fenix-projects` 左侧条目，2026-11-11 按「侧边栏」语义纠正移除——项目直达
    改由右侧边栏页签承载，见下）；
  - **右侧边栏「Fenix 项目」页签**（2026-11-11）：经
    `@deepseek-ai/dsh-client-ui-sidebar-right` 两段注册——`ctx.sidebarRightTabs.register`
    （definition：id `fenix-dsh-dashboard-bridge`、kind `fenix-dashboard`、
    `keepMounted:true` 跨会话/隐藏保活、title「Fenix 项目」、guide 条目出现在
    dock「New tab / Start」列表）+ `sidebar.right.pane.tab` keyed 插槽注册 body
    （`props.useTabInfo()` 读 `tab.navigation.params` 拼 iframe src：无 params
    →`#/projects` 项目列表，带 `params:{project,path}` →
    `#/projects/<project>?tab=home&path=<path>` 深链）；
  - **文件右键「在 Fenix 项目中定位」**（2026-11-11）：经
    `@deepseek-ai/dsh-client-ui-context-menu` 注册 `target:'file'` 菜单——resolve 期
    以会话 cwd（`ctx.sessions.list` 快照）解析目标文件绝对路径，与项目根路径表
    （60s 同步的 `<prefix>/api/projects`）做最长前缀匹配；命中时菜单首项
    「在 Fenix 项目「<名>」中定位」优先调 `ctx.sidebarRight.openTab` 在右侧边栏
    「Fenix 项目」页签内深链直达该文件，侧栏服务缺席时回退主面板 +
    `#/projects/<name>?tab=home&path=<rel>`；未命中/服务缺席时不出菜单项
    （零污染降级）。依赖 `dsh.client.inject` 声明 `dsh-client-ui-context-menu`、
    `dsh-client-ui-session` 与 `dsh-client-ui-sidebar-right`；
  - layout `main` keyed 插槽以相同 id 注册 iframe 面板（铺满、无边框、按 layout
    契约预留顶部 clearance）；面板切换即卸载/重挂（无 keep-alive，深链页面身份保留）；
  - **URL 路由器**（`src/client/urlRouter.ts`，取代早期只桥接首层面板的
    `deepLinkPanels`）：订阅官方当前会话事实源（`ctx.sessions.list` 中
    `retainedBy.mainView > 0` 的行，与文档标题同源）与面板选中
    （`ctx.layout.panelInfo`），把「面板 + 面板内路由 / 会话」写进外层 URL hash；
    面板 iframe 挂载期间轮询同源 `contentWindow.location.hash`（dashboard 为
    umi4 pushState 导航、不发 hashchange）同步面板内路由；`hashchange` 读向驱动
    `selectPanel` / `uiWorkspace.openSession`；boot 落点深链优先。形态与语义见
    「URL 同步」节；
  - 启动拉取 `<prefix>/api/projects` 生成每项目动态条目（id `fenix-project-<name>`、
    label 项目名、首字母圆形徽标、深链 `#/projects/<name>`）；60s 周期 + window
    focus 重拉，以 name 有序集合为指纹幂等 reconcile（新增注册、消失 dispose、
    无变化零操作）；拉取失败/空列表仅保留固定条目，无未处理异常。同轮把
    项目根路径表沉淀进共享 store（`setProjectRows`——右键定位与工作区行名称
    导航的判据数据源）。
  - **工作区行名称导航**（`installWorkspaceNav`，panels.tsx）：命中项目的工作区
    行名称文本上挂透明拦截层（`data-fenix-wsnav`），点击 → **回该项目首页（SPEC
    列表）**——`projectHomeOpener(router)` 经 URL 路由器 `navigatePanel
    ('fenix-project-<name>', '#/projects/<name>')` 显式带首页路由（2026-12-18 起；
    此前裸调 `ctx.layout.selectPanel`，地址栏已带 SPEC 详情 `&route=` 时会被按
    「深链保留」处理而停在详情回不到列表）。当前就在该面板时驱动 iframe 回首页
    并 replace 对账 URL（不增历史条目）；不在该面板时 push `#panel=<id>` 后按
    首页挂载。拦截层事件**不在闭包里
    直调本实例**，而是事件期经 `fiberLive.ts` 的 globalThis 委托注册表解析「最新
    存活实例」执行（2026-12-14，HMR 换代僵尸自愈，见下文「URL 同步」节末尾）。

## 配置键（loader 行 config，可省略）

| 键 | 默认值 | 说明 |
| --- | --- | --- |
| `upstream` | `http://127.0.0.1:8787` | 上游 dashboard Origin（http/https；尾斜杠自动去除） |
| `prefix` | `/fenix-dashboard/` | dsh web 侧 URL 路径前缀（自动归一为尾斜杠形态） |

loader 行示例：

```yaml
- id: fenix-dsh-dashboard-bridge
  name: fenix-dsh-dashboard-bridge
  # config 可整体省略（取上方默认值）；覆盖示例：
  # config:
  #   upstream: http://127.0.0.1:8787
  #   prefix: /fenix-dashboard/
```

## iframe src 契约

所有面板的 iframe src 恒为：

```
<prefix>/?embed=1&apiBase=<prefix>#<hash-route>
```

- `embed=1` 与 `apiBase=<prefix>` 两参数位于 hash 之前（`location.search` 可读），
  深链在 hash 内不受影响；
- URL 路径前缀保留尾斜杠（`<prefix>/?...`），`apiBase` 取同一 prefix **去尾斜杠**
  形态（默认前缀下为 `/fenix-dashboard`），上游以 `apiBase + '/api/...'` 直拼
  不产生双斜杠；
- 默认前缀下「项目」条目的 src 为
  `/fenix-dashboard/?embed=1&apiBase=/fenix-dashboard#/projects`。

两参数的消费方在 Fenix Harness 仓库（SPEC `add-dashboard-embed-mode`）；bridge 侧只负责
拼装，参数缺省时 dashboard 行为与现状一致。

## URL 同步（hash 路由，2026-12-14）

外层文档 URL 的 hash 是宿主视图的完整表达（dsh 静态服务对不存在的路径返回 404，
路径型深链 `/session/…` 不可用，只能落 hash；`?token=` 登录查询串原样保留）：

| 形态 | 含义 |
| --- | --- |
| `#panel=<id>` | 首层面板（与早期 `deepLinkPanels` 链接逐字兼容） |
| `#panel=<id>&route=/projects/x/specs/y` | 面板内 dashboard 路由（等于面板默认首页时省略） |
| `#session=<sessionId>` | 会话视图 |

三种形态互斥（面板视图下当前会话保持不变但不进 URL）。

**写向（视图 → URL）**：当前会话 / 面板选中变化 → 重算 hash，与当前不同才写；
boot 落点完成后 **push**（后退可回上一个会话/面板），boot 落点前零写入（启动
恢复链路的会话换手不得冲掉用户带来的深链）。面板内路由变化 → **replace**。

**面板内历史收编**：面板 iframe 挂载后接管其窗口的 `history`——`pushState` 改为
`replaceState`，`back/forward/go` 重定向为宿主自管的路由栈步进。原因：iframe
自己的 pushState 产生联合历史子条目，面板卸载（切会话/切面板）后这些子条目随
iframe 失效，浏览器后退落入其中会被 Chrome 静默拒绝（后退键卡死在旧内页）。
收编后顶层历史条目只由宿主的面板/会话切换产生：`[会话 A] → [概览(路由随内页
导航 replace)] → [会话 B]`，后退/前进在会话与面板间干净往返；dashboard 内
「返回」按钮（`history.back()`）语义不变（栈内回到上一内页）。

**读向（URL → 视图）**：`hashchange` → 解析 → `layout.selectPanel` /
`uiWorkspace.openSession`（当前会话未变但面板在显示时 `selectPanel(null)` 回会话
视图）；未注册面板、不存在/已归档会话 → warn 并把 URL 规范化回真实视图。读向
导航期间宿主状态换手不写历史（否则 `retain` → 面板仍选中 → 误 push 一条面板
条目），结束后一次 replace 对账。手输根地址（无 hash）不驱动导航。

**boot 落点**（取代「刷新一律落新会话」）：`#session=` 有效 → 直达该会话（刷新
停在当前会话）；`#panel=…[&route=]` → 直达面板（项目面板晚于 boot 注册是常态，
宽限轮询 10s 等注册即直达）；深链失效（会话不存在/已归档、面板宽限超时未注册）
→ warn 回落默认落点（新会话），URL 随之改写为真实落点；无深链 → 仍落新会话；
工作区/会话列表 10s 内未就绪 → 落点失败告警，但 URL 同步照常启用。
带 `&route=` 的面板深链在 iframe 挂载时作为 src 的 hash（`srcRouteFor`），挂载期
src 固定为挂载时路由（宿主重渲染不改 src，否则 iframe 整页重载）。

**面板内路由的重置与保留**：用户经侧栏切到别的面板 → 该面板路由重置为默认首页
（URL 不带 `&route`）；URL 已点名同一面板且带 route（深链 / 项目面板晚注册补切）
或经 `navigatePanel`（文件右键「在 Fenix 项目中定位」）→ 保留。

**工作区行名称点击 = 回项目首页**（2026-12-18）：点名称走 `navigatePanel` 显式
携带首页路由，pending 路由优先于地址栏——无论当前停在哪个 SPEC 详情、页面是否
以 `#panel=fenix-project-<name>&route=<详情>` 打开/刷新，点工作区名都回到
`#/projects/<name>`（SPEC 列表），URL 规范化为 `#panel=<id>`。深链、前进后退、
boot 落点与晚注册补切的保留口径不变（它们不经名称点击入口）。同面板内回首页是
replace 对账：宿主 store 对同值 `selectPanel` 不通知订阅者，路由器不依赖订阅写
URL，也不产生「后退键退半步回详情」的顶层历史条目。

**已知边界**：

- 子代理（subagent）视图只记父会话 id，深链打开落到父会话主视图；
- 右侧边栏「Fenix 项目」页签内的 iframe 不同步路由（非 main 面板）；
- 工作区不单独编码（打开工作区 = 落到其空白会话，URL 即 `#session=`）；
- 密码登录（fenix-dsh-auth 登录页表单 POST `/auth/login`）不保留 hash：表单
  提交的请求 URI 无 fragment，303 跳转链按 RFC 7231 继承不到——未登录的收件人
  经密码登录后落默认页；token URL 通道（`/?token=…#session=…`）实测保留深链。
  需要密码通道也直达时须在 fenix-dsh-auth 侧透传 hash（独立改动）。
- **client HMR 换代僵尸**（2026-12-14 真机复现并修复）：插件 bundle 重建
  （`pnpm build` / `touch lib/client.js`）→ dsh client HMR 换代时，实测多代
  fiber 生命周期重叠——旧代 fiber 宿主上下文已失效（`ctx.layout` 抛
  `cannot get required service "layout" in inactive context`），但其命令式外挂
  DOM / 订阅 / 定时器仍在（apply disposer 未跑成）。修复前的症状：侧栏工作区
  名点击无反应（旧代拦截层被新代幂等采纳，点击落到失效闭包）、地址栏 `/` ↔
  `#session=` 闪变与历史条目污染（旧代路由器订阅仍活、每次通知 push `/`）、
  控制台每秒刷「固定条目 … 重注册失败 inactive context」（旧代语言轮询）。
  修复口径（`src/client/fiberLive.ts`）：① 拦截层 click/hover 事件期解析
  「最新存活实例」委托（存活判据 `ctx.fiber.uid !== null && state ∈ {LOADING,
  ACTIVE}`，cordis 在 `parent.extend({fiber})` 时把 fiber 定义为 ctx 自有属性，
  失效上下文读取不抛），全灭则不拦截（原生兜底）；旧代码挂的层（无
  `data-fenix-wsnav-delegate` 标）首次 rescan 即换层，升级落地免刷新自愈；
  ② 路由器写向/读向入口探活，失效即自 dispose（退订 + 摘 hashchange）；
  ③ 语言轮询 stop 后不续期、失效自停；运维徽标 reregister 失效自停。
  验收：touch 触发 HMR ×4，每次点击拦截层均正确切面板、零 inactive-context
  warn、history 只有合法导航条目。**残余（dsh 侧 HMR 卸载不完整，插件侧不可
  修）**：旧代的 `sidebarRightTabs` / `contextMenus` 注册不随换代释放，新代
  apply 时 `register` 报 already registered / Duplicate 并降级 no-op（右缘
  「Fenix 项目」页签与文件右键菜单由旧代注册继续服务，功能不断），刷新即净。

## dsh 版本兼容表

| dsh 版本 | 兼容性 | 说明 |
| --- | --- | --- |
| 0.2.0-rc.2 | ✅ 唯一钉版 | 开发与验收基线（webserver 命名路由、client-modules 装载、`sidebar.panellist` 列表插槽、layout `main` keyed 插槽、`ctx.layout.selectPanel`、`sidebar.right.pane.tab` keyed 插槽 + `ctx.sidebarRightTabs`/`ctx.sidebarRight`） |
| 0.2.2-rc.5 | ✅ 验收通过 | URL 路由器以 rc.5 真机验收（`ctx.layout.panelInfo` 订阅、`ctx.sessions.list` 的 `retainedBy.mainView` 当前会话事实源、`ctx.uiWorkspace.openSession`、工作区快照 `archivedSessionIds`）；真机验收清单见 `docs/help/fenix-dashboard-bridge-install.md` |
| 其它/升级 | ⚠️ 须同步重测 | 插槽契约可能漂移；升级流程与 `dsh-bundle` 同规约：重装 peer（`@deepseek-ai/cordis ~4.0.4`）+ 全量冒烟（README 安装文档的真机验收清单） |

## 构建与测试

```bash
cd fenix-dsh-dashboard-bridge
pnpm install        # 生成 pnpm-lock.yaml
pnpm build          # tsdown 双入口 → lib/index.js + lib/client.js
pnpm typecheck      # tsc --noEmit
pnpm test           # vitest（311 用例：透传 / SSE 时间差 / 降级 / reconcile / src 契约 / 右键定位 / 右侧边栏页签 / 行沉淀回归 / noVNC WebSocket 升级隧道 / URL 路由器：hash 编解码、视图→URL、URL→视图、selectPanel 包装、名称点击回首页（同面板 replace 对账，宿主同值重选通知/不通知两形态）、iframe 路由观察与历史收编、boot 深链优先、失效实例自守 / fiber 存活探测与名称导航委托注册表 / 评审修复回归）
```

环境要求：Node ≥ 24、pnpm ≥ 10。

测试不依赖真实 dsh 与真实 dashboard：`@deepseek-ai/cordis` 经 vitest 内联桩解耦
（构建期类型缝见 `src/types/dsh-runtime.d.ts`），mock 上游用 `node:http` 真实起服；
SSE 流式断言为真实计时器时间差断言（2s 间隔事件块，产出即达，禁聚合缓冲）。

## 安装

见 [docs/help/fenix-dashboard-bridge-install.md](../docs/help/fenix-dashboard-bridge-install.md)。
