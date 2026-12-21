# provider 路由无限重试策略
<!-- knowledge: capability=provider-retry-policy rev=1
     sources=spec/changes/add-float-maximize-and-session-resume -->

为 live profile 中 `llm-pi-ai` 路由的 `bigmodel-cn` provider 配置 `mode: always` 无限重试策略，使 429（RATE_LIMIT）等限流失败不再耗尽重试次数终止回合——过夜任务不因 provider 限流空转整夜。retryPolicy 是 dsh-llm 原生契约面，纯配置生效，无任何代码改动。

## 规则

### 配置形状

- 落点：`/root/.dsh/profiles/web/cordis.patch.yml` 中 `llm-pi-ai` 的 `providers.bigmodel-cn` 条目，恰好含一个 `retryPolicy` 键：
  - `mode: always`——对每次模型请求失败无限重试，直至成功、取消或会话释放；
  - `backoff: { initialDelayMs: 5000, maxDelayMs: 600000, jitterRatio: 0.1 }`——退避 5 秒起步、指数升级、10 分钟封顶、±10% 对称抖动；指数升级 8 步内到封顶，过夜级限流下每 10 分钟一次探测。
- 其余既有配置（apiKeyEnv、api、baseURL、models、displayName）原样保留；策略仅作用该 provider 路由，MUST NOT 改变其它路由或 dsh 自身代码的行为。
- `always` 模式下 provider `Retry-After` 在封顶值内被采纳；provider 硬故障（如欠费）表现为每 10 分钟一次失败请求，可接受。

### 幂等补丁脚本

- `scripts/patch-retry-policy.py` 默认 dry-run：只打印将要写入的 retryPolicy 内容与目标路径，不写文件，exit 0；`--apply` 才写盘。
- 幂等：对已打补丁的文件重复执行零改动、exit 0。
- 编辑方式为行为单位的保守文本编辑（锚定 `bigmodel-cn:` 块内插入四行），保留既有键序、注释与无关条目，不做全文件重排。
- 写入前校验目标文件可被 YAML 解析，写入后重新解析校验通过；目标文件缺失、无法解析或 `llm-pi-ai` / `providers.bigmodel-cn` 条目不存在时，非零码报错退出且零写入。

### 应用、验证与回滚

- 应用三步（人工执行）：先 dry-run 查看变更 → `--apply` 写入 → 重启 dsh web 生效；重启会杀掉当时在跑的会话，必须由人择时执行，实现 Agent 不触碰 live profile 写盘与 live 进程。
- 验证：观察会话日志中 `llm/retry` 事件的 `mode` 字段变为 `always`。
- 回滚：删除该 `retryPolicy` 键或恢复备份后重启。
- 文档：`docs/help/provider-retry-policy.md`（机制原理 normal/always 两态、应用步骤、验证与回滚方法，明示默认 dry-run）。

## 代码锚点

- 主实现：`scripts/patch-retry-policy.py`（dry-run / apply / 幂等 / 文本级编辑与校验）。
- 配置落点：`/root/.dsh/profiles/web/cordis.patch.yml`（live profile，live 实例侧文件，经脚本人工应用）。
- 消费方：`@deepseek-ai/dsh-llm-retry` 执行器插件（provider 侧从 provider 配置读取 `providerRetryPolicy`）。
- 文档：`docs/help/provider-retry-policy.md`。

## 溯源

- 2026-12-21 add-float-maximize-and-session-resume（spec/changes/add-float-maximize-and-session-resume/）：新建本页——bigmodel-cn 路由 retryPolicy 配置形状、幂等文本补丁脚本（默认 dry-run）、应用 / 验证 / 回滚文档化人工步骤。
