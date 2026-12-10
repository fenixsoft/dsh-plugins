# 主树散件 WIP 处置口径（maintree_stray_wip_stale）
> 最后更新：2026-12-10 18:30 UTC+8

<!-- knowledge: capability=stray-wip-disposal rev=9
     sources=spec/changes/add-bridge-theme-channel, admin 2026-12-10 第 42 度处置轮（run admin-dsh-plugins-1796898496） -->

Admin 盘点信号 `maintree_stray_wip_stale`（主树 tracked 散件 WIP 无主滞留，major）在本项目的收编处置口径，兼作复发型散件显式跟踪项的跨月承载页；供 Admin 处置轮直接消费、缩短定位链。

## 规则

### 信号形态与归因盲区

- `maintree_stray_wip_stale`（major）：主树 tracked 未提交改动滞留超 30 分钟宽限，在飞实现车道（worktree 分支 diff）零命中即按无主告警。全局信号，裁决选项注册表仅两选项：`commit_stray_wip` / `untrack_stray_wip`。
- 持有者**直接改主树不入分支**的形态（人工会话、admin、主树内构建产物）分支 diff 必零命中——本项目该形态是常态（人工在主树做品牌/dashboard-bridge 策展型迭代），告警反复出现属预期而非异常。

### 处置规则

1. **源码散件 MUST NOT `untrack_stray_wip`**：该选项（git rm --cached + .gitignore）只为生成物类散件断根设计；对本项目手写源码（dashboard-bridge src/tests、brand-fenix client.js 等）出库会永久致盲版本控制，属仓库完整性破坏。本项目散件全部为源码，无一例生成物。
2. **同特征 untracked 兄弟文件随 tracked 清单一并收编**：人工会话特征集常含新模块 + 新测试（untracked），tracked 改动的 import 悬挂在这些文件上——只提交 tracked 清单会产出 import 悬空的断链快照。框架 `commit_stray_wip` 执行器明确拒绝裹挟 untracked（pathspec 必 fatal）且空交集报 error，故：
   - 手工收编时 MUST 包含同特征兄弟文件，处置记录回填 `suggested_choice`（而非 `choice_id`）——预提交后写 `choice_id` 会让框架重执行落空交集 error，产生「resolved 但执行必败」假收口；
   - untracked 兄弟文件若不收编、留给 untracked 族信号（archive/ignore/delete 三裁决），对源码全是错误归宿。
3. **收编前验证快照自洽**：进特征集根目录跑 `typecheck` + 测试套件（dashboard-bridge：`tsc --noEmit` + `vitest run`），全绿才提交；提交对象是 WIP 快照，非 merge，不要求跑全项目质量门。
4. **复发型（同文件集 ≥2 度）挂显式跟踪项**：框架禁「仅提交」（evo-recurring-stray-remediation），untrack 被规则 1 禁用 → 处置必须「收编提交 + 挂跟踪项」两件套，根治唯一形态是跟踪项；载体 = 本能力页 + admin_alerts 历史记录（跨月持久）。同文件集第 4 度告警起 MUST NOT 再自动提交/收编快照，处置动作收敛为**零触碰 + escalate 通知人类为该人工会话建立 worktree 车道**（人工直改主树是归因盲区根因，应修形态而非继续收编快照）；该口径维持至人类建立车道或明示认领主树直改形态。散件形态若为生成物类，按规则 1 反转：`untrack_stray_wip` 即为正确根治。
5. **mergeback_wip_overlap 碰撞解阻塞例外**：冻结 WIP（多日字节级零演进同指纹）阻塞在飞 SPEC 的 merge-back 时（信号 mergeback_wip_overlap，policy=escalate 重试闸门，其指引自身授权 commit/stash），零触碰口径让位于解阻塞：按规则 3 验证快照自洽 + `git stash create` 悬空探针与 `git merge-tree --write-tree` 无副作用预演干净后收编提交；commit 优于 stash（工作树字节不变零扰动人工现场、成果入史可溯、规避闸门所防 pop 冲突静默丢弃）。演进中的活 WIP（短期内有演进）不收编，维持规则 4 零触碰 + 升级。untrack 仍禁用（规则 1 不例外）。
6. **流程约束升级提请挂起中**：向人类的二选一提请（人工会话强制/提醒 worktree 车道，或主树 tracked 直改提醒 hook）待人类响应；处置轮直接引用本条，不重新论证；响应前处置轮动作面收敛为「本页回写 + 处置记录」二件套。

### 跟踪项（dashboard-bridge/brand-fenix 人工直改特征集）

- 监听对象：brand-fenix SVG lockup（用户选定概念稿 A 与副标文案的策展迭代）+ dashboard-bridge rightTab/wsTooltip/locate/projectSync 特征集（含 panels.tsx）。
- 现状：panels.tsx 冻结 WIP 收编于 commit 0f995cb 后 saga 曾短暂静默；2026-11-30 brand-fenix SVG lockup「定稿方案 1」迭代（FENIX path 轮廓+黑胶囊徽章，指纹 a9cb69dfb2c74623）再现人工直改 WIP，saga 复活按复发口径计第 35 度回零触碰口径；2026-12-03 panels.tsx 深链 boot 竞态修复（attachBootVeil 幂等重挂防 veil 永卡，含配套 tracked 测试 panelBootVeil.test.ts 扩展，指纹 58fb97de99c4f63d）再现活 WIP 计第 36 度——配套测试为 tracked 既有文件同改动集成员，非 untracked 兄弟形态；同现场 market.yml（aria snapshot 转储）属 untracked 族信号管辖，不入本清单；2026-12-06 同文件集再现（attachBootVeil 演进延续，指纹 bbb14e1149cd63a5，同指纹第 2 次告警）计第 37 度零触碰维持——信号清单新增 .fenix/verify.yaml（+26 行，2026-12-05 evo-add-plugin-regression-whitelist 车道契约收编注记）为**独立归属成员**（与 boot veil 特征集无内容关联，非规则 2 兄弟文件形态），随清单零触碰并在处置记录挂人工裁决项（merge-back 遗漏 or 提交收编）。
- 复发口径：该文件集再现新的人工直改 WIP → 按同文件集口径重新计度并回到零触碰口径（活 WIP 不收编，冻结 WIP 走规则 5）。
- **2026-12-07 增补（宿主 0.2.2-rc.5 升级适配现场）**：本机宿主 dsh 内嵌 dsh-session-persistence-jsonl 已升 0.2.2-rc.5 且 lib/index.js default 导出消失，session-grouper tests/migrator.test.ts:60 `new jsonl.default(...)` 12 用例必挂——auth/index.js 路由注册重构已适配自洽（19/19）由本轮收编（e73b245），grouper/package.json peerDeps 放宽是适配第一步、测试适配未完成。**复查时机 = maintree_stray_wip_stale 再现 session-grouper/package.json 时计度复查：套件转绿则收编提交+挂跟踪项；仍红维持零触碰；第 4 度起按规则 4 零触碰+escalate 转人工。** 复查已执行：第 2 度（2026-12-07，run admin-dsh-plugins-1796638930）套件复跑仍 12/69 红（migrator.test.ts:60 `new jsonl.default(...)` TypeError，宿主 0.2.2-rc.5 default 导出消失、测试适配未启动），不满足规则 3 收编门，零触碰维持；第 3 度（2026-12-08，run admin-dsh-plugins-1796725648）复查门复跑仍 12/69 红（12 failed | 57 passed，同根因同位置 `jsonl.default is not a constructor`，测试适配仍未启动），零触碰维持；**复查时机更新 = 再现时计第 4 度（转绿收编+挂跟踪项；仍红零触碰+escalate 转人工，为测试适配建立开发车道）。** 第 4 度已执行（2026-12-09，run admin-dsh-plugins-1796811811）：套件复跑仍 12/69 红（12 failed | 57 passed，同根因同位置 migrator.test.ts:60 `jsonl.default is not a constructor`，宿主 0.2.2-rc.5 default 导出消失、测试适配三轮复查零演进），不满足规则 3 收编门 → 按条款零触碰+escalate 转人工，**为测试适配建立开发车道**——本条款复查闭环，后续再现（第 5 度起）在人类建立车道前维持零触碰+escalate 不再复跑判据（三度同根因实证无演进）。
- **2026-12-07 增补（verify.yaml 收编时序前置，run admin-dsh-plugins-1796638930）**：verify.yaml 未提交 +26 行经内容取证为 evo-add-plugin-regression-whitelist 车道**功能性**契约改动（prepare 补 session-grouper 装配；regression cmd 收编 advanced-search/session-grouper/session-resume 三套件 vitest 门），非纯注记。其人工裁决项（第 37 度挂起）补时序前置：regression cmd `set -e` 语义下 grouper 套件红即整条回归命令失败——先行收编会让周期回归门即刻红空转；正确次序 = grouper 测试适配转绿（开发车道，见上条增补）→ verify.yaml 提交收编，两裁决项联动，现阶段 verify.yaml 单独立决必选「维持未提交」。

### 度数台账（同文件集口径，各特征集处置度数起点）

- dashboard-bridge/brand-fenix 特征集：第 42 度（2026-12-10，run admin-dsh-plugins-1796898496）——attachBootVeil 特征集内容零演进（同指纹 0a1bcd4fcee7d15c 第 5 次告警，滞留 2871.7 分钟；diff HEAD stat 逐文件与第 41 度一致：verify.yaml +26 / panels.tsx +55 / panelBootVeil.test.ts +86 / package.json ±6，四文件 mtime 纳秒同刻 2026-12-07T18:00:47.196907846 与第 39/41 度记录一致；归因复核在飞车道零命中：worktree 仅主树、.claude/worktrees 空、stash 空、活跃 run 仅本轮 admin 自身）零触碰维持；此前第 41 度（2026-12-09，run admin-dsh-plugins-1796811811）——attachBootVeil 特征集内容零演进（同指纹 0a1bcd4fcee7d15c 第 4 次告警，diff HEAD stat 与第 40 度逐文件一致：verify.yaml +26 / panels.tsx +55 / panelBootVeil.test.ts +86 / package.json ±6；四文件 mtime 纳秒同刻 2026-12-07T18:00:47 与第 39 度记录一致）零触碰维持；此前第 40 度 2026-12-08（run 1796725648，同指纹第 3 次告警）、第 39 度 2026-12-07（run 1796638930，同指纹第 2 次告警，四文件纳秒级同刻 mtime 实证为 code-fix 车道 merge a3d3eae autostash pop 批量重写）、第 38 度 2026-12-07（run 1796636829，指纹 12aa31884e321432 随 auth/index.js 收编 e73b245 分化出本四文件残留集）、第 37 度 2026-12-06（run 1796549682）、第 36 度 2026-12-03（run 1796281744）、第 35 度 2026-11-30（run 1796012238）；第 4 度起零触碰口径维持中，见规则 4/6。
- **fenix-dsh-chat-polish 特征集（README.zh.md/client.js/package.json/tests/client.test.mjs/tests/v0.2.2-baseline.css）——复发型跟踪项（规则 4 两件套）**：第 2 度（2026-11-27，run admin-dsh-plugins-1795744945）——0.4.0 版本轮（client.js 扩展 127 行 + 测试扩至 37 例）自洽 37/37 后收编提交 52670ee（与 auth/settings-dock/bridge-locale-theme 同批次）；第 1 度见 2026-11-24 条（923e430，33/33）。主树直改开发会话形态（写完离场）已两度实证，属确定性复发特征：**后续复查时机 = maintree_stray_wip_stale 再现本文件集时按同文件集口径计第 3 度，处置维持「验证自洽+收编提交+本页回写计度」；第 4 度起按规则 4 转零触碰 + escalate 转人工（为该会话建立 worktree 车道），不再自动收编**。package.json 版本 bump 行为该特征集常规成员（随收编，非新特征集）。
- fenix-dsh-auth 特征集（README.zh.md/client.js/package.json）：第 1 度（2026-11-27，run admin-dsh-plugins-1795744945）——0.2.0 版本轮（client.js 重构精简 93 行）自洽 19/19（tests/host.test.mjs）后收编提交 52670ee；再现新 WIP 计第 2 度并挂本页跟踪项。
- **fenix-dsh-auth/index.js 特征集（index.js 单文件集，独立于上条 client.js 集）**：第 1 度（2026-12-07，run admin-dsh-plugins-1796636829）——路由注册逐条独立注册+ctx.effect fiber 绑定重构（0.2.2-rc.x 宿主 reload 适配，见跟踪项节 2026-12-07 增补）自洽 node --check 过 + 19/19（tests/host.test.mjs）后收编提交 e73b245；再现新 WIP 计第 2 度（收编+挂跟踪项），第 4 度起零触碰+escalate。
- **fenix-dsh-session-grouper/package.json 特征集（package.json 单文件集）**：第 5 度（2026-12-10，run admin-dsh-plugins-1796898496）——复查判据闭环（第 4 度）后首度再现：按跟踪项条款不复跑判据（三轮 12/69 红同根因零演进实证），零触碰+escalate 维持（人类建立测试适配开发车道前口径不变）；第 4 度（2026-12-09，run admin-dsh-plugins-1796811811）——复查时机触发，套件复跑仍 12/69 红（12 failed | 57 passed，同根因：宿主内嵌 dsh-session-persistence-jsonl 0.2.2-rc.5 default 导出消失，migrator.test.ts:60 `jsonl.default is not a constructor`，测试适配三轮复查零演进），不满足规则 3 收编门 → 按复查时机条款零触碰+escalate 转人工（为测试适配建立开发车道），复查判据闭环不再复跑（见跟踪项节）；第 3 度（2026-12-08，run 1796725648）复查门复跑 12/69 红；第 2 度（2026-12-07，run 1796638930）复查门复跑 12/69 红；第 1 度（2026-12-07，run 1796636829）peerDeps ~0.2.0-rc.2→>=0.2.0-rc.2 放宽零触碰未收编。
- fenix-dsh-settings-dock 特征集（README.zh.md/client.js/package.json）：第 1 度（2026-11-27，run admin-dsh-plugins-1795744945）——0.3.0 版本轮（client.js 精简）node --check 自洽（无测试体系）后收编提交 52670ee；再现新 WIP 计第 2 度并挂本页跟踪项。
- fenix-dsh-dashboard-bridge/locale-theme 特征集（src/client/localeFollow.ts + themeFollow.ts + 对应 tests/*.test.ts）：第 1 度（2026-11-27，run admin-dsh-plugins-1795744945）——「初值即广播」冷启动竞态修补自洽（tsc 0 错 + vitest 228/228 全量）后收编提交 52670ee；独立于 brand-fenix 监听对象（rightTab/wsTooltip/locate/projectSync + panels.tsx），再现新 WIP 计第 2 度并挂本页跟踪项。

## 关键行为

- 处置轮流程：读本页规则 → 归因（在飞 worktree 车道 diff、stash、在飞进程核查）→ 按度数选动作 → 回填处置记录（`suggested_choice`）→ 本页回写。
- 度数按本页同文件集口径计；信号 evidence 的「历史处置 N 轮」为同指纹口径，两者可不同，不得以 evidence 计数替代本页度数。

## 代码锚点

- 无独立实现载体（处置口径页）：信号实现位于 fenix 框架 evo-recurring-stray-remediation（框架域规则，不在本仓）；消费方为 Admin 盘点处置轮，承载载体为本页 + admin_alerts 历史记录。

## 溯源

- 2026-10-16 / 2026-11-12 admin 处置轮（c97b6ddf8a51、298f844aee26、add1bdf366c0）— 初始蒸馏本页：信号形态、处置规则 1-3、跟踪项挂载与复查时机条款。
- 2026-11-14 → 2026-11-24 admin 盘点处置轮第 4–34 度回写（run `admin-dsh-plugins-1794625487` → `1795499155`，共 31 轮）— 复查时机条款落地：第 4 度起零触碰 + escalate 转人工，逐度维持；逐度告警指纹/文件清单/处置明细存 admin_alerts 历史与本页 git 历史。
- 2026-11-24 add-bridge-theme-channel（spec/changes/add-bridge-theme-channel/）— mergeback_wip_overlap 碰撞解阻塞收编终局：panels.tsx 冻结 WIP 验证自洽（tsc 0 错、vitest 182/182）+ merge-tree 预演干净后提交 0f995cb，该改动集 saga 终结；沉淀处置规则 5 与规则 6 挂起口径。
- 2026-11-24 admin 处置轮（run admin-dsh-plugins-1795512362）— fenix-dsh-chat-polish 特征集第 1 度收编：0.3.x 迭代快照测试自洽 33/33 后提交 923e430，铁律 10 首次处置「提交+建议」口径实证；新增度数台账节承载各特征集本页度数。
- 2026-11-27 admin 处置轮（run admin-dsh-plugins-1795744945）— 四特征集同批次收编提交 52670ee（auth 第 1 度 / settings-dock 第 1 度 / bridge-locale-theme 第 1 度 / chat-polish 第 2 度）：单指纹 58e3dc3b1a466c7b 告警覆盖多特征集时按本页同文件集口径分别计度，chat-polish 第 2 度触发规则 4 两件套挂跟踪项（台账内含第 3/4 度升级路径）。
- 2026-11-30 admin 处置轮（run admin-dsh-plugins-1796012238）— brand-fenix SVG lockup「定稿方案 1」（FENIX Montserrat 800 path 轮廓+黑胶囊 HARNESS 徽章，2026-11-30 用户定稿，与 dashboard assets/brandLockup.ts 同源）第 35 度：活 WIP（first_seen 30.1 分钟、当日定稿标注）零触碰维持（指纹 a9cb69dfb2c74623），saga 复活按复发口径重新计度，第 6 条提请维持挂起。
- 2026-12-03 admin 处置轮（run admin-dsh-plugins-1796281744）— dashboard-bridge 特征集第 36 度：panels.tsx 深链 boot 竞态修复（attachBootVeil 幂等重挂防已加载元素重挂 veil 永卡，2026-12-03 用户反馈当日修复，含配套 tracked 测试 panelBootVeil.test.ts 扩展，指纹 58fb97de99c4f63d）活 WIP 零触碰维持——归因复核在飞车道零命中（本仓 .claude/worktrees 空、add-float-maximize 分支已 merge-back a0ed909 且改动集与两文件零重叠）、规则 5 碰撞例外不适用（无 mergeback_wip_overlap、改动活跃非冻结）、mtime 07:08Z 距处置 2 分钟佐证活 WIP；第 6 条提请维持挂起。
- 2026-12-06 admin 处置轮（run admin-dsh-plugins-1796549682）— dashboard-bridge 特征集第 37 度：attachBootVeil 修复演进延续（panels.tsx + panelBootVeil.test.ts，指纹 bbb14e1149cd63a5，同指纹第 2 次告警）零触碰维持——归因复核在飞车道零命中（worktree 仅主树、stash 空；近期两会话转录 ba3e10b2/a5bdebc9 分别为上一轮处置与本轮 run 自身，均非改动作者）；信号清单新增 .fenix/verify.yaml（+26 行，2026-12-05 evo-add-plugin-regression-whitelist 车道注记）判定为独立归属成员随清单零触碰、挂人工裁决项；同轮核查 5 条 24h+ 催办（untracked 首现 info 级）五目录全部已入库归零自然收口；第 6 条提请维持挂起（ escalate 通知人类拍板 worktree 车道 or 主树直改认领）。
- 2026-12-07 admin 处置轮（run admin-dsh-plugins-1796636829）— 单指纹 12aa31884e321432 三组归属：dashboard-bridge 特征集第 38 度零触碰维持（未演进）；auth/index.js 特征集第 1 度自洽（19/19）收编提交 e73b245（宿主 0.2.2-rc.x reload 适配）；session-grouper/package.json 特征集第 1 度零触碰（同插件套件 12/69 红，宿主内嵌 dsh-session-persistence-jsonl 0.2.2-rc.5 default 导出消失、测试适配未完成，不满足规则 3 收编门，挂跟踪项复查时机）；verify.yaml 维持人工裁决项；**实证部分收编形态**：commit_stray_wip 全清单语义会裹挟零触碰组与不达门组，处置记录回填 suggested_choice=commit_stray_wip_subset（清单子集收编）；第 6 条提请维持挂起。
- 2026-12-07 admin 处置轮（run admin-dsh-plugins-1796638930）— 同指纹 0a1bcd4fcee7d15c 第 2 次告警（第 38 度轮收编 auth/index.js e73b245 后残留四文件集）三组归属全零触碰：bridge 特征集第 39 度（内容零演进，纳秒同刻 mtime 实证 merge autostash pop 批量重写不扰动内容指纹）；session-grouper/package.json 第 2 度（复查门复跑 12/69 红，零触碰维持）；verify.yaml 裁决项补收编时序前置（grouper 套件转绿方收编，防 regression set -e 日回归即刻红）；第 6 条提请维持挂起（escalate 通知人类拍板 worktree 车道 or 主树直改认领）。
- 2026-12-08 admin 处置轮（run admin-dsh-plugins-1796725648）— 同指纹 0a1bcd4fcee7d15c 第 3 次告警（滞留 1470.8 分钟）三组归属仍全零触碰：bridge 特征集第 40 度（diff stat 逐文件与第 39 度一致，内容零演进）；session-grouper/package.json 第 3 度（复查门复跑 12/69 红，同根因 migrator.test.ts:60 jsonl.default is not a constructor，测试适配未启动）；verify.yaml 时序前置未满足维持未提交；同轮核查 5 条 24h+ 催办（3 条 run_stall_budget_warning 三 run 均已终态归档自然收口；2 条 maintree_stray_wip_stale 第 5 文件 auth/index.js 已入库 e73b245，余 4 文件随本轮收口）；第 6 条提请维持挂起（escalate 通知人类拍板 worktree 车道 or 主树直改认领）。
- 2026-12-09 admin 处置轮（run admin-dsh-plugins-1796811811）— 同指纹 0a1bcd4fcee7d15c 第 4 次告警（滞留 1430.7 分钟）三组归属仍全零触碰：bridge 特征集第 41 度（diff stat 逐文件与第 40 度一致 + 四文件 mtime 纳秒同刻 2026-12-07T18:00:47，内容零演进）；session-grouper/package.json 第 4 度复查判据闭环——复跑仍 12/69 红三轮零演进，按复查时机条款 escalate 转人工（为测试适配建立开发车道），判据不再复跑；verify.yaml 时序前置仍未满足维持未提交；同轮核查 5 条 24h+ 催办 5/5 收口（3 条 run_stall 三 run 终态：review-2026-12-07/code-fix-1796637376 在 runs/archive/、code-review-1796637129 findings 落盘；2 条 maintree_stray 差异文件 auth/index.js 已入库 e73b245 余 4 文件随本轮）；规则 6 提请第 3 轮维持挂起（escalate 双裁决：worktree 车道 or 主树直改认领 + grouper 测试适配开发车道）。
- 2026-12-10 admin 处置轮（run admin-dsh-plugins-1796898496）— 同指纹 0a1bcd4fcee7d15c 第 5 次告警（滞留 2871.7 分钟）三组归属仍全零触碰：bridge 特征集第 42 度（diff stat 逐文件与第 41 度一致 + 四文件 mtime 纳秒同刻 2026-12-07T18:00:47.196907846，内容零演进；在飞车道复核零命中——worktree 仅主树、.claude/worktrees 空、stash 空、活跃 run 仅本轮 admin 自身）；session-grouper/package.json 第 5 度——判据闭环后首再现，按跟踪项条款不复跑判据零触碰+escalate 维持；verify.yaml 时序前置仍未满足维持未提交；同轮核查 5 条 24h+ 催办复核收口（3 条 run_stall 三 run 确认全在 runs/archive/ 终态；2 条 maintree_stray 余 4 文件即本清单随本轮）；规则 6 提请第 4 轮维持挂起（escalate 三裁决：worktree 车道 or 主树直改认领 + grouper 测试适配开发车道 + verify.yaml 联动时序确认）。
