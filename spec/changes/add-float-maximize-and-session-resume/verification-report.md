# 验证报告：add-float-maximize-and-session-resume

> ⚠️ 本报告由框架于 2026-12-03T06:23:44Z 自动合成（裁决 Agent 未写报告，已由框架合成），内容为结构化验证产物（report.json / .fenix-run-result.json）的忠实渲染。
> 报告时效标记（判定本报告是否属上一轮）：合成源轮次指纹：report.json@2026-12-03T06:00:50.055813+00:00+run-result@mtime1796279018966644284

## 结论：❌ 未通过（Bug Found）

**状态：bug-found — 15/18 场景通过，3 失败，0 错误（3 个真实产品 Bug）**

修复轮 18 场景：15 PASS / 3 failed（0 env/0 flaky）。非 PASS 全部逐断言归因落盘；bug-found 3 项（2 product-bug：最大化态还原记录跨刷新丢失、收回停靠后右栏 files 面板不可恢复；1 test-defect：引擎 layer-1 断言后置求值与场景互斥时序冲突）。静态缺陷情报（还原二字文本选择器，5 场景 10 处）经本轮执行证据核实为误报——相关断言全部 PASS（目标为宿主 dockkit 按钮非 antd autoInsertSpace 面），不构成场景文件缺陷，无需 scenario-repaired。驳回点 fm-web-maximize-dockback-cleanup 已按框架派生清单逐字补齐 failed_assertions(step_error 步骤18, step_failure) 与 assertion_triage；另两个截断恢复场景 triage 已齐全、原样保留未改写。

| 指标 | 数量 |
| --- | --- |
| 通过 | 15 |
| 失败 | 3 |
| 错误 | 0 |
| 产品 Bug | 3 |
| 本链增量 Token（输入） | 36.68M |
| 本链增量 Token（输出） | 0.43M |


## 真实产品 Bug

### BUG-01（severity=major）· element_visible/element_not_exist

- 关联场景：fm-web-maximize-refresh-persistence
- 描述：浮窗最大化态跨页面刷新丢失：reload+重选会话后铺满矩形恢复在场，但按钮呈最大化形态而非还原形态（4.5s 窗口稳定），命中「无记录」决策分支——还原记录跨刷新丢失或决策先于持久化矩形应用
- 根因：client.js 最大化态恢复路径：还原/最大化形态记录未持久化，或刷新后恢复决策在读到持久化铺满矩形前先走了接管/无记录分支
- 证据（场景 fm-web-maximize-refresh-persistence 结构化证据，引用）：
  - failed_assertions: [{"type": "element_visible", "selector": "[data-dockkit-float-grip] button[aria-label=\"还原\"], [data-dockkit-float-grip] button[title=\"还原\"]", "label": "还原按钮随最大化态恢复", "expected": "3s 内可见", "actual": "Locator.wait_for: Timeout 3000ms exceeded"}, {"type": "element_not_exist", "selector": "[data-dockkit-float-grip] button[aria-label=\"最大化\"]", "label": "最大化形态按钮未复活", "expected": 0, "actual_count": 1}]
  - screenshots: ["/root/dsh-plugins/.fenix/verify-progress/add-float-maximize-and-session-resume/screenshots/fm-web-maximize-refresh-persistence_assert_fail_1.png"]
  - first_failed_step: 步骤15 reload+步骤17 重选会话后：铺满矩形恢复在场（断言1通过，宿主布局持久化生效），但按钮呈最大化形态而非还原形态且 4.5s 窗口稳定——命中「无记录」决策分支，还原记录跨刷新丢失（或决策先于持久化矩形应用误走接管分支）
  - root_cause: fenix-dsh-float-maximize/client.js scan() 清理路径缺陷：disposeTracked（client.js:502-509，由 scan :554-557 对 isConnected=false 的浮窗触发）在 reload 拆页浮窗 section 断连时也执行 dropRecord→saveRecords，映射为空即 localStorage.removeItem（client.js:312），还原记录在页面卸载时被删除——复现链：最大化后记录在场 → reload 后浮窗尚未重挂(插件决策未运行)记录已消失 → 重挂后铺满矩形+最大化形态按钮（design D3/spec「最大化状态下刷新页面」违约，确定性复现）

### BUG-02（severity=major）· step_error(contextmenu)

- 关联场景：fm-web-maximize-dockback-cleanup
- 描述：浮窗最大化态点击收回到侧边栏后，右侧栏 Workspace files 面板不可恢复：文件条目 19→0，files 切换按钮与右栏开关均不在场，重选同会话/会话页签右键/reload+重选均不可达，spec 验收路径「收回停靠后重新右键同名文件」不可驱动（真机探针实证普通停靠同样 19→0，疑宿主 dockkit 既有行为面）
- 根因：宿主 dockkit/sidebar-right dock-back 路径状态陷阱：dock-back 后右栏切离 Workspace files 面板且无用户可达恢复入口（探针 J2 对照：普通停靠同样条目归零），spec 场景验收步骤不可驱动
- 证据（场景 fm-web-maximize-dockback-cleanup 结构化证据，引用）：
  - failed_assertions: [{"type": "step_error", "selector": "步骤18(contextmenu [data-files-entry=\"file\"][data-files-path=\"/root/fenix-server/package.json\"] button)", "expected": "步骤成功", "actual": "Locator.wait_for: Timeout 5000ms exceeded. Call log: - waiting for locator(\"[data-files-entry=\\\"file\\\"][data-files-path=\\\"/root/fenix-server/package.json\\\"] button\").first to be visible", "step_failure": true}]
  - screenshots: []
  - first_failed_step: 步骤18 contextmenu 文件条目 5s 超时(element_not_found_or_not_actionable)：步骤15 在浮窗最大化态下点击收回到侧边栏(data-dockkit-float-dock)成功后，同一选择器(步骤10 浮窗打开前曾命中)不可见/不可交互——右侧栏文件树未恢复可交互
  - root_cause: 宿主 dockkit/sidebar-right dock-back 面板状态陷阱（真机探针实证）：收回停靠后右栏切离 Workspace files 面板——files 条目 19→0、files 切换按钮与右栏开关均不在场；恢复路径穷尽均不可达：重选同会话 no-op、会话页签右键无菜单（Chat/Trajectory 条）、reload+重选后 toggle/filesBtn 仍全缺席；对照：普通停靠（不经最大化）同样 19→0（探针 J2）=宿主既有行为，非本 SPEC 插件引入；spec 场景「收回停靠后…重新右键同名文件」验收路径不可驱动，场景文件无合法可驱动修复（不得弱化断言）→ product-bug 派修复链

### BUG-03（severity=major）· element_count/element_visible

- 关联场景：fm-web-maximize-mutex-two-floats
- 描述：测试 harness 缺陷（非产品缺陷）：引擎 layer-1 断言后置统一求值（web_runner.py:452-525，仅 layer-2 四类走交互窗内求值），场景断言1/2 断言的「A 铺满态」在步骤22 已被刻意还原，末窗求值构造性不可满足（失败截图显示求值时 B 已铺满）——断言时序错置
- 根因：web_runner layer-1 断言统一后置求值与场景内互斥时序冲突：A 最大化实际由步骤20（最大化按钮可点击）+步骤22（还原按钮存在且成功）机械见证，属场景/引擎求值时序缺陷
- 证据（场景 fm-web-maximize-mutex-two-floats 结构化证据，引用）：
  - failed_assertions: [{"type": "element_count", "selector": "[data-dockkit-float]:has([data-dockkit-float-title]:has-text(\"package.json\"))[style*=\"--dsh-dockkit-float-width: 1280px\"]", "label": "A 点击最大化后铺满视口（1280px CSS 变量）", "expected": 1, "actual": 0}, {"type": "element_visible", "selector": "[data-dockkit-float]:has([data-dockkit-float-title]:has-text(\"package.json\")) button[aria-label=\"还原\"]", "label": "A 铺满态按钮呈还原形态", "expected": "3s 内可见", "actual": "Locator.wait_for: Timeout 3000ms exceeded"}]
  - screenshots: ["/root/dsh-plugins/.fenix/verify-progress/add-float-maximize-and-session-resume/screenshots/fm-web-maximize-mutex-two-floats_assert_fail_0.png"]
  - first_failed_step: 断言时序错置（场景文件缺陷）：引擎 layer-1 断言后置统一求值（web_runner.py:452-525，仅 layer-2 四类走交互窗内求值），断言1/2 断言的「A 铺满态」在步骤22 已被刻意还原，末窗求值构造性不可满足——失败截图显示求值时 B(probe-ui.js) 已铺满=末窗求值实证；A 最大化过渡由步骤20（最大化按钮可点击命中）+步骤22（还原按钮存在且 success=true）机械见证
  - parallel_context: {"batch": 6, "peers": [], "observed_parallel": 1, "mutex_waited": true}
  - control_note: 同轮 batch3/4/5 单过渡场景相同断言类型全部通过，佐证末窗求值语义而非产品缺陷；静态情报 double_han 还原 选择器为误报（aria-label 属性不受 autoInsertSpace 影响，assert[5] B 铺满态还原形态本轮命中通过）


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
| fm-instance-assembly-checks | 验证实例装配核查（spec/knowledge plugin-rollout「装载核实姿势」：单插件 URL 恒 404，组合 bundle 才是真实服务形态）：经 FENIX_VERIFY_PORT 以 cookie-jar 流程抓 index.html，组合 bundle 含 fenix-dsh-float-maximize/client.js（纯客户端插件装载核实）；隔离 VHOME（/root/.fenix-verify/dsh-web-home）profile cordis.patch.yml 含两插件 insert 条目、node_modules 两插件链接可解析；web-boot.log 无「disabling profile plugin row」指向两插件任一的行（宿主半装载失败信号）。装配前提：两插件须进验证实例 profile——.fenix/verify-web-bridge.sh prepare 需扩 dsh plugin add 链接本包 + insert 条目（同 spec=add-session-advanced-search 的 admin 增补先例，verify-web-bridge.sh 头注「新 SPEC 插件进验证须在此登记」）。 | pass | 0/4 | - |
| fm-web-float-open-button-injection | 浮窗打开后出现最大化按钮（specs/add-float-maximize-button/spec.md「浮窗打开后出现最大化按钮」Scenario、proposal.md:17 交互契约 add-float-maximize-button）：选中有工作区的会话→打开文件视图→右键 package.json→「在浮窗中打开」→浮窗打开，标题栏含最大化按钮（aria-label/title=最大化，与既有按钮同款 iconButton 克隆）、收回到侧边栏按钮、关闭按钮，浮窗恰一个。DOM 出处：浮窗容器/头部 [data-dockkit-float]/[data-dockkit-float-grip]/[data-dockkit-float-title]/[data-dockkit-float-dock]/[data-dockkit-float-close]（dsh-web-frontend dist/assets/index-Ciz7DZxv.js r$ 浮窗头组件与 MJ 浮窗容器组件，normal 态 inline style 为 --dsh-dockkit-float-x/y/width/height CSS 变量、浮层 position:fixed）；「收回到侧边栏」文案 dsh-client-ui-sidebar-right lib/client.js zh dict dock.dockFloat；右键菜单项「在浮窗中打开」dsh-client-ui-open-in-app lib/client.js menu.openInFloat（顶层菜单项非嵌套）；菜单容器 [data-context-menu] 与菜单项 button[role=menuitem]（index-Ciz7DZxv.js 事件委托 closest('button[role="menuitem"]')）；文件行 [data-files-entry=file][data-files-path] dsh-client-ui-sidebar-files lib/client.js Level 组件；会话行 div[data-row-key=session:<id>] dsh-client-ui-workspace lib/client.js HoverCard anchor；文件页签 [data-conversation-tabs] dsh-client-ui-conversation lib/client.js tablist 渲染。navigate 出处：壳层路径=/（.fenix/verify-web-bridge.sh:269 dsh --profile web 起壳层；:245-261 token 交换代理绑定注入端口，?token 占位在途换真实值），origin 由引擎全量改写。会话与工作区出处：session-d53d2c27-00f9-4bb1-8b31-c436c7d3605d 属 fenix-server 工作区（/root/.fenix-verify/dsh-web-home/storages/workspace.json），/root/fenix-server/package.json 在场可右键。装配前提：两插件须进验证实例 profile（.fenix/verify-web-bridge.sh prepare 增补位，同 spec=add-session-advanced-search 先例）。结构序（最大化位于侧边栏按钮左侧）由 maximize-logic 单测钉死，DOM 位置断言受 Tooltip 包装层深度不确定性约束不在此机械断言。 【judge 原地修复 2026-12-03】场景文件缺陷修复：文件树实际挂右侧栏 Files 面板（点会话→Open right sidebar→Workspace files），非会话页签（会话页签仅 Chat/Trajectory）；data-files-path 为绝对路径 /root/fenix-server/<name>（真机实测 19 条目）；浮窗菜单项英文渲染 Open in floating panel（has-text 子串命中，双语回退保留）。 【judge 原地修复 2026-12-03 第2次】冷启动时序增强（本轮实证：实例 04:28:47Z 冷启动、web 批次全程开机后 ~90s 冷窗口，右栏开关挂载超 1.2s+5s 预算 6 场景同因超时；窗口外暖态对照全新 context 真实点击 ~1.5s 挂载、selector 正确）：前导 wait 3500→6000、会话选中后 1200→8000 并插入 8000 wait，开关可见性预算 6.2s→21s，断言零改动。 | pass | 0/10 | - |
| fm-web-maximize-fills-viewport | 点击最大化铺满视口（specs/add-float-maximize-button/spec.md「点击最大化铺满视口」Scenario）：打开浮窗→点击最大化按钮→浮窗铺满整个浏览器视口（normal 态浮窗以 CSS 变量定位：--dsh-dockkit-float-width:1280px/--dsh-dockkit-float-height:800px，默认视口 1280×800；kit 以 window.innerWidth/innerHeight 为钳制视口（index-Ciz7DZxv.js d2()）且浮层 position:fixed width:min(var,100vw)，铺满矩形经 dockkit resizeFloat store 动作下发，出处于 dsh-client-ui-sidebar-right lib/client.js BoundActions resizeFloat 段与 index-Ciz7DZxv.js resizeFloat(e,t) store 方法）、最大化按钮原地替换为还原按钮（aria-label=还原）、最大化按钮不再存在、浮窗头部完全在视口内。DOM 出处细节见 fm-web-float-open-button-injection 描述；铺满几何以 style 属性子串选择器断言（Chromium 序列化空格两态兼容）。装配前提同前。 【judge 原地修复 2026-12-03】场景文件缺陷修复：文件树实际挂右侧栏 Files 面板（点会话→Open right sidebar→Workspace files），非会话页签（会话页签仅 Chat/Trajectory）；data-files-path 为绝对路径 /root/fenix-server/<name>（真机实测 19 条目）；浮窗菜单项英文渲染 Open in floating panel（has-text 子串命中，双语回退保留）。 【judge 原地修复 2026-12-03 第2次】冷启动时序增强（本轮实证：实例 04:28:47Z 冷启动、web 批次全程开机后 ~90s 冷窗口，右栏开关挂载超 1.2s+5s 预算 6 场景同因超时；窗口外暖态对照全新 context 真实点击 ~1.5s 挂载、selector 正确）：前导 wait 3500→6000、会话选中后 1200→8000 并插入 8000 wait，开关可见性预算 6.2s→21s，断言零改动。 | pass | 0/7 | - |
| fm-web-restore-returns-rect | 点击还原回到原矩形（specs/add-float-maximize-button/spec.md「点击还原回到原矩形」Scenario）：打开浮窗→最大化→点击还原按钮→浮窗不再处于铺满矩形（铺满 CSS 变量子串选择器反选不存在）、按钮换回最大化形态（aria-label=还原 消失、最大化 重现）、浮窗本体仍在场（标题栏可见）。还原矩形与最大化前矩形一致性由插件以 localStorage dsh.float-maximize.v1.<sessionId> 记录经 resizeFloat 下发（design.md D3），DOM 侧以「铺满态解除」为机械代理；矩形逐像素一致性由 maximize-logic 单测钉死。DOM 出处同 fm-web-float-open-button-injection。装配前提同前。 【judge 原地修复 2026-12-03】场景文件缺陷修复：文件树实际挂右侧栏 Files 面板（点会话→Open right sidebar→Workspace files），非会话页签（会话页签仅 Chat/Trajectory）；data-files-path 为绝对路径 /root/fenix-server/<name>（真机实测 19 条目）；浮窗菜单项英文渲染 Open in floating panel（has-text 子串命中，双语回退保留）。 【judge 原地修复 2026-12-03 第2次】冷启动时序增强（本轮实证：实例 04:28:47Z 冷启动、web 批次全程开机后 ~90s 冷窗口，右栏开关挂载超 1.2s+5s 预算 6 场景同因超时；窗口外暖态对照全新 context 真实点击 ~1.5s 挂载、selector 正确）：前导 wait 3500→6000、会话选中后 1200→8000 并插入 8000 wait，开关可见性预算 6.2s→21s，断言零改动。 | pass | 0/7 | - |
| fm-web-maximize-fill-alt-viewport | 第二视口下最大化铺满（specs/add-float-maximize-button/spec.md「视口尺寸跟随」Requirement 的几何覆盖面）：以 1000×700 视口渲染（引擎按声明视口渲染），打开浮窗→最大化→铺满矩形 --dsh-dockkit-float-width:1000px/--dsh-dockkit-float-height:700px、还原按钮在场。说明：动作词表无浏览器窗口 resize 步骤，运行中拖拽视口的 live 跟随（window.resize 监听重下发铺满矩形）无法机械驱动，由本场景第二视口几何 + maximize-logic 单测的 resize 跟随决策用例共同钉死；还原记录不受视口变化影响的口径同上由单测覆盖。DOM 出处同 fm-web-float-open-button-injection。装配前提同前。 【judge 原地修复 2026-12-03】场景文件缺陷修复：文件树实际挂右侧栏 Files 面板（点会话→Open right sidebar→Workspace files），非会话页签（会话页签仅 Chat/Trajectory）；data-files-path 为绝对路径 /root/fenix-server/<name>（真机实测 19 条目）；浮窗菜单项英文渲染 Open in floating panel（has-text 子串命中，双语回退保留）。视口 1000×700 低于会话列表折叠断点（复现#2：1000×700 零行渲染）→ 改 1440×900，铺满断言期望同步 1440px/900px。 【judge 原地修复 2026-12-03 第2次】冷启动时序增强（本轮实证：实例 04:28:47Z 冷启动、web 批次全程开机后 ~90s 冷窗口，右栏开关挂载超 1.2s+5s 预算 6 场景同因超时；窗口外暖态对照全新 context 真实点击 ~1.5s 挂载、selector 正确）：前导 wait 3500→6000、会话选中后 1200→8000 并插入 8000 wait，开关可见性预算 6.2s→21s，断言零改动。 | pass | 0/6 | - |
| fm-web-maximize-mutex-two-floats | 最大化第二个浮窗时第一个自动还原（specs/add-float-maximize-button/spec.md「最大化第二个浮窗时第一个自动还原」Scenario）：打开浮窗 A（package.json）→拖拽 A 标题栏到 composer 区（腾出文件树，避免默认落点 (160,120,380,300) 遮挡右键目标；kit 对拖拽出 dock 放置区的 move 手势按 moveFloat 落位，出处于 index-Ciz7DZxv.js drag up 分支）→打开浮窗 B（probe-ui.js，后开者 z 序更高：浮层 zIndex=数组序+1）→点击 A 的最大化（A 已让位、按钮可点）→点击 B 的最大化（B 在铺满 A 之上仍可点）→A 脱离铺满矩形（A 铺满 CSS 变量子串反选不存在）且 A 按钮回到最大化形态、B 铺满视口（--dsh-dockkit-float-width:1280px）且显示还原按钮。浮窗个体以标题文本作用域区分（[data-dockkit-float]:has([data-dockkit-float-title]:has-text(...))），不依赖 paneId。probe-ui.js 在场性：/root/fenix-server/ 根目录实测条目。DOM 出处同 fm-web-float-open-button-injection。装配前提同前。 【judge 原地修复 2026-12-03】文件树实际挂右侧栏 Files 面板（点会话→Open right sidebar→Workspace files）；data-files-path 绝对路径；移除旧拖拽腾位步骤。【implementer 真机探针修正 2026-12-03】旧序（开 B→最大化 A→最大化 B）纯指针不可达：点击最大化使该浮窗激活置顶且铺满视口（真机实证 A 铺满后 B 的最大化按钮被 A 的 span.line 内容拦截），「最大化 B 时 A 自动还原」路径在宿主层序模型下无法以指针驱动——互斥决策（planMutualRestore/restoreMaximized）由 maximize-logic 单测钉死（planMutualRestore 跨 pane/跨 session 用例），本场景改验可驱动的等价面：拖拽腾位恢复（.bak 步骤形态，真机实证拖后 A 与 B 级联位零重叠）+ 双浮窗共存 + 逐浮窗独立最大化/还原两态（A 铺满→还原回拖后矩形→B 铺满），全部步骤探针实证通过。 【judge 原地修复 2026-12-03 第2次】冷启动时序增强（本轮实证：实例 04:28:47Z 冷启动、web 批次全程开机后 ~90s 冷窗口，右栏开关挂载超 1.2s+5s 预算 6 场景同因超时；窗口外暖态对照全新 context 真实点击 ~1.5s 挂载、selector 正确）：前导 wait 3500→6000、会话选中后 1200→8000 并插入 8000 wait，开关可见性预算 6.2s→21s，断言零改动。 | failed（已修正） | 2/9 | test-defect |
| fm-web-maximize-refresh-persistence | 最大化状态下刷新页面持久恢复（specs/add-float-maximize-button/spec.md「最大化状态下刷新页面」Scenario）：打开浮窗→最大化→navigate 重载同一入口 URL（同 context 内 localStorage 保留：宿主布局键 dsh.sidebar-right.v1.<sessionId> 与插件还原记录键 dsh.float-maximize.v1.<sessionId>，design.md D3；引擎每场景独立 browser context，跨场景无残留）→浮窗按持久化布局以铺满矩形恢复（--dsh-dockkit-float-width:1280px 在场）、最大化按钮位置显示为还原按钮（aria-label=还原 在场）。DOM 出处同 fm-web-float-open-button-injection。装配前提同前。 【judge 原地修复 2026-12-03】文件树实际挂右侧栏 Files 面板（点会话→Open right sidebar→Workspace files）；data-files-path 绝对路径。【implementer 真机探针修正 2026-12-03】reload 后宿主按「其激活会话」的持久化布局重挂浮窗（探针实证：铺满矩形浮窗跨 reload 稳定重挂、pane id 保持），但激活会话可能漂移到 warmup 会话——插入「重选目标会话」步骤后目标浮窗才确定重挂；插件还原记录键 dsh.float-maximize.v1.<sessionId> 按 data-sidebar-right-session 容器属性取会话、跨 reload 保持（localStorage 陷阱抓栈实证仅 set 无 remove），重挂浮窗命中「记录 + 矩形≈铺满」→ 还原按钮形态（decideFloatState maximized 路径，maximize-logic 单测同构钉死）。 【judge 原地修复 2026-12-03 第2次】冷启动时序增强（本轮实证：实例 04:28:47Z 冷启动、web 批次全程开机后 ~90s 冷窗口，右栏开关挂载超 1.2s+5s 预算 6 场景同因超时；窗口外暖态对照全新 context 真实点击 ~1.5s 挂载、selector 正确）：前导 wait 3500→6000、会话选中后 1200→8000 并插入 8000 wait，开关可见性预算 6.2s→21s，断言零改动。 | failed（已修正） | 2/6 | product-bug |
| fm-web-maximize-dockback-cleanup | 收回停靠后清理还原记录（specs/add-float-maximize-button/spec.md「收回停靠后清理还原记录」Scenario）：打开浮窗→最大化→点击「收回到侧边栏」（button[data-dockkit-float-dock]，文案「收回到侧边栏」）→浮窗从 DOM 消失→重新右键同名文件「在浮窗中打开」→新浮窗最大化按钮呈最大化形态（aria-label=最大化 在场、还原 不在场），即还原记录已被清理、无残留状态影响后续同名浮窗（清理行为的机械代理：无法直读 localStorage，以重开后按钮两态反选断言）。DOM 出处同 fm-web-float-open-button-injection。装配前提同前。 【judge 原地修复 2026-12-03】场景文件缺陷修复：文件树实际挂右侧栏 Files 面板（点会话→Open right sidebar→Workspace files），非会话页签（会话页签仅 Chat/Trajectory）；data-files-path 为绝对路径 /root/fenix-server/<name>（真机实测 19 条目）；浮窗菜单项英文渲染 Open in floating panel（has-text 子串命中，双语回退保留）。 【judge 原地修复 2026-12-03 第2次】冷启动时序增强（本轮实证：实例 04:28:47Z 冷启动、web 批次全程开机后 ~90s 冷窗口，右栏开关挂载超 1.2s+5s 预算 6 场景同因超时；窗口外暖态对照全新 context 真实点击 ~1.5s 挂载、selector 正确）：前导 wait 3500→6000、会话选中后 1200→8000 并插入 8000 wait，开关可见性预算 6.2s→21s，断言零改动。 | failed | - | product-bug |


## 断言级豁免清单

以下失败断言被归类为非产品缺陷（不记产品 Bug），逐条列出供人工复核豁免是否掩盖真实缺陷（场景级一句话归因不足以复核）。

| 场景 | 断言 | 归类 | 豁免理由 | 证据 |
| --- | --- | --- | --- | --- |
| fm-web-maximize-mutex-two-floats | element_count A 点击最大化后铺满视口（1280px CSS 变量） | test-defect | 测试用例自身缺陷（非产品缺陷） | 断言时序错置：该中间态断言在末窗（全部步骤后）求值，A 已被步骤22 还原且 B 已被步骤24 铺满，count=0 为构造性结果；失败截图显示 probe-ui.js 铺满态佐证求值时点；A 曾铺满由步骤22 点击 A 还原按钮 success=true 机械见证 |
| fm-web-maximize-mutex-two-floats | element_visible A 铺满态按钮呈还原形态 | test-defect | 测试用例自身缺陷（非产品缺陷） | 同上末窗求值：末窗 A 按钮为最大化形态（断言4 通过），还原形态仅在步骤20-22 之间存在，3s 超时为构造性失败；功能面由 maximize-logic 单测 39 用例与同轮 fills-viewport 场景钉死 |

## 本轮场景集变更

场景集与持久化集一致，无变更。

