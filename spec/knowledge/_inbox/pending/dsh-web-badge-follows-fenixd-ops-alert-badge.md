# dsh web 运维徽标与 Fenix Harness dashboard 徽标的跨仓口径耦合

## 现象与根因

2026-12-04 Fenix Harness 仓运维菜单徽标口径原地改定（badge = 处置链人工队列数，数据源 `GET /api/chain/count`，见 Fenix Harness 仓 `spec/knowledge/domains/admin-ops/ops-alert-badge.md` rev=4）后，dsh web 侧运维菜单徽标仍显示旧口径数字：`fenix-dsh-dashboard-bridge` 插件 client 半有一份**独立第二实现**（`src/client/alertCount.ts`，add-dsh-ops-alert-badge 立项），自拉全量 `GET <prefix>api/alerts` 客户端数 choices 非空 = 全裁决面计数。同一徽标语义两仓两实现，Fenix Harness 侧口径变更时 dsh 侧不会自动跟随。

## 已做的跟随修复

`fetchAlertCount`→`fetchChainCount`（GET `<prefix>api/chain/count` 直取 `{"count": n}`）、`parseAlertCount`→`parseChainCount`（count 非负整数校验，形状漂移按零）；store/同步循环（60s+focus、失败保留旧值）不变。顺带消除每客户端每 60s 重拉全量告警列表（原 235KB 级）的形态。

## 值得沉淀的契约（future SPEC / review 检查点）

- **跨仓徽标口径耦合**：dsh web 徽标口径以 Fenix Harness 仓 `ops-alert-badge.md` 知识页为唯一真相源；Fenix Harness 侧改口径 MUST 同步改 `fenix-dsh-dashboard-bridge/src/client/alertCount.ts`（唯一耦合点），review 时两侧数字一致性是显式检查项。
- **免重启热更路径**（dsh-plugin-rollout.md 已载）：纯 client.js 内容改动，主树重建 `lib/` 后组合 bundle 按请求现读，用户刷新页面即生效；验证姿势 = 带 token 登录抓 index.html 取组合 href（手工拼短列表会 404，rev 与精确模块列表绑定）。
