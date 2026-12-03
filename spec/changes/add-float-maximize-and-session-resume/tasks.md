## Deliverables

```yaml
- path: fenix-dsh-float-maximize/package.json
  kind: new
- path: fenix-dsh-float-maximize/index.js
  kind: new
- path: fenix-dsh-float-maximize/client.js
  kind: new
- path: fenix-dsh-float-maximize/cordis.patch.yml
  kind: new
- path: fenix-dsh-float-maximize/README.zh.md
  kind: new
- path: fenix-dsh-float-maximize/tests/maximize-logic.test.mjs
  kind: new
- path: fenix-dsh-session-resume/package.json
  kind: new
- path: fenix-dsh-session-resume/cordis.patch.yml
  kind: new
- path: fenix-dsh-session-resume/README.zh.md
  kind: new
- path: fenix-dsh-session-resume/pnpm-workspace.yaml
  kind: new
- path: fenix-dsh-session-resume/tsconfig.json
  kind: new
- path: fenix-dsh-session-resume/tsdown.config.ts
  kind: new
- path: fenix-dsh-session-resume/vitest.config.ts
  kind: new
- path: fenix-dsh-session-resume/src/host/index.ts
  kind: new
- path: fenix-dsh-session-resume/src/host/resumeScan.ts
  kind: new
- path: fenix-dsh-session-resume/src/host/resume.ts
  kind: new
- path: fenix-dsh-session-resume/src/shared/resumeRules.ts
  kind: new
- path: fenix-dsh-session-resume/src/types/dsh-runtime.d.ts
  kind: new
- path: fenix-dsh-session-resume/tests/resumeRules.test.ts
  kind: new
- path: fenix-dsh-session-resume/tests/scheduler.test.ts
  kind: new
- path: fenix-dsh-session-resume/tests/resumeContract.test.ts
  kind: new
- path: scripts/patch-retry-policy.py
  kind: new
- path: scripts/tests/test_patch_retry_policy.py
  kind: new
- path: docs/help/provider-retry-policy.md
  kind: new
- path: docs/help/float-maximize-and-session-resume-install.md
  kind: new
```

## 1. 浮窗最大化插件（fenix-dsh-float-maximize）

- [x] 1.1 按仓库纯客户端插件惯例创建脚手架：package.json（name fenix-dsh-float-maximize）、空 apply 的 index.js（对齐 fenix-dsh-clipboard-fallback/index.js 先例）、cordis.patch.yml（仅 insert 条目片段）、README.zh.md（含安装说明与冒烟清单）
- [x] 1.2 实现 client.js 的 DOM 缝注入：探测浮窗标题栏既有「侧边栏/关闭」按钮锚点，深拷贝侧边栏按钮生成最大化按钮（换最大化图标与「最大化」提示，插入侧边栏按钮左侧），MutationObserver 跟随浮窗创建销毁；注入前校验沿 React fiber 可取得含 resizeFloat 的 BoundActions，取不到则不注入并输出一条诊断日志；锚定失败静默退出
- [x] 1.3 实现 client.js 的最大化/还原逻辑：点击经 fiber 取得的 resizeFloat 动作下发铺满视口矩形；还原矩形按 sessionId+paneId 存 localStorage `dsh.float-maximize.v1.<sessionId>`（MUST NOT 写宿主 `dsh.sidebar-right.v1.*`）；最大化态按钮换还原图标与「还原」提示；单实例互斥（最大化 B 前先还原 A）；window resize 时最大化浮窗跟随铺满；kit 矩形偏离铺满超 epsilon 视为用户接管并丢弃记录；浮窗收回/关闭时清理记录；刷新后按持久化布局恢复最大化态
- [x] 1.4 编写 tests/maximize-logic.test.mjs：把铺满矩形计算、最大化判定（epsilon）、互斥决策、记录清理等纯逻辑从 client.js 抽出可测，node 直跑全绿
- [x] 1.5 README.zh.md 冒烟清单：打开浮窗见三按钮、最大化/还原切换、双浮窗互斥、缩放窗口跟随、刷新保持、收回清理

## 2. 429 无限重试（补丁脚本 + 文档）

- [x] 2.1 实现 scripts/patch-retry-policy.py：定位 live profile cordis.patch.yml（可 --file 覆盖目标路径）中 llm-pi-ai 的 providers.bigmodel-cn 块，行为单位的文本级插入 retryPolicy（mode always + backoff initialDelayMs 5000/maxDelayMs 600000/jitterRatio 0.1），保留既有键序注释与无关条目；默认 dry-run 只打印 diff 不写盘；--apply 写盘前校验目标可 YAML 解析、写盘后回读校验；幂等（已打补丁零改动 exit 0）；块缺失或 YAML 坏时非零退出零写入
- [x] 2.2 编写 scripts/tests/test_patch_retry_policy.py：四态 fixture（未打补丁/已打补丁/缺 bigmodel-cn 块/坏 YAML）覆盖 dry-run 零写入、apply 幂等、异常零写入退出码，python3 直跑全绿
- [x] 2.3 对真实 live profile 路径执行只读 dry-run 冒烟：确认输出 diff 符合预期且文件逐字节未变（apply 与重启不属本任务，见安装文档人工步骤）
- [x] 2.4 编写 docs/help/provider-retry-policy.md：机制原理（normal/always 两态与参数含义）、应用步骤（dry-run → --apply → 重启 dsh web，重启为人工步骤）、验证方法（会话日志 llm/retry 事件 mode 字段）、回滚方法（删 retryPolicy 键后重启）

## 3. 会话自动恢复插件（fenix-dsh-session-resume）

- [x] 3.1 按 fenix-dsh-session-grouper 先例创建脚手架：package.json、pnpm-workspace.yaml、tsconfig.json、tsdown.config.ts、vitest.config.ts、cordis.patch.yml（insert 条目 + config 块 enabled/settleDelayMs/staggerMs）、src/types/dsh-runtime.d.ts 运行时类型声明
- [x] 3.2 实现 src/shared/resumeRules.ts 纯识别规则：输入会话事件尾切片，输出判定结果（命中三判据之一：回合中断无干净 turn/end 且有已受理用户工作 / turn end 可继续失败码 RATE_LIMIT|SERVER|TIMEOUT|TRANSPORT|EMPTY_RESPONSE|STREAM_CLOSED / 存在未消费排队消息；排除：干净空闲、审批权限等挂起门、无用户工作、已归档，各带排除原因）
- [x] 3.3 实现 src/host/resumeScan.ts：经 workspaceRegistry 枚举全部工作区、sessionPersistence 读各会话日志尾，聚合待恢复清单（按最近活跃新→旧排序），每会话输出一条结构化决策日志（判据命中或排除原因）
- [x] 3.4 实现 src/host/resume.ts 调度器：settleDelayMs 稳定延迟后启动扫描；待恢复会话逐个发送固定模板短文本的非空合成续接消息（经注入 agents 服务解析 Agent，createUserMessage + agent.followup 准入，来源 user，不重放用户原文；发送前校验 Agent 非运行态，发送异常如会话已归档/Agent 已释放时捕获并记结构化原因、不中断后续会话的错峰调度），相邻间隔 staggerMs；内存 Set 保证每会话每次 dsh 启动至多恢复一次；已在前台活跃的会话跳过；恢复后回合再失败不追加
- [x] 3.5 实现 src/host/index.ts 装配：static inject = ['workspaceRegistry', 'sessionPersistence'] 契约声明，配置读取（enabled 默认 true，false 时零扫描零发送仅记一条关闭日志）
- [x] 3.6 编写 tests：resumeRules.test.ts 覆盖识别与排除各分支 fixture；scheduler.test.ts 用 fake timers 验证错峰节奏、单次上限、enabled 关闭零动作、活跃会话跳过；resumeContract.test.ts 守卫 static inject 声明契约
- [x] 3.7 编写 README.zh.md：机制、配置项、决策日志说明、与 429 重试策略的分工（provider 层兜底 429，本插件只做重启后一次恢复）

## 4. 部署文档与全量验证

- [x] 4.1 编写 docs/help/float-maximize-and-session-resume-install.md：两个插件 symlink 进 live profile + cordis.patch.yml insert 条目登记、重试策略 dry-run/--apply、重启 dsh web（人工步骤，注明重启会中断当时在跑的会话需择时）、合并后验证清单、回滚步骤
- [x] 4.2 全量测试通过：node fenix-dsh-float-maximize/tests/maximize-logic.test.mjs、python3 scripts/tests/test_patch_retry_policy.py、fenix-dsh-session-resume 下 pnpm vitest run 全绿，输出汇总

## 验证修复（原地打回第 2 轮）

### 上轮实现结论（自动携带，来自上一轮 implementer 收工结论）

验证修复轮完成。R1 复核：8 个失败场景断言（exit_code/BUNDLE-OK/PROFILE-REG-OK/BOOT-CLEAN-OK/web DOM 断言）均为健康实例正确期望，web-boot.log 堆栈（FenixSessionResume.isActiveImpl←isActiveSession←runOne←Timeout._onTimeout）坐实 BUG-01 为真实产品缺陷，零场景缺陷。R2 修复：isActiveImpl 闭包在 setTimeout 调度链（无 inject 作用域）解引用 ctx.agents 触发 cordis without-inject 宿主 fatal——改为 ctx.inject(['agents']) 作用域内解析并捕获普通引用（bindLiveAgents/liveAgentsRef），调度链只触捕获引用与 static inject 服务；agents 未装载时预检降级为发送前 agent.status 校验（resolveAgent 运行中会话返回 live agent，跳过语义不丢）；补 cordis 语义忠实替身（白名单外属性读取必抛 without inject）回归守卫 5 用例、旧缺陷形态证伪红 2 用例；vitest 62 绿(+5)、typecheck 0、maximize 29 绿、patch 脚本 10 绿。R3 真机探针：修复后 lib 装验证实例双 boot 零 fatal、装配四断言（组合 bundle 含 float-maximize client.js/profile 双 insert 条目/node_modules 链接可解析/boot 日志零 disabling row）全过、恢复链真机执行（fsas0003 合成「继续」user 消息 @11:00:27、fsas0004 

- [x] 先复核失败有效性：逐条核对 `spec/changes/add-float-maximize-and-session-resume/verification-report.md` 中失败场景的期望断言（状态字面量/选择器/前置数据）与产品实际行为是否相符——断言与产品不符属场景缺陷，修场景文件；确属产品行为不符才修产品代码（复核结论：judge 第 3 轮 7 个失败 web 场景断言均为健康实例正确期望，场景文件已被 judge 原地修复（入口改右栏 Workspace files 面板、绝对路径、1440×900、去拖拽步）；确属真实产品缺陷——client.js readIntents(L239-251) 直读 header 自身 `__reactProps$`，而宿主 r$({paneId,tab,labels,intents}) 渲染 grip header 时 intents/paneId 不进 DOM props、只挂 r$ 组件 fiber 的 memoizedProps（header 元素 fiber.return depth=1，judge/admin 双 dist 取证一致），取不到即 retireOnce(L205-211) 全局永久停机、最大化按钮永不注入）
- [x] 按复核结论修复：场景缺陷改场景文件，真实产品 Bug 改产品代码（产品修复 commit f6740b6：readIntents 改从 `__reactFiber$` 起沿 `.return` 有界上行（FIBER_WALK_MAX_DEPTH=6，严格校验 resizeFloat 函数 + paneId 与 data-dockkit-float 一致防跨 pane 误配，近者优先）；retireOnce 全局永久停机改 diagnoseOnce 逐浮窗降级（单浮窗缝失配不再放大成整插件 dead-on-arrival，对齐任务 1.2「取不到则不注入+一条诊断日志」字面）；syncState 补失联按钮重注入守卫；readIntentsFromFiber 纯对象化入 __fenixFloatMaximizeLogic，maximize-logic 单测 +10（depth=1 契约/旧缺陷形态证伪红测/跨 pane 拒配/深度上限与环引用有界终止/形状不符上行跳过）——maximize 39 + patch 10 + vitest 62 全绿、typecheck 0）
- [x] 修复后重跑验证确认通过（修复申报探针（修复后产物：worktree 构建 lib + prepare+serve@36777 隔离 VHOME 新实例）：按钮注入（grip 三按钮 [最大化|收回到侧边栏|关闭]）、最大化铺满 1280×800 精确 CSS 变量、还原逐像素回 (160,120,380,300)、dockback 清理后重开呈最大化形态、1440×900 第二视口铺满 1440px/900px 全过；boot 零 fatal、console 零错误零插件降级警告；探针另证两处 judge 场景残留缺陷并原地修正 test_scenarios.json（18 条目数不变，JSON/形状校验过）：① mutex 旧点击序纯指针不可达（最大化即激活置顶铺满视口、遮蔽第二浮窗——互斥决策保持 maximize-logic 单测钉死，场景重排为拖拽腾位恢复+双浮窗共存+逐浮窗独立最大化/还原）② refresh-persistence reload 后宿主按「激活会话」重挂浮窗且激活会话可漂移——插入重选目标会话步骤（还原记录键跨 reload 保持：Storage 陷阱抓栈仅 set 无 remove，dispose 误清假设证伪）；探针签名=按钮注入成功+全链 pass，与派单指纹（最大化按钮永不注入/retireOnce 全局停机警告）不一致→matches_dispatch=false；证据 .fenix/verify-evidence/add-float-maximize-and-session-resume/repair-probe-r2-summary.json；全量 18 场景重验由验证链承担）
- 派单失败指纹（受理比对基线）：fm-instance-assembly-checks=d8e07005e859、fm-web-float-open-button-injection=fc16f4fafe00、fm-web-maximize-fills-viewport=7f6dc81b4672、fm-web-restore-returns-rect=1a607d52cbf1 等共8项
- 修复申报探针义务（judge-repair-claim-gate）：product 修复申报前MUST 对被修场景做最小真机探针（针对修复后产物——重建/重载后实例或构建，不得对未加载修复的旧实例取证），并按 .fenix-run-result.json `verification.repair_probe` 字段（scenario_id/fingerprint/matches_dispatch）附探针签名与上述派单指纹的一致性标注；探针复现派单指纹不得申报成功（受理指纹门将拒收）
