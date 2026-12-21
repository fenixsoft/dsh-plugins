# provider-import
> 最后更新：2026-12-21 19:54 UTC+8

provider 接入与治理能力域：把外部载体（cc-switch）托管的 provider 清单安全导入 dsh web（候选扫描、映射规则、官方路径写入与只加不删的幂等语义），以及为 provider 路由配置重试策略（幂等补丁脚本、dry-run 校验、应用与回滚文档化）。

## 能力页

| 能力页 | 简介 | 更新时间 |
| --- | --- | --- |
| [cc-import](cc-import.md) | Models 页「从 Claude Code 导入」：cc-switch 扫描、映射、官方路径写入、只加不删幂等、真机激活与隔离 profile 验收 | 2026-11-16 14:16 |
| [provider-retry-policy](provider-retry-policy.md) | bigmodel-cn 路由无限重试策略：retryPolicy mode=always + 退避 5s 起步 10 分钟封顶、幂等文本补丁脚本（默认 dry-run、保键序注释、异常零写入）、应用 / 验证 / 回滚走人工步骤并文档化 | 2026-12-21 19:54 |
