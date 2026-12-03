# Proposal: add-float-maximize-and-session-resume

## Why

dsh web 的浮窗体验与长时会话韧性存在两个真实痛点：文件右键「在悬浮窗打开」打开的浮窗右上角只有侧边栏与关闭两个按钮，调整大小只能拖拽边缘，大屏上无法一键铺满；同时 dsh 会话会因两类原因自动中断——模型 provider 返回 429（超出调用频率，默认 normal 策略 5 次重试约 30 秒内耗尽，过夜任务因此整夜空转，实例：session-82909fa1-460b-48a7-8811-232a3413e363）与 dsh 进程重启（开发插件调试期间所有进行中的会话重启后全部停摆，需逐个手动继续）。两者都直接浪费用户的挂机时间。

## What Changes

- 新增客户端插件 `fenix-dsh-float-maximize`：为右侧栏浮窗标题栏注入最大化按钮（位于侧边栏、关闭按钮左侧，样式与二者一致）；点击后浮窗铺满视口并替换为还原按钮；再次点击还原到最大化前的矩形；同一时刻至多一个浮窗处于最大化；视口尺寸变化时最大化浮窗跟随铺满；浮窗被收回/关闭时清理还原矩形。
- 新增仓库脚本 `scripts/patch-retry-policy.py`（幂等、默认 dry-run）+ 文档 `docs/help/provider-retry-policy.md`：为 live profile（`/root/.dsh/profiles/web/cordis.patch.yml`）中 `llm-pi-ai` 路由的 `bigmodel-cn` provider 写入 `retryPolicy: { mode: always, backoff: { initialDelayMs, maxDelayMs, jitterRatio } }`，将 dsh-llm 对该路由的模型请求失败重试从「normal 5 次约 30 秒耗尽」改为「无限重试、退避 5s 起步指数升级、10 分钟封顶、10% 抖动」，429/限流类失败不再终止回合。实际应用与 dsh web 重启为人工步骤（文档化）。
- 新增宿主插件 `fenix-dsh-session-resume`：dsh 启动并稳定后扫描各工作区的会话事件日志，识别重启前「正在进行」的会话（回合被中断：日志末尾无干净 turn/end；或回合以可继续失败结束；或有未消费的排队消息），按间隔逐个自动发送一条固定模板短文本的非空合成续接消息（经注入的 `agents` 服务走控制器同款消息准入通道，来源记为 user，不重放用户原始消息文本）恢复回合；每个会话每次 dsh 启动至多自动恢复一次，可经配置整体关闭。

## Capabilities

### New Capabilities

- `add-float-maximize-button`: 浮窗标题栏最大化/还原按钮——注入位置、样式一致性、最大化/还原切换、单实例互斥、视口跟随、清理时机（specs/add-float-maximize-button/spec.md）。
- `add-provider-unbounded-retry`: provider 路由 429 无限重试策略——retryPolicy 配置形状、幂等补丁脚本、dry-run 校验、应用文档（specs/add-provider-unbounded-retry/spec.md）。
- `add-session-auto-resume`: dsh 重启后会话自动恢复——中断会话识别规则、恢复触发与节奏、单次恢复上限、关闭开关（specs/add-session-auto-resume/spec.md）。

### Modified Capabilities

（无——三个能力均为新增；`spec/changes/` 与 `spec/archive/` 下既无浮窗定制、无 provider 重试策略、也无会话恢复相关能力。）

## Impact

- 新增三个插件目录：`fenix-dsh-float-maximize/`（纯客户端）、`fenix-dsh-session-resume/`（纯宿主）；仓库脚本 `scripts/patch-retry-policy.py` 与文档 `docs/help/provider-retry-policy.md`。
- 部署面：两个插件按既有惯例 symlink 进 live profile 并在 cordis.patch.yml 增加 insert 条目；retryPolicy 是对 live profile 既有 llm-pi-ai 条目的配置修改，需重启 dsh web 生效——重启动作与 insert 条目登记均为人工步骤，写入安装文档。
- 运行面：浮窗插件只做 DOM 缝注入 + 调用 dockkit 既有 store 动作，不改宿主包；session-resume 只读会话持久化日志并复用会话控制器既有 prompt 通道，不改动 dsh 自身代码；429 无限重试只作用于 bigmodel-cn 路由，不改变其它 provider 行为。
- 风险：无限重试在 provider 长时间限流时会持续消耗重试预算（有 10 分钟退避封顶，不产生高频请求）；自动恢复只发一次固定模板短文本合成消息（非空、不重放用户原始消息内容；该消息以普通用户消息形态进入会话记录）。
