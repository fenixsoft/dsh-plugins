# 会话自动恢复
<!-- knowledge: capability=session-auto-resume rev=1
     sources=spec/changes/add-float-maximize-and-session-resume -->

dsh 启动后自动识别重启前「正在进行」的中断会话，逐个发送合成续接消息把回合从失败点拉起，免去逐个手动点继续。宿主插件 `fenix-dsh-session-resume`（tsdown 构建，结构对齐 session-grouper 先例）。

## 规则

### 中断会话识别

- dsh 启动并稳定后（`settleDelayMs` 默认 15000，可配置），遍历全部工作区的会话事件日志，识别重启前「正在进行」的会话。
- 命中以下任一判据即为待恢复：
  1. 回合中断：日志末尾不是干净的 turn/end（最后一个事件为模型调用、工具调用、流式片段等回合中段事件），且该会话存在已受理的用户工作；
  2. 可继续失败收尾：最后一个 turn/end 以 error 结束且错误码属于可继续集合 `{RATE_LIMIT, SERVER, TIMEOUT, TRANSPORT, EMPTY_RESPONSE, STREAM_CLOSED}`；
  3. 存在未消费的排队用户消息。
- MUST NOT 识别为待恢复：末尾为干净 turn/end 且无排队消息的空闲会话；已归档会话；末尾处于等待用户裁决状态的会话（权限审批等挂起门）——自动恢复等于代替用户做决定，留给人工。
- 识别规则白名单化：只恢复尾部明确命中三判据的会话，未知门控类型默认落在跳过侧；每个被排除会话记录一条排除原因日志。

### 恢复方式与节奏

- 恢复消息经注入的 `agents` 服务走控制器 prompt 同款消息准入（`createUserMessage` + `agent.followup`）发送一条固定模板短文本的非空合成续接消息，使中断回合从失败点继续；冷 Agent 由 `resolveAgent` 既有机制按需拉起。
- 合成消息来源记为 user（`source { kind: 'user' }`），以普通用户消息形态进入会话记录与模型上下文；MUST NOT 重放或改写用户原始消息文本，MUST NOT 依会话内容动态生成文案。
- 多个待恢复会话按最近活跃时间从新到旧逐个恢复，相邻间隔 `staggerMs` 默认 30000，避免启动瞬间并发风暴；回合已在前台活跃的会话跳过。

### 单次恢复上限

- 每个会话在每次 dsh 启动内至多被自动恢复一次（内存 Set 记账）。
- 自动恢复后的回合若再次以可继续失败结束，MUST NOT 追加自动恢复：429 类失败由 provider 层无限重试策略兜底，其它可继续失败保留人工继续入口（用户手动发送消息即可继续），避免与 provider 层重试叠加成无界循环。

### 配置开关与可观测性

- 配置三项：`enabled`（默认 true，false 时完全不扫描不恢复，日志仅记录插件关闭）、`settleDelayMs`（默认 15000）、`staggerMs`（默认 30000）。
- 扫描与恢复决策输出结构化日志：每个会话一条记录，含会话 id、判据命中情况（命中类别或排除原因）、是否发送恢复。
- 扫描以会话日志为真相源，二次重启后重新扫描，幂等。

## 代码锚点

- 主实现：`fenix-dsh-session-resume/src/host/`（`index.ts` 装配与注入、`resumeScan.ts` 日志扫描、`resume.ts` 恢复发送）；`src/shared/resumeRules.ts` 识别判据；`src/types/seam.ts` 宿主缝类型。
- 单源符号：`static inject = ['workspaceRegistry', 'sessionPersistence']`（枚举工作区并读会话事件日志）；`agents`、`sessionController` 服务不进 static inject，经 `ctx.inject(['agents'], cb)` 可用性回调作用域内解析并捕获。
- 消费方：dsh 会话控制器消息准入通道（`createUserMessage` + `agent.followup`，与 Remote `prompt` RPC 同一最终路径）。
- 守卫测试：`fenix-dsh-session-resume/tests/`（`resumeRules.test.ts` 判据、`scheduler.test.ts` 错峰节奏、`resumeContract.test.ts` 准入契约）。

## 溯源

- 2026-12-21 add-float-maximize-and-session-resume（spec/changes/add-float-maximize-and-session-resume/）：新建本页——三判据中断识别与排除口径、控制器同款准入的合成续接消息、错峰节奏、每会话每次启动至多恢复一次、配置开关与结构化日志。
