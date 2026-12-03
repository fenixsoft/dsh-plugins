# bigmodel-cn 路由 429 无限重试策略（provider-retry-policy）

dsh web 的模型请求失败重试由 `dsh-llm-retry` 执行器按 provider 路由的 `retryPolicy` 配置执行。本仓库提供 `scripts/patch-retry-policy.py`，把 live profile 中 `llm-pi-ai` 路由 `bigmodel-cn` provider 的重试策略从缺省 normal（5 次重试、500ms→10s 退避、约 30 秒耗尽，过夜限流即终止回合）改为无限重试，429（RATE_LIMIT）等限流失败不再终止回合。

## 机制原理

dsh-llm 的 retryPolicy 有两态：

| | `mode: normal`（缺省） | `mode: always`（本配置） |
| --- | --- | --- |
| 重试次数 | 有界（缺省 5 次） | **无限**——对每次模型请求失败都重试，直至成功、用户取消或会话释放 |
| 退避 | `backoff` 指数升级 | 同一套 `backoff` 语义 |
| 适用 | 短时抖动 | 长时限流/过夜限流场景 |

`backoff` 三字段：

- `initialDelayMs: 5000`——首次重试延迟 5 秒起步（短时限流响应快）；
- `maxDelayMs: 600000`——退避封顶 10 分钟（指数升级约 8 步到顶，对过夜级限流每 10 分钟一次探测，请求量可忽略）；
- `jitterRatio: 0.1`——±10% 对称抖动，避免重试同步风暴。

`always` 模式下 provider 返回的 `Retry-After` 在封顶内被采纳；取消/会话释放终止重试由 dsh-llm 自身保证。配置是 dsh-llm 的原生契约面（`dsh-llm` `retry-policy` 模块），纯配置生效、升级 dsh 零维护；仅作用于 `bigmodel-cn` 路由，不改变其它 provider 行为。

## 应用步骤

> **脚本默认 dry-run，`--apply` 才写盘。**

1. **预览（dry-run，不写盘）**：

   ```bash
   python3 scripts/patch-retry-policy.py
   ```

   打印目标路径、将写入的 retryPolicy 内容与 unified diff，文件逐字节不变。

2. **写入**：

   ```bash
   python3 scripts/patch-retry-policy.py --apply
   ```

   写盘前校验目标可 YAML 解析，写盘后回读再校验；对已打补丁的文件重复执行零改动（幂等）；`bigmodel-cn` 块缺失或 YAML 损坏时报错退出且不写任何内容。

3. **重启 dsh web**（**人工步骤**，请择时执行）：

   配置随 profile 加载，需重启 dsh web 生效。**重启会中断当时在跑的会话**（进程终止），请在没有挂机任务的时间窗执行；重启后的中断会话可由 `fenix-dsh-session-resume` 插件自动续接（见下「与会话恢复插件的分工」）。

## 验证方法

重启后发起一个会话并触发一次模型调用，观察会话事件日志中的 `llm/retry` 事件的 `mode` 字段变为 `always`；持续 429 场景下回合不再以 `RATE_LIMIT` 错误结束，重试间隔按退避曲线升级至 10 分钟封顶。

## 回滚方法

删除 `bigmodel-cn` 下的 `retryPolicy` 键（或恢复写盘前的备份），然后重启 dsh web：

```yaml
# /root/.dsh/profiles/web/cordis.patch.yml → llm-pi-ai → config.providers.bigmodel-cn
# 删除以下整块:
retryPolicy:
  mode: always
  backoff:
    initialDelayMs: 5000
    maxDelayMs: 600000
    jitterRatio: 0.1
```

行为即恢复缺省 normal 策略（5 次重试约 30 秒）。

## 与会话恢复插件的分工

- **provider 层（本配置）**：兜底 429 等模型请求失败——回合运行中的限流在 dsh-llm 重试层内消化，回合不终止。
- **会话层（`fenix-dsh-session-resume`）**：只处理 dsh 进程重启导致的中断——重启前「正在进行」的会话在重启后自动续接一次。两层互补：重启恰逢限流时，自动续接的新回合由 provider 层无限重试兜底。
