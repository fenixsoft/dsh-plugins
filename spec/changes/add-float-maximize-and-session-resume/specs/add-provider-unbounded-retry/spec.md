## ADDED Requirements

### Requirement: bigmodel-cn 路由无限重试策略

仓库 SHALL 提供（经脚本写入 live profile 的）provider 重试策略配置：`/root/.dsh/profiles/web/cordis.patch.yml` 中 `llm-pi-ai` 路由的 `bigmodel-cn` provider 条目获得 `retryPolicy` 配置，形状为 `mode: always`（对每次模型请求失败无限重试，直至成功、取消或会话释放）加 `backoff: { initialDelayMs: 5000, maxDelayMs: 600000, jitterRatio: 0.1 }`（局部退避 5 秒起步、指数升级、10 分钟封顶、±10% 对称抖动）。策略 MUST 仅作用于该 provider 路由，MUST NOT 改变其它路由或 dsh 自身代码的行为。429（RATE_LIMIT）等限流失败 MUST 不再耗尽重试次数终止回合。

#### Scenario: 配置形状符合 dsh-llm 契约
- **WHEN** 补丁脚本应用后解析 live profile 的 cordis.patch.yml
- **THEN** `llm-pi-ai` 的 `providers.bigmodel-cn` 恰好含一个 `retryPolicy` 键，`mode` 为 `always`，`backoff` 三字段值分别为 5000、600000、0.1，其余既有配置（apiKeyEnv、api、baseURL、models、displayName）原样保留

#### Scenario: 长时限流下回合不被终止
- **WHEN** bigmodel-cn 持续返回 429 超过 30 分钟，期间无人工干预
- **THEN** dsh-llm 按无限重试策略持续退避重试（重试间隔不超过 10 分钟封顶值），模型调用最终恢复后回合继续推进，不再出现「重试 5 次后 turn 以 RATE_LIMIT 错误结束」

### Requirement: 幂等补丁脚本

仓库 SHALL 新增 `scripts/patch-retry-policy.py`：默认 dry-run（只打印将要做的变更与当前值，不写文件）；`--apply` 时把上述 retryPolicy 写入 live profile 的 cordis.patch.yml。脚本 MUST 幂等（对已打补丁的文件重复执行零改动、exit 0）；MUST 保留 YAML 中既有的键序、注释与无关条目（按行为单位的保守文本/AST 编辑，不做全文件重排）；写入前 MUST 校验目标文件可被 YAML 解析、写入后 MUST 重新解析校验通过；目标文件缺失或路由/provider 条目不存在时 MUST 报错退出且不做任何写入。

#### Scenario: dry-run 不落盘
- **WHEN** 对未打补丁的 live profile 执行 `python3 scripts/patch-retry-policy.py`（无参数）
- **THEN** 输出将要写入的 retryPolicy 内容与目标路径，文件内容与执行前逐字节一致，exit 0

#### Scenario: apply 幂等
- **WHEN** 依次执行两次 `python3 scripts/patch-retry-policy.py --apply`
- **THEN** 第一次写入成功且文件仍可被 YAML 解析；第二次零改动（输出「已符合目标状态」类信息），exit 0

#### Scenario: 异常输入零写入
- **WHEN** 目标 cordis.patch.yml 无法通过 YAML 解析，或 `llm-pi-ai`/`providers.bigmodel-cn` 条目不存在
- **THEN** 脚本以非零码报错退出，文件内容与执行前逐字节一致

### Requirement: 应用与回滚文档

仓库 SHALL 新增 `docs/help/provider-retry-policy.md`，说明：机制原理（dsh-llm retryPolicy 的 normal/always 两态与本配置的含义）、应用步骤（先 dry-run 查看变更、`--apply` 写入、重启 dsh web 生效——重启为人工步骤）、验证方法（观察会话日志中 `llm/retry` 事件的 `mode` 字段变为 always）、回滚方法（删除该 retryPolicy 键或恢复备份后重启）。文档 MUST 明示脚本默认 dry-run、`--apply` 才写盘。

#### Scenario: 按文档可完成应用与验证
- **WHEN** 用户按文档步骤依次执行 dry-run、apply、重启 dsh web，并在一个会话中观察模型调用
- **THEN** 会话日志的 `llm/retry` 事件 `mode` 为 `always`；按回滚方法操作后行为恢复原状
