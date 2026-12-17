# fenix-dsh-session-resume

dsh web 宿主侧会话自动恢复插件：dsh 进程重启并稳定后，扫描全部工作区的会话事件日志，识别重启前「正在进行」的会话，按最近活跃新→旧错峰逐个自动发送一条固定模板短文本的非空合成续接消息，使中断回合从失败点继续——不再需要逐个手动点继续。纯宿主插件，不改动 dsh 自身代码。

## 机制

1. **稳定延迟**：插件装载后等待 `settleDelayMs`（缺省 15 秒）——等 dsh 自身服务族（sessionController / 持久化 / 工作区）就绪，避开启动瞬间的并发风暴。
2. **启动扫描**（一次性，无周期轮）：经 `sessionPersistence.list()` 取全量会话快照（天然覆盖全部工作区的会话），逐会话读日志尾切片（末 1000 行），经纯规则层判定（见下）；每会话输出一条结构化决策日志（判据命中或排除原因）。
3. **错峰恢复**：待恢复清单按最近活跃新→旧排序，逐个发送合成续接消息，相邻间隔 `staggerMs`（缺省 30 秒）。
4. **消息准入**（与控制器 Remote prompt 完全同一条通道）：`sessionController.resolveAgent(sessionId)`（冷 Agent 按需拉起，与控制器 prompt 第一行同一入口）→ `createUserMessage({ content: [{type:'text', text:'继续'}], source: {kind:'user'} })` → `agent.followup(message)`。合成消息以普通用户消息形态进入会话记录与模型上下文；**不重放、不改写用户原始消息文本，不依会话内容动态生成文案**。

## 识别规则（白名单）

命中以下任一判据的会话视为待恢复：

| 判据 | 形态（会话事件日志） |
| --- | --- |
| 回合中断 | 末尾无干净 `turn/end`（最后事件为回合中段：模型调用/工具调用/流式片段），且存在已受理用户工作（`source.kind === 'user'` 的 `user/message`） |
| 可继续失败收尾 | 最后一个 `turn/end` 以 error 结束且错误码 ∈ {RATE_LIMIT, SERVER, TIMEOUT, TRANSPORT, EMPTY_RESPONSE, STREAM_CLOSED}（dsh-llm 重试域可继续集合） |
| 未消费排队消息 | `agent/inbox/spliced` 投影折叠后 next-turn/next-step 仍有 source.kind === 'user' 的消息 |
| 停机打断收尾 | 最后一个 `turn/end` 为 `{kind:'aborted', reason:{kind:'disposed'}}`（优雅停机：dsh-agent-loop `cancel({kind:'disposed'}, {keepInbox:true})`，inbox 特意保留）或 `{kind:'interrupted'}`（崩溃恢复：dsh-session 打开日志时合成的收尾） |

> **实证（2026-12-17 首次重启实战）**：真实重启无论优雅还是崩溃，回合都会被收尾成「停机打断收尾」的两种形态之一——「回合中断」的开放回合形态在重启后并不存在。0.1.1 及之前没有该判据，对真实重启**零恢复**。用户自己点停止是 `{kind:'aborted', reason:{kind:'user'}}`，不命中。

以下会话**必须排除**（各带结构化原因，落决策日志）：

- **已归档**（`workspaceRegistry.archivedSessionIds` 命中）；
- **挂起门**：末尾存在未决 `approval/asked`（无配对 `approval/decided`）——权限审批等等待用户裁决的状态，自动恢复等于代替用户做决定，留人工处理；
- **无用户工作**：开放回合但无已受理用户工作（如 seeded/系统会话）；
- **干净空闲**：末尾为非可继续失败的 `turn/end` 且无排队用户消息；
- **陈旧**（`stale`）：判据命中，但最后活跃距今超过 `maxIdleMs`（缺省 60 分钟）——它不是「这次 dsh 倒下打断的」，而是历史遗留（典型：一个月前以 429 收尾后再无人处理的会话，本机实测 58 个），续接它等于在早已过期的任务上烧 token。只续接「倒下时正在跑」的会话正是本插件的目标场景。

规则白名单化：只恢复明确命中判据的会话，新增门控类型默认落在「跳过」侧。子代理来源会话（`header.origin === 'subagent'`）在扫描层结构性跳过（其生命周期由父会话管理，控制器拒绝外部准入）。

已知边界：ask_user 类用户提问不经持久落盘（重启后问题消失）；此类中断会话恢复后回合重跑，模型会重新向用户提问——裁决权仍在用户，不构成代替决策。

## 单次恢复上限

- 每会话每次 dsh 启动至多自动恢复一次（内存 Set 记账）。
- 恢复后的回合若再次以可继续失败结束，**不追加**自动恢复：429 类失败由 provider 层无限重试策略（`scripts/patch-retry-policy.py`，见 `docs/help/provider-retry-policy.md`）兜底；其余可继续失败保留人工继续入口（用户手动发送消息即可继续）。
- 发送前校验 Agent 非运行态；回合已在前台活跃的会话跳过。单会话发送异常（会话已归档/Agent 已释放/准入拒绝）捕获并记结构化原因，不中断后续会话的错峰调度。

## 配置（loader config）

| 键 | 类型 | 缺省 | 说明 |
| --- | --- | --- | --- |
| `enabled` | `boolean` | `true` | 总开关：`false` 时完全不扫描不恢复，仅记一条关闭日志 |
| `settleDelayMs` | `number` | `15000` | dsh 启动稳定延迟（毫秒），延迟后执行一次启动扫描 |
| `staggerMs` | `number` | `30000` | 相邻两个待恢复会话的发送间隔（毫秒） |
| `maxIdleMs` | `number` | `3600000` | 时间窗口（毫秒）：只续接最后活跃距今不超过该时长的会话；超过者记 `stale` 跳过。`0` 关闭窗口（恢复无时间约束的旧行为） |

缺省值已写在插件自带的 `cordis.patch.yml` insert 条目 config 块中，安装时可按需调整。

## 决策日志

扫描与恢复全程输出结构化日志（`session-resume:` 前缀，经 **console** 通道落 `/var/log/dsh-web.log`——`ctx.logger.info` 在 dsh web 下不到日志文件，0.1.1 实战零可见性）。

**只记非平凡决策 + 一行汇总**（0.1.3 起）。实测 1502 个会话里 1189 个落在「子代理来源 / 已归档 / 干净空闲」三类平凡跳过，逐条记是纯噪音（每次启动 1500+ 行）；这三类只计数进汇总行。其余每一项都逐条记——「为什么 X 没被恢复」的答案必须能在日志里直接找到：

```
session-resume: 会话 <sessionId> 判定=resume 判据=shutdown-interrupted 活跃=<ISO 时间> cwd=<会话目录>
session-resume: 会话 <sessionId> 判定=skip 原因=stale 说明=最后活跃距今 95 分钟，超过 maxIdleMs=60 分钟（判据 continuable-failure 命中但不属于本次中断）是否发送恢复=否
session-resume: 会话 <sessionId> 判定=skip 原因=pending-approval-gate 说明=… 是否发送恢复=否
session-resume: 会话 <sessionId> 判定=skip 原因=no-user-work 说明=… 是否发送恢复=否
session-resume: 会话 <sessionId> 恢复发送=sent 消息=<messageId>（合成续接消息经控制器同款准入，来源 user）
session-resume: 会话 <sessionId> 恢复发送=skip 原因=front-active（回合已在前台活跃）
session-resume: 启动扫描完成 会话=1502 评估=832 待恢复=1 读取失败=0 跳过: archived=519 clean-idle=260 no-user-work=18 stale=34 subagent-origin=670
```

汇总行算术：`会话 − 评估 = subagent-origin`（结构性跳过不进规则层）；`评估 = 待恢复 + 其余各跳过原因之和`。排障时按会话 id 检索即可还原该会话在本轮启动中的完整判定链。

## 与 429 重试策略的分工

- **provider 层（`bigmodel-cn` retryPolicy `mode: always`）**：兜底 429 等模型请求失败——回合运行中的限流在 dsh-llm 重试层内消化，回合不终止。
- **会话层（本插件）**：只处理 dsh 进程重启导致的中断——重启前「正在进行」的会话在重启后自动续接**一次**。

两层互补且不叠加：重启恰逢限流时，自动续接的新回合由 provider 层无限重试兜底；本插件不会对恢复后的失败反复追加，避免与 provider 层重试叠加成无界循环。

## 安装

见 `docs/help/float-maximize-and-session-resume-install.md`（symlink 进 live profile + cordis.patch.yml insert 条目登记 + 重启 dsh web；重启为人工步骤，且重启本身正是本插件要兜住的场景）。
