## 2026-10-14

- 自上次自省以来无 SPEC 活动，跳过自省。


## 2026-10-16

### 浪费
- **真机验证 spec 并行件烧尽 600 turns，一个件 4025 秒全额报废**
  - 自进化：问题部分成立 / 建议部分合理 / — 不需要
  - 影响：verify-dsh-plugins-live 的并行实现双件各消耗 4025.571 秒（约为同 agent_type 组中位 866 秒的 4.6 倍），其中一件以 Max turns 耗尽告终、600 turns 与全额 token 报废，靠孪生件成功才免于整轮重做；这是窗口内最大单笔 run 时长浪费。
  - 证据：run impl-verify-dsh-plugins-live-1791992263-a1 中途 error「Max turns (600) reached — turn extension budget exhausted (2/2) | remaining_tasks=17」（数据摘要失败样本与深扫中途 error 一致）；a1/a2 记录时长均 4025.571s，与处置记录所述实现窗口（23:37:43 起、00:44:48 止，约 67 分钟）吻合；a2 成功收尾并随分支 fenix/verify-dsh-plugins-live-1791992264 于 10-15 00:44 merge（提交 2519ba2、44089c8）。
  - 调查评估：问题源是 verify-dsh-plugins-live（对已上线双插件做 17 项真机验证的重型 spec）。已核实：a1 以 Max turns（单 run 回合数上限）耗尽且余 17 项任务，孪生件 a2 同窗成功并 merge，tasks.md 现存 17 项勾选（我读 tasks.md 核实 [x]=17），说明任务本身可完成但失败件全额报废。根因形态：17 项验证任务每项含隔离 profile 启动 dsh web 加 playwright 实操，单 run 600 turns 加 2 次延期仍装不下，属任务规模与 turn 预算的结构性错配；单任务级 turn 开销无逐项明细可核（未核实）。与存量关系：spec/changes 活跃区与空归档区无同类立项，Fenix Harness 侧窗口内落地的 evo-api-stall-signal-grading 只做停滞信号分级、不涉 turn 预算。结论：浪费确凿且可复发，支撑分批立项（见 improvements 对应条目）。
  - 建议：对验证型 spec 按场景分批出题或单独调高 turn/墙钟预算（立项方向见 improvements）；近期同类 spec 派发前先人工评估任务数与预算的匹配度作止损。

- **上游限流与瞬断风暴连烧 9 个 run，全局熔断两轮共 20 分钟**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：待处理 · 删除：是
  - 影响：窗口内 10 个失败 run 中 9 个死于上游：6 个 TRANSPORT 流断（Stream ended without finish_reason，planner-plan 与 impl 的 -r3 重楼盘各 3 件）、3 个 bigmodel.cn 429 限流；瞬断触发全局派发熔断两轮各 600 秒，叠加 18 次 in-place retry（run 内退避重试，单次 30-120 秒）等待。
  - 证据：失败样本：planner-plan/impl-add-cc-import-plugin-*-r3 六件「TRANSPORT: Stream ended without finish_reason」；code-fix-1791999259、impl-polish-dsh-plugins-ui-1792050701-a1、admin-polish-dsh-plugins-ui-1792055791 三件 RATE_LIMIT 429；Fenix Harness 日志「Global transient break TRIGGERED…freezing all new run dispatch for 600s」与「Probe FAILED…re-freezing…unseal count +1」；救回痕迹 in-place retry=18、provider switched=1（bigmodel.cn→inferaiapi.com，模型 glm-5.3-flash→deepseek-v4-flash）。
  - 调查评估：问题源横跨 add-cc-import-plugin、polish-dsh-plugins-ui、code-fix 批次与 admin 处置链，属上游网关容量问题（外因），非本工程代码缺陷。已核实：10:59 前后的瞬断触发全局冻结且探针复败续冻；429 甚至击杀处置 run 本身（admin-polish-1792055791），使 orphaned_state（无活动 run 驱动的停滞态探测）处置停在 pending 约 1 小时，才由后续真实状态核查收口（处置 7d48dc0945f2 已 resolved）；polish 链 16:42 吃 429、16:56 秒挂 3 连进冷却，最终 17:57 merge 收尾，救回机制有效。根因归属：外因主导，框架救回闭环。与存量关系：瞬断退避（fix-provider-transient-backoff）早已在位，add-cc-import 六连秒挂（12:13 起 20 秒内 3→6 连发）暴露的「秒挂冷却未盖全派发 lane」缺口已由 evo-add-instant-fail-cooldown-full-lane-gate 进化修复（10-15 凌晨落地，polish 16:56 的冷却日志已带该标签）。结论：损失已被救回机制托底，仅处置链自身被限流打断一处值得补强。
  - 建议：对 admin 处置 run 与自省 run 这类关键小 run 同样套用 provider 瞬断退避与失败自动重派，避免处置链被限流打断后只能靠升级告警兜底。

- **code-fix 批次三连空烧，20 条修复项两次注入两次落空**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：待处理 · 删除：是
  - 影响：3 个 code-fix run（台账自动修复批处理）连续报废：两次产物硬门拦截加一次 429，20 条 code-review 修复项两次注入零产出，从首次失败到救回间隔约 1.4 小时（10-15 01:19 → 02:43），期间台账修复完全停滞。
  - 证据：硬门日志两次「注入清单 20 条但 out 文件不存在（fix-out-code-fix-1791997942 / 1792001059.jsonl）」；run 档案 code-fix-1791997942.jsonl 末条 result 自述「现等待 5 个组子代理返回，逐组落盘并 commit」且会话以 final 正常终态结束、turns=22；第二 run 失败时刻 18:05:47.361025Z 与 daemon shutdown 中断事件 18:05:47.175844Z 同秒；救回提交 981253f-57cce61 五件与 merge 33f3b69（02:43-02:53，重启后 38 分钟内）。
  - 调查评估：问题源是 code-review 台账修复链。已核实第一 run 形态：主代理在 5 个后台子代理未返回时结束回合（final 正常），out 产物从未落盘——headless 会话（claude -p）主代理结束回合即判 run 终态，等待中的子代理产物随之丢失，此为档案直接可见的形态而非臆测；第二 run 与 daemon shutdown 同秒，「被重启打断」为强时间耦合假说（restart_history 不覆盖该时点，未定）。根因评估：第一 run 暴露「主代理可在产物落盘前结束回合」的执行契约缺口（系统性）；第二 run 属停机次生损失。与存量关系：spec/changes 活跃区与归档区无相关条目，Fenix Harness 侧窗口内大量 code-fix 提交均为台账内容修复、非机制修复。结论：产物先落盘的硬约束值得立项，同时说明重启窗口会误伤在飞批处理。
  - 建议：在 code-fix 提示词与框架收工门中强制：注入清单大于 0 时必须先同步写出 fix-out jsonl 再允许结束回合；框架对「final 正常但 out 缺失」的 run 标记可直接重派并优先补偿派发。

### 失误
- **打回重派撞泄漏锁遭熔断冻结，处置 choice 未生效致修复循环搁置 32 小时**
  - 自进化：问题部分成立 / 建议部分合理 / — 不需要
  - 影响：verify-dsh-plugins-live 的失败修复循环（tasks 3 项未勾）被冻结搁置逾 32 小时（10-15 01:43 冻结至今未解），实现预算空烧至 4/4 全额；Administrator 选了解冻 choice 但因作用域错配被静默跳过，解冻从未发生，同因重派熔断告警至今 handled:False。
  - 证据：处置 6f3472d917a4（daemon_errors 处置记录）error 字段「choice 执行未生效（continue_auto_fix）：全局信号（spec='global'）不可执行 spec 作用域动作，已跳过」，诊断载明「16:44:48Z implementer 成功收工 cleanup(success=True) 锁未释放…17:43:12Z 重派 implementer 撞锁（lock age 7529s）1 秒 3 连失败」；告警 517524d58046（同因重派熔断，指纹 59c551238074，handled:False，我读 admin_alerts.json 核实）；STATE.md 该 spec frozen:True、budget_used 4/4（我读核实）；tasks.md 17 勾 3 未勾（我读核实）。
  - 调查评估：问题源是 verify-dsh-plugins-live 验证后的修复循环。已核实时间线：00:44 实现收工并 merge（2519ba2/44089c8，17 项验证任务勾选），但 worktree（隔离工作树）锁因框架形状误判泄漏未释放；01:43 verifier 打回（验证发现缺陷后原地重派实现）撞泄漏锁，触发同因重派熔断（同一失败指纹连续 3 轮即冻结转人工）而冻结；02:03 框架根因修复落地（Fenix Harness acb0a75a8），但解冻 choice 因挂在 global 信号上被跳过，冻结与 3 项修复任务（复核失败有效性/按结论修复/重跑验证）滞留至今。根因双层：锁泄漏已由框架修复闭环；解冻丢失属处置作用域错配的系统性缺口（见 improvements 对应条目）。与存量关系：孤儿处置组 admin-global-1791951472 生效核查失败升级人工（处置 e2ecbb39f234，status=escalated）同样未处理，同族遗留。结论：实现成果已入库无损失，但修复循环停摆需人工接手，机制漏洞需堵。
  - 建议：人工对 verify-dsh-plugins-live 执行解冻收口：核对 3 项修复循环任务去留（修复或显式豁免留痕）；机制侧修复见 improvements「global 信号处置应禁选 spec 作用域 choice」。

- **worktree 形状误判锁泄漏烧尽实现预算并冻结 spec（框架已修复）**
  - 自进化：问题部分成立 / 建议部分合理 / — 不需要
  - 影响：verify-dsh-plugins-live 重派 implementer 一秒内三连秒挂（进程启动即死），实现预算空烧至 4/4 全额，spec 被熔断冻结、管道停摆约 20 分钟直至框架修复与重启；事故链同时波及同夜 code-fix 批次。
  - 证据：告警 517524d58046（同因重派熔断，指纹 59c551238074，retries 3/3，final_error「Failed to create worktree (gave up: parallel run or manual freeze)」）；处置 6f3472d917a4 诊断根因：cleanup finally 裸前缀 startswith("fenix/verify-") 把 verify- 开头 spec 名的实现分支误判为 verifier 形状只摘 :verifier 族锁，叠加 _spec_from_branch 剥前缀错位，双层独立导致 implementer 锁释放失效；框架修复提交 acb0a75a8（2026-10-15 02:03「worktree 形状消歧修复 implementer 锁泄漏」，我 git show 核实）。
  - 调查评估：问题源是 verify-dsh-plugins-live——spec 名以 verify- 开头撞上框架分支前缀启发式（我核实 Fenix Harness 仓库 shape.py/lifecycle.py 已写入消歧注释与修复）。已核实：锁泄漏根因属框架系统性缺陷（命名歧义加无陈锁清扫兜底），非操作失误，且已在本窗口内由 admin 处置 run admin-global-1791999865 产出修复并提交。与存量关系：Fenix Harness 另有 evo-add-worktree-acquire-backoff（锁让路退避等待，2026-09-27）为互补早序工作；dsh 侧 spec/changes 与归档区无相关条目，无需重复立项。结论：失误已闭环，其残余后果（冻结未收口）已单列为上一条；本条留档为「verify- 命名触发框架缺陷」的实证。
  - 建议：框架侧无需新立项（已修复）；dsh 侧可加 spec 命名守卫（拒绝 verify-、impl- 等框架保留前缀开头的 spec 名）作纵深防御。

- **daemon 重启打断自省 run，零产物后终态仍误记 success**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：待处理 · 删除：是
  - 影响：上一次每日自省（review-2026-10-15）运行 81 秒、5 turns 后被 daemon shutdown 打断，产出为零，10-15 自省整体缺失，本次回顾窗口被迫拉长到约 40 小时；浪费一个自省 run（约 1.85 万输入 token 加 2860 输出 token）。
  - 证据：run 档案 review-2026-10-15.jsonl 的 interrupted 事件（reason「daemon shutdown」，2026-10-14T18:05:47.175844Z，即本地 10-15 02:05:47）；同 run_metrics 记录 duration 81.1s、turns=5、bash×2+glob×1；紧随的 result 记录却为 subtype=success、is_error=False、num_turns=0；告警 33854db7f534（self_review_failed 升级：自省零产物 fail-closed，即无产物宁判失败不放过）；self_review_state.json 的 last_run_at 停在 10-14 02:32Z（我读核实）。
  - 调查评估：问题源是每日自省链路自身。已核实：中断由 daemon shutdown 引起；重启动机未定但时间耦合强——Fenix Harness 框架修复 acb0a75a8 落地于 2 分钟前（02:03:35 本地），疑为加载修复而重启（未核实，无重启原因留痕）。更实质的缺陷在记账层：被中断的 run 终态记为 success（num_turns=0 与 metrics 的 5 turns 自相矛盾），零产物只能靠 fail-closed 门事后拦截升级。根因归属：停机时序为外因，终态记账缺陷为系统性——任何依赖 result 终态的下游（预算统计、重派判定）都会被误导。与存量关系：spec/changes 无相关条目；evo-api-stall-signal-grading 管停滞信号分级，不覆盖终态记账。结论：记账修正为小改，停机保护可顺势设计。
  - 建议：agent_runner 对 interrupted run 禁止记 success 终态（改记 interrupted 并保留 reason）；daemon 优雅停机时先中断在飞 run 并正确记账，重启后对自省等可重派 run 自动补跑。

### 可改进
- **验证型 spec 单 run 任务量超 turn 预算，宜按场景分批出题**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：待处理 · 删除：是
  - 影响：复发敞口：验证型 spec 任务数达到 17 项时，单 run 大概率烧满 600 turns 加 2 次延期后整件报废，参照本次实测单件约 4025 秒加全额 token 的代价。
  - 证据：impl-verify-dsh-plugins-live-1791992263-a1 终态「Max turns (600) reached — turn extension budget exhausted (2/2) | remaining_tasks=17」；该 spec tasks.md 17 项已勾任务每项均要求隔离 profile 启动 dsh web 并以 playwright-cli 实操留证（我读 tasks.md 1.1 核实）。
  - 调查评估：已核实任务密度：验证型任务平均含「起服务+浏览器实操+留证」多步，600 turns 装不下 17 项属结构性约束而非执行低效——孪生件同批任务能完成恰说明单件容量是瓶颈。与存量关系：活跃区其余 5 个 spec 均为功能型，无同类验证型 spec 在飞；Fenix Harness 侧窗口内落地的进化（秒挂全 lane 冷却门、stall 分级）均不涉 turn 预算。结论：出题侧分批是低成本改法，够格直接起草进化提案。
  - 建议：起草进化 SPEC：planner 对验证型 spec 按场景分批出题（建议单 run 不超过 6 个场景），或为验证型 agent_type 设独立更高的 turn/墙钟预算，并在收工结果中记录逐场景 turn 开销以积累容量基线。

- **global 信号处置组应禁选 spec 作用域 choice，跳过不得静默**
  - 自进化：问题部分成立 / 建议部分合理 / — 不需要
  - 影响：复发敞口：global 信号（无归属 spec 的全局信号）处置若误选 spec 作用域 choice 即被静默跳过——本次直接后果是解冻丢失、verify spec 修复循环搁置逾 32 小时；窗口内处置记录共 19 条，作用域错配面不小。
  - 证据：处置 6f3472d917a4 error 字段「choice 执行未生效（continue_auto_fix）：全局信号（spec='global'）不可执行 spec 作用域动作，已跳过」；告警 517524d58046 的 choices 四项（continue_auto_fix 等）均 spec_scoped=True，却仍呈现在 global 处置组可选项中（我读 admin_alerts.json 核实）。
  - 调查评估：已核实：跳过发生在执行层且静默——仅 error 字段留痕，处置 result 仍记 partially-resolved，选择端无任何拦截或提示。根因归属：系统性缺口，处置组生成时未按信号作用域过滤 choices，执行时的静默跳过又掩盖了未生效事实。与存量关系：spec/changes 与 Fenix Harness 窗口内提交均无处置链 choice 作用域相关工作（未穷尽检索更早历史）。结论：小而确定的机制修复，可与「升级人工待办提醒」一并立项。
  - 建议：处置组生成时按信号作用域过滤 choices（global 信号只呈现全局动作）；无法匹配时显式降级为「转人工」而非静默跳过，并在处置详情中突出显示未生效的 choice 及原因。

- **升级人工条目缺龄期提醒，最长 pending 逾 32 小时无人跟进**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：待处理 · 删除：是
  - 影响：复发敞口：升级人工的处置与告警若无跟进通道即无限期滞留——本窗口两条：admin-global-1791951472 孤儿处置组自 10-14 18:05Z 升级人工至今未处理，告警 517524d58046（verify spec 熔断冻结）handled:False 逾 32 小时。
  - 证据：处置 e2ecbb39f234（status=escalated，AdminMonitor 孤儿处置收敛核查结论「生效核查未通过，维持滞留并升级人工，终结收敛尝试」，对账窗口内无解冻族 Transition 留痕）；告警 517524d58046 handled:False、handled_at:None（我读 admin_alerts.json 核实）。
  - 调查评估：已核实：AdminMonitor（守护内管理员监控器）把核查不通的处置升级人工后「终结收敛尝试」，此后无任何龄期展示或重复提醒通道，只能等每日自省被动重列（本条目即补位）。根因归属：系统性缺口——人工待办缺少专区、龄期排行与超时重复通知。与存量关系：Fenix Harness 侧已有「audit 疑点升级待人工（聚合）：10 条待人工仲裁」的聚合提交（7dbe81ded），知识库面有雏形、admin 告警面尚无对应机制，互补不重复。结论：值得立项，可直接复用聚合思路。
  - 建议：在 admin 台账/dashboard 增加「待人工」专区：未处理升级条目按龄期倒序排列、超 24 小时重复告警一次，并在每日自省数据摘要固定注入该清单。

- **planner 出题应前置校验 verify.yaml serve 段，免执行期打回**
  - 自进化：问题不成立 / 建议部分合理 / — 不需要
  - 影响：复发敞口：出题含 api/cli/web 场景而 .fenix/verify.yaml（验证契约）无 serve 段（声明被验证应用可启动服务的配置段）时，场景执行期才被一致性门打回——本次实测一轮打回，31 分钟后（10-14 18:05 打回 → 18:36）由 admin 手工补契约解锁。
  - 证据：pm_engine 日志「契约 serve 一致性门打回 'add-dsh-dashboard-bridge'…场景 kind 集含 api、cli、web（需被验证应用可服务），但 .fenix/verify.yaml 无 serve 段且 config commands.start 无有效兜底」；admin 提交 aee75fa（10-14 18:36「起草验证契约 add-dsh-dashboard-bridge——补 serve/ready 段与 regression 段」）。
  - 调查评估：已核实：一致性门位于场景执行前（fail-fast 阻断、不触发 replan），缺口发现被结构性推迟到执行期，补契约靠 admin 人工。根因归属：出题与契约校验的时序错配（系统性），非出题质量失误。与存量关系：.fenix/verify_contract.py 与 verify_contract_template.yaml 已在（我核实文件存在），框架已有一致性门本体，缺的只是把校验前移到出题落盘后立即执行。结论：低成本前移，适合小进化提案。
  - 建议：planner 出题落盘后立即运行 serve 一致性校验（而非等到场景执行），不合格当轮内重排出题或要求补 serve 段，消除执行期打回的往返浪费。

- **离群检测组中位基线被轻量 run 主导，重型 run 全数误标**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：复发敞口：每次重型真机验证 run 都触发离群标记——本次 6 条初筛离群全部来自同一验证 spec 且终态全部成功，其中 verifier 组比值达 108 倍，离群信号被稀释，真正异常的 run 会被淹没。
  - 证据：数据摘要第 6 节：verify-verify-dsh-plugins-live-1791997595-a1 时长 2196.227s 对 verifier 组中位 20.254s（108 倍）、planner-plan-verify-dsh-plugins-live-1791992263-a1 3598.203s 对组中位 867.27s（4.1 倍）；6 条离群 run 均 stall=0 且成功收尾。
  - 调查评估：已核实：离群阈值为组中位 3 倍，而 verifier 组中位 20.254s 表明该组由轻量复核 run 主导，重型 run 必然越线——指标基线未按 run 性质分层（系统性）。与存量关系：Fenix Harness 已落地 evo-api-stall-signal-grading（10-15，stall 信号分级与成功 run latency 统计），本条是同族的上游另一维度（离群初筛），互补不重复。结论：基线分层可与 stall 分级一并推进，属自省数据质量类小进化。
  - 建议：run_metrics 离群基线按 agent_type 乘 spec 类型（验证型/功能型）分层计算，或剔除 P25-P75 外尾部后再取中位；离群标记附该组历史分布上下文以降低误报。


## 2026-10-17

### 浪费
- **两个 code-fix run 零产出空转，管线滞留待重试**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：待处理 · 删除：是
  - 影响：一个已被上一 run 处置过的 code-review 台账条目仍按 open 条目重修，连烧 2 个零产出 run：合计约 268 秒 run 时长、$0.89，另遗留 2 个未清理的 worktree 与同名分支；修复管线被置为 blocked，下轮还将对同一已处置条目再烧一次。
  - 证据：fenix-harness.log 17:23:14Z 与 17:47:55Z（本地 01:23/01:47）两条「code-fix 零有效修复（fixed=0, commits=0, ignored=0），拒合回」，分别对应 run code-fix-1792171264（修 code-review 发现的修复 run，123 秒、$0.39）与 code-fix-1792172724（144 秒、$0.50）；fix-progress.json 记 total=1、done=0、chain_skipped（修复链内跳过）=["5ae61ac429c4"]、reason=failed_batch_retained（零有效修复批次留存待重试）；git worktree list 仍列出 impl-code-review-fix-1792171264/-1792172724 两个残留目录及分支。
  - 调查评估：问题源：处置第 2 轮周期代码评审 code-review-1792170044（01:11 本地产出 12 条台账）的修复链。已核实事实：批 1 run code-fix-1792170715（01:11-01:21）resolved 11/12 并合回（7c1415f），其中 01cbd8f 已给剩余条目对应的 fenix-skill-provider/src/host/frontmatter.ts 落了 [fenix-ignore:5ae61ac429c4] 豁免注释（fenix-ignore，代码注释形式的评审条目豁免标记，判定原发现「引号值含空格+# 被拒」不成立——成对引号值在引号分支提前返回，已核对现码）；其后两个 run 均因无可修内容产出为零被拒合回。根因（形态层）：台账 items.jsonl 该条目仍 status=open，fenix-ignore 注释未被任何环节折算成台账 resolved/ignored，调度器遂反复重派——系统性闭环缺口而非单次失误，至于是 fixer 未上报处置动作还是 runner 未解析注释，本次证据不足以裁决（详见改进条）。与存量工作关系：spec/changes/ 活跃区无覆盖 code-review 闭环机制的 SPEC。结论：本次直接损失小（$0.89、约 4.5 分钟、2 个 worktree 残留），但「下轮自动重试」使其成为每轮评审遇无效/已处置条目必复发的空转循环；另注意 6 个 run 终态全部 success，终态统计对这类零产出空转完全失明。
  - 建议：为 code-fix 增加无效条目闭环：fixer 判定条目不成立时以结构化输出上报（而非只写 fenix-ignore 注释），runner 据此把台账条目置 ignored 并终止重试；派发前扫描目标文件是否已带 [fenix-ignore:条目id] 注释，命中即跳过；并清理 1792171264/-1792172724 两个残留 worktree 与分支。

### 失误
- **散件 WIP 收编双路径重放，空转误报 ERROR**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：主树散件 WIP 已被 admin run 手动提交成功 41 秒后，框架又重放同一裁决选项（choice，管理员预置的一键处置动作），命中陈旧清单守卫空转一次，落 1 条 ERROR 日志和 1 条 result=failed 处置记录——本次无实际损失（守卫拦住了空提交），但错误统计被污染，双路径重放仅靠守卫兜底。
  - 证据：ERROR 日志 2026-10-16T13:24:26.720756Z（admin_monitor：「处置 choice 执行失败 choice_id=commit_stray_wip…清单陈旧，不产生空提交」，本地 21:24:26）；admin_alerts.json 中处置 4919170f0cb9（result=failed）与 c97b6ddf8a51（result=resolved，附提交 42e0673）相隔 31 毫秒；admin run 存档 admin-dsh-plugins-1792156839.jsonl 记录 13:23:45Z 执行 git add+commit（提交 42e0673，2 文件 +94/-179，提交前 pnpm test 60/60）。
  - 调查评估：问题源：处置 maintree_stray_wip_stale 信号（主树散件未提交改动滞留告警：2 个 tracked 文件无主滞留 30.1 分钟，信号 91d365247837，21:19 升级）。已核实事实链：admin run 读裁决选项源码后于 21:23:45 直接 git add+commit 完成收编，21:24:26 monitor 侧再执行推荐选项 commit_stray_wip，发现清单文件已全部不在工作区，守卫拒绝空提交并记 ERROR+failed；信号本体至今 handled=False、result=failed、escalated=True，处置 resolved 未回写信号。根因（形态层）：同一处置动作存在「agent 手动等价执行」与「monitor 重放推荐选项」两条路径，后者执行前不核对清单是否已生效——归因只能到此，至于是 agent 绕过选项机制违约、还是 monitor 缺「已等效处置则跳过」逻辑，证据不足、两假说并存。与存量工作关系：无在飞 SPEC 覆盖 admin 处置链路。结论：一次性形态但结构性可复发（凡 agent 手动等价执行即复现），属低危高噪失误。
  - 建议：monitor 重放 choice 前先核对信号清单文件是否已不在工作区改动中，命中时记「守卫生效/已等效处置」INFO 并把处置与信号回写 resolved；约定 Administrator 收工时输出「已手动等价执行」标记供 monitor 跳过重放；修正信号 91d365247837 的 handled/result 状态。

### 可改进
- **评审 run API 停滞占墙钟过半，无处置只记日志**
  - 自进化：问题部分成立 / 建议部分合理 / — 不需要
  - 影响：最近两轮周期代码评审 run 连续出现多分钟级 API 停滞（stall，单轮往返超阈值）：窗口内 run 停滞 3 轮共 386.1 秒、单次最长 227.4 秒，占该 run 671.5 秒墙钟的约 57%；前一日轮次也停滞 4 轮（最长 125.4 秒）——复发敞口为每轮评审白等 5-7 分钟。
  - 证据：fenix-harness.log 3153-3154 行（2026-10-16T17:07Z「API round-trip stall: 227.4s (round #6 > 120s)」及「16 rounds…stalls>60s=3 (19%)」，run code-review-1792170044）；2587/2593 行为前一日 code-review-1792083770 同类记录（28 轮停滞 4 轮、max 125.4 秒）；窗口内 code-fix-1792158323 另有 1 次 75.2 秒停滞；两 run provider 均为 bigmodel.cn。
  - 调查评估：问题源：code-review agent（周期代码评审）运行期。已核实事实：停滞由 agent_runner 的 api_round_stall 探测捕获，但 grade=info 仅落日志，无任何处置动作；停滞集中出现在长上下文低轮数的评审 run。根因写到形态层：单轮往返 2-4 分钟（服务端排队/长上下文 prefill/本地网络，现有证据不足未裁决）；框架停留在观测面、无止损。与存量工作关系：spec/changes/ 活跃区无 stall 处置相关 SPEC。结论：系统性缺口，评审 run 是最易吃满停滞的形态，值得立项。
  - 建议：agent_runner 对单 run 累计停滞 >300 秒或单次 >180 秒升级 warning 并进 admin 信号面；同 run 内触发一次受控重试（该轮重发或收窄上下文），并把 stall 计数纳入 run 质量门，避免 6/6 全 success 的终态统计掩盖纯等待。

- **cost 计量与 token 量纲失真，离群初筛误报**
  - 自进化：问题部分成立 / 建议部分合理 / — 不需要
  - 影响：窗口内唯一初筛离群 run（批量修复 19 条台账）被按 cost_usd 为组中位 3.6 倍（$7.45 vs $2.06）标记，但其 token 量（input 1,155 + output 532 + cache_read 缓存命中 263,744）反小于随后 $3.62 的 run（约 565k tokens），单位成本相差约 4.4 倍；按条目摊薄 $0.39/条 vs $0.33/条基本持平——离群信号是计量/口径失真而非真实浪费。
  - 证据：fenix-harness.log 3101 行 run_metrics：code-fix-1792158323 cost_usd=7.445 对应 input_tokens=1155、output_tokens=532、cache_read=263744；对比 3167 行 code-fix-1792170715 cost 3.618 对应 input 104,080 + cache_read 461,248 + output 10,685；离群判定（组中位 2.060546 ×3）引自数据摘要第六节。
  - 调查评估：问题源：code-review 台账（评审发现清单）批量修复线的成本观测。已核实事实：同 agent_type 两次 run 的 cost/token 单位成本差 4.4 倍；初筛阈值按绝对 cost_usd ×组中位触发，而 code-fix 成本近似与条目数线性（本 run 19 条 vs 组内中位批约 5-6 条）。根因多假说并存：子 agent（该 run 派了 7 个 Agent）计费归并口径、模型档位差异、长上下文溢价、输出 token 漏计——现有 cost 记录无 model 字段，无法裁决。与存量工作关系：无在飞 SPEC。结论：观测口径缺陷，既会误报批量 run 也会漏报真实异常。
  - 建议：run_metrics/cost 记录补 model 字段、cache 计费细分与子 run 归并标记（先取证再改阈值）；离群初筛改按 cost/台账条目归一（或同 batch size 分组）后再乘阈值。

- **已收工 SPEC 滞留 blocked 态 3 天未清算**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：一个工作已入库的 SPEC 在 STATE 里挂 blocked（因异常冻结的终态，此处为 worktree 创建失败重派循环）近 3 天，日数据持续占着「blocked: 1」却无任何机制消化——状态与实绩脱节，稀释后续真实 blocked 信号的辨识度。
  - 证据：.fenix/STATE.md 记 verify-dsh-plugins-live status=blocked、updated=2026-10-14T17:43:13、error「Failed to create worktree (gave up: parallel run or manual freeze)」（指纹 59c551238074 连续同因 3 轮）；而提交 2519ba2（10-15 00:44 合回）、44089c8（收工结果定稿 17/17）、ec996f5（10-15 01:43 verification-report 入库）证明工作已完成；STATE.md 顶部 Last updated 停在 2026-10-15T12:53。
  - 调查评估：问题源：日终 STATE 快照对账。已核实事实：blocked 由 10-14 的 worktree 并发冲突同因重派循环触发，其后实现车道照常完成并合回主树，STATE 再未更新；spec/changes/verify-dsh-plugins-live/tasks.md 尚有「原地打回第 1 轮」3 个未勾项，与已入库的 verification-report.md（内含上轮 5 个 fail 判定的复核更正、30 场景重跑，结论 bug-found 仅 1 个 minor 文档缺口）互不回写——无论哪边是最新事实，两边都停在中间态。根因（形态层）：SPEC 状态机缺「工作已落地后的 blocked 清算」路径；是 daemon 巡检缺口还是状态转移规则缺口未再深查。与存量工作关系：spec/changes/ 活跃区无相关 SPEC。结论：事件在窗前、状态在本窗仍占位的跨窗残留，系统性改进点，宜轻量立项。
  - 建议：daemon 日终对 blocked 超 24 小时的 SPEC 做对账：分支已合回且收工结果/验证报告在库的自动转 done，未勾残余项（如该 minor 文档缺口）转 code-review 台账或新 SPEC，并把对账动作写入 STATE 变更日志留痕。

## 2026-10-18

### 浪费
- **code-fix 链对已豁免条目又空转 10 个 run 才收敛**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：接受 · 删除：是
  - 影响：一条已被源码豁免标记（fenix-ignore 注释，代码注释形式的评审豁免标记）判误报的评审台账条目（code-review 发现清单条目）滞留 open，本窗 30 分钟一班的投递闸又空烧 10 个零产出 run 加 1 个收尾 run，合计约 26.8 分钟 runner 时长、$5.29；加上前窗 2 个 run，同一条目全链累计 13 个 run、约 $6.18。13 个 run 终态全部 success、零告警，终态统计对这类空转完全失明。
  - 证据：fenix-harness.log 18:18:36Z 至 22:48:28Z 共 9 条 chain rollup（链收尾汇总日志）均为 trigger=chain_exhausted、resolved=0、ignored=0，覆盖 code-fix-1792174524 至 code-fix-1792190725 共 10 个零产出 run（时长 185.4/168.4/132.3/124.3/171.4/147.3/119.3/124.3/111.3/175.4 秒，合计 1459.4 秒、$4.80）。各 run 存档产物行均写 skipped 且 skip_reason 带解释后缀（如 code-fix-1792188925 写 'false_positive (位置已有 fenix-ignore:5ae61ac429c4 标记…)'）。收尾 run code-fix-1792192525（146.3 秒、$0.49）恰写裸枚举 'skip_reason':'false_positive'，23:18:00Z rollup 随即变 chain_converged、ignored=1，台账条目 5ae61ac429c4（条目指纹 id）转 ignored。
  - 调查评估：问题源：处置周期评审 code-review-1792170044（上窗产出 12 条台账）修复链的遗留条目 5ae61ac429c4『成对引号值含空白+# 被误判』。已核实事实：fenix-harness/core/code_fix.py:125 白名单 IGNORE_ELIGIBLE_SKIP_REASONS={'false_positive','not_worth_fixing'}，:2812 对产物行 skip_reason 整串精确匹配；而 fixer 模板 agents/code-fix.md:84 要求 skip_reason 取裸枚举之一、:97 却自带『末尾附 (no_marker)』的后缀先例——模板自己示范了枚举可带后缀，模型自然附带解释文本，精确匹配必脱靶（(no_marker) 形态同样过不了白名单，读侧无任何前缀归一），脱靶 skipped 行被静默丢弃、零日志，条目保持 open，30 分钟闸次再派。根因（已裁决，单一）：fixer 模板契约与 runner 白名单口径不一致，链收敛只能靠模型偶然写裸值，第 11 轮才命中。与存量工作关系：10-17 浪费条（同链前 2 个 run）建议的『结构化上报』实际已存在（fix-out 产物行机制），本条以产物行原文加源码行号更正其双假说——fixer 已上报、runner 已解析，卡点纯在枚举匹配口径；spec/changes/ 活跃区 5 个 SPEC 均为业务插件，无覆盖本车道。结论：机制确定、可根治；复发敞口=每个带后缀的 skipped 判定至少再烧一班约 150 秒/$0.5 的 run，本链还靠夜静窗守卫（code-fix 每日 04:15-04:45 本地停投闸，告警 2a250e5f4ba1 与 14e301e34244 为入窗/出窗通知）才少烧一班。
  - 建议：① code_fix.py 白名单改前缀归一：skip_reason 以枚举值开头即命中，完整原文存入 mark_ignored 的 reasons；② code-fix.md 统一口径：skip_reason 只允许裸枚举、解释挪独立 reason 字段，并同步修正 (no_marker) 后缀规则与读侧口径；③ 链级护栏：同链连续 2 轮 resolved+ignored=0 即发 admin 信号并暂停自动重派，不再依赖夜静窗偶然省班；④ 顺手清理已合并未删的 6 个 fenix/code-review-fix-* 分支。

### 失误
- （当日无）

### 可改进
- **离群初筛连续第二窗误报批量 run，纯文本轮通胀无维度覆盖**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：接受 · 删除：是
  - 影响：批量修复 run code-fix-1792257163（一次修 9 条台账）被离群初筛按绝对 cost 标为组中位 7.1 倍的异常——连续第二个窗口对批量 run 误报；该 run 实际摊薄 $0.38/条、58 秒/条，与基线批 $0.33/条、49 秒/条基本持平，无真实浪费，而本轮真正的过程异常——204 轮中 125 轮（61%）是无工具调用的纯文本轮（基线批仅 21%）——现有 cost/时长离群维度完全观测不到。
  - 证据：数据摘要第六节初筛离群行：cost_usd=3.401 对组中位 0.483、duration_seconds=521.2 对组中位 146.9；fenix-harness.log 17:21:24Z run_metrics：turns=204、tool_uses=79、text_turns=125、latency_stalls=0（事件流深扫 max_gap 仅 19.7 秒，即离群与 API 停滞无关）；基线为上窗批量 run code-fix-1792170715（修 11 条：$3.62、541.2 秒、turns=104、text_turns=22、tools=82）。
  - 调查评估：问题源：code-fix 批量收尾 run 的离群初筛（run 指标超同型组中位 3 倍即标离群）。已核实事实：本 run 与基线批的条目摊薄成本/时长持平，×3 组中位绝对阈值对批量 run 连续第二窗误报（上窗 code-fix-1792158323 修 19 条被标 $7.45 异常，即 10-17 改进条『cost 计量与 token 量纲失真』，其按条目归一建议未落地）；本 run 零停滞，轮数较基线接近翻倍全部来自纯文本轮通胀，是模型输出行为漂移的可见信号，但现有观测面（cost/时长/停滞）都不捕获。与存量工作关系：10-17 改进条已立『离群按条目归一』，本条为其复发佐证加维度扩展，不另立重复 SPEC。结论：维持原建议并扩展一个维度即可，落地成本低。
  - 建议：落地 10-17 条建议（离群初筛按 cost/台账条目归一、run_metrics 补 model 字段）时，一并把 text_turns 占比纳入离群维度（如 turns>100 且纯文本轮占比>50% 即标记），让这类无停滞的轮次通胀可观测。

## 2026-10-19

### 浪费
- **周期评审 run 两轮停滞白等 530 秒，占墙钟八成仍不处置**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：周期代码评审 run code-review-1792342923（code-review 评审链，产出台账即评审发现清单）两轮 API 停滞（stall，单轮 API 往返超 120 秒阈值）合计 530.4 秒纯等待，占该 run 664.5 秒墙钟的 79.8%，实际工作时间仅约两分钟；这是已实现的浪费，且为连续第三窗复发、逐窗加重（前两窗墙钟占比 57%，白等 386.1 秒）。
  - 证据：fenix-harness.log 4406-4408 行：run code-review-1792342923 于 17:07:07Z 停滞 253.9 秒（round #5）、17:12:03Z 停滞 276.5 秒（round #9），汇总「12 rounds, median 4.9s, p90 230.1s, max 276.5s, stalls>60s=2 (17%), warning=0 info=2」；4410 行 run metrics 记时长 664.6 秒、provider bigmodel.cn。两轮均 grade=info（仅留痕级）；另 4409 行 context metrics 记 stalls=2、max=276.5，而 4410 行终态 run_metrics 的 latency_stalls=0、latency_max=null——停滞量在终态记账里被清零。
  - 调查评估：问题源是周期代码评审链（code-review agent，对上窗变更文件出台账）。已核实：两轮停滞为日志直接记录，530.4/664.5=79.8% 为本窗最大单笔过程浪费；中位往返 4.9 秒而 p90 230.1 秒，停滞集中于个别超长往返。根因写到形态层：单轮 4-5 分钟往返（服务端排队/长上下文 prefill/本地网络，现有证据不足未裁决，与前两窗同形态）。与存量工作关系：10-17 改进条「评审 run API 停滞占墙钟过半，无处置只记日志」已立且建议未落地——其建议线（单次 >180 秒或累计 >300 秒升 warning 进 admin 信号面，即管理员告警处置面板）本轮双双越过（单次 276.5 秒、累计 530.4 秒）却仍 grade=info、零信号；Fenix Harness 活跃区仅 evo-api-stall-signal-grading（停滞分级观测）在位，无处置类 SPEC。结论：复发确凿且加重，沿 10-17 条建议推进即可，不另立方向；终态记账清零一并列为其观测面修补项。
  - 建议：落地 10-17 条建议：停滞累计 >300 秒或单次 >180 秒升 warning 并进 admin 信号面，同 run 触发一次受控重试；终态 run_metrics 记录如实带入 latency_stalls/latency_max（当前被清零），供离群初筛与质量门消费。

### 失误
- **自省收尾 push 每日必败：仓库未配远程仍天天尝试**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：每日自省收尾的 git push 步骤在本仓无远程配置的前提下必然失败，连续至少 4 天每天落一条必然失败的 WARNING；commit 均已产生、无数据损失，但属每日必跑的必败空转步骤，且「降级 WARNING 不阻断」的设计让该配置缺口永久静默。
  - 证据：fenix-harness.log 2026-10-17T18:17:57.517511Z（本地 10-18 02:17:57，上窗自省收尾）WARNING self_review「git push 失败（降级 WARNING，commit 已产生）: fatal: No configured push destination」；同款记录另见 10-15T18:16Z、10-16T18:12Z（grep 共计 4 条）；git remote -v 对 /root/dsh-plugins 输出为空，确认从未配置远程。
  - 调查评估：问题源是每日自省链路（self_review）。已核实：仓库无任何 remote，push 步骤按「有远程」假设写死，失败被显式降级为 WARNING 只留痕——设计容忍了永久失败而非消除前置条件。根因归属：配置缺口（系统性），非单次执行失误。与存量工作关系：todo.md 既有条目与 spec/changes 活跃区均无覆盖此步。结论：零成本卫生问题，二选一即可根治（补配远程或无远程时跳过）。
  - 建议：self_review 收尾前先查 git remote：为空即跳过 push 并记 INFO「无远程，仅本地提交」；若确有异地备份需求则配置 remote。二选一消除每日必败路径。

### 可改进
- **.claude/ 散件滞留 5 天：低于阈值仅一次提示无跟进**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：复发敞口：主树 untracked（未跟踪）散件目录 .claude/（2 个 harness agent 定义文件，15842 字节）自 10-14 滞留至今 5 天无人收口——低于散件告警阈值（缺省 5 个条目）的集合按当前设计只发一次首现提示，此后无任何机制再提，同类散件每次都可无限期滞留；`?? .claude/` 还持续污染每次 git status 与 worktree diff 的状态面。
  - 证据：首现提示信号 maintree_untracked_stray_first_sight（untracked 散件首现提示，info 级只提示不处置）2026-10-14T02:33:49Z 发出，evidence 自带 gitignore 草案「.claude/（运行时产物目录，2 个未跟踪 entry 15842 字节，预防性 ignore）」至今未被执行；.fenix/stray_untracked_registry.json 该集合 escalated_signal_at=""（升级信号从未发出）；Fenix Harness core/worktree_manager/stray_wip.py:899 对低于阈值的集合早退（:838 注释阈值为条目数、缺省 5），:939-953 的滞留 24 小时/体积升级判定对 2 条目集合永不进入；git status 现仍显示 ?? .claude/。
  - 调查评估：问题源是主树散件盘点链（maintree-stray-wip-sweep）。已核实：检测、提示、ignore 草案三要素齐全，缺的是「提示无人消费后的跟进」——首现提示不进处置流（无裁决选项、不唤起人工）、同目录仅提示一次、升级档只覆盖达到阈值（5 条目）的集合，2 条目集合结构性免于一切后续。根因归属：机制缺口（系统性），非单次失误。与存量工作关系：Fenix Harness 活跃区 evo-stray-untracked-escalation 只管达到阈值集合的升级，evo-recurring-stray-remediation 只管 tracked 散件复发根治，evo-stray-first-sight-prevention 只管首现提示本体——低于阈值的 untracked 长尾三者均不覆盖，互补不重复。结论：小而确定；收口动作一行 ignore 即可，机制补强可并入散件族任一在飞进化。
  - 建议：短期：核对 .claude/ 归属（harness 运行时 agent 定义）后按草案把 .claude/ 追加进 .gitignore（worktrees 已单独 ignore，不冲突），或显式入库；机制：低于阈值的 untracked 集合将首现提示纳入每日自省数据摘要固定注入（或滞留超 24 小时重提示一次），消除「提示一次即永久静默」。

- **框架自研链 5 连写代码，守护 109 分钟跟随重启 5 次无合流**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：接受 · 删除：是
  - 影响：复发敞口：dsh 守护进程（本仓 .fenix 的 Fenix Harness）在 10-18 09:02-10:51 本地的 109 分钟内，因框架仓 /root/fenix-harness 自家修复链 5 批代码先后合入而连续重启 5 次，每批修复都先空等 600 秒空闲闸才生效、每次重启加载的版本 9-17 分钟后即被下一批作废；本窗 5 次 drain（优雅排水重启窗口）均 waiting runs=[] 未实际伤及在飞 run，但先例（10-15 自省 run 被重启打断零产物）表明任一窗口被撞上即报废一个 run，且同型突发（4-6 连重启）已连续 3 天出现。
  - 证据：fenix-harness.log 4028-4177 行：陈旧检测（磁盘代码 mtime 超进程基线）01:02:51Z/01:27:31Z/01:55:13Z/02:22:25Z/02:41:36Z 共 5 次，陈旧自愈（stale_code_selfheal：检测到磁盘代码比进程内新时空闲 600 秒自动重启）触发与重启各 5 次，末次 02:51:46Z 起为当前进程（daemon_runtime.json pid 2769021）；/root/fenix-harness core/*.py mtime 突变五批（本地 09:02:34/09:27:07/09:55:04/10:22:23/10:41:28），各先于对应检测 2-44 秒；其中 10:22:23 与 10:41:28 两批正是该仓 merge 提交 49218d6ab（10:22 合入 fenix/code-review-fix-1792288536）与 fdedb5ee2（10:41 合入 fenix/code-review-fix-1792290176）的检出时点（我 git log 核实）。
  - 调查评估：问题源在框架仓 /root/fenix-harness 的自研修复链（框架仓自己也跑 code-review→code-fix 管线）。已核实：五连重启非误报——每批 mtime 突变先于检测数秒，属「真实变更→跟随重启」的正确因果；浪费在模式而非单次：修复链 17-27 分钟一批连发时，重启被逐批稀释，修复生效被 600 秒空闲闸逐批推迟，且框架自研时段固定制造每日 4-6 个重启窗口。根因归属：系统性（自愈以单次变更为设计假设，无批处理合流），非执行失误。与存量工作关系：Fenix Harness 活跃区 add-stale-code-selfheal（自愈本体）与 evo-add-key-path-stale-code-preflight（关键路径旗标转发）均不涉重启合流；重启伤 run 的既有先例已由 10-15 失误条单独跟踪。结论：本窗直接损失为零，但复发敞口真实且高频，值得轻量立项。
  - 建议：自愈重启加合流窗：同一陈旧周期内已自愈重启过一次后，后续陈旧边沿把空闲闸从 600 秒提至更长（如 30 分钟），或挂起重启直至框架仓 code-fix 链 rollup（链收尾汇总信号）后再执行，把「N 批连发」收敛为「末批后一次重启」；在飞 run 保护沿用既有 drain 机制不动。

## 2026-10-20

### 浪费
- **评审 run 停滞白等 701 秒占墙钟九成，升 warning 后仍零处置**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：接受 · 删除：是
  - 影响：周期代码评审 run code-review-1792429231（code-review agent，对本窗变更文件产出台账）两次 API 停滞（stall，单轮 API 往返超 120 秒阈值）合计 701.0 秒纯等待，占该 run 772.8 秒墙钟的 90.7%，实际工作时间仅约 72 秒；连续第 4 窗复发且逐窗加重（前三窗墙钟占比 57%→79.8%→90.7%）。
  - 证据：fenix-harness.log 4771 行（2026-10-19T17:05:59Z）round #6 停滞 312.6 秒、4772 行（17:12:33Z）round #8 停滞 388.5 秒，两条 grade 均为 warning-escalated；4773 行汇总「11 rounds, median 1.4s, p90 312.6s, stalls>60s=2 (18%), warning=2」；4775 行终态 run metrics 记时长 772.8 秒；数据摘要 api-stall 聚合 total=701.0s 三方一致。同窗 code-fix-1792430442（台账修复 run）另有 1 次 68.1 秒停滞，占其 199.4 秒墙钟的 34%（fenix-harness.log 4796 行）。
  - 调查评估：问题源是周期代码评审链（每日凌晨对上窗变更跑的 code-review→code-fix 管线）。已核实事实：日志、终态 metrics、数据摘要三方停滞数字一致，浪费确凿。本窗有一处改进已落地：停滞 grade 从上窗的 info 升为 warning-escalated（warning-escalated，单次超 180 秒的告警升级档），说明 10-17/10-19 两条既有建议的分级观测半已生效。但两处未动：其一，数据摘要明示「窗口内无 admin 记录」，升 warning 仍止步于日志，admin 信号面（管理员告警处置面板）无消费端，受控重试未实现；其二，4775 行终态 run metrics 仍记 latency_stalls=0、latency_max=null，与其 4 行之前 4773 行 INFO 汇总（stalls=2、max=388.47）直接矛盾——终态记账清零 bug 未修，下游离群初筛与质量门若只读终态行则永远看不到停滞。根因写到形态层：单次 5-6.5 分钟的 API 往返（服务端排队/长上下文 prefill/本地网络，现有证据不足未裁决，与前三窗同形态）。与存量工作关系：10-19 既有条「停滞白等 530 秒仍不处置」建议两半——分级观测半已落地，处置半（admin 信号面+受控重试+终态记账透传）未落地，本窗是其恶化延续，不另立方向。结论：复发确凿且占比逐窗恶化，缺口只剩处置半边。
  - 建议：落地既有条处置半边：warning-escalated 停滞写入 admin 信号面并触发一次受控重试；同轮修复终态 run metrics 的 latency_stalls/latency_max 清零 bug（4773 行 INFO 汇总已有正确值，透传即可），让离群初筛与质量门能直接从终态行消费停滞数据。

### 失误
- **自省收尾 push 无远程必败第 5 天，跳过判仍未加（延续）**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：每日自省收尾的 git push 步骤在本仓库无远程配置的前提下必然失败，已连续 5 天每天落一条必然失败的 WARNING（10-15 至 10-19 收尾各 1 条）；commit 均已产生、无数据损失，但属每日必跑的必败空转步骤，失败被降级设计永久静默。
  - 证据：fenix-harness.log 最新一条 2026-10-18T18:15:02Z（本地 10-19 02:15:02，恰落本窗起点）WARNING「git push 失败（降级 WARNING，commit 已产生）: fatal: No configured push destination」；我以 git remote -v 核实 /root/dsh-plugins 输出为空；grep 全日志同类记录共 5 条（10-15/16/17/18 四个收尾时点加本次）。
  - 调查评估：问题源是每日自省链路（self_review，即本任务所在链路）。已核实事实：本窗窗口起点后 2 秒即发生第 5 次，远程至今未配置，10-19 既有条建议（push 前查 remote，为空即跳过记 INFO）未落地。根因归属：配置缺口（系统性），push 步骤按「有远程」假设写死，非单次执行失误。与存量工作关系：10-19 既有失误条已完整覆盖，本窗重述标延续，第 5 天。结论：零成本卫生问题，维持原建议即可。
  - 建议：同既有条：self_review 收尾前先查 git remote，为空即跳过 push 并记 INFO「无远程，仅本地提交」；若确有异地备份需求则补配远程。二选一消除每日必败路径。

### 可改进
- **.claude/ 散件第 6 天滞留，首现提示后仍无跟进机制（延续）**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：复发敞口：主树 untracked（未跟踪）散件目录 .claude/（2 个 harness agent 定义文件）自 10-14 滞留至今第 6 天无人收口；低于散件告警阈值（缺省 5 条目）的集合按当前设计只发一次首现提示，此后无任何机制再提，同类散件每次都可无限期滞留，且 ?? .claude/ 持续污染每次 git status 与 worktree diff 的状态面。
  - 证据：本窗起点的 gitStatus 快照与我会话内 git status --short 输出均确认 ?? .claude/ 仍在；首现提示 maintree_untracked_stray_first_sight（untracked 散件首现提示，info 级只提示不处置）2026-10-14T02:33:49Z 发出，其自带的 gitignore 草案至今未被执行。
  - 调查评估：问题源是主树散件盘点链（maintree-stray-wip-sweep，对主树未跟踪散件的周期盘点）。已核实事实：散件原地滞留第 6 天，机制缺口（低于阈值集合只首现提示一次、升级档只覆盖达阈值集合）未补。根因归属：机制缺口（系统性），非单次失误。与存量工作关系：10-19 既有改进条已完整覆盖根因与两个修法（首现提示纳入每日自省数据摘要固定注入，或滞留超 24 小时重提示一次），本窗重述标延续。结论：收口动作一行 ignore 即可，机制补强沿既有条推进。
  - 建议：同既有条：短期核对 .claude/ 归属（harness 运行时 agent 定义）后按首现提示自带草案追加进 .gitignore，或显式入库；机制上把低于阈值的 untracked 集合首现提示纳入每日自省摘要固定注入（或滞留超 24 小时重提示一次），消除「提示一次即永久静默」。

## 2026-10-21

### 浪费
- **三 run API 停滞白等 751 秒，评审件八成墙钟空转（延续）**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：窗口内 3 个成功 run 合计被 API 长尾停滞（stall，单轮 API 往返超阈值的纯等待）拖住 751.5 秒，其中周期评审 run code-review-1792515780（对上窗变更文件产出台账的每日凌晨评审）单轮停滞 484.3 秒、占其墙钟 613.5 秒的 78.9%；停滞总量已连续第三窗上升（530.4→701.0→751.5 秒），且从评审 run 扩散到 code-fix run。
  - 证据：fenix-harness.log 5351 行（2026-10-20T17:12:12Z）「API round-trip stall: 484.3s (round #5 > 120s)」grade=warning-escalated；5364 行 code-fix-1792516393（台账自动修复批处理 run）停滞 177.0 秒 grade=info；5375 行 code-fix-1792517418 停滞 90.2 秒；同一评审 run 的轮次中位往返仅 10.2 秒（5352 行），484 秒单轮约为中位 47 倍；窗口内无 in-place retry（run 内原地退避重试）、无 provider switched（更换供应商）记录，非瞬断风暴。
  - 调查评估：问题源是每日凌晨周期评审→修复链（code-review→code-fix）。已核实：三 run 终态均 success，停滞为日志直接记录；窗口内无上游瞬断与限流（秒挂/超时/丢弃全为 0，日志无 Global transient break 全局熔断），形态为单轮长尾延迟而非故障风暴；根因未定、多假说并存——上游网关排队或大上下文推理变慢（该链 cache_read 达 22.7 万~63.0 万 token/件），本窗证据不足以裁决，因停滞轮的 prompt 规模无留痕。与存量关系：10-19、10-20 两条既有条目已建议「warning-escalated 停滞写入 admin 信号面并触发受控重试」，本窗 5351 行 warning-escalated 已发生而数据摘要第 3 节 admin 信号 0 条，证明建议仍未落地，属延续且恶化。结论：浪费确凿、复发近确定，机制侧缺口单列为 improvements 对应条目。
  - 建议：落地既有建议：warning 级停滞进 admin 信号面并触发一次受控重试；短期先让 stall 事件记录当轮上下文规模与 provider，积累归因证据后再决定是否做针对性优化。

### 失误
- **自省收尾 push 无远程必败第 6 天，跳过判仍未加（延续）**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：每日自省收尾的 git push 在本仓库无任何远程配置的前提下必然失败，本窗起点后 25 秒又落第 6 条必然失败的 WARNING；commit 均已产生、无数据损失，仅持续污染日志告警面并消耗一次必败步骤。
  - 证据：fenix-harness.log 4833 行 WARNING self_review「git push 失败（降级 WARNING，commit 已产生）: fatal: No configured push destination」，时间 2026-10-19T18:05:25Z（本地 10-20 02:05:25 收尾，恰落本窗起点后 25 秒），为此链第 6 条（前 5 条含 3929、4448 行）；我以 git remote -v 核实本仓确无远程，10-19 既有条目建议的「先查 remote 为空即跳过」至今未落地。
  - 调查评估：问题源是每日自省链路（self-review）自身的收尾脚本。已核实：失败为确定性必败（无远程仍执行 push），被降级为 WARNING 只留痕不处置，连续 6 天每日重复，机制修正成本极低（收尾前一次 remote 检查）却未排上。根因归属：系统性缺口（收尾步骤按「有远程」假设写死），非单次失误。与存量关系：10-19、10-20 两条既有条目已完整描述根因与改法，本窗仅新增第 6 条实例，无新信息。结论：延续留痕维持可见性，应立即落地跳过判，无需新立项。
  - 建议：self_review 收尾前先查 git remote：为空即跳过 push 并记 INFO「无远程，仅本地提交」；若确有异地备份需求则补配远程，二选一消除每日必败路径。

### 可改进
- **停滞升级信号未接处置面，终态指标清零 bug 未修（延续）**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：复发敞口：warning 级停滞升级（grade=warning-escalated，停滞分级中的需升级关注档）发生后无任何处置入口——本窗 484.3 秒停滞已升级而 admin 信号面 0 条，同类停滞每窗复发即白等 500~750 秒无干预；叠加终态 run metrics 停滞字段清零 bug，消费终态数据的下游（预算统计、重派判定）完全看不到停滞。
  - 证据：fenix-harness.log 5351 行 grade=warning-escalated 与数据摘要第 3 节「信号 0 条」并存；终态行 5354/5369/5377 行 latency_rounds=0、latency_stalls=0、latency_max=null，而同 run 的过程 context metrics 行（5353/5368/5376 行）记录 9/80/28 轮、停滞峰值 484.3/177.0/90.2 秒，清零形态与 10-20 既有条目点名时（4773 行）完全一致。
  - 调查评估：问题源是评审→修复链的停滞观测处置闭环。已核实：分级器已把 484.3 秒评为 warning-escalated，但升级只停在日志层，admin 信号面（管理员处置信号清单）无对应条目，升级链路在「日志→信号面」环节断开；终态 run metrics（run 收尾落盘的指标行）与过程 context metrics 双口径并存且终态行 latency 字段恒为零，10-20 条目点名的 bug 原样复现。根因归属：两处均为系统性缺口（升级事件未接处置总线、终态指标行未透传过程指标），非本次执行失误。与存量关系：10-19/10-20 既有条目已提出同一改法且本窗证明未落地，互补不重复，维持立项价值。结论：两处小改即可把「记录到的浪费」变成「可处置的浪费」，够格直接起草进化提案。
  - 建议：起草进化 SPEC：api_round_stall 的 warning-escalated 事件写入 admin 信号面并触发一次受控重试；run 收尾落盘的终态 metrics 如实透传 latency_rounds/stalls/max，消除终态清零。

- **.claude/ 散件第 7 天滞留，首现提示仍无人消费（延续）**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：复发敞口：主树 untracked（未跟踪）散件目录 .claude/（2 个 harness agent 定义文件，约 1.6 万字节）自 10-14 滞留至今第 7 天，仍低于散件告警阈值、无任何跟进动作；同类低于阈值的散件今后仍会无限期静默滞留。
  - 证据：本窗起点 gitStatus 快照仍列「?? .claude/」（我会话内 git status --short 同样确认）；首现提示 maintree_untracked_stray_first_sight（untracked 散件首现一次性提示，info 级只提示不处置）2026-10-14T02:33:49Z 已自带 gitignore 草案，此后无任何机制跟进。
  - 调查评估：问题源是主树散件盘点链（maintree-stray-wip-sweep）。已核实：滞留进入第 7 天，10-19/10-20 两条既有条目点名的机制缺口（低于阈值仅首现提示一次、无龄期展示与超时跟进）未有任何变化，短期动作（按草案追加 .gitignore 或显式入库）零成本可做而未做。根因归属：机制缺口（提示无消费闭环），非新增失误。与存量关系：与 10-19「升级人工条目缺龄期提醒」同族——都是「提示/升级发出后无人跟进」，可合并立项。结论：本条无新增事实，纯延续留痕维持可见性。
  - 建议：同既有条：短期核对 .claude/ 归属（harness 运行时 agent 定义）后按首现提示草案追加进 .gitignore 或显式入库；机制上把低于阈值的 untracked 散件纳入带龄期的待办清单并超时重复提醒。

## 2026-10-22

### 浪费
- **评审 run 停滞白等 487 秒占墙钟九成，第 5 窗延续**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：接受 · 删除：是
  - 影响：窗口内 2 个成功 run 合计被 API 长尾停滞（stall，单轮 API 往返超阈值的纯等待）拖住 737.5 秒（约 12.3 分钟），其中周期评审 run code-review-1792602148（每日凌晨对上窗变更文件产出台账的评审件）两轮停滞 486.9 秒、占其 537.3 秒墙钟的 90.6%，基本并列历史最高（上上窗 90.7%）；评审件墙钟空转占比已连续 5 窗记录在案：57%→79.8%→90.7%→78.9%→90.6%，总白等量 386.1→530.4→701.0→751.5→737.5 秒维持高位。
  - 证据：fenix-harness.log 5912 行（2026-10-21T17:09:25Z）「API round-trip stall: 400.4s (round #6 > 120s)」grade=warning-escalated（停滞分级中的需升级关注档），为日志史上第二大单轮往返（纪录 484.3 秒）；5913 行汇总「10 rounds, median 1.0s, p90 117.9s, max 400.4s, stalls>60s=2」——单轮 400 秒约为中位往返的 400 倍；5924 行 code-fix-1792602685（台账自动修复批处理 run）汇总「47 rounds, stalls>60s=3, max 94.3s」合计 250.6 秒、占其 571.3 秒墙钟的 43.9%（info 级）；两 run 归档（.fenix/runs/archive/code-review-1792602148.jsonl、code-fix-1792602685.jsonl）无 in-place retry（run 内原地退避重试）与 provider switched（更换供应商）记录，纯静等。
  - 调查评估：问题源是每日凌晨周期评审→修复链（code-review→code-fix）。已核实：日志、数据摘要、run 归档三方停滞数字一致，两 run 终态均 success 且产出真实（4 条台账条目全部 resolved 并随 merge 提交 92167b5 合入主树），损失仅为墙钟空等、无 token 报废。根因维持形态层结论：单轮数百秒的长尾往返，上游网关排队、长上下文推理变慢、本地网络三类假说并存——停滞轮的 prompt 规模与流式字节流动均无留痕，现有证据不足以裁决（与前 4 窗同形态，不单独归因）。与存量工作关系：10-19/10-20/10-21 三条既有条目已给出处置方向（升级进 admin 信号面+受控重试），本窗 warning-escalated 再次发生而数据摘要第 3 节 admin 信号 0 条，证明处置半边仍未落地，属延续且无新增根因信息。结论：浪费确凿、复发近乎确定，无需另立方向，沿既有条推进即可。
  - 建议：落地既有建议：warning 级停滞写入 admin 信号面并触发一次受控重试；短期先让 api_round_stall（单轮 API 往返超 120 秒的停滞事件）补记当轮上下文规模与 provider 信息，积累归因证据后再决定是否做针对性优化。

### 失误
- **自省收尾 push 无远程必败第 7 天，跳过判仍未加（延续）**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：接受 · 删除：是
  - 影响：每日自省收尾的 git push 在本仓库无任何远程配置的前提下必然失败，本窗起点时刻（10-21 02:09 自省收尾）又落第 7 条必然失败的 WARNING；commit 均已产生、无数据损失，仅每日空跑一次必败步骤并持续污染日志告警面。
  - 证据：fenix-harness.log 5399 行 WARNING self_review「git push 失败（降级 WARNING，commit 已产生）: fatal: No configured push destination」，时间 2026-10-20T18:09:15Z（本地 10-21 02:09:15，恰为本窗起点收尾时点）；我以 git remote -v 核实 /root/dsh-plugins 仍无任何远程配置。
  - 调查评估：问题源是每日自省链路（self_review）自身的收尾脚本。已核实：10-19 既有条建议（push 前查 remote，为空即跳过并记 INFO）至本窗仍未落地，失败被「降级 WARNING」设计静默容忍。根因归属：系统性配置缺口（收尾步骤按「有远程」假设写死），非单次执行失误。与存量工作关系：10-19/10-20/10-21 三条既有条目已完整覆盖根因与两个修法，本窗仅新增第 7 条实例，无新信息。结论：延续留痕维持可见性，改动成本极低（收尾前一次 remote 检查），应尽快落地。
  - 建议：self_review 收尾前先查 git remote：为空即跳过 push 并记 INFO「无远程，仅本地提交」；确有异地备份需求则补配远程，二选一消除每日必败路径。

### 可改进
- **停滞升级仍未接处置面，终态指标清零 bug 未修（延续）**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：复发敞口：warning 级停滞升级（warning-escalated，停滞分级中需升级关注的事件档位）发生后仍无任何处置入口——本窗 400.4 秒停滞已升级而数据摘要第 3 节 admin 信号 0 条，同类停滞每窗复发即白等 500~750 秒无干预；叠加终态 run metrics 停滞字段清零 bug，只读终态行的下游（预算统计、重派判定、离群初筛）完全看不到停滞。
  - 证据：fenix-harness.log 5912 行 grade=warning-escalated 与数据摘要第 3 节「信号 0 条、升级告警 0 条」并存；终态行 5915/5926 行（run 收尾落盘的指标行）记 latency_rounds=0、latency_stalls=0、latency_max=null，而同 run 数行之前的过程指标行 5913/5924 行记录 10 轮/2 停滞/400.4 秒与 47 轮/3 停滞/94.3 秒，清零形态与 10-20/10-21 两窗点名时完全一致。
  - 调查评估：问题源是评审→修复链的停滞观测处置闭环。已核实：10-21 既有条目立项方向（warning 停滞写 admin 信号面、触发受控重试、终态 metrics 如实透传）本窗无任何落地迹象，两处缺口原样复现。根因归属：两处均为系统性缺口（升级事件断在「日志→信号面」环节、终态指标行未透传过程指标），非执行失误。与存量工作关系：10-21 既有改进条已给出完整改法，本窗为其第 2 窗延续，互补不重复。结论：两处小改即可把「记录到的浪费」变成「可处置的浪费」，够格直接起草进化提案。
  - 建议：同 10-21 既有条：api_round_stall（单轮 API 往返超 120 秒的停滞事件）的 warning-escalated 事件写入 admin 信号面并触发一次受控重试；run 收尾落盘的终态 metrics 如实透传 latency_rounds/stalls/max，消除终态清零。

- **.claude/ 散件第 8 天滞留，首现提示仍无人消费（延续）**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：复发敞口：主树 untracked（未跟踪）散件目录 .claude/（含 harness agent 定义与运行时 worktree 目录）自 10-14 滞留至今第 8 天无人收口，仍低于散件告警阈值（缺省 5 条目）、无任何跟进动作；「?? .claude/」持续污染每次 git status 与 worktree diff 的状态面。
  - 证据：本窗起点 gitStatus 快照与我会话内 git status --porcelain 输出均确认 ?? .claude/ 仍在；我以 git check-ignore 核实 .claude/ 未被 .gitignore 覆盖；.fenix/stray_untracked_registry.json 该集合 escalated_signal_at 仍为空（升级信号从未发出），首现提示 maintree_untracked_stray_first_sight（untracked 散件首现一次性提示，info 级只提示不处置）2026-10-14T02:33:49Z 自带的 gitignore 草案至今未执行。
  - 调查评估：问题源是主树散件盘点链（maintree-stray-wip-sweep）。已核实：滞留进入第 8 天，10-19/10-20/10-21 既有条目点名的机制缺口（低于阈值集合仅首现提示一次、无龄期展示与超时跟进）无任何变化，短期收口动作（按草案追加 ignore 或显式入库）零成本可做而未做。根因归属：机制缺口（提示无消费闭环），非新增失误。与存量工作关系：既有条已给两个修法，本窗纯延续留痕、无新增事实。结论：收口动作一行配置即可，机制补强沿既有条推进即可。
  - 建议：同既有条：短期核对 .claude/ 归属后按首现提示草案追加进 .gitignore，或显式入库；机制上把低于阈值的 untracked 散件纳入带龄期的待办清单并超时重复提醒。

## 2026-10-23

### 浪费
- **评审 run 单轮 API 停滞 513.6 秒创日志新高，占墙钟 86%（第 6 窗延续）**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：周期评审 run code-review-1792688525（每日凌晨对上窗变更产出台账的评审件）被单轮 API 停滞（stall，单轮 API 往返超 120 秒阈值的纯等待）拖住 513.6 秒，占其 595.4 秒墙钟的 86.3%，创日志史上单轮往返新高（前纪录 484.3 秒）；评审件停滞白等占比连续 6 窗记录在案：57%→79.8%→90.7%→78.9%→90.6%→86.3%，复发敞口为每窗评审白等 6-12 分钟。
  - 证据：fenix-harness.log 6431 行（2026-10-22T17:10:53Z）「API round-trip stall: 513.6s (round #5 > 120s)」grade=warning-escalated（停滞分级中的需升级关注档）；6432 行汇总「10 rounds, median 4.2s, p90 57.9s, max 513.6s, stalls>60s=1」——单轮约为中位往返的 122 倍；6434 行显示 provider 为 bigmodel.cn；数据摘要第 6 节 api-stall 记录（total=513.6s）与日志一致。
  - 调查评估：问题源是每日凌晨周期评审→修复链（code-review→code-fix）。已核实：日志与数据摘要数字一致；run 终态 success 且产出真实（6436 行 inserted=5，5 条台账条目经修复提交 8732450/7f3d5e4/5564f76 随 merge 94e57f6 于 10-23 01:21 合入主树），损失纯为墙钟空等、无 token 报废；run 归档内无 in-place retry（原地重试）与 provider switched（换供应商）记录，纯静等。根因维持形态层结论：单轮数百秒长尾的上游网关排队、长上下文推理变慢、本地网络三假说并存——停滞轮的上下文规模仍无留痕，证据不足以裁决（与前 5 窗同形态，不单独归因）。与存量工作关系：10-17 立项方向（停滞进 admin 信号面+受控重试）至本窗第 6 次复现仍未落地——warning-escalated 已触发而数据摘要第 3 节 admin 信号 0 条；本窗新增事实仅「单轮 513.6 秒破纪录」，无新根因信息。结论：延续留痕维持可见性，沿既有条推进即可，无需另立方向。
  - 建议：同既有条：api_round_stall（单轮 API 往返超 120 秒的停滞事件）的 warning-escalated 写入 admin 信号面并触发一次受控重试（该轮重发或收窄上下文）；停滞事件补记当轮上下文规模与 provider 信息，积累归因证据。

### 失误
- **自省收尾 push 无远程必败第 8 次，remote 预检仍未加（延续）**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：接受 · 删除：是
  - 影响：每日自省收尾的 git push 在仓库无远程配置的前提下必然失败，本窗起点（10-22 02:08:15 自省收尾）落第 8 条必败 WARNING；commit 均已产生、无数据损失，仅每日空跑一次必败步骤并持续污染日志告警面。
  - 证据：fenix-harness.log 5953 行 WARNING self_review「git push 失败（降级 WARNING，commit 已产生）: fatal: No configured push destination」，时间 2026-10-21T18:08:15Z（本地 10-22 02:08:15，恰为本窗起点收尾时点）；我以 git remote -v 核实 /root/dsh-plugins 仍无任何远程配置（输出为空）。
  - 调查评估：问题源是每日自省链路（self_review）的收尾脚本。已核实：10-19 既有条建议（push 前查 remote，为空即跳过并记 INFO）至本窗仍未落地，失败被「降级 WARNING」设计静默容忍；我全量聚合窗口内 WARNING 仅 3 族共 7 条（push 必败 1、陈旧代码自愈重启 5、API 停滞 1），本条是其中唯一的执行面必败路径。根因归属：系统性配置缺口（收尾步骤按「有远程」假设写死），非单次执行失误。与存量工作关系：10-19/10-20/10-21/10-22 四条既有条目已完整覆盖根因与修法，本窗仅新增第 8 条实例，无新信息。结论：改动成本极低（收尾前一次 remote 检查），连续第 5 窗点名应尽快落地。
  - 建议：self_review 收尾先查 git remote：为空即跳过 push 并记 INFO「无远程，仅本地提交」；确有异地备份需求则补配远程，二选一消除每日必败路径。

### 可改进
- **停滞升级未接处置面、终态停滞指标清零，双缺口第 3 窗延续**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：接受 · 删除：是
  - 影响：复发敞口：warning 级停滞升级（warning-escalated）发生后仍无任何处置入口——本窗 513.6 秒破纪录停滞已升级而数据摘要第 3 节 admin 信号仍 0 条；叠加终态 run metrics 停滞字段清零 bug，下游（预算统计、重派判定、离群初筛）在终态行完全看不到停滞，每窗复发即白等 500-750 秒无干预。
  - 证据：终态清零新证据：fenix-harness.log 6432 行过程指标（code-review-1792688525：10 轮/1 停滞/max 513.6 秒）与 6434 行终态 run metrics（latency_rounds=0、latency_stalls=0、latency_max=null）同 run 自相矛盾；code-fix-1792689120（台账自动修复批处理 run）同形态（6443 行 51 轮/1 停滞/61.7 秒 对 6444 行全 0/null）；升级断链证据：6431 行 grade=warning-escalated 与数据摘要第 3 节「信号 0 条」并存。
  - 调查评估：问题源是评审→修复链的停滞观测处置闭环。已核实：两 run 的过程/终态指标行矛盾形态与 10-20/10-21/10-22 三窗点名时完全一致，处置断链形态也与前三窗一致。根因归属：均为系统性缺口（升级事件断在「日志→信号面」环节；终态指标行未透传过程指标），非执行失误。与存量工作关系：10-21 既有改进条已给出完整改法（warning 停滞写 admin 信号面、触发受控重试、终态 metrics 如实透传），10-22 为第 2 窗延续，本窗第 3 窗，无新缺口信息。结论：两处均为小改，够格直接起草进化提案；本条与 waste 条目互为表里（同一事件的记录面与处置面）。
  - 建议：同 10-21 既有条：api_round_stall 的 warning-escalated 写入 admin 信号面并触发一次受控重试；run 收尾落盘的终态 metrics 如实透传 latency_rounds/latency_stalls/latency_max，消除终态清零。

- **.claude/ 散件第 9 天滞留主树，ignore 草案仍未执行（延续）**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：复发敞口：主树 untracked（未跟踪）散件目录 .claude/（含 harness agent 定义与运行时 worktree 目录）自 10-14 滞留第 9 天，仍低于散件告警阈值（缺省 5 条目）、无任何跟进动作；持续污染每次 git status 与 worktree diff 的状态面。
  - 证据：本窗起点 gitStatus 快照仍记「?? .claude/」；我以 git status --porcelain 与 git check-ignore 核实：该目录仍在且未被 .gitignore 覆盖；.fenix/stray_untracked_registry.json 中该集合的升级信号时间戳仍为空（首现提示 maintree_untracked_stray_first_sight，untracked 散件首现一次性提示，2026-10-14 自带的 gitignore 草案至今未执行）。
  - 调查评估：问题源是主树散件盘点链（maintree-stray-wip-sweep）。已核实：10-19/10-20/10-21/10-22 四条既有条目点名的机制缺口（低于阈值集合仅首现提示一次、无龄期展示与超时跟进）无变化，短期收口动作零成本可做而未做。根因归属：机制缺口（提示无消费闭环），非新增失误。与存量工作关系：既有条已给两个修法，本窗纯延续、无新增事实。结论：一行配置即可收口，机制补强沿既有条推进。
  - 建议：同既有条：核对 .claude/ 归属后按首现提示草案追加进 .gitignore，或显式入库；机制上把低于阈值的 untracked 散件纳入带龄期待办清单并超时重复提醒。

- **全部 6 个 SPEC 终态仍滞留活跃区 8-9 天，归档区从未启用（新）**
  - 自进化：问题部分成立 / 建议部分合理 / — 不需要
  - 影响：活跃区对「在飞工作」的辨识价值归零：STATE 每日快照连续多日输出同一份「blocked: 1, done: 5」静态噪声（本窗数据摘要第 1 节即此），最新 done SPEC 已滞留约 8 天；无直接经济损失，属状态面卫生与信号稀释问题。
  - 证据：STATE.md 5 个 done SPEC（add-cc-import-plugin、add-dsh-dashboard-bridge、add-fenix-skill-provider-plugin、polish-dsh-plugins-ui、bridge-projects-inline-section）的 updated 停在 2026-10-14 04:38 ~ 10-15 12:53；spec/changes/ 现存 6 个目录全部对应终态 SPEC（上述 5 done + verify-dsh-plugins-live 冻结 blocked，后者已由 10-17 既有条目点名）；我 ls 核实 spec/archive/ 为空——项目 10-14 启动以来从未归档过任何 SPEC。
  - 调查评估：问题源是 SPEC 生命周期的收尾环节（归档）。已核实：done 件交付后 6.5-9 天无任何归档动作，.fenix/todo.md 历史也从未出现过 done 归档类条目。与存量关系：10-17 既有条目只覆盖 blocked 件清算，done 件归档滞留未被点名过，互补不重复。根因归属：机制缺口（归档依赖人工调用 fenix-archive skill，日终对账只盯 blocked 不看终态超龄），非执行失误。结论：低危卫生项——一次批量归档即可清零存量；鉴于本工程近期无人工介入节奏，机制上值得并入日终对账。
  - 建议：用 fenix-archive 批量归档 5 个 done SPEC；daemon 日终对账增加「终态超 48 小时未归档」提示面（可与 10-17 既有条的 blocked 对账建议合并为同一对账点）。

## 2026-10-24

### 浪费
- **周期评审整轮报废：审查完成但产物零行被硬门拦截，$2.31 零产出**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：本窗唯一 agent run——10-24 01:01 的每日凌晨周期评审（code-review，对上窗变更文件产出台账的评审件）整轮报废：审查工作实际完成（3/3 文件）但产物文件无法创建，硬门判零有效行，inserted/updated/resolved 全为 0；直接损失 $2.31 与 951 秒墙钟，且 10-23 01:02 以来 3 个变更文件的评审静默丢失——无重派，也没有「评审缺失」层面的告警。
  - 证据：run code-review-1792774902（manifest 3 文件：cc-import/src/shared/mapping.ts、fenix-skill-provider/src/host/frontmatter.ts、fenix-dsh-dashboard-bridge/src/client/panels.tsx，redispatch_of=null）；fenix-harness.log 6894 行 ERROR「产物硬门拦截……零有效行（repo-code-review-gate，审查产物硬门：主产物+分片合计零有效行即判失败）」、6895 行终态 terminal=error（cost_usd=2.308、951.2 秒、输入 224,230 + 缓存读 251,840 + 输出 42,447 tokens）；归档 transcript（.fenix/runs/archive/code-review-1792774902.jsonl）尾段证实 agent 完成五维度审查但无写盘工具，3 条结论行只存在于终局文本消息里，out-code-review-1792774902.jsonl 至今不存在。
  - 调查评估：问题源是每日凌晨周期评审→修复链（code-review→code-fix）的评审件。已核实事实：会话中仅有 Read、ToolSearch（延迟工具检索）与 15 个延迟加载工具（任务/定时/网络族，deferred tools），无任何 Bash/Write/Edit——agent 用 6 次 ToolSearch 穷举检索写工具全部落空，又 Read 探测产物路径确认不存在，最终以如实失败报告收尾（stop_reason=end_turn）。根因（为何本 session 缺写工具）未定、多假说并存：两 run 之间已核实的环境变更有两处——框架代码合并+daemon 重启（10-23 03:22/03:45/03:56）与 claude CLI 升级 2.1.308（符号链接 10-23 14:48 切换）——前者可排除（同新代码的自省 session 工具集正常），后者为首要假说但同版本自省 session 仍有 Bash，单因不成立，详见 improvements 对应条。 admin 告警 f9d0a5bd0839 的「async 子代理等待收工」假设与 transcript 直接矛盾（全程 0 次子代理派发），不采信。与存量工作关系：spec/changes/ 六件均为 10-15 前终态旧 SPEC，无在飞工作覆盖本缺口。结论：报废确凿且当日审查成果仅存于归档文本，评审链当窗静默失效。
  - 建议：从归档 transcript 终局消息提取 3 条 JSONL 结论行回填台账（本轮审查成果可完全抢救）；手动或自动重派该窗评审（带 redispatch_of 链），修复前每晚 01:01 大概率重演报废。

- **评审 run 单轮 API 停滞 726.3 秒创日志新高，占墙钟 89.3%（第 7 窗延续）**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：报废评审 run 的 951.2 秒墙钟里 849.4 秒（89.3%）是 API 长尾停滞（stall，单轮 API 往返超 120 秒阈值的纯等待），其中 round #4 单轮 726.3 秒创日志史上新高（前纪录 513.6 秒）；评审件停滞白等占比连续 7 窗记录在案：57%→79.8%→90.7%→78.9%→90.6%→86.3%→89.3%，复发敞口为每窗评审白等 10-14 分钟。
  - 证据：fenix-harness.log 6889 行（17:14:04Z）「API round-trip stall: 726.3s (round #4 > 120s)」grade=warning-escalated（停滞分级中需升级关注的档位）；6891 行 round #9 再停滞 123.1 秒；6892 行汇总「10 rounds, median 7.4s, p90 183.4s, max 726.3s, stalls>60s=2」——单轮约为中位往返的 98 倍；我 grep 该 run 归档 in-place retry（原地重试）/provider switched（换供应商）均 0 命中，纯静等；数据摘要第 6 节 api-stall（total=849.4s）与日志一致。
  - 调查评估：问题源是每日凌晨周期评审→修复链。已核实：停滞数字日志、摘要、run 归档三方一致，且本窗停滞发生在报废 run 上——约 12 分钟的 provider 侧（bigmodel.cn）长尾往返叠加落盘失败，放大了整轮损失。根因维持形态层结论：单轮数百秒长尾的上游网关排队、长上下文推理变慢、本地网络三类假说并存，停滞轮的上下文规模仍无留痕，证据不足以裁决（与前 6 窗同形态，不单独归因）。与存量工作关系：10-17 起的「停滞进 admin 信号面+受控重试」立项方向至本窗第 7 次复现仍未落地——6889 行 warning-escalated 已触发而数据摘要第 3 节 admin 信号 0 条。结论：延续留痕维持可见性，沿既有条推进即可，无新根因信息。
  - 建议：落地既有建议：warning 级停滞写入 admin 信号面并触发一次受控重试；api_round_stall 事件补记当轮上下文规模与 provider，积累归因证据。

### 失误
- （当日无）

### 可改进
- **评审车道无写工具预检与零产物自动重派，CLI 升级首跑即报废**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：接受 · 删除：是
  - 影响：复发敞口：评审车道按每日 01:01 定时触发，写工具缺失不修复则 10-25 起每晚报废一轮（参照本窗实测 $2.31/16 分钟/零入账），且评审缺口静默累积——唯一的升级告警归因错误且无处置闭环，评审缺失本身没有任何告警面。
  - 证据：归档 transcript（code-review-1792774902.jsonl）尾段：agent 6 次 ToolSearch 穷举（"bash|shell|write|edit"、"file|json|append|create|save"、"." 等，total_deferred_tools=15 全为任务/定时/网络族）确认无写工具；对照前一日归档 code-review-1792688525.jsonl：同车道 Bash 经 ToolSearch 浮现并使用 5 次（python3 heredoc 逐文件落盘）；/root/.local/bin/claude 符号链接 10-23 14:48 切至 2.1.308（versions/ 仅存 2.1.304/306/308），为两 run 之间唯一无法排除的环境变更；升级告警 f9d0a5bd0839（code_review_stall，评审零进度探测）至窗末仍未处置。
  - 调查评估：问题源是每日凌晨周期评审→修复链的评审件 spawn 与收尾环节。已核实事实：两日模型同为 glm-5.3-flash、权限模式同为 bypassPermissions（runner.py:6038 统一注入）、框架代码相同（daemon 10-23 03:56 重启后两 run 同代码），差异只在 CLI 2.1.306→2.1.308 与 session 工具集（前日 deferred 含 Bash、当日 15 个 deferred 全为任务/定时/网络族）——但与报废 run 同版本、同 runner、同配置目录的本自省 session 仍有 Bash，「2.1.308 全局移除」单因假说不成立，根因（CLI 对特定 spawn 形态的工具面 gating 变化 vs 车道级配置差异被新版激活）未定、多假说并存，需取证裁决。此处显式更正既有归因：告警 f9d0a5bd0839 文案写「疑似 async 子代理等待收工模式」，transcript 证明全程 0 次子代理派发、终局为如实失败报告，该假设不成立（不回改告警原文，以本条为准）。与存量工作关系：agents/code-review.md 已有分片直写纪律（add-code-review-sharded-out）但其前提是写工具存在，未覆盖「写工具缺失」场景；硬门（repo-code-review-gate）正确拦下了零行产物，但拦截后无自动重派。结论：系统性缺口（环境单点变更无预检、硬门拒绝无重派、发现无抢救机制），证据足以支撑立项；告警文案也应避免在证据不足时写入单因假设。
  - 建议：四步止损（不依赖未定根因）：① spawn 后先做写工具存在性探测，缺失即 fail-fast，省掉 16 分钟白做的审查；② 硬门零行拒绝后自动重派一次（带 redispatch_of 链）并升级信号；③ 从归档 transcript 终局消息提取结论行回填台账；④ 取证：对比两日 session 的 spawn argv/env 与 CLI 2.1.308 工具装配变更，定位缺席机制后再决定显式开启或锁版本。

- **runs 统计按退出口径把报废评审计为成功，硬门 error 终态不可见**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：接受 · 删除：是
  - 影响：数据摘要 runs 统计把本窗唯一 run 计为「成功: 1、失败: 0」，而该 run 实际终态为 error（硬门拒绝）——本窗唯一的失败在统计面完全不可见，直接污染每日自省的证据基座（本次若非深查日志即被误报误导），同类失败今后每窗都会被统计误报。
  - 证据：数据摘要第 2 节「总 run 数: 1、成功: 1、失败: 0、其他终态: 0」对 fenix-harness.log 6895 行终态 run_metrics（run 收尾落盘的指标行）terminal="error"、消息「run metrics: code-review error 'code-review'」；6896 行 admin 记录同样记 error=审查产物为零有效行。
  - 调查评估：问题源是 runs 统计聚合（数据摘要生成器的终态分类）。已核实：聚合口径与进程退出码（0）一致而与终态 run_metrics 的 terminal 字段脱节——硬门把「退出码 0 但产物无效」改判 error 后，统计面没有跟随。根因归属：系统性缺口（统计口径未采信 gate 裁决），非本窗执行失误。与存量工作关系：近三日条目无同类点名（我只读核查 .fenix/todo.md 10-21~10-23 各节确认），互补不重复。结论：一行口径修正即可，且它是评审链失效（见浪费/改进条）被静默化的放大器，够格小改立项。
  - 建议：runs 统计聚合改以终态 run_metrics 的 terminal 字段为准（error 归失败桶），退出码仅作过程参考；数据摘要生成后可与 admin 告警面交叉校验一次。

- **停滞升级仍未接信号面、终态停滞指标清零（第 4 窗延续）**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：接受 · 删除：是
  - 影响：复发敞口：warning 级停滞升级（warning-escalated）发生后仍无任何处置入口——本窗 726.3 秒破纪录停滞已升级而数据摘要第 3 节 admin 信号面（管理员处置信号清单）仍 0 条；叠加终态停滞字段清零 bug，只读终态行的下游（预算统计、重派判定、离群初筛）完全看不到停滞，每窗复发即白等 10-14 分钟无干预。
  - 证据：升级断链证据：fenix-harness.log 6889 行 grade=warning-escalated 与数据摘要第 3 节「信号: 0 条」并存；终态清零新证据：6893 行过程指标（10 轮/2 停滞/max 726.3 秒）与 6895 行终态 run_metrics（latency_rounds=0、latency_stalls=0、latency_max=null）同 run 自相矛盾，形态与 10-20 至 10-23 三窗点名时完全一致。
  - 调查评估：问题源是评审→修复链的停滞观测处置闭环。已核实：升级断链与终态清零两处缺口原样复现，10-21/10-22/10-23 三条既有条目已给出完整改法（warning 停滞写 admin 信号面并触发一次受控重试；终态 metrics 如实透传 latency_rounds/stalls/max），本窗无任何落地迹象。根因归属：均为系统性缺口（升级事件断在「日志→信号面」环节、终态指标行未透传过程指标），非执行失误。与存量工作关系：与 10-21 既有改进条同一缺口第 4 窗延续，互补不重复。结论：两处小改即可把「记录到的浪费」变成「可处置的浪费」，沿既有条推进、够格直接起草进化提案；本条与 waste 停滞条互为表里。
  - 建议：同 10-21 既有条：api_round_stall 的 warning-escalated 写入 admin 信号面并触发一次受控重试；run 收尾落盘的终态 metrics 如实透传 latency_rounds/latency_stalls/latency_max，消除终态清零。

## 2026-10-25

- 自上次自省以来无 SPEC 活动，跳过自省。

## 2026-10-26

- 自上次自省以来无 SPEC 活动，跳过自省。

## 2026-10-27

- 自上次自省以来无 SPEC 活动，跳过自省。

## 2026-10-28

- 自上次自省以来无 SPEC 活动，跳过自省。

## 2026-10-29

- 自上次自省以来无 SPEC 活动，跳过自省。

## 2026-10-30

- 自上次自省以来无 SPEC 活动，跳过自省。
### 知识真相源
- [ ] knowledge-distill 重试：归档 2026-10-30-add-dsh-dashboard-bridge — 校验违规经 3 轮 run 仍未通过 <!-- distill-retry: suspended=2026-12-06 -->

## 2026-10-31

- 自上次自省以来无 SPEC 活动，跳过自省。

## 2026-11-02

- 自上次自省以来无 SPEC 活动，跳过自省。

## 2026-11-03

### 浪费
- **上游 API 停滞吞掉约 2.9 小时等待，重灾件七成在等**
  - 自进化：问题部分成立 / 建议部分合理 / — 不需要
  - 影响：窗口 6 小时 55 分内 23 个 run 有 21 个带 API 停滞（单轮 API 往返迟滞超阈值的事件），累计停滞 10,595.7 秒（约 2.9 小时，21 个 run 各自等待时长的直接加总、非墙钟）；最重单件 planner-judge-add-session-grouper-and-shell-polish-1793634659-a1（最终验证轮的裁决件）时长 1,222.1 秒中 861.9 秒在等上游、占 70.5%；最长单次往返 270.8 秒（planner-judge-1793622870-a2）。
  - 证据：数据摘要 api-stall 聚合 21 行与 fenix-harness.log（守护进程日志）抽查的 run_metrics 终态行一致：日志 11624 行 impl-…-1793618185-a1「367 rounds, stalls>60s=12, max 178.5s」、11681 行 planner-judge-…-1793622870-a1「stalls>60s=6, max 198.7s」、1793636355-a1「stalls>60s=2, max 255.8s」均吻合；停滞事件全部 provider=bigmodel.cn、model=glm-5.3-flash。
  - 调查评估：问题源横跨本窗全部车道：13/14 个 planner-judge 裁决件、2 个实现件、admin 处置与 code-review/code-fix 各件全部带停滞。已核实：停滞为上游网关往返迟滞（外因），框架已有 api_round_stall（API 往返停滞事件）与分级（evo-api-stall-signal-grading 进化落地）加 in-place retry（run 内退避重试）兜底，本窗 21 成功、零停滞致死，损失形态是纯等待而非报废。根因归属外因，框架记录闭环但分级之后没有任何处置动作被触发过——「分级了不行动」是残余缺口。与存量关系：10 月窗口既有条目只推进到记录与分级，无分级后行动的工作。结论：损失可量化、改法明确，够格小改立项。
  - 建议：设单 run 停滞预算：累计停滞超过该 run 时长一半或单次往返超 240 秒即触发 provider 链切换（沿用既有 provider switched 留痕），阈值参数暴露进 config.yaml。

- **AUTH 401 击杀裁决件首跑，重跑多耗 1193 秒**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：planner-judge-add-session-grouper-and-shell-polish-1793622870-a1（实现分支合并后的验证裁决件）运行 822.9 秒、55 turns、29 次工具调用后被上游鉴权失败击杀，本轮裁定作废；重试件 a2 再耗 1,192.7 秒、59 turns 才产出同一裁定，一份裁定合计消耗 2,026 秒。
  - 证据：fenix-harness.log 11683 行 WARNING「planner-judge failed (attempt 1) error=…AUTH: 401 身份验证失败 type 1000」（bigmodel.cn 鉴权拒绝），11684 行 10 秒后自动 attempt 2/3，11702 行 attempt 2 成功；两 attempt 的 run_metrics 时长与 turns 数字与上列一致。
  - 调查评估：问题源是 bigmodel.cn 上游的鉴权闪断（外因）：同窗其余 22 个 run 鉴权全通，非本工程配置错误。已核实：同因自动重试通道有效（attempt 1/3 失败后 10 秒即重派且成功），零人工介入。根因归属外因单发，重试机制已闭环。与存量关系：瞬断退避与 attempt 上限（3 次）机制已在位，429/TRANSPORT 同类样本此前窗口已多次被该机制救回。结论：损失小且被自动救回，留档作为上游不稳第二形态（停滞为第一形态）的证据，不单独立项。
  - 建议：机制无需新增；建议数据摘要失败样本聚合把 AUTH 类与 TRANSPORT/限流类分桶计数，便于单独观察上游鉴权稳定性趋势。

### 失误
- **验证环境首版修复漏治端口竞态，下轮零场景 fail-fast**
  - 自进化：问题不成立 / 建议部分合理 / — 不需要
  - 影响：验证环境彻底收敛耗时约 3 小时（22:45 首次全 env 裁决 → 00:45 根治提交 → 01:38 验证 17/17 全绿），中间烧掉 2 个 admin 处置 run（1,676.9+905.1 秒）；23:47 那轮验证 fail-fast（场景执行数=0）连同配套 replan run（475.5 秒/72 turns）全部白跑。
  - 证据：提交 abb38b2（11-02 23:15「serve 侧 token 交换代理」）与 9a9e0b8（11-03 00:45「serving 代理先行根治端口发现竞态」）先后落地（git log 核实）；judge 归因档 judge_attribution.json 当时已写明根因含「serving 端口发现竞态」；pm_engine ERROR 15:47:24Z「[阶段2] 应用不可达…注入端口未被消费」发生在首版修复之后 32 分钟。
  - 调查评估：问题源是 add-session-grouper-and-shell-polish 的验证环境 serve 供给链。已核实事实：4 个 bridge web 场景失败根因双层——① dsh web 启动 token 每进程随机轮换（abb38b2 已治）；② fixture 脚本「上游先绑内部端口、代理后绑注入端口」的顺序必然输给引擎端口发现 _discover_port（Fenix Harness core/verify_contract.py:1783 的三段式探测）约 1-2 秒窗口——judge 归因已点名②，首版修复却未覆盖，fail-fast 与第二轮处置因此可预期地发生。根因归属执行层诊断不彻底（半修），非框架缺陷：第二轮处置记录 f3f36d26d156 自述「先读引擎源码再动手」正是对照做法。与存量关系：spec/changes 活跃区与归档区无 serve 链同类立项，修复均为 git 跟踪文件、零产品代码波及。结论：代价源自「修复只覆盖自己归因的一半根因」，值得立为处置纪律，并并入可改进条的契约化方案。
  - 建议：处置修复落地前做根因清单逐项覆盖自检：judge 归因点名的每条根因在修复说明中标注「已治/本轮不治+理由」，未全覆盖时明示预期复现形态，让下一轮验证失败可被快速判定为已知残余而非新缺陷。

- **arbiter 车道首次实跑即秒死，缺模型路由分配**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：arbiter（升级信号自动裁决车道）00:31 被 verify_env_blocked（验证环境阻塞升级信号）首次触发即 0.001 秒、0 turns 死亡；本次零实际损失——框架同秒降级「手动唤起 Administrator 处置」接住并产出根治提交，但该车道配置不修，此后每次 env 阻塞升级都会重复秒死并留下 error 终态记录。
  - 证据：fenix-harness.log 12244-12248 行：16:31:13.326Z「arbiter 触发入队：sig=…::verify_env_blocked alert=72667c1f8d9b」→「Arbiter run failed: dsh 通道要求显式 provider 链分配…SpawnRequest 缺 ANTHROPIC_BASE_URL 或 ANTHROPIC_API_KEY 覆盖」→ run_metrics terminal=error、duration_seconds=0.001、turns=0 → 同秒「手动唤起 Administrator 处置…已提交 1」；日志 11509 行 startup 回扫「候选=0」证明此为该车道 daemon 生命周期内首次实跑。
  - 调查评估：问题源是 Fenix Harness 框架的 arbiter 车道配置。已核实：错误信息自带两条修法（补模型路由 assignment 或 harness 改回 claude），说明 provider 链要求是已知设计约束、只是配置从未跟上；首次激活即暴露属系统性配置遗漏而非一次性失误；降级路径（手动唤起 Administrator）工作正常构成兜底，故本次损失归零。与存量关系：Fenix Harness 本窗提交无 arbiter 车道配置相关工作。结论：一行配置修复，复发面等于每次 env 阻塞升级，应尽快处理并加 spawn 预检。
  - 建议：为 arbiter 车道补 provider assignment（或 harness 改 claude）；agent_runner 对 dsh 通道必填 env 在 spawn 前预检，缺失即记配置错误并直接走降级路径，不再产生 error 终态 run。

### 可改进
- **升级告警条件消失后不核销，2 条未处理告警永久悬挂**
  - 自进化：问题部分成立 / 建议部分合理 / — 不需要
  - 影响：复发敞口：2 条升级告警在环境根治（00:45 提交 9a9e0b8）且验证 17/17 全绿（01:38）后仍挂未处理标志，今后每日数据摘要都会重复出现「未处理 2 条」；同族另有 2 个 pending 处置组已被后续 resolved 记录取代却仍挂 pending，人工甄别成本随窗口累积。
  - 证据：admin_alerts.json（管理员告警台账）核实：升级告警 d422fc91aad7（inconclusive_loop，验证失败全归环境触发的裁决僵局信号，22:45 产生）与 e8de91e6c716（warning_stale_triage，同批场景连续 2 轮 warning 请求人工甄别的信号，00:17 产生）handled=False；处置记录 cac44f715efc（23:17 的 token 代理处置）与 f3f36d26d156（00:46 的握手根治处置）result=resolved，而前置 pending 组 ce40b0629311（22:49）、7ef5ec2f4081（00:31）无任何状态推进。
  - 调查评估：问题源是 admin 告警与处置组的生命周期管理。已核实：闭环只写在处置记录自身的 result 字段，不向上传播到同因告警、也不向下游清理被取代的前置组——「条件已消失」没有任何核销扫描。根因归属系统性缺口（缺反向闭环），非执行失误。与存量关系：10-16 既有条目已提「升级人工条目缺龄期提醒」（不在本窗注入区、无法判闭环），本条补的是条件消失后的自动核销侧面，互补不重复。结论：小机制、证据链完整，够格直接起草进化提案。
  - 建议：验证终态转 verified 或 spec 收口时，自动把同 spec 的 env 族未处理升级告警标记 handled 并写闭链引用（指向收口报告与根治提交）；每日数据摘要生成前核销扫描一次，条件已消失的 pending 处置组改记 superseded（被后续记录取代）。

- **豁免握手引用过期放行记录，靠洗白门禁才拦下**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：复发敞口：00:31 轮 env 豁免握手按 23:17 的旧放行处置记录放行 verified，而彼时 4 个 bridge 场景仍未修复——本次靠 verified 洗白门禁（env 失败场景不得判 verified 的裁决侧拦截闸）兜住；若无该门，带 4 个未验证场景的轮次将被静默记成 verified，验证结论失真且无告警。
  - 证据：fenix-harness.log 16:31:13Z 三连：「Verifier result: status=verified, bugs=0」→「env 豁免握手放行…查得 admin 放行处置记录（2026-11-02T15:17:27Z，即 token 代理处置）」→「verified 洗白门禁拦截…bridge-sidebar-six-entries-order 等 4 场景 env 失败不得判 verified」；该 4 场景至 00:45 根治提交前确实未修复（16:19:15Z 轮报告 13 通过/4 失败）。
  - 调查评估：问题源是 pm_engine 的 env 豁免握手（以 admin 放行记录为依据直接放行 verified 的机制）与洗白门禁的组合。已核实：握手检索只判断「存在放行处置记录」，不校验记录产生后环境是否再度失败、不绑定场景清单与生效轮次；门禁在裁决侧兜底成功属纵深防御起效，而非握手自身判定正确。根因归属系统性缺口：放行记录缺失效语义。与存量关系：spec/changes 活跃区与归档区无相关工作，Fenix Harness 本窗提交均为该 spec 的环境修复而非机制修改。结论：小改，可与告警核销条一并立项。
  - 建议：admin 放行处置记录绑定场景清单与产生时刻；握手检索到记录后先对照本轮报告，若记录产生后仍有同场景 env 失败即判失效不放行、改走 env-blocked 升级路径，不再依赖下游门禁拦截。

- **serve 链以探测推断为主路径，应升级为声明式握手契约**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：待处理 · 删除：是
  - 影响：复发敞口：端口发现竞态类故障每接入一个自定义 serve 供给脚本就会重掷一次，上次实测代价为 2 个 admin 处置 run（合计 2,582 秒）+ 1 轮零场景 fail-fast + 3 条告警，约 3 小时窗口耗在环境收敛；握手模式已在本窗实证有效（最终轮 17/17 全绿）但仍是单脚本补丁。
  - 证据：根治提交 9a9e0b8 后 .fenix/verify-web-bridge.sh 第 90-143 行以 --handshake 模式启动代理（启动即绑注入端口、就绪前对一切请求答 503 自证在场、握手文件原子申报 upstream_port/token），verify-web-bridge-proxy.py 注释同款自述；引擎侧 core/verify_contract.py:1783 的 _discover_port 仍以探测推断为主路径——本窗修法靠代理自证在场来适配它，握手文件本身引擎并不消费。
  - 调查评估：问题源是 Fenix Harness 验证框架的 serve 契约设计。已核实：本窗故障形态（发现循环在竞态窗口内命中内部端口 44203 → origin 全量改写直连 → 占位 token 401 → 壳层零渲染）与修法（申报优于探测）都已闭环并验证，但机制只存在于这一个 fixture 脚本内——下一个 serve 脚本仍要走「先踩竞态、再 admin 处置补握手」的老路。与存量关系：spec/changes 活跃区 5 个 spec 无 serve 契约立项，abb38b2/9a9e0b8 是本次处置产物，本条是其一般化。结论：系统性改进且证据链完整（故障→根因→已验证修法），够格起草 SPEC。
  - 建议：起草进化 SPEC：verify 契约 serve 段支持声明式握手——供给脚本以握手文件向引擎原子申报 upstream_port+token，_discover_port 优先读申报文件、探测降级为兜底；serve 契约模板同步给出「先绑注入端口再起上游」的编写纪律与握手范例。

- **验证 spec 冻结 20 天无人跟进，3 项任务悬置**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：verify-dsh-plugins-live（对已上线双插件做 17 项真机验证的重型 spec）自 10-14 17:43Z 起因同因重派熔断冻结至今 20 天：3 项修复循环任务悬置、实现预算 4/4 烧尽，每日数据摘要持续计入「blocked: 1」；10-16 自省建议的人工解冻收口至今未执行。
  - 证据：STATE.md（框架状态台账）核实该条 status=blocked、frozen=True、updated=2026-10-14T17:43:13Z、error 字段载「同因重派循环（指纹 59c551238074）」；spec/changes/verify-dsh-plugins-live/tasks.md 清点 17 勾 3 未勾（grep 核实）；锁泄漏根因已由框架修复 acb0a75a8（10-15）落地，冻结只剩人工收口一步。
  - 调查评估：问题源不是本窗的 spec 工作，而是历史冻结条目的人工跟进通道。已核实：机制侧根因（worktree 形状误判锁泄漏）早已修复，解除冻结只差一次人工处置，但「待人工」条目无龄期展示、无重复提醒、每日自省数据摘要也不注入该清单，条目静默挂了 20 天。根因归属系统性缺口（人工待办缺跟进机制），与本窗告警核销条是同一缺口的两面（告警侧不核销、待办侧不催办）。与存量关系：10-16 既有条目已给完整改法（待人工专区+龄期倒序+超 24 小时重复告警），因本次 read_todo 关闭无法判定其闭环状态，此处以 20 天未动的新证据重申。结论：人工收口一步之遥，机制补强沿用既有条目方案即可。
  - 建议：人工对该 spec 做解冻收口：核对 3 项修复任务去留（修复或显式豁免留痕）；机制侧落地「待人工」专区——龄期倒序排列、超 24 小时重复告警一次、每日自省数据摘要固定注入该清单。

## 2026-11-12

### 浪费
- **蒸馏重试台账卡 13 天，19 次告警零处置**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：接受 · 删除：是
  - 影响：知识蒸馏重试台账里的一条欠账自 10-30 登记起 13 天无人处置，期间告警通道空转发射 19 次全部无消费——重复告警未换来任何行动，欠账继续挂账。窗口内 18 次告警（数据摘要第 3 节 29 条信号的主力）+ 今日重启后第 19 次。
  - 证据：todo.md 第 381 行未勾选项「knowledge-distill 重试：归档 2026-10-30-add-dsh-dashboard-bridge — 校验违规经 3 轮 run 仍未通过」；窗口内 18 次 knowledge_distill_retry_stale（蒸馏重试台账欠账超 24 小时警告，warning 级）信号在 11-03T00:10~11-04T00:00（本地）每 30~90 分钟重复发射，全部 handled=false、处置记录 0；daemon 停摆静默 9 天后今日 19:14 该指纹（26aa8b022971 为窗口内末条）再次发射，仍未处置；admin_alerts.json 中该指纹历史累计 25 次（10-31T00:00 起）。
  - 调查评估：问题源是归档 spec 2026-10-30-add-dsh-dashboard-bridge（已归档的 dsh dashboard bridge 插件 SPEC）的知识蒸馏失败善后。已核实：台账条目 13 天未动（todo.md grep 核实）、19 次发射零处置、knowledge-distill-pending.json（在飞蒸馏批次台账）batches 为空即当前无重试在跑。蒸馏失败本身的根因未定：todo 只记「校验违规经 3 轮 run 仍未通过」，告警指引另列 unrecognized_model（模型拒识，宿主模型别名与 knowledge.model 配置不配）假说，现有证据不足以在两假说间裁决，此处只写形态层。与存量关系：11-03 既有条目「升级告警条件消失后不核销」是条件消失不核销，本条是其反面「条件不消失也不处置」——同一告警消费闭环缺口的两形态；spec/changes 活跃区无蒸馏相关立项。结论：13 天欠账加 19 次空转告警，既需人工处置个例，也够格立项催办机制。
  - 建议：人工取证处置台账条目：先查 fenix-harness.log 10-30 前后 3 轮蒸馏 run 的失败明细，分清校验违规与模型拒识再动手，处置后勾选 todo.md 对应行。机制侧给蒸馏重试条目加龄期展示与升级（超 72 小时升 major 并进每日自省数据摘要固定注入），避免同指纹低级别重复发射无人消费。

### 失误
- **4 个 done spec 续推全败，无远程推送必败循环**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：接受 · 删除：是
  - 影响：今日 19:09 daemon 重启，恢复扫对 4 个已完成 SPEC 的发布推送步骤全部失败，每个进入 1/3 次退避重试——仓库根本没有远程仓库，重试永远无效，属结构性必败循环；4 个 done 条目的 error 字段被推送失败污染，每次 daemon 重启还会再来一轮（本会话最多再试 8 次）。实际代码成果无损失（已全部并入本地 master）。
  - 证据：fenix-harness.log 11-12T11:09:50Z 四条 WARNING「Push failed ... error: src refspec main does not match any（推送目标分支 main 不存在）」attempt 1/3、退避 [300,900] 秒；STATE.md 四条目（add-fenix-skill-provider-plugin、polish-dsh-plugins-ui、bridge-projects-inline-section、add-session-grouper-and-shell-polish，均 done）error 字段同文。git remote -v 输出为空（无任何远程仓库）、git branch 仅 master 无 main。日志另有「pm.push.retry_backoff_seconds 非 list 或长度不足 2 None，回退默认退避」——该配置键缺失。全日志期（10-14 起）无更早推送尝试记录，今日启动扫为首次触发（为何 10-15/11-02 完成的 spec 今日才首推，触发机制未核实）。
  - 调查评估：问题源是 daemon 重启时的 push retry sweep（推送续跑恢复扫，对 done spec 补投 approve_push 即推送审批门后的发布步骤）。已核实事实：单因确定性归因成立——无 remote 加分支名不匹配（目标 main、实际 master），git push origin main 结构性必败，与自省车道 10 月的失败同文同因。根因归属系统性缺口：框架推送步骤缺「无远程仓库」预检，本仓库为纯本地仓库，推送步骤本应短路豁免。与存量工作关系：todo.md 既有条目链「自省收尾 push 无远程必败第 8 次」（10-16~10-23 连续 8 天上报）同根因，当时建议的预检/跳过判一直未落地，如今同一缺口从自省车道扩散到 pm_engine 发布车道，波及面从 1 条目扩大到全部 done spec；与 gates.require_push_approval=true（推送需审批门）并存形成「审批门后是必败推送」的空转链。结论：修复方向明确，属配置预检缺口而非一次性失误。
  - 建议：给推送步骤加 git 环境预检：无 remote 或无目标分支时标记 push=N/A 留痕跳过，不进退避重试、不写 error 字段，并清理现有 4 个 done 条目的污染 error；若确需异地发布则配置 remote 并统一分支名（master 改 main 或配置指向 master）。同时补齐 pm.push.retry_backoff_seconds 配置消除回退告警。

- **一次配置保存致 10 角色模型链失效，4 分钟自愈**
  - 自进化：问题部分成立 / 建议不合理 / — 不需要
  - 影响：11-09 21:20（本地）一次模型链配置保存把全部 10 个角色的 provider 指向未注册名称，校验层当场将 10 条角色链标记失效——若发生在 daemon 在跑窗口，所有车道派发会同时被拒，属单次配置事故即可瘫痪全派发面。本次实际损失约等于零：daemon 停摆期无任何派发在跑，且约 4 分钟内修正自动复位。
  - 证据：admin_alerts.json 11-09T13:20:40Z 同刻发出 10 条 major provider_ref_invalid（模型链引用未注册 provider 告警），指纹分别为 administrator/code-review/dispute-judge/fast-track/implementer/planner-judge/planner-plan/self-review/spec-review/verifier 各角色加 inferaiapi.com（引用了未注册的 provider 名），描述载明「该角色链已标记失效，派发将按模型链不可用归因，不回落默认网关」；21:24:39 又一发 spec-review:maomaoai（当时已注册列表仅剩 bigmodel.cn、deepseek）。全部 handled=true、handled_by=auto-resolve（配置修正后告警自动复位）。当前 .fenix/config.yaml 已无 inferaiapi.com/maomaoai 引用、亦无 agents.models 段（全文 100 行读取核实）。
  - 调查评估：问题源不是任何 SPEC 的处置，而是 11-09 晚间一次 Dashboard/配置编辑会话。已核实事实：10 角色同刻中招说明是整段模型链批量重写而非单点笔误；校验防线有效（逐角色拦截、修正后自动复位），数据摘要第 3 节 29 条信号中 11 条即源于此。根因归属一次性执行失误（凭记忆手输了未注册的 provider 名），无系统性故障。与存量工作关系：今日 fenix-harness.log 有「alert cause 存量回填：6 条未处理告警按封闭映射补注根因（add-provider-validation-alert-governance 4.6）」，说明 provider 校验告警治理已有专项工作，本条不重复立项，只补交互防呆建议。结论：防线有效、损失为零的失误案例，价值在于暴露「批量编辑一次手滑可同时失效全部角色链」的复发敞口。
  - 建议：在 provider 编辑面把模型链 provider 字段改为从已注册列表下拉选择（或保存前即时校验并标红未注册名），消除凭记忆手输的失误面；可在既有 provider 校验治理专项上追加一条交互防呆，无需独立立项。

### 可改进
- **框架停摆 8 天 18 小时零告警，自省断更 8 天**
  - 自进化：问题部分成立 / 建议部分合理 / — 不需要
  - 影响：框架全车道不可用约 8 天 18 小时（可证区间 11-04 00:50 至 11-12 19:09 本地）：每日自省连续缺勤 8 天（11-04~11-11）、窗口 9 天仅 1 个 run、admin 告警通道静默 9 天无任何超时报警——框架死亡这件事本身没有任何机制能发现，全靠人工今日手动重启才恢复。
  - 证据：fenix-harness.log 最后一条存活记录 2026-11-03T16:50:20Z（serving 回收周期日志），之后静默至 11-12T11:09:49Z 重启；supervisor.log 末条为 11-03T15:20:16Z daemon started，无退出记录（非正常终止）。self_review_state.json（自省执行台账）last_run_date=2026-11-03；git log 自省提交序列 5f15bd7（11-03 02:18）后断档至今日。runs 统计窗口内仅 1 个 run（spec-review-add-session-advanced-search-030c4c-1794481791，今日 19:09:51 启动的 spec 评审 run）。重启后恢复机制工作正常：promote 补触发、推送续扫、蒸馏告警 19:14 恢复发射。
  - 调查评估：问题源是框架宿主环境的可用性，非任何 SPEC 处置所暴露。已核实事实：supervisor 与 daemon 同生共死，进程内组件全部失效后不存在任何进程外探针；停摆原因未定（无退出记录，宿主关机、掉电、进程被杀多假说并存），但「死亡无告警」这一缺口本身证据充分。与存量工作关系：10-16 既有条目「验证 spec 冻结 20 天无人跟进」指出待人工事项无跟进通道，本条是其更上游形态——框架死了连待人工清单都不会再产生；spec/changes 活跃区与 archive 均无看门狗类立项。附带影响已核实：今日 17:15 起草的 add-session-advanced-search（会话高级搜索 SPEC）因 daemon 19:09 才启动，评审启动滞后约 2 小时。结论：单点故障无死值开关（dead-man's switch，心跳超时即外部报警的进程外机制）是本窗口最大系统性缺口，证据链完整、够格立项。
  - 建议：立项看门狗 SPEC：daemon 周期写心跳时间戳（daemon_runtime.json 现仅记 started_at，补 heartbeat 字段），由进程外机制（宿主 cron 或系统服务）检查心跳超 30 分钟即走独立出口告警（独立文件或宿主通知），恢复后自动补跑断更期间的每日自省。

- **主树散件扩至 5 处，插件整目录未入库**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：主树未跟踪滞留面从既有条目盯防的 .claude/ 单目录扩大到 5 处：新增 playwright 验证散件与一个完整插件源码目录未入库，其中 fenix-dsh-clipboard-fallback（剪贴板回退插件，4 个源码文件）是真实工作成果，一旦误按框架草案整目录 ignore 或工作区受损即丢失；另有 dashboard-bridge 约 16 处改动近一天半无备份点。
  - 证据：今日 19:10 重启首扫发出 3 条 maintree_untracked_stray_first_sight（主树 untracked 散件首现提示，info 级）：.pw-home（playwright 浏览器缓存，9 entries 约 68KB）、.pw-shots（3 张截图约 412KB）、fenix-dsh-clipboard-fallback（client.js/index.js/package.json/cordis.patch.yml 共 5.4KB）；另有 .pw.sh 与 .pwenv.sh（11-10 16:20 本地生成）及既有 .claude/。git status 核实 dashboard-bridge 9 个修改文件加 7 个新文件（locate.ts、rightTab.tsx、wsTooltip.ts 及 4 个测试），最后改动 11-11 11:18（本地）。首现提示把 fenix-dsh-clipboard-fallback 归类为「运行时产物目录」并自动起草整目录 gitignore 草案。
  - 调查评估：问题源是主树散件周期盘点（重启后首扫）。已核实事实：散件面 5 处中，.pw-* 家族确为运行时产物（ignore 合理），但 fenix-dsh-clipboard-fallback 是含 package.json 的插件源码目录，框架草案将其归类为「运行时产物」属误判——草案虽仅建议不自动处置，人工照单采纳会把真实成果藏出版本控制。与存量工作关系：既有条目链「.claude/ 散件第 9 天滞留，首现提示仍无人消费」（10-15~10-24）已指出提示无消费闭环，本条是同机制缺口的新增散件面加新失准形态（源码误归类），非重复立项；spec/changes 无相关 SPEC。结论：散件治理立项必要性与既有条目一致，且须新增「草案生成防源码误伤」要求；未入库成果的入库动作优先于机制建设。
  - 建议：先入库真实成果：git add fenix-dsh-clipboard-fallback 4 文件留痕，dashboard-bridge 改动提交或 stash 留备份点；.pw-home/.pw-shots/.pw.sh/.pwenv.sh 与 .claude/ 一并落 .gitignore 收口。机制侧给 gitignore 草案生成加源码特征识别（目录含 package.json 或成规模源码文件时不自动起草 ignore，改提示人工判断入库或 ignore），并入既有散件治理条目。
- **[arbiter:add-sess] judge硬上限冻结点后移于验证执行之后致整轮执行白烧与证据滞留**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：凡触顶冻结均白烧一整轮验证执行的算力与墙钟（场景集越大越贵），且冻结时点证据新鲜（执行完成）但无判定归属，解冻重验需重执行或依赖缓存指纹跨轮采信，证据链多绕一轮；本案即冻结于「修复已生效的执行证据已产出了 12 秒后」。
  - 证据：fenix-harness.log L14029-14064：第 6 轮重验 14 场景于 14:02:12-14:02:38 实际执行完毕且 report.json 落盘后，14:02:39.007 阶段3 判定门才 bump 计数至 6>5 冻结（judge_gate.py:443「先 bump 后判定」、L456-457）；judge 从未消费该轮证据，验证执行算力（实机执行+供给+探针）已花完才停。；触发 run_id=arbiter-add-session-advanced-search-1794492159（签名 add-session-advanced-search::judge_rerun_cap，来源 chain-handoff:escalation-alert）
  - 调查评估：触发信号 judge_rerun_cap（spec=add-session-advanced-search）：'add-session-advanced-search' judge 重跑超上限（6/5 轮），已冻结等待人工裁决。Arbiter 调查判定为框架缺口——修复涉及框架代码或产品面变更，超出处置白名单，记 todo 由自进化统一立项。
  - 建议：预算预检前移：验证 pipeline 入口/阶段2 执行前对 count+1>_MAX_JUDGE_RERUNS 预判即冻结（保持派发门 bump-then-check 语义兼容稳定性复用跳过计数）；或冻结告警携带本轮已执行 report 指纹，解冻后 judge 直接采信该轮证据免重执行。
- **[arbiter:add-sess] judge重跑冻结文案单口径6/5未区分判定数与实派数**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：冻结告警与 STATE error 的读者（人工裁决、 Arbiter、dashboard）对「重跑次数」的第一印象偏大一次，可能误判病态循环程度；每次 judge_rerun_cap 冻结均复现该误导。
  - 证据：judge_gate.py:395 计数口径含「被稳定性复用跳过但未实际派发的判定次数」，冻结文案「judge 重跑超上限（6/5 轮）」（fenix-harness.log L14064、STATE error 字段）读作 6 次 judge 实跑，而归档实派 5 次（STATE _judge_real_dispatches=5）；本案人工/仲裁读者需回捞归档才能对平口径。；触发 run_id=arbiter-add-session-advanced-search-1794492159（签名 add-session-advanced-search::judge_rerun_cap，来源 chain-handoff:escalation-alert）
  - 调查评估：触发信号 judge_rerun_cap（spec=add-session-advanced-search）：'add-session-advanced-search' judge 重跑超上限（6/5 轮），已冻结等待人工裁决。Arbiter 调查判定为框架缺口——修复涉及框架代码或产品面变更，超出处置白名单，记 todo 由自进化统一立项。
  - 建议：冻结文案与告警 evidence 段附双口径「判定 6/实派 5」（_judge_real_dispatches 已在 STATE 在盘，零新增取数）；或计数器拆分判定/实派双字段展示。
- **[arbiter:add-sess] 验证实例夹具明文契约与workspace压缩后端失配跨轮复发**
  - 自进化：问题部分成立 / 建议不合理 / — 不需要
  - 影响：验证实例官方搜索/会话链路持续不可用：依赖官方会话数据的场景反复 blocked-env/phase=error（本案第 6 轮 3 个 live 场景新失败签名与 entry-injection 复发均疑似此根），env 轮次反复消耗验证预算与 Admin 车道处置轮次，收敛被环境债拖长。
  - 证据：web-boot.log:2 workspace 报「session artifact .../session-fsas0001-*/session.v4.jsonl uses .jsonl, but this backend is configured for compression zstd」→workspaceRegistry/sessionController/ui-deliverables 级联 pending（:6-8）；告警台账 0498acd 处置记录显示 Admin 曾以 rm -rf 隔离 home 清过同一污染并重建，但场景 sas-live-fixture-sessions-seed 契约要求每轮落盘明文 .jsonl 夹具（其自述 sessionPersistence.list() 重扫可列举故 pass），失配随每轮重播必复发——verify.yaml/profile 的 workspace 压缩配置（框架验证基础设施）与场景夹具契约（SPEC 内）存在系统性张力。；触发 run_id=arbiter-add-session-advanced-search-1794492159（签名 add-session-advanced-search::judge_rerun_cap，来源 chain-handoff:escalation-alert）
  - 调查评估：触发信号 judge_rerun_cap（spec=add-session-advanced-search）：'add-session-advanced-search' judge 重跑超上限（6/5 轮），已冻结等待人工裁决。Arbiter 调查判定为框架缺口——修复涉及框架代码或产品面变更，超出处置白名单，记 todo 由自进化统一立项。
  - 建议：验证实例 profile/verify.yaml 的 workspace 压缩模式与夹具契约对齐（compression none 或夹具独立 root）；或夹具场景按 dsh-session-format v4+zstd 行形态落盘（r5 报告已预留该修正路径）；两方向需设计取舍（改环境配置 vs 改夹具形态），宜立项统一裁定。
- **[arbiter:add-sess] inconclusive 停车态下 manual_fixed_reverify choice 前置条件不满足的必败重试环**
  - 自进化：问题部分成立 / 建议部分合理 / — 不需要
  - 影响：所有「spec 未冻结的 inconclusive_loop 停车」场景下，Admin 车道被引导选择一个机制上必被 choice 执行器拒绝的动作，空转烧 run（本次两连）直至升级 arbiter；告警/转录侧 resolved 表象与框架侧执行失败不一致，污染审计链与处置链配额语义。
  - 证据：.fenix/logs/fenix-harness.log 15:27:11Z ERROR：处置 choice 执行失败 choice_id=manual_fixed_reverify spec='add-session-advanced-search'：spec 未处于冻结/blocked 态（当前 implemented），重置验证仅对验证链冻结/blocked 开放；15:39:51Z 恢复跳过日志（_inconclusive_attempts=1 停车持续）；admin run 1794496729 转录自报 result=resolved/success=true 与框架实际拒绝执行不对称。；触发 run_id=arbiter-add-session-advanced-search-1794497232（签名 add-session-advanced-search::inconclusive_loop，来源 chain-handoff:escalation-alert）
  - 调查评估：触发信号 inconclusive_loop（spec=add-session-advanced-search）：'add-session-advanced-search' 连续 1 轮验证失败均被裁决归类 env（级二豁免握手首次命中即升级（judge 已裁决全 env），env 断言 20 条、blocked-env 场景 6 个），judge 已裁决全部失败归环境、等待人工豁免或修环境——自动重验已停止。Arbiter 调查判定为框架缺口——修复涉及框架代码或产品面变更，超出处置白名单，记 todo 由自进化统一立项。
  - 建议：['①inconclusive 停车写入时同步把 spec 置为冻结/blocked 态，使 manual_fixed_reverify 前置成立；②choice 执行器放宽前置至「implemented 且 _inconclusive_attempts>0」态并显式清计数；③choice 执行失败时在告警终态与 run 归档转录回写执行失败标注，消除 resolved 表象']
- **[arbiter:add-sess] SAS live 夹具命中层从未绿：种子场景缺运行实例可见性自检**
  - 自进化：问题部分成立 / 建议部分合理 / — 不需要
  - 影响：env 级联修复后 dg/tf 大概率以断言层失败进入 product/test-defect 分类循环；历史上每轮全 env 级联归因把它掩埋在级联签名下无法独立暴露，6 个 web 结果展示场景同被依赖传播遮蔽——同一盲区将持续消耗验证轮次。
  - 证据：fail_history.json 第 2 轮 dg/tf 归 product-bug、verdict_cache.json 各轮指纹无任何 pass 记录（该层从未正向证明）；本 run 探针 done 任务完整 JSON {results:[], degraded:false}（盘面夹具在场、boot 零级联、collector.ts 计分截断 slice(0,max(1,N)) 不可能把非空收零→收集层 in-process 为空）；admin run 1794496338 烟测同观察（results 空、degraded=false）。；触发 run_id=arbiter-add-session-advanced-search-1794497232（签名 add-session-advanced-search::inconclusive_loop，来源 chain-handoff:escalation-alert）
  - 调查评估：触发信号 inconclusive_loop（spec=add-session-advanced-search）：'add-session-advanced-search' 连续 1 轮验证失败均被裁决归类 env（级二豁免握手首次命中即升级（judge 已裁决全 env），env 断言 20 条、blocked-env 场景 6 个），judge 已裁决全部失败归环境、等待人工豁免或修环境——自动重验已停止。Arbiter 调查判定为框架缺口——修复涉及框架代码或产品面变更，超出处置白名单，记 todo 由自进化统一立项。
  - 建议：['①种子场景（sas-live-fixture-sessions-seed）尾追加运行实例 API 级自检：SAS job 查询夹具标记词须返回≥1 结果，失败即 fail-fast 归装配/env；②验证引擎在 seed 场景后注入 persistence.list() 计数探针与盘面文件数对账；③judge 归因规则细化：服务激活健康探针不过时才允许 env 归因，激活正常时的断言失败强制进入 product/test-defect 细分，避免整场景级 env 伞遮蔽']
- **[arbiter:add-sess] arbiter 提示词模板占位符未解析（模板漂移静默丢段）**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：arbiter 车道提示词不完整：处置哲学（默认可救/禁项枚举）与可写面说明静默丢失，裁决基座依赖车头残句推断，跨 run 行为不一致风险。
  - 证据：.fenix/logs/fenix-harness.log 15:27:12.163Z WARNING：提示词占位符未解析（模板漂移，注入内容可能静默丢失）: agent=arbiter template=arbiter.md leftover=['{disposition_mode_section}', '{writable_surface_note}']——本 run 提示词确缺处置模式段与可写面注记两段。；触发 run_id=arbiter-add-session-advanced-search-1794497232（签名 add-session-advanced-search::inconclusive_loop，来源 chain-handoff:escalation-alert）
  - 调查评估：触发信号 inconclusive_loop（spec=add-session-advanced-search）：'add-session-advanced-search' 连续 1 轮验证失败均被裁决归类 env（级二豁免握手首次命中即升级（judge 已裁决全 env），env 断言 20 条、blocked-env 场景 6 个），judge 已裁决全部失败归环境、等待人工豁免或修环境——自动重验已停止。Arbiter 调查判定为框架缺口——修复涉及框架代码或产品面变更，超出处置白名单，记 todo 由自进化统一立项。
  - 建议：['①修 arbiter.md 模板渲染管道：为两占位符补默认值或条件注入；②渲染侧对未解析占位符 fail-fast（派发前校验 leftover 为空）']

## 2026-11-13
### 可改进
- **[arbiter:add-sess] impl修复申报缺真机效果探针（单测绿与真机无效并存白烧整轮重跑预算）**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：接受 · 删除：是
  - 影响：凡 bug-found→修复→重验循环中出现「单测绿但真机无效」的修复申报，即白烧一整轮 impl+合入+全量重验的算力与墙钟，并直接消耗 judge 重跑预算推向上限冻结（本案 rerun 6/5 的直接推手之一）；无诊断日志时归因还需额外黑盒探针轮。
  - 证据：impl-result.json 申报 tsc 零错+vitest 120/120+产物核验 ctx.get 在场（16:54Z）→ e37d005 合入 → 部署 lib 17:12Z 重建并被新实例加载（symlink+ps 取证）→ 17:13:02Z report.json 与 T2 探针 job-mwdteer6-7 双源实证 title 全空/排序退化，修复机制真机无效。tests/host.test.ts 桩按 get 陷阱形态镜像（impl 自述），结构上无法覆盖「服务在真机不可达」类失效。；触发 run_id=arbiter-add-session-advanced-search-1794503583（签名 add-session-advanced-search::judge_rerun_cap，来源 chain-handoff:escalation-alert）
  - 调查评估：触发信号 judge_rerun_cap（spec=add-session-advanced-search）：'add-session-advanced-search' judge 重跑超上限（6/5 轮），已冻结等待人工裁决。Arbiter 调查判定为框架缺口——修复涉及框架代码或产品面变更，超出处置白名单，记 todo 由自进化统一立项。
  - 建议：①修复申报自检必含被修场景的最小真机探针复跑，修复前后失败指纹须发生变化方可申报完成；②judge bug-found 派修复时随单附失败指纹，收批先比对指纹是否变化再全量重跑；③与已记 todo 491（免重执行）组合可把无效修复环代价压到一轮以内。
- **[arbiter:add-sess] judge重跑计数把infra中断轮计入预算（被杀死的实派也占上限）**
  - 自进化：问题部分成立 / 建议部分合理 / — 不需要
  - 影响：infra 抖动（进程被杀等）不产出任何判定信息却消耗重跑预算；环境不稳时上限被 infra 噪声提前击穿，冻结早于真实收敛进度，误导人工裁决对循环病态程度的判断（与已记 todo 496「计数口径含未实派判定」同族的新子形态）。
  - 证据：15:50:00Z 重置后窗口内归档实派仅 5 次（16:06/16:18/16:40/17:01[Exit 143 SIGTERM]/17:12Z，archive mtimes+转录尾行），17:13:02Z 冻结时 _judge_rerun_count=6——计数比窗口内实派数至少多 1，多计来源与被杀 round-11（1794502522）及其补派相关（算术互证：fenix-harness.log L14280 重置记录+archive mtimes+STATE 计数；精确 bump 点需 judge_gate.py 计数面复核，上轮 arbiter 已引 :443 bump-then-check）。；触发 run_id=arbiter-add-session-advanced-search-1794503583（签名 add-session-advanced-search::judge_rerun_cap，来源 chain-handoff:escalation-alert）
  - 调查评估：触发信号 judge_rerun_cap（spec=add-session-advanced-search）：'add-session-advanced-search' judge 重跑超上限（6/5 轮），已冻结等待人工裁决。Arbiter 调查判定为框架缺口——修复涉及框架代码或产品面变更，超出处置白名单，记 todo 由自进化统一立项。
  - 建议：计数器区分「产出判定的实派」与「中断/跳过实派」，后者不计入重跑上限；或中断轮随补派合并计数；冻结告警附双口径（判定数/实派数，_judge_real_dispatches 已在盘）。
- **[arbiter:add-sess] verify-web-bridge 壳层首启引导 ack 预注入**
  - 自进化：问题部分成立 / 建议部分合理 / — 不需要
  - 影响：本 spec 及一切以 web 真机为验收面的后续 spec：每轮验证引擎新上下文确定性复现首启引导 → 入口场景 env fail + 依赖传播整面 blocked（本轮 7/22），验证指纹与逐轮失败面被环境噪声污染、verify/judge 轮次空烧；该面无法以单测或 mock 替代（spec 铁律禁 mock 交付物），不修则此类 spec 的 web 验收永不收敛。
  - 证据：本轮终裁报告（verification-report.md@2026-11-13T01:50:33Z）断言级豁免清单：sas-web-entry-injection env fail 归因「官方壳层首启引导 Dialog 拦截点击，ack 为浏览器会话侧 cookie，每次握手新铸，引擎新上下文每轮复现引导属确定性环境态，持久修复在 harness 层预注 ack」；fail_history.json 轮 3/4/5 web 面 7 场景同面受阻（entry-injection fail + 6 场景依赖传播 blocked）；judge r9→r10 场景层关闭步已被证伪并在场景注记终局裁定「不以硬编码关闭步制造假失败，遮罩拦截显性失败交裁决处置」；.fenix/verify-web-bridge.sh:12「profile 跨 prepare/serve 持久存续」前提对验证引擎新开浏览器上下文不成立。；触发 run_id=arbiter-add-session-advanced-search-1794534633（签名 add-session-advanced-search::verify_repeat_failure，来源 chain-handoff:verify-repeat-failure）
  - 调查评估：触发信号 verify_repeat_failure（spec=add-session-advanced-search）：'add-session-advanced-search' 连续 2 轮同失败签名（早期介入路由），Arbiter 早期调查介入。Arbiter 调查判定为框架缺口——修复涉及框架代码或产品面变更，超出处置白名单，记 todo 由自进化统一立项。
  - 建议：verify-web-bridge prepare 段或 token 交换代理（verify-web-bridge-proxy.py）在铸会话 cookie 的响应中预置壳层首启引导 ack cookie（使引擎全新上下文首跳即带 ack）；或 serve boot 链路以 profile 级持久 ack 落盘；验收标准=引擎全新浏览器上下文直连 GET / 后官方搜索钮不再被 _mask_14mp3_18 遮罩族/引导 Dialog 拦截（playwright 无介入点击可达 searchButton）。

## 2026-11-14

### 浪费
- **单 spec token 预算烧至 99.9%，近满无熔断**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：接受 · 删除：是
  - 影响：add-session-advanced-search（会话高级搜索 SPEC）全程累计消耗 input token 99,914,746，达 100M 预算的 99.9%，输出另计约 125 万；对照同域后继的 optimize-session-advanced-search（优化轮）全流程仅耗 27.2M、judge 实派 2 次，同量级工作的循环空烧差额约 3.7 倍。
  - 证据：STATE.md 该 spec 字段 _tokens_in=99,914,746、_judge_real_dispatches=20、total_duration=38889 秒（我读核实）；告警 a70edecf42b2（token_budget 80% 预算提醒，01:50Z）自述 81.86M/82% 且「本告警不自动冻结 spec」（我读 admin_alerts.json 核实）；对照条目 optimize-session-advanced-search _tokens_in=27,233,689、_judge_real_dispatches=2（同一 STATE.md 核实）；数据摘要第 6 节 6 个离群 run 中 5 个属该 spec 家族（admin 208/104 turns、judge 119 turns 等）。
  - 调查评估：问题源是 add-session-advanced-search 的验证-修复循环（judge 重跑 6/5 触顶三度冻结、impl 修复三轮、20 次 judge 实派）。已核实：99.9M 是 20 次实派判定加多轮重验的合法叠加，但预算治理仅有一档 80% warning（告警明言不自动处置），95% 近满无升级档、无收敛模式，judge_rerun_cap（判定次数硬上限）只封次数不封 token。根因归属系统性缺口：预算面无断路，与 judge 机制缺口相互独立。与存量工作关系：judge 计数口径（d8f7851）、冻结点后移（d787ecc）、infra 轮计入（20ba848）、修复缺真机探针（49f8f80）均已由 11-12/11-13 arbiter 条目立项，token 预算阶梯未被任何既有条目覆盖，属互补不重复。结论：99.9M 已成事实，复发敞口是下一个重型 spec 直接击穿 100M 预算且无任何熔断动作。
  - 建议：token_budget 告警分级化（80% warning、95% major 入处置链）；预算近满后验证自动切收敛模式（只复验失败场景、冻结全量重跑），并把 token 余量与 judge 重跑上限做联合判定。

### 失误
- **推送 refspec 失配第二日再烧 6 次重试，人工改名才收口**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：两个已完成 SPEC（add-dsh-ops-alert-badge、add-session-advanced-search）的发布推送窗口内 6 连败（各 3 次），触发 2 条 major push_failed 信号；add-dsh-ops-alert-badge 从合并入 main 到标记 pushed 滞留 5.1 小时、add-session-advanced-search 滞留 3.4 小时，最终靠人工把本地分支 master 改名 main 才打通。
  - 证据：fenix-harness.log 04:02:10Z/04:32:11Z/05:10:09Z（alert-badge）与 05:10:09Z/05:40:09Z/06:10:10Z（add-session）六条「Pushing main」全败，错误统一为「src refspec main does not match any」；reflog「2026-11-13 14:50:34 +0800: Branch: renamed refs/heads/master to refs/heads/main」（git reflog 核实）；两 spec STATE 于 07:05:01Z 转 pushed，其间无任何引擎「Main push succeeded」日志；推送成功通道旁证：10:40:16Z optimize-session-advanced-search 经引擎「Main push succeeded」。两条 push_failed 告警 61931b5ae41c（alert-badge 推送 3/3 耗尽，05:10Z）与 53087e07ae87（add-session 同因，06:10Z）在 admin store 至今 handled=false（我读核实）。
  - 调查评估：问题源是两个收工 spec 的发布推送步骤，属既有配置债的第二日延续。已核实事实链：origin 远端已在窗口前配置（错误形态已从 11-12 的「无推送目的地」变为「refspec 失配」），但本地分支仍名 master，与引擎硬编码的 git push origin main 结构性必败；06:50:34Z 人工改名后通道即通。收口三步（06:40:52-55Z 三条升级告警批量核销并清 error、06:50Z 改名、07:05:01Z 双 spec 标 pushed）fenix-harness.log 均无操作者留痕，处置者身份未核实。根因归属：一次性配置失误（分支命名 master 与推送 refspec main 失配）叠加框架预检缺位（系统性）。与存量工作关系：根因与预检建议已由 11-12 既有条目「4 个 done spec 续推全败，无远程推送必败循环」立项，本条是其第二日延续与收口核实，不重复立项；但该条目建议的「无 remote/无目标分支预检短路」与「补 pm.push.retry_backoff_seconds 配置」窗口内均未落地（06:10:10Z 仍有配置缺失回退告警）。结论：命名失误已人工修正，框架预检缺口仍在，且收口无留痕、两条告警未核销。
  - 建议：落地 11-12 条目的推送预检（无 remote 或无目标分支时 push=N/A 留痕跳过，不进退避重试）；补齐 retry_backoff_seconds 配置；核销两条 push_failed 告警；推送收口类人工动作在 admin store 补操作者与命令留痕。

### 可改进
- **升级告警等待期每分钟空转扫描约 403 次，无快照必空转**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：3 条升级告警在等待处置的整个生命周期内被裁决自动执行引擎（admin_auto_exec，每 60 秒扫描未核销告警并尝试按推荐自动处置）每分钟重复评估一轮，仅 11-13 一天产生 443 行「推荐不明确，跳过等人工」空转日志（窗口内约 403 行），最长一条（27ab42c2e601）评估 4.5 小时无一次可执行。
  - 证据：fenix-harness.log 11-13 当日「告警 27ab42c2e601 推荐不明确（告警无 choices 快照）」235 行、「告警 b802fddf48c4 推荐不明确（推荐文本对全部选项零正向提及）」168 行、「告警 c7b3568df695」同族 40 行（grep 计数核实，235+168+40=443）；27ab42c2e601（verify_repeat_failure 升级，02:07Z 创建）在 admin store 中无 choices 快照，b802fddf48c4（judge_rerun_cap 冻结升级，03:22Z）与 c7b3568df695（前日同签名冻结升级）分别于 06:40:52Z、00:39:13Z 才核销；核销后即出扫描面（06:40:09 后无新行）。
  - 调查评估：问题源是升级告警的自动执行扫描面。已核实：27ab42c2e601 创建时即无 choices 快照（可选项清单），结构上 100% 必空转；另两条推荐文本无法对齐到唯一选项，同样每轮重评；评估期间无退避、无静默，逐分钟打行。根因两层：创建侧允许无快照/歧义推荐的升级告警入库，扫描侧对连续空转的同一告警无退避机制。与存量工作关系：11-03 既有条目「升级告警条件消失后不核销」是消费闭环的核销侧形态，本条是扫描侧姊妹形态，互补不重复；spec/changes 活跃区无相关立项。结论：空转直接代价小（日志噪声与每分钟空扫），但「无快照告警必空转」是确定性缺陷，够格小改立项。
  - 建议：升级类告警入库强制附 choices 快照（缺快照时创建侧 fail-fast 或自动补推荐）；admin_auto_exec 对同一告警连续 N 次推荐不明确后指数退避（60 秒→15 分钟），并把逐分钟日志收敛为单行状态汇总。

- **API 停滞单日累计约 101 分钟，判定车道墙钟无记账**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：接受 · 删除：是
  - 影响：窗口内 21 个 run 的 API 停滞（单次往返超 60 秒的等待）合计约 6088 秒（约 101 分钟），其中 planner-judge（planner 判定车道）10 个 run 占约 50 分钟，最长单次停滞 332.9 秒；全部 run 最终成功，代价是判定与出题车道墙钟被外因延迟拉长，现有机制只做单 run 分级、无累计视角。
  - 证据：数据摘要第 6 节停滞聚合 21 条合计 6087.6 秒（逐行加总）；归档 run planner-judge-add-session-advanced-search-1794538139-a1 事件间隔回算最大 gap 332.908 秒，与聚合行 max=332.9s 一致（回源核实）；离群 run planner-plan-optimize-session-advanced-search-1794561267-a1 停滞 5 次合计 708.3 秒、最长 266.4 秒；停滞 run 的模型集中在 bigmodel.cn glm-5.3-flash。
  - 调查评估：问题源横跨判定/出题/处置车道，provider 集中于 bigmodel.cn，属上游网关延迟（外因）而非工程缺陷。已核实：停滞全部被编排层吸收（31/31 run 成功、0 超时、0 秒挂），框架已有 evo-api-stall-signal-grading（停滞信号分级机制）做单 run 粒度分级。根因归属：外因主导，缺口在机制面——无车道级日累计阈值告警，run 墙钟预算不区分停滞等待与有效工作。与存量工作关系：10-16 既有条目「上游限流与瞬断风暴」覆盖失败与全局熔断形态，本条覆盖成功 run 内的隐性墙钟税，互补不重复；无既有立项。结论：judge 车道日均 50 分钟的判定延迟会直接拉长验证收敛周期，值得轻量记账机制而非重试改造。
  - 建议：run_metrics 增加车道级日累计停滞汇总与阈值告警（如 planner-judge 日累计超 30 分钟即 info 提示 provider 拥塞）；judge/plan 墙钟预算判定把 stall 时长单列，延长预算时不把外因停滞计入有效工作量；provider 健康面呈现日停滞曲线。

## 2026-11-15

### 浪费
- **晚间 code-fix 链 3 轮零修复轮烧 $4.49 与 23 分钟**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：11-14 晚间 session-advanced-search 的 review 修复链中 3 个 code-fix run（按 code-review 车道产出的发现台账分批自动修复的车道）处理 10 条目全部 fixed=0，合计 $4.49、1375 秒（约 23 分钟）纯再处置文书；窗口 code-fix 车道总花费 $26.56 的 17% 花在零修复轮。
  - 证据：run 指标（fenix-harness.log run_metrics）：code-fix-1794655449（零修复轮 1，653 秒/$2.06，4 条全 skipped：false_positive×2+needs_human×2，收尾自述「审查基线过时——searchView.tsx 已在 11-14 独立页转向中被删除」）；code-fix-1794656104（零修复轮 2，293 秒/$0.85，4 条为上轮已处置条目的 carry-over 复核）；code-fix-1794656417（零修复轮 3，429 秒/$1.58，2 条全 skipped）。
  - 调查评估：问题源是 session-advanced-search 的 code-review 台账修复链。已核实：误报主因是审查基线滞后——台账条目指向 searchView.tsx、jump.ts 等已被同日架构转向（f1e345e 入口按钮回归、b56e373 独立搜索页）删除的文件，fix 轮只能逐条复核后判 false_positive（误报并加防复发标记）；-6104 的派发与 -5449 收尾回归失败（fenix-harness.log 11:35:04Z「回归完成: status=parse_error, total=0」）的因果关系未定——-6104 于 11:34:44Z 起跑、早于该回归完成时刻，多假说并存（并行批派发 vs 上游 parse_error 重喂），不下单因结论。根因归属：机制缺「派 fix 前基线新鲜度预检」（条目指向文件是否仍存在）叠加 infra 类回归失败同样进入批驱动。与存量工作关系：与 11-13 既有条目「judge重跑计数把infra中断轮计入预算」（todo 20ba848）同族（infra 噪声驱动车道空转）但形态不同（fix 批 vs judge 判定），互补不重复；spec/changes 活跃区与归档均无相关立项。结论：复发敞口为每轮架构转向后的存量台账重演 2-3 轮零修复，按本次实测单价约 $1.5-2.1/轮。
  - 建议：code-fix 派发前对台账条目做基线预检：指向文件已删除/改名的条目直接预判 false_positive 不再派轮；回归 parse_error 或 total=0 归 infra 类，不触发批重试，并留存回归输出工件供取证。

### 失误
- **合并门「零修复拒合回」丢弃 2 个 ignore 标记提交**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：接受 · 删除：是
  - 影响：两个 worktree 提交（979f47f、00162a0，均为源码内 fenix-ignore 误报标记注释，作用是防止同一误报在下一轮 review 复发再烧一轮 fix）因「fixed=0 拒合回」（框架对零有效修复批次拒绝把 worktree 分支合回主树的闸门动作）被丢弃，其中 dd1ac41dd886（composer 无日期输入的误报标记）已核实不在 main——本轮 -5449 烧 $2.06 处置的恰是同类误报复发，标记丢失即复发敞口自我再生；且 run 终态记 success 与产物实际丢失直接矛盾。
  - 证据：fenix-harness.log 11:40:04Z「code-fix 第 3 批零有效修复（fixed=0, commits=1, ignored=2），拒合回」与 11:47:34Z「第 1 批零有效修复（fixed=0, commits=1, ignored=1），拒合回」，两条 worktree 随后 success=False 清理（11:47:34Z 注册 legacy、12:26:47Z stale 清理）；git log --all 无 979f47f/00162a0；main 的 page.ts 仅有 6c97dc4a0f16 一个标记、无 dd1ac41dd886（grep 核实）；而 code-fix-1794656417 的 run_metrics terminal=success，其收尾自述「收尾状态：工作区干净（commit 00162a0 已落）」。
  - 调查评估：问题源是 session-advanced-search 修复链的合并门。已核实事实链：拒合回判定只读批报告的 fixed 计数，无视自己同时报出的 commits=1——被弃的恰是纯标记型提交；fixer 在 worktree 内提交后自认「已落」，runner 记 success，合并门弃件，三层对产物去向的认知互不一致。根因归属：系统性缺口（合并门语义不含「仅含标记」的提交形态），非一次性失误。与存量工作关系：知识域 maintree-stray-wip 的 stray-wip-disposal 能力页规定了 fenix-ignore 标记的收编用法但未覆盖「标记提交被拒合回丢弃」形态；11-03「升级告警条件消失后不核销」属告警域不同面，均互补。结论：两处标记须重新落盘，合并门需把「commits>0 且 ignored>0」视为可合文档型提交。
  - 建议：合并门放行仅含 fenix-ignore 标记的提交（commits>0、fixed=0、ignored>0 → 可合）；拒合回发生时升级告警 MUST 附被弃 commit id 供人工捞回；run 终态区分「产物已合并/产物已弃」而非一律 success。

### 可改进
- **回归白名单漏收两个被修插件，63 条修复零插件面验证入主树**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：接受 · 删除：是
  - 影响：11-14 18:55 至 11-15 01:20 合并入 main 的 63 条 fixed 项（38+21+1+3，触面为 fenix-dsh-session-advanced-search 与 fenix-dsh-session-grouper 两个 TS 插件）自合并起无任何一次 tsc/vitest 验证——fix worktree 内因无 node_modules 按契约跳过，链收尾回归（每批固定 182 项、约 7 秒）只跑 cc-import + dashboard-bridge；未验证敞口已持续 7 小时以上。
  - 证据：.fenix/verify.yaml：prepare 段有 2026-11-12 注释扩编的 session-advanced-search install+build，而 regression.cmd（同文件 regression 段）只列 cc-import 与 dashboard-bridge；.fenix/regression/last-run.json 的 cmd 同形态、total=182；三个 fix run 收尾自述「worktree 与主仓均无 node_modules，tsc/vitest 条件跳过」（-2817/-4577/-6417），worktree 创建时 verify_contract「供给完成标记写入失败 node_modules」WARNING 两度出现（10:40:17Z、11:40:17Z）；fenix-harness.log 晚间合并后无任何 vitest/tsc 执行行（grep 核实）。
  - 调查评估：问题源是 2026-11-12 的 verify contract 扩编（admin 为 add-session-advanced-search 环境阻塞把该插件加进装配链）只做了一半：prepare 收编、regression 漏收编，而 session-advanced-search 有现成测试套件（host/view/page/protocol.test，11-13 c0e61af、3f14af9 落库）；session-grouper 同样不在白名单。这也解释了观察到的依赖不对称——dashboard-bridge 每被回归 pnpm install 而 SAS 目录始终无 node_modules。已核实：唯获得真实验证的是 auth 纯 JS 插件（夜批自述 node --test 19/19 全过）。根因归属：新插件收编 checklist 不对称的系统性缺口，非代码错误。与存量工作关系：11-13 既有条目「impl修复申报缺真机效果探针」（todo 49f8f80）讲修复申报侧验证缺位，本条是链级回归白名单缺位，互补不重复；知识域无 verify contract 收编能力页。结论：每条 TS 修复的验证都被无限期推迟到下一轮 review 或人工，确定性敞口，够格小改立项。
  - 建议：regression.cmd 补 fenix-dsh-session-advanced-search（及 session-grouper 如含测试）的 install+vitest（--frozen-lockfile --prefer-offline 先例已在）；或改为按插件目录动态发现全部 vitest 套件；SPEC 收尾 checklist 增「回归白名单注册」项。

- **收官 review 52% 轮次纯文本输出，102 轮仅产出 3 条发现**
  - 自进化：问题部分成立 / 建议部分合理 / — 不需要
  - 影响：code-review-1794675835（11-15 01:16 收官 review，102 轮/$3.71/749 秒）中 53 轮（52.0%）为无工具调用的纯文本轮——报告被拆成 50+ 次 API 往返输出；无失败，属每个收官 review 都会重演的过程税。
  - 证据：数据摘要第 6 节离群行（text_turns=53/102，占比 52.0%，触发阈值 turns>100 且占比>50%）与 fenix-harness.log context metrics（turns=102 tools=34 text_turns=53）双源一致；同链后继 code-fix-1794676585 收尾「3 items handled (fixed 3 / skipped 0)」。
  - 调查评估：问题源是 code-review 车道的报告产出形态。已核实：占比数字双源一致；该 review 运行在晚间修复链清场之后，发现数少（3 条）属合理，离群点在输出形态而非产出质量——长报告按段落拆成大量纯文本轮，每轮一次完整 API 往返。根因归属：输出纪律缺口（提示词未把收尾报告约束为结构化少轮输出）。与存量工作关系：run_metrics 离群扫描（turns 占比阈值）已存在并捞出该 run，缺的是消费端动作与生成端约束，无既有条目覆盖 review 输出形态。结论：单次代价小（$3.71 中约半数为文本轮往返），但形态确定性复发，属低成本输出纪律项。
  - 建议：code-review 提示词约束收尾报告为结构化少轮输出（findings 台账 JSON 单轮落盘+受限摘要轮数）；run_metrics 聚合侧对 text_turns 占比离群 run 加提示性标注供复盘消费。

- **散件升级条目悬置 15 小时，指纹入库无自动认领探测**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：接受 · 删除：是
  - 影响：maintree_stray_wip_stale（主树 tracked 未提交改动滞留超 30 分钟宽限的周期盘点告警）第 4 度升级的 4 条告警/处置条目自 11-14 11:04-11:13（本地）创建起至窗口结束全部 handled=false（悬置 15 小时+），而人工已在 18:39 用提交 47fefd9 精确处置了指纹 5 文件——框架对「人工已回应」零感知，下次同文件滞留将按第 5 度条款再次零触碰+升级，悬置逐度累加。
  - 证据：admin_alerts.json 中 6ec454cd3333（stale 信号）/beebaad1f510（处置中过路条目）/a786455543d4（第 4 度升级）/9c2b3b7d7a37（escalation）均 handled=false（读核实）；git show 47fefd9 --stat 含且仅含指纹 5 文件（dashboard-bridge 的 index.ts/panels.tsx/dsh-runtime.d.ts/opsBadge.test.ts/srcContract.test.ts）加同特征 untracked 兄弟（clipboard-fallback 新插件 4 文件）。
  - 调查评估：问题源是 maintree-stray-wip 处置域的升级消费端。已核实：知识域能力页 stray-wip-disposal 第 4 度条款（零触碰+升级转人工，直至人工建 worktree 车道或明示认领主树直改）已蒸馏且本次处置动作本身合规，不算新发现；缺口在协议没有「人工以提交回应」的检测面——指纹文件集全部进入 main 新 commit 是机械可判的认领信号，今日实证框架未能消费（告警文本自述「等待人工提交或 stash 处置」，提交发生却无人核销）。与存量工作关系：11-03「升级告警条件消失后不核销」与本日既有「升级告警空转扫描」条目是告警生命周期通用缺口，本条是该族在本信号上的指纹级专用探测形态，互补不重复。结论：人工主树直改形态未变，第 5 度复发概率高，探测缺位会让每度升级都成为永久挂账。
  - 建议：maintree_stray_wip_stale 升级条目挂指纹文件集清单，周期盘点发现该集合全部已提交入 main 时自动核销并回填 commit 引用，升级文本转为「人工已以提交认领主树直改形态，请确认是否仍需建立 worktree 车道」。

## 2026-11-16

### 浪费
- **周期审查 run 三成 API 往返停滞，7 分钟墙钟空耗**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：周期代码审查 run 有 87% 的墙钟耗在 API 往返停滞上：9 个请求往返中 3 次超 60 秒（占 33%）、合计空等 418.8 秒、单次最长 240.9 秒，全程 481.6 秒；停滞轮不计 token（input_tokens=0），纯等待使本轮审查与其后的 code-fix 修复链顺延约 7 分钟交付。
  - 证据：fenix-harness.log 18427 行「API round-trip stall: 240.9s (round #2 > 120s)」与 18430 行聚合「9 rounds, median 0.5s, p90 137.5s, max 240.9s, stalls>60s=3 (33%)」，provider=bigmodel.cn；数据摘要第 6 节 api-stall 聚合（stalls=3 total=418.8s max=240.9s）同值；run code-review-1794762140（周期代码审查 run，11 turns、$1.39、终态 success）。
  - 调查评估：问题源是周期代码审查车道（非 SPEC 实现车道）。已核实：run 终态 success（归档 code-review-1794762140.jsonl 尾帧 subtype=success），停滞指标来自 agent_runner 的 run_metrics（框架逐 run 延迟聚合）；同窗口另两个 code-fix run 停滞均为 0（latency_stalls=0），属单 run 离群而非窗口常态。归因边界：证据只覆盖停滞形态（往返时长分布、provider 字段标签），不足以裁决网络链路还是模型服务端负载，根因未定。编排层处置仅有 grade=info 记录——admin_infra_breaker.json（基础设施熔断登记）仅注册 spec-review 一类，API 停滞无任何升级或换道通道，停滞全额转嫁为墙钟；历史口径：全量日志 585 条 run_metrics 停滞聚合中 311 条（53%）至少 1 次停滞，该环境特征长期存在但从未进入告警视野。
  - 建议：把停滞观测升级为可消费信号：单轮停滞 >240s 或单 run 停滞合计 >400s 时 grade 升 warning 经 AdminStore.append（admin 告警写入通道）落告警视野，连续多 run 超阈值再评估熔断/换道；先补观测面取证，再谈根因处置。

### 失误
- **cc-import 测试夹具递归删除直指共享 tmp，潜伏 32 天绊倒修复链**
  - 自进化：问题部分成立 / 建议部分合理 / — 不需要
  - 影响：cc-import 测试夹具的清理函数把递归删除目标指向了共享 /tmp：调用方传入临时目录本身时父目录被解析成 /tmp 并递归 rm，并发写入下抛 ENOTEMPTY 使本轮 code-review 修复链多烧 1 轮重试（run code-fix-1794762988：228.7 秒、$0.97）；若并发时序不同可能实删系统临时文件，属危险敞口未遂。
  - 证据：commit ef774a4（11-16 01:19，自述「父目录解析成共享 /tmp 递归 rm……上一轮回归 parse_error 的真实根因」，cc-import 定向验证 53/53 通过）；隐患由 commit 26b41c6（10-14 12:09 测试套件首版）引入；fenix-harness.log 重试轮处置记录同口径「清单外存量测试缺陷」。
  - 调查评估：问题源是 code-review 修复车道（spec=code-review-fix）。已核实：首轮批内 3 笔提交（ef40f81/984ffc4/d21c468，11-16 01:15）只触及 session-grouper、session-advanced-search、auth 三插件，均未碰 cc-import——缺陷为存量而非本轮引入，框架诊断同口径。根因：removeFixtureDb 只按「传 db 文件路径」常态设计，对「传目录本身」形态（host-scan 的 afterAll）无作用域防御，潜伏 32 天直到本轮 code-fix 回归门全量跑套件才暴露——回归门工作正常，代价 1 轮重试，属已被防住的执行层失误。与存量工作关系：spec/archive/2026-10-30-add-cc-import-plugin 已归档收口，无在飞 SPEC 覆盖测试夹具安全面。
  - 建议：两类动作：(1) 同类夹具清理函数一律把删除作用域约束到自建前缀目录（cc-import-* 模式，ef774a4 已成范式）；(2) 防复发敞口：在 code-fix/验证轮套件检查中加静态守卫——递归 rmSync 的目标不得解析到系统共享目录（如 /tmp 根），单 SPEC 量级。

- **release 流水线首版 tar 解包缺 mkdir，首跑即败**
  - 自进化：问题部分成立 / 建议合理 / — 不需要
  - 影响：新增的制品发布流水线首跑即败：tar 管道解包不创建中间目录导致 cd ENOENT，发布可用性延迟 3 分钟、CI 失败 1 次，同窗口内补 1 行 mkdir 闭环，无制品损坏。
  - 证据：两笔 commit 相邻 3 分钟：5125277（11-15 20:58「新增制品发布流水线——tag v* 构建 tsdown 插件并打全插件 zip」）→ 303c106（21:01「打包循环补 mkdir 插件子目录（tar 管道解包不建中间目录致 cd ENOENT）」，.github/workflows/release.yml +1 行）。
  - 调查评估：问题源是发布车道（新流水线首版）。已核实（git show 两笔，diff 仅 +1 行 mkdir）。根因：curl | tar x 管道解包不创建嵌套中间目录是 tar 既定行为，流水线入库前无干跑/冒烟预检——一次性编码疏失，非系统性缺口；同窗口内自愈闭环、未复发，代价可忽略。
  - 建议：release.yml 后续改动入库前先本地干跑解包段验证；鉴于本次代价仅 3 分钟且已闭环，可不立项，留此条为记录。

### 可改进
- **蒸馏重试台账欠账 17 天只提醒无消费，幂等被重启击穿**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：一条蒸馏重试欠账空转 17 天无人消费：10-30 登记的 add-dsh-dashboard-bridge 蒸馏（知识页自动蒸馏任务）至今未重试，dashboard-bridge 能力域知识页整域缺失（spec/knowledge/domains/ 现仅 3 域）；窗口内 5 条欠账提醒 warning 信号全部 handled=false，纯噪音无产出。
  - 证据：fenix-harness.log 11039-11043 行（10-30 三轮校验违规→「放弃产出……登重试台账」）；core/knowledge.py:1446 check_retry_ledger_age（蒸馏重试台账龄期扫描）文档自述「每日至多一条提醒……以 daemon 进程内当日标记（模块属性）承载」；窗口内 5 条提醒中 4 条与 daemon 陈旧自愈（stale_code，持旧代码空闲期自动重启装载新代码）重启一一对应——重启 18:47/19:45/20:40/11-15 16:47 → 提醒约 5 分钟后 18:52/19:50/20:45/16:52（UTC）；todo.md 381 行重试条目仍未勾选。
  - 调查评估：问题源是 knowledge-distill 车道（10-30 归档 add-dsh-dashboard-bridge 的蒸馏）。已核实根因链：三轮失败是蒸馏 agent 反复用 markdown 链接引用 spec/archive/2026-10-30-add-dsh-dashboard-bridge/，而校验器相对 .md 所在目录解析且禁越出 spec/knowledge/ 真相源（core/knowledge.py:333-353）——该引用形态在真相源目录内结构性不可满足，合规形态是页首 sources=git: 注释（现行三域能力页均此形态）；如今归档目录已在库（e5edd76，10-30 20:29 归档入库），按合规形态补蒸馏预计一轮可过。与既有条目对账：todo.md 381 行（10-30 登记）与 11-04 既有回顾条目（458 行：单日 18 次重复发射、指纹累计 25 次）已覆盖「欠账未清、提醒空转」症状，不重复立项；本条新增增量有二——(a) 幂等失效机制核实：设计意图「每日至多一条」的标记存于 daemon 进程内，陈旧自愈重启常态化清零标记，提醒实发率=每重启一条；(b) 队列系统性缺口：knowledge.py:1290 自述「给人看的队列，不进任务门禁」，17 天无任何自动消费或重派通道。
  - 建议：(1) 立即止血：admin 处置轮消费 todo.md 381 行，按 sources=git: 注释形态补蒸馏 dashboard-bridge 域，勾选后 stale 提醒自然停发；(2) 框架小改：幂等标记落盘（state 文件）使「每日一条」跨重启生效；(3) 中期评估：登记超 N 天后由 daemon 自动重派一次蒸馏（有界一次、失败继续登账），把人工队列接上兜底消费者。

## 2026-11-17

### 浪费
- **429 十连退避吃掉周期评审 44% 墙钟**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：周期代码审查 run 的墙钟 44% 烧在零产出的限流等待上：首个候选 bigmodel.cn（上游限流供应商）触发 429（上游速率限制）后，客户端在 181.6 秒内连续 10 次指数退避重试全部失败，token 与工具调用均为 0；换到 deepseek 后才用 226.7 秒产出 14 条审查发现，另叠加 63.3 秒单轮停滞，整 run 408.5 秒、成本 $2.25 全部落在第二尝试，下游 code-fix 修复链随之后移。
  - 证据：fenix-harness.log 19441 行 run_metrics 记 run code-review-1794848697（周期代码审查 run）duration_seconds=408.459、cost_usd=2.251052、latency_stalls=1、latency_max=63.305；首尝试 context metrics（19426 行）duration_s=181.577、turns=1、input_tokens=0、tool_uses_total=0；归档 .fenix/runs/archive/code-review-1794848697.jsonl 头部 10 条 api_retry（客户端内 API 重试事件）均 error_status=429，退避延迟 0.6→38.8 秒合计 177.3 秒；19428 行 provider switched（供应商换道留痕）记「原因=429、attempt 1/2」。同一小时 18:08Z（11-17 02:08 本地，晚于本期聚合快照 4 分钟）每日自省 run review-2026-11-17 的首个 attempt 复现同形态：193.6 秒内 10 次 429 退避合计 189.4 秒、0 token，两次合计 375.2 秒。
  - 调查评估：问题源是周期代码审查车道（非某个 SPEC 实现）。已核实事实链：429 来自 bigmodel.cn，客户端 10 次退避后以 Exit code 1 退出，runner 的车道候选环随后换到 deepseek 并成功——换道机制按 add-maintenance-lane-provider-failover（在飞 SPEC，给六条维护车道接 provider 链 failover）工作正常，300 秒限流冷却也在位（17:07:58Z 日志有 switch-cooldown 记录）。但该 SPEC 的 request.md 明确写着「周/月额度类 429 的 300s 冷却不合理」一项被用户推迟（m00308「4先不动」），且该 SPEC 只改车道换道，不缩短客户端内部 10 次重试的等待——换道发生在 181.6 秒之后，这才是本条的损耗主体。与 11-16 既有条目（todo.md 625 行，code-review-1794762140 纯停滞 418.8 秒）互补：那条是成功尝试内的往返停滞，本条是失败尝试的退避等待，机制不同。429 属配额耗尽还是短时限流，归档无响应体、证据不足，不写单因结论。
  - 建议：先取证再决定是否立项：(1) 从 bigmodel 响应体或控制台核对限流时间窗（若为周/月配额耗尽，冷却时长策略已被用户推迟，本期不要重提）；(2) 排查 Claude Code 客户端 10 次 429 重试是否可经环境变量/配置压缩（可调性未核实）；(3) 若客户端不可调，评估在 runner 侧流式解析 api_retry 事件、首次或第二次 429 即中止并换道（属换道前哨，不改已推迟的冷却时长口径），用一条灰度 run 验证可节省的墙钟。

### 失误
- （当日无）

### 可改进
- **失败尝试的 181.6 秒空耗在指标中不可见**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：待处理 · 删除：是
  - 影响：一次 429 失败的尝试空耗 181.6 秒，但该尝试在 run_metrics 里 latency_rounds=0、latency_max=null，只留一条按实例去重（同实例只报一次）的失明 WARNING；本期数据摘要第 6 节据此只报 63.3 秒停滞，漏掉该 run 实际 244.9 秒空耗中的 74%，最大的浪费不能自动进入回顾与告警视野。
  - 证据：fenix-harness.log 19424 行「run code-review-1794848697: 0 rounds（无 API 往返样本）」与 19425 行 WARNING「延迟观测疑似失明（latency_rounds=0 但 assistant 轮次=1）——事件流缺时间戳/无法配对出 API 往返样本」；同 run 首尝试 run_metrics（19426 行）latency_rounds=0、latency_stalls=0、latency_max=null；数据摘要第 6 节 api-stall 聚合为 stalls=1 total=63.3s。归档 jsonl 中 10 条 api_retry（重试事件）均无 timestamp 字段，仅 retry_delay_ms（计划退避毫秒数）可读。
  - 调查评估：问题源是 run_metrics 对失败 attempt 的观测面。已核实：失败尝试的事件流缺时间戳，延迟观测器无法配对往返样本（日志自述），于是该尝试既不计停滞也不计轮次，只剩 aggregate duration 181.6 秒一个数字；每日摘要的 api-stall 口径只读 latency_* 字段，真实空耗因此被系统性低估。与 11-16 既有条目（todo.md 625 行「周期审查 run 三成 API 往返停滞」建议把停滞升级为可消费信号）互补：那条针对成功尝试内的停滞，本条针对失败尝试整体不可见；本项目 spec/changes 与 /root/fenix-harness 活跃区均无覆盖该观测面的立项。结论：这是从证据源头漏掉浪费的缺口，比单次 181.6 秒更值得先修。
  - 建议：在 run_metrics 增加按 attempt 的明细数组（attempt 序号、provider/model、duration、api_retry 次数与累计退避秒数、终态），失败 attempt 同样落账；或从 api_retry 的 retry_delay_ms 合成失败尝试的空耗指标。把「延迟观测失明」从按实例一次的 WARNING 改为逐 run 计数字段（如 latency_blind_seconds），让每日摘要第 6 节能看见 429 退避空耗。

- **自进化回写 3 分钟落了 8 个单行提交**
  - 自进化：问题部分成立 / 建议部分合理 / — 不需要
  - 影响：同一批自进化标记回写被拆成 8 个只改一行的提交，在 3 分 08 秒内（21:28:45–21:31:53）连续写入 git 历史；当日 9 个同类提交占窗口 19 个提交的 47%，与 ADR-285（todo 标记提交按生产者批末合并的架构裁定）要求的「一批每项目一枚提交」相悖，历史可读性与逐条对账线索被稀释。
  - 证据：git log 窗口内 8 个连续提交（664640f、56d52f6、b35b0ef、de665cf、98fddf9、1cd361f、b4b54b1、f24d0c8），每个 diff 均为 .fenix/todo.md +1/-1，把「处理：待处理」改为「处理：接受」，提交正文为空；同一日 02:48 另有 a623d85 同型提交。ADR-285（/root/fenix-harness/spec/knowledge/adr/ADR-285-todo-marker-commit-producer-scoped-batch-no-file-debounce.md）Decision 明文「批处理消费方在循环内逐条写标记不提交、批末按项目各调一次合并提交」，Consequences 写「接受批的标记提交数从 O(条目数) 降为 O(涉及项目数)」；知识页 todo-marker-commit-on-write.md rev=3 同口径，并要求批末合并提交正文附条目 id 明细。
  - 调查评估：问题源是 todo.md 标记回写的提交粒度。已核实提交与 diff、ADR-285 与知识页规则（规则本身已蒸馏，不算新发现）；未核实生产方——日志 13:20–13:36Z 窗口无进化/接受循环记录，commit 正文也无明细，无法裁决是自动接受循环（auto_accept_pending，按 ADR-285 应 defer 到批末一次提交）还是 dashboard 手动逐条接受（单点路径写后即提交，按设计合规）。若为前者即 evo-evolution-accept-marker-batching（2026-10-27 已归档 SPEC）的规则回归；若为后者则无需改动。与存量关系：本项目 spec/changes 无相关立项，框架侧 ADR-285 已给出应然形态。结论：形态确定、归因待取证，先补生产方可辨识性与批量断言再谈修复。
  - 建议：给提交加生产方标识：批末合并提交按 ADR-285 附「接受条目（N 条）+ id 列表」正文，单点路径在正文标注 source=dashboard-manual；或对接受循环加一条 DEBUG 日志记 batch id 与条目数。补回归测试：一次自动接受 N 条只允许产生 1 枚 todo.md 提交。若取证确认 8 枚来自手动逐条接受，则关闭本条并在知识页补「手动路径可产生连续单行提交」的说明。

## 2026-11-18

### 浪费
- **panels.tsx 同指纹一天 5 轮处置空转，烧约 23 分钟零产出**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：待处理 · 删除：是
  - 影响：同一指纹的 maintree_stray_wip_stale（主树 tracked 未提交改动滞留盘点告警）一天内触发 5 轮 administrator 处置 run，全部零状态变更收场，合计烧掉约 23 分钟 agent 时长并新增 5 个知识回写 commit；处置轮动作面已收敛为「知识页回写+处置记录」二件套，每轮均无新信息产出，且该升级已登记 3 天 14 小时无人认领。
  - 证据：5 个 run 档案（admin-dsh-plugins-1794878615 / 1794886474 / 1794889175 / 1794920391 / 1794922493，即知识页第 5～9 度处置轮）transcript 时间跨度合计 22 分 47 秒，单轮 3 分 28 秒～6 分 11 秒；知识页第 5～9 度回写 commit 8f19b1d / 9f8949d / bb7d2a7 / fc962b5 / ec699da 均落主树（git log 核实）；改动内容指纹 9c72bf8edc2a6b1f（同一次字节级改动集的哈希标记）自第 5 度起零演进（知识页第 9 度回写自述）；数据摘要口径窗口内升级告警 6 条全未处理、超 24 小时提醒 1 条。
  - 调查评估：问题源=dsh-plugins 主树 panels.tsx 的人工策展 WIP（2026-11-17 用户指令两连改：徽标圆形化+上对齐，知识页第 5 度回写载明）。已核实事实：五轮处置轮全部零触碰（未 commit/stash/untrack），动作面按知识页 stray-wip-disposal（主树散件 WIP 处置知识页）第 7 度起条款收敛为「本页回写+处置记录」，改动集字节级零演进——每轮 run 在确认「现场没变、继续等人工」后收工。根因：第 4 度条款（零触碰+转人工）生效后缺等待期频控，周期盘点每轮重检同指纹即重起全量处置 run；人类响应是唯一出口，而升级提请已 5 次发出（11-14 一次、11-17 四次）零响应，超 24 小时提醒机制只催办不封顶。与存量关系：知识页第 6 度回写已发出流程约束升级提请（人工会话强制 worktree 车道，或主树直改提醒 hook，二选一）；「人工以提交回应后框架不核销」的探测缺口已由既有条目（散件升级条目悬置、指纹入库无自动认领探测）覆盖——本条增量是等待期烧耗的实测与频控缺口，互补不重复；spec/changes 活跃区无相关立项。结论：处置行为本身合规（现行口径如此设计），浪费在重复轮次，属系统性频控缺口而非执行失误。
  - 建议：机制侧立项：同指纹首次升级后进入静默期（如 12 小时内同指纹重检只记 info 留痕、不再起全量处置 run，或降频至每日一轮），出口=人类响应或指纹消失；人工侧按知识页第 6 度提请落实二选一（建 worktree 车道或主树直改提醒 hook），断掉告警源。

### 失误
- **chat-polish 0.2.1 选择器缺陷，hero 页错位 8.7 小时**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：chat-polish（会话区布局覆盖插件）0.2.1 发布后，新建会话页（hero 变体）的四条布局规则全部静默失效，卡片回落官方 952px 与 hero 全宽行错位，用户当日报障「对话框忽然缩小、与上面选项对不齐」；从 0.2.1（11-17 11:44 commit）到 0.2.2 热修（同日 20:28 commit）用户可见错位约 8.7 小时（以 commit 时间锚定，实际部署时刻未单独核实），并产生一次热修版本返工。
  - 证据：commit 5b618ee（0.2.1）把哈希类选择器改语义后缀匹配 [class$=（CSS 属性『结尾匹配』选择器）；commit 5d1e1c8（0.2.2）自述根因：「[class$="_root"] 隐含『该类是 class 属性最后一个 token』假设；hero 变体根 class 属性是 "uV2eYG_root uV2eYG_hero"（变体修饰类在后）不满足结尾匹配」，并载明 2026-11-17 用户报障原文与修复方式（[class$= 改 [class*= + :has() 收窄，live DOM 实测 hero 卡 1161px=80% 模式恢复、左右缘 473/1634 全对齐）。
  - 调查评估：问题源=chat-polish 插件的策展型直改迭代（无 SPEC，spec/changes 活跃区与归档区均无该插件立项）。已核实事实：0.2.1 发布前做过「rc.1 构建类普查」，验证了后缀在构建内的唯一性，但没验证 token 顺序——$= 要求目标类是 class 属性最后一个 token，而 hero 变体根恰有修饰类缀后；0.2.1 的验证面未含新建会话页 live 断言，缺陷由用户报障而非发布自检发现。根因归属：一次性执行缺口（发布前验证形态不全），但暴露验证清单未制度化——0.2.2 的验证已明确覆盖「hero 变体 + in-session 裸根」双形态并给出对齐实测数字，说明方法已知、缺的是发布门的强制载体。与存量关系：无在飞 SPEC 或知识页规则覆盖该插件的发布验证面。结论：失误确凿、同日闭环，损失限于半天可见错位与一次热修，制度化验证清单可防复发。
  - 建议：为 chat-polish 的 CSS 覆盖改动固化发布前双形态验证清单（in-session 裸根 + 新建会话 hero 变体，playwright live DOM 断言卡片宽度与左右缘对齐数字），写入该插件 README 或固定流程步骤。

### 可改进
- **repair 车道环境降级 25.7 小时未愈，探针告警 3092 条无频控**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：arbiter/repair 车道（争议裁决与 verifier 打回后的自动修复车道）的环境探针自 11-17 00:18（本地）起持续 unhealthy，至窗口末降级 25.7 小时未恢复；窗口内 8 个 run 全成功、无实际派发被拦（零已发生损失），复发敞口=下一次 verifier 打回或裁决争议时，自动修复/裁决派发将被前置闸拦截，修复循环停摆等人工。伴生浪费：探针每分钟双发 WARNING（agent_runner 与 Fenix Harness 各一条），25.8 小时累计 3092 条（约每小时 120 条），持续污染日志告警面。
  - 证据：告警 c15ad38d3e01（lane_env_unavailable，车道环境不可用探测信号，major 级，created 2026-11-16T16:18:46Z，handled=false，数据摘要口径超 24 小时未处理提醒 25.7 小时）；fenix-harness.log 首条探针 WARNING 2026-11-16T16:18:46Z，至窗口末「车道前置探针 unhealthy」（agent_runner 组件）1544 条 + 「车道前置自检 unhealthy」（Fenix Harness 组件）1548 条（grep 计数）；restart_history.jsonl 显示 11-17T00:48/01:57/02:59Z 三次重启后探针仍 unhealthy（环境随启动进程继承，重启不能自愈）；窗口内 grep 无任何实际派发被拦截事件。
  - 调查评估：问题源=daemon 进程环境配置（非 spec 层）。已核实事实：探针证据字段自述「daemon 进程环境无 ANTHROPIC_BASE_URL/AUTH_TOKEN/API_KEY 路由痕迹（OAuth/CLI 默认档形态本地不可判定）」，四次进程启动（含首检）均未消除，属持续性环境缺口而非瞬时故障。根因归因边界：探针仅凭 fallback=true 判不可用，无法区分「OAuth/CLI 默认档本就不需要这些变量、探针误报」与「路由配置确缺失」两假说，窗口内无实际派发样本可裁决——根因未定、两假说并存，修复方向以人工核对环境为先、不预设结论。与存量关系：告警 recommended_action 自称「无需人工处置……随恢复自动关闭」，但环境不会自愈（三次重启未消除），且该告警仍进了超 24 小时未处理提醒口径——告警生命周期措辞与提醒机制相抵，属次要缺口；spec/changes 活跃区无相关立项。结论：无窗口内实际损失，但降级持续一天以上且以每分钟两条的速度产噪音，值得人工修复加两处小改。
  - 建议：人工按告警指引核对 daemon 启动环境的 provider 路由配置（CLI 安装/PATH、凭据路由）使探针转 healthy；机制侧两小项：探针同因 WARNING 降噪（如每小时至多一条），「随恢复自动关闭」类告警不进超 24 小时未处理提醒口径（或把 recommended_action 改为需人工处置）。

- **顶层散文件零信号覆盖，market.yml 滞留 1.5 天无告警**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：待处理 · 删除：是
  - 影响：market.yml（892 行 playwright aria snapshot 页面快照转储残留，可再生产物）滞留主树根目录至窗口末约 35.6 小时（1.5 天），登记簿已收档但宽限告警与 24 小时升级判定均未触发、连首现提示也没有——根目录散文件目前处于散件信号全盲区；窗口内 6 轮 maintree 盘点处置轮都要旁注它「归 untracked 族管辖」（13 条告警记录提及），复发敞口=今后任何根目录散文件残留同样零告警，只能靠人工巡检发现。
  - 证据：stray_untracked_registry.json（主树 untracked 散件登记簿）中 market.yml 条目 first_seen=2026-11-16T06:24:02Z、escalated_at 与 escalated_signal_at 均为空串（两类升级从未发出）；源码 core/worktree_manager/stray_wip.py 三处核实：:1776 首现归组仅取含「/」的条目（:1761 注释明示「顶层散文件……不在首现面」）、:1386-87 below_threshold=count<5（缺省阈值 5 件）、:1430-38 早退使宽限告警（:1466）与 24 小时/体积升级判定（:1474-84）对 1 件集合不可达；admin_alerts.json 中 market.yml 仅出现在 maintree_stray_wip_stale 处置旁注（13 条），无任何 untracked 族告警落账。
  - 调查评估：问题源=untracked 散件信号族（对主树未跟踪残留的盘点信号）对「根目录散文件 × 少于 5 件」形态的覆盖缺口。已核实：双重无覆盖是设计使然——首现提示（untracked 散件首现一次性 info 提示）按目录归组且源码明示排除顶层散文件，而「走既有阈值流」的顶层散文件在低于 5 件阈值时阈值流本身永不触发；两个机制各自成立、合起来对该形态零覆盖，属单一根因（设计组合盲区），非多假说。与存量关系：低于阈值 untracked 集合「提示一次即静默」的通用缺口已由既有条目族覆盖（.claude/ 先例，10-19 起多次重述且机制修法已给）；本条增量是该族内更深的子形态——顶层散文件连那一次首现提示都拿不到，既有条建议的「首现提示纳入每日自省摘要」修法对它同样无效（提示根本不产生），互补不重复；spec/changes 活跃区无相关立项。结论：机制覆盖缺口，非执行失误；market.yml 本体是生成物类残留，按知识页 stray-wip-disposal 规则 1 的反转条款，其正确归宿恰是 untracked 族三裁决（归档/ignore/删除），现状却够不到该裁决入口。
  - 建议：立项把 untracked 滞留升级判定移出件数阈值门控（低于阈值集合同样计时，超 24 小时发一次升级或轻量提醒；顶层散文件纳入首现面或按根目录单独归组）；个例侧按 untracked 族裁决处置 market.yml（aria 快照残留建议直接删除，或 ignore playwright 快照输出路径）。

## 2026-11-19

### 浪费
- **周期评审 run 连续三日 API 停滞，本窗空等 373 秒**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：周期代码审查 run 的 13 个 API 往返中 4 次超 60 秒停滞（stall，单次往返空等，占 31%），合计空等 373.0 秒、单次最长 122.3 秒，占 run 全长 549.8 秒的 68%；停滞轮零 token 产出，纯墙钟损耗使审查与其后 code-fix（审查发现台账的自动修复批处理）交付顺延约 6 分钟，且这是该车道连续第三个评审日出现 370-420 秒量级停滞。
  - 证据：fenix-harness.log 2026-11-18T17:07:02Z「API round-trip stall: 122.3s (round #6 > 120s)」（grade=info，provider=bigmodel.cn）；run_metrics（框架逐 run 的时长/token/延迟记账行）同日 17:10:21Z 记 code-review-1795021271 latency_stalls=4、latency_stall_total_seconds=373.028、duration_seconds=549.79、terminal=success；同窗对照 code-fix-1795021821 stalls=0/65 轮；数据摘要第 6 节 api-stall 行同值。
  - 调查评估：问题源是周期代码审查车道（非 SPEC 实现车道）。已核实事实：run 终态 success，停滞数字与摘要、日志三方同源。连续序列回源：11-16 code-review-1794762140 停滞合计 418.8 秒（todo.md 11-16 浪费条目）、11-17 code-review-1794935099 合计 402.8 秒（fenix-harness.log 2026-11-17T17:14:29Z 行）加 11-17 另有 429 退避 181.6 秒（不同机制，todo 11-17 已单列）、本窗 373.0 秒——11-16 条目「单 run 离群」的判断已失效，停滞是该车道常态形态，三个评审日全部命中。根因归属：外因（上游供应商延迟），且框架观测面已补齐——车道×日停滞合计加 30 分钟阈值告警（evo-add-lane-stall-daily-budget-accounting）已在本窗摘要生效（「未超 30 分钟阈值」标注），373 秒距 1800 秒阈值余量 4.8 倍，属阈值内损耗而非告警漏报。与存量关系：11-16/11-17 两条既有条目的升级与明细建议已部分落地，本条不重复立项。结论：单窗损失确凿但量级稳定在在位阈值内，无需新机制；停滞与上下文体积的相关形态单列 improvements 取证。
  - 建议：无需新立项；维持车道×日阈值观察。若后续单日停滞合计逼近 1800 秒阈值，走既有告警链路消费即可，不必新增机制。

- **蒸馏重试欠账滚到 20 天，major 升级仍零消费**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：dashboard-bridge 能力域知识页缺位已滚到第 20 天（11-16 回顾时为 17 天，恶化）：窗口内 11-19 00:04 该欠账提醒以 major 级再发一条且无人消费，台账内同因超龄未处理记录已积 27 条——知识真相源现有四个能力域，最大的插件 dashboard-bridge 整域无知识页。
  - 证据：告警 bfe6f39c354e（knowledge_distill_retry_stale，蒸馏重试台账欠账扫描信号，created 2026-11-18T16:04:55Z，handled=false，description 自述「2026-10-30-add-dsh-dashboard-bridge（登记 2026-10-30，欠账 20 天）……升级为 major」）；.fenix/todo.md「## 2026-10-30」节的重试行仍未勾选（本次读取核实）；spec/knowledge/index.md 现列 provider-import、maintree-stray-wip、session-search、plugin-rollout 四域，无 dashboard-bridge。
  - 调查评估：问题源是 knowledge-distill 车道 10-30 归档 spec（2026-10-30-add-dsh-dashboard-bridge，已入 spec/archive）的蒸馏重试。与 11-16 既有条目（todo.md「蒸馏重试台账欠账 17 天只提醒无消费」）对账：根因链（蒸馏 agent 链接越界违规三次→登重试台账→幂等标记存 daemon 进程内被重启击穿→无任何自动消费者）与三项建议（admin 处置轮按 sources=git: 注释形态补蒸馏／幂等标记落盘／超 N 天自动重派一次）均已登记在案，本条不重复立项，只报恶化——欠账 17→20 天、提醒升级 major、且本窗处置记录 0 条（数据摘要第 3 节）说明「立即止血」建议发出 3 天后仍未被执行。结论：既有条目的恶化重述，出口仍在人工响应或 admin 处置轮补蒸馏。
  - 建议：按 11-16 既有条目建议执行：admin 处置轮消费该重试行（按合规形态补蒸馏预计一轮可过，先例即现行四能力页的 sources=git: 页首注释）；框架侧幂等落盘与自动重派提案维持原条目，不重复起草。

### 失误
- （当日无）

### 可改进
- **API 停滞集中大上下文 run，停滞事件缺请求体积字段**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：待处理 · 删除：是
  - 影响：复发敞口：大上下文 run 每个评审日稳定烧 270-420 秒停滞（已连续三日全中），若上游延迟按请求体积放大，随 run 上下文继续增长损耗同步放大；而停滞事件的 input_tokens/cache_read 字段恒为 0，停滞与请求体积的相关形态只能靠 run 级间接指标拼凑，定位不到轮，根因无法取证裁决。
  - 证据：run 级对照（fenix-harness.log run_metrics 三日逐行回源）：code-review 车道平均每轮输入 token（per_turn）3224-4282、停滞率 27-33%（code-review-1794935099 3/11 轮、code-review-1795021271 4/13 轮）；self-review 车道 per_turn 1781、停滞率 9%（review-2026-11-18 3/33 轮，该项按设计不进摘要第 6 节——源码 self_review.py 注释「自省 run 不审视自身」）；code-fix 车道 per_turn 581-764、停滞率 0-1%（code-fix-1795021821 0/65、code-fix-1794935669 1/71）。停滞事件字段：2026-11-18T17:07:02Z api_round_stall 事件 input_tokens=0、cache_read_input_tokens=0。
  - 调查评估：问题源是 agent_runner 的停滞观测面（框架层，非某 SPEC）。已核实：上述数字全部回源 run_metrics 逐行，「停滞轮不计 token」口径（11-16 条目）与本窗事件字段为零一致。归因边界：证据只覆盖「停滞率与 run 上下文体积单调正相关」的形态层，根因多假说并存——上游 prefill 计算随体积放大／服务端负载排队／网络链路，本窗内无 429、无 provider switched（grep 核实），不能裁决；按证据边界规则不预设单因，不建议根因方向修复。与存量关系：evo-add-lane-stall-daily-budget-accounting 已补车道×日合计与 30 分钟阈值（本窗生效）、evo-api-stall-signal-grading 已做停滞分级，两者均不落「单轮停滞×请求体积」明细；11-17 既有条目（失败 attempt 观测失明）讲 attempt 级记账，本条是 stall 轮级体积字段，互补不重复；spec/changes 活跃区 8 个目录均为已完结 spec，无相关立项。结论：观测面最后一个盲点是停滞轮的请求体积，补上即可让既有阈值机制之外多一张裁决根因的底牌，够格小改立项。
  - 建议：小改立项：api_round_stall 事件与 run_metrics 停滞明细补落停滞时刻的请求体积上下文（当轮 per-turn 输入估算或上轮 assistant usage 回填，现字段恒 0 形同虚设）；摘要第 6 节聚合按 per-turn 体积分桶输出停滞率——积累两到三个评审日即可裁决或排除 prefill 放大假说，再决定是否需要换道或上下文裁剪类动作。

- **告警台账 119 条超龄未处理，每日提醒仅覆盖 8 条升级**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：台账积压与提醒呈现差 15 倍：窗口末全量台账超 24 小时未处理记录 119 条，进入每日摘要「超 24 小时未处理提醒」的只有 8 条（升级类）；其中 6 条 push_failed（自动推送连败放弃重试、需人工介入的 major 信号）滞留 7 天从未进过任何提醒口径——「需人工介入」类信号可以无限期滑出视野，真实积压长期不可见。
  - 证据：本次逐条计数 admin_alerts.json（admin 告警/处置台账）：未处理且超 24h 共 119 条，分布为 knowledge_distill_retry_stale 信号 27、maintree_stray_wip_stale 处置 19+信号 6+升级 7、advanced-search/ops-badge 两个已完结 spec 时代的处置记录 32（inconclusive_loop 10、manual-intervention 10、verify_env_blocked 8、orphaned_state 2、token_budget 1、judge_rerun_cap 1）、untracked 族信号 17、push_failed 6、code_fix_night_quiet_window 4、lane_env_unavailable 升级 1；摘要 8 条恰为 escalation（升级人工告警）全集（源码 self_review.py _unhandled_escalation_aging 只扫 ESCALATION kind，「全量台账口径」标签指全台账扫描而非全 kind）；push_failed 6 条（64c6bedd474c 等，created 2026-11-12T12:09Z）所涉 4 个 spec 的交付已核实到达远端——origin/main 含该四 spec 相关提交 54 个。
  - 调查评估：问题源是 admin_alerts 台账生命周期（框架层）。已核实两类堆积形态：(a) 条件已消失不收口——push_failed 6 条所涉 4 个 spec 交付已随 main 推送到达 origin（merge-base 核实 origin/main 含相关提交），advanced-search/ops-badge 时代 32 条处置记录所涉 spec 均已完结（ops-badge 有远端分支 origin/fenix/add-dsh-ops-alert-badge-1794533145、advanced-search 修复 445f039 已落 main），记录仍 handled=false 永久滞留；(b) 按设计永不处置的记录照常逐条累积——untracked info 族「只告警不处置」、每日蒸馏提醒各成一条。框架已有收口先例：evo-add-stray-wip-claim-reconcile（2026-11-16 22:12 三连提交）为 stray 族落地 auto-resolve-claim（人工提交指纹文件后周期盘点自动核销告警），其余族无对应通道。与存量关系：11-16 蒸馏条目只覆盖 119 条中的一族（27 条），11-18 lane_env 条目只谈单条告警的措辞矛盾，台账级收口与提醒 kind 口径未被任何既有条目覆盖，互补不重复；spec/changes 活跃区无相关立项。结论：本窗实际损失为零（推送达成交付、窗口内无新增可执行信号），但结构性敞口确凿，够格小改立项。
  - 建议：复用 auto-resolve-claim 模式立项「告警条件清除自动收口」：对可复核族周期复核核销（push_failed→查交付是否已到达 origin/main、verify_env_blocked→查 verify.yaml prepare 装配现状），核销写 handled 并转 archive；「每日提醒」类同因记录改单条滚动更新（旧条转 archive）；每日摘要提醒行增补「非升级类未处理总数」一列（本窗应为 119 而非 8），并把「全量台账口径」标签改注为「升级类」防误读。

## 2026-11-20

### 浪费
- **蒸馏重试欠账滚到第 21 天，major 提醒三连发零消费**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：dashboard-bridge 能力域知识页缺位滚到第 21 天（昨日回顾时 20 天，恶化）：窗口内该欠账以 major 级再发一条提醒且无人消费，窗口处置记录 0 条（数据摘要第 3 节），11-16 既有条目发出的「立即止血」建议至今 4 天未被执行。
  - 证据：信号 227a48fc84a3（knowledge_distill_retry_stale，蒸馏重试台账欠账扫描信号，created 2026-11-19T16:03Z≈本地 11-20 00:03，handled=false）description 自述「2026-10-30-add-dsh-dashboard-bridge（登记 2026-10-30，欠账 21 天）……升级为 major」；同因前两条 1ac154b60a28（11-17 16:01Z）、bfe6f39c354e（11-18 16:04Z）均 handled=false；.fenix/todo.md 381 行重试条目仍未勾选（本次读取核实）；knowledge-distill-pending.json batches 为空（本次读取核实）即无重试在跑。
  - 调查评估：问题源=knowledge-distill 车道对 10-30 归档 spec（2026-10-30-add-dsh-dashboard-bridge）的蒸馏重试欠账。已核实：欠账 21 天未动、major 提醒连续第 3 天发射、窗口零处置。根因链与三项建议（admin 处置轮按 sources=git: 页首注释形态补蒸馏／幂等标记落盘／超 N 天自动重派）已由 11-16 既有条目完整登记，本条为恶化重述不重复立项，唯一增量是 20→21 天与止血建议挂 4 天零执行。结论：出口仍在人工响应或 admin 处置轮补蒸馏，机制建议维持原条目。
  - 建议：按 11-16 既有条目执行：admin 处置轮消费 todo.md 381 行重试条目（按合规页首注释形态补蒸馏预计一轮可过，现行四能力页即先例）；幂等落盘与自动重派的框架提案不重复起草。

- **周期评审车道停滞第 3 连击，本窗空等 414.5 秒**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：窗口内 2 个 run 终态全成功但过程性空等合计 414.5 秒：评审 run 占 325.3 秒（20 轮 API 往返中 4 次超阈停滞，单次最长 88.3 秒）、修复 run 占 89.2 秒（56 轮中 1 次）；停滞轮零 token 产出，414.5 秒直接计入链路墙钟使交付拉长约 7 分钟。零金额外损失（车道×日合计远在 1800 秒告警阈值内，摘要已标注未超阈）。
  - 证据：run_metrics（框架逐 run 的时长/token/延迟记账行）逐行回源 fenix-harness.log：code-review-1795107799（周期代码评审 run，2026-11-19T17:13:02Z）terminal=success、duration 582.9 秒、latency_stalls=4、latency_stall_total_seconds=325.274、latency_max=88.3；code-fix-1795108382（评审发现的自动修复 run，17:21:58Z）success、535.7 秒、stalls=1、stall_total=89.239。三日连续序列重源：code-review-1794935099 402.8 秒（11-17）、code-review-1795021271 373.0 秒（11-18）、本窗 325.3 秒，provider 均 bigmodel.cn，窗口内无 429、无 provider switched（grep 核实）。
  - 调查评估：问题源=周期代码评审车道（非 SPEC 实现车道）。已核实：停滞为本窗最大过程损耗且量级稳定（325-403 秒带）。归因边界：外因（上游延迟）假说下证据仍只覆盖形态层，多假说并存（上游 prefill 放大／负载排队／网络链路），不裁决。与存量关系：11-19 既有条目已判「停滞为车道常态、无需新机制，阈值观察维持」，并单列可改进立项「停滞事件补请求体积字段」（✓ 待处理）；该立项至今未起草（spec/changes 活跃区 8 目录全为旧终态 spec，无任何新立项），观测盲点仍在。附带数据质量注记：11-16 既有条目所引 418.8 秒经 run_metrics 重源不符（code-review-1794762140 latency_stalls=3 但 stall_total=0.0，字段自相矛盾），该数字标注未核实，连续序列以可回源的 11-17 起算。结论：延续记录，不新增机制。
  - 建议：不新增机制；推进已登记的「api_round_stall 事件与 run_metrics 停滞明细补请求体积字段」小改立项，让后续序列具备根因裁决能力；车道×日 1800 秒阈值观察维持。

- **车道环境降级滚到约 74 小时，探针噪音本窗 2878 条**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：arbiter/repair 车道（争议裁决与 verifier 打回后的自动修复车道）环境探针持续 unhealthy（不健康）滚到约 73.7 小时（昨日回顾时 25.7 小时，恶化）：窗口内无裁决/修复派发故零已发生损失，复发敞口不变——下一次打回或裁决派发即被前置闸拦截、修复循环停摆等人工；伴生日志噪音持续，本窗探针 WARNING 2878 条（约 120 条/小时，与前日速率一致）。
  - 证据：告警 c15ad38d3e01（lane_env_unavailable，车道环境不可用探测信号，major，created 2026-11-16T16:18Z，handled=false，进数据摘要「超 24 小时未处理提醒」口径）；精确窗口（11-18T18:01Z~11-19T18:03Z）grep 计数「unhealthy」2878 条，首条 18:01:11Z、末条 18:02:37Z；restart_history.jsonl 末次重启 11-17T02:59Z 后无重启，环境缺口未随重启自愈（11-18 条目已实证重启不能消除）。
  - 调查评估：问题源=daemon 进程环境配置（非 spec 层）。已核实：降级持续近 3.1 天、噪音速率稳定在 2 条/分钟。根因边界维持 11-18 条目的两假说并存（OAuth/CLI 默认档本不需要路由变量、探针误报 vs 路由配置确缺失），窗口内仍无实际派发样本可裁决，不预设结论。与存量关系：11-18 既有条目已完整登记根因边界、人工核对指引与两项小改（同因 WARNING 降噪、「随恢复自动关闭」告警不进超龄提醒口径），本条为恶化重述不重复立项，增量仅时长 25.7→73.7 小时与噪音累计。结论：出口仍是人工环境核对，小改建议维持原条目。
  - 建议：人工按告警 c15ad38d3e01 指引核对 daemon 启动环境的 provider 路由配置使探针转 healthy；降噪与提醒口径两项小改按 11-18 既有条目，不重复起草。

### 失误
- （当日无）

### 可改进
- **终态归档排水结构性不可达，8 个完结 SPEC 滞留最老 34.8 天**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：全部 8 个已交付完结（STATE 终态 pushed，即交付确认已推送）的 SPEC 滞留 spec/changes 活跃区与 STATE.md，最老目录滞留 34.8 天；日志全量范围（10-14 起）内仅 10-30 发生过两条自动归档，此后 21 天零自动归档；每日滞留盘点 INFO 自 10-30 首条起空转无消费。复发敞口=每个新完结 SPEC 永久入池（项目速率约 1.6 个终态/周），活跃区只增不减、信噪比持续稀释。
  - 证据：fenix-harness.log 2026-11-19T03:11:30Z「每日滞留盘点: 终态未归档 8 个（最老滞留 34.8 天，等待阈值排水）」（R4 每日滞留盘点：24 小时去重、纯信号零动作的每日观测线；11-18T03:08Z 同型一条，首条 2026-10-30T12:29Z）；spec_archive.py auto_archive_check 文档自述「R2 时效归档已移除（remove-aged-spec-archive），终态归档仅由步骤 2 的阈值水位驱动」；core/config.py effective_auto_archive_threshold 默认 50，项目 verify.yaml/config.yaml 无 archive 配置段（grep 零命中）→ 生效阈值 50；终态未归档 8 < 50，排水条件结构性不可达；R3 孤儿目录接管不适用（8 目录在 STATE.md 全有条目）。
  - 调查评估：问题源=spec 归档车道（框架层机制×配置组合，非某 SPEC）。已核实因果链：唯一工作过的排水路径是 R2 时效归档（10-30 日志「时效自动归档(auto)」归档了 add-cc-import-plugin、add-dsh-dashboard-bridge 两例，即 spec/archive 现存仅有的两目录）→ R2 被移除 → 仅剩 R1 数量阈值排水 → 按项目终态产速积到 50 需约半年，R1 永不触发，R4 自述「终态积压滞留属预期形态，等待 R1 排水」的预期前提（排水可达）失效。归因为单一根因（R2 移除后无龄期兜底＋默认阈值远超项目体量），非多假说。与存量对账：10-17 旧条目（todo.md 311 行）只点名过滞留现象、早于 R2 移除且未触机制，11-16~11-19 回顾均未涉及本点，活跃区无相关立项，互补不重复。注：自动归档挂载的蒸馏派发对这 8 个 spec 同样不可达，但蒸馏支持双态源（spec/changes 亦可，现行四能力页有先例），不构成知识页阻断，不计入影响面。结论：够格小改立项。
  - 建议：两级动作：(a) 短期止血=项目 config.yaml 显式设 archive.auto_threshold=1（排水语义为「归档至低于阈值」，=1 可一次排空存量 8 个；0 是禁用不可用），但排空将挂载 8 次蒸馏派发，宜在现存 21 天蒸馏欠账清账后执行；(b) SPEC 提案=终态归档恢复龄期兜底（终态且目录龄超 N 天即归档，或「数量阈值 OR 龄期阈值」双条件），使排水不再依赖积压规模。

## 2026-11-21

### 浪费
- **主树散件第 10 至 14 度再空转 5 轮，重启波放大**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：同一枚主树散件 WIP（主树 tracked 未提交改动的人工策展半成品）的滞留告警在窗口内第 10 至 14 度复发，5 轮 administrator 处置 run（admin 告警的自动处置轮）合计空烧约 17 分钟 agent 时长、新增 5 枚零新信息的知识回写 commit；升级提请累计 10 次零人工响应，最老升级已挂账 6 天 14 小时。
  - 证据：5 个处置 run（admin-dsh-plugins-1795123240、1795127325、1795131003、1795133105、1795135206，对应知识页第 10 至 14 度处置轮）run_metrics（框架逐 run 的时长与延迟记账行）时长分别为 173、180、191、271、202 秒，合计 1017 秒；知识回写 commit 15eddd9、6d8c424、84843c0、5b06f29、fc3a319 经 git show 核实均为 stray-wip-disposal.md 单文件 7 至 9 行追加（本地 11-20 05:22 至 08:42）；告警指纹 9c72bf8edc2a6b1f（同一次字节级改动集的哈希标记）自第 5 度起零演进（知识页第 14 度回写自述），现场 git diff 复核 panels.tsx 34 行改动仍在、主树无任何触碰它的提交。
  - 调查评估：问题源是 dsh-plugins 主树 panels.tsx 的人工策展 WIP 与 maintree_stray_wip_stale（主树 tracked 未提交改动滞留的周期盘点告警）处置链。已核实：本窗 5 轮处置全部零触碰收场（未 commit、stash、untrack），动作面按知识页第 7 度起条款收敛为「本页回写加处置记录」二件套，每轮确认现场没变即收工，纯重复劳动。新核实的放大器：5 个告警的 first_seen（首次目击时刻，知识页载 11-19T20:46 至 11-20T00:09 UTC）中前三个与 daemon 三次重启（20:45:31、21:53:33、22:54:53Z，restart_history.jsonl 核实）逐个相隔约 1 分钟——盘点器的 first_seen 注册表进程内持有（Fenix Harness 源码注释自述「wm 句柄更换即重建」），重启即重置宽限时钟并重发一次性 major 告警，而三次重启正由框架仓 /root/fenix-harness 当晚 20:47 至 22:45Z 的 12 枚 core 修复提交波引发（磁盘代码更新检测行 11-19T20:35Z 核实；首轮重启的逐文件触发源未回源，形态层成立）。根因双层：缺同指纹静默期频控（11-18 既有条目已判）加去重状态不跨重启（本窗新增形态）。与存量关系：11-18「panels.tsx 同指纹一天 5 轮处置空转」条目已登记频控立项建议且至今未起草（spec/changes 活跃区 8 目录全为旧终态 spec，核实无新立项），本条为其恶化延续（第 5 至 9 度之上再加第 10 至 14 度）并补充重启放大器新形态，不重复立项。
  - 建议：推进 11-18 既有频控立项（同指纹首次升级后进静默期，如 12 小时内同指纹重检只记 info 不再起全量处置 run）时一并纳入重启形态：first_seen 或已告警标记跨重启持久化，或重启后同指纹静默窗；人工侧二选一（建 worktree 车道——独立工作树分支让直改离开主树——或主树直改提醒 hook）已提请 10 次零响应，仍是唯一断源出口。

- **评审 run 停滞恶化到 684 秒，占墙钟九成**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：窗口内唯一的周期代码评审 run 的 758 秒墙钟里 684.1 秒烧在 3 次 API 单次往返超 60 秒的停滞（stall）上、占 90%，单次最长 322 秒，为该车道连续第四个评审日停滞且合计较前日翻倍（325.3 到 684.1 秒）；停滞轮零 token 产出，评审与其后 code-fix 修复链顺延约 11 分钟，run 仍成功收尾、成本 2.18 美元。
  - 证据：fenix-harness.log 三行回源：11-20T17:06:18Z「API round-trip stall: 322.0s (round #3 > 120s)」（grade=warning-escalated，provider=bigmodel.cn）、17:12:38Z round #9 296.6 秒、17:13:14Z 汇总行「12 rounds, median 2.5s, p90 273.5s, stalls>60s=3 (25%)」；run_metrics 记 code-review-1795194035 duration_seconds=758.444、latency_stall_total_seconds=684.105、terminal=success、cost_usd=2.18075；数据摘要第 6 节 api-stall 行同值（本日车道仅此 1 run，单 run 分量即车道日合计）。序列回源：11-17 code-review-1794935099 合计 402.8 秒、11-18 code-review-1795021271 373.0 秒、11-19 code-review-1795107799 325.3 秒（fenix-harness.log 与既有条目重源）。
  - 调查评估：问题源是周期代码评审车道。已核实：停滞为成功 run 内的往返空等，数字与摘要、日志三方同源，中位 2.5 秒对 p90 273.5 秒的畸形分布说明空等集中于少数大往返。归因边界：证据只覆盖形态（上游单次往返超长），上游负载排队、prefill 放大、网络链路多假说并存，不裁决单因。与存量关系：该车道停滞序列 11-19 既有条目已判「车道常态、维持车道日阈 1800 秒观察」，本窗 684.1 秒为序列新高但仍在内；11-17 登记的「停滞明细补请求体积字段」小改立项至今未起草（活跃区核实无新立项），观测盲点未补，序列只能停在形态层。结论：恶化重述不新增机制，先补取证面。
  - 建议：起草已登记两日的框架小改立项：api_round_stall 事件与 run_metrics 停滞明细补请求体积与轮次上下文字段，让后续序列具备根因裁决能力；车道日阈 1800 秒观察维持，单日逼近阈值走既有告警链消费。

- **车道环境降级滚到约 98 小时，噪音速率不减**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：arbiter/repair 车道（争议裁决与 verifier 打回后自动修复两条车道）的环境探针持续 unhealthy（不健康）滚到约 97.7 小时（昨日回顾时 73.7 小时，恶化）：窗口内零裁决与修复派发故零已发生损失，复发敞口不变——下一次打回或裁决派发即被前置闸拦截、修复循环停摆等人工；伴生探针 WARNING 本窗 2874 条（每分钟 2 条，与前日速率一致），持续稀释日志告警面。
  - 证据：告警 c15ad38d3e01（lane_env_unavailable，车道环境不可用探测信号，major，created 2026-11-16T16:18Z，handled=false，数据摘要超 24 小时提醒口径「已登记 4 天 1 小时」）；精确窗口（11-19T18:03 至 11-20T18:01Z）grep「unhealthy」计 2874 条（agent_runner 与 Fenix Harness 组件各 1437，首条 18:03:38Z、末条 18:01:51Z），探针每 60 秒一轮持续至窗末；告警证据字段自述根因「daemon 进程环境无 ANTHROPIC_BASE_URL 等路由痕迹（fallback=true 凭据不可判定）」；源码核实存在探针转 healthy 即自动核销的出口（resolve_lane_env_alert）。
  - 调查评估：问题源是 daemon 进程环境配置（非 SPEC 层）。已核实：探针每分钟跑一轮且连续 4 天 unhealthy，「随恢复自动关闭」的出口 4 天未触发；11-18 既有条目的两项小改（同因 WARNING 降噪、此类自愈型告警不进超龄提醒口径）均未落地——本窗噪音速率与超龄提醒口径和前日完全一致可证。根因边界维持两假说并存（OAuth/CLI 默认档本不需要路由变量、探针误报，或路由配置确缺失），窗口内零实际派发样本，不裁决。与存量关系：11-18 与 11-20 两条既有条目已完整登记根因边界与修法，本条为恶化重述（73.7 到 97.7 小时），不重复立项。结论：出口仍是人工环境核对加两处小改。
  - 建议：人工按告警 c15ad38d3e01 指引核对 daemon 启动环境的 provider 路由配置（CLI 安装、PATH、凭据路由）使探针转 healthy；降噪与超龄提醒口径两项小改按 11-18 既有条目执行，本条不再重述。

- **蒸馏重试欠账滚到第 22 天仍零消费**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：dashboard-bridge 能力域知识页缺位滚到第 22 天（昨日回顾时 21 天，恶化）：窗口内该欠账以 major 级第 4 天连续发射提醒且无人消费；它还反向卡住 11-20 既有条目的归档排水止血建议——排空 8 个终态 SPEC 会挂载 8 次蒸馏派发，须待欠账清账，两条修复链互相等待。
  - 证据：信号 db726cfd1bc1（knowledge_distill_retry_stale，蒸馏重试台账欠账扫描信号，created 2026-11-20T16:02Z 即本地 11-21 00:02，handled=false）description 自述「欠账 22 天」；.fenix/todo.md 381 行重试条目（归档 2026-10-30-add-dsh-dashboard-bridge）仍未勾选（本次读取核实）；knowledge-distill-pending.json（在飞蒸馏批次台账）batches 为空，窗口内无重试痕迹。
  - 调查评估：问题源是 knowledge-distill 车道对已归档 SPEC 2026-10-30-add-dsh-dashboard-bridge 的蒸馏重试欠账。已核实：欠账 21 到 22 天、major 提醒连续第 4 天发射、窗口零处置。根因链与三项建议已由 11-16 既有条目完整登记（admin 处置轮按页首注释形态补蒸馏、幂等标记落盘、超 N 天自动重派），蒸馏失败本体的归因维持形态层多假说并存不裁决。与存量关系：11-19、11-20 两条既有条目均为恶化重述先例，本条同一口径，唯一增量是天数推进与「卡住归档排水」耦合的显式化。结论：维持原条目出口，补蒸馏一轮即可断链。
  - 建议：按 11-16 既有条目执行：admin 处置轮消费 todo.md 381 行重试条目补蒸馏（现行四能力页即合规先例，预计一轮可过）；清账后再执行 11-20 归档条目的 config 止血（archive.auto_threshold=1），两项按序推进勿并行。

### 失误
- （当日无）

### 可改进
- **周期盘点去重状态进程内持有，重启波成放大器**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：系统性复发敞口：maintree_stray_wip_stale 与 R4 每日滞留盘点（终态 SPEC 归档积压的每日观测线）两类周期信号的「一次性／每日」去重状态都持有在 daemon 进程内，框架侧代码更新引发的重启会将其重置——本窗实证 maintree 告警 5 连发、R4「每日」线 2.2 小时内 3 连发，均与 3 次重启逐个相邻；框架仓 code-fix 波次化交付（2 小时 12 枚 core 提交）今后每次重演都会再造同等爆发簇。
  - 证据：restart_history.jsonl 三条重启记录（11-19T20:45:31、21:53:33、22:54:53Z，self_triggered=false 即外部代码更新触发）加 fenix-harness.log 检测行「磁盘代码较进程启动时已更新」（20:35Z）；maintree 告警 first_seen 注册时刻 20:46:39、21:54:44、22:56:02Z 与三次重启逐个相隔约 1 分钟（知识页第 10 至 12 度回写载明）；R4 行「每日滞留盘点: 终态未归档 8 个（最老滞留 35.6 天，等待阈值排水）」在 20:50、21:58、23:00Z 三发（fenix-harness.log），而其设计口径为 24 小时去重每日一条（11-20 既有条目引 R4 说明）；Fenix Harness 源码注释自述 first_seen 注册表「进程内持有，wm 句柄更换即重建」。
  - 调查评估：问题源是框架主循环周期信号的去重状态生命周期（/root/fenix-harness 框架层，非本项目 SPEC）。已核实：maintree 盘点挂在主循环 60 秒档（fenixd.py 主循环 recovery_watch 档位），但告警爆发簇与重启一一对应、11-18 全天零重启即全天零告警，相关性成立（因果机制有源码注释佐证；逐时刻重注册规则未完全回源，不展开）。根因归属：设计使然而非执行失误——first_seen 进程内持有是 evo-add-maintree-stray-wip-sweep 的 D5 决策（防跨进程脏状态），代价集中在重启密集期显形。与存量关系：11-18 既有频控立项只覆盖进程内重检，未覆盖重启重置形态，本条是其补充面而非重复；R4 族的「升级告警条件消失后不核销」既有条目亦未涉及重启维度，互补。结论：够格框架层小改立项，且应与 11-18 频控建议合并为一份提案，避免两个入口各改一半。
  - 建议：向框架侧提交合并小改提案：周期盘点类信号（maintree_stray_wip_stale、R4 滞留盘点）的去重标记落盘持久化（first_seen 带日期落盘）或重启后同指纹静默窗（如 2 小时），与 11-18 既有条目的同指纹静默期频控起草为同一份 SPEC 提案。

## 2026-11-22

### 浪费
- **主树散件第 15-21 度七连空转，重启放大器第二波**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：同一枚主树散件 WIP（人工在主树直改未提交的 panels.tsx 策展半成品）的滞留告警本窗第 15 至 21 度复发 7 次，7 轮 administrator 处置 run（告警触发的自动处置轮）合计空烧约 1500 秒（25 分钟）agent 时长、约 6.12 美元、104 个 turn，新增 7 枚零新信息的知识回写 commit；向人类的流程约束升级提请累计已 17 次发出零响应。
  - 证据：7 个处置 run（admin-dsh-plugins-1795202346、1795204747、1795235646、1795239055、1795241968、1795246029、1795250160，对应知识页 stray-wip-disposal 第 15-21 度处置轮）run_metrics（框架逐 run 的时长/token/延迟记账行）时长 335.1/184.6/159.5/201.7/148.5/218.7/251.8 秒、terminal 全 success、成本合计 6.116 美元（fenix-harness.log 逐行核实）；知识回写 commit 3a67179、11fe2b7、01c8968、0430afe、b35630e、3d8c438、a92ed6d（本地 11-21 03:24 至 16:38，git log 核实均为该能力页单文件追加）；现场 git diff 复核 panels.tsx 34 行改动与第 5 度以来字节级同一（仍为 2026-11-17 用户指令两连改），同现场 untracked market.yml（892 行 aria snapshot 转储残留）仍在。
  - 调查评估：问题源是 dsh-plugins 主树 panels.tsx 人工策展 WIP 与 maintree_stray_wip_stale（主树 tracked 未提交改动滞留超 30 分钟宽限的周期盘点告警）处置链。本窗新核实：7 度告警中 6 度与 daemon 重启相邻约 70 秒（restart_history.jsonl 窗内 6 条重启 11-20T18:38:56Z、11-21T03:58/04:55/05:44/06:51/08:00Z，每条前 10-46 分钟均有「磁盘代码较进程启动时已更新」检测行，fenix-harness.log 逐一核实），且 08:00:49Z 末次重启后的 10 小时零重启区间告警完全归零——「重启重置 first_seen 注册表（进程内去重状态）导致重告」的因果从昨日相关性升级为含自然实验的强证据；第 16 度（11-20T19:25:12Z）为唯一非重启对齐例外。重启源头：框架仓 /root/fenix-harness 当日本地 13:48-15:02 的数十枚 code-fix 提交波（git log 核实，3 次 merge 14:04/14:21/15:02）与后 3 次检测行时点吻合，前 2 次检测的更新来源未核实——即框架仓日常 code-fix 交付节奏本身就在对下游项目重放告警爆发簇。根因维持既有双层判定（缺同指纹静默期频控＋去重状态不跨重启），与存量关系：11-18 频控立项与 11-21「去重落盘＋重启静默窗」合并提案均未起草（spec/changes 活跃区 8 目录全为旧终态 spec，核实），处置口径本体已在知识域 stray-wip-disposal 完整蒸馏至第 21 度、不重复立项。结论：恶化延续（度数 14→21、提请 15→17 次），断源出口不变。
  - 建议：人工三选一收口（知识页第 6 度提请内已列）：为该人工会话建 worktree 车道（独立工作树分支让直改离开主树）、明示认领主树直改形态、或豁免该文件集盘点；框架侧把 11-21 既有「盘点去重落盘＋同指纹静默窗」合并提案起草落地——任一落地即断链，否则每个框架 code-fix 日都会重放本簇。

- **评审停滞第 5 连日，单次 443 秒占墙钟 92%**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：窗口内唯一周期代码评审 run 的 479.6 秒墙钟中 443.0 秒烧在单次 API 往返停滞（stall，单次请求往返超 60 秒的空等）上、占 92.4%，为该车道连续第 5 个评审日停滞且单次停滞创序列新高（前高 322.0 秒）；停滞轮零 token 产出，评审与其后 code-fix 修复链顺延约 7.4 分钟，run 仍成功收尾（成本 1.33 美元）。
  - 证据：fenix-harness.log 11-21T17:09:12Z 停滞汇总行「run code-review-1795280473: 5 rounds, median 2.0s, p90 266.8s, max 443.0s, stalls>60s=1 (20%), warning=1」；run_metrics 记该 run duration_seconds=479.588、terminal=success、cost_usd=1.329（与数据摘要第 6 节同值）；序列回源：11-17 402.8 秒、11-18 373.0 秒、11-19 325.3 秒、11-20 684.1 秒（fenix-harness.log 与既有条目重源）。新观测点：该 run 上下文体积为序列最大——context metrics 记 per_turn=9540 输入 token、cache_read=163968，此前评审车道 per_turn 为 3224-4282（11-19 既有条目实测）。
  - 调查评估：问题源是周期代码评审车道（非 SPEC 实现车道）。已核实：停滞数字与日志、摘要三方同源；中位 2.0 秒对单次 443 秒的畸形分布说明空等集中于极少数大往返。归因边界：证据仅覆盖形态层——上游负载排队、prefill 放大（计算量随请求体积放大）、网络链路多假说并存；本窗「per_turn 体积创序列新高」与「单次停滞创序列新高」同窗出现属支持性形态证据但仅 n=1 个停滞事件，不足以裁决单因，不预设修复方向。与存量关系：11-17 登记的「api_round_stall 事件与 run_metrics 停滞明细补请求体积字段」小改立项已挂 4 天未起草（spec/changes 活跃区核实无新立项），11-19 既有条目判「车道常态、维持车道日 1800 秒阈值观察」——本窗 443.0 秒合计仍远低于阈，判定维持。结论：恶化重述（连续第 5 日＋单次新高＋体积新高三增量叠加），不新增机制，先补取证面。
  - 建议：推进已登记 4 天的框架小改立项：api_round_stall 事件与 run_metrics 停滞明细补请求体积与轮次上下文字段，积累两三个评审日即可裁决或排除 prefill 放大假说；车道日 1800 秒阈值观察维持。

- **车道环境降级滚到约 122 小时，噪音 2886 条**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：arbiter/repair 车道（争议裁决与 verifier 打回后自动修复两条车道）的环境探针持续 unhealthy（不健康）滚到约 121.7 小时（昨日回顾时约 97.7 小时，恶化）：窗口内零裁决与修复派发故零已发生损失，复发敞口不变——下一次打回或裁决派发即被前置自检闸拦截、修复循环停摆等人工；伴生探针 WARNING 本窗 2886 条（每分钟约 2 条，速率与前三日一致），持续稀释日志告警面。
  - 证据：告警 c15ad38d3e01（lane_env_unavailable，车道环境不可用探测信号，major，created 2026-11-16T16:18Z，handled=false，本次读 admin_alerts.json 核实，即数据摘要超龄口径「已登记 5 天 1 小时」条目）；精确窗口（11-20T18:00 至 11-21T18:03Z）grep「unhealthy」计 2886 条（首条 18:00:51Z、末条 18:03:26Z 即窗末最后一行日志）；窗口 9 个 run 中无一属裁决/修复车道（7 个 admin 处置轮＋评审＋code-fix，run_metrics 核实），仍无实际派发样本。
  - 调查评估：问题源是 daemon 进程环境配置（非 SPEC 层）。已核实：探针每分钟一轮、连续 5 天 unhealthy，resolve_lane_env_alert（探针转 healthy 即自动核销告警的出口）持续未触发；根因边界维持 11-18 既有条目的两假说并存（OAuth/CLI 默认档本不需路由变量、探针误报，或路由配置确缺失），窗口内零实际派发样本不裁决。与存量关系：11-18、11-20、11-21 三条既有条目已完整登记根因边界与修法（人工环境核对＋同因 WARNING 降噪＋自愈型告警不进超龄提醒口径），本条为第 4 天恶化重述，增量仅时长 97.7→121.7 小时与噪音累计。结论：出口仍是人工环境核对，无新机制。
  - 建议：人工按告警 c15ad38d3e01 指引核对 daemon 启动环境的 provider 路由配置（CLI 安装、PATH、凭据路由）使探针转 healthy；降噪与提醒口径两项小改按 11-18 既有条目执行，本条不再重述。

- **蒸馏欠账滚到第 23 天，major 提醒第 5 连日零消费**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：dashboard-bridge 能力域知识页缺位滚到第 23 天（昨日回顾时 22 天，恶化）：该欠账以 major 级第 5 天连续发射提醒且零消费，并继续反向卡住 11-20 既有条目的归档排水止血（排空 8 个终态 SPEC 会挂载 8 次蒸馏派发，须待欠账清账），两条修复链互相等待的状态持续。
  - 证据：信号 3f8799b92f26（knowledge_distill_retry_stale，蒸馏重试台账欠账扫描信号，created 2026-11-21T16:02Z 即本地 11-22 00:02，handled=false）description 自述「2026-10-30-add-dsh-dashboard-bridge（登记 2026-10-30，欠账 23 天）……升级为 major」；同因前四日信号 1ac154b60a28、bfe6f39c354e、227a48fc84a3、db726cfd1bc1（11-17 至 11-20 每日一条）均 handled=false；todo.md「## 2026-10-30」节重试条目仍未勾选（本次读取核实）；knowledge-distill-pending.json（在飞蒸馏批次台账）batches 为空；spec/knowledge/index.md 仍四域、无 dashboard-bridge（本次读取核实）。
  - 调查评估：问题源是 knowledge-distill 车道对已归档 SPEC 2026-10-30-add-dsh-dashboard-bridge 的蒸馏重试欠账。已核实：23 天未动、major 提醒连续第 5 天发射、窗口零处置。根因链与三项建议已由 11-16 既有条目完整登记（admin 处置轮按 sources=git: 页首注释形态补蒸馏、幂等标记落盘、超 N 天自动重派），蒸馏失败本体的归因维持形态层多假说并存不裁决。与存量关系：11-19、11-20、11-21 三条既有条目均为同口径恶化重述，本条同款，增量仅天数 22→23 与「第 5 连日」。结论：维持原出口——admin 处置轮消费 todo.md 381 行重试条目一轮即可断链。
  - 建议：按 11-16 既有条目执行：admin 处置轮消费 todo.md「## 2026-10-30」节重试条目补蒸馏（现行四能力页即合规先例，预计一轮可过）；清账后再执行归档排水的 config 止血（archive.auto_threshold=1），两项按序推进勿并行。

### 失误
- （当日无）

### 可改进
- **超龄提醒口径仍 13 条，台账实际滞留 97 条**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：复发敞口：每日摘要「超 24 小时未处理提醒」标注「全量台账口径」实际仍只含升级类子集 13 条，而全台账未处理且超 24 小时的记录实测 97 条——8 倍能见度缺口未修，「需人工介入」类信号仍可无限期滑出视野。
  - 证据：本次逐条计数 admin_alerts.json（admin 告警/处置台账，150 条在册）：unhandled 且 created 早于 11-20T18:01Z（窗末前 24 小时）共 97 条，其中 kind=escalation（升级人工告警）恰 13 条与摘要数字吻合，其余 84 条为 signal 54 条＋disposition 30 条（按信号族分布：maintree_stray_wip_stale 大头、蒸馏欠账 26 条、untracked 族、push_failed 等）；admin_alerts_archive.jsonl（告警归档台账）末条记录 created 2026-11-13T04:00Z，此后 9 天零写入。
  - 调查评估：问题源是 admin_alerts 台账生命周期（框架层）。11-19 既有条目「告警台账 119 条超龄未处理，每日提醒仅覆盖 8 条升级」已完整登记两类堆积形态（条件消失不收口、按设计永不处置照常累积）与修法（auto-resolve-claim 自动核销模式复用、提醒行增列、标签改注），本条为其增量重述：三条可核实增量——摘要呈现数 8→13、严格同口径实测 97 条（与摘要差 8 倍，「全量台账口径」标签仍失真，11-19 判定原文有效）、归档台账 11-13 后零写入（收口通道仍停滞；11-15 后有 19 条记录被置 handled 但未走归档台账，去向形态未逐条回源、不作断言）。根因归属与修法不重复论证。结论：11-19 建议至今未落地，继续挂账，够格与归档排水（11-20 条目）合并排期。
  - 建议：按 11-19 既有条目执行「告警条件清除自动收口」立项（push_failed 查交付是否到达 origin/main、verify_env_blocked 查装配现状后核销转 archive）；每日摘要提醒行增补「非升级类未处理总数」一列（本窗应为 97 而非 13）并把「全量台账口径」标签改注「升级类」防误读。

## 2026-11-23

### 浪费
- **主树散件 WIP 第 22-28 度七连空转，重启后必重告**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：同一枚人工主树直改的 panels.tsx 策展半成品（2026-11-17 用户指令两连改，改动自第 5 度起字节级零演进）触发主树滞留告警第 22 至 28 度复发 7 次，7 轮 administrator 处置 run（告警触发的自动处置轮）合计空烧约 1245 秒（20.8 分钟）、5.70 美元，新增 7 枚零新信息的知识回写 commit；向人类的流程约束升级提请累计已 24 次发出零响应（上轮回顾时 17 次，恶化 +7）。
  - 证据：7 个处置 run admin-dsh-plugins-1795291850/1795295955/1795299988/1795302089/1795304189/1795324297/1795328625（分别对应知识页 stray-wip-disposal 第 22-28 度处置轮）的 run_metrics（框架逐 run 时长/成本记账行）时长 192.6/122.4/160.5/170.6/185.6/178.6/234.8 秒、成本合计 5.70 美元（fenix-harness.log 逐行核实）；知识回写 commit dbbd963→9ec86c7 七枚（git log 核实均为该能力页单文件追加，git show 9ec86c7 核实第 28 度 diff 仅追加小节加改 sources 注释行）；restart_history.jsonl 窗内 4 条 daemon 重启（11-21T19:35:40/20:44:03/21:51:18Z、11-22T05:48:35Z）后 69-71 秒即重告（22/23/24/28 度告警 first_seen），其余 25/26/27 度为约 35 分钟盘点周期的存活期复发；现场 git diff 复核 panels.tsx 34 行改动与第 5 度（11-17）字节级同一，同现场 untracked market.yml（892 行 aria snapshot 转储残留）仍在。
  - 调查评估：问题源是 dsh-plugins 主树人工策展 WIP 与 maintree_stray_wip_stale（主树 tracked 未提交改动滞留超 30 分钟宽限的周期盘点告警）处置链。已核实：改动零演进、每度回写除度数与时间戳外零增量；重启→重告时序在窗内 4 次重启全部命中（4/4，对齐精度 69-71 秒）。根因归属：框架侧 tracked 流盘点注册表维持内存态、存活期间同指纹亦无静默（约 35 分钟逐轮重告）的双层缺口，机制归因有框架 D5 设计决策注释直接佐证（详见 improvements 对应条目），非处置轮执行失误。与存量关系：处置口径本体已在知识域 stray-wip-disposal 完整蒸馏至第 28 度，不重复立项；框架既有进化 evo-persist-stray-escalation-clock 只落盘了 untracked 流注册表，tracked 流被 D5 决策显式排除。结论：恶化延续（度数 21→28、提请 17→24 次），断源出口不变。
  - 建议：人工三选一收口（知识页第 6 度提请所列）：为该人工会话建 worktree 车道（独立工作树分支让直改离开主树）、明示认领主树直改形态、或豁免该文件集盘点；框架侧按 improvements 条目重开 D5 决策把 tracked 流注册表落盘——任一落地即断链。

- **repair 车道环境持续 unhealthy，告警换手清零滞留时长**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：repair 车道（verifier 打回后自动修复车道）环境探针持续 unhealthy（不健康）贯穿全窗无间歇，精确窗口（11-21T18:08:27 至 11-22T18:06:27Z）计 2873 行 WARNING（每分钟约 2 条），持续稀释日志告警面；窗口内零修复派发故零已发生损失，复发敞口不变——下次打回派发即被前置自检闸拦截、修复循环停摆等人工；且约 131.7 小时的累计滞留时长被告警换手在台账上清零重新计时。
  - 证据：告警 3b3a4abe8b0b（lane_env_unavailable，车道环境不可用探测信号，repair 单因 origin=periodic，created 2026-11-22T03:58:19Z，handled=false，本次读 admin_alerts.json 核实，即数据摘要所列未处理升级）；旧双车道告警 c15ad38d3e01（11-16T16:18Z 创建）于 11-22T03:58:11Z 核销（handled_at 字段核实）——8 秒后新告警重开，滚动滞留时长清零；窗口内 unhealthy 行 2873 条全部单因 repair、零行含 arbiter（裁决车道，fenix-harness.log 计数核实）——arbiter 已恢复（上轮尚双车道均坏），恢复精确时点在日志面未见转换行（未核实）。
  - 调查评估：问题源是 daemon 进程环境配置（非 SPEC 层）。本窗三个增量：①arbiter 车道已转 healthy，证明环境修复路径可行且已部分发生；②repair 剩余单因「回落 harness 默认链凭据不可判定（fallback=true）」持续；③「核销后 8 秒重开」的换手让超龄提醒对这条清零重计，约 131.7 小时累计时长在台账消失——升级类告警的滞留统计被换手机制系统性失真。根因边界维持 11-18 既有条目两假说并存（OAuth/CLI 默认档本不需路由变量、探针误报，或路由配置确缺失），窗口内仍零实际派发样本不裁决。与存量关系：11-18/11-22 既有条目已登记修法（人工环境核对＋同因 WARNING 降噪＋自愈型告警不进超龄口径），本条为增量重述。结论：repair 侧出口仍是人工环境核对，arbiter 侧已闭环一半。
  - 建议：人工对照 arbiter 的修复方式核对 repair 车道凭据路由使探针转 healthy（告警 recommended_action 已列）；同因降噪与「告警换手保留累计时长」两项小改按 11-18 既有条目推进，本条不再展开。

- **蒸馏欠账滚到第 24 天，major 提醒第 6 连日零消费**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：dashboard-bridge 能力域知识页缺位滚到第 24 天（上轮回顾时 23 天，恶化）：该欠账以 major 级第 6 天连续发射提醒且零消费，全台账 79 条超龄未处理记录中 19 条为该族堆积。
  - 证据：信号 19fe74efd5f0（knowledge_distill_retry_stale，蒸馏重试台账欠账扫描信号，created 2026-11-22T16:00Z 即本地 11-23 00:00，handled=false）description 自述「2026-10-30-add-dsh-dashboard-bridge（登记 2026-10-30，欠账 24 天）……升级为 major」；前五日同因信号（含 3f8799b92f26，11-17 起）均 handled=false（台账核实）；spec/knowledge/index.md 仍四域、无 dashboard-bridge（本次读取核实）。
  - 调查评估：问题源是 knowledge-distill 车道（归档 SPEC 知识蒸馏车道）对已归档 SPEC 2026-10-30-add-dsh-dashboard-bridge 的蒸馏重试欠账。已核实：24 天未动、6 连日 major、窗口零处置。根因链与三项建议已由 11-16 既有条目完整登记（admin 处置轮按页首注释形态补蒸馏、幂等标记落盘、超 N 天自动重派），维持不重复立项。结论：出口不变——admin 处置轮消费 todo.md 重试条目一轮即可断链。
  - 建议：按 11-16 既有条目执行：admin 处置轮补蒸馏（现行四能力页即合规先例，预计一轮可过）；清账后再执行归档排水止血（archive.auto_threshold=1），按序勿并行。

- **评审与修复链停滞第 6 连日，两 run 空等 792.5 秒**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：接受 · 删除：是
  - 影响：窗口内周期代码评审 run 的 395.3 秒墙钟中 326.9 秒烧在 3 次 API 停滞（stall，单次请求往返超 60 秒的空等，停滞轮零 token 产出）上、占 82.7%，为该车道连续第 6 个评审日停滞；紧随的台账修复 run 829.5 秒墙钟中 465.6 秒停滞（占 56.1%，3 次），单次最长 202.4 秒为修复链近期单次最大（上轮单次 89.2 秒的 2.3 倍）。两 run 均成功收尾，合计拉长交付约 13 分钟，零金额外损失。
  - 证据：fenix-harness.log 11-22T17:10:34Z 停滞汇总行「run code-review-1795367039: 8 rounds, median 7.6s, max 129.9s, stalls>60s=3 (38%)」与 11-22T17:24:24Z「run code-fix-1795367434: 43 rounds, median 3.8s, max 202.4s, stalls>60s=3 (7%)」（与数据摘要第 6 节同值）；评审停滞序列回源：11-17 402.8→11-18 373.0→11-19 325.3→11-20 684.1→11-21 443.0→本窗 326.9 秒；本窗评审上下文 per_turn=4119（上轮 9540 序列新高后回落）。
  - 调查评估：问题源是周期评审/修复车道的上游 API 往返延迟（非 SPEC 层）。归因边界：证据仅覆盖形态层——上游负载排队、prefill 放大（计算量随请求体积放大）、网络链路多假说并存；本窗 per_turn 回落而停滞合计仍 326.9 秒，削弱「纯体积放大」单因但样本仍少不足以裁决，不预设修复方向。与存量关系：11-17 登记的「api_round_stall 事件与 run_metrics 停滞明细补请求体积字段」小改立项已挂 6 天未起草（spec/changes 活跃区核实无新立项）；车道日 1800 秒阈值判定维持（本窗 326.9 秒远低于阈）。结论：恶化重述（连续第 6 日）＋修复链单次停滞新量级，取证面优先。
  - 建议：推进挂账 6 天的框架小改立项（api_round_stall 事件与 run_metrics 停滞明细补请求体积与轮次上下文字段），积累两个评审日即可裁决或排除 prefill 放大假说；1800 秒车道日阈值观察维持。

### 失误
- （当日无）

### 可改进
- **重启后 70 秒必重告 4/4 命中，tracked 流落盘应重开 D5 决策**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：接受 · 删除：是
  - 影响：复发敞口：daemon 每次重启后约 70 秒必对同一枚已告警过的 tracked 散件重告（本窗 4 次重启全中），单次代价约 3 分钟 administrator run（实测 122-235 秒、约 0.8 美元）加一枚零新信息 commit；框架仓每日 code-fix 交付节奏持续提供重启源，敞口每日兑现（连续两窗 14 次处置 run、合计约 11.8 美元）。
  - 证据：restart_history.jsonl 窗内 4 条重启与 maintree_stray_wip_stale 告警 first_seen（散件首次被本轮盘点发现的时刻戳）逐一相差 69/71/69/69 秒（11-21T19:35:40→19:36:49、20:44:03→20:45:14、21:51:18→21:52:27、11-22T05:48:35→05:49:44Z），命中率 4/4；框架源码 /root/fenix-harness/core/worktree_manager/stray_wip.py 的 D5 设计注释明确「tracked 流维持内存态（重启重置宽限的损失仅时效）」——即 tracked 流被显式排除在 evo-persist-stray-escalation-clock（untracked 注册表落盘进化）之外的决策原文在案。
  - 调查评估：问题源是框架 tracked 流盘点注册表的生命周期设计。已核实三层：①untracked 流注册表已落盘 .fenix 运行时状态区（stray_untracked_registry.json 实存、含 first_seen 跨重启恢复字段），同构先例可直接复用；②tracked 流被 D5 决策显式排除，其理由「损失仅时效」在本项目实证下不成立——重启重置的实际损失是完整处置 run 烧钱加重复升级提请（上轮 7 次 6.12 美元、本窗 7 次 5.70 美元），远不止时效；③存活期间同指纹亦无静默（25/26/27 度以约 35 分钟盘点周期逐轮复发），频控缺失侧与重启侧并存，与上轮双层根因判定一致。与存量关系：11-21 既有条目已提「盘点去重落盘＋同指纹静默窗」合并提案但未识别 D5 决策挡路——本条为存量认知增量：不是提案没人做，而是落盘进化刻意只覆盖 untracked 流，重开 D5 所需的成本反驳证据现已具备。结论：够格起草，证据等级高于上轮。
  - 建议：起草框架进化提案：重开 D5——tracked 流 first_seen 注册表同构落盘 .fenix 运行时状态区（复用 evo-persist-stray-escalation-clock 的字段白名单与恢复路径），并加同指纹静默窗（24 小时内 diff 字节级零演进不重告、仅累计度数）；以本窗 4/4 重启命中与两窗 14 次处置 run 成本实测作立项证据。

- **告警台账超龄 79 条堆积，升级类靠换手永远年轻**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：复发敞口：全台账未处理且超 24 小时的记录实测 79 条（maintree_stray_wip_stale 族 58＋蒸馏欠账 19＋untracked 族 2），每日摘要仅呈现窗口内升级类 3 条——非升级「需人工介入」信号继续滑出视野；对照面：升级类超龄为 0，靠的是逐度新告警与核销重开的「换手」，台账滞留统计因此双向失真。
  - 证据：本次逐条计数 admin_alerts.json（admin 告警/处置台账，150 条在册）：unhandled 且 created 早于 11-21T18:04Z（窗末前 24 小时）共 79 条，其中 kind=escalation（升级人工告警）0 条；窗口内 3 条未处理升级（摘要所列）created 均在窗内；maintree 族 58 条正是「逐度告警各留一条未核销记录」的堆积形态本身；admin_alerts_archive.jsonl（告警归档台账）末条 created 2026-11-13T04:00Z（上轮核实），此后 10 天零写入。
  - 调查评估：问题源是 admin_alerts 台账生命周期（框架层）。11-19/11-22 两条既有条目已登记两类堆积形态（条件消失不核销、按设计永不处置照常累积）与修法（auto-resolve-claim 自动核销模式复用、摘要增列非升级计数、标签改注），蒸馏欠账族信号属「条件已满足但无处置轮消费」一类（19fe74efd5f0 至今 6 连日）。本条两个增量：①总量 97→79 但结构未变（蒸馏族 26→19、maintree 族仍 58 条大头）；②新对照「升级类零超龄 vs 非升级类 79 条」——换手机制（lane_env 核销 8 秒重开、maintree 逐度重开）无意中让升级类永葆年轻，而 maintree 逐度重开同时在制造 signal 侧堆积，同一机制两侧效果相反。结论：11-19 建议继续挂账，够格与归档排水合并排期。
  - 建议：按 11-19 既有条目执行「告警条件清除自动收口」立项（maintree 逐度旧告警随新告警自动核销、push_failed 查交付到达后核销转 archive）；每日摘要提醒行增补「非升级类未处理总数」一列（本窗应为 79）并把「全量台账口径」标签改注「升级类」防误读。

## 2026-11-24

### 浪费
- **车道环境探针每分钟 2 条 WARNING 连刷 7 天**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：接受 · 删除：是
  - 影响：发生了什么：repair 车道（框架对裁决/修复类 agent 的派发车道）环境探针自 11-16 起持续判 unhealthy，框架每分钟打 2 条 WARNING 日志（agent_runner 探针一条 + Fenix Harness 自检一条）从不间断，7.1 天累计 20,350 行，约占当前留存日志 13.4MB 的九成，其中窗口内（11-23）约 2,900 行。窗口内零实际损失——arbiter 台账（裁决派发流水）末条停在 11-13，窗口内 arbiter 回扫候选=0、派发=0、探针拦截=0，无任何派发被拦截；敞口是裁决/修复派发能力已连续 7 天不可用，一旦真需修复派发将被回落冻结闸（凭据不可判定时冻结新派发的闸门）拦截。
  - 证据：我重算两份 fenix-harness.log：探针行 10,175 + 自检行 10,175（首条 2026-11-16T16:18Z，末条 2026-11-23T18:11Z；11-17 起每日约 2,880 行，11-23 当日 1,090+1,090）；升级告警 3b3a4abe8b0b（lane_env_unavailable，repair 车道环境不可用升级，major 级）自 2026-11-22T03:58Z 挂起已 38.1 小时，其前一条同因告警 c15ad38d3e01（11-16 起）在 11-22T03:58 被关闭后 8 秒即重开新条，证明探针无任何恢复迹象；两份日志合计 13.4MB（fenix-harness.log 2.4M + fenix-harness.log.1 11M）。
  - 调查评估：问题源：repair 车道的环境前置探针周期自检。已核实事实：探针判据读 daemon 进程环境变量（ANTHROPIC_BASE_URL/AUTH_TOKEN/API_KEY 路由痕迹），本部署凭据走 CLI 默认档（OAuth/CLI 默认形态，进程环境无这些变量痕迹），探针自述「本地不可判定」因而永远 unhealthy，告警正文承诺的「探针转 healthy 即自动关闭」在本部署形态下永不触发；日志侧无状态边沿去重，同一判定每分钟重打且双组件各打一条。根因（证据链完整可确定归因：7 天同文连续刷屏 + 探针 reason 文本自述判据）：部署形态与探针判据的结构性错配，叠加日志发射无降噪，属系统性缺口而非一次性失误。与存量工作关系：spec/changes 活跃区 8 个 spec 均为 UI/插件类，无覆盖探针判据或日志降噪的 SPEC。结论：窗口内是纯噪音（零拦截、零派发），但台账「超 24 小时未处理」每日提醒重翻的 3 条里就有它，且告警自身写「无需人工处置、随恢复自动关闭」与每日提醒「请核查收口路径」互相矛盾——要么修环境让探针转 healthy，要么让探针认这个部署形态，要么停止逐分钟重判。
  - 建议：三选一收口：①给 daemon 进程补 provider 凭据路由环境变量，让探针可转 healthy（告警随恢复自动关闭）；②探针把「CLI 默认档不可判定」识别为显式终态一次性登记告警，不再逐分钟重判重打；③至少做日志边沿降噪（状态变化才打 WARNING，稳态降为每小时 1 条心跳），并把台账「超 24h 未处理」提醒对自动关闭型告警豁免或降级。

- **蒸馏重试欠账挂 25 天，20 条催办信号零处置**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：发生了什么：knowledge-distill（归档 SPEC 的知识蒸馏）重试欠账自 10-30 登记起挂 25 天未收敛，催办信号 knowledge_distill_retry_stale（蒸馏重试台账欠账超 24h 未重试信号）自 11-14 起每日一条 major、共 20 条全部零处置，成为纯台账噪音；实际后果是 add-dsh-dashboard-bridge（2026-10-30 归档的 dashboard 桥接插件 SPEC）的能力知识页至今缺失，该域规则未进知识真相源。复发敞口：只要欠账在，每天继续 +1 条 major 信号且永不收敛。
  - 证据：我读 admin_alerts.json 核实：signal_type=knowledge_distill_retry_stale 共 20 条、handled 0/20（最早 2026-11-14T20:45Z，之后每日约 16:00Z 一发；窗口内一条 acaf3830fdd5（本轮蒸馏催办信号）于 11-24 00:03 本地发出）；发射侧源码 core/knowledge.py:1872 直接落台账（kind=SIGNAL，不触发 Administrator 唤起，该信号类型也无处置选项注册）；欠账源头是 .fenix/todo.md 381 行未勾跟踪项「knowledge-distill 重试：归档 2026-10-30-add-dsh-dashboard-bridge——校验违规经 3 轮 run 仍未通过」；重试队列 .fenix/knowledge-distill-pending.json 的 batches 为空数组，欠账只剩 todo 台账面在催。
  - 调查评估：问题源：归档 SPEC 的知识蒸馏重试闭环。已核实事实：发射侧有日粒度节流 + 内容指纹（按改动内容哈希）去重，每日至多一条，但该信号类型只进台账、无任何消费端——admin 周期处置轮不因它唤起、无注册处置选项，唯一出路是人工按 recommended_action（重发蒸馏时约束知识页链接范围不得越出知识真相源目录，或人工整理后勾销 todo 重试行）执行，25 天无人做。根因（两侧源码接线缺失可直接核实）：信号发射面与处置面断链的系统性缺口，非一次性失误。与存量工作关系：todo.md 381 行跟踪项在案（此前自省已立项跟踪），spec/changes 活跃区 8 个 spec 均不覆盖此闭环。结论：每日一条 major 噪音且零收敛，要么一次性人工收口欠账，要么给信号接上消费路径，二者缺一噪音不止。
  - 建议：一次性收口欠账：按 recommended_action 用「链接不得越出知识真相源目录」约束重发 add-dsh-dashboard-bridge 蒸馏（此前 3 轮均死于链接越界违规），或人工整理该归档知识页后勾销 todo.md 381 行重试跟踪项；机制侧为 knowledge_distill_retry_stale 注册处置选项（admin 处置轮可消费），或欠账超 N 天未处置时升级为显式人工工单，替代每日台账催办。

### 失误
- （当日无）

### 可改进
- **知识体检待人工 4 项零消费，3 项系检查器误报**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：接受 · 删除：是
  - 影响：发生了什么：knowledge 体检（每日对知识真相源做的自动审计）连续多日报「待人工 4 项、修 0、转写 0」，待人工档（发现后等待人工处置的报告档）没有任何消费路径，其中 3 项已核实是锚点检查器误报（被报悬空的引用目录盘上真实存在）；恒定误报会把未来真发现淹没在噪音里，另一项 179 行超 150 行硬顶的页面正是散件处置循环 28 度回写逐度追加撑出来的，精简动作无人执行。复发敞口：每日体检继续零收敛重报 4 项。
  - 证据：我读 .fenix/knowledge_audit_report.md：待人工明细为 session-advanced-search.md（会话高级搜索能力页）3 条「锚点悬空（代码锚点段引用路径被判盘上不可解析）：fenix-dsh-session-advanced-search/src/client/、src/host/、tests/」+ stray-wip-disposal.md（主树散件处置口径知识页）「超 150 行硬顶（179 行）」；我 ls 核实三个被报悬空的目录盘上均存在；误报根因在 core/knowledge.py 的 check_anchor_references（病灶⑥锚点存活检查，即体检对锚点问题的编号）：判定行为 `elif not (proot / path).is_file()`，用文件存在性校验路径，页面合法的尾斜杠目录级引用必判悬空；体检留痕 commit 每日一发（ca17e08 于 11-24 00:03、fc99e63 于 11-23 00:00、4ab5516 于 11-22 00:02）。
  - 调查评估：问题源：知识体检车道的锚点检查闭环（add-knowledge-anchor-lint-and-prune 归档 SPEC 落地的检查器）。已核实事实：3 条锚点悬空 = 检查器用 is_file() 校验，而能力页「代码锚点」段合法使用目录级引用（目录存在即应视为有效锚点），属检查器语义缺口而非页面错误——证据链完整（引用原文 + 目录实存 + 判定行源码），可确定归因；第 4 项 179>150 行硬顶根因是散件处置循环逐度追加整节约 6 行×28 度，页面自身也已被体检标为增长需精简候选。与存量工作关系：检查器本体已由归档 SPEC add-knowledge-anchor-lint-and-prune 落地，其设计 D2 明确悬空修复需语义判断、不机械自删、进待人工档——但「待人工档」之后没有登记跟踪或消费闭环，发现即终点；spec/changes 活跃区 8 个 spec 均不覆盖。结论：体检在「发现」之后断链，误报项永久滞留劣化信噪比，真需人工的项（页面精简）也无人接，两处均为小改。
  - 建议：①check_anchor_references 对尾斜杠目录 token 增加 is_dir() 放行（目录存在即不报悬空），或页面把目录级引用改写为关键文件清单；②对 stray-wip-disposal.md 做一次结构精简（28 个逐度小节合并为「逐度台账表 + 末度详情」，保溯源不丢信息）；③给体检「待人工」档接消费路径：发现登记 .fenix/todo.md 跟踪项或并入每日自省输入，杜绝恒定噪音。

## 2026-11-25

### 浪费
- **bridge 验证链 11 次 admin 处置后冻结搁浅 8 小时**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：add-bridge-theme-channel 单日验证链吃掉 11 次 admin 处置 run（含 1 件 4.2 倍成本离群件）与 6 次 judge 派发，框架自记累计重新出题成本 $27.87 / 28.9M tokens；终局 09:57Z 冻结转人工后，实现已并入 main、验证报告已入库的 spec 搁浅冻结 8 小时（至窗口末，回顾执行时 STATE 仍 frozen=True），每日 STATE 持续占用一个 blocked 名额。
  - 证据：11 次 admin run 逐一可数（admin_alerts.json 窗口内处置组）：1795505758、1795506514、1795506515、1795509468、1795510561、1795511223、1795511224、1795512062、1795512962、1795514267、1795514268；离群件 admin-add-bridge-theme-channel-1795509468 cost_usd=4.896 对组中位 1.165（4.2 倍）、83 turns 对 21.5、1015 秒对 235 秒（数据摘要第 6 节）；STATE.md _cost_usd=27.868、_tokens_in=28908790（cache 读 27883968），冻结 error 自述「[成本参考] 重新出题成本：累计 $27.87 / 28.9M tokens」。
  - 调查评估：问题源是 add-bridge-theme-channel 的验证链。已核实三种 env 形态逐一现地根治且当日落地：共享隔离 profile 快照断链（prepare 第 4 步退出码 1，根治 5c3f71d 增设清扫步）、账户区冷启动 10 秒竞态（根治 67afce7 预热门）、同批并发重负载争抢（根治=串行重验，仅停留为处置建议未执行），5c3f71d/67afce7 经 git show 核实内容与时间相符。根因归属：前两种是环境存量缺陷的一次性根治支出，属生产性硬化不算浪费；冻结搁浅部分是系统性缺口所致——并发争抢型的机械处置缺标准选项只能冻结等人工（见 improvements 对应条目）。与存量关系：mergeback_wip_overlap（merge-back 撞主树未提交改动的拦截信号）一段耗 1 次 admin run 后由收编 0f995cb 解阻塞，属 maintree-stray-wip 域规则 5 首例应用、已蒸馏不另立；spec/changes 活跃区无验证链处置成本相关立项。结论：11 次处置中 9 次有效收口，冻结搁浅 8 小时是本窗口最大真实浪费，一次人工放行即可收口。
  - 建议：人工对 add-bridge-theme-channel 放行一次串行重验（STATE 写 _verify_parallel_override=1 并解冻，健康轮自复位）或明示豁免 env 归因，解除搁浅；同类冻结的机制预防见 improvements 条目。

- **verify prepare 断链 6 秒级三连发 fail-fast 空转**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：验证契约 prepare（验证前环境装配脚本）同一断链错误以 6 秒间隔三连发 fail-fast（07:48:22/28/34，每轮场景执行数=0），验证链停滞约 10 分钟，并触发 1 条 critical 级 daemon_errors 告警误建议「检查根因并重启 daemon」。
  - 证据：fenix-harness.log 三条同指纹 ERROR（2026-11-24T07:48:22/28/34Z，指纹 75c8c420）+ 告警 cb618206b1e1（同指纹 ≥3 次/10 分钟判 critical，handled=False）；处置 65d5a5a4b880 诊断记录：/root/.fenix-verify 共享隔离 profile 残留断链（fenix-dsh-session-advanced-search bundle 指向已 GC 快照目录），信号里截断的 dsh-atomic-write:214 栈帧仅为 withFileLock 包装层、非真因。
  - 调查评估：问题源是 add-bridge-theme-channel 验证链的环境装配面。已核实根因与根治：快照 GC 后共享 profile 的 bundle 解析断链，admin 当日根治（5c3f71d 给 verify-web-bridge.sh prepare 增设快照断链清扫步 +32 行，git show 核实）；告警的「重启 daemon」建议与真因不符（环境数据问题非进程问题），被 evo-add-daemon-signal-spec-attribution-dedup 去重守卫正确跳过（处置 0e7e77ceb53a result=skipped）。残余缺口两点：prepare 同因失败按 6 秒节奏三连重试、无退避与同因合并；信号仅附截断栈帧，真因需 admin 手动复现才取得。结论：直接损失小（3 个零产出轮 + 1 条误向告警），但重试节奏与信号截断结构性可复发。
  - 建议：verify 链对 prepare 同因失败加退避与同因合并（同指纹第 2 轮起挂起待处置）；信号 evidence 附完整 stderr 尾部，避免每次真因都靠 admin 手动复现。

### 失误
- **冻结落地 0.3 秒后仍派发 admin run，被绞杀留 failed 记录**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：add-bridge-theme-channel 冻结写入 STATE 0.3 秒后，处置链仍派发 admin run admin-add-bridge-theme-channel-1795514268，0.05 秒即被冻结绞杀（duration 0.008 秒、turns=0）；连同冻结前 0.1 秒派发的 1795514267，两个 run 零产出、各落 1 条 result=failed 处置记录，其承接的 warning_stale_triage（连续 warning 需人工甄别信号，theme-initial-inject-current-scheme 连续 2 轮）与 manual-intervention 至今未处置。
  - 证据：毫秒时序（admin_alerts.json + STATE.md updated 字段 + fenix-harness.log 9882-9891 行）：09:57:47.869 派发 1795514267 → 09:57:47.983 冻结写入 → 09:57:48.278 派发 1795514268（冻结之后）→ 48.329/49.590 两 run 被「killed_without_cli_result(source=frozen)」击杀（run_metrics terminal=error）；数据摘要 runs 统计「其他终态: 2」即此两件。
  - 调查评估：问题源是处置链派发面与验证环境阻塞冻结（连续 2 轮 env 阻塞即冻结转人工的既定规则）的时序竞态。已核实：第二件派发发生在冻结落地之后（48.278 > 47.983，毫秒级证据充分），说明派发面缺 frozen 前置闸，非纯不可避竞态；第一件（冻结前 0.1 秒派发）属窄窗竞态难全免。与存量关系：todo 既有「散件 WIP 收编双路径重放空转误报」（10-16 条）覆盖的是 monitor 重放面，本条是派发面 ordering 缺口，互补不重复；spec/changes 无处置链相关立项。结论：直接 token 损失近零，但 failed 处置记录污染告警台账，且冻结语义（转人工等待）与派发动作（继续自动处置）自相矛盾，凡「冻结时有待派发处置」即复发。
  - 建议：派发面加 frozen 前置检查：spec.frozen=True 时不派发新处置 run，待派发条目转挂起队列、冻结解除后续跑；两条 failed 处置记录由人工复核后回写收口。

### 可改进
- **串行重验处置选项未注册，机械可解 env 阻塞升级人工冻结**
  - 自进化：问题部分成立 / 建议部分合理 / — 不需要
  - 影响：复发敞口：并发争抢型 env 阻塞每次都会走满「admin 给出方案→注册表无对应选项→冻结转人工」全程，本次实测代价=add-bridge-theme-channel 冻结搁浅 8 小时 + 每日 blocked 名额占用（$27.87 累计出题成本中的冻结段）。
  - 证据：处置 860d6754a449（11-24 09:26Z）明确建议注册新选项 derate_verify_parallel_reverify（对 spec 写 _verify_parallel_override=N 触发降档重验，健康轮自复位），并指出注册表现仅 revise_scenario_reverify（场景缺陷载荷型）语义不符；STATE.md _verify_parallel_override 至今 null、frozen=True；处置 80153fb49d6f 引用当日蒸馏记忆 dsh-verify-web-coldboot-account-lag 实证「并发窗口型 STATE 写 _verify_parallel_override=1 串行根治（健康轮自复位）」为已验证口径。
  - 调查评估：问题源是 add-bridge-theme-channel 的验证环境阻塞处置面。已核实：09:02-09:36Z 第二轮验证的 env 形态为同批并发重负载（链头场景撞引擎 wait 10 秒硬上限 + 2 个依赖传播场景零执行），admin 已给出调度面处置方案但无选项可挂，09:57Z 冻结先至、根治方案被冻结搁置。根因归属：系统性缺口——裁决选项注册表缺「调度面处置」类目，机械可解的问题被迫升级人工债。与存量关系：与本窗口 mistakes 派发竞态条互补（一个缺选项、一个缺闸），与既有 todo 无重复。结论：选项落地后此类 env 阻塞可在冻结前自动收口，是低框架成本高回报的小进化。
  - 建议：按处置建议把 derate_verify_parallel_reverify 注册进 verify_env_blocked 桶（框架侧进化小改）；当前冻结件由人工执行一次串行重验解冻收口。

- **repair 车道凭据链 3 天不可判定，告警刷屏 8600 行**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：arbiter/repair 车道（裁决/修复派发车道）环境自检持续 unhealthy 3 天（11-21 18:08Z 起），窗口内实证拦截 2 次仲裁派发（09:57:49Z 冻结后零状态变更跳过）；同指纹 WARNING 以每分钟 2 条节奏刷屏约 8622 行零消费，复发敞口=下一次 verifier 打回修复派发将被回落冻结闸拦截、修复循环停摆。
  - 证据：告警 3b3a4abe8b0b（lane_env_unavailable，即车道环境不可用前置自检告警，2026-11-22T03:58Z major，handled=False，自述「随恢复自动关闭、无需人工处置」却挂账 2 天 14 小时+）；fenix-harness.log 首行即 unhealthy 记录（2026-11-21T18:08:27Z），「车道前置探针 unhealthy」4310 行 + 「车道前置自检 unhealthy」4312 行；拦截实证 09:57:49.748/.934（pm_engine.arbiter 组件日志）。
  - 调查评估：问题源是框架 repair/arbiter 回落链环境本身，不涉任何 SPEC。已核实形态：探针判定「repair 回落 harness 默认链凭据不可判定（daemon 进程环境无 ANTHROPIC_BASE_URL/AUTH_TOKEN/API_KEY 路由痕迹，OAuth/CLI 默认档形态本地不可判定）→ fallback=true」，同期其余车道经 bigmodel.cn 正常出勤（35 run 成功 33），仅回落链不可用；条件真实持续存在，自动关闭未触发属判定正确而非核销缺口，与 todo 既有「条件消失后不核销」族方向相反。根因写到形态层、两假说并存：回落链凭据路由配置缺口（真不可用），或 OAuth/CLI 默认档实际可用而探测面只认 env 痕迹（误判）——窗口内无一次实际派发被尝试，证据不足以裁决，不落单因结论。与存量关系：todo.md 与 spec/changes 均无 lane_env 相关条目，首次立项。结论：车道停摆 3 天零修复动作 + 告警面每日约 3000 行纯噪声，够格立项。
  - 建议：先取证裁决双假说：人工或 admin 对 repair/arbiter 回落链做一次试派发并核对凭据配置，按结果修路由（对齐工作车道的 provider 链）或修探针判定（OAuth 默认档可判 healthy）；同时给同指纹探针告警加限频（首报后小时级抑制），止住重复 WARNING 刷屏。

## 2026-11-26

### 浪费
- **车道探针unhealthy日志每分钟2条连刷24小时占窗口WARNING九成半**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：近24小时 fenix-harness.log 被同一句「车道前置自检 unhealthy」WARNING 刷入 2882 条（agent_runner 与 Fenix Harness 两个组件行各 1441 条，精确每 60 秒重打一次，状态零变化仍重述），占窗口 WARNING 总量 3029 条的 95.2%；日志文件累计 5748 条，排查其他 WARNING（仅剩 147 条）的信噪比被系统性压低。
  - 证据：fenix-harness.log 12629-12651 行可见 03:20:49→03:21:49→03:22:49 精确每分钟两条的序列；按窗口 11-24T18:01Z~11-25T18:03Z 逐行统计得 agent_runner 1441 条、Fenix Harness 1441 条；同一 unhealthy 状态在 admin_alerts 台账侧是单发的（窗口内仅 1 条升级告警），说明「单发」设计只约束了台账未约束日志层。
  - 调查评估：问题源是 arbiter/repair 裁决车道前置健康探针（lane_env_unavailable 信号的产生源，Fenix Harness 框架 core/agent_runner/lane_preflight.py，2026-11-09 秒挂事故防线）持续 unhealthy 的背景噪音面。已核实：探针每分钟重探一次并在结论不变时照打两组件 WARNING，无状态去重或 TTL 节流；台账层 append_if_absent 单发正常，唯日志层无同款纪律。根因是环境不自愈（见 improvements 同因条目）叠加日志层无节流的设计缺口。与存量工作关系：属 Fenix Harness 框架域（lane_preflight R2），本仓 spec/changes 活跃区与归档均无覆盖此噪音面的立项。结论：监控自身成了日志主要占用者，值得框架侧小改。
  - 建议：框架侧给车道探针 unhealthy 日志加状态去重：结论与原因文本均未变化时不重打（或 30 分钟 TTL 节流一次），状态翻转或原因变化立即打印。

- **蒸馏重试欠账推进至27天仍零处置（既有条目恶化重述）**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：蒸馏重试欠账 26 天推进到 27 天仍无人消费：2026-10-30 登记的归档 spec（2026-10-30-add-dsh-dashboard-bridge）知识页蒸馏一直未重试，dashboard-bridge 能力域知识页至今缺失，窗口内 major 级欠账提醒再发 1 条且未处置，纯告警噪音零产出。
  - 证据：告警（knowledge_distill_retry_stale，蒸馏重试台账欠账超 24 小时扫描信号）evidence 自述「stale_entries=2026-10-30-add-dsh-dashboard-bridge（登记 2026-10-30，欠账 27 天）」handled=false；.fenix/todo.md「## 2026-10-30」节重试条目仍未勾选（本次读取核实）；knowledge-distill-pending.json（在飞蒸馏批次台账）batches 为空即无重试在跑；spec/knowledge/index.md 现六域无 dashboard-bridge（本次读取核实）。
  - 调查评估：问题源是 knowledge-distill 车道（归档 SPEC 知识页自动蒸馏）对 10-30 归档件的重试欠账。与存量对账：todo.md 已有 11-16/11-19/11-20/11-21/11-22 同因条目链，根因链与三项建议（admin 处置轮按 sources=git: 页首注释形态补蒸馏、幂等标记落盘、超 N 天自动重派）已完整登记，本条为（恶化）重述不重复立项，增量仅 26→27 天与「窗口处置记录 0 条」（数据摘要第 3 节）——止血建议挂多日零执行。结论：出口不变，一轮补蒸馏即可断链。
  - 建议：admin 处置轮消费 todo.md 该重试条目补蒸馏一轮（现行六能力页即合规形态先例，预计一轮可过）断链，机制类建议维持既有条目不另立项。

### 失误
- **9条升级告警被无留痕批量闭环，闭环主体与依据在台账日志双缺**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：一次批量闭环把 9 条 escalation（升级人工告警）同秒置为已处理，但台账条目无任何主体留痕（handled_by、admin_run_id、resolve_note、close_cause 四字段全缺）、daemon 日志同时刻零动作记录——事后无法追认这批闭环的执行者与依据；其中车道环境告警被闭环 9 秒后同因重发新件，恰好暴露「闭环动作未解决状态」的矛盾。
  - 证据：admin_alerts.json 条目 3b3a4abe8b0b（lane_env_unavailable 升级告警，created 2026-11-22T03:58:19Z）handled_at=2026-11-25T03:23:40.938248 且 handled=true，但无 handled_by/admin_run_id/resolve_note/close_cause 字段（本次读取核实）；同秒 03:23:40.720~.938 另有多条 maintree_stray_wip_stale（主树 tracked 散件滞留信号）升级件同形态闭环；fenix-harness.log 该 10 秒窗口内除每分钟车道探针行外零日志，supervisor.log 无该时刻重启记录。
  - 调查评估：问题源是 admin 告警台账的闭环写点纪律（与具体 SPEC 无关，框架面）。已核实形态：闭环确实发生但审计署名整体缺失。与存量对账：Fenix Harness core/admin_store.py 现有四类批量闭环写点均强制署名——auto_resolve 写 handled_by=AUTO_RESOLVE_BY、close_escalations_for_run 写 close_cause=CLOSED_BY_DISPOSITION、close_escalations_by_chain 写 CLOSED_BY_CHAIN、admin_auto_exec 写 AUTO_POLICY_ACTOR（逐个读取核实），与本批四字段全缺的形态均不符。归因证据只覆盖形态（署名缺失）而不足以在写点假说间裁决——未索引的旧路径、人工直改台账文件、外部脚本三假说并存，根因未定，此处只写形态层。结论：单次无直接损失，但绕过了框架既有的闭环三分审计纪律，属审计链破口。
  - 建议：框架侧给 AdminStore 写入路径补不变量校验：escalation 条目写 handled=true 时必须同时带 handled_by 与 close_cause，缺署名即拒写留 warning；对本批 9 条补人工回填处置说明，并核查是否存在未走署名写点的旧代码路径。

### 可改进
- **裁决车道凭据不可判定持续4天不自愈，自主修复闭环整段不可用**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：复发敞口：arbiter/repair 裁决车道（验证失败后的裁决与修复派发车道）自 11-22T03:58Z 起探针持续 unhealthy 已 4 天，窗口内该车道全部派发被前置自检拦截（零状态变更跳过）。本窗口 runs 全成功故零直接损失，但任一 spec 验证失败需要 repair 时自主修复闭环即不可用、只能转人工；告警自述「随恢复自动关闭、无需人工处置」，而其根因是 daemon 进程环境无凭据路由痕迹的宿主配置形态，结构性不会自愈——11-25T03:23:40 旧告警被闭环后 9 秒同因重发（新件 8508da76f772 现挂未处理），构成「闭环→重发」永续循环。
  - 证据：告警 8508da76f772（lane_env_unavailable 升级告警，created 2026-11-25T03:23:49Z，handled=false）evidence「repair 回落 harness 默认链凭据不可判定（fallback=true）：daemon 进程环境无 ANTHROPIC_BASE_URL/AUTH_TOKEN/API_KEY 路由痕迹（OAuth/CLI 默认档形态本地不可判定）」；前件 3b3a4abe8b0b created 11-22T03:58:19 同文本；fenix-harness.log 12629-12651 行每分钟 unhealthy WARNING 贯穿窗口；本仓 .fenix/config.yaml 无 arbiter/repair 角色显式 provider 链配置段（grep 核实零命中，回落形态）。
  - 调查评估：问题源是车道环境配置（arbiter/repair 角色未分配显式链，回落默认链在本地不可判定，core/agent_runner/lane_preflight.py 的 provider-fallback-dispatch-gate 按设计冻结）。已核实：主车道（implementer/code-fix）凭据正常（窗口内 2 run 全成功、code-fix 完成十提交 merge），仅裁决双角色被拦；框架已有防御（探针拦截不烧死人开关资格），缺的是把「环境修复」落到配置动作。与存量关系：Fenix Harness 域知识 run-resilience/arbiter-lane-infra-failure-reset.md 为同域既有沉淀，本仓无覆盖配置补齐的立项；且 blocked 中的 add-bridge-theme-channel（用户指令冻结转人工）恰好是「修复闭环不可用只能转人工」的现实注脚。结论：一条配置动作即可让探针转 healthy、告警自动关闭、循环终止，属低成本高杠杆项。
  - 建议：按告警指引给 arbiter/repair 两角色在 config 显式分配 provider 链（与主车道同源凭据即可），派发一次成功后探针转 healthy，确认升级告警自动关闭、WARNING 噪音归零；框架侧可另议「indeterminable 持续超 3 天」升级为明确配置提请的措辞（当前 recommended_action 以「无需人工处置」结尾与需人工配置的现实矛盾）。

- **验证截图png落位无约定，两次告警指引未执行后被路过提交裹挟入库**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：待处理 · 删除：是
  - 影响：复发敞口：主树验证截图散件窗口内两次触发 info 告警（8 文件 885189 字节、9 文件 886143 字节两次盘点），告警建议的三归宿（挪 .fenix/verify-evidence/<spec>/、补 ignore、删除）均未执行，最终被无关主题的 bridge i18n 提交裹挟 tracked 进各插件 tests/ 目录——885KB 二进制证据永久进入主仓 git 历史；下次真机走查产生的截图将复现「滞留→告警→被路过提交裹挟」同循环。
  - 证据：两条告警（maintree_untracked_stray_stale，主树 untracked 散件超阈值滞留 info 级信号）evidence 含完整清单：指纹 156438dcfa143c5a（first_seen 2026-11-25T03:27:50Z，8 文件）与指纹 5192577ff9f09338（first_seen 2026-11-25T11:19:57Z，9 文件含 .ws-hook.js）；git log --diff-filter=A 核实 verify-*.png 均由提交 11705af（bridge i18n 宿主语言跟随轮，11-25 23:35 本地）首次入库；grep 核实这些 png 不被任何测试代码引用（纯人工核验证据）；.gitignore 无 png 类规则（本次读取核实）；当前 git status clean。
  - 调查评估：问题源是插件真机验证走查的证据资产落位约定缺失（跨 add-chat-polish/add-auth 等已归档插件的共性面）。已核实事实：verify-*.png 是人工核验证据而非测试夹具（零代码引用），入库非必需；告警指引的 .fenix/verify-evidence/<spec>/ 路径在框架侧已存在指引但项目侧无配套约定（无 ignore 规则、无落位习惯）。根因：约定缺位导致每次处置都靠临场决定，最终由语义无关的 i18n 提交顺手收编（收编动作本身符合知识域 maintree-stray-wip 规则 2 的「兄弟文件随收编」精神，但对零引用证据资产是次优归宿）。与存量关系：plugin-rollout 域（真机验收能力页）未约定证据落位，属该域能力页可增补一条的缺口，非重复立项。结论：约定成本一次、根治后续每轮验证的散件告警。
  - 建议：补两条约定并落库：.gitignore 增 tests/verify-*.png 模式；真机走查证据统一落 .fenix/verify-evidence/<spec>/（告警指引既有路径）；plugin-rollout 能力页增补一行「验证截图不入插件 tests/ 目录」的口径，盘点信号对命中该模式的散件直接按约定指引免人工判断。

## 2026-11-27

### 浪费
- **车道探针unhealthy日志连刷10天累计近2.9万行**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：窗口 24 小时被同一句「车道前置探针 unhealthy」WARNING 刷入约 2,880 条（每分钟 agent_runner 与 Fenix Harness 各一条，状态零变化仍重打），自 11-17 本地零点起连续 10.1 天累计约 28,963 行，当前 fenix-harness.log 18,662 行中占 77%——其余 WARNING 的信噪比被系统性压低；窗口内零实际派发受影响，属纯噪音但持续恶化。
  - 证据：fenix-harness.log 按日（UTC）统计探针行：11-22 起 2,872/2,874/2,877/2,876 行、11-26 至窗口末 2,168 行，首条 2026-11-16T16:18Z（fenix-harness.log.1）、末条 2026-11-26T18:04Z；两份日志探针行合计 14,595+14,368=28,963（wc/grep 核实）。
  - 调查评估：问题源：arbiter/repair 裁决车道前置健康探针（lane_env_unavailable 信号的发射源）持续 unhealthy 的日志面。这是既有条目（11-24「连刷 7 天 20,350 行」、11-26「连刷 24 小时 2,882 条」）的同因（恶化）重述：增量 7.1 天→10.1 天、20,350→28,963 行。已核实：环境不自愈（见可改进同因条目）且日志层仍无状态去重或 TTL 节流，结论与原因文本零变化仍逐分钟重打。根因不变：宿主配置形态与探针判据错配叠加日志发射无降噪的系统性缺口。与存量关系：降噪建议已登记两轮零执行，本条仅推进计时与体量，不重复立项。结论：监控自身仍是日志主要占用者，一行节流逻辑即可止血。
  - 建议：沿既有条目建议执行：探针结论与原因文本均未变化时不重打（或 30 分钟 TTL 心跳一次），状态翻转立即打印；根治面见可改进同因条目的 provider 链配置动作。

- **蒸馏重试欠账推进至28天仍零处置（恶化重述）**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：归档 SPEC 的知识蒸馏重试欠账推进至 28 天（2026-10-30 登记至今）仍零处置：dashboard-bridge 能力域知识页持续缺失于知识真相源，窗口内 major 催办信号再发 1 条未处理；欠账在则每天继续 +1 条纯噪音告警。
  - 证据：信号 knowledge_distill_retry_stale（蒸馏重试欠账超 24h 未重试的扫描信号）created 2026-11-26T16:00:05Z、handled=false，evidence 自述「2026-10-30-add-dsh-dashboard-bridge（登记 2026-10-30，欠账 28 天）」；knowledge-distill-pending.json batches 仍为空（无重试在跑）；spec/knowledge/index.md 现六域无 dashboard-bridge（本次读取核实）；窗口处置记录 0 条（数据摘要第 3 节）。
  - 调查评估：问题源：knowledge-distill 车道（归档 SPEC 知识页自动蒸馏）对 2026-10-30 归档件 add-dsh-dashboard-bridge 的重试欠账。既有条目链 11-24（25 天）、11-26（27 天）已完整登记根因（信号发射面与处置面断链，该信号类型无注册处置选项、不唤起处置轮）与出口（一轮补蒸馏即断链），本条为（恶化）重述：27→28 天、止血建议连续多日零执行。与存量关系：不另立项，仅推进计时。结论：出口不变，人工按 recommended_action 约束补蒸馏一轮即可收口。
  - 建议：人工按既有条目出口执行一次补蒸馏（知识页链接不越出知识真相源目录的约束形态，现行六能力页即合规先例）；机制面沿既有条目（信号接处置选项或超 N 天升级人工工单）不重复。

- **周期代码审查单run停滞322秒占墙钟43%**
  - 自进化：问题部分成立 / 建议部分合理 / — 不需要
  - 影响：周期代码审查 run code-review-1795712666（约 754 秒墙钟）内发生 4 次 >60 秒 API 停滞合计 322.6 秒，占墙钟约 43%，单次最长 105.5 秒；run 终态成功无直接产出损失，但这是当日唯一 run，近半时间在等 API 往返，复发敞口=常态化后每周期约 5 分钟纯等待。
  - 证据：daemon 日志 2026-11-26T17:17:02Z「run code-review-1795712666: 32 rounds, median 3.3s, p90 60.6s, max 105.5s, stalls>60s=4 (12%)」与数据摘要第 6 节「stalls=4 total=322.6s max=105.5s」；transcript 首末 17:04:26→17:17:00Z；车道日汇总 total=322.6s 未超 30 分钟总时长阈值故无告警（数据摘要第 6 节原文）。
  - 调查评估：问题源：周期代码审查车道（code-review agent 的定期台账审查）的 API 往返质量。已核实：run 成功并插入 13 条台账条目（items.jsonl status=open 恰 13 条），停滞不改变终态、现有观测面只看总时长不看停滞占比，该形态因此在告警面不可见。停滞根因未定、多假说并存（glm-5.3-flash 经 bigmodel 通道的瞬时延迟、网络抖动、长思考轮），单 run 指标不足以裁决，不落单因结论。与存量关系：既有条目覆盖秒挂与车道环境，无 API 停滞占比条目，首次立项。结论：单次损失小（5.4 分钟），但 43% 离群占比值得先补观测面而非修复动作。
  - 建议：把 stalls>60s 计数与停滞占比纳入车道级日汇总阈值（现仅 30 分钟总时长一刀切）：同车道连续 2 run 停滞占比 >30% 触发一次 provider 链体检取证，按取证结果再定修法，不预设单因修复。

### 失误
- **车道环境告警两度被闭环34秒后同因重燃**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：lane_env_unavailable（裁决/修复车道环境不可用的升级告警）第 2 代件被置 handled 后 34 秒即同因重发第 3 代（第 1 代闭环后 9 秒重发第 2 代），两代闭环均未解决任何条件——台账陷入「闭环→重发」循环，第 3 代（44186fac8677）挂账至今无人处置，循环每代重演并消耗每日提醒额度。
  - 证据：admin_alerts.json 毫秒时序（本次读取核实）：3b3a4abe8b0b handled_at=2026-11-25T03:23:40.938Z → 8508da76f772 created 03:23:49.987Z（差 9 秒）；8508da76f772 handled_at=2026-11-26T07:31:09.327Z → 44186fac8677 created 07:31:43.198Z（差 34 秒）；闭环条目均无 handled_by/close_cause 字段；窗口内探针每分钟 unhealthy 贯穿全程，闭环时刻条件从未消失。
  - 调查评估：问题源：admin 告警台账的闭环写点有效性——与既有 11-26 失误条「9 条告警无留痕批量闭环」的署名缺失面互补（那条管『谁闭的没记录』，本条管『条件还在就许闭』）。已核实形态：两代闭环与重发时序毫秒级可回溯，闭环动作与环境状态直接矛盾。归因证据只覆盖形态：闭环执行者在台账不可见（无署名字段），自动 rollover 与外部脚本两假说并存，根因未定不落单因结论。与存量关系：车道环境根因见可改进同因条目；本条增量是闭环有效性缺口的第 2 次实证，证明非偶发。结论：属执行面状态误置与写点闸门缺口叠加，第 3 代告警现挂账 10.6 小时未处置。
  - 建议：条件型告警（description 自述「随恢复自动关闭」类）禁写 handled=true，仅允许条件消失探针路径自动关闭；闭环写点强制 handled_by+close_cause 署名与依据，缺署名拒写（与既有署名缺失条的建议一并落地）。

### 可改进
- **裁决车道凭据不可判定10天不自愈（恶化重述）**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：复发敞口：arbiter/repair 裁决车道（验证失败后的裁决与修复派发车道）探针持续 unhealthy 已 10.1 天，窗口内零实际派发、敞口仍未兑现成实损，但任一 spec 验证失败需要修复派发时自主修复闭环即不可用、只能转人工；升级告警已传至第 3 代（44186fac8677，2026-11-26T07:31Z 挂起）。
  - 证据：fenix-harness.log 首条 unhealthy 2026-11-16T16:18Z（fenix-harness.log.1），窗口末 2026-11-26T18:04Z 每分钟探针仍贯穿；evidence 形态不变「daemon 进程环境无 ANTHROPIC_BASE_URL/AUTH_TOKEN/API_KEY 路由痕迹（OAuth/CLI 默认档形态本地不可判定）」；.fenix/config.yaml 无 arbiter/repair 角色显式 provider 链配置段（grep 零命中）；窗口内日志无任何 arbiter 派发或拦截事件（grep 核实，仅探针行）。
  - 调查评估：问题源：车道环境配置（回落 harness 默认链凭据不可判定，provider-fallback-dispatch-gate 即凭据不可判定时冻结新派发的闸门按设计生效）。既有条目链 11-25（3 天）、11-26（4 天）已登记根因形态与结论（一条配置动作即可让探针转 healthy、告警自动关闭、循环终止），本条为（恶化）重述：4→10.1 天、「闭环→重发」完成第 2 轮（见失误条）。增量核实：窗口内零派发零拦截，纯敞口未兑现。结论与建议维持既有条目不另立项，连续两日零执行使其成为最长寿的未收口项。
  - 建议：沿既有条目：给 arbiter/repair 两角色在 config 显式分配 provider 链（与主车道同源凭据即可），一次成功派发后探针转 healthy、第 3 代告警自动关闭、每分钟 WARNING 噪音归零；框架侧可另议「indeterminable 持续超 3 天」升级为明确配置提请的措辞。

- **bridge验证冻结搁浅56小时解冻动作零执行（恶化）**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：add-bridge-theme-channel（桥接插件宿主侧主题跟随 SPEC）验证冻结搁浅已达 56.1 小时（前次记录 8 小时），STATE 持续占用唯一 blocked 名额：实现已并入 main 但验证判定不可达，spec 无法收敛，每日提醒持续重翻。
  - 证据：STATE.md：frozen=True、updated=2026-11-24T09:57:47Z（至窗口末核算 56.1 小时）、_verify_parallel_override=null；裁决选项注册表 grep 无 derate_verify_parallel_reverify（串行降档重验选项名，state_machine.py 仅见 _verify_parallel_override 字段形状校验、无选项注册，本次读源码核实）；窗口内该 spec 零派发零处置。
  - 调查评估：问题源：add-bridge-theme-channel 验证链冻结搁浅面（11-25 浪费条记录 8 小时形态、11-25 可改进条记录选项缺口）。本条为（恶化）重述：8→56.1 小时，且已核实 11-25 建议的两个收口动作（人工串行重验解冻、注册 derate_verify_parallel_reverify）窗口内均未执行。根因不变：机械可解的并发争抢型 env 阻塞缺调度面处置选项，被迫走满「admin 给方案→注册表无选项→冻结转人工」全程。与存量关系：既有两条已完整登记方案（STATE 写 _verify_parallel_override=1 串行重验、健康轮自复位；或注册选项根治同类），本条仅推进计时。结论：一次动作即可收口，现为本项目最大搁浅件。
  - 建议：人工或 admin 执行一次串行重验解冻（STATE 写 _verify_parallel_override=1 并解除 frozen，健康轮自复位）；机制面按 11-25 条把 derate_verify_parallel_reverify 注册进 verify_env_blocked 桶根治同类。

- **4插件发版批与实证bug修补悬置主树16小时未收编**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：主树悬置 15 个文件的未提交改动（346 增/141 删）：4 插件版本册升（auth 0.1.0→0.2.0、chat-polish 0.3.0→0.4.0、settings-dock 0.2.0→0.3.0）与用户实证的面板语言/主题冷启动不跟随 bug 修补滞留 11.2–16.3 小时零交付价值——修补未入任何 commit 有丢失风险，且与下轮 code-fix merge-back 存在碰撞敞口。
  - 证据：git status 15 个 M 文件 + git diff --stat（fenix-dsh-chat-polish/client.js +127 行等）；文件 mtime 2026-11-26 09:46–14:54 本地；bridge 两文件 diff 注释自述「用户实证：宿主 dark 而面板 light／宿主切语言后面板语言不跟随」（broadcastLocale/broadcastTheme 初值即广播修补）；items.jsonl 13 条 open 中 4 条指向同批修改的 fenix-dsh-auth/client.js 与 fenix-dsh-chat-polish/client.js；盘点信号 maintree_stray_wip_stale（主树 tracked 散件滞留告警）最后一条 2026-11-24T09:29Z、窗口零发射，收编闭环未启动。
  - 调查评估：问题源：主树直改会话（本项目人工常态形态）留下的未提交批次；窗口内无在飞实现车道（runs 仅 1 次只读 code-review），改动归属唯一指向人工会话。已核实：fenix-dsh-chat-polish 特征集（README/client.js/tests/client.test.mjs/tests/v0.2.2-baseline.css）再现新 WIP，按知识页 stray-wip-disposal 度数台账口径已构成第 2 度形态（第 1 度收编为 11-24 提交 923e430）。碰撞路径有实测先例：11-24 mergeback_wip_overlap（merge-back 撞主树脏改动的拦截信号）曾耗 1 次 admin run 才解阻塞收编（0f995cb）。与存量关系：知识页规则 4/6 已登记处置口径与挂起的二选一提请（人工 worktree 车道或主树直改提醒 hook，待人类响应），已蒸馏规则不另立项；本条增量是第 2 度实例落地 + 实证 bug 修补悬置的具体敞口。结论：是否活 WIP 证据不足（最新 mtime 距窗口末 11 小时，不能排除继续编辑），按知识页口径不应自动收编，但悬置与碰撞敞口值得显式提请人工决断。
  - 建议：人工确认该批归属后二选一：按知识页规则 3 自检（typecheck+测试套件）后收编提交，或明示认领继续编辑；同时回应知识页规则 6 挂起的提请（worktree 车道/直改提醒 hook 二选一），终止同类悬置循环。

- **知识体检锚点误报零修复3天待人工4增至5（恶化重述）**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：知识体检（每日对知识真相源的自动审计）锚点误报自 11-24 立项后零修复：检查器判据一行未改，误报 3→4 项、待人工 4→5 项每日重报，恒定误报继续淹没真发现，真需人工的项也无人接。
  - 证据：2026-11-27 00:00 体检报告（留痕 commit 53e70c1）：待人工 5 项，其中 4 条锚点悬空被报路径盘上全部实存（逐一 ls 核实；新增第 4 项系 chat-polish-feature-toggles.md:52 行内简写引用 tests/v0.2.2-baseline.css 被当根相对路径解析）；check_anchor_references 判定行 knowledge.py:612 仍为 is_file() 判据（读源码核实）；另新增能力页 marker 缺失 1 项（dsh-plugin-rollout.md，性质未核）。
  - 调查评估：问题源：知识体检车道锚点检查（add-knowledge-anchor-lint-and-prune 归档 SPEC 落地的病灶⑥检查）。既有 11-24 可改进条已登记根因（is_file() 校验目录级引用必判悬空）与三项建议，本条为（恶化）重述：误报面零修复 3 天且 3→4 项，待人工 4→5 项。增量核实：原第 4 项（stray-wip-disposal.md 179 行超 150 硬顶）已随页面重构自解（现 51 行，wc 核实）——证明待人工项可以被消费，缺的正是误报面判据修正与消费路径接线。结论：一行判据小改 + 消费路径接线，维持既有建议不另立项。
  - 建议：沿既有条目执行：check_anchor_references 对目录级引用加 is_dir() 放行、行内简写 token 不当路径解析；待人工档接消费路径（登记跟踪项或并入每日自省输入）；dsh-plugin-rollout.md 的 marker 缺失项人工补齐。

## 2026-11-28
### 知识真相源

## 2026-11-29

### 浪费
- （当日无）

### 失误
- **发布链 v0.1.4 首发触发断链，11 小时后两刀返工修复**
  - 自进化：问题部分成立 / 建议合理 / — 不需要
  - 影响：fenix-release-sync（Fenix Harness 发版后自动给本仓插件打 tag 并触发 release.yml 构建发布的 CI 链）首版带缺陷：v0.1.4 发版时 tag 已推但 release.yml 从未被拉起，插件发布缺失 11 小时 20 分（11-28 00:03 失败至 11:23 首刀修复），v0.1.4 版本号空缺由 v0.1.5 跳过替代，另产生一次无效修复提交（PAT 方案落库 11 分钟即被实测推翻）。
  - 证据：根治提交 cca66c0（11-28 11:23）自述根因：GITHUB_TOKEN 推 tag 不产生 push 事件（GitHub Actions 防递归规则），release.yml（on: push tags）不会被拉起——v0.1.4 实证：tag 已推、release 未触发、守望超时失败（git tag 核实 v0.1.4 打于 11-28 00:03:31）；11 分钟后 4db524b（11:34）二次返工：PAT/OAuth token（gho_）实测也不触发，改走 workflow_dispatch 官方例外通道并废弃 SYNC_RELEASE_PAT secret，v0.1.5 同刻打 tag 补发（11:34:27）。
  - 调查评估：问题源：fenix-release-sync 链（上线提交 9824609，11-26 12:29）；spec/changes 活跃区 11 个目录均为已终态插件 SPEC、归档区无 CI 相关立项，本失误无在飞 SPEC 关联。已核实事实链：00:03 v0.1.4 tag → 11:23 cca66c0 PAT 方案 → 11:34 4db524b workflow_dispatch 方案 + v0.1.5 补发（git log/tag 核实）；本地 fenix-harness.log 与 fenix-harness.log.1 零 release-sync 匹配（grep 核实），窗口内唯一未处置信号为蒸馏欠账（数据摘要交叉核对）——CI 侧守望失败未接入本地任何告警通道。根因确定性归因（根治提交自述 + GitHub 文档化行为）：首版设计未对触发链做最小实证，防递归规则属上线时即可静态排除的平台行为；第二层执行失误：第一刀 PAT 方案落库前未做最小实测，11 分钟被 gho_ 实测推翻构成无效返工。残余缺口归因证据边界：响应延迟 11h20m 的原因未定、两假说并存——(a) CI 失败无本地告警通道、框架与人皆未及时感知；(b) 已感知但人为选择日间集中修复；现有证据只覆盖「本地零痕迹」形态层，不足以裁决，且 v0.1.5 的 GitHub 侧发布终态未核实（本地无 Actions 记录）。
  - 建议：残余缺口接线：fenix-release-sync 守望失败（exit 1）经 repository_dispatch 或 daemon 定时核验回传本地告警（发版后核验 tag 的 release run 是否存在，超时即发信号）；「新 CI 链上线前对触发链做一次最小实证（空跑验证下游 workflow 被拉起）」固化为检查单。workflow_dispatch 方案已闭环，触发机制无需再动。

### 可改进
- **蒸馏欠账滚至 30 天，major 信号 8 连发零消费**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：dashboard-bridge 插件的能力域知识页自 10-30 登记蒸馏失败起 30 天未补（知识索引现 6 域中无该域），为既有 11-17 条目的恶化：欠账 17 天→30 天；升级信号连续 8 天 major（11-21~11-28 每日一条）全部 handled=false、处置 0 条，复发敞口=每欠账日一条 major 告警持续空转，且该域知识缺位持续拖慢涉及 dashboard-bridge 的新工作上下文重建。
  - 证据：窗口内信号 7d9b3aa388a0（knowledge_distill_retry_stale，蒸馏重试台账欠账超期信号，major 级，11-28 16:03，handled=false）：欠账条目为归档 SPEC 2026-10-30-add-dsh-dashboard-bridge 的知识蒸馏任务，登记 10-30、欠账 30 天；admin_alerts.json 中该信号序列 11-21~11-28 连续 8 条 major 全部 handled=false（读核实）；todo.md 381 行「knowledge-distill 重试：归档 2026-10-30-add-dsh-dashboard-bridge」至今未勾选；spec/knowledge/index.md 现列 6 域无 dashboard-bridge 域（读核实）。
  - 调查评估：问题源：knowledge-distill 车道（归档 SPEC 的知识页自动蒸馏）对 2026-10-30-add-dsh-dashboard-bridge 的失败善后。11-17 既有条目（todo.md 650-653 行）已核实根因链：三轮蒸馏失败是蒸馏 agent 反复用 markdown 链接引用 spec/archive/，而校验器禁越出知识真相源目录，合规形态是页首 sources=git: 注释，且归档目录已入库（e5edd76）——按合规形态补蒸馏预计一轮可过；建议三条（admin 处置轮消费 todo 381 行止血、幂等标记落盘、超期自动重派）至今零执行（处置记录 0 条、todo 381 行未勾选、git log 近 3 日无相关落地提交）。本条为恶化重述不另立项：新增增量仅欠账 17→30 天与 major 8 连发。根因定性沿用既有条目：知识队列自述「给人看的队列，不进任务门禁」（11-17 既有条目核实源码），缺自动消费者，信号分级机制在正常加码但无人接手。
  - 建议：重申 11-17 三条建议并给止血最小路径：admin 处置轮按 sources=git: 注释形态补蒸馏 dashboard-bridge 域（归档已在库，预计一轮过）勾销 todo 381 行；幂等标记落盘与登记超期自动重派两项机制改动可并案立项。

- **体检简写引用误报判据未修，假阳性连占待人工档**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：接受 · 删除：是
  - 影响：知识体检把能力页内相对插件目录的简写引用误判为悬空锚点，自 11-24 既有条目登记根因以来判据零修复 5 天；本案误报（chat-polish-feature-toggles.md 引用 tests/v0.2.2-baseline.css）自 11-27 首报持续 3 天，现占待人工档 1/2（11-29 报告待人工 2 项）——人工每次消费待人工档都需重复核查一条已知误报，复发敞口=每日一条假阳性入档。
  - 证据：11-29 00:03 体检报告（留痕 2df69de）：待人工 2 项，其一即 chat-polish-feature-toggles.md「锚点悬空: tests/v0.2.2-baseline.css」；读盘核实该文件实存于 fenix-dsh-chat-polish/tests/v0.2.2-baseline.css（插件目录相对简写），判据函数 check_anchor_references（core/knowledge.py:813）仅放行「尾斜杠目录级引用」，行内简写 token 仍按仓库根相对路径解析；11-28 00:03 audit 又将该已知误报登记 todo.md 顶层（31166b0）。
  - 调查评估：问题源：知识体检锚点检查判据（add-knowledge-anchor-lint-and-prune 归档 SPEC 落地的病灶⑥检查）。与存量对账：11-24 既有条目登记根因与三项建议、11-27 既有条目（todo 1084 行）恶化重述，本条为再次恶化重述不另立项。增量事实一：目录级误报已修——待人工 5→2（11-27→11-28 体检留痕 log.md），判据 docstring 载明「尾斜杠目录级引用指向实存目录时放行不报（evo-knowledge-audit-pending-consumption 1.1）」，证明一行判据修正的通路已验证可行；增量事实二：11-28 audit 将该误报转写 todo.md 顶层（31166b0），形式上落实了 11-27 条目「待人工档接消费路径」建议，但误报本身仍在产假阳性。根因定性沿用既有条目：行内简写 token 被当仓库根相对路径解析的判据缺口，一行小改，非结构缺陷。
  - 建议：沿既有条目执行：check_anchor_references 对行内反引号简写 token 增加插件目录相对解析（或对插件内简写前缀放行），消掉该假阳性后待人工档仅剩 dsh-plugin-rollout.md marker 缺失一项（人工补齐）。

## 2026-11-30

### 浪费
- **add-bridge-theme-channel 冻结搁浅至 6 天，人工未放行**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：add-bridge-theme-channel（桥接插件主题跟随 SPEC）自 11-24 09:57 起冻结转人工已 6 天，持续占用 STATE（框架规格状态账）唯一的 blocked 名额；窗口内零 runner 消耗、零新告警，损失形态是已并入 main 的实现成果持续悬置在「验证未收口」态。
  - 证据：STATE.md 该 spec frozen:True、updated 停在 2026-11-24T09:57:47Z（读核实），数据摘要终态分布 blocked=1 即此件；机械止损方案（STATE 写 _verify_parallel_override=1 串行重验开关并解冻，健康轮自复位）已在 2026-11-25 既有条目建议在案，窗口内仍未执行。
  - 调查评估：问题源：add-bridge-theme-channel 验证链的并发窗口型环境阻塞（11-24 冻结）。已核实：窗口内该 spec 零活动——STATE updated 不再前移、窗口 2 个 run 均与其无关、admin 告警 0 条涉它，冻结属人工待办滞留而非框架再失败。与存量关系：2026-11-25#浪费 既有条目已登记「冻结搁浅 8 小时」并给串行重验建议，本条为恶化重述不另立项，增量仅龄期 8 小时→6 天。结论：放行动作明确、零风险且自复位，纯待人工执行，每日自省继续重列直至收口。
  - 建议：人工执行一次串行重验放行：STATE 写 _verify_parallel_override=1 并解冻（健康轮自复位），或明示豁免该项验证，解除 6 天搁浅。

### 失误
- （当日无）

### 可改进
- **评审 run 八成墙钟耗在 API 停滞且信号面零可见**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：接受 · 删除：是
  - 影响：发生了什么：窗口内唯一周期代码评审 run 的 555 秒墙钟中 480.7 秒（86.6%）纯耗在 6 次 API 停滞（单轮往返超阈值）上，零产出等待，停滞占比约为上一实测（10-17 前后 57%）的 1.5 倍；信号面 warning=0 info=0、run 以 success 收尾，评审车道每轮仍可能再白等 6~8 分钟。
  - 证据：run code-review-1795971797（周期代码评审，bigmodel.cn/glm-5.3-flash，成本 $1.99）：fenix-harness.log 22979 行「16 rounds, median 2.8s, p90 84.0s, max 117.5s, stalls>60s=6 (38%), stall_total=480.7s」；停滞明细 6 轮（round 4/6/8/11/13/15）单次 64.5~117.5 秒，对应请求体 252KB→880KB 随上下文单调增长（停滞轮请求体合计 3.4MB）；对照：同 provider 的 code-fix-1795972352 七分钟后 61 轮 median 1.9s 零停滞，排除 provider 全局故障。
  - 调查评估：问题源：周期代码评审车道（code-review）。已核实机制级缺口：停滞分级纯函数 classify_round_stall（core/agent_runner/latency.py:46）分级入口为单轮 >120 秒、升级线 300 秒，而本 run 6 次停滞全部 64~117.5 秒，整体落在「统计线 60 秒～分级线 120 秒」盲区——run 收尾 warning=0 info=0 与停滞占比 86.6% 并存即盲区实证；车道级日累计阈 30 分钟（admin.lane_stall_warn_minutes）也未触（480.7 秒 < 1800 秒），仅次日自省摘要可见。根因归属：观测面阈值错配的系统性缺口，非一次性故障。与存量关系：2026-10-17#可改进 既有条目「评审 run API 停滞占墙钟过半，无处置只记日志」已提同向建议（单 run 累计停滞 >300 秒升级 warning），44 天未落地，本条为恶化重述（57%→86.6%）并补齐盲区精确位置。停滞根因（服务端长上下文 prefill 与网关排队两假说）证据只覆盖「停滞轮请求体均 ≥252KB 且随上下文增长」的形态层，不下单因结论。结论：先补信号盲区（证据充分可立项），payload 瘦身待信号在位积累数据后再定。
  - 建议：分级面增补盲区档：run 收尾时单 run 累计停滞 >300 秒或停滞占墙钟 >50% 即打 warning 信号（本 run 480.7 秒/86.6% 当轮即中）；60~120 秒停滞轮计入 info 计数不再静默。信号在位积累数轮数据后，再评估评审车道上下文瘦身或大请求分片。

- **蒸馏欠账滚至 31 天，major 催办实为 13 连发零处置**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：发生了什么：dashboard-bridge 能力域知识页欠账自 10-30 登记起 31 天未补，knowledge_distill_retry_stale（蒸馏重试台账欠账超期信号）major 级自 11-17 起每日一条、累计 13 条全部 handled=false、处置 0 条；知识索引 6 域仍无该域，涉及 dashboard-bridge 的新工作持续无知识页可查，复发敞口=每欠账日继续 +1 条 major 告警。
  - 证据：窗口内信号 0dbbf9d8a054（蒸馏欠账超期催办，major，11-29 16:03，handled=false）自述欠账「2026-10-30-add-dsh-dashboard-bridge（登记 2026-10-30，欠账 31 天）」；admin_alerts.json 现存 11-22~11-29 共 8 条 + 归档档 11-17~11-21 共 5 条，合计 13 条 major 全部未处置（读核实）；todo.md 381 行重试跟踪项仍未勾选；窗口内 5 件 git 提交无一件 distill 落地（数据摘要第 5 节核对）。
  - 调查评估：问题源：knowledge-distill 车道（归档 SPEC 知识页自动蒸馏）的失败善后闭环。已核实欠账本体、催办序列与零消费三面俱全；另以归档档更正 2026-11-29 既有条目的序列口径——major 日发实际起于 11-17（该条目写「11-21~11-28 连续 8 条」，漏计归档档中 11-17~11-20 的 4 条），按纪律不回改历史原文、以本条显式更正。与存量关系：2026-11-29#可改进 既有条目已给三条建议（按 sources=git: 合规形态补蒸馏、幂等标记落盘、超期自动重派）并定性根因为信号面无消费端，本条为恶化重述不另立项，增量=欠账 30→31 天、序列 8→13 条及计数更正。结论：欠账与机制缺口均无自动收敛路径，人工一次补蒸馏即可止血。
  - 建议：沿 11-29 既有条目执行：admin 周期处置轮按 sources=git: 注释合规形态补蒸馏 dashboard-bridge 域并勾销 todo 381 行（归档已在库，预计一轮过）；幂等标记落盘与超期自动重派两项机制改动并案立项。

- **回归白名单缺口 15 天未收，新修复再零插件面验证入树**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：接受 · 删除：是
  - 影响：发生了什么：fenix-dsh-session-advanced-search（会话高级搜索插件）的 vitest 套件自 11-12 契约扩编起持续不在回归白名单，15 天未收；窗口内 11-30 01:18 合并的 code-fix 批次（提交 cbdc694，6 条台账修复）再次触及该插件 src/host/page.ts 与 session-grouper 的 migrator.ts，又一次零插件面回归执行入主树；框架自查 WARNING 留存日志累计 47 条零收敛，复发敞口=每轮触及两插件的修复继续无回归门。
  - 证据：verify_contract（验证契约检查器）WARNING「regression_coverage_gap：prepare 装配了 fenix-dsh-session-advanced-search 但 regression cmd 全文无该包引用」窗口内两发（fenix-harness.log 22982/23018 行，11-29 17:12:32Z 与 18:03:19Z），自文本明载「MUST 同步在 regression 注册 install+test 条目」；留存日志合计 47 条（fenix-harness.log 35 + fenix-harness.log.1 12，最早 11-21 17:09Z）；.fenix/verify.yaml regression.cmd（57~67 行）仅含 cc-import 与 dashboard-bridge（读核实）；cbdc694 diff stat 触及两插件 TS 文件（git show 核实）；该插件 tests/ 目录 10 个测试文件在盘（ls 核实）。
  - 调查评估：问题源：2026-11-12 验证契约扩编只做一半（prepare 收编装配、regression 漏收编测试执行）。已核实缺口本体、检查器 MUST 级提示与持续零处置三面俱全；本窗口新增事实是该缺口的再次实例化——新一批修复（cbdc694）再次无回归门入主树。与存量关系：2026-11-15#可改进 既有条目「回归白名单漏收两个被修插件，63 条修复零插件面验证入主树」已给补白名单与动态发现两条建议，本条为恶化重述不另立项，增量=15 天未收、警告 47 条、再一批修复实例。结论：一行级白名单补录即可闭环，确定性小改。
  - 建议：regression.cmd 补 fenix-dsh-session-advanced-search 与 fenix-dsh-session-grouper 的 install+vitest 条目（--frozen-lockfile --prefer-offline 先例已在同文件），或改为按插件目录动态发现 vitest 套件；SPEC 收编 checklist 增「回归白名单注册」项防再犯。

- **体检简写引用误报占待人工档第 4 天，判据未修**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：接受 · 删除：是
  - 影响：发生了什么：chat-polish 能力页的简写引用误报自 11-27 首报起连续 4 天占据待人工档（体检发现后等待人工处置的报告档）一半名额，11-28/29/30 三连报待人工恒为 2、修 0/转写 0；人工每次消费待人工档仍需重复核查这条已知误报，复发敞口=每日体检继续产出该假阳性。
  - 证据：11-30 00:03 体检报告（留痕提交 397b710，读 .fenix/knowledge_audit_report.md 核实）：待人工 2 项，其一 chat-polish-feature-toggles.md「锚点悬空: tests/v0.2.2-baseline.css」——插件目录相对简写、文件盘上实存；spec/knowledge/log.md 五日留痕 11-26~11-30 待人工 5→5→2→2→2、修恒为 0。
  - 调查评估：问题源：知识体检锚点检查判据（check_anchor_references，core/knowledge.py 813 行附近，11-29 既有条目已核至源码行）。与存量对账：2026-11-29#可改进 既有条目已登记根因（行内反引号简写 token 被按仓库根相对路径解析）与修复建议，本条为恶化重述不另立项，增量=误报滞留 3→4 天且判据零改动。结论：一行判据修正通路已由「尾斜杠目录级引用放行」先例验证可行，消掉该误报后待人工档仅剩 dsh-plugin-rollout.md marker 缺失一项真问题（人工补齐）。
  - 建议：沿既有条目执行：check_anchor_references 对行内反引号简写 token 增插件目录相对解析（或对插件内简写前缀放行），消假阳性后人工补齐 dsh-plugin-rollout.md 的能力页 marker。

## 2026-12-01

### 浪费
- **主题跟随 SPEC 冻结搁浅第 7 天，人工未放行**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：add-bridge-theme-channel（桥接插件主题跟随 SPEC）自 11-24 09:57 冻结转人工已 7 天（较上窗 6 天再搁 1 天），持续占用 STATE（框架规格状态账）唯一 blocked 名额；窗口内该 spec 零 runner 消耗，损失形态是已并入 main 的实现成果持续悬置在「验证未收口」态，涉及主题的后续改动缺已验证基线。
  - 证据：STATE.md 该 spec frozen:True、updated 停在 2026-11-24T09:57:47Z（读核实）；数据摘要终态分布 blocked=1 即此件；窗口 6 个 run 均与其无关（run 档案逐件核对），窗口告警清单零条涉它（admin_alerts.json 核实）。
  - 调查评估：问题源：add-bridge-theme-channel 验证链 11-24 的并发窗口型环境阻塞（连续 2 轮 env 失败转人工，STATE 自述累计成本 $27.87/28.9M tokens）。已核实：窗口内该 spec 零活动、零新告警，冻结属人工待办滞留而非框架再失败。根因归属：机械止损方案（STATE 写 _verify_parallel_override=1 串行重验开关并解冻，健康轮自复位）明确、零风险且自复位，2026-11-25 既有条目已给、11-30#浪费#1 恶化重述过，至今未执行——归因人工侧未接手，非系统缺口。与存量关系：11-30#浪费#1 完整覆盖，本条恶化重述（6→7 天）不另立项。结论：继续重列直至人工收口。
  - 建议：人工执行一次串行重验放行：STATE 写 _verify_parallel_override=1 并解冻（健康轮自复位），或明示豁免该项验证。

### 失误
- **（当日无）**
  - 自进化：问题不成立 / 建议合理 / — 不需要
  - 影响：窗口 6 个 run 全部 success、失败 0/秒挂 0/超时 0，日志 ERROR 总数 0。
  - 证据：数据摘要第 2/4 节：总 run 数 6、成功 6、ERROR 0；我逐件读 run 档案 result 事件核实终态与成本（合计约 $17.8）。
  - 调查评估：执行面无失误实例：唯一交付链 add-sidebar-tabs-toggle 从出题（14:38）到评审成文（14:46）、实现合并（15:21）、验证裁决（result_gate selfcheck PASS、13 任务全勾）一路成功；code-review 台账修复批（d5e5ba3，01:09）正常收尾。过程性瑕疵（停滞盲区、回归白名单缺口、升级条目不收口、锁文件散件）均属系统性机制缺口，已在可改进节登记，不计入执行失误。
  - 建议：无需动作。

### 可改进
- **散件升级已解不收口，critical 悬挂约 14 小时**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：接受 · 删除：是
  - 影响：两条 maintree_stray_wip_stale（主树 tracked 未提交改动无主滞留）升级告警的标的物 fenix-dsh-brand-fenix/client.js 已于 11-30 15:43 入库，但两条升级（含 1 条 critical）至今 handled=False，自 12:22 挂起至窗末约 13.6 小时；今日数据摘要仍按「未处理 2 条」呈报已解事项，读者每次消费摘要都要重复核查一条标的物已消失的升级，复发敞口=每次散件 WIP 人工提交后同型悬挂重演（本窗该族已产生 1 信号+2 处置 run+3 升级记录）。
  - 证据：升级 6485c9e817ca（11-30 12:21 major，标的 client.js 无主滞留）与 7e329471e320（12:22 critical，孤儿处置组 run admin-dsh-plugins-1795744945 生效核查未通过需人工）现读 handled=False（admin_alerts.json 核实）；提交 34a8652（11-30 15:43）diff stat 仅 fenix-dsh-brand-fenix/client.js 一文件（git show 核实）；当前 git status tracked 面零散件（核实）。
  - 调查评估：问题源：主树散件 WIP 处置链（维持主树无无主改动的管理面）。已核实事实链：12:13 信号（5795648c7fef）→12:17-12:22 两个 admin 处置 run（其一 admin-dsh-plugins-1796012238，$0.96/20 turns，按知识域 maintree-stray-wip 规则给出零触碰+二选一提请）→用户 15:43 自行提交收编（34a8652）→升级条目状态零变化。根因归属：系统性缺口——AdminMonitor（守护内告警监控器）的孤儿处置收敛核查 fail-closed 正确，但升级条目落库后无「标的物在位复查」：周期盘点明知清单文件已全部入库，却不回写升级条目状态。与存量关系：与 10-16「散件 WIP 收编双路径重放」（处置后信号不回写）同族，spec/changes 活跃区无在飞 SPEC 覆盖处置链路（核实）；知识页规则 6 的 worktree 车道/明示认领二选一提请仍挂人工决策（第 35 度台账回写 74c7632），与本条互补——本条只管「已解信号的记录收口」。结论：盘点时点已有全部判定输入，小而确定，够格直接起草。
  - 建议：周期盘点发现升级条目对应信号清单文件已全部消失（入库或移除）时，自动在条目附「标的物已消解」注记并降级为已解待确认（附 commit hash 佐证）；至少每日自省摘要以「已解待确认」标注替代「未处理」。

- **任务板锁文件随 SPEC 复发散件，第 7 份滞留**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：复发敞口：每个新 SPEC 目录都会再生一份 .tasks.md.lock（tasks.md 写并发锁的伴生锁文件）且永不被回收——本窗 add-sidebar-tabs-toggle 交付合并的 11-30 15:21 即产生第 7 份，untracked 滞留至今 10.5 小时以上；达阈值时会触发散件告警+人工收编一轮（11-24 实证：3 份锁文件混入 9 文件告警清单，人工手工提交收场），低于阈值时则结构性静默滞留并持续污染每次 git status 状态面。
  - 证据：当前 git status 唯一散件即 spec/changes/add-sidebar-tabs-toggle/.tasks.md.lock（0 字节，mtime 11-30 15:21，与 merge 提交 1eab54a/afb85f5 同分钟产生）；git 内已 track 6 份同款锁文件，提交 4718f49（11-24 19:34）一次手工提交 3 份（git ls-files/show 核实）；机制源码：fs_utils.py with_file_lock（177-222 行）open("w") 建锁文件、finally 仅 flock_release 不 unlink，engine.py:2923（任务勾选回写）与 family.py:2190（验证修复段注入）两个写点共用；.gitignore 无该模式（cat 核实）。
  - 调查评估：问题源：spec/changes 任务板写点的锁原语（flock 互斥需要持久锁文件本体）。已核实：锁文件释放后不删除是 flock 语义的正确形态（释放后 unlink 有锁 inode 竞争风险），缺的是把伴生锁文件从 git 视野与散件盘点中豁免。检测面缺口：untracked 族首现提示按目录一次性（本目录 14:38 对 3 个 spec 文档提示过、锁 15:21 才出现不重提示），单文件低于 5 条目升级阈值，故本份锁当前零告警静默滞留——与历史 .claude/ 散件 9 天滞留（todo 10-19~10-24 既有条目）同型。与存量关系：admin_monitor 已备 ignore_untracked_stray 裁决选项（追加 .gitignore）且盘点对「已 ignore 路径不计入」有豁免口径（admin_monitor.py:585/590 自述核实）——修复输入齐备，只差一行规则。结论：一行 .gitignore 收口整个家族，够格直接起草。
  - 建议：.gitignore 增 spec/changes/*/.tasks.md.lock（盘点对 ignored 路径已有豁免口径，一行根治复发）；或 SPEC 脚手架创建目录时预生成并 track 该锁文件；不得采用「锁释放后 unlink」方案（引入锁 inode 竞争）。

- **蒸馏欠账滚至 32 天，major 催办 14 连发零处置**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：dashboard-bridge 能力域知识页欠账自 10-30 登记起 32 天未补（31→32 天），knowledge_distill_retry_stale（蒸馏重试台账欠账超期信号）major 级累计 14 条全部未处置；复发敞口=每欠账日再 +1 条 major 告警，涉及 dashboard-bridge 的新工作持续无知识页可查。
  - 证据：窗口内信号 bf0fa3b16f54（12-01 00:01 major，现读 handled=False 核实）自述欠账「2026-10-30-add-dsh-dashboard-bridge（登记 2026-10-30，欠账 32 天）」；.fenix/knowledge-distill-pending.json 的 batches 已空（11-30 15:34 本窗蒸馏器消费后置空，stat 核实），欠账台账本体在 todo.md 重试跟踪行，仍未勾选（读核实）。
  - 调查评估：问题源：knowledge-distill 车道（归档 SPEC 知识页自动蒸馏）的失败善后闭环。沿 11-30#可改进#2（其已更正 11-29 条目的序列口径：major 日发起于 11-17）恶化重述不另立项，增量=31→32 天、13→14 条。根因定性沿用既有条目：知识队列自述「给人看的队列，不进任务门禁」，无自动消费者，信号分级在加码而无人接手。止血路径已核实在位：归档目录已入库（e5edd76），按 sources=git: 注释合规形态补蒸馏预计一轮可过。结论：人工一次补蒸馏即可止血；幂等标记落盘与超期自动重派两项机制改动沿既有条并案立项。
  - 建议：沿既有条目执行：admin 周期处置轮按 sources=git: 注释合规形态补蒸馏 dashboard-bridge 域并勾销 todo.md 重试跟踪行；幂等标记落盘与超期自动重派并案立项。

- **回归白名单缺口 19 天，修复批次再零回归入树**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：fenix-dsh-session-grouper 的 vitest 套件仍不在回归白名单（自 11-12 契约扩编起 19 天未收），窗口内 12-01 01:09 合并的 code-fix 批次（提交 d5e5ba3，5 条台账修复）再次触及 session-grouper/src/host/migrator.ts（43 行改动）等 4 个插件文件，又一次零插件面回归执行入主树；复发敞口=每轮触及被修插件的修复继续无回归门。
  - 证据：d5e5ba3 diff stat 触及 session-grouper/migrator.ts、chat-polish/client.js、dashboard-bridge/index.ts、sidebar-tabs/client.js 四文件（git show 核实）；.fenix/verify.yaml regression.cmd 现仍仅含 cc-import 与 dashboard-bridge 两包（读核实）；verify_contract 的 regression_coverage_gap WARNING 留存日志 37 条（当前 fenix-harness.log grep 计数）。
  - 调查评估：问题源：11-12 验证契约扩编只做一半（prepare 收编装配、regression 漏收编测试执行）。沿 11-30#可改进#3 恶化重述不另立项：增量=缺口 15→19 天、再一批修复实例（此前实例为 11-30 01:18 的 cbdc694）。已核实：本窗批次触及 4 插件中仅 dashboard-bridge 在白名单，session-grouper 的 43 行 migrator 改动无任何套件执行即入 main；检查器 MUST 级提示（自文本载明「MUST 同步在 regression 注册 install+test 条目」）持续零处置。根因定性沿用既有条目，一行级白名单补录即可闭环。结论：确定性小改，无需新立项。
  - 建议：regression.cmd 补 fenix-dsh-session-advanced-search 与 fenix-dsh-session-grouper 的 install+vitest 条目（--frozen-lockfile --prefer-offline 先例已在同文件），或按插件目录动态发现 vitest 套件。

- **API 停滞信号盲区持续，impl 件 308 秒越线零信号**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：窗口 4 个含停滞 run 全部落在线信号盲区：impl 车道 add-sidebar-tabs-toggle 实现件 4 轮停滞合计 308.2 秒（单轮最大 96.1 秒，占其 API 时长 1831.8 秒的 16.8%），已越过 11-30 既有条目建议的「单 run 累计停滞 >300 秒打 warning」线，信号面仍 warning=0 info=0、窗口停滞告警 0 条（admin_alerts.json 核实）；复发敞口=每轮大上下文 run 继续静默白等 5~8 分钟。
  - 证据：fenix-harness.log 23647/23651 行：run impl-add-sidebar-tabs-toggle-1796021204-a1 latency_stalls=4、stall_total=308.247s、max=96.139s，4 轮停滞请求体 287KB→356KB→1.38MB→1.96MB 随上下文单调增长；code-review run 1796058010 停滞 1 轮 61.6s 且日志自载 warning=0 info=0（23846 行）；spec-review 车道停滞合计 172.1s/其 API 时长 354.7s≈48.5%（数据摘要第 6 节+run 档案核对）；全部 run 终态 success。
  - 调查评估：问题源：周期与交付车道的过程性停滞观测面。沿 11-30#可改进#1（分级入口 classify_round_stall 单轮 >120 秒才分级、车道日累计阈 30 分钟，60~120 秒区间结构性静默）恶化重述不另立项：增量=impl 件 308.2 秒越建议 warning 线的实证实例+窗口 4 run 全落盲区。停滞根因维持形态层结论（停滞轮请求体均大且随上下文增长；服务端长上下文 prefill 与网关排队两假说并存，证据不足以裁决单因）。另注：窗口 6 run 合计成本约 $17.8 全部成功，停滞未造成终态损失，属纯过程性等待。结论：先补信号盲区（既有建议在案未落地，证据充分可立项），数据在位后再评估上下文瘦身。
  - 建议：沿既有条目执行：run 收尾时单 run 累计停滞 >300 秒或占墙钟 >50% 即打 warning 信号（本窗 impl 件 308.2 秒当轮即中），60~120 秒停滞轮计入 info 计数不再静默。

- **体检简写引用误报第 5 天，待人工档 2→1 后成孤项**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：chat-polish 能力页的简写引用误报自 11-27 首报起第 5 天仍占待人工档（体检发现后等待人工处置的报告档），且 12-01 体检待人工 2→1 后该误报成唯一孤项——人工每次消费待人工档都需重复核查这条已知假阳性，复发敞口=每日体检继续产出。
  - 证据：12-01 00:01 体检报告（留痕提交 046d428，读 .fenix/knowledge_audit_report.md 核实）：结论「通过」、修 0/转写 0/豁免 0/待人工 1，待人工项即 chat-polish-feature-toggles.md「锚点悬空: tests/v0.2.2-baseline.css」——插件目录相对简写，文件盘上实存于 fenix-dsh-chat-polish/tests/ 下。
  - 调查评估：问题源：知识体检锚点检查判据（check_anchor_references，core/knowledge.py:813，11-29 既有条目已核至源码行：行内反引号简写 token 被按仓库根相对路径解析）。沿 11-30#可改进#4 恶化重述不另立项：增量=4→5 天、待人工 2→1（另一项 dsh-plugin-rollout.md marker 缺失已消失，人工补齐完成；判据缺口本体未动）。一行判据修正的通路已由「尾斜杠目录级引用放行」先例（evo-knowledge-audit-pending-consumption 1.1）验证可行。结论：消掉该误报后待人工档清零。
  - 建议：沿既有条目执行：check_anchor_references 对行内反引号简写 token 增插件目录相对解析（或对插件内简写前缀放行）。

## 2026-12-02

### 浪费
- **主题跟随 SPEC 冻结搁浅第 8 天，人工未放行**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：add-bridge-theme-channel（桥接插件宿主侧主题跟随 SPEC）自 11-24 冻结转人工已第 8 天，持续占用 STATE（框架规格状态账）唯一 blocked 名额；窗口内零 runner 消耗，损失形态是已并入 main 的实现成果持续悬置在「验证未收口」态。
  - 证据：STATE.md 该条目 frozen:True、updated 停在 2026-11-24T09:57Z（读核实），自述累计成本 $27.87/28.9M tokens；数据摘要第 1 节 blocked=1 即此件；窗口 3 个 run（code-review-1796144465、code-fix-1796144984/-1796145548）均与其无关（fenix-harness.log 逐件核对）。
  - 调查评估：问题源：add-bridge-theme-channel 验证链 11-24 的并发窗口型环境阻塞（连续 2 轮 env 失败转人工）。已核实：本窗零活动、零新告警，冻结滞留属人工待办未接手而非框架再失败。根治动作明确且零风险：STATE 写 _verify_parallel_override（验证并发窗口型失败的串行重验开关）=1 并解冻，健康轮自复位——12-01#浪费#1 已完整登记，本条为恶化重述（6→7→8 天）不另立项。结论：继续重列直至人工收口。
  - 建议：人工执行一次串行重验放行：STATE 写 _verify_parallel_override=1 并解冻（健康轮自复位），或明示豁免该项验证。

### 失误
- **（当日无）执行面零失误**
  - 自进化：问题不成立 / 建议合理 / — 不需要
  - 影响：窗口 3 个 run 全部 success、失败 0/秒挂 0/超时 0/丢弃 0，日志 ERROR 总数 0，合计成本约 $7.05。
  - 证据：数据摘要第 2/4 节（总 run 数 3、成功 3、ERROR 0）；fenix-harness.log 终态行逐件核对：code-review-1796144465（519 秒/$2.68）、code-fix-1796144984（557 秒/$3.51）、code-fix-1796145548（129 秒/$0.86）。
  - 调查评估：问题源：本窗唯一交付链为每日凌晨周期评审→修复（code-review→code-fix→merge 提交 b080e29）。已核实执行面无失误实例：评审产出 6 条台账，修复链首个 run（提交 a3b8b79）全收口；其修复动作使 dashboard-bridge 既有测试断言过时（源码钉字面量消失），由重试轮（提交 dcbb6fa，128 秒/$0.86，改钉 guarded 收口段形态、钉意图不变）一轮自愈，属正常修复迭代而非失误，零拒合零残留。结论：无需动作。
  - 建议：无需动作。

### 可改进
- **散件升级已解不收口至 37.7 小时，critical 跨日悬挂**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：接受 · 删除：是
  - 影响：两条标的物已入库的 maintree_stray_wip_stale（主树 tracked 未提交改动无主滞留盘点信号）升级告警自 11-30 12:21 挂起至窗末约 37.7 小时零收口（含 1 条 critical），本窗数据摘要第 3 节再次按「未处理 2 条」呈报已解事项——复发敞口（每次散件 WIP 人工提交后同型悬挂重演）已连续两日兑现。
  - 证据：告警 6485c9e817ca（11-30 12:21 major）与 7e329471e320（11-30 12:22 critical，孤儿处置组生效核查未通过需人工）现读 handled=False（admin_alerts.json 核实）；标的物 fenix-dsh-brand-fenix/client.js 已两度提交入库（34a8652 于 11-30 15:43、19df857 于 12-01 10:00，git show 核实），当前主树 tracked 面零散件；数据摘要第 3 节「超 24 小时未处理提醒 2 条」登记 37.7/37.6 小时，与告警 created 时间吻合。
  - 调查评估：问题源：主树散件 WIP 处置链的记录收口面。已核实事实链：11-30 12:13 信号→两轮 admin 处置 run（按知识域 maintree-stray-wip 规则第 35 度零触碰+二选一提请）→用户当日 15:43 自行提交收编（34a8652）→升级条目状态零变化，本窗再核标的物二度入库而告警仍悬挂。根因沿用 12-01#可改进#1 定性：AdminMonitor（守护进程内告警监控器）的升级条目落库后无「标的物在位复查」，周期盘点明知清单文件已全部入库却不回写条目状态，系统性缺口而非一次性失误。与存量关系：12-01#可改进#1 完整登记，本条为恶化重述（约 13.6 小时→37.7 小时）不另立项；知识页规则 6 的 worktree 车道/明示认领提请仍挂人工决策。结论：盘点时点判定输入齐备，一行回写逻辑即可收口，够格直接起草。
  - 建议：周期盘点发现升级条目对应信号清单文件已全部入库或移除时，自动附「标的物已消解」注记并降级为已解待确认（附 commit hash 佐证）；至少每日自省摘要以「已解待确认」标注替代「未处理」。

- **回归白名单缺口 20 天，修复批次再零回归入树**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：fenix-dsh-session-grouper 与 fenix-dsh-session-advanced-search 两插件的 vitest 套件仍不在回归白名单（自 11-12 契约扩编起 20 天未收），本窗 12-02 01:18 合并的 code-fix 批次（提交 a3b8b79，6 条台账修复）再触及 session-grouper/src/host/migrator.ts 76 行改动——又一次零插件面回归执行入主树；复发敞口=每轮触及被修插件的修复继续无回归门。
  - 证据：a3b8b79 diff stat 触及 brand-fenix/client.js、chat-polish/client.js、dashboard-bridge/src/client/index.ts（白名单内）、session-grouper/src/host/migrator.ts（白名单外 76 行）四文件（git show 核实）；.fenix/verify.yaml regression.cmd（57~65 行）现仍仅含 cc-import 与 dashboard-bridge 两包（读核实）；verify_contract（验证契约检查器）的 regression_coverage_gap（回归覆盖缺口）WARNING 本窗又两发（fenix-harness.log 12-01T17:09:44Z 与 18:01:07Z，即本地 12-02 01:09/02:01），留存日志 51 条（fenix-harness.log 39 + fenix-harness.log.1 12）。
  - 调查评估：问题源：2026-11-12 验证契约扩编只做一半（prepare 收编装配、regression 漏收编测试执行）。沿 12-01#可改进#4 恶化重述不另立项：增量=缺口 19→20 天、留存 WARNING 37→51 条、再一批修复实例（session-grouper migrator.ts 76 行零套件执行入 main；此前实例为 12-01 01:09 的 d5e5ba3 与 11-30 01:18 的 cbdc694）。已核实该插件 tests/ 目录 10 个测试文件在盘（ls 核实）、检查器 MUST 级提示（自文本载明「MUST 同步在 regression 注册 install+test 条目」）持续零处置。根因定性沿用既有条目，一行级白名单补录即可闭环。结论：确定性小改，无需新立项。
  - 建议：regression.cmd 补 fenix-dsh-session-advanced-search 与 fenix-dsh-session-grouper 的 install+vitest 条目（--frozen-lockfile --prefer-offline 先例已在同文件），或按插件目录动态发现 vitest 套件；SPEC 收编 checklist 增「回归白名单注册」项防再犯。

- **API 停滞双越线零告警，记账半已闭合告警半缺**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：接受 · 删除：是
  - 影响：本窗评审与修复两件 run 全部带停滞：code-review-1796144465 停滞 4 轮合计 356.3 秒、占其墙钟 519 秒的 68.6%，code-fix-1796144984 停滞 2 轮合计 195.4 秒（单轮最大 122.3 秒）——前者双越既有建议告警线（单 run 累计 >300 秒、占墙钟 >50%）而信号面零告警；复发敞口=每轮大上下文 run 继续静默白等 5~6 分钟。
  - 证据：fenix-harness.log 12-01T17:09:44Z 汇总行「run code-review-1796144465: 21 rounds, median 2.4s, max 112.9s, stalls>60s=4 (19%), stall_total=356.3s, warning=0 info=0」与 17:19:01Z「run code-fix-1796144984: 65 rounds, stalls>60s=2 (3%), stall_total=195.4s, max 122.3s」（回源核实，与数据摘要第 6 节逐位一致）；4 轮停滞时长 90.6/85.0/112.9/67.8 秒全部落 60~120 秒区间零事件行，code-fix 件单轮 122.3 秒触发 api_round_stall（单轮 API 往返超 120 秒停滞事件）info 级事件行（17:16:53Z）但 info 不进信号面；admin_alerts.json 窗口内仅蒸馏欠账 1 条信号；两 run 终态 success。
  - 调查评估：问题源：每日凌晨周期评审→修复链的过程性停滞观测告警面。沿 12-01#可改进#5 恶化重述不另立项，本窗两处增量：其一（已闭合的半边）终态 run_metrics 已如实透传 latency_stalls/latency_max/stall_details（含各停滞轮 request_bytes 331KB~811KB 与 provider=bigmodel.cn，usage_source=final_result_backfill）——历史「终态记账清零」缺口不再复现，离群初筛数据在位；其二（未落地半边）code-review 件 356.3 秒/68.6% 双越 12-01 条目建议的 warning 线，分级告警仍未实现。停滞根因维持形态层结论（停滞轮请求体均大且随上下文增长；服务端长上下文 prefill 与网关排队两假说并存，token 级规模留痕被日志脱敏，现有证据不足以裁决单因，不单独归因）。结论：数据半已就位、只差告警半边，够格直接起草。
  - 建议：run 收尾时单 run 累计停滞 >300 秒或占墙钟 >50% 即打 warning 信号进 admin 信号面（本窗 code-review 件 356.3 秒/68.6% 当轮即中）；60~120 秒停滞轮计入 info 计数不再静默。

- **蒸馏欠账滚至 33 天，major 催办零处置延续**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：dashboard-bridge 能力域知识页欠账自 10-30 登记起 33 天未补（32→33 天），窗口内新 major 催办 1 条、现存该型台账 10 条全 major 全部未处置；复发敞口=每欠账日再 +1 条 major 告警，涉及 dashboard-bridge 的新工作持续无知识页可查。
  - 证据：信号 fbf971a9112d（knowledge_distill_retry_stale，蒸馏重试台账欠账超期扫描信号，本地 12-02 00:02 major，现读 handled=False）description 自述「2026-10-30-add-dsh-dashboard-bridge（登记 2026-10-30，欠账 33 天）」；.fenix/todo.md 重试跟踪行仍未勾选（读核实）；admin_alerts.json 现存该型 10 条全部 major 且 handled=False。
  - 调查评估：问题源：knowledge-distill 车道（归档 SPEC 知识页自动蒸馏）对 10-30 归档件 add-dsh-dashboard-bridge 的重试欠账。沿 12-01#可改进#3 恶化重述不另立项：增量=欠账 32→33 天、现存 major 台账 10 条零处置（数据摘要第 3 节处置记录 0 条）。根因定性沿用既有条目链（11-16 起多窗核实）：知识队列自述「给人看的队列，不进任务门禁」，无自动消费者，信号分级在加码而无人接手；止血路径已核实在位（归档目录已入库 e5edd76，按 sources=git: 页首注释——知识页以 git 路径标注蒸馏来源的合规形态——补蒸馏预计一轮过）。结论：人工一次补蒸馏即断链，机制改动沿既有条并案。
  - 建议：admin 周期处置轮按 sources=git: 注释合规形态补蒸馏 dashboard-bridge 域并勾销 todo.md 重试跟踪行；幂等标记落盘与超期自动重派两项机制改动沿既有条并案立项。

- **体检简写引用误报第 6 天，待人工孤项维持**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：chat-polish 能力页的简写引用误报自 11-27 首报起第 6 天仍占待人工档（体检发现后等待人工处置的报告档）唯一孤项，人工每次消费待人工档都需重复核查这条已知假阳性；复发敞口=每日体检继续产出同一条误报。
  - 证据：12-02 00:02 体检报告（读 .fenix/knowledge_audit_report.md 核实）：结论「通过」、修 0/转写 0/待人工 1，待人工项即 chat-polish-feature-toggles.md「锚点悬空: tests/v0.2.2-baseline.css」——插件目录相对简写，文件盘上实存于 fenix-dsh-chat-polish/tests/ 下；体检留痕提交 428924c（12-02 00:02）。
  - 调查评估：问题源：知识体检锚点检查判据（check_anchor_references，core/knowledge.py:813，11-29 既有条目已核至源码行：行内反引号简写 token 被按仓库根相对路径解析）。沿 12-01#可改进#6 恶化重述不另立项：增量=5→6 天、待人工维持 1（孤项即该误报，另一项 dsh-plugin-rollout.md marker 缺失已于早前人工补齐）、判据零改动。一行判据修正通路已由「尾斜杠目录级引用放行」先例验证可行。结论：消掉该误报后待人工档清零。
  - 建议：沿既有条目执行：check_anchor_references 对行内反引号简写 token 增插件目录相对解析（或对插件内简写前缀放行）。

- **任务板锁文件第 7 份滞留 35 小时静默**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：复发敞口：每个新 SPEC 目录都会再生一份 .tasks.md.lock（tasks.md 写并发锁的伴生锁文件）且永不被回收——第 7 份（add-sidebar-tabs-toggle）自 11-30 15:21 产生已滞留约 35 小时，低于告警阈值故零告警静默滞留，持续污染每次 git status 状态面。
  - 证据：会话起始 gitStatus 快照唯一 untracked 散件即 spec/changes/add-sidebar-tabs-toggle/.tasks.md.lock；机制源码 fs_utils.py with_file_lock（177-222 行）建锁不 unlink、.gitignore 无该模式（12-01#可改进#2 已核至源码行，本窗快照复核仍在）。
  - 调查评估：问题源：spec/changes 任务板写点的锁原语（flock 互斥需要持久锁文件本体，释放后 unlink 有锁 inode 竞争风险，属正确形态）。沿 12-01#可改进#2 恶化重述不另立项：增量=滞留 10.5 小时→35 小时，机制面零变化——admin_monitor 已备 ignore_untracked_stray（追加 .gitignore 的 untracked 族裁决选项）且盘点对 ignored 路径有豁免口径，修复输入齐备只差一行规则。结论：一行 .gitignore 收口整个家族。
  - 建议：.gitignore 增 spec/changes/*/.tasks.md.lock（盘点对 ignored 路径已有豁免口径，一行根治复发）；不得采用锁释放后 unlink 方案（引入锁 inode 竞争）。

## 2026-12-03
### 知识真相源
- audit 待人工发现：spec/knowledge/domains/sidebar-navigation/sidebar-menu-order.md：锚点悬空: deepseek-ai/dsh-client-ui-sidebar

## 2026-12-07

### 浪费
- **磁盘满杀死守护进程链，自动化停摆73.5小时静默无告警**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：磁盘写满导致 Fenix 守护进程链整体停摆 73.5 小时（12-03 15:29 → 12-06 17:00 本地），期间 3 个每日自省周期（12-04/12-05/12-06 凌晨）、每日周期代码评审、admin 处置轮全部未运行，推送续推冻结——本回顾窗口被迫拉长到约 4 天，且停摆全程零告警零通知，只能靠人工碰巧发现。
  - 证据：supervisor.log（守护进程管理器日志）2026-12-03T07:29:21Z 两行：「fuse alert write failed (non-blocking): [Errno 28] No space left on device」（熔断告警因磁盘满连写都失败）与「supervisor exiting (exit_code=75)」，下一次「supervisor starting」迟至 12-06T09:00:27Z（间隔 73.5 小时）；fenix-harness.log（daemon 主日志）中 12-04/12-05 两天日志零行（grep 计数 0）；run 编号断档 admin-dsh-plugins-1796281744（12-03 主树散件处置轮）→ code-review-1796547639（12-06 周期评审）跨 73.3 小时；push 第 3 次重试按 attempt 1/3 日志自述退避本应在 12-03T07:24Z 前后执行，实际 12-06T09:00:48Z 才跑（被停摆推迟 73.5 小时后仍失败）；当前磁盘 / 28%、/mnt/docker-nvme 34%（df 实测），而 .fenix 全量仅约 134M 量级（du 实测）——12-03 写满瞬间的填充源已不可考。
  - 调查评估：问题源：承载 Fenix 的 / 文件系统被写满（填充者未定——.fenix 量级不符，docker 镜像/journal 等宿主面未核，多假说并存不裁决）。已核实事实链：supervisor（守护进程管理器）在 ENOSPC（磁盘无剩余空间）下连熔断告警都写不出去、随即 exit 75 退出，Fenix Harness（框架常驻守护进程）连带死亡，直到 12-06T09:00:27Z 被外部启动（谁启动未留痕，未核实）。根因归属：磁盘写满是外因，但「告警通道与被监控资源同一块盘、同生共死」加「supervisor 退出 73.5 小时无 systemd Restart 兜底生效」是系统性缺口——.fenix/systemd.env（systemd unit 环境文件提升稿）在位说明 systemd 部署形态在用，而 exit_code=75 未被自动拉起（unit 现值未核实）。与存量关系：spec/changes 活跃区 14 个 spec 与知识库 7 个能力域均为 dsh web 功能面，无基建守护类条目可复用。结论：约 3 天自动化产能归零是本窗最大单笔浪费，存活性看门狗缺口够格立项（见可改进对应条）。
  - 建议：SPEC 立项「自动化存活性带外看门狗」：systemd unit 补 Restart=on-failure（覆盖 exit 75）；磁盘水位 80%/90% 预警走带外通道（本机 agently-mail/wechat 基建已在）；每日自省缺失 ≥2 天由独立 cron 探针带外通知；同时人工回查宿主 journal/du 历史以锁定 12-03 填充源。

- **15个run停滞白等40.6分钟，越300秒告警线仍零告警**
  - 自进化：问题成立 / 建议不合理 / — 不需要
  - 影响：窗口内 15 个 run 共白等 API 停滞约 2434 秒（约 40.6 分钟），planner-judge（裁决）车道最重——6 个 run 合计 1074.4 秒、单轮最长 180 秒；其中 2 个 run 已越过既有自省条目建议的 warning 告警线（单 run 累计停滞 >300 秒）而告警面仍零输出，大上下文 run 的白等持续静默发生。
  - 证据：数据摘要第 6 节 api-stall 聚合 15 行逐行加总=2433.9 秒；impl-add-float-maximize-and-session-resume-1796279025-a1（浮窗最大化 spec 第 4 轮实现件）终态 run_metrics（run 量化账）：stall_total=527.7s / 2664s 墙钟=19.8%、6 轮停滞 68~110 秒、warning=0 info=0（fenix-harness.log 12-03T07:08:09Z 汇总行回源核实）；planner-judge-add-float-maximize-and-session-resume-1796277650-a1（裁决 run）停滞 3 轮合计 383.7 秒、单轮 180 秒（摘要第 6 节）；两件均 >300 秒线而零告警。
  - 调查评估：问题源：处置 add-float-maximize-and-session-resume（浮窗最大化与会话自动恢复插件包）交付链时的 provider 侧延迟。已核实：停滞轮请求体随上下文增长（impl 件 6 轮 request_bytes 448KB→1442KB 逐轮留痕在 run_metrics 的 stall_details），且全部 run 仍成功收尾（28/29）——损失形态是纯墙钟白等而非报废。根因维持形态层结论（服务端长上下文 prefill 与网关排队两假说并存，token 级留痕被日志脱敏，现有证据不足以裁决单因）。与存量关系：沿 12-01/12-02 自省既有条目链「API 停滞双越线零告警」——该条已标 ✓值得立项且处理=接受，本窗新增两个越线实例（527.7 秒、383.7 秒）恰证明 warning 分级至今未落地，属既有缺口的续拍证据，不重复立项。结论：白等损失随大上下文 run 增多而放大，只差告警半边即可当轮可见。
  - 建议：沿既有条目落地：run 收尾时单 run 停滞 >300 秒或占墙钟 >50% 即打 warning 进 admin 信号面（本窗两件当轮即中）；planner-judge 车道可另设车道级日累计阈值（本窗 1074 秒量级）。

### 失误
- **12-06五次重启杀在飞双run，自省产物完整却被弃**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：待处理 · 删除：是
  - 影响：12-06 晚间运维重启风暴（supervisor 五次起停）杀掉两个在飞 run：每日周期代码评审与 12-06 每日自省均在约 270 秒处被 SIGTERM（Exit 143）；自省产物四节齐全且已完整写出却被判失败改名 .failed 整份丢弃，其中四项发现（push 滞留、verify.yaml 未提交、五条告警挂账、token 预算 114M 穿透）零消费者——直接后果是 push 滞留从 42 恶化到 52 个提交无人察觉。
  - 证据：supervisor.log 12-06 五次「supervisor starting」（09:00:27Z、09:09:32Z、10:18:26Z、13:01:16Z、14:36:48Z），其中仅 10:18 一次有留痕原因（daemon 自愈「持旧代码且连续空闲 601s」）；09:05:06Z「shutdown signal received — SIGTERM daemon for supervisor exit」后 fenix-harness.log 09:05:10.084Z「Sent SIGTERM to running agent: code-review-1796547639 / review-2026-12-06」两连发，两 run 档案均以「interrupted: daemon shutdown」+「Exit code: 143」（143=128+15，进程终止信号）收场（runs/archive 两 jsonl 尾部核实），被杀时刻两 run 各带 8 连发 429 限流重试在身；review-2026-12-06（12-06 每日自省会话）48 turns 含 1 次 Write，产物即盘上 self_review_out-review-2026-12-06.json.failed——结构合法、waste/mistakes/improvements/resolved/summary 齐全（我完整解析核实）；fenix-harness.log 09:05:10.5Z「每日自省失败：2026-12-06」WARNING；todo.md 现存最后一节为 12-03（无 12-06 节）；13:01 与 14:36 两次 bounce 时在飞 agent 为零（SIGTERM-to-agent 计数 0），仅 09:05 一次有伤亡。
  - 调查评估：问题源：12-06 17:00-22:36（本地）的人工运维会话——重启、项目路径迁移（/root/dsh-plugins 符号链接化指向 /mnt/docker-nvme/root/dsh-plugins，readlink 实测）、同期告警 8c0920a1819b（arbiter/repair 车道环境不可用：claude CLI 探针 13:02-14:35Z 不可达后自动关闭）——执行时未先等待在飞 run 收工。已核实事实：supervisor 的「退出」路径对在飞 agent 即时 SIGTERM 零等待，而「计划内重启」路径有 300 秒排水窗（重启前等待在飞 run 收工的宽限窗，10:18 一次 Drain 日志在位）——同一守护层两条停机路径保护力度不一致；被杀的评审 run 由 admin_monitor（守护内台账监控器）走「error 收场抢救落账」捞回 3 条台账但自记「部分覆盖待核销（未做全仓快照核销）」，即 12-06 周期评审以残卷收场且未重派。根因归属：bounce 本身是运维操作（外因，且五次起停仅一次留痕原因，restart_history 仅 1 条自愈记录），「退出路径不排水」与「产物合法仍丢弃」是框架侧系统性缺口。与存量关系：10-16 既有条目闭环的是「重启打断自省后终态误记 success」的记账缺陷，本窗终态已正确记 failed（前缺陷不复现）；「产物整份丢弃」是其未登记的后一半（见可改进对应条）。结论：运维窗口与自动化共存需要排水纪律加产物收编，两者均为小改。
  - 建议：①运维会话前先查 dashboard 在飞 run，或统一走计划内重启路径（享受排水窗）；②supervisor 退出路径复用排水窗（等待或正确记账中断在飞 run）；③重启原因一律落 restart_history（本次五次起停仅一次留痕）；④shutdown-interrupted 的自省 run 若已写出合法产物 JSON 则照常收编（详见可改进条）。

- **push三连败静默放弃，52个提交滞留本地4.6天未上远端**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：待处理 · 删除：是
  - 影响：本仓 main 领先远端 52 个提交（含浮窗最大化 spec 全部交付链、运维徽标修复 57f8301 与多个自进化回写）滞留本地约 4.6 天未上 GitHub（自 12-02 10:48 最后已知成功推送起）——全部成果为单机孤本，spec add-float-maximize-and-session-resume 状态停在 done（完成待推送）而非 pushed，且前轮自省已报 42 个提交后继续恶化 10 个无人发现。
  - 证据：STATE.md（规格状态账）该 spec error 字段自述「! [rejected] main -> main (fetch first)…[push_attempts=3] [push_source=auto] [push_failed — 已停止自动重试]」；fenix-harness.log 三败可回源：12-03T07:13:33Z attempt 1/3 被拒（日志自述 next retry +300s）、07:19:02Z 第二次续推投递（随后同因被拒）、12-06T09:00:39Z 重启后续推投递 → 09:00:48Z「Push retries exhausted (3/3)」加 push_failed 信号写入 admin store；git 实测：ls-remote 远端 main=99729f2（该提交不在本地历史，merge-base 校验失败）、fetch --dry-run 显示 dc4f7c4..99729f2 待整合、rev-list --count origin/main..main=52、origin/main 本地引用停在 dc4f7c4（2026-12-02 10:48+0800）。
  - 调查评估：问题源：spec add-float-maximize-and-session-resume（浮窗最大化与会话自动恢复插件包）收尾推送时远端已被外部推进（远端存在本地缺失的新提交，来源未核实，疑为用户另一台机器推送）。已核实事实：「fetch first」拒绝属需要先 fetch 加整合才能消除的永久性错误，而重派逻辑把它当普通失败计数，3 次预算（300 秒退避）全部烧在同一种不可自愈错误上后静默放弃；期间叠加 12-03 磁盘满停摆把第 3 次重试推迟了 73.5 小时；放弃后仅 ERROR 日志加 push_failed 信号（admin 信号面条目），该信号现不在告警 store、窗末摘要第 3 节计 0 条——失败后没有任何会被消费的挂账面。根因归属：远端分歧是外因，「永久性错误按临时错误退避烧预算」加「失败信号无消费闭环」是系统性缺口。与存量关系：前轮（12-06 被丢弃的）自省产物已完整登记本问题并建议人工 pull --rebase 收口，因产物被弃零消费者，属同因恶化的新实证；spec/changes 活跃区与知识域均无 push 韧性相关条目。结论：52 提交收口是当前第一优先人工动作（fetch 后 rebase 或 merge 整合远端 99729f2 再推，远端内容未知需防冲突），机制面另立 SPEC（见建议）。
  - 建议：人工立即：git fetch origin && git rebase origin/main（冲突则改 merge）&& git push，收口后核对 STATE 该 spec 转 pushed；SPEC 立项：push 拒绝按类分治——非快进类不计重试预算、自动尝试 fetch+整合兜底（冲突转人工队列），push 失败滞留 >1 小时打 escalation 告警。

### 可改进
- **磁盘满即全面失联：无水位预警无带外看门狗**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：复发敞口：磁盘再写满时，熔断告警（资源异常时 supervisor 写的告警文件）与被监控资源同盘同灭、supervisor 退出后无任何带外拉起或通知——复发即重演本窗 73.5 小时全静默停摆（约 3 天自动化产能加 3 个自省周期），且只能靠人碰巧发现。
  - 证据：supervisor.log 2026-12-03T07:29:21Z「fuse alert write failed (non-blocking): [Errno 28] No space left on device」加「supervisor exiting (exit_code=75)」，下一次启动在 12-06T09:00:27Z（fenix-harness.log 12-04/12-05 零行佐证全程无活动）；当前 / 28%、/mnt/docker-nvme 34%（df 实测，短期风险低但机制缺口常在）；12-03 写满瞬间的填充源已不可考（.fenix 全量约 134M，非主因）。
  - 调查评估：问题源：守护进程栈自身的存活性治理。已核实：systemd 部署形态在用（.fenix/systemd.env 自述 unit EnvironmentFile 引用在位，且 /root/dsh-plugins 已符号链接到新路径、路径引用仍可达），但 exit_code=75 退出后 73.5 小时无人拉起——是 systemd 无 Restart 策略还是 unit 未接管，unit 现值未核实；告警唯一出口是本地写盘，ENOSPC 时必然与信号同灭。根因归属：系统性缺口（监控面与故障面共纸，无带外第二通道）。与存量关系：Fenix Harness 已有「陈旧自愈」（daemon 持旧代码且空闲 601 秒即 touch restart_request 触发优雅重启，12-06T10:18:20Z 日志核实）——代码陈旧有自愈而进程死亡无外救，属互补空白；spec/changes 活跃区与知识域无相关条目。结论：确定性小改加带外通道复用，够格立项。
  - 建议：SPEC 立项：①systemd unit 补 Restart=on-failure/always（覆盖 exit 75）；②磁盘水位 80%/90% 两级预警，写盘失败自动降级走带外通道（agently-mail/wechat 基建已在）；③独立于 Fenix Harness 的 cron 探针：自省产物缺失 ≥2 天或 daemon 心跳超龄即带外通知。

- **被中断自省的完整产物应收编进todo而非丢弃**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：待处理 · 删除：是
  - 影响：复发敞口：每次停机或重启打断自省 run（本窗实证一次）都会把已完整写出的回顾产物整份丢弃——本次四项发现（push 滞留 42→52 恶化、回归白名单修复滞留 verify.yaml 未提交、五条升级告警挂账、token 预算 114M 穿透）零消费，仅 push 一项的漏拦就放大了 10 个提交的滞留。
  - 证据：run review-2026-12-06（12-06 每日自省会话）档案尾部：48 turns、工具 24 次含 1 次 Write、interrupted 于 daemon shutdown、Exit 143；其产物 self_review_out-review-2026-12-06.json.failed（正常产物名加 .failed 后缀）为结构合法的完整 JSON（date/waste[1]/mistakes[3]/improvements[1]/resolved/summary 齐全，我解析核实）；fenix-harness.log 09:05:10.5Z「每日自省失败：2026-12-06: [shutdown-interrupted] claude CLI failed: Exit code: 143」；todo.md 无 12-06 节（最后一节 12-03）。
  - 调查评估：问题源：每日自省（本车道）的产物收编门。已核实：判废依据是 run 终态（error）而非产物质量，产物改名 .failed 后无任何消费者路径——而回顾 JSON 内容在 Write 落盘时即已定稿，与终态如何被打断无关。根因归属：系统性缺口（以终态代产物质量做收编判定）。与存量关系：10-16 既有条目闭环的是「中断 run 误记 success 终态」的记账缺陷，本窗终态已正确记 failed、前缺口不复现；本条是其未登记的后一半——记账修对了，产物面还在整份倒掉已完成的工作。结论：小改即可把单次中断损失从「整轮自省报废」降到「标记 partial 照常入账」。
  - 建议：自省收编门改双验：终态 success 直接收编；终态 interrupted/error 时若产物 JSON 存在且结构合法（date、四数组、summary 齐全）也收编并标注 shutdown-interrupted-partial，仅产物缺失或非法才判失败重派。

- **五条升级告警与push失败信号消失无留痕，审计链断裂**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：复发敞口：告警与信号从挂账到消失全程无轨迹——12-06 晨间还在账的五条 escalation（升级人工告警：token 预算三级、daemon 持旧代码悬空超时、主树散件各一）与 12-06T09:00:48Z 写入的 push_failed 信号，窗末均已不在告警 store，归档区零 12 月条目、处置记录 0 条；任何「曾告警后来去哪了」的审计都无法回查，静默清理将永不可发现。
  - 证据：12-06 被弃自省产物（self_review_out-review-2026-12-06.json.failed）evidence 字段载明 12-06 09:0xZ 时五条 escalation created 2026-12-03T04:28~07:12Z、handled 均 False（在账）；现读 admin_alerts.json（告警在账账本）仅剩告警 8c0920a1819b（arbiter/repair 车道环境不可用升级，handled=True，14:35:26Z auto-resolve）一条；admin_alerts_archive.jsonl（告警归档账）451 行中含「2026-12」字符串零条、末条 created 2026-11-24；admin_alerts_narrative/ 目录为空；本窗数据摘要第 3 节「信号 0 条、处置记录 0 条」与 fenix-harness.log 12-06T09:00:48Z「push_failed 信号已写入 admin store」互斥。
  - 调查评估：问题源：admin 告警面的生命周期记账。已核实消失事实但消失机制未定——12-06 五次 supervisor 起停（多次非计划退出）与消失时间窗耦合，假说有三：启动时 store 重建或裁剪、滚动保留期清理、信号桶与告警桶生命周期不同，现有证据不足以裁决单因（未定、多假说并存，不作方向性修复建议）。根因归属：无论哪种机制，终态迁移不落归档即违反自身审计链设计——归档账自 11-24 后再无新条目而告警活动持续发生，形态上已断流。与存量关系：12-06 被弃自省已把「五条告警滞留 73.8~76.5 小时无人收口」列为基础事实，本条补其后半段「消失也无痕」；与 12-02 既有条目「升级条目缺龄期提醒」互补（那条管没人处理，这条管处理或消失不留痕）。结论：先取证再修，机制裁决依赖重启前后 store 快照留存。
  - 建议：①告警与信号的任何终态迁移（handled、删除、裁剪）必须写 admin_alerts_archive.jsonl 并带 handled_by/reason/时间戳；②启动时若需重建或迁移 store，先把旧 store 原子改名留存一份再写新；③下一窗口若复现即对比重启前后 store 快照裁决上述假说。

## 2026-12-08
### 知识真相源
- audit 语义项转写失败：contradiction（spec/knowledge/domains/maintree-stray-wip/stray-wip-disposal.md × spec/knowledge/domains/maintree-stray-wip/stray-wip-disposal.md），请人工核查

## 2026-12-09
### 知识真相源
- audit 疑点升级待人工（聚合）：2 条待人工仲裁（最长龄期 18 天），请人工按指纹在 .fenix/knowledge_audit_arbitration.json 登记仲裁决定（fingerprint/decision/decided_at/note），框架检查点自动消费后恢复自动复核（已降频为每周一拍、欠账仍在）

## 2026-12-10

### 浪费
- **连续两天自省产出被收编门整份吞掉，11条发现零消费**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：近两天（12-08、12-09）每日自省 run 都成功写出完整回顾，却在收编时被整份丢弃：12-08 件 5 条发现（run 自述 987 秒）、12-09 件 6 条发现（约 7 分钟、498KB 转录），合计 11 条发现零消费，其中「回归门假绿」「收编门自身缺陷」两个关键发现只存在于 run 转录里。
  - 证据：fenix-harness.log 两条跳过记录「todo.md 当日节已存在，跳过追加」（2026-12-07T18:18:48Z 与 2026-12-08T18:09:07Z，即本地 12-08/12-09 凌晨自省收编时刻；更早同因还有 12-02T18:10Z 吞 12-03 轮、11-12T18:12Z 吞 11-13 轮）；我从 run 档案 .fenix/runs/archive/review-2026-12-08.jsonl 与 review-2026-12-09.jsonl 完整追回两份被吞 JSON 的 Write 内容（waste/mistakes/improvements 标题俱全）；todo.md 的 12-08/12-09 节仅有 audit 通知小节、无任何回顾条目；产物文件 self_review_out-review-2026-12-09.json 已被收编流程消费删除，盘上不存在。
  - 调查评估：问题源是本车道（每日自省）的收编链。已核实机制：knowledge audit lint（知识真相源每日体检）在有升级发现时于 00:0x 先往 todo.md 写「## <日期>」节——提交 63f163f（12-09 00:04）diff 实证其新建了 12-09 节——自省 02:0x 收工后收编门见当日节已存在即整份跳过。根因：框架源码 /root/fenix-harness/core/self_review.py:3339-3340 注释自述该防重门为「状态文件丢失重跑」场景设计，判定只查日期节存在、不含写方身份，未料 audit 是第二个建节写方，属系统性缺口而非一次性失误。与存量关系：12-07#可改进#2（被中断自省的完整产物应收编进 todo 而非丢弃）是同族「合法产物被弃」的终态弃半边（12-06 件 11KB 产物至今原样滞留盘上，我核实 self_review_out-review-2026-12-06.json.failed 仍在），本条是节头撞车弃半边，互补不重复；被吞的 12-09 轮已自行发现此 bug 并写成条目，条目随产物同亡，本条为首个落账登记。结论：audit 连续 3 天有升级发现、缺陷连续 2 天实吞（历史共 4 次），自省反馈链在有 audit 发现的日子恒定失效；12-10 audit 未新建 12-10 节（提交 b60e0e5 仅改写 12-09 节通知行，diff 已核），本轮回顾可正常落账。
  - 建议：修复前的过渡止损：把收编结果「已追加：否（当日节已存在）」从 INFO 日志升级为显式挂账告警，并在当日补写一条人工可见的发现摘要，避免再有产出静默归零。

### 失误
- **收编防重门误判audit建节为重跑，连吞三轮回顾**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：待处理 · 删除：是
  - 影响：系统性缺陷已造成 4 次回顾整份丢失（11-13、12-03、12-08、12-09）：只要 audit 当日有升级发现（12-08 起连续 3 天如此），当天自省产出必然被吞，自省反馈链在「audit 有话说」的日子恒定失效，且失败仅留 INFO 级日志、无任何挂账面。
  - 证据：跳过日志 fenix-harness.log 三条（12-02T18:10:24Z「2026-12-03: todo.md 当日节已存在，跳过追加」、12-07T18:18:48Z「2026-12-08: …」、12-08T18:09:07Z「2026-12-09: …」，另有 log.1 中 11-12T18:12:50Z 同因）；git show 63f163f（12-09 00:04）diff 实证 audit 通知在自省收编前 2 小时新建当日节；框架源码 self_review.py:3339「真追加与当日节撞车跳过可分辨」及 2615 行防重场景注释。
  - 调查评估：问题源是本车道收编门与 audit 通知写方共享 todo.md 日期节头。已核实事实链如上：防重门设计场景是「状态文件丢失后的当日重跑」，判定粒度是日期节存在性，而 audit 写方（evolution.write_todo_marker 族）恰好也用日期节承载通知，两写方无协调。根因归属：系统性缺口，非一次性失误。与存量关系：与 12-07#可改进#2 同族互补（那条管终态弃、这条管撞车弃），活跃区与归档区无收编门相关 SPEC，无重复立项。结论：修复方向明确且小改——并入式追加；当日（12-10）audit 恰未建当日节（b60e0e5 只改写 12-09 节内通知行），本轮产物已正常落账，恰成修复前的对照样本。
  - 建议：框架进化立项：收编门改并入式追加——当日节已存在时把回顾小节并入该节（按回顾内容标记做幂等去重），仅当节内已存在本轮回顾时才跳过；audit 通知写方可改为不占日期节头的流水小节作为配套。

- **回归门假绿七连：命令exit=1七次门七次判全绿**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：待处理 · 删除：是
  - 影响：本窗最重失误（承被吞的 12-08 轮定性并恶化）：每日周期回归门自 12-06 起七次运行全部命令 exit=1 而七次判 passed——session-grouper 套件 12/69 红拦不住、session-resume 套件整轮未执行，会话插件族的回归拦截已失效 4 天，宿主接口再变时门不再提供任何保护。
  - 证据：门自留机器铁证 .fenix/regression/last-run.json（12-10 02:01 运行）：status=passed、exit_code=1、total=234 三者同体共存（234 全部计自 bridge 专用 junit.xml）；fenix-harness.log 2026-12-09T18:01:18Z 自述判定规则「回归命令非零退出（exit=1）但 JUnit XML 可解析且无失败，按解析结果判 passed」；「回归命令非零退出」告警行 fenix-harness.log 全量 grep 共 7 次（12-06×3、12-07×2、12-08×1、12-09×1）；.fenix/regression/ 目录 junit-session-grouper.xml 的 mtime 停在 12-07 02:02（其后各轮命令在 grouper 步被 set -e 中断，junit-session-resume.xml 自此不再产出），junit-advanced-search.xml 为 12-10 02:01。
  - 调查评估：问题源是 12-05 spec evo-add-plugin-regression-whitelist 对 .fenix/verify.yaml regression 段的白名单扩链（工作树 +26 行未提交但运行时生效）与门判定面、读取面的双重错配：其一判定规则「退出码不改判」（门日志自述），其二门读取面钉死 output 指定的 bridge 单套 junit.xml、白名单其余 4 套件的 junit 不进判定，其三命令 set -e 使首个红套件 grouper 之后的 resume 静默跳跑。根因归属：系统性——扩链改了命令面而未同步扩判定面与读取面。与存量关系：该缺陷由被吞的 12-08 轮首报（时为五连）、被吞 12-09 轮复核至六连，因吞条目 todo.md 至今零登记，本条为首个落账并复核实测七连；grouper 套件红的根因（宿主内嵌 dsh-session-persistence-jsonl 升 0.2.2-rc.5 后 default 导出消失）已由 maintree 台账 12-07 增补蒸馏，不重复归因；台账为防「收编即日红」设的 verify.yaml 收编时序前置（grouper 转绿方提交）与本缺陷互为放大——红既拦不住，白名单扩链的收编价值归零。结论：判定面与读取面修复是框架侧确定性小改，紧迫度高于一般改进。
  - 建议：框架进化立项：回归门判定改 exit_code 与 junit 解析双门（exit 不为 0 即 failed，除非命令显式声明容忍）；读取面扩为白名单全量 junit-*.xml 逐套件判定；白名单命令改逐套件独立子步（单套红不中断后续套件执行）；过渡期把 grouper 红按真红处置，测试适配车道按 maintree 台账 escalate 项由人工建立。

- **push滞留恶化至69提交，8天成果单机孤本待收口**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：（既有条目·恶化）本仓 main 领先远端 69 个提交（12-07 既有条目登记 52，其后被吞两轮记录 62、66），自 12-02 10:48 起 8 天未上远端，12 月全部交付链（浮窗 spec、知识蒸馏、处置台账、历轮自省）仍是单机孤本；唯一 done 态 spec（add-float-maximize-and-session-resume，完成待推送）持续无法转 pushed。
  - 证据：git rev-list --count origin/main..main=69，git ls-remote origin main=99729f2（与 12-07 条目所记同一远端头，分歧原样未动，本窗实时核实）；fenix-harness.log 2026-12-09T16:01:13Z（本地 12-10 00:01，窗口内）「todo.md git push 失败（降级 WARNING，commit 已产生；连续第 1 次失败）…behind its remote counterpart」——每日重试路径仍在撞同一永久性错误，且 12-08T16:04Z 同路径失败同样记「连续第 1 次失败」，连败计数跨日归零、升级幅度永不累积。
  - 调查评估：问题源承 12-07#失误#2（push 三连败静默放弃）未变：远端分歧（99729f2 不在本地历史）是外因，「fetch first」类永久错误被按临时错误退避重试是机制缺口。本窗新增两个形态证据：其一 todo/evolution 路径的每日重试同样败于 behind；其二重试计数跨日清零使「连败升级」永不触发——这是对原条目「烧预算后静默放弃」的补充形态。人工收口动作（fetch+整合+push）三日未执行，机制侧按类分治亦未立项。结论：既有条目确认恶化（52→62→66→69，后两值出自被吞轮转录），根因不变，不重复立项，按原方向催办并补两条机制要求。
  - 建议：人工立即执行原条目建议：git fetch origin && git rebase origin/main（冲突则改 merge）&& git push，收口后核对浮窗 spec 转 pushed；机制立项补两条：push 连败计数禁止跨日清零，behind 类永久错误跳过退避直接转人工队列并打 escalation 告警。

### 可改进
- **人工挂账三条链2-7天零响应，升级无带外触达**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：复发敞口：凡升级人工的裁决项，只要人不查看 dashboard、admin 台账或 todo，就无限期滞留——本窗实测三条链零响应：主树散件升级告警未处理且超 24 小时催办 3 条（龄期 2 天 8.2 小时、2 天 7.6 小时、31.5 小时）；knowledge audit 待人工 3 条（其中仲裁条目自 12-08 已 2 天，而指定仲裁入口文件 .fenix/knowledge_audit_arbitration.json 至今不存在；锚点悬空条自 12-03 已 7 天）；maintree 台账规则 6 的人工提请连续三轮（12-07/12-08/12-09 处置轮）维持挂起。
  - 证据：数据摘要第 3 节 3 条超 24 小时提醒（全为 maintree_stray_wip_stale 族）；.fenix/knowledge_audit_report.md（12-10 00:01）载「共 1 条待人工仲裁，最长龄期 2 天」及待人工明细锚点悬空；仲裁入口文件 cat 为空（文件不存在）；台账页 12-09 增补自述「规则 6 提请第 3 轮维持挂起」；admin store（.fenix/admin_alerts.json）现存 29 条告警其中 12 条未处理（8 条 signal、4 条 escalation，我读 store 核实），归档账 admin_alerts_archive.jsonl 的 12 月条目仍为零（451 行全为 12 月前，断流持续，12-07#可改进#3 维持有效）。
  - 调查评估：已核实：龄期展示与超 24 小时重复提醒机制已在位（数据摘要即证），处置轮对可自收口项的核查运转正常（12-09 轮催办 5/5 收口）；缺口纯在触达幅度——全部通知落在需人主动查看的面板、台账、todo 上，无人查看即恒等零消费。12-09 被吞轮得出同一结论（「人工提请 32 小时零响应，升级告警无带外触达」），与 12-07#可改进#3 互补：那条管「消失无留痕」，本条管「提醒了但无升级手段」。结论：带外第二通道是残余缺口，本机 agently-mail/wechat 基建现成，够格直接立项。
  - 建议：立项「人工挂账带外升级」：升级、仲裁、提请类条目龄期超 24 小时且当日无人工交互迹象时，经 agently-mail/wechat 带外推送一次（模板含龄期、指纹、裁决入口路径）；框架在 escalate 时顺手创建仲裁入口文件骨架（预填 fingerprint 等字段），把人工动作成本降到填三个值。

- **已完结spec空锁文件挂untracked台账10天无归宿**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：复发敞口：每个完结 spec 都可能遗留一个空 .tasks.md.lock（tasks.md 原子写的 flock 持久锚点文件，框架设计内产物）——现有 2 个分别自 11-30、12-02 起滞留（已 10 天、8 天），被 untracked 散件台账登记后既无升级也无归宿，且 .gitignore 无对应规则，后续每个 spec 都会再产一个。
  - 证据：.fenix/stray_untracked_registry.json（untracked 散件台账）条目 da75d604（指纹为改动路径集加 diff 哈希）文件清单即这两个锁文件，first_seen 2026-12-03T02:52:31Z，escalated_at 与 escalated_signal_at 均为空串；文件本体零字节，mtime 11-30 15:21（add-sidebar-tabs-toggle）与 12-02 10:48（add-sidebar-menu-drag-order），与两 spec 的蒸馏落库时刻（11-30 15:34、12-02 10:56，spec/knowledge/log.md 可核）紧邻；框架源码 core/fs_utils.py with_file_lock 用 open 加 flock 且不删除锁文件（持久锚点属设计）；.gitignore 中 grep 不到 lock 或 tasks 相关规则。
  - 调查评估：问题源是 spec 收尾链的卫生面，不是锁机制缺陷——flock 锚点文件残留无害且不应删除，错在没有任何一层认领它：gitignore 不收、untracked 台账登记后升级判定不覆盖（escalated_at 空置 7 天）、白名单为空。被吞的 12-08 轮已报过「空锁文件残留 8.5 天」但未落账。结论：gitignore 一行即可断根，属确定性小改；无需动锁实现。
  - 建议：.gitignore 增加 .tasks.md.lock 规则（形如 spec/changes/**/.tasks.md.lock 或全局通配），并在 untracked 台账白名单登记存量两条，此后盘点面不再携带幽灵件。

- **零触碰组指纹零演进仍每日全量取证，宜设快通道**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：待处理 · 删除：是
  - 影响：复发敞口：主树散件的人工车道一日不建立，处置轮一日一轮全量取证——第 41 度轮（12-09 18:25，run admin-dsh-plugins-1796811811，主树散件处置转录约 356KB）在内容指纹与第 40 度逐字节一致的前提下，仍重做逐文件 diff 比对、mtime 纳秒级考参和整套台账回写，等待期内每天重复一次。
  - 证据：台账页（spec/knowledge/domains/maintree-stray-wip/stray-wip-disposal.md）度数台账第 39、40、41 度连续三度记录「diff HEAD stat 逐文件一致」「四文件 mtime 纳秒同刻 2026-12-07T18:00:47」；.fenix/stray_tracked_registry.json 同指纹（0a1bcd4fcee7d15c，主树四文件散件 WIP 的内容指纹）suppressed_count=454、last_alert_at 与 escalated_at 同刻（2026-12-09T10:23Z），说明分钟级盘点轮持续抑制、处置轮逐日全量复核。
  - 调查评估：已核实：零触碰口径本身正确（规则 4/6），且台账已对 session-grouper 判据执行「三度同根因闭环不再复跑」的收敛——同一思路未推广到 bridge 组的取证面。内容指纹（改动路径集加 git diff HEAD 哈希）一致是「零演进」的充分判据，第 39 度已实证 autostash pop 批量重写 mtime 不扰指纹，此后逐文件比对与 mtime 考参不再产生新信息。与存量关系：maintree-stray-wip 域既有口径（规则 4/6）不含快速通道，属补口径而非改规则，不与已蒸馏规则重复。结论：等待人工期间可省每轮取证大头，指纹变化或人工车道建立时自动恢复全量取证即可。
  - 建议：台账页规则增补快速通道条款：同指纹零演进组自第 2 次确认起，处置轮仅比对内容指纹——相等即记一笔「零演进零触碰」并回写处置记录，跳过逐文件 diff、mtime 取证与组内复跑；指纹变化或人工车道建立即恢复全量取证。

## 2026-12-11

### 浪费
- （当日无）

### 失误
- **回归门假绿恶化至第8连，会话两套件拦截持续为零**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：每日周期回归门（daemon 凌晨 02:01 自动跑的全插件测试门）连续第 8 天命令失败却判通过：窗口末 12-11 02:01 一轮中 session-grouper 与 session-resume 两套件整轮未执行，会话插件族回归拦截已连续 5 天为零——宿主接口再变时门不再提供任何保护；复发敞口为每轮红套件继续静默跳跑。
  - 证据：门自留机器铁证 .fenix/regression/last-run.json（12-11 02:01 运行，时长仅 8.09 秒）：status=passed、exit_code=1、total=234 三者同体共存（234 全部计自 bridge 专用 junit.xml）；报告产物 mtime 实证中断位置——junit-session-grouper.xml 停在 12-07 02:02（第 5 天未产出）、junit-session-resume.xml 文件不存在，而 junit-advanced-search.xml 与 junit.xml 均为 12-11 02:01 新产出，即命令执行到 grouper 步即被 set -e 中断。
  - 调查评估：问题源：12-05 spec evo-add-plugin-regression-whitelist 白名单扩链与回归门判定面、读取面的错配（判定规则「退出码不改判」、读取面钉死 bridge 单套 junit.xml、命令 set -e 使首个红套件 grouper 之后静默跳跑）。已核实事实：本窗（12-11 02:01）实测为八连恶化，grouper 套件红根因（宿主内嵌 dsh-session-persistence-jsonl 升 0.2.2-rc.5 后 default 导出消失）已由知识域 maintree 台账 12-07 增补蒸馏，不重复归因。与存量关系：12-10 既有条目「回归门假绿七连」已落账并建议框架进化立项，但窗口内 spec/changes/ 14 目录与 spec/archive/ 2 目录均无判定面修复 SPEC 落地，建议零消费，本条为其恶化重述（七连→八连）。结论：修复是框架侧确定性小改且每日都在产生新损害，紧迫度高于一般改进。
  - 建议：框架进化立项（承 12-10 条目方向，本窗确认仍未落地）：回归门判定改 exit_code 与 junit 解析双门（exit 不为 0 即 failed，除非命令显式声明容忍）；读取面扩为白名单全量 junit-*.xml 逐套件判定；白名单命令改逐套件独立子步（单套红不中断后续套件执行）；过渡期把 grouper 红按真红处置，测试适配车道按 maintree 台账 escalate 项由人工建立。

- **push断链第4天未收口，单机孤本恶化至75提交**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：本仓 main 领先远端 75 个提交、自 12-02 10:56 起 9 天零上推，12 月全部交付链（浮窗 SPEC、知识蒸馏、admin 处置台账、历轮自省、todo 记忆）仍是单机孤本——本机磁盘故障即 9 天框架记忆全灭；窗口内又新增 6 个未推送提交，唯一 done 态 SPEC（add-float-maximize-and-session-resume，浮窗最大化与会话恢复插件，完成待推送）持续无法转 pushed。
  - 证据：git rev-list 实测 ahead/behind=75/1（fetch 后 origin/main 头 99729f2，即 12-02 的 manifest sync 提交，与 12-10 既有条目所记同一分歧头、原样未动）；本地领先提交按日分布 12-02×1、12-03×33、12-05×7、12-06×9、12-07×9、12-10×6、12-11×2 等；STATE.md 中 add-float-maximize-and-session-resume 条目 error 字段记录 push 三次被拒（remote fetch first）后停止自动重试（12-06）。
  - 调查评估：问题源承 12-07 既有条目（push 三连败静默放弃）与 12-10 恶化重述（69 提交）：远端分歧 99729f2（另一主机推入的提交，不在本地历史）是外因，「fetch first」类永久错误被按临时错误退避重试是机制缺口，且 12-10 条目实证连败计数跨日归零、「连败升级」永不触发。已核实：本窗实测 75（69→+6），分歧头未动，人工收口动作（fetch+整合+push）进入第 4 天仍未执行。与存量关系：12-10 条目自进化标记已判「不需要立项」、按原方向催办并附两条机制要求，本条为再次恶化重述（69→75、第 3 天→第 4 天），不重复立项。结论：人工一次 git fetch+rebase/merge+push 即可全量收口，每延一天多 6 个左右孤本提交。
  - 建议：人工立即执行既有条目建议：git fetch origin && git rebase origin/main（冲突则改 merge）&& git push，收口后核对 add-float-maximize-and-session-resume 转 pushed；机制侧两条要求同 12-10 条目（push 连败计数禁止跨日清零；behind 类永久错误跳过退避直接转人工队列并打 escalation 告警）。

### 可改进
- **audit矛盾疑点3天零仲裁疑似误报，自动复核停摆**
  - 自进化：问题部分成立 / 建议合理 / — 不需要
  - 影响：知识真相源每日体检（knowledge audit，框架对知识页做一致性与过期检查的车道）的 contradiction（规则互相矛盾）疑点已 escalated（升级待人工）3 天零响应：自动复核链停摆，audit 车道每天 00:0x 追加一条提醒提交（连续两天各一次 commit 只为把龄期数字 +1），人工闸门悬置期间该疑点既无法消解也无法被证实，audit 反馈链对知识域持续半失效。
  - 证据：.fenix/knowledge_audit_findings.json 指纹 3b30f08e93b45079（contradiction 类疑点）：两条被判矛盾的规则同出 spec/knowledge/domains/maintree-stray-wip/stray-wip-disposal.md——「fenix-dsh-auth 特征集（README.zh.md/client.js/package.json）第 1 度收编 52670ee」与「fenix-dsh-auth/index.js 特征集（index.js 单文件集，独立于上条 client.js 集）第 1 度收编 e73b245」，status=escalated、first_seen=2026-12-08、review_rounds=2；提醒提交链 git 实证：b60e0e5（12-10 00:01，龄期改 2 天）与 910dd74（12-11 00:03，龄期改 3 天）各只改 todo.md 12-09 节同一通知行一行；更早 6eabe8e（12-08 00:04）「audit 语义项转写失败：contradiction」为同疑点族早期形态。
  - 调查评估：问题源：knowledge audit 的仲裁升级链。已核实事实：本人只读复核两条被判矛盾的规则原文——它们描述的是同一插件的两个独立文件集（client.js 三文件集与 index.js 单文件集），页面明文「独立于上条 client.js 集」、分别收编于不同提交，语义上不构成矛盾，疑点疑似误报。根因未定、多假说并存：假说一为 audit 语义判定把「同页高相似并列特征集条目」误判为矛盾（召回精度缺口）；假说二为 audit 有意保守升级待人工（设计内行为）。证据只覆盖「判为 contradiction + 页面明示两集独立」的形态层，不足以在两假说间裁决，故不给确定性归因。与存量关系：知识域各页均无 audit 判定能力条目，活跃 SPEC 区无相关车道，非重复立项；maintree 台账蒸馏的是散件处置口径，与此无叠。结论：人工一次按指纹仲裁即可恢复自动复核，同时可顺手裁决误报定性。
  - 建议：人工按 todo.md 12-09 节通知行指引，在 .fenix/knowledge_audit_arbitration.json 按指纹 3b30f08e93b45079 登记仲裁（建议裁决：非矛盾——两特征集按同文件集口径独立计度是能力页明文口径），框架检查点自动消费后恢复自动复核；框架侧另行评估 contradiction 判定对「同页并列特征集条目」的误报形态（取证优先，不依赖根因假说）。

- **SPEC终态不清理tasks锁文件，运行时锁滞留成散件**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：两个已完结 SPEC 目录各滞留一个空的 .tasks.md.lock（tasks.md 的运行时锁残留文件）9-11 天：add-sidebar-menu-drag-order 的锁停于 12-02 10:48、add-sidebar-tabs-toggle 的锁停于 11-30 15:21，均 untracked（git 未跟踪）散在主树——每轮主树盘点（admin 的 maintree 巡检）信号面都要含它们、处置记录反复写「原样保留」留痕，属无产出的重复核查负担与 untracked 信号噪音。
  - 证据：stat 实测：spec/changes/add-sidebar-menu-drag-order/.tasks.md.lock mtime=2026-12-02 10:48、spec/changes/add-sidebar-tabs-toggle/.tasks.md.lock mtime=2026-11-30 15:21，两文件均为 0 字节空文件且在当前 git status 的未跟踪清单；两所属 SPEC 在 STATE.md 中均为 status=pushed（完结终态）；admin 告警台账（.fenix/admin_alerts.json 及其归档）共 4 处处置留痕提及 tasks.md.lock，口径均为「原样保留零触碰」。
  - 调查评估：问题源：Fenix Harness 框架对 tasks.md 锁的生命周期管理——锁文件创建于 SPEC 目录内、执行中合法，但 SPEC 转 pushed 终态时无清理步骤，锁残留即永久滞留主树成 untracked 散件。已核实事实：两 SPEC 完结时间（11-30、12-02 前后）与锁 mtime 吻合，锁内容为空（无活动持锁信息），admin 盘点轮知晓其存在并有意零触碰（台账留痕），但「知晓」不等于「有清理机制」——9-11 天无人收口即为系统性缺口的实证。与存量关系：知识域 maintree-stray-wip 页蒸馏的是 tracked 散件处置口径与 untracked 兄弟文件收编规则，未覆盖「框架自身运行时残留物」的清理面；活跃区与归档区无相关 SPEC，非重复立项。结论：属框架侧小改（终态钩子清理），单次代价小但每轮盘点持续复利。
  - 建议：框架进化立项：SPEC 转 pushed/archived 终态时清理其 spec/changes/<name>/.tasks.md.lock（存在即删，只清本 SPEC 目录内空锁、不动内容非空的活跃锁）；长期可把运行时锁集中迁移至 .fenix/ 下统一目录（已在 .fenix/ 豁免注记覆盖范围内），使 SPEC 目录保持纯文档面。

## 2026-12-12

### 浪费
- **audit 待人工 3 条连续 5 天零消化，每日体检与催办空转**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：知识库 audit 体检（知识真相源质量巡检）的 3 条待人工条目连续 5 天（12-08 至 12-12）计数恒定零消化，期间每天 00:0x 的体检轮重报同样 3 条并重写报告、todo 聚合催办提交 4 次（63f163f/b60e0e5/910dd74/5e13dbc，逐日推进龄期 1→4 天），全部为零产出的重复劳动；且按既有降频配置 escalated_stale_days=7（超龄提醒降频为每 7 天一拍），龄期 4 天尚未触发降频，空转仍会继续数天。
  - 证据：体检留痕 log.md（知识体检历史台账）显示 12-08 00:04 至 12-12 00:02 连续 5 轮均为「修 0 / 转写 0 / 待人工 3 / 过 7-8」，修/转写连续 5 天为 0；todo 聚合提交 5e13dbc（12-12 00:02）自述「1 条待人工仲裁（最长龄期 4 天）」；.fenix/knowledge_audit_arbitration.json（人工仲裁登记入口文件）不存在，即人工从未登记仲裁。
  - 调查评估：问题源是知识库 audit 车道的人工消费环节，非任何 SPEC 处置暴露。已核实：3 条待人工经逐条裁决全为审计器精度/契约问题（锚点悬空为 npm 包名误报、contradiction 为语义审计未消费页内显式排除标注、marker 不可解析为回写侧 sources 违例触发截断防御，详见 improvements 与 mistakes 各条），人工面对的既无龄期指引也无「疑似误报」标记，无可低成消费的入口，零响应是结果而非疏忽。根因归属：系统性缺口（待人工输出的精度与可消费性），空转是症状。与存量关系：框架已有 escalated 提醒降频机制（evo-knowledge-audit-reminder-frequency-decay），但只覆盖 escalated 聚合行，体检报告的 no_marker（marker 缺失报告项）与 dangling_suspect（疑似悬空溯源报告项）两类每轮机械重报不经任何降频门控（Fenix Harness knowledge_audit.py 注释明示报告汇总不走降频判定）。结论：本条随 improvements 立项修复后自愈，不建议单独立项。
  - 建议：由 improvements「audit 待人工输出精度与可消费性」立项统一消化：3 条存量待人工先由人工一次性仲裁清账（2 条可登记豁免、1 条修 marker 行），机制侧给 no_marker/dangling_suspect 报告项接入与 escalated 同款的降频或豁免登记，消除每日重报。

### 失误
- **处置轮回写向 marker sources 塞含空格描述，触发审计器整页 marker 判废**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：admin 处置轮回写（Admin 盘点信号的处置结果回写知识页的动作）自 2026-12-03（ac85eb6，第 36 度回写）起把含空格的中文描述追加进能力页 marker 的 sources 值，违反 sources「逗号分隔、逗号后无空格的路径清单」契约，导致 stray-wip-disposal.md（主树散件 WIP 处置口径页，全项目处置轮的核心承载页）每轮体检报「marker 缺失或不可解析」已约 9 天，且该页 sources 悬空溯源检查同期被整体跳过——若归档目录消失，audit 将不再能发现，溯源保护降级。
  - 证据：git show 3df71e6（12-07 第 39 度回写）diff 的 - 行显示 12-03 起即为「sources=spec/changes/add-bridge-theme-channel, admin 2026-12-03 第 36 度处置轮（run admin-dsh-plugins-1796281744）」含空格形态，引入点为 12-03 ac85eb6；Fenix Harness core/knowledge_audit.py:1262 _parse_marker（marker 解析函数）按空白切 token、遇无 = 的裸 token 即整 marker 判 None（截断防御，code-review a03d19002947 有意设计的宁报不漏防线），sources 值「add-bridge-theme-channel, admin 2026-12-03 …」在逗号空格处被切断产生裸 token admin → 判 None；同文件悬空扫描段对 fields 为 None 的 marker 直接 continue，悬空检查同步跳过（已读源码核实）。
  - 调查评估：问题源是 maintree-stray-wip 处置轮回写，逐轮沿用违例格式（36→43 度共 8 轮回写每轮追加一段含空格描述），期间审计器每日报废该 marker 无人拦截，属执行层失误叠加缺拦截的系统性面。与存量关系：审计器截断防御是有意设计且注释言明「整 marker 判 None 进待人工视野」，缺口在回写侧无契约校验、且报告项「marker 缺失或不可解析」不含任何根因指引（不说哪个字段何种形态违例），人工即便响应也无从快速定位到 sources 空格。结论：小而确定的双头修复——回写侧与解析器侧各一道。
  - 建议：处置轮回写模板收编口径：sources 值只允许追加「,spec/changes/<名>」或「,spec/archive/<名>」形态的路径项，处置轮 run 号与日期描述一律写入正文溯源节；修复 stray-wip-disposal.md 现存 marker 行（把三段描述文本迁往溯源节）；可选在框架回写工具加提交前 marker 解析自检（解析失败即拒绝落盘）。

### 可改进
- **audit 待人工输出精度缺口：锚点误报与矛盾误判堆人工四天**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：待处理 · 删除：是
  - 影响：知识库 audit 体检当前 3 条待人工中 2 条经裁决为审计器误报/误判（锚点悬空把 npm 包名当仓库锚点、contradiction 无视知识页明文的「独立于上条」排除标注），人工面对无法成立的指控无从处置，仲裁入口闲置 4 天——复发敞口：每新增一个引用 npm scoped 包名（@scope/name 形态）或显式排除标注的知识页，就新增一条永久无法消费的待人工欠账（现存锚点误报实测已滞留 5 天，12-08 起计数恒 3 可确证）。
  - 证据：锚点条：sidebar-menu-order.md（侧栏功能菜单拖动排序能力页）第 72 行行内代码里的 @deepseek-ai/dsh-client-ui-sidebar（npm scoped 包名，非仓库路径）被判「锚点悬空」（报告见 .fenix/knowledge_audit_report.md 病灶⑥节）；Fenix Harness core/knowledge.py:996 判定链已读——包名按仓库相对路径探测 is_file() 恒假、一级子目录回退仅命中 node_modules 内真实包但被 _ANCHOR_SKIP_PREFIXES（锚点探测豁免目录清单）排除 → hits=0 报悬空，单点复现证伪成立。矛盾条：knowledge_audit_findings.json 指纹 3b30f08e（知识页内部矛盾检测条目，12-08 first_seen、review_rounds 2）指认 stray-wip-disposal.md 的 auth client.js 特征集与 auth/index.js 特征集两条「矛盾」，但该页台账明文标注后者「独立于上条 client.js 集」两集各自计度，语义审计未消费显式排除标注。
  - 调查评估：问题源是 audit 车道的输出精度，非任何 SPEC 处置暴露。已核实事实如上两条复现链；第三条待人工（marker 不可解析）归因见 mistakes 条，三者在「人工消费侧」汇成同一缺口：待人工明细无龄期展示（报告仅 escalated 节有龄期）、无「疑似误报」降级通道、仲裁入口（arbitration.json，人工按指纹登记 decision 的裁决文件）存在但无使用指引，零响应是结构性结果。根因归属：系统性缺口。与存量关系：spec/changes 活跃区与 archive 无 audit 输出精度相关工作， Fenix Harness 侧 add-knowledge-anchor-lint-and-prune 1.5（病灶⑥锚点检查的立项 SPEC）建立的是检查本体，精度收口（code span 豁免、scoped 包名识别）是其未覆盖的残余缺口，互补不重复。结论：够格立项，三子项可合并为一个 SPEC。
  - 建议：立项「audit 待人工输出精度与可消费性」：1) 锚点提取豁免行内 code span 内容及 @scope/name 包名形态；2) 语义矛盾检测消费页内显式排除标注（「独立于」「不属于本集」等同义排除语）；3) 待人工明细补龄期与疑似误报标记；4) 豁免登记机制（对确认误报的形态允许在仲裁文件登记豁免指纹，后续体检不再重报）。

- **code-fix 修复入库无验证覆盖，实质重构裸奔十小时**
  - 自进化：问题不成立 / 建议不合理 / — 不需要
  - 影响：code-fix 车道（评审发现修复车道）12-11 15:46 修复入库的改动含实质重构（fenix-dsh-dashboard-bridge/src/host/upgrade.ts +58/-20 行、host/index.ts +16 行）但收尾验证条件跳过（worktree 内 node_modules 与 tsc 均缺失，车道契约禁现场装依赖），merge d3850e4 合回主树后至窗口结束（12-12 02:02）无任何 verify/regression run 覆盖该改动——复发敞口：code-fix 修复若引入回归，将由更晚的周期回归门（verify.yaml regression 段，周期性跑插件测试套件的门）才发现，发现滞后以天计，且期间主树处于带回归状态。
  - 证据：run code-fix-1796974628（12-11 15:37 起，549.6 秒 / 48 turns，修复 code-review-1796974413 评审出的 5 条 findings）事件流自述「Final verification: tsc not found + node_modules missing → conditional（条件跳过留痕）」；两笔修复提交 fbad501（host/index.ts +16）与 93b4bda（upgrade.ts +58/-20、tests/upgrade.test.ts +3/-1）于 15:46:06 落主树；merge 提交 d3850e4（15:46）合入实现分支 f4cfa6b；窗口内 runs 全集仅 3 个（code-review/code-fix/admin 各一），无任何验证类 run（数据摘要第 2 节交叉印证）。
  - 调查评估：问题源是 code-review→code-fix 车道链暴露的验证覆盖面，链路本身健康（评审 213.9 秒→修复 549.6 秒→合并约 9 分钟闭环，含一次 156.7 秒 API 停滞未超阈值）。已核实事实：跳过验证是车道契约允许的条件路径（worktree 无依赖环境时禁现场安装、留痕跳过），非执行失误；但契约只规定了「不能装」未规定「哪里补跑」，merge 步也不设验证门，构成系统性缺口。与存量关系：.fenix/verify.yaml 有未提交的 +26 行 prepare 装配改动（evo-add-plugin-regression-whitelist 车道产物，含 session-grouper 装配与三套件 vitest 门）因 grouper 套件 12/69 红被时序前置条款钉住未收编（知识页 12-07 增补），依赖装配与验证门基础设施已在途但被 grouper 红阻塞，本条与其互补——即便 verify.yaml 收编，code-fix 车道收尾与 merge 前的单套件轻量门仍缺位。结论：值得小立项，与 verify.yaml 收编时序联动设计。
  - 建议：code-fix 车道收尾增加轻量验证步：优先复用主树 node_modules 跑受影响插件单套件（tsc --noEmit + vitest run 受影响文件），主树环境亦不可用时在 merge 前由 merge 步跑同款门，门红则暂缓 merge 并留痕；降级路径显式记录「本次入库无验证覆盖」供后续回归门加权盯防。

## 2026-12-13

### 浪费
- **audit待人工零消费第6天，12-15起催办还将降频**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：知识库 audit 体检（知识真相源每日一致性巡检）的 3 条待人工连续 6 轮（12-08 至 12-13 每日 00:0x）零人工消化，每天重报重写全部零产出，其中 escalated 疑点龄期已达 5 天；且 12-15 起按超龄降频配置每日催办将降为每 7 天一拍，唯一提醒面在欠账未清时自动变安静。
  - 证据：.fenix/knowledge_audit_report.md（12-13 00:00 轮）载「过 8 / 修 0 / 转写 0 / 豁免 0 / 待人工 3」与「共 1 条待人工仲裁，最长龄期 5 天」；人工仲裁入口文件 .fenix/knowledge_audit_arbitration.json 实测仍不存在；催办提交 653d19e（12-13 00:00，audit 疑点升级聚合行龄期改写）git show 实测仅 todo.md 1 行改动（4 天→5 天），与 5e13dbc（12-12）同形态；降频出处 Fenix Harness core/knowledge_audit.py:489「escalated_stale_days（升级条目超龄后提醒降频的天数配置）缺省 7」，该疑点 first_seen 2026-12-08，12-15 满 7 天。
  - 调查评估：问题源是知识 audit 车道的人工消费环节，非任何 SPEC 处置暴露。已核实：12-13 轮报告形态与此前逐日一致（修 0 / 转写 0 / 待人工 3），escalated 疑点为指纹 3b30f08e 的 contradiction 类条目（知识页内部矛盾检测，指认 stray-wip-disposal.md 两条 auth 特征集记录互相矛盾），仲裁入口文件从未被登记。根因承 12-12 轮蒸馏：3 条待人工经逐条裁决全为审计器精度/契约问题（锚点悬空与矛盾判定 2 条误报 + marker sources 空格违例 1 条），人工面对无「疑似误报」标记与龄期指引，零响应是结构性结果，对应机制立项（12-12#可改进#1「audit 待人工输出精度与可消费性」，自进化 ✓ 值得立项）仍未落地。新增评估：12-15 降频触发后催办面从「每日一拍」降到「每 7 天一拍」，较 12-12 条目「空转仍会继续数天」的预期是可见性恶化而非持平。结论：不另立项，由 12-12#可改进#1 统一消化；降频触发前是人工最低成本清账窗口。
  - 建议：人工在 12-15 降频触发前一次清账：按 todo.md 12-09 节指引在仲裁入口文件对指纹 3b30f08e 登记非矛盾裁决（两特征集独立计度系知识页明文口径），另两条按 12-12 条目登记豁免/修 marker；机制侧沿用 12-12#可改进#1 立项，并补一条要求：降频触发时经带外通道（mail/wechat）保底一拍。

- **第44度零触碰处置轮仍全量取证，快通道未落地**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：复发敞口按日计息：第 44 度主树散件处置轮对内容指纹与上一度逐字节一致的零演进四文件集重做全套取证，实测单轮 191 秒、约 7.3 万输入 token、$0.96；人工车道一日不建立，此成本每日重复一次。
  - 证据：run 档案 .fenix/runs/archive/admin-dsh-plugins-1797071096.jsonl：result 事件 duration_ms=190968、total_cost_usd=0.957、subtype=success，run_metrics 事件 input_tokens=72882；知识页 stray-wip-disposal.md 44 度段自述「diff stat 逐文件与第 43 度一致…四文件 mtime 纳秒同刻…此后零写入」且 worktree/stash/活跃 run 三路归因复核全零命中；maintree_stray_wip_stale（主树 tracked 散件 WIP 无主滞留盘点信号）第 42/43/44 度连续三度全量取证，12-10#可改进#3（零触碰组快通道，自进化 ✓ 值得立项）未落地。
  - 调查评估：问题源是 maintree-stray-wip 处置链（知识能力域 2）的取证面；处置口径本身正确（知识页规则 4/6：第 4 度起零触碰+escalate 转人工）。已核实：内容指纹（改动路径集+diff 哈希）不变已充分证明零演进，第 39 度曾实证 autostash pop（merge 前自动暂存主树改动、合并后弹回的机制）批量重写 mtime 不扰指纹，故指纹相等时逐文件 diff 比对与 mtime 纳秒考参是零信息增量劳动；同页 session-grouper 组第 5/6/7 度已执行「判据闭环后不复跑」的同思路收敛，证明该模式在本页可行，只是未推广到 bridge 组取证面。根因是快通道条款缺失（口径缺口，非执行失误）。与存量关系：知识域规则 4/6 不含快通道，属补口径非改规则，与 12-10#可改进#3 同方向，无重复立项。结论：台账页规则增补即可消化，不需框架改动；本条以新实测单价刷新复发敞口（约 $1/日 + 一轮 patrol 时长）。
  - 建议：在 stray-wip-disposal.md 规则节增补快通道条款：同指纹零演进组自第 2 次确认起处置轮仅比对内容指纹，相等即记一笔「零演进零触碰」并回写处置记录，跳过逐文件 diff、mtime 取证与三路在飞排查；指纹变化或人工车道建立即恢复全量取证。

### 失误
- **回归门假绿11连，会话两套件拦截持续为零**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：每日周期回归门自 12-06 17:01 首例起连续 11 轮命令 exit=1 却判 passed（非零退出被无视、按测试报告判全绿），会话插件族回归拦截持续 6 天为零——session-grouper 套件 junit 报告（测试结果 XML）自 12-07 02:02 后不再产出、session-resume 套件从未产出，宿主接口再变时门不提供任何保护，每轮静默跳跑的敞口继续按日累积。
  - 证据：门自留快照 .fenix/regression/last-run.json（12-13 02:00:07 运行）：status=passed、exit_code=1、total=244 三者同体共存（244 例全部计自 bridge 专用 junit.xml）；fenix-harness.log「回归命令非零退出」WARNING 全量 11 条，时间序列 12-06 17:01 → 12-13 02:00:15 逐日出现，含 12-11 15:46 一条 merge 前置触发；junit 产物 mtime 实测：junit-session-grouper.xml 停在 12-07 02:02、junit-session-resume.xml 不存在、其余三套件均 12-13 02:00 新产出。
  - 调查评估：问题源是 12-05 spec evo-add-plugin-regression-whitelist 白名单扩链与回归门判定面、读取面的错配（12-10#失误#2 首报七连、12-11#失误#1 八连，本条为其恶化重述）。已核实三重错配未变：判定规则「退出码不改判」（门日志自述）、读取面钉死 bridge 单套 junit.xml、命令 set -e（首错即中断）使 grouper 步失败后 resume 静默跳跑；窗口内无修复落地（12-13 02:00 轮仍假绿为行为证据，框架仓 /root/fenix-harness 近 6 提交亦无判定面修复）。新增加重情节：12-11 15:46 code-fix merge 前框架曾以同门作 merge 前置门（日志序：回归门取锁→判 passed→autostash→merged），即假绿缺陷同样污染 merge 放行判定。结论：修复方向不变（12-10 条目建议），不重复立项，但 merge 门受污染使紧迫度再升。
  - 建议：沿用 12-10#失误#2 修复方向（判定改 exit_code 与 junit 解析双门、读取面扩全量 junit-*.xml 逐套件判定、白名单命令改逐套件独立子步），补一条过渡止损：判定面修复前 merge 前置门遇 exit≠0 不得据 passed 放行，暂缓 merge 转人工确认，防假绿直接放行带回归改动。

- **更正12-12条目：merge步实有回归门且套件真绿**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：本车道上轮条目（12-12#可改进#2「code-fix 修复入库无验证覆盖」）两处断言与日志证据不符：「merge 步不设验证门」不实——框架有 merge 前置回归门且当轮实际执行；「merge 后无任何验证覆盖」高估缺口——bridge 套件当轮 239 例全绿，code-fix 的 bridge 改动实际获得了套件覆盖。原条目据此建议的「merge 步增设验证门」属重复建设，需按本条修正方向。
  - 证据：fenix-harness.log 2026-12-11T07:46（本地 15:46）时序链：07:46:17.858 code-fix run success → 07:46:17.872「regression: 主机级锁获取成功（wait=0.0s）」→ 07:46:26.854 回归告警（exit=1 判 passed，total=239）→ 07:46:26.865「回归完成: status=passed, total=239, duration=8.98s」→ 07:46:26.912「Autostashed tracked changes before merge」→ 07:46:26.939「Merged branch 'fenix/code-review-fix-1796974627' into main tree」——回归门在 merge 前约 9 秒执行并放行，merge 提交 d3850e4 即此动作产物。
  - 调查评估：问题源是本车道（每日自省）12-12 轮自身的取证缺口：该轮只扫了 runs 全集（回归门是 daemon 内嵌命令，不产生 agent run，故不在 runs 统计中）与 worktree 内验证跳过痕迹，未扫 fenix-harness.log 的 regression 组件日志，得出过宽结论。按更正纪律以新条目显式更正、不回改 12-12 原文（todo 历史由 git 固定，回改破坏审计链）。修正后的残余缺口比原条目窄但真实：其一 merge 门所消费的 passed 判定本身不可信（判定面假绿，grouper/resume 红/跳跑被无视），若 code-fix 触碰的是会话族插件则门无拦截力——此缺口归并回归门判定面修复（见本日失误条）；其二 worktree 内无依赖环境时收尾验证跳过仍属实，但其风险已被 merge 门 bridge 套件真绿部分对冲。结论：12-12 条目「merge 步增设验证门」的建议撤回，「无验证覆盖时显式留痕供后续回归门加权盯防」部分保留。
  - 建议：以本条为准收敛立项面：不为 merge 步新增验证门（已存在），集中做回归门判定面/读取面修复（12-10#失误#2 方向）；12-12 条目中「降级路径显式记录无验证覆盖供加权盯防」的建议保留执行。

### 可改进
- **人工闸门四链滞留，带外触达立项仍空悬**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：复发敞口为全窗最大项：框架全部进展线阻塞在人工闸门且零响应——本仓 main 领先远端 89 个提交（自 12-02 起 11 天未上推，12-11 条目 75→89 恶化）、maintree 散件人工提请第 6 轮挂起、audit 仲裁 5 天、 grouper 测试适配车道待建，窗口内 6 条超 24 小时未处理提醒全部为 maintree_stray_wip_stale 族（最长龄期 5 天 8.1 小时）；无带外触达情况下各链龄期只增不减。
  - 证据：git rev-list --count origin/main..main=89，git ls-remote origin main 头仍为 99729f2（12-02 分歧点，与 12-10/12-11 条目所记同一头，原样未动）；STATE.md 唯一 done 态 SPEC（add-float-maximize-and-session-resume，浮窗最大化与会话恢复插件）仍无法转 pushed；知识页 44 度段自述「规则 6 提请第 6 轮维持挂起（escalate 三裁决：worktree 车道 or 主树直改认领 + grouper 测试适配开发车道 + verify.yaml 联动时序确认）」；数据摘要第 3 节 6 条超龄条目均为 maintree_stray_wip_stale 族。
  - 调查评估：问题源是升级链的人工消费面，横跨 push、maintree 散件、知识 audit 三域；本条承 12-10#可改进#1「人工挂账三条链 2-7 天零响应，升级无带外触达」的再次恶化重述并扩为四链全景（加 grouper 测试适配车道）。已核实：龄期展示与超 24 小时重复提醒机制在位且运转正常（数据摘要即证；处置轮对可自收口项的催办核查能闭环，如 44 度轮核销 5 条历史催办），缺口纯在触达幅度——全部通知落在需人主动查看的 dashboard/台账/todo 三个被动面板，且 12-15 起 escalated 类催办还将降频（见本日浪费条），提醒面趋弱而非增强。与存量关系：带外推送方向 12-10 已给（本机 agently-mail/wechat 基建现成），至今未起草 SPEC，spec/changes 活跃区无相关车道，非重复立项。结论：四链共享同一残余缺口（带外第二通道 + escalate 时顺手创建仲裁入口骨架），合并一个 SPEC 一次消化。
  - 建议：起草「人工挂账带外升级」SPEC：升级/仲裁/提请类条目龄期超 24 小时且当日无人工交互迹象时，经 agently-mail/wechat 带外推送一次（模板含龄期、指纹、裁决入口路径）；escalate（升级人工）时顺手创建仲裁入口文件骨架（预填 fingerprint 等字段）；催办降频触发时带外保底一拍。

## 2026-12-14

### 浪费
- **admin处置轮对字节冻结指纹每日全量复核轮回写零新信息**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：主树散件告警 maintree_stray_wip_stale（主树 tracked 未提交改动滞留超宽限的无主告警）对应内容指纹 0a1bcd4fcee7d15c 自 12-07 起字节级零演进，但每日处置轮仍对同一冻结内容重复全套取证并轮回写知识页；最近 3 轮实测每轮 122.6-209.1 秒、34-40 turns、$0.92-1.08，人工响应前该消耗按日线性持续。
  - 证据：run admin-dsh-plugins-1796984858（第 43 度）209.1s/36 turns/$1.077、1797071096（第 44 度）192.9s/40 turns/$0.957、1797157733（第 45 度）122.6s/34 turns/$0.921（.fenix/runs/archive/ 的 run_metrics 与 result 实测）；知识页台账第 43/44/45 度记录的 diff stat 逐文件一致、四文件 mtime 纳秒同刻 2026-12-11T15:46:26 后零写入（stray-wip-disposal.md 溯源节，git show 核实）；处置结论逐轮相同均为零触碰维持。
  - 调查评估：问题源是 maintree_stray_wip_stale 处置车道。已核实：同指纹连续 8 次告警内容零演进，第 43/44/45 度的取证产出（diff stat、mtime、在飞车道枚举、worktree/stash 核查）逐轮完全相同，无任何新信息。根因归属系统性缺口：知识域规则 4/6 只定义了动作面收敛（第 4 度起零触碰+升级提请挂起后动作收敛为页面回写+处置记录二件套），未定义节奏退化——人工不响应时轮次按约 24h 固定节奏无限延续，每轮全量复核冻结内容。与存量工作关系：stray-wip-disposal 能力页已蒸馏零触碰与提请挂起口径（不重复立项其内容），但无降频条款、admin_alerts 无冻结指纹轻量核验路径——本条建议的是节奏层，与既有口径互补。结论：规则内的合规消耗，但属可退化节奏的浪费，第 39-45 度共 7 轮纯复核（第 38 度尚有 auth/index.js 收编实际工作），按最近 3 轮量级估算累计约 $7（前 4 轮未逐轮核实），够格立项。
  - 建议：起草进化提案：同指纹内容连续 3 轮零演进且升级提请挂起时，处置轮降频（如 24h 降至 72h）或走轻量核验路径（仅比对内容指纹与升级龄期，跳过全量取证）；人工响应或指纹变化即恢复全节奏与全量取证。

### 失误
- **处置轮回写把含空格溯源写入marker字段知识审计对该页致盲**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：处置轮每日回写的知识能力页 stray-wip-disposal.md 页首 marker（页首知识审计元数据注释）长期不可解析，被审计列入待人工档已超 10 天无人处理；指纹机制以 marker 为键，审计对全库回写最频繁的能力页（12-06 至 12-13 六次轮回写）失去一致性体检覆盖——最需要检查的页恰好致盲。
  - 证据：页首 marker 第 4-5 行 sources= 字段为「spec/changes/add-bridge-theme-channel, admin 2026-12-10 第 42 度处置轮（run ...）, ...」形态，含逗号加空格及中文叙述空格（git show e4b201b/6f6bc76/1b112d8 核实，该形态自 12-06 rev=6 即在）；解析器 core/knowledge_audit.py _parse_marker 按空白切 token、遇裸 token 触发截断防御整 marker 判 None（代码注释自述「sources=a, b 逗号后带空格时被空白截断」）；12-14 体检报告待人工明细列该页「能力页 marker 缺失或不可解析」。
  - 调查评估：问题源是 maintree-stray-wip 处置车道对知识页的回写。已核实事实：admin 处置轮（LLM 执行）逐轮把叙述型溯源条目追加进 marker 的 sources= 字段，违反解析器「逗号分隔、条目内无空白」的 token 契约；读侧已有宁报不漏防线（code-review a03d19002947 截断防御），写侧无任何格式守卫。进入待人工档时点推断：体检 log 12-03 起待人工 2 项、12-08 升 3 项，而 12-08 新增项为 escalated 矛盾疑点（findings first_seen 2026-12-08 相符），故此前 2 项即锚点悬空与本页 marker 不可解析——本形态待人工龄期不少于 11 天（推断依据已列，报告正文不入库无法逐日复核）。根因归属：执行层格式违例叠加系统性缺口（处置轮回写路径缺 marker 契约校验，审计读侧防御只报不修）。与存量工作关系：spec/changes 活跃区与归档区无 marker 写侧守卫立项；审计车道既有修复（截断防御）只覆盖读侧。结论：失误确凿、修法明确，支撑立项。
  - 建议：起草进化提案：admin/audit 的能力页回写路径加 marker 契约校验（sources= 条目禁空白，违例拒绝写入或自动规整为规范条目），并一次性修复现页——把叙述型溯源移入正文溯源节，marker 只留机器可解析条目。

### 可改进
- **人工裁决通道无收敛机制三车道积压6天每日重复催办**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：复发敞口：全框架所有需要人工拍板的事项当前无一有响应闭环——三个待决项（worktree 车道或主树直改认领拍板、session-grouper 测试适配开发车道、知识审计矛盾疑点仲裁）已等待 6 天以上零响应，期间冻结指纹上每日约 $0.92 的纯重复处置消耗持续发生（audit/todo 催办为 daemon 内建作业成本可忽略），且升级条目与催办按日线性累积，人工回来时要面对分散在三处、被噪声放大的积压清单。
  - 证据：admin_alerts.json 含 9 条 escalation（升级告警条目），其中 7 条同指纹 0a1bcd4fcee7d15c 且全部 handled:False、逐处置轮新增一条（3117393c6766 第 43 度/a68debff5f4f 第 44 度/8cb49e8b5a0d 第 45 度）；todo 催办提交链逐日龄期递增（910dd74 12-11「3 天」→5e13dbc 12-12「4 天」→653d19e 12-13「5 天」→c855de5 12-14「6 天」）；knowledge_audit_findings.json 疑点 3b30f08e（两能力页规则矛盾嫌疑）status=escalated、first_seen 12-08；体检 log 12-08 至 12-14 连续 7 天「待人工 3 / 修 0 / 转写 0」。
  - 调查评估：问题源横跨 maintree 处置、知识审计、todo 催办三车道，共同形态是升级动作已按规则执行但无人工响应收敛机制。已核实：各车道升级内容均在既有规则内（知识域规则 6 提请挂起、审计 fail-closed 升级、todo 聚合催办），本条不建议任何具体裁决内容（那属人工职权，且知识页已有提请——不重复）；建议对象是通道形态本身。根因归属系统性缺口：框架对「人工侧输入缺失」无应对——同指纹条目只增不并、催办节奏只恒不降、待决事项分散 admin_alerts/todo/体检报告三处无统一入口。另核实审计车道日节奏有缺口（体检 log 12-04、12-05 两日无体检行，11-05 至 11-11 有 8 天空档，原因未核实，疑 daemon 停机），监测连续性同样欠收敛。与存量工作关系：todo 已有 audit 车道聚合条目形态可复用，但 admin 升级与体检待人工未纳入同一聚合；既有进化（秒挂冷却、stall 分级）均不覆盖此域。结论：够格立项。
  - 建议：起草进化提案：同指纹 escalation 条目聚合（新增升级改为在既有条目上更新龄期与轮次，不再逐轮新开条目）；建立全项目「人工待决」聚合视图（admin 升级、audit 仲裁、verify.yaml 联动裁决合并为单一清单，附龄期与所需动作）；人工响应超 N 天自动降频催办。

- **已完结spec目录残留零字节tasks锁文件污染git status**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：轻微但线性累积：两个已完结 spec 目录残留 0 字节 untracked 锁文件（自 11-30 与 12-02 起滞留至今），git status 永久显示为噪声；每个进入过任务回写的 spec 新增 1 个，不治理将随 spec 数量增长持续累积。
  - 证据：git status 显示两个未跟踪文件 spec/changes/add-sidebar-menu-drag-order/.tasks.md.lock（0 字节，mtime 12-02 10:48）与 spec/changes/add-sidebar-tabs-toggle/.tasks.md.lock（0 字节，mtime 11-30 15:21）；.gitignore 无 .tasks.md.lock 规则；框架锁原语 core/fs_utils.py with_file_lock 第 227 行 open(lock_path,"w") 创建锁文件后从不删除。
  - 调查评估：问题源是框架任务回写锁原语的文件残留形态。已核实：.tasks.md.lock 是 flock（文件锁，运行时互斥、进程退出即释放）的伴生文件，残留零字节文件不阻塞任何后续写点（fs_utils.py 实现核实），故为纯卫生问题而非功能缺陷。根因：锁文件写后不清理且 .gitignore 未覆盖该生成物形态。与存量工作关系：知识域 stray-wip-disposal 规则 1 已明确「生成物类散件正确归宿是 ignore 而非手工 untrack」——锁文件是典型生成物，本条为该规则的常规适用，非新发现的能力缺口，spec/changes 活跃区无相关立项。结论：小改动，够格随其它进化顺带落地。
  - 建议：.gitignore 追加 spec/changes/*/.tasks.md.lock 规则；可选增强：with_file_lock 释放后清理本进程创建的锁文件（需防并发误删，非必做）。

## 2026-12-15

### 浪费
- **API 停滞吞噬约 63 分钟墙钟，单 gap 最高 457 秒**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：待处理 · 删除：是
  - 影响：全窗口 11 个 run 的 API 停滞（模型往返长时间无响应的空等）合计约 3761 秒（≈63 分钟）墙钟，其中 5 个 run 触发越线告警、合计 2662.5 秒（≈44 分钟）；最严重单次 gap 457.3 秒、单 run 停滞占比最高 61.9%——均为 provider 侧慢响应的纯等待，无产出。
  - 证据：越线告警 run_stall_budget_warning（单 run 停滞累计越线的分级告警）5 条全部 handled:False，数字逐一取自告警 evidence 里的 run_metrics 终态行：spec-review-add-pinned-tabs-bar-076ca2-1797234507（spec 评审车道 run）155.5 秒占墙钟 52.3%、impl-add-pinned-tabs-bar-1797234804-a1（实现车道首跑）753.1 秒占 33.2%（251 轮）、planner-judge 两 run 467.6 秒占 56.8% 与 632.5 秒占 61.9%、admin-add-pinned-tabs-bar-1797244339-1（admin 处置 run）653.8 秒占 44.0% 且单 gap 457.3 秒；窗口合计取自数据摘要第 6 节 api-stall 聚合（daemon run_metrics 汇总行）；编排救回痕迹（fenix-harness.log 关键词归组）显示换道仅 2 次、均由 429 硬错触发（16:31 bigmodel→deepseek、18:36 车道候选环 429 换道），停滞型慢全程零干预。
  - 调查评估：问题源：add-pinned-tabs-bar 全车道（plan/impl/planner-judge/admin/spec-review 全中招）。已核实：5 条越线告警的 run_metrics 终态数字逐一从 .fenix/admin_alerts.json evidence 字段读出，窗口合计行与告警行交叉一致。直接形态是 API 往返空等，其中限流（429）实证 2 次，其余 gap 的 provider 归属无逐 gap 字段可取证、是否同为限流未定——本条不依赖该归因。根因：编排层已有换道机制（车道候选环按 chain_index 顺序换候选 provider，429 路径已实证），但停滞型慢不触发换道、只在 run 结束后出分级告警，过程零干预。与存量关系：秒挂冷却与 stall 分级两项既有进化分别覆盖秒挂防重与告警分级，12-14 自省「人工裁决通道」条目覆盖告警堆积——本条指向停滞的动作面（自动换道），均不重复。结论：约 63 分钟纯空等够格立项。
  - 建议：起草进化提案：车道候选环增停滞触发候选——单轮 gap 超阈值（如 300 秒）或单 run 停滞占比超阈值（如 50%）时，对后续轮自动换候选 provider（复用既有 chain_index 换道机制），并在 run_metrics 记录停滞换道次数供复盘。

### 失误
- **验证契约漏登记被测插件与共存前提，首轮 31 场景整轮 env**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：待处理 · 删除：是
  - 影响：add-pinned-tabs-bar 首轮正式验证 31 个 web 场景整轮 env 失败（34 场景仅 3 过），浪费一整轮验证与后续处置轮；被测插件 fenix-dsh-pinned-tabs 的 client.js 在隔离 profile 里从未执行过。
  - 证据：处置告警 36ebc757ad8a（verify_env_blocked 类处置记录：验证实例未装载被测插件及共存前提 sidebar-tabs/sidebar-menu-order）；修复提交 b82a559（12-14 17:53，git show 已核实）新增注释自证根因——「被测插件…从未登记进装配链，隔离 profile 仅装四旧插件，被测 client.js 从未执行（页面插件引用=0、console error=0 实证）」，同提交 +50/-4 把三插件扩入 .fenix/verify-web-bridge.sh 装配链；verify-progress/add-pinned-tabs-bar/report.json（12-14 17:45 快照）summary 为 3 通过/31 失败。
  - 调查评估：问题源：add-pinned-tabs-bar 的验证契约（verify.yaml prepare 与装配脚本）编制环节。已核实事实如上；spec-review（run spec-review-add-pinned-tabs-bar-076ca2-1797234507，15:53 完成）未能拦截该漏项。根因归属：执行层遗漏叠加系统性缺口——「新插件及其共存前提登记进装配链」目前靠 SAS/FM（add-session-advanced-search、add-float-maximize 两个已归档 SPEC）先例口传，知识域 plugin-rollout 能力页（已通读对账）只有 loader 注册语法、隔离 profile、装载核实姿势等规则，无装配链登记清单条目。与存量关系：b82a559 已按先例把三插件扩入（执行层已补），但沉淀层空白未补。结论：单次失误已修复，防复发靠沉淀，够格小立项。
  - 建议：在知识域 plugin-rollout 增补「验证装配链登记」能力条目（被测插件+共存前提必须进 prepare 装配链，产物守卫/plugin add/装配自检/serve 在场守卫随登记落地），并考虑并进 spec 验证契约模板或 spec-review 检查项。

- **429 限流致死 run 被 salvage 记成 success 终态**
  - 自进化：问题成立 / 建议不合理 / — 不需要
  - 影响：实现车道首跑 impl-add-pinned-tabs-bar-1797234804-a1 实际死于 bigmodel 429 限流，却被记成 success 终态——当日 17 个 run「零失败」统计含此假阳性，失败面失真；同类形态每次 provider 限流致死都会复现。
  - 证据：run jsonl 尾部事件（.fenix/runs/archive/impl-add-pinned-tabs-bar-1797234804-a1.jsonl 已读）：assistant 事件 error=rate_limit → result 事件 subtype=success 且 result 文本即错误原文「API Error: Request rejected (429) · [1302][您的账户已达到速率限制…]」→ error 事件 Exit code: 1；升级告警 346a1fa5d2f2（self_review_phantom_failure，产物侧与 daemon 终态归因分叉的幻影失败探测）12-14 18:00 UTC 落库未处理；编排层 08:31:22Z（16:31 本地）provider switched bigmodel→deepseek 与该 run 死亡时刻吻合（数据摘要救回痕迹）。
  - 调查评估：问题源：add-pinned-tabs-bar 实现车道的 CLI 收尾/salvage（失败后抢救登记）链。已核实：result 文本就是 429 错误串却被标 subtype=success，daemon run_metrics terminal=success，产物侧 Exit 1——三方归因分叉成立（告警与 jsonl 互证）；编排层已正确救回（换 provider 重派 a2，a2 于 16:50 完成），无交付损失，损失在统计准确性与分类器信用。根因：salvage 把错误文本写入 success 形态的 result，且分类词表（_business_fail_marker/_BUSINESS_FAIL_SIGNALS）未含「API Error」前缀形态——告警 recommended_action 已给出核对路径，具体落点行未核实到、不裁决单点。与存量关系：知识域与 spec/changes 活跃区无分类器词表立项。结论：失误确凿、修复面明确。
  - 建议：按告警建议核查 salvage 登记写入点：result 文本命中「API Error」前缀时必须改判 infra 失败并走 _infra_refunded_run_ids 退款通道（同实现车道 a2 后续先例），修复后回灌本 run 作回归用例。

### 可改进
- **warmup 预热门超时被误归因为应用不可达，4 轮才定位根因**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：待处理 · 删除：是
  - 影响：warmup 预热门（验证 serve 启动前的页面预热守门）自身 30 秒超时杀掉 serve 进程后，下游就绪探针仍空等 240 秒并报「应用不可达」，同一根因连烧 4 轮验证——纯探针等待合计约 960 秒（≈16 分钟），另加每轮 serve 启动与 prepare 开销；第 2 轮即触发 daemon_errors critical 升级，根因定位实际消耗 3 轮失败加 1 次 admin 诊断 run。
  - 证据：fail_history.json（verify-progress/add-pinned-tabs-bar/ 验证失败台账）4 轮全部 cause_type=infra、failed_scenarios=[]（场景执行数 0 实证）；Fenix Harness ERROR 三连（10:24:01/10:28:10/10:32:18Z，端口 37767/59007/48739，就绪探针超时 240s）；告警 005367f1cefc（daemon_errors critical：同指纹 593d2306 十分钟窗口两现即升）；处置记录 8c5d893836e8 给出根因链：warmup 等「概览」按钮 visible，共存插件 sidebar-tabs 缺省工作区态把它合理隐藏（nav.panelList display:none）→ warmup 30s 超时 fail-fast（快速失败）杀 serve 进程组 → 端口关闭；修复 ab43d65（12-14 18:41，git show 核实）仅 +17/-1 改 warmup 选择器，探针误归因面未动；b82a559 的「serve 在场守卫」按 node_modules 链接凭证判装（diff 注释自述），不覆盖 serve 进程存活面。
  - 调查评估：问题源：add-pinned-tabs-bar 验证 harness（.fenix/verify-web-bridge.sh 与 verify-web-bridge-warmup.py）的失败面分层。已核实事实如上；第 4 轮的独立时间戳未在可回收证据中找到，按 fail_history 计数与修复提交时点（18:41）落在 18:24-18:41 区间，不单列断言。根因：系统性缺口——预热门失败在其自有层快速失败，但该失败不落命名信号、下游探针不知道 serve 已死，只能等满 240 秒并以误导性的「应用不可达」归因。与存量关系：plugin-rollout 能力页已通读，其隔离 profile 规则不含失败面分层；b82a559/ab43d65 分别补了装配链与选择器，均未补失败面呈现。结论：本轮以 4 轮学费实证该缺口，够格立项。
  - 建议：起草进化提案：warmup 预热门超时快速失败时直接落命名信号（如 warmup_gate_timeout 加 warmup 日志末行摘录）进验证契约错误面；探针启动前先查 serve 进程与端口监听在场，serve 已死则立即短路报 warmup 根因，不再空等 240 秒。

- **场景修订预算 2 次耗尽无落账，spec 冻结转人工待拍板**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：待处理 · 删除：是
  - 影响：add-pinned-tabs-bar 实现与替代验收已全部完成（21/21 任务、26 场景隔离 profile 全过、verification-report 已入库），却卡死在正式验证门禁：场景修订次数达上限（2）冻结转人工，自 12-14 18:57 起至窗口结束已挂起 7 小时余（回顾时点 STATE 仍 blocked），单 spec 累计成本已达 $36.77（STATE _cost_usd 实测）。
  - 证据：STATE.md 该条目 status=blocked、frozen=True，error 原文「用户指令冻结：原状态 testing · 场景修订次数达上限（2）：修订出口耗尽转人工——场景设计不可行须人工重审验证方案」；处置失败日志 10:57:04Z（revise_scenario_reverify 选项执行时上限守卫拦截）；处置记录 e880c5450b8e：重验证连续 4 轮应用不可达，连带需修订 18 个依赖官方导航缺省可见的场景；fail_history.json 末 4 轮全 infra 类零场景执行；judge_attribution.json（17:40 归因快照）把 ptb-* 失败判为 env 类 accept；STATE 字段 _judge_repair_claim_rounds=1、_judge_real_dispatches=4。
  - 调查评估：问题源：add-pinned-tabs-bar 验证门禁的场景修订出口。已核实：冻结由修订上限守卫按规则触发（防死循环设计本身正当），冻结时待决问题具体明确——18 个导航依赖场景加至少 1 个过度指定断言（ptb-empty-state-hint-line 断言 .fdx-ptb-bar 而实现空态渲染 .fdx-ptb-empty，处置记录 2a3e0bb9cde7）。归因边界：2 次修订预算被哪些轮次消耗在可回收证据中不可回溯（判据文件无逐次修订落账），judge 修复轮与 spec-review 轮修订均有可能、不下单因结论；末 4 轮 infra 类失败不消费该预算有实证，说明预算是在更早的混合形态轮次中耗尽的。与存量关系：知识域无修订预算条款；verify-progress 已有 fail_history、judge_attribution 等结构化台账但无修订账本。结论：冻结处置合规，缺口在预算透明度与移交质量，够格立项。
  - 建议：起草进化提案：verify-progress 增设场景修订账本（每次修订记录触发轮、judge 归因类 env/test-defect、修订场景清单）；冻结转人工时聚合移交包（待决场景清单、已过替代验收证据指针、剩余修订需求），让人工一次拍板即可执行。

- **核销锚 8 天 3 次续审未收敛清锚，零进展判定无明细**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：待处理 · 删除：是
  - 影响：12-06 常规窗口审查的核销锚（pending-writeoff，审查未收敛时挂起待续审的锚点）历经 8 天、3 次续审派发仍未解锁，末两轮被判零进展达上限清锚——窗口内又烧 1 次派发 run 与 1 条 critical 告警（未处理），原审查窗口的核销转入下一常规周期，核销周期被拉长到 9 天以上。
  - 证据：三次续审 manifest（.fenix/code-review/）redispatch_of 均为 code-review-1796547639（12-06 窗口审查，17 文件）：12-07 覆 1 文件 fenix-dsh-auth/index.js、12-11 覆 2 文件 bridge host/index.ts 与 upgrade.ts、12-14 15:54 覆最后 1 文件 specs/add-pinned-tabs-bar/prototype/annotator.js；末轮 run 产出 4 条新发现（1 minor + 3 info，result 自述）；升级告警 901d849c1277（code_review_writeoff_resume_unresolved：连续 2 轮派发未收敛已清锚）；代码锚点 _claim_writeoff_resume_dispatch（.fenix/core/admin_monitor.py:3650）自述 attempts 只封顶「零进展重派」，续审轮落部分覆盖会被抢救重写为新锚并清零计数。
  - 调查评估：问题源：code-review 台账的核销续审车道。已核实：派发链、末轮覆盖对象与新发现、清锚升级均成立；机制有界收敛（attempts 封顶零进展），清锚后「下一常规周期兜底」为设计内出口。未裁决点（多假说并存）：末轮已审完最后 1 文件并落了 4 条发现却仍记零进展，具体失配在落账写入失败还是覆盖判定口径，证据不足以裁决。与存量关系：知识域无核销锚条目；12-14 自省「人工裁决通道无收敛机制」覆盖告警堆积形态，本条是特定车道的收敛细节、不重复。结论：单次损失小（窗口内 1 次派发，run 仅 173KB），但「审完最后文件仍零进展」的形态值得取证，够格小立项。
  - 建议：给续审零进展判定加日志明细（轮次、已审文件、落账增量、判零进展命中的条件），下轮复现即可裁决；并评估锚龄超 7 天且剩余不足等于 1 文件时并入下一常规窗口全量清单（免点派）。

## 2026-12-16

### 浪费
- **判定车道停滞 2277 秒，告警触发仍零动作**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：planner-judge（验证场景计划的判定车道）本窗口 7 个 run 的 API 停滞（模型往返长时间无响应的纯空等）合计 2277 秒约 38 分钟，超过该车道 30 分钟日累计阈值，全部为无产出等待；较昨日窗口（全车道散布 3761 秒）形态收敛为单车道集中——判定循环 9 轮里 7 轮中招。
  - 证据：车道级日汇总行（数据摘要第 6 节）：planner-judge total=2277.0s runs=7 max=252.3s 已超 30 分钟阈值；逐 run 回源：窗口内 4 个 judge run 的 run_metrics 终态行实测停滞 833.0s（planner-judge-add-pinned-tabs-bar-1797300765-a1，占墙钟 52.4%）/351.1s（1797302356-a1）/75.4s（1797303522-a1）/321.7s（1797304599-a1），窗口边缘 3 个取自 api-stall 聚合行 251.5s/305.2s/139.0s，合计 2276.9s 与汇总行自洽；新车道级告警 b100ae901cdb（lane_stall_daily_budget：车道 API 停滞日累计超阈值，info 级）02:58 触发时已报 1880s，处置动作仅「留痕供 Dashboard 展示」。
  - 调查评估：问题源：add-pinned-tabs-bar 的验证场景判定循环（planner-judge 车道）。已核实：停滞数字逐 run 回源自 .fenix/runs/archive 各 jsonl 的 run_metrics 终态行与告警 evidence，车道汇总与逐 run 之和自洽。与存量工作关系：昨日回顾已立项「API 停滞吞噬 63 分钟墙钟」（建议车道候选环增停滞触发换道，状态待处理），本条不重复立项，仅补充两个增量事实——停滞从全车道散布收敛到 judge 单车道集中复发，且框架已新增 lane_stall_daily_budget 车道级聚合告警但动作面仍为零（info 只留痕）。根因归属与昨日条目一致：停滞型慢不触发换道、只在 run 后告警；provider 拥塞为候选归因、逐 gap 无字段可裁决，本条不依赖该归因。结论：复发证据确凿，价值在为昨日立项提供首批适用车道与告警动作面的落点。
  - 建议：昨日已立项的停滞换道提案执行时，把 planner-judge 车道列为首批适用范围（本窗口日累计最高的车道）；同时将 lane_stall_daily_budget 从纯留痕升级为动作触发——超阈值后对同车道后续判定 run 启用合批判定或错峰重试，并在 run_metrics 记录动作次数供复盘。

- **单 spec 烧至 92.6% 预算，告警后零处置**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：add-pinned-tabs-bar 单 spec 累计 input token 达 92.59M（预算 100M 的 92.6%），80% 提醒告警触发后到 spec 收尾又继续消耗约 11M；主体 run 实测成本合计约 $79.9（run 级 cost_usd 加总口径），其中判定循环 9 轮占 $36.71（46%）——预算告警在本框架中是死信：只落台账，无通知、无动作、无复盘。
  - 证据：告警 33eea813924b（token_budget：spec 预算 80% 提醒）12-15 02:53 触发，evidence _tokens_in=81673741、ratio=81.7%，handled=False 至窗口结束无处置记录；STATE.md add-pinned-tabs-bar 条目 _tokens_in=92592309（终值 92.6%）；run 级成本实测（.fenix/runs/archive 各 jsonl result 行 total_cost_usd）：planner-judge 9 轮合计 $36.71、实现车道中断重跑两轮 $37.60（impl-add-pinned-tabs-bar-1797234804-a1 $16.68 + a2 $20.92）、验证修复轮 $3.87、admin $1.69，合计 $79.87；数据摘要第 3 节确认该告警为窗口内 2 条未处理升级之一。
  - 调查评估：问题源：add-pinned-tabs-bar 的 token 预算监控闭环。已核实：告警数字与 STATE 终值均回源；$79.87 为 5 类 13 个 run 的 result 行 cost_usd 加总（不含 spec-review、knowledge-distiller 等无 cost 记录的 run，属下界）。成本构成评估：两轮巨型实现 run 中 a1 被 429 限流打断（昨日条目已查实）、a2 续用 a1 分支现场完成 merge，重跑浪费有限；真正占比最高的是判定循环 9 轮 $36.71——单轮均 $4.1、其中 1797296645-a1 单轮 $9.78（244 turns），判定轮全量重读上下文的模式值得审视。与存量工作关系：昨日「人工裁决通道无收敛机制」条目覆盖告警无响应的通道形态，本条不重复其结论；但 token 预算维度昨日与既有 todo 均无条目，属新缺口。结论：spec 已自然收尾未爆预算，无即时损失，但「预算告警零动作 + 消耗构成无复盘」的敞口在每个大 spec 都会复发（复发敞口=上次实测 92.59M token / 约 $80 单 spec）。
  - 建议：预算告警接入外置通知渠道（与人工通道条目的触达机制一并落地）；spec 转 pushed 终态时自动在 STATE 或 verify-progress 落一份车道级成本构成快照（run 数、token、cost_usd 按 agent_type 拆分）；评估 planner-judge 判定轮的上下文瘦身（连续判定轮共享增量上下文而非每轮全量重读）。

### 失误
- **fast-track 结果文件被硬校验打回重派一轮**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：待处理 · 删除：是
  - 影响：fix-pinned-tabs-popup-and-session-race 首轮 fast-track run（32 分钟、429 turns、$17.59）产出的结果文件因非 PASS 场景缺合法 classification/evidence 被框架硬校验整文件拒收，重派第二轮纯修复性 run 消耗 376 秒、$2.75；第一轮 run 内自校验（result_gate selfcheck）实际执行过却以 ModuleNotFoundError 失败退出，run 带着违规结果文件照常收尾。
  - 证据：daemon ERROR（fenix-harness.log 行 17486）2026-12-15T03:56:36Z：fast-track 硬校验不通过，场景 ptb-coexist-sidebar-tabs-pin-both-modes（官方分段控件两态共装回归场景）非 PASS 却无合法 classification 与 evidence；首轮 run jsonl（impl-fix-pinned-tabs-popup-and-session-race-1797305063-a1）实测含 `selfcheck exit=1` 与 `ModuleNotFoundError: No module named 'core.agent_runner'`——selfcheck 从 worktree cwd 运行 import 必败；第二轮 jsonl（1797306997-a1）记录 agent 试错后定位「module lives there — cd /root/fenix-harness && python3 -m core.agent_runner.result_gate --selfcheck」，随后 selfcheck PASS；merge 提交 ed1db13（12-15 12:02 本地）自述「result_gate selfcheck PASS + validate_fast_track_result 对设计集15/15零违规」。重派零间隙：首轮 03:56:36Z 结束、次轮 03:56:37Z 开跑。
  - 调查评估：问题源：fix-pinned-tabs-popup-and-session-race 验证收尾轮的 result_gate（fast-track 结果文件合规自校验器）运行环境约定。已核实事实构成完整因果链：run1 selfcheck exit=1（模块不可 import）→ 违规结果文件照常提交 → 框架侧 validate_fast_track_result 打回 → 零间隙重派 → run2 自行找到 /root/fenix-harness 运行点后 PASS。根因裁决为系统性缺口而非一次性失误：selfcheck 的正确 cwd（/root/fenix-harness，daemon 内嵌框架代码所在地，worktree 内无 core/）在 fast-track 任务载荷与知识域均无记载，第二轮靠 agent 试错恢复、属运气而非机制。与存量工作关系：verify 契约「非 PASS 场景 MUST 带 classification/evidence」是既有规则且框架硬校验防线有效拦截，缺的是 run 内自检可执行的 cwd 约定；spec/changes 活跃区无相关立项。结论：本轮损失 $2.75/376 秒，同类 run 每次都会复发同型失败。
  - 建议：fast-track 车道任务载荷固化一行 cwd 约定：result_gate selfcheck 必须从 /root/fenix-harness 运行（`cd /root/fenix-harness && python3 -m core.agent_runner.result_gate --selfcheck <结果文件>`，第二轮已实证该路径可行）；同时把该约定蒸馏进验证相关知识域能力页，防后续车道再以整轮重派为学费。

- **冻结场景文件 3 场景定义与备份双缺失，靠 run 内重建**
  - 自进化：问题部分成立 / 建议部分合理 / — 不需要
  - 影响：fix-pinned-tabs-popup-and-session-race 首轮验证出题时，设计集 4 个新增场景中的 3 个（拖拽固定到页签栏、溢出收缩与下拉、右键菜单关闭其他）在冻结场景文件中无 steps 定义、备份文件同样缺定义，pm_engine（验证计划引擎）按「宁少验一个，不写必败文件」止损剔除；后由 run 内按 tasks.md 的 delta 指令重建，最终 15/15 全验——本轮无实际验证缩水，但暴露冻结场景文件写入原子性与备份兜底的双缺口，3 定义如何丢失的根因未定。
  - 证据：daemon ERROR（fenix-harness.log 行 11371）2026-12-15T03:40:52Z：「无理由缺失且备份缺定义的场景定义不可恢复，从本轮验证集剔除」并列出 3 个场景 ID；当前 .fenix/verify-progress/fix-pinned-tabs-popup-and-session-race/test_scenarios.json 实测 15 场景全含完整 steps（含被剔除的 3 个，文件 mtime 11:44 本地即 run 内重建时刻）、无 .bak 备份文件在场；spec/changes/fix-pinned-tabs-popup-and-session-race/tasks.md 任务 4.1 明文「按 delta 的 WHEN/THEN 重建步骤」并列 4 新增场景 ID；走查提交 cf2290e（11:55 本地）「15/15通过（4新增场景全过）」与 ed1db13「validate_fast_track_result 对设计集15/15零违规」证实覆盖最终补齐。
  - 调查评估：问题源：fix-pinned-tabs-popup-and-session-race 的冻结场景文件生命周期（出题→冻结→验证消费）。已核实：03:40 剔除时的缺失状态（ERROR 原文）、11:44 重建后的健康状态（当前文件逐条实测）、覆盖最终补齐（两份走查提交自述）均成立。归因证据边界：3 定义如何丢失不可裁决——假说含出题轮写入不完整、修订轮覆写截断、备份快照点早于残缺发生（备份「同样缺定义」说明残缺发生在备份创建之后且备份未随有效写同步刷新），当日证据不足以在假说间取舍，结论只到形态层：冻结文件可进入「定义缺失+备份缺失」的双重兜底失效状态。pm_engine 的止损决策本身正确（防写必败文件）。与存量工作关系：昨日「场景修订预算 2 次耗尽」条目覆盖修订出口治理，未覆盖场景文件写入完整性；verify-progress 已有 fail_history 等台账但剔除事件仅存日志单行。结论：有惊无险但缺口实存，值 small 立项。
  - 建议：冻结场景文件写入走「validate_scenario_dicts 校验通过才原子替换」路径，备份随每次有效写同步刷新（保证任一时刻备份可用）；pm_engine 止损剔除时同步在 verify-progress 落剔除台账（场景 ID、原因、后续重建记录），不再只留日志行。

### 可改进
- **处置已闭环的告警不联动关闭，超龄清单混入已修复项稀释信号**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：窗口内至少 3 条 major 告警实际已收口或已处置，却以 handled=False 持续挂账计入超龄清单：两条验证环境阻塞告警对应的修复提交 12-14 当天已落地，一条场景墓碑告警的处置记录同刻已判 resolved——人工看超龄清单时无法区分「待拍板」与「已解决未关单」，信号被噪声稀释。
  - 证据：告警 67b96691e46a（manual-intervention：冻结场景文件墓碑条目 ptb-session-delete-auto-closes-tab 致 add-pinned-tabs-bar 卡 blocked）12-15 02:03 创建 handled=False，而同刻同描述的处置记录 8d06eddbb372 已 result=resolved（revise_scenario_reverify：33 条场景集成对写回，当前场景文件实测已无墓碑）；告警 2a3e0bb9cde7（12-14 10:07，被测插件与共存前提未进验证装配链）与 e880c5450b8e（12-14 10:57，warmup 壳层就绪判据失配致 4 轮重验证不可达）的修复提交 b82a559/ab43d65 均在 12-14 17:53/18:41 落地（git log 核实），两条告警至今 handled=False。
  - 调查评估：问题源：admin_alerts.json 台账的生命周期管理。已核实：三组「处置闭环/修复落地但告警未关」的事实链均成立（处置记录与告警同刻孪生、修复提交与告警龄期交叉核对）。根因：告警关闭与处置/修复两个动作之间无联动——处置记录 result=resolved 落库时框架不回写原告警 handled 位，修复提交后也无核销环节；超龄告警的每日催办把已收口项与真待办混在一起逐日累积（全量台账口径超龄 11 条）。与存量工作关系：昨日「人工裁决通道无收敛机制」条目（待处理）覆盖的是人工响应侧死信——升级发出去没人答；本条覆盖台账侧闭环——已办结的事不销账，两者互补不重复（前者是「无人响应」，后者是「办了不销账」）。结论：够格随 admin 车道小改进落地。
  - 建议：处置记录 result=resolved 落库时自动将同指纹/同描述的原告警置 handled 并回链处置记录 id；admin 周期处置轮增加一个核销步骤：对 handled=False 超 24h 的告警抽查其描述问题是否已被后续提交/处置解决，已解决即关单留痕。

## 2026-12-17

- 自上次自省以来无 SPEC 活动，跳过自省。

## 2026-12-18

### 浪费
- **主树残留 2 行无主探针注释与三个已完结 SPEC 的锁文件遗骸**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：当前主树唯一源码残留是 fenix-dsh-pinned-tabs/client.js 末尾 2 行未提交改动（含注释 /* hmr-probe-aging */），作者不可考；另有 3 个 0 字节 .tasks.md.lock（SPEC 任务清单的写锁文件）遗骸。单笔量级极小，但复发敞口＝下轮 maintree_stray_wip_stale（主树散件 WIP 滞留盘点告警）与 untracked 族信号将把它们升级为新告警，继续消耗每轮 admin 盘点轮的归因核查预算。
  - 证据：git status 与 git diff 核实 client.js 仅 +2 行（空行＋注释，文件 mtime 2026-12-17 16:01:25）；git log --all -S "hmr-probe-aging" 全分支零命中——该注释从未被任何提交引入；.tasks.md.lock×3 位于 spec/changes/add-sidebar-menu-drag-order（12-02）/add-sidebar-tabs-toggle（11-30）/fix-pinned-tabs-popup-and-session-race（12-15），三个 SPEC 均已完结合并（后者 merge 见 e0fe666），锁文件未随收尾清理。
  - 调查评估：在处置 12-17 admin 盘点轮（run admin-dsh-plugins-1797476131）收口后的主树状态时暴露。已核实事实：diff 仅 2 行注释、git log -S 全分支零命中、mtime 晚于该处置轮收口时点（其 tracked 残留登记表 stray_tracked_registry.json 当前 tracked 为空），属处置轮之后新落的工作区改动。根因：作者不可考——可回收证据（提交历史、核销记录）零命中，结论只写到形态层（无主探针注释残留），多假说并存（dsh web 产品会话直改遗留／某车道 HMR 探针未清），不给单一归因。与存量工作关系：知识域 stray-wip-disposal 已定义 tracked 散件的完整处置口径（按度数台账处置），本残留尚未进入盘点；untracked 锁文件遗骸属 untracked 族信号（archive/ignore/delete 三裁决）管辖，非源码散件，无重复立项。结论：损失极小但会喂给下轮盘点产生新告警噪声，顺手处置即可，不支撑独立立项。
  - 建议：人工或下轮 admin 处置轮确认 /* hmr-probe-aging */ 注释无保留价值后删除，或随 fenix-dsh-pinned-tabs 下次迭代一并收编；框架在 SPEC 收尾（archive/merge）时主动清理 .tasks.md.lock 写锁遗骸，可并入告警台账卫生项一并立项。

### 失误
- （当日无）

### 可改进
- **告警姊妹条目核销不联动，12 条超龄催办的标的物实际已全部消解**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：数据摘要报「超 24 小时未处理提醒 12 条（最长一条自述已登记 10 天 8.2 小时）＋升级告警未处理 1 条」，经台账逐条回源核查，13 条无一需要活处置：9 条 maintree_stray_wip_stale（主树散件 WIP 滞留盘点告警）标的物已被提交覆盖核销，3 条为已失效或纯记录性质，1 条当轮标的物已入库。复发敞口＝每轮 admin 盘点轮被迫携带对已收口条目的重复催办核查（12-17 轮处置记录即含「催办核查 5 条 24h+ 全收口」动作），且噪声每天重复进入自省摘要。
  - 证据：admin_alerts.json（.fenix 告警台账，共 120 条）中 maintree_stray_wip_stale 的 signal（盘点信号）族 10 条全部 handled=true，核销注记写明「认领核销：指纹文件集已全部被条目基线后提交覆盖（佐证提交 db6e717dfce / f15f0f9695d）」；而同族 9 条超 24h 的 escalation（升级告警）全部 handled=false，自身 resolve_note 却已写「标的物已消解：同族 signal 条目认领复查命中」——同一事实两种闭环状态并存。3 条其余未处理 escalation：token_budget（add-pinned-tabs-bar 预算 81.67M/100M 提醒，12-15）对应 SPEC 已于 e4f577a 完结合并；code_review_writeoff_resume_unresolved（code-review 锚续审 2 轮未收敛）自述已清锚停止自动续审等下一周期；self_review_phantom_failure（daemon 终态与产物侧失败归因分叉）自述「不计入」。
  - 调查评估：在处置 12-17 admin 盘点轮（run admin-dsh-plugins-1797476131）登记的升级告警时暴露，问题源是框架告警生命周期管理而非散件本身。已核实事实：逐条读取 admin_alerts.json，maintree_stray_wip_stale 每轮盘点产生 signal＋disposition（处置记录）×2＋escalation 四类条目；signal 条目随后被认领核销（handled=true，注记引用覆盖提交 db6e717dfce=dashboard-bridge 13 文件集与 session-grouper 2 文件集、f15f0f9695d=session-resume 10 文件集），但同族 escalation/disposition 姊妹条目仅被补写同样的 resolve_note，handled 标志不联动翻转——12-07 至 12-17 共 10 轮盘点全部如此，属系统性模式而非一次性失误。根因：同族条目核销联动缺失的状态机缺口（signal 核销不传播到同 dedup_key/同族姊妹条目）。与存量工作关系：活跃区 16 个 SPEC 目录与 .fenix/STATE.md 在飞条目均无覆盖告警台账状态回写者（add-dsh-ops-alert-badge 是 dsh web 侧告警徽章 UI，非台账回写机制）；知识域 stray-wip-disposal 只定义散件处置口径、不涉告警状态机，非重复立项。结论：真实待处置告警为零而统计口径报 13 条未处理，支撑框架侧立项做核销联动与一次性僵尸条目清理。
  - 建议：框架侧立项：同 dedup_key（告警去重键）/同族 signal 核销时，联动把同族 escalation 与 disposition 置 handled=true；「未处理／超 24h 未处理」统计口径过滤已带「标的物已消解」核销注记的条目；对当前 12 条超龄僵尸催办做一次性批量核销。

## 2026-12-19

### 浪费
- **超龄催办台账逐轮重复核查已收口告警，核查结论无处回写**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：待处理 · 删除：是
  - 影响：每轮 admin 盘点处置轮（周期派发的告警核查 run）都重复核查同一批已实质收口的超龄告警并得出相同结论，窗口内 2 个成功 run（admin-dsh-plugins-1797560524、admin-dsh-plugins-1797565026，均为处置轮）各自花费一轮「催办核查 5 条 24h+」动作；超龄积压不衰减，该重复劳动按约每天 2 轮处置轮持续发生，复发敞口为每轮处置轮中一次核查动作的 token 与时长。
  - 证据：知识页 stray-wip-disposal.md 度数台账第 47/48 度记录分别写明「同轮催办核查 5 条 24h+ 收口（3 条 run_stall 三 run 确认 runs/archive/ 终态 mtime 2026-12-07、登记 handled 标志未置位留框架管理）」，两轮结论逐字同义；本轮只读核查 .fenix/admin_alerts.json：未处理告警 67 条、其中超 24h 59 条，按 signal_type 分布 maintree_stray_wip_stale（主树 tracked 散件 WIP 滞留告警）28 条、run_stall_budget_warning（run 预算停滞告警）14 条，最早 created 2026-12-06T18:22Z；数据摘要口径为窗口内超龄提醒 13 条（全量台账口径），两口径未逐条对齐、不影响结论方向。
  - 调查评估：在处置 dsh-plugins 项目 admin 盘点轮时暴露。已核实：知识页两轮处置记录与 admin_alerts.json 台账交叉一致，旧 4/5 文件集确已随 db6e717（2026-12-15 13:06+0800，「收编主树全部 WIP」，19 文件 +2938 行，git show 核对）入库、当前 git status 对应文件零残留，即台账里相当一部分超龄条目的问题本体已终结，但告警条目 handled=False 原样留存，处置轮无置位通道（设计上交给框架自动管理），核查结论只能写进知识页记录、下一轮又从零重查。根因：告警条目生命周期与实质收口事件（文件集入 HEAD、被引 run 终态归档）不联动，核查动作是纯读操作、产物无处沉淀，形成「每轮重查、结论同义」的循环。与存量工作关系：stray-wip-disposal.md 规则 6 已将处置轮动作面收敛为「本页回写+处置记录」二件套（零触碰保护人工现场，方向正确），本条缺口在其之外的台账衰减机制，非重复立项。结论：系统性缺口，值得与告警台账生命周期联动置位（见 improvements 同主题条目）合并立项；短期可先做核查短路止损。
  - 建议：短期：处置轮核查超龄条目前先读上轮处置记录，对已确认实质收口且台账状态未变的条目直接引用上轮结论、跳过重查，并在处置记录标注「沿用第 N 轮核查」。根治：见 improvements「告警台账与实质收口联动」条目，置位后重复核查自然消失。

### 失误
- （当日无）

### 可改进
- **主树散件形态拍板提请挂起 11 轮，升级通道无人工响应闭环**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：待处理 · 删除：是
  - 影响：向人工的二选一拍板提请（规则 6：为 dsh web 会话作者形态建立 worktree 车道，或明示认领主树直改形态）自 2026-11-24 随知识页沉淀起持续挂起，至 2026-12-18 已第 11 轮、约 24 天零响应；escalate 转人工口径自 2026-11-14（第 4 度）生效至今。后果：主树散件 WIP 告警源无法除名，窗口内产生 2 条 major 升级告警与同源 signal 告警，台账积压（摘要口径超龄提醒 13 条，最长登记龄期 11 天 8.1 小时）；复发敞口为每 30 分钟盘点周期一次 signal 告警加每天约 2 轮处置轮 run 的持续消耗。
  - 证据：升级告警 4439e6c6aa3f（2026-12-18T02:28Z，7 文件，指纹 118f7bbd13f83900，maintree_stray_wip_stale）与升级告警 c99c96a3d3cc（2026-12-18T03:41Z，6 文件，指纹 1cb0001e9ecb6f51，同信号）的 recommended_action 均为「拍板规则 6 二选一提请（第 10/11 轮挂起中）」；知识页 stray-wip-disposal.md 度数台账记录「规则 6 第 11 轮挂起」与第 47/48 度处置明细；人工当日活跃证据：提交 a3e284a（10:44+0800）与 97c5c5d（11:05+0800）认领收编 pinned-tabs client.js、提交 57aff38/fc31626（15:41/15:50+0800）brand-fenix 锁定标两连提交——人工在主树正常工作但不响应提请。
  - 调查评估：在处置 dsh-plugins 项目 admin 盘点轮（maintree-stray-wip 能力域）时暴露。已核实：告警条目、知识页台账、git log 三方交叉一致；人工当天有 4 次主树提交，触达通道未必失效但响应确实缺位。评估：系统性缺口而非一次性失误——escalate 的实现方式只是把拍板请求写进告警 recommended_action 与知识页台账，无强触达（dashboard 徽章、推送等入口未消费该裁决项）、无响应时限、无超时降级默认，人工不响应时处置轮只能无限期零触碰维持。人工未响应的根因多假说并存（未有效触达；触达但视主树直改为常态认为无需拍板；拍板动作入口不明确），当日活跃提交证据不足以在假说间裁决，故建议不指向特定根因，转向机制面。与存量工作关系：stray-wip-disposal.md 规则 4/6 的零触碰口径是防误处置的保守设计（互补，本条不否定其价值），残余缺口在「升级有出无回」的响应闭环。结论：值得立项「升级裁决项响应闭环」——响应时限加保守降级默认加人工可推翻，属框架层改进，SPEC 落点在 admin escalation 链路。
  - 建议：立项升级裁决响应闭环：规则 6 类提请挂响应时限（如 7 天），超时自动启用保守默认口径（按「认领主树直改形态」——盘点命中已知人工作者形态特征集即免升级、降级为 info 留痕），人工可随时登记裁决推翻默认并恢复原口径；同时评估把待拍板裁决项接入既有 dsh web 运维告警徽章（spec/changes/add-dsh-ops-alert-badge 载体）形成强触达。

- **知识审计矛盾疑点仲裁入口文件缺失，升级疑点 11 天悬置**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：知识审计车道两条 escalated 级 contradiction（同页规则冲突经连续 2 轮复核无确定性判定后升级待人工）无限期挂起，最长一条龄期 11 天（first_seen 2026-12-08）；审计报告每天重报待人工清单并产生聚合留痕提交，知识页 disputed 注记长期悬挂，降低后续 agent 消费该页时的置信度；复发敞口为每天一次审计体检轮的重复升级开销。
  - 证据：审计疑点指纹 3b30f08e（contradiction，pages 均为 stray-wip-disposal.md，first_seen 2026-12-08，review_rounds=2）与 088d8f43（同页同形态，first_seen 2026-12-18，review_rounds=2），均 status=escalated（.fenix/knowledge_audit_findings.json 只读核查）；体检报告 knowledge_audit_report.md（2026-12-19 00:00，过 8/修 0/待人工 3）写明仲裁入口为 .fenix/knowledge_audit_arbitration.json（登记 fingerprint/decision/decided_at/note，框架检查点自动消费），本轮只读核查该文件不存在；提交 b234d86（2026-12-19 00:00）为聚合升级留痕。
  - 调查评估：在处置 dsh-plugins 项目知识审计体检轮时暴露。已核实：两条疑点均挂在同一页 stray-wip-disposal.md 自身（度数台账各特征集条目间的口径表述被审计判为矛盾），页面头部 disputed 注记（since=2026-12-08 fps=3b30f08e）即第一条的页内投影，三方一致。评估：系统性缺口——审计车道的 escalate 出口只有登记指纹与写报告，仲裁登记文件自始不存在，人工即便想裁决也无既成入口与模板，升级与响应之间完全断链。文件缺失的直接成因（从未建立，或建立后被清理）未深究、多假说并存，但两种假说下改进方向一致，不影响建议。与存量工作关系：与 maintree-stray-wip 能力页的处置提请（本日另一条目）是同一「升级待人工无闭环」主题在两个子系统（审计仲裁、admin escalation）的独立实例，落点不同、可同批立项。结论：需一次性人工动作首建仲裁入口，框架侧补首建与触达。
  - 建议：人工一次性动作：按报告口径创建 .fenix/knowledge_audit_arbitration.json，登记两条指纹的 decision（人工读页判定台账条目间是表述差异还是真冲突）与 note；框架侧立项：审计轮 escalate 时若入口文件不存在则首建含模板字段的空文件，并把「待人工 N 条」纳入统一升级触达通道（与 admin escalation 响应闭环同批）。

- **告警台账与实质收口不联动，超龄未处理条目只增不减**
  - 自进化：问题部分成立 / 建议部分合理 / — 不需要
  - 影响：admin_alerts.json 台账未处理告警 67 条、其中超 24h 59 条（本轮只读核查，最早 created 2026-12-06T18:22Z，已积压约 12.5 天），数据摘要口径窗口内超龄提醒 13 条；问题本体已终结的告警（特征集已入 HEAD、被引 run 已终态归档）持续滞留台账，成为逐轮催办与逐轮核查的源头；复发敞口为每条已收口告警在台账内的无限期滞留加每轮处置轮的关联核查消耗。
  - 证据：典型实证：maintree_stray_wip_stale 旧 4/5 文件集告警所指改动已随 db6e717（2026-12-15 13:06+0800，git show 核对 19 文件 +2938 行收编主树全部 WIP）入库、当前 git status 零残留，但对应告警 handled=False 仍在台账（本轮 python 只读核查 signal_type 计数：maintree_stray_wip_stale 未处理 28 条、run_stall_budget_warning 14 条、maintree_untracked 族 8 条等）；知识页第 47/48 度处置记录均写明「登记 handled 标志未置位留框架管理」——盘点自动复位只复位信号状态，不复位已发告警条目。
  - 调查评估：在处置 dsh-plugins 项目 admin 盘点轮时暴露，与 waste 条目（重复核查）同一机制缺位的两面，此处立项根治面。已核实：db6e717 收编内容、git status 残留为零、台账 handled 标志状态三方一致；「盘点自动复位」与「告警条目置位」分属两条链路、无联动，为已核实事实。评估：系统性缺口——告警条目生命周期缺少「实质收口自动判定」环节，admin 处置轮按设计无置位权（防误标），框架侧又只在信号层复位，结果台账只进不出。与存量工作关系：stray-wip-disposal.md 规则 6 二件套动作面（互补，不冲突）；本条与「升级响应闭环」条目分别解决台账的衰减与升级的响应，两方向合并可立一个「告警生命周期治理」SPEC。结论：立项价值明确，判定依据（文件集入 HEAD、run 终态归档）在现有数据中均已可程序化获取。
  - 建议：立项告警台账生命周期治理：处置轮核查确认实质收口（告警特征集文件已全部入 HEAD、被引 run 存在终态归档）时，按 dedup_key 与指纹关联自动置位 handled 或移入归档，处置记录回写收口引用（如 db6e717）；对多轮核查结论相同的条目建立核查缓存，避免跨轮重复核查。

## 2026-12-20

### 浪费
- **告警台账 15 条超龄催办零核销，第 49 度处置轮空转一轮**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：全天唯一 run 是 maintree_stray_wip_stale（主树 tracked 未提交改动滞留超宽限的周期盘点告警）的第 49 度处置轮，在确认「6 文件内容零演进、维持零触碰」后收工，过程还含 1 次 61.3 秒 API 停滞（模型接口往返超时的过程性信号）；台账侧 15 条超 24 小时催办每日全量重发（最长龄期 12 天 8.2 小时），其中 5 条已连续三轮核查确认实质收口仍重复核查——全天等待人工裁决期的消耗，产出零新信息。
  - 证据：数据摘要第 2 节总 run 数 1（成功）且第 3 节超 24h 提醒 15 条；第 6 节 api-stall 行 run admin-dsh-plugins-1797651695（第 49 度处置轮）stalls=1 total=61.3s；知识页 stray-wip-disposal 度数台账第 47/48/49 度处置记录均自述「催办核查 5 条 24h+ 实质收口……登记 handled 标志未置位」；第 49 度最终处置记录 38f271a6afa1（.fenix/admin_alerts.json 中 pending 的 disposition 条目）同文。
  - 调查评估：问题源=规则 6（知识页中「人工裁决提请挂起中」的流程约束条款）挂起期的处置口径执行。已核实：git show c2ffcaa 确认第 49 度回写仅 spec/knowledge 三文件共 7+/6-，主树 6 个 dashboard-bridge 文件字节级零触碰（git status/diff --stat 与告警清单逐项一致），处置动作合规；告警台账现存 140 条，超龄催办按全量口径每日重发。根因：告警台账缺核销探测、等待期频控未固化（机制缺口，非执行失误——处置行为本身按知识页现行口径设计如此）。与存量：11-18 既有条「同指纹一天 5 轮处置空转」（已标值得立项待处理）覆盖频控面，现状已自然收敛至约一日一轮（12-18 仍两轮：run 1797560524+1797565026）；本条是两族缺口在本窗的实例与恶化留痕（催办龄期至 12 天、每日 15 条）。结论：单日消耗小（分钟级 run + 1 枚 7 行回写 commit），但结构上每日复现直至人工拍板规则 6。
  - 建议：按下方两条改进条立项收口（台账自动核销 + 静默期频控固化与触达强化）；人工侧尽快对规则 6 二选一拍板（为 dsh web 会话/人工直改主树形态建 worktree 车道，或明示认领主树直改形态），断掉告警源。

### 失误
- （当日无）

### 可改进
- **告警台账缺核销探测，实质收口条目每日重催不销账**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：超龄催办台账每日全量重发 15 条，其中 5 条已实质收口（3 条 run_stall 类催办对应 run 已于 2026-12-07 终态归档；2 条旧 maintree_stray 类文件集已随提交 db6e717——12-17「收编主树全部 WIP」的人工提交——入库零残留）仍 handled=false（告警台账的已处理标志位）连续三天每日重催；复发敞口=每拖一天多一轮 5 条核查动作加 15 条催办噪音，且第 49 度同款 saga 每日还会新增 1 条超龄登记。
  - 证据：数据摘要第 3 节「超 24h 提醒 15 条（全量台账口径）」含 12 天 8.2 小时龄期条目；知识页度数台账第 47 度（2026-12-18 run 1797560524）、第 48 度（run 1797565026）、第 49 度（2026-12-19 run 1797651695）处置记录连续三轮自述「催办核查 5 条 24h+ 实质收口（3 run_stall 确认 .fenix/runs/archive/ 终态 mtime 2026-12-07；2 条旧 4/5 文件集随 db6e717 入库零残留）……登记 handled 标志未置位留框架管理」；处置记录 38f271a6afa1 同文。
  - 调查评估：问题源=admin 告警台账（.fenix/admin_alerts.json）的生命周期管理。已核实：台账现存 140 条，超龄催办每日全量重发；被核查的 5 条在 12-17/12-18（两轮）/12-19 三轮处置中逐轮确认实质收口却无一核销——催办条件已消失（run 已终态归档、文件集已入库）而台账无自动探测面，只能靠处置轮每轮重做只读核查再口头确认，形成「核查-确认-不销账-再核查」循环。根因：机制缺口（告警条件消失/人工已回应的核销探测缺位），非一次性失误。与存量：11-03「升级告警条件消失后不核销」与 11-14「人工以提交回应的核销探测缺位（建议指纹文件集全部入 main 即自动核销回填 commit 引用）」两既有条已覆盖同族缺口，本条为其延续恶化（登记龄期 3 天级→12 天、每日催办量 1 条级→15 条）；Fenix Harness 活跃进化区 evo-recurring-stray-remediation 只管 tracked 散件复发根治、不覆盖台账核销，互补不重复。结论：小而确定，立项即可断掉每日核查空转并净化催办面。
  - 建议：立项告警台账自动核销：run_stall 类在对应 run 落终态归档时自动置 handled；maintree_stray 类在指纹文件集全部进入 main 时自动核销并回填 commit 引用；人工裁决项（如探针残留的认领/丢弃）不纳入自动核销，仍走人工。

- **等待期静默期频控未立项固化，规则 6 提请 12 轮挂起无触达**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：规则 6（知识页流程约束条款：向人工提请二选一——为人工/dsh web 会话直改主树形态建 worktree 车道，或明示认领主树直改）自 2026-11-24 蒸馏入知识页起挂起，可见计数已至第 12 轮（2026-12-09 第 3 轮→2026-12-19 第 12 轮），提请只写入处置记录文本、无必达触达通道与响应状态跟踪；等待期内处置轮维持每日全量一轮（12-18 同日两轮为证）。复发敞口=人工每多拍板一天，多烧一轮分钟级处置 run 加一枚知识页回写 commit，并多一轮 15 条催办噪音。
  - 证据：知识页 stray-wip-disposal 规则 6「流程约束升级提请挂起中」+ 溯源节第 3 轮（run 1796811811）至第 12 轮（run 1797651695）逐轮「维持挂起」记载；处置记录 38f271a6afa1「对人类的建议」段自述「规则 6 提请已挂起 12 轮，请拍板二选一」；11-18 既有条建议「同指纹首次升级后进入静默期（12 小时内同指纹重检只记 info 留痕或降频至每日一轮）」已标「值得立项 · 待处理」至今未立项（spec/changes 活跃区无对应目录）。
  - 调查评估：问题源=maintree-stray-wip 域（主树散件 WIP 盘点信号处置能力域）的升级消费端。已核实：第 4 度起零触碰+escalate 转人工口径与规则 6 挂起动作面（本页回写+处置记录二件套）均已蒸馏且第 49 度执行合规，不算新发现；缺口有二。其一，11-18 既有条的静默期频控建议停在做条阶段，spec/changes 活跃区与 Fenix Harness 进化区均无对应立项，频控现状（约一日一轮）只是盘点周期拉长的巧合而非机制保障（12-18 同日两轮处置 run 1797560524+1797565026 为证）。其二，提请通道=处置记录文本，无已读/响应状态面，人工是否看到无感知，催办机制只重发不封顶不降频——12 轮零响应本身就是触达失效的实证。根因：机制缺口（人工响应无感知 + 等待期频控未固化），非一次性失误。与存量：与 11-18「同指纹一天 5 轮处置空转」条同族延续（增量=挂起轮数 5→12 的恶化实证与触达面缺口的显式化），与本日核销条互补（一条管销账、一条管触达与频控）。结论：人工拍板是唯一出口，机制侧可固化频控与触达，防未来同类长 saga 再空转。
  - 建议：立项两件：其一，把静默期频控固化进盘点链——同指纹升级挂起后处置动作面封顶每日一轮、零演进重检只记 info 留痕不再起全量处置 run；其二，规则 6 类人工提请挂显式响应状态与必达触达（如每日摘要置顶或微信桥接推送一次），响应前催办降频而非全量重发。

## 2026-12-21

### 浪费
- **升级告警 17 条未处理堆积 13 天，每日处置轮重复复核空转**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：admin 告警台账堆积 17 条未处理升级告警（其中 16 条超 24 小时），最长龄期 13 天 8 小时；每日处置轮都要重复复核这批超龄催办——12-20 当轮核查 5 条，结论与 12-18、12-19 两轮逐字同源（3 条 run_stall 确认终态归档留框架管理、2 条旧文件集已随提交入库零残留），属零信息增量复核；台账信噪比被同指纹逐日新增条目稀释，真实需人工介入项的可辨识度下降。复发敞口：人工未拍板前每日新增 1 条升级告警外加一轮催办核查（12-20 当轮 run 耗时 72.7 秒）。
  - 证据：.fenix/admin_alerts.json 台账直读核实：kind=escalation 共 18 条，仅 1 条已处理（告警 8c0920a1819b，12-06 登记的 arbiter/repair 车道环境不可用升级），其余 17 条全部 handled=false；其中 14 条为 maintree_stray_wip_stale（主树 tracked 散件 WIP 无主滞留的盘点信号，major 级）自 12-07 09:51 起逐日登记；最老的告警 3b6f6dba6d75（12-07 登记的 5 文件散件滞留升级）已挂 13.3 天，与摘要「13 天 8.2 小时」吻合；摘要「16 条超 24h」与台账口径自洽（17 条未处理减去 12-20 当日新告警一条）。
  - 调查评估：在 admin 全局盘点处置轮暴露（spec=None，无在飞 SPEC 关联）。已核实事实：台账 17 条未处理升级、逐日一条的节奏与知识页度数台账（bridge 特征集第 47→50 度，2026-12-18 至 12-20 每日一轮，提交 3e38320 已核）逐日对应；每轮催办核查 5 条的结论三度一致。根因不在处置执行——处置轮按知识页规则 6（流程约束升级提请挂起中：向人工的「worktree 车道 or 主树直改认领」二选一提请待响应，动作面收敛为本页回写加处置记录二件套）执行完全正确；堆积根因有三：(a) 人工对该提请 13 轮持续未响应（自 12-08 起），是整个循环的源头；(b) 框架对同指纹告警逐日生成新升级条目，无合并去重；(c) 维持型处置不被生效核查认可（见 improvements 条）。与存量工作关系：知识页 stray-wip-disposal 已蒸馏处置口径（零触碰加 escalate 属既定规则，第 4 度起强制），重复复核本身是口径内动作，不算新发现；但告警台账生命周期管理（去重、维持态收口）不在既有知识页覆盖内。结论：单日成本很小（一轮 72.7 秒），但 14 天累积形成 17 条账面积压与每日固定复核开销，属系统性噪音积累而非一次性浪费。
  - 建议：向人工重发规则 6 二选一提请时附上台账堆积量化（17 条未处理、最长 13 天），推动拍板——这是唯一根治路径；框架侧由 improvements 条立项解决同指纹去重与维持态语义，拍板前逐日新增告警由语义修复自然消解，无需处置轮改变动作面。

### 失误
- （当日无）

### 可改进
- **生效核查缺维持态语义，零触碰维持被逐日误报为处置未收口**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：待处理 · 删除：是
  - 影响：12-20 起新增「Administrator 处置终态未收口」类升级告警：AdminMonitor 孤儿处置收敛核查（框架对已终态处置组回查动作是否实际生效的机制）在处置轮按口径零触碰维持后必然判「未生效」，fail-closed（生效核查不通过即升级人工的保守策略）逐日升级人工。复发敞口：规则 6 挂起期间每轮处置后固定复现 1 条假性「需人工介入」告警，与 14 条真实滞留升级混在同一台账，稀释人工甄别效率；按当前节奏未来每日再增 1 条。
  - 证据：升级告警 75e3a5a4d012（AdminMonitor 孤儿处置收敛核查产物，12-20 12:48+0800 登记，handled=false）description 明言「处置组已终态但底层信号 maintree_stray_wip_stale 仍未收口，生效核查未找到动作已实际生效的真实状态证据」；其 evidence 字段列出核查依据为「对账窗口内无解冻族 Transition 留痕、无提交类旁证、无 STATE 旁证」——而知识页规则 4/6 规定的零触碰维持动作面（不提交、不解冻、不动 STATE）天然三类旁证皆无，错配为结构性而非偶发。
  - 调查评估：在第 50 度处置轮（提交 3e38320，git show 已核：仅知识页 3 文件回写 7+/6-，无产品代码改动）后暴露。已核实事实：处置轮动作与知识页规则 6 一致——6 文件 WIP 零触碰（git diff HEAD --stat 回源为 README.zh.md、src/client/index.ts、panels.tsx、urlRouter.ts、tests/srcContract.test.ts、tests/urlRouter.test.ts 共 6 文件 +179/-14，与知识页第 50 度台账「6 文件 +179/-14、内容零演进」逐项一致），处置记录与口径页回写两件套闭环；随后 AdminMonitor 生效核查以「信号收口或三类旁证」为通过条件，判不通过即升级。根因：框架生效核查语义只认「信号消失」一种合法稳态，缺「维持型处置」终态语义——按口径本就不该收口的处置被当作动作未生效。这不是多假说并存的场景：告警 evidence 字段直接写明核查依据，与知识页规则 6 动作面逐条对照即可裁决，属确定性结构性错配。与存量工作关系：知识页 stray-wip-disposal 规则 4/6 已蒸馏处置动作口径，本条针对的是框架信号生命周期对维持态的识别缺口，知识页未覆盖、非重复立项。结论：值得 SPEC 立项——为处置终态引入维持型标志，生效核查对该标志放行；并连带解决同指纹逐日升级告警的去重。
  - 建议：SPEC 立项：处置记录终态增加维持型标志字段（如 zero_touch_hold），处置轮零触碰维持时回填；AdminMonitor 孤儿处置收敛核查识别该标志即判「按口径合法稳态」，不再产生未收口升级；同指纹信号的升级告警合并为单条目加计度递增，替代逐日新建条目；保留解冻族 Transition、提交类、STATE 三类旁证的既有核查路径不动。

## 2026-12-22

### 浪费
- （当日无）

### 失误
- **SPEC 合并收尾遗漏 tasks.md 锁文件入库，主树新增唯一未跟踪散件**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：本轮 SPEC 已全链交付（4 场景 4 过、merge 与知识蒸馏均完成），但 .tasks.md.lock（框架编辑 tasks.md 时创建的并发锁占位文件，0 字节空文件）未随任何提交入库，成为主树当前唯一未跟踪文件；按每 30 分钟一次的主树盘点周期，它会持续喂给散件信号面，属可避免的告警噪音，且与本仓 11 个先例 SPEC 的锁文件入库口径不一致。
  - 证据：git status 唯一未跟踪项即 spec/changes/add-plugin-presence-gated-toggles/.tasks.md.lock（mtime 12-21 17:32，与 tasks.md 最后更新同刻）；合并提交 a5ffad7（implementer 车道产物收编回主树的 merge，12-21 17:32:29）13 个改动文件不含该锁；对比仓内 11 个先例的 .tasks.md.lock 均已跟踪入库（如 add-float-maximize-and-session-resume 的锁经 spec 阶段提交 d38fd5a 入库）。
  - 调查评估：在处置 add-plugin-presence-gated-toggles（pinned-tabs / sidebar-tabs / chat-polish 三插件「在场公告」联动 SPEC——插件装配时向其他插件广播自身在场以驱动联动行显隐）收尾时暴露。已核实：锁文件由 implementer 车道 17:32 编辑 tasks.md 时创建，晚于 spec 阶段提交（544ff6c，16:52），又不在 merge 提交（a5ffad7）收编清单内，两个收编窗口均错过，故残留主树；11 个先例入库证明「锁文件入库」是本仓既有惯例而非有意不入。根因写到形态层：锁文件生命周期时序使其错过全部收编窗口，属一次性的 merge-back（车道产物合并回主树）清单遗漏，框架创建锁的具体时机逻辑未核实、不作代码级断言。与存量关系：知识页 stray-wip-disposal.md 管的是主树源码散件的收编口径（源码禁 untrack），锁文件属生成物类（该页规则 1 明言 untrack 只为生成物类散件断根设计），知识页未覆盖框架锁文件自身的生命周期管理，非重复立项。结论：轻微、确凿的执行层遗漏，随归档或下轮处置轮收编即可消除。
  - 建议：下轮 admin 处置轮或该 SPEC 归档提交时把该锁按生成物类收编入库，对齐 11 个先例口径；框架侧可把 .tasks.md.lock 列入 merge-back 固定收编清单，避免同型遗漏复发。

### 可改进
- **chat-polish 基线快照漂移静默 19 天，跨车道改动无守卫巡检**
  - 自进化：问题部分成立 / 建议合理 / — 不需要
  - 影响：fenix-dsh-chat-polish 的 v0.2.2-baseline.css（该插件守卫测试所用的官方样式基线对照快照）与 client.js 实际值自 2026-12-02 起漂移，静默存活 19 天至 12-21 才顺带收口；期间该插件守卫测试套件零执行，基线对照门禁形同虚设。复发敞口=每次跨车道改动插件源码后的漂移静默期，实测 19 天。
  - 证据：提交 a3b8b79（12-02 01:18，add-pinned-tabs-bar 车道的 code-review 台账修复批）把 chat-polish client.js 的 --dsh-chat-content-width 侧距合计 48px 改为 38px，未同步基线快照（git show --stat 核对该提交 4 个改动文件不含 tests/v0.2.2-baseline.css）；收口提交 295fa7d（12-21 17:08）diff 注释自述「a3b8b79 有意修改 client.js 而未同步本基线……与本变更无关的既有失败，随 add-plugin-presence-gated-toggles 4.2 同步收口」；漂移期间 chat-polish 唯一再提交 7ab9171（12-15 人工 live 反馈轮）亦未暴露。
  - 调查评估：在处置 add-plugin-presence-gated-toggles 4.2（本轮跑 chat-polish 测试套件时基线对照撞红）暴露。已核实：漂移源头、静默时长、收口注释三方一致；19 天内 chat-polish 守卫套件无任何车道执行——基线对照只在本 SPEC 以 chat-polish 为被测消费侧、把其扩入验证装配链（SPEC 验证阶段的隔离实例装配检查链，44e2232 提交）后才被跑到。根因：插件守卫测试只在被测 SPEC 的验证装配链内执行，跨车道改动（code-fix 修复批、其他 SPEC 顺带改动、人工 live 反馈轮）一律不触发，属系统性缺巡检面而非一次性失误。与存量关系：知识页 chat-polish-feature-toggles.md 已登记基线文件与守卫测试在册但无「改源码必同步/必跑」规则；44e2232 扩链只覆盖被测消费侧，与本条互补不重复。结论：够格立项轻量巡检，成本分钟级（三插件 node --test 共 60 用例），可支撑后续 SPEC 起草。
  - 建议：立项插件守卫套件定期巡检：每日体检轮或 admin 处置轮跑 node --test 全插件套件（约 60 用例），漂移当日即暴露；或 code-fix / implementer 收尾按改动面强制跑受影响插件的守卫套件并在结果留痕。
### 知识真相源
- audit 待人工发现：spec/knowledge/domains/session-resilience/session-auto-resume.md：锚点悬空: src/types/seam.ts
- audit 待人工发现：spec/knowledge/domains/provider-import/provider-retry-policy.md：锚点悬空: deepseek-ai/dsh-llm-retry
- audit 待人工发现：spec/knowledge/domains/pinned-views/float-maximize.md：锚点悬空: deepseek-ai/dsh-client-ui-sidebar-right

## 2026-12-23

### 浪费
- **处置轮单 run 三次 API 停滞累计 216.7 秒**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：窗口内唯一一次 run（admin 周期盘点处置轮）因 API 停滞（模型往返长时间无响应）浪费 216.7 秒墙钟，共 3 次、最长单次 76.2 秒；量级轻，未超 30 分钟车道阈值。
  - 证据：数据摘要第 6 节 api-stall 行：run admin-dsh-plugins-1797903886（2026-12-22 主树散件 WIP 盘点处置轮）stalls=3 total=216.7s max=76.2s；run 档案 .fenix/runs/archive/admin-dsh-plugins-1797903886.jsonl 的 run_metrics 记录 stalls=3，两者一致。
  - 调查评估：在处置 maintree_stray_wip_stale（主树 tracked 散件 WIP 无主滞留盘点信号）时暴露。核实：数据摘要聚合行与 run 档案 stalls 字段已交叉核对一致（3 次），档案共 108 行 JSONL 完整在档。评估：样本量仅 1 个 run，无同车道其他 run 可对照，无法区分是 provider 侧抖动还是处置轮任务结构（大量读大文件、知识页回写）所致，结论只写到「该 run 发生 3 次停滞共 216.7 秒」的形态层，不做根因裁决。与存量工作关系：provider-import 知识域有 provider 路由重试策略配置能力，但当前量级不足以触发其适用前提。结论：观察级浪费，不单独立项，留聚合计数。
  - 建议：保持车道级日汇总观察；若后续连续 3 个 run 均出现停滞累计超 200 秒，再核查 provider 路由与超时配置。

- **stray-wip 超龄告警滚动 13 天，消解后仍逐轮复核**
  - 自进化：问题部分成立 / 建议部分合理 / — 不需要
  - 影响：主树散件 WIP 类升级告警（escalation，指处置链升级到人工裁决的告警记录）超龄台账已滚动 14 条、最长登记 13 天 7.6 小时仍每日重复提醒；其中标的物（被告警的主树未提交改动）已随人工提交消解的条目，13 天内每轮 admin 处置轮仍要花轮次逐条复核「实质收口维持」，属重复劳动。
  - 证据：数据摘要第 3 节：超 24 小时未处理提醒 14 条（全量台账口径），全部为 maintree_stray_wip_stale，最长「已登记 13 天 7.6 小时」；本轮处置轮（run admin-dsh-plugins-1797903886）输入的催办清单含 5 条，其中 escalation 8372088460f6（旧 4 文件集 maintree_stray_wip_stale 升级告警）在处置时刻已登记 13 天 15.2 小时；而其标的物已由人工提交 c3250c5（2026-12-21 14:18，认领 bridge 6 文件集 WIP）消解。
  - 调查评估：在处置 maintree_stray_wip_stale 时暴露。核实：数据摘要 14 条口径与处置轮输入催办清单（run 档案 JSONL 原文）交叉核对一致；台账 admin_alerts.json 只读统计 maintree_stray_wip_stale 历史记录共 51 条（13 pending、2 escalated）；c3250c5 经 git show 核实为人工认领提交。评估：根因是已登记 escalation 的生命周期与标的物状态脱钩——周期盘点对 working tree 改动消失有「盘点自动复位」机制，但只阻止新告警，不收口已登记的 escalation，导致消解后仍日日超龄提醒、每轮处置轮复核。与存量工作关系：maintree-stray-wip 知识域（stray-wip-disposal 页）已蒸馏处置口径（零触碰、转人工、规则 6 挂起），处置轮行为本身合规；缺口在框架告警台账的收口机制，知识页未覆盖。结论：已发生的浪费为每轮约 5 条催办的复核开销，持续 13 天以上，支撑立项收口机制。
  - 建议：框架侧为 escalation 增加「标的物消解联动」：周期盘点发现同指纹 working tree 改动消失时，将同源 escalation 置为待人工批量确认的降级态（不再计入每日催办与超龄滚动），人工一次确认后批量 resolve。

### 失误
- **发布件 sha256 记 CI 路径，用户侧校验必败已修复**
  - 自进化：问题成立 / 建议合理 / ✓ 值得立项 · 处理：待处理 · 删除：是
  - 影响：v0.1.13 与 v0.1.14 两个已发布版本的 sha256 校验文件（供用户下载后 `sha256sum -c` 验证完整性的文件）内容记了 CI 内相对路径 out/…，用户侧校验命令必失败；哈希本身正确，属纯路径失误，两个已发布资产无法直接校验。
  - 证据：修复提交 202b523（2026-12-22 10:10）自述并经 git show 核实：Package 步在 pkg/ 目录下执行 `sha256sum out/dsh-plugins-<tag>.zip > out/<tag>.sha256`，sha256sum 把命令行给定路径原样写入校验文件；Release 资产里 zip 与 .sha256 并排下载后 `-c` 找不到 out/ 路径直接 FAILED。本地模拟旧态报「1 listed file could not be read」、新态 OK。修复后 tag v0.1.15（2026-12-22 10:10:23）已打在该提交上，修复随该版本生效。
  - 调查评估：在 release 发布流程（v0.1.14 发布批次）中暴露。核实：提交内容、tag v0.1.13/14/15 指向与时间经 git 逐一核实。根因：CI 工作目录（pkg/）与用户下载布局（资产并排、无 out/ 目录）不一致的一次性配置失误，属执行层失误而非系统性缺口；此前两版发布均未实测用户侧校验路径，暴露发布流程缺少「校验文件内容形态」的自检项。与存量工作关系：与同窗口 738522e（Release 正文门与自动发版附注 tag）、3f87119（双语 Release 说明模板）同属发布流程修缝批次，互为互补；修复方式为在 out/ 内生成、文件名不带目录。残余代价：v0.1.13/14 已发布资产的校验文件无法回溯更正，用户需手动剥离 out/ 前缀后校验。结论：已修复闭环，注意 v0.1.15 的 CI 发布实际产物是否正确未核实（无 GitHub Release 侧取证）。
  - 建议：在 release.yml 发布前增加一步自检：对生成的 .sha256 文件执行 `cd 资产目录 && sha256sum -c <文件>` 断言通过，防同类路径失误再入发布件。

### 可改进
- **escalation 不随标的物消解收口，超龄提醒日日滚动**
  - 自进化：问题部分成立 / 建议部分合理 / — 不需要
  - 影响：暂无新增损失，复发敞口为：每一条标的物已消解的 escalation 每日继续产出一条超龄提醒，且每轮 admin 处置轮固定花轮次核查约 5 条催办（本轮实测 5 条/轮，知识页台账同口径维持多轮）；按当前节奏，主树直改形态每隔数日再现一次（2026-12-18、2026-12-22 各一次），每次 escalate 后即进入 13 天以上滚动催办周期。
  - 证据：数据摘要第 3 节 14 条超龄提醒全部为 maintree_stray_wip_stale（最长 13 天 7.6 小时）；其中旧 4 文件集的标的物已随 c3250c5 消解（2026-12-21 14:18），但对应 escalation（如 8372088460f6）仍以未处理状态滚动；台账 admin_alerts.json 中 maintree_stray_wip_stale 历史记录累计 51 条。知识页 stray-wip-disposal 溯源 2026-12-22 条（run admin-dsh-plugins-1797903886）明确记「4 条旧 maintree_stray escalation resolve_note 在档标的物消解留人工确认」。
  - 调查评估：在处置 maintree_stray_wip_stale 时暴露。核实：超龄口径、消解事实（c3250c5 git show）、台账统计均已回源核对。评估：根因属系统性缺口——告警生命周期与标的物状态无联动机制，框架对 working tree 改动消失有「盘点自动复位」（改动消失后不再产生新告警），但已登记 escalation 不随之收敛，设计上可能是有意留人工确认（防自动误关），但缺少批量确认通道导致积压。与存量工作关系：maintree-stray-wip 知识域覆盖的是处置动作口径，不覆盖告警台账生命周期，无重复立项。结论：支撑 SPEC 立项「escalation 标的物消解联动收口」，要点是联动判定（同指纹消解即降级为待确认态）而非自动 resolve，保留人工终审。
  - 建议：立项 SPEC：周期盘点发现告警指纹对应改动消失时，自动将同源 escalation 置为「标的物已消解、待人工确认」降级态，移出每日催办与超龄滚动；Dashboard 提供一次性批量确认入口。

- **主树直改车道拍板提请挂起 16 天 15 轮无人工响应**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：暂无新增损失，复发敞口为：主树直改形态（人工或 dsh web 会话绕过 worktree 车道直接改主树）每隔数日再现一次，每次产生一条 major 级告警、消耗一轮 admin 处置轮，并延续「零触碰 + 每日盘点 + 超龄滚动」的长期循环；上一轮实测为 2026-12-22 单日双特征集（chat-polish 第 3 度 + settings-dock 第 2 度）告警一轮处置，且催生 13 天以上超龄台账。
  - 证据：知识页 stray-wip-disposal 规则 6（流程约束升级提请）自 2026-12-06 起挂起、至 2026-12-22 处置轮已第 15 轮维持挂起；人工侧唯一动作是 c3250c5（2026-12-21 14:18，提交认领 bridge 6 文件集），框架 resolve_note 由此记「人工已以提交认领主树直改形态，请确认是否仍需建立 worktree 车道」——拍板面唯一悬置项；次日晚新 5 文件集（指纹 7528ade155fc5a88，作者 session-906a8ea3 的 dsh web 活会话）再现同形态，处置轮仍只能二件套零触碰。
  - 调查评估：在处置 maintree_stray_wip_stale 时暴露。核实：规则 6 挂起轮次、c3250c5 认领事实、12-22 新特征集处置记录均经知识页台账（d69a552 回写提交）与 run 档案交叉核实。根因：升级链终点（人工拍板）无时效约束——escalate 已通知 15 轮，人工以行为（提交认领）给出了部分信号但未对「worktree 车道 or 认领主树直改形态」正式拍板，处置口径只能长期停在挂起态。与存量工作关系：知识域已把挂起状态蒸馏为规则 6 供处置轮直接引用，处置轮行为合规；缺的是拍板闭环机制，非处置知识。主树直改作者形态已由知识页三度实证（session-d254d4be、session-906a8ea3、c3250c5），归因确定。结论：支持立项「升级提请时效与默认决策」——拍板项聚合 + 超时默认规则。
  - 建议：立项 SPEC：escalation 提请人类的拍板项聚合为单个待办（附 c3250c5 认领事实），并设超时默认——超 N 天未响应按「人工已认领主树直改形态」降级信号口径（转 observation 级），人类后续可随时反悔重升。

## 2026-12-24

### 浪费
- **14 条超龄升级告警悬挂不减，每日催办核查同批最老 5 条重复回写**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：告警台账 14 条 escalation（AdminMonitor 升级告警终态，登记后待人工或处置轮跟进）全部 handled=False（已处理标志未置位），最老 4 条龄期 13～10 天，每日全量进自省数据摘要第 3 节成为固定噪声；admin 处置轮每日「催办核查 5 条」核到的恰是同一批最老条目，12-18 至 12-23 连续 6 天每日重复核查并回写同一结论「实质收口维持」，累计 30 条次核查劳动零累积产出，每日还伴随一次口径页回写提交。
  - 证据：admin_alerts.json（管理员告警台账）逐条核实 14 条 escalation 全部 handled=False；标的物多数已消解：12-10～12-13 登记的 4 条 maintree_stray_wip_stale（主树 tracked 散件 WIP 无主滞留告警）所指 4 文件集已随 db6e717（12-17 人工收编提交）入库、处置台账 12-17 轮记「零残留」，token_budget 告警（12-15，add-pinned-tabs-bar 预算 81.67M/100M 即 82%）的 spec 已于 12-15 04:38 终态 pushed（STATE.md 879 行核实），code_review_writeoff_resume_unresolved（12-14，code-review 锚续审两轮不收敛后清锚告警）action_taken 已载「清锚停止自动续审」；对照窗口内新信号 maintree_untracked_stray_escalated（12-23 主树 untracked 散件滞留升级，指纹 681121ee698a10e9）处置完成即置 handled=True——置位通道存在，唯独历史积压条目无回写动作；每日重复核查有 6 天提交互证：b702a77/f869695/55d96a9/aff5fb8/d69a552/95fd759。
  - 调查评估：在处置 12-23 untracked 族新特征集（fenix-dsh-app-menu 第 1 度，run admin-dsh-plugins-1798000399）时再次暴露。已核实事实：置位机制存在（同轮新信号 signal 与 disposition 均置 handled=True），处置轮对老条目做出「实质收口维持」判定却无动作落地，12-20 轮处置记录自述「登记 handled 标志未置位留框架管理」——形成「每日核查→判定收口→不置位→次日继续核查」死循环。根因：处置轮「实质收口」判定与告警状态回写之间缺一步动作映射，属机制缺口而非当日失误；催办核查取「最老 5 条」的固定窗口使最老条目永居核查榜、永不置位，其余 9 条仅在全量台账口径出现、几乎无人核查。与存量工作关系：历史自省已两度点名同一缺口（todo.md 条目「处置 resolved 未回写信号……修正信号状态」与「条件已消失的 pending 处置组改记 superseded」），本条为窗口内新证据的延续登记；能力页规则 6（流程约束升级提请）12-22 轮背景注记显示人工已以提交认领主树直改形态（c3250c5，12-21），拍板面唯一悬置项为「是否仍需建立 worktree 车道」。结论：浪费已持续 6 天且机制不补则敞口按日累积，收口证据在案（db6e717、STATE pushed、清锚记录），属低风险高确定性可核销项。
  - 建议：框架侧为 escalation 增加「处置轮确认收口」回写：处置记录含消解证据时同步置 handled=true 并附引用；对标已消解条目逐条核销（4 条 maintree_stray 凭 db6e717、token_budget 凭 STATE 终态 pushed、code_review_writeoff 凭清锚记录）；把规则 6 悬置项（worktree 车道去留）并入一次人工确认一并清账，催办核查窗口不再回扫已核销条目。

### 失误
- **CI 发版新路径首跑误判附注 tag 为轻量 tag，v0.1.16 Release 悬空后补发**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：v0.1.16 打附注 tag 后由 workflow_dispatch（GitHub Actions 手动触发事件）拉起 release.yml 自动发版，组装正文步误判该 tag 为「轻量 tag（无附注）」而拒绝发布，造成有 tag 无 Release 的悬空态、仓库对外 releases/latest 停留在 v0.1.15；从机制上线（12-22 12:30 提交 738522e 引入 dispatch 发版路径）到当日 09:30 补发闭环不足 24 小时，期间耗一轮人工排查与修复提交 9bfbf8c（release.yml +19/-2）。
  - 证据：修复提交 9bfbf8c（12-23 09:29，git show 核实）自述完整实证：fenix-release-sync 打附注 tag 后 dispatch --ref v0.1.16 拉起 release.yml，组装正文步报「tag v0.1.16 是轻量 tag（无附注）且无 docs/releases/v0.1.16.md」拒绝发布；本地 tag 清单核实 v0.1.16 存在；gh release list 核实 v0.1.16 现为 Latest、发布时刻 2026-12-23T01:30:37Z（09:30:37+0800，修复提交后约 38 秒）——补发成功、闭环完整。
  - 调查评估：问题源是发版链路自测（v0.1.16 发版实证）。已核实事实：修复提交自述根因并附本地对真实远端的复现验证（dispatch --ref <tag> 时 actions/checkout 即使 fetch-depth: 0 抓取后本地 refs/tags/<tag> 直接指向提交，git log %(objecttype) 读到 commit 而非附注 tag 对象，遂被「轻量 tag 且无说明则拒绝发布」守卫拦下；v0.1.14/v0.1.15 走 push 事件未踩中），归因证据充分，属确定性归因，根因认定即修复自述。根因归属：一次性配置失误——738522e（12-22 12:30，release 正文改 docs/releases/<tag>.md 或 tag 附注、无说明拒绝发布，并引入 dispatch 触发）新发版路径上线时未对 dispatch 引用语义做一次干跑验证，首跑即暴露；非框架缺陷，修复方向正确（组装前显式 git fetch --no-tags --force origin +refs/tags/<tag> 把本地引用改写回附注对象，push 与 dispatch 两路通用，且补齐了 x-access-token Basic extraheader 鉴权细节）。与存量工作关系：spec/changes 活跃区无 CI 发版类在飞 SPEC，无重复或被覆盖项。结论：失误当日发现当日闭环、v0.1.16 Release 已补发为 Latest，残余敞口约等于悬空时段内用户侧 latest 落后一个版本，可销账；教训面是「新增自动化入口先干跑再上真实 tag」未被执行。
  - 建议：修复与补发均已落地，无需返工；后续再扩发版触发入口（新事件类型、手动 tag 等）时，先以 dry-run 或测试 tag 跑通正文组装与守卫判定，再上真实版本 tag，避免同类首跑翻车。

### 可改进
- **升级告警缺处置确认收口终态，台账核销机制可立项**
  - 自进化：问题成立 / 建议部分合理 / — 不需要
  - 影响：复发敞口：每条升级告警默认步入与现存 14 条相同的悬挂路径（本批 14/14 全部 handled=False，上次实测最长龄期 13 天 7.5 小时），条件消失后不核销，代价按日累积为每日处置轮催办核查份额与每日台账噪声；当前至少 6 条（4 条 maintree_stray_wip_stale 凭 db6e717 收编、1 条 token_budget 凭 spec 终态 pushed、1 条 code_review_writeoff_resume_unresolved 凭清锚记录）证据已齐、零风险可立即核销。
  - 证据：admin_alerts.json 核实：窗口内新信号 maintree_untracked_stray_escalated（12-23 untracked 族滞留升级）处置完成即置 handled=True，而 14 条历史 escalation 无一置位；处置台账 12-20 轮自述「登记 handled 标志未置位留框架管理」、12-23 轮记「resolve_note 在档标的物消解 db6e717 佐证、severity 降 info 留人工确认」——判定能力在、回写动作缺；历史自省已两度提出机制方向（todo.md 条目「自动把同 spec 的未处理升级告警标记 handled 并写闭链引用」「条件已消失的 pending 处置组改记 superseded（被后续记录取代）」）。
  - 调查评估：问题源是 12-23 admin 处置轮（run admin-dsh-plugins-1798000399，untracked 族首入账轮）暴露的告警闭环断点。已核实事实：置位通道对「处置轮自己拉起的信号」走通（新 signal+disposition 双双 handled=True），对「历史 escalation」无任何批量置位或核销扫描；催办核查固定取最老 5 条形成死循环（最老条目永不置位则永居榜首）。根因归属：系统性缺口（告警台账状态机缺「处置确认收口」终态转换），非一次性失误。与存量工作关系：spec/changes 活跃区 17 个 SPEC 无一覆盖告警核销（多为已 pushed 待归档），无在飞重复项；历史两度条目给了机制方向但均针对 env 族与 pending 处置组，本条把范围扩展到 maintree_stray 族、token_budget、孤儿处置组族并收敛为可立项设计，为互补而非重复。残余缺口与代价：机制不落地则每条新 escalation 平均多存活至人工逐条介入的时长（当前实测最长 13 天），且催办核查与口径页回写每日重复。结论：证据齐、修法收敛、影响面清晰，具备直接起草 SPEC 提案条件。
  - 建议：立项「escalation 核销扫描与处置回写」：每日数据摘要生成前跑一次核销扫描，命中条件（标的入库提交在工作区零残留、spec 终态 pushed、锚已清除）即置 handled=true 附证据引用；处置轮指引补一条「实质收口判定成立时同步置位，不再留框架管理」；超龄台账仅输出未核销条目；对孤儿处置组类（处置组已终态但生效核查未通过）补 superseded 或复检终态，避免同类悬挂。

## 2026-12-25

- 自上次自省以来无 SPEC 活动，跳过自省。

## 2026-12-26

### 浪费
- （当日无）

### 失误
- （当日无）

### 可改进
- **三条非散件类升级告警挂账 11 天零核查，critical 级无优先触达**
  - 自进化：问题成立 / 建议合理 / — 不需要
  - 影响：三条 12 月 14/15 日登记的非散件类升级告警（escalation，指 Admin 处置轮升级到台账、待人工或后续核查的告警条目）挂账 11 天从未被任何处置轮核查过，其中 1 条 critical 级（最高严重度）的建议人工动作至今未执行；复发敞口为：今后再登记的需人工动作告警仍将同队列排队、按台账登记时间被挤出核查窗口，参考本例需等待约 11 天才可能轮到，期间无人评估其是否需要止损
  - 证据：admin_alerts.json（admin 告警台账，共 150 条）中 14 条 escalation 里除 10 条 maintree_stray_wip_stale（主树 tracked 散件 WIP 滞留信号）外，余三条均 handled=False 且无 resolve_note（处置注记）：code_review_writeoff_resume_unresolved（critical，2026-12-14T08:57 登记，内容为「code-review 锚续审连续 2 轮派发未收敛（锚 run code-review-1796547639）」，已清锚止损，建议动作=人工核查续审失败成因必要时手动全仓审查）、self_review_phantom_failure（warning，2026-12-14T18:00，run impl-add-pinned-tabs-bar-1797234804-a1 产物侧 failed 与 daemon 侧 terminal=success 分类分叉疑幻影，建议动作=核对分类器）、token_budget（warning，2026-12-15T02:53，spec add-pinned-tabs-bar 累计 input token 81.67M/100M 即 82%）；24 条 disposition（处置记录条目）全文检索 writeoff/phantom/token_budget/锚 run 号 1796547639 均 0 命中；2026-12-25 处置轮（run admin-dsh-plugins-1798194645）催办核查 5 条构成 = 12-10~13 登记的 4 条散件 escalation + 12-14T07:41 的 maintree_untracked_stray_first_sight（untracked 首现提示，info 级只提示不处置），按登记时间排第 6 位的 critical 告警落选
  - 调查评估：问题在 12-25 admin 处置轮（处置 fenix-dsh-app-menu 特征集第 2 度升级信号时的同轮催办核查）暴露。已核实事实：台账逐条检查确证三条非散件 escalation（2026-12-14T08:57 / 12-14T18:00 / 12-15T02:53 登记）handled=False、无 resolve_note；全部 24 条 disposition 处置条目经关键词与锚 run 号检索 0 命中，确证历轮处置从未核查过它们；token_budget 的标的 spec add-pinned-tabs-bar 经 .fenix/STATE.md 核对 status: pushed（已完结、烧钱已停），告警实质消解但台账仍按未处理每日计入超龄提醒。根因评估：催办核查选样按台账登记时间取最老 5 条、无 severity 优先级——critical 的 writeoff（08:57 登记）因 first_sight（07:41 登记）早 76 分钟挤位排第 6 落选，12-23/12-24 两轮处置记录同构佐证，属系统性选样规则缺口而非一次性失误；实现层「选样代码无 severity 权重」未读框架源码、未核实，形态层（critical 挂 11 天零核查零触达）为台账可查事实。与存量工作关系：.fenix/todo.md 12-20/21/23/24 已四度立项「告警台账核销机制缺失」（消解条目不能核销、日日重复催办），本条是同一催办机制的另一面——不是消解条目销不掉，而是需人工动作的条目排不进核查窗口且 critical 与 info 同待遇，属互补证据、建议并入同一立项而非新开重复 SPEC。结论：够支撑在既有核销机制立项上补加 severity 分层与终态自动核销两项要求
  - 建议：在告警台账核销机制的既有立项（todo.md 12-24 可改进条目）上并入两点：催办核查选样按 severity 分层（critical 先于 info 进核查窗口，critical 登记 48 小时未核查自动升级提醒）；escalation 增加标的物终态自动核销——标的 spec 已 pushed（如 token_budget 的 add-pinned-tabs-bar）即关账，不再计入超龄提醒

## 2026-12-27

- 自上次自省以来无 SPEC 活动，跳过自省。

## 2026-12-28

- 自上次自省以来无 SPEC 活动，跳过自省。

## 2026-12-29

- 自上次自省以来无 SPEC 活动，跳过自省。

## 2026-12-30

- 自上次自省以来无 SPEC 活动，跳过自省。

## 2026-12-31

- 自上次自省以来无 SPEC 活动，跳过自省。

## 2027-01-01

- 自上次自省以来无 SPEC 活动，跳过自省。

## 2027-01-02

- 自上次自省以来无 SPEC 活动，跳过自省。
