# 验证报告：add-float-maximize-and-session-resume

> ⚠️ 本报告由框架于 2026-12-03T02:51:31Z 自动合成（裁决 Agent 未写报告，已由框架合成），内容为结构化验证产物（report.json / .fenix-run-result.json）的忠实渲染。
> 报告时效标记（判定本报告是否属上一轮）：合成源轮次指纹：report.json@2026-12-03T02:44:53.745265+00:00+run-result@mtime1796266284137454421

## 结论：❌ 未通过（Bug Found）

**状态：bug-found — 10/18 场景通过，8 失败，0 错误（1 个真实产品 Bug）**

10/18 PASS（补丁脚本四态、单测 29+10+57、静态契约、文档、live dry-run 只读）。8 个非 PASS 同根因聚合为 1 个 critical 产品 bug：session-resume 插件定时器回调无 inject 访问 agents 打崩 dsh web 宿主（fatal load failure），代理 502 使 7 个 web 场景无 DOM、装配核查握手失败；窗口外复核宿主仍死。静态情报复核：「还原/最大化」均为 aria-label/title 属性选择器不受 autoInsertSpace 影响；「文件」页签目标为自绘 tablist button[role=tab]（非 antd Button 面），均判非确定性缺陷、留健康实例复验。8 场景均 product-bug/failed；场景文件与 harness 无需修复，修复 bug 后以新实例重验。

| 指标 | 数量 |
| --- | --- |
| 通过 | 10 |
| 失败 | 8 |
| 错误 | 0 |
| 产品 Bug | 1 |
| 本链增量 Token（输入） | 17.47M |
| 本链增量 Token（输出） | 0.14M |


## 真实产品 Bug

### BUG-01（severity=critical）· step_error/exit_code（宿主进程崩溃连锁，8 场景同根因聚合为 1 bug）

- 关联场景：fm-instance-assembly-checks、fm-web-float-open-button-injection、fm-web-maximize-fills-viewport、fm-web-restore-returns-rect、fm-web-maximize-fill-alt-viewport、fm-web-maximize-mutex-two-floats、fm-web-maximize-refresh-persistence、fm-web-maximize-dockback-cleanup
- 描述：fenix-dsh-session-resume 调度定时器回调链（resume.ts runOne→isActiveSession→index.ts isActiveImpl）在无 inject 上下文解引用 ctx.agents，cordis 抛 cannot get property "agents" without inject，dsh web 宿主 fatal load failure 整进程退出；验证实例后端（33903）死亡，代理 41825 持续 502，7 个 web 场景拿到错误页无 DOM、装配核查握手失败，8 场景连锁失败
- 根因：src/host/index.ts:127-129 isActiveImpl 闭包在调用时才读 this.ctx.agents，调用点位于 resume.ts:33-36/87-93/119 的 setTimeout 调度链（无 inject 作用域）；修复方向：在 inject 作用域内解析 agents 服务并捕获引用传入调度器（或以 inject 包裹回调），并补「定时器回调内服务访问不抛 without inject」契约用例
- 证据（场景 fm-instance-assembly-checks 结构化证据，引用）：
  - failed_assertions: [{"type": "exit_code", "selector": "as=assembly", "expected": 0, "actual": 1}, {"type": "output_match", "selector": "stdout contains BUNDLE-OK", "expected": "BUNDLE-OK", "actual": "INDEX-CODE:502"}, {"type": "output_match", "selector": "stdout contains PROFILE-REG-OK", "expected": "PROFILE-REG-OK", "actual": "INDEX-CODE:502"}, {"type": "output_match", "selector": "stdout contains BOOT-CLEAN-OK", "expected": "BOOT-CLEAN-OK", "actual": "INDEX-CODE:502"}]
  - screenshots: []
  - first_failed_step: 步骤1（as=assembly）token 握手返回 INDEX-CODE:502（batch1）：dsh web 宿主已被本 SPEC 插件 fenix-dsh-session-resume fatal crash（web-boot.log: cannot get property "agents" without inject），全窗口无健康后端；窗口外复核 33903 仍无监听、41825 仍 502


## 场景结果

| 场景 | 描述 | 状态 | 失败断言 | 分类 |
| --- | --- | --- | --- | --- |
| fm-deliverables-present | 交付物在场（tasks.md Deliverables 清单 24 个 kind:new 文件）：fenix-dsh-float-maximize 六件（package.json/index.js/client.js/cordis.patch.yml/README.zh.md/tests/maximize-logic.test.mjs）、fenix-dsh-session-resume 十三件（package.json/cordis.patch.yml/README.zh.md/pnpm-workspace.yaml/tsconfig.json/tsdown.config.ts/vitest.config.ts/src/host/index.ts/src/host/resumeScan.ts/src/host/resume.ts/src/shared/resumeRules.ts/src/types/dsh-runtime.d.ts/tests 三件）、scripts/patch-retry-policy.py、scripts/tests/test_patch_retry_policy.py、docs/help/provider-retry-policy.md、docs/help/float-maximize-and-session-resume-install.md。任一缺失即 fail（包骨架未落地）。 | pass | 0/2 | - |
| fm-maximize-logic-tests | 浮窗最大化纯逻辑单测全绿（tasks.md 任务 1.4/4.2）：node 直跑 fenix-dsh-float-maximize/tests/maximize-logic.test.mjs，铺满矩形计算、最大化判定（epsilon）、单实例互斥决策、记录清理等纯逻辑回归；锚定失败静默退出分支无法在真机注入官方 DOM 故障，注入顺序/锚点降级等 DOM 缝细节由本套件钉死（spec.md「锚定失败静默退出」Scenario 的测试载体）。 | pass | 0/1 | - |
| fm-patch-dryrun-fresh | 补丁脚本 dry-run 零落盘（specs/add-provider-unbounded-retry/spec.md「dry-run 不落盘」Scenario、tasks.md 任务 2.1）：对未打补丁的 fixture（--file 指向临时目录文件，形状复刻 live profile 的 llm-pi-ai/providers.bigmodel-cn 条目：apiKeyEnv/api/baseURL/models/displayName）执行默认 dry-run（无 --apply）：exit 0、目标文件逐字节不变、stdout 提示将写入的 retryPolicy（含 always 与 backoff 三参数）与目标路径。 | pass | 0/3 | - |
| fm-patch-apply-idempotent | 补丁脚本 apply 幂等且保守（spec.md「apply 幂等」Scenario、tasks.md 任务 2.1）：对未打补丁 fixture 依次执行多次 --apply：首次写入成功且文件仍可被脚本自身回读校验（第二次 apply 成功即证）；retryPolicy 恰好一个、mode always、backoff 三值 5000/600000/0.1；既有配置（apiKeyEnv/baseURL/models/displayName）原样保留；重复执行零改动、exit 0、输出含「已符合目标状态」类信息（中英文措辞容错）、文件 md5 不变。 | pass | 0/5 | - |
| fm-patch-error-paths | 补丁脚本异常输入零写入（spec.md「异常输入零写入」Scenario、tasks.md 任务 2.1）：目标 YAML 无法解析（坏档）时 dry-run 以非零码退出且文件逐字节不变；目标合法但缺 llm-pi-ai/providers.bigmodel-cn 块时 --apply 以非零码退出且文件逐字节不变。 | pass | 0/3 | - |
| fm-patch-tests-suite | 补丁脚本自带测试全绿（tasks.md 任务 2.2/4.2）：python3 scripts/tests/test_patch_retry_policy.py 四态 fixture（未打补丁/已打补丁/缺 bigmodel-cn 块/坏 YAML）覆盖 dry-run 零写入、apply 幂等、异常零写入退出码，直跑 exit 0。 | pass | 0/1 | - |
| fm-patch-dryrun-live-profile | 补丁脚本对真实 live profile 只读 dry-run 冒烟（tasks.md 任务 2.3）：目标 /root/.dsh/profiles/web/cordis.patch.yml 在场核查后执行默认 dry-run（无参数、无 --apply），exit 0 且文件 md5 前后一致（只读铁律）；输出含 retryPolicy 计划或「已符合目标状态」类信息（live profile 可能已被人工 apply 过，幂等口径两种输出都合法）。apply 与重启不属实现任务（design.md D6 人工步骤）。 | pass | 0/2 | - |
| fm-resume-tests-suite | 会话自动恢复插件单测全绿（tasks.md 任务 3.6/4.2）：fenix-dsh-session-resume 下 pnpm vitest run——resumeRules.test.ts 识别三判据与排除分支 fixture、scheduler.test.ts fake timers 错峰节奏/单次上限/enabled 关闭零动作/前台活跃跳过、resumeContract.test.ts static inject 契约守卫，全绿 exit 0。运行时行为（重启后扫描/恢复）无法在单次 serve 的验证实例内驱动 dsh 重启，由本套件 + 宿主插件装载核查（fm-instance-assembly-checks）共同覆盖。 | pass | 0/1 | - |
| fm-resume-contract-static | 会话恢复插件静态契约钉死（spec.md add-session-auto-resume 各 Requirement、design.md D5、tasks.md 任务 3.1/3.2/3.4/3.5）：cordis.patch.yml 含 enabled/settleDelayMs/staggerMs 配置键；src/host/index.ts 声明 static inject（workspaceRegistry、sessionPersistence 在场）；src/host 引用 agents 服务（解析 Agent 走控制器同款准入）；src/shared/resumeRules.ts 含六可继续失败码（RATE_LIMIT/SERVER/TIMEOUT/TRANSPORT/EMPTY_RESPONSE/STREAM_CLOSED）；src/host/resume.ts 走 createUserMessage+followup 消息通道。 | pass | 0/5 | - |
| fm-docs-content | 应用与回滚文档齐备且含必需段落（spec.md add-provider-unbounded-retry「应用与回滚文档」Requirement、tasks.md 任务 2.4/4.1）：docs/help/provider-retry-policy.md 含机制原理（retryPolicy normal/always）、dry-run 默认与 --apply 写盘的明示、重启 dsh web 人工步骤、llm/retry 事件 mode always 验证方法、回滚方法；docs/help/float-maximize-and-session-resume-install.md 含两插件（fenix-dsh-float-maximize/fenix-dsh-session-resume）登记、dry-run/--apply 步骤、重启人工步骤（注明重启中断在跑会话需择时）、合并后验证清单、回滚步骤。 | pass | 0/3 | - |
| fm-instance-assembly-checks | 验证实例装配核查（spec/knowledge plugin-rollout「装载核实姿势」：单插件 URL 恒 404，组合 bundle 才是真实服务形态）：经 FENIX_VERIFY_PORT 以 cookie-jar 流程抓 index.html，组合 bundle 含 fenix-dsh-float-maximize/client.js（纯客户端插件装载核实）；隔离 VHOME（/root/.fenix-verify/dsh-web-home）profile cordis.patch.yml 含两插件 insert 条目、node_modules 两插件链接可解析；web-boot.log 无「disabling profile plugin row」指向两插件任一的行（宿主半装载失败信号）。装配前提：两插件须进验证实例 profile——.fenix/verify-web-bridge.sh prepare 需扩 dsh plugin add 链接本包 + insert 条目（同 spec=add-session-advanced-search 的 admin 增补先例，verify-web-bridge.sh 头注「新 SPEC 插件进验证须在此登记」）。 | failed（已修正） | 4/4 | product-bug |
| fm-web-float-open-button-injection | 浮窗打开后出现最大化按钮（specs/add-float-maximize-button/spec.md「浮窗打开后出现最大化按钮」Scenario、proposal.md:17 交互契约 add-float-maximize-button）：选中有工作区的会话→打开文件视图→右键 package.json→「在浮窗中打开」→浮窗打开，标题栏含最大化按钮（aria-label/title=最大化，与既有按钮同款 iconButton 克隆）、收回到侧边栏按钮、关闭按钮，浮窗恰一个。DOM 出处：浮窗容器/头部 [data-dockkit-float]/[data-dockkit-float-grip]/[data-dockkit-float-title]/[data-dockkit-float-dock]/[data-dockkit-float-close]（dsh-web-frontend dist/assets/index-Ciz7DZxv.js r$ 浮窗头组件与 MJ 浮窗容器组件，normal 态 inline style 为 --dsh-dockkit-float-x/y/width/height CSS 变量、浮层 position:fixed）；「收回到侧边栏」文案 dsh-client-ui-sidebar-right lib/client.js zh dict dock.dockFloat；右键菜单项「在浮窗中打开」dsh-client-ui-open-in-app lib/client.js menu.openInFloat（顶层菜单项非嵌套）；菜单容器 [data-context-menu] 与菜单项 button[role=menuitem]（index-Ciz7DZxv.js 事件委托 closest('button[role="menuitem"]')）；文件行 [data-files-entry=file][data-files-path] dsh-client-ui-sidebar-files lib/client.js Level 组件；会话行 div[data-row-key=session:<id>] dsh-client-ui-workspace lib/client.js HoverCard anchor；文件页签 [data-conversation-tabs] dsh-client-ui-conversation lib/client.js tablist 渲染。navigate 出处：壳层路径=/（.fenix/verify-web-bridge.sh:269 dsh --profile web 起壳层；:245-261 token 交换代理绑定注入端口，?token 占位在途换真实值），origin 由引擎全量改写。会话与工作区出处：session-d53d2c27-00f9-4bb1-8b31-c436c7d3605d 属 fenix-server 工作区（/root/.fenix-verify/dsh-web-home/storages/workspace.json），/root/fenix-server/package.json 在场可右键。装配前提：两插件须进验证实例 profile（.fenix/verify-web-bridge.sh prepare 增补位，同 spec=add-session-advanced-search 先例）。结构序（最大化位于侧边栏按钮左侧）由 maximize-logic 单测钉死，DOM 位置断言受 Tooltip 包装层深度不确定性约束不在此机械断言。 | failed（已修正） | - | product-bug |
| fm-web-maximize-fills-viewport | 点击最大化铺满视口（specs/add-float-maximize-button/spec.md「点击最大化铺满视口」Scenario）：打开浮窗→点击最大化按钮→浮窗铺满整个浏览器视口（normal 态浮窗以 CSS 变量定位：--dsh-dockkit-float-width:1280px/--dsh-dockkit-float-height:800px，默认视口 1280×800；kit 以 window.innerWidth/innerHeight 为钳制视口（index-Ciz7DZxv.js d2()）且浮层 position:fixed width:min(var,100vw)，铺满矩形经 dockkit resizeFloat store 动作下发，出处于 dsh-client-ui-sidebar-right lib/client.js BoundActions resizeFloat 段与 index-Ciz7DZxv.js resizeFloat(e,t) store 方法）、最大化按钮原地替换为还原按钮（aria-label=还原）、最大化按钮不再存在、浮窗头部完全在视口内。DOM 出处细节见 fm-web-float-open-button-injection 描述；铺满几何以 style 属性子串选择器断言（Chromium 序列化空格两态兼容）。装配前提同前。 | failed（已修正） | - | product-bug |
| fm-web-restore-returns-rect | 点击还原回到原矩形（specs/add-float-maximize-button/spec.md「点击还原回到原矩形」Scenario）：打开浮窗→最大化→点击还原按钮→浮窗不再处于铺满矩形（铺满 CSS 变量子串选择器反选不存在）、按钮换回最大化形态（aria-label=还原 消失、最大化 重现）、浮窗本体仍在场（标题栏可见）。还原矩形与最大化前矩形一致性由插件以 localStorage dsh.float-maximize.v1.<sessionId> 记录经 resizeFloat 下发（design.md D3），DOM 侧以「铺满态解除」为机械代理；矩形逐像素一致性由 maximize-logic 单测钉死。DOM 出处同 fm-web-float-open-button-injection。装配前提同前。 | failed（已修正） | - | product-bug |
| fm-web-maximize-fill-alt-viewport | 第二视口下最大化铺满（specs/add-float-maximize-button/spec.md「视口尺寸跟随」Requirement 的几何覆盖面）：以 1000×700 视口渲染（引擎按声明视口渲染），打开浮窗→最大化→铺满矩形 --dsh-dockkit-float-width:1000px/--dsh-dockkit-float-height:700px、还原按钮在场。说明：动作词表无浏览器窗口 resize 步骤，运行中拖拽视口的 live 跟随（window.resize 监听重下发铺满矩形）无法机械驱动，由本场景第二视口几何 + maximize-logic 单测的 resize 跟随决策用例共同钉死；还原记录不受视口变化影响的口径同上由单测覆盖。DOM 出处同 fm-web-float-open-button-injection。装配前提同前。 | failed（已修正） | - | product-bug |
| fm-web-maximize-mutex-two-floats | 最大化第二个浮窗时第一个自动还原（specs/add-float-maximize-button/spec.md「最大化第二个浮窗时第一个自动还原」Scenario）：打开浮窗 A（package.json）→拖拽 A 标题栏到 composer 区（腾出文件树，避免默认落点 (160,120,380,300) 遮挡右键目标；kit 对拖拽出 dock 放置区的 move 手势按 moveFloat 落位，出处于 index-Ciz7DZxv.js drag up 分支）→打开浮窗 B（probe-ui.js，后开者 z 序更高：浮层 zIndex=数组序+1）→点击 A 的最大化（A 已让位、按钮可点）→点击 B 的最大化（B 在铺满 A 之上仍可点）→A 脱离铺满矩形（A 铺满 CSS 变量子串反选不存在）且 A 按钮回到最大化形态、B 铺满视口（--dsh-dockkit-float-width:1280px）且显示还原按钮。浮窗个体以标题文本作用域区分（[data-dockkit-float]:has([data-dockkit-float-title]:has-text(...))），不依赖 paneId。probe-ui.js 在场性：/root/fenix-server/ 根目录实测条目。DOM 出处同 fm-web-float-open-button-injection。装配前提同前。 | failed（已修正） | - | product-bug |
| fm-web-maximize-refresh-persistence | 最大化状态下刷新页面持久恢复（specs/add-float-maximize-button/spec.md「最大化状态下刷新页面」Scenario）：打开浮窗→最大化→navigate 重载同一入口 URL（同 context 内 localStorage 保留：宿主布局键 dsh.sidebar-right.v1.<sessionId> 与插件还原记录键 dsh.float-maximize.v1.<sessionId>，design.md D3；引擎每场景独立 browser context，跨场景无残留）→浮窗按持久化布局以铺满矩形恢复（--dsh-dockkit-float-width:1280px 在场）、最大化按钮位置显示为还原按钮（aria-label=还原 在场）。DOM 出处同 fm-web-float-open-button-injection。装配前提同前。 | failed（已修正） | - | product-bug |
| fm-web-maximize-dockback-cleanup | 收回停靠后清理还原记录（specs/add-float-maximize-button/spec.md「收回停靠后清理还原记录」Scenario）：打开浮窗→最大化→点击「收回到侧边栏」（button[data-dockkit-float-dock]，文案「收回到侧边栏」）→浮窗从 DOM 消失→重新右键同名文件「在浮窗中打开」→新浮窗最大化按钮呈最大化形态（aria-label=最大化 在场、还原 不在场），即还原记录已被清理、无残留状态影响后续同名浮窗（清理行为的机械代理：无法直读 localStorage，以重开后按钮两态反选断言）。DOM 出处同 fm-web-float-open-button-injection。装配前提同前。 | failed（已修正） | - | product-bug |


## 断言级豁免清单

以下失败断言被归类为非产品缺陷（不记产品 Bug），逐条列出供人工复核豁免是否掩盖真实缺陷（场景级一句话归因不足以复核）。

无非 product-bug 的被豁免失败断言。
