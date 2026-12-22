# fenix-dsh-dashboard-bridge 插件安装与真机验收

`fenix-dsh-dashboard-bridge` 把 Fenix Dashboard（`127.0.0.1:8787`）集成进 dsh web：侧栏菜单 + 主面板 iframe + 同源反代（SSE 透传）。本文记录**人工安装步骤**与**真机验收清单**；这些动作发生在本仓库之外的运行环境（`/root/.dsh/profiles/web/`），不由实现 Agent 执行。

## 前置条件

- dsh 0.2.0-rc.2（唯一钉版；升级须按 README 兼容表同步重测）。
- 上游 Fenix Dashboard v3 可启动：Fenix Harness 仓库 `python3 bin/fenix_dashboard.py --serve`（默认 `127.0.0.1:8787`）。
- `fenix-dsh-dashboard-bridge/` 已构建：`cd fenix-dsh-dashboard-bridge && pnpm install && pnpm build`，产出 `lib/index.js` 与 `lib/client.js`。
- **非 loopback 主机名访问时**：加 `dsh-plugin-loopback-trust`（安装命令、bundles 注册、engines 匹配与明文 HTTP 安全注记见 `docs/help/cc-import-install.md` 的「dsh-plugin-loopback-trust 前置」小节；live 实例完整重启与 token 获取步骤亦在同文件「live 实例刷新人工步骤」）。仅 `127.0.0.1` 访问可跳过。
- **前置依赖（面板内容完整性）**：Fenix Harness 仓库 SPEC `add-dashboard-embed-mode`（dashboard 侧消费 `embed=1` / `apiBase=` 两参数）：
  - **已合并**：面板内页面完整可用（数据 API 走 `apiBase` 前缀，SSE 自动刷新正常）；
  - **未合并**：面板可打开、静态壳可加载，但页内 API 请求落在根路径与 dsh web 自身 `/api` 撞车而断（**属预期**，非本插件缺陷）；本插件其余验收项（侧栏条目、反代、502 降级）不受影响。

## 人工步骤（不由实现 Agent 执行）

1. **注册进 web profile 的 pnpm workspace**：在该 profile 目录下把本仓库的 `fenix-dsh-dashboard-bridge/` 链接为依赖（真机验证过的方式）：

   ```sh
   cd /root/.dsh/profiles/web/
   pnpm add link:<本仓库绝对路径>/fenix-dsh-dashboard-bridge
   ```

   （等效做法：把 `fenix-dsh-dashboard-bridge/` 目录复制/软链进 profile 的 pnpm workspace globs 覆盖的层级后 `pnpm install`。）
2. **加 loader 条目**：编辑该 profile 的 `cordis.patch.yml`。注意 dsh 的 patch 语义要求**容器键**：裸写 `- id:/name:` 列表项会被当作未知 target **静默跳过**（不报错、插件不装载）。必须写成 `- insert:` 列表（config 可整体省略，两键均有代码默认值）：

   ```yaml
   - insert:
       - id: fenix-dsh-dashboard-bridge
         name: fenix-dsh-dashboard-bridge
         # 可选覆盖：
         # config:
         #   upstream: http://127.0.0.1:8787
         #   prefix: /fenix-dashboard/
   ```

3. **重启**：`dsh web` 重启后打开 Web 界面（Host 半随主进程装载并注册 `/fenix-dashboard/` prefix 路由，Client 半 `lib/client.js` 由前端 ModuleLoader 注入）。

## 真机验收清单

前置：上游 dashboard 已启动（`curl -s http://127.0.0.1:8787/api/projects` 返回 JSON）。按顺序逐项确认（标注〔2026-10-14 实测〕的条目已在本机自动化验收通过；其余为人工口径）：

1. **侧栏 5 固定条目可见**：侧栏出现 概览/项目/设置/运维/帮助 5 个条目（线性图标 + 中文名），顺序位于 dsh web 既有条目之后。
2. **项目条目与上游一致**：侧栏项目条目（首字母徽标 + 项目名）与 `curl -s http://127.0.0.1:8787/api/projects | jq '.projects[].name'` 一致，且按名称排序。
3. **点击切换主面板且深链正确**：点击「项目」条目，主面板切换为 iframe，请求 src 为 `/fenix-dashboard/?embed=1&apiBase=/fenix-dashboard#/projects`；点各固定条目 hash 分别为 `#/overview` / `#/projects` / `#/settings` / `#/activities` / `#/help`；点项目条目深链为 `#/projects/<name>`。
4. **会话面板可回**：点击 dsh web 侧栏会话条目，可回到对话面板（conversation 保留键不受影响）。
5. **SSE 自动刷新在面板内工作**：概览/项目页数字在后台数据变化后自动滚动更新，无需手动刷新浏览器页面（embed/apiBase 已生效的前提下）。
6. **连续切换无退化**：在多个面板间连续来回切换 ≥10 轮后，SSE 自动刷新仍正常（面板重挂语义 + 客户端断开终止上游请求，上游连接数不随切换次数累积；可用 `ss -tan | grep 8787` 观察上游连接数回落）。
7. **静态资源经前缀可达**：面板能加载 `GET /fenix-dashboard/umi.<hash>.js` 等 hashed 静态资源（200，内容与直连上游一致）。
8. **POST 触发经反代一致**：面板内触发类操作（如回归/审查触发）经 `/fenix-dashboard/api/...` POST 与直连上游行为一致。
9. **上游停机 502 提示页**：停掉 dashboard 进程后刷新面板，浏览器收到 502 与含「Fenix Dashboard 未启动」字样的提示页；dsh web 其余功能（会话、设置）不受影响；dsh 日志出现含 upstream 地址与错误原因的错误日志。〔2026-10-14 实测：502 提示页与 dsh 其余功能不受影响已自动化验证（`/fenix-dashboard/api/*` 与 iframe 文档均 502，设置页 11 行 provider 照常渲染）；dsh 以 stdout 极简输出运行时未捕获到额外错误行，日志断言以实际部署的日志配置为准〕
10. **移除项目条目 ≤60s 消失**：从 dashboard 移除一个项目后，不操作页面的情况下 ≤60s（或窗口重新聚焦时）该条目与其主面板消失，侧栏无闪烁、控制台无未处理异常。
11. **无会话 cookie 可访问（无鉴权口径）**：未持有 dsh 会话 cookie 的客户端（能网络到达 dsh web）请求 `/fenix-dashboard/api/projects` 返回上游数据（不返回 401；用户定调 2026-10-14，信任边界 = frp 暴露面）。
12. **前缀外不接手**：dsh web 自身路径（`/api`、`/`、`/plugins/...`）行为与未安装本插件时一致。
13. **嵌入视图内集成验证 VNC 实况可出画**：在 dsh web 面板里打开一个进行中的集成验证轮，运行时间轴内嵌的 noVNC 能显示 Windows 桌面——其 WebSocket 经 `/fenix-dashboard/api/playgroup/viewer/websockify?endpoint=<轮次端点>` 升级（`101 Switching Protocols`）；端点名非法（如 `endpoint=..`）回 400 且不连上游。需 dashboard 侧同步（viewer 地址嵌入感知，2026-12-11 及之后的 dashboard 构建）。
14. **会话切换同步 URL**：点击侧栏会话行，地址栏变为 `#session=<sessionId>`（每次切换产生一条历史：浏览器后退回到上一个会话并同步标题）。〔2026-12-14 实测，dsh 0.2.2-rc.5〕
15. **面板切换同步 URL 且老链接兼容**：功能 tab 点「插件」→ `#panel=plugins`、「概览」→ `#panel=fenix-overview`；后退/前进在面板间往返并重挂 iframe。〔2026-12-14 实测〕
16. **面板内路由同步**：概览面板里点项目「dsh-plugins」→ 地址栏 ≤250ms 内变为 `#panel=fenix-overview&route=/projects/dsh-plugins`；再点某 SPEC 进入详情 → `&route=/projects/dsh-plugins/<spec>`；后退/前进在 iframe 联合历史上逐级回退且外层 URL 同步；期间 iframe 的 `src` 属性保持挂载时路由（不整页重载）。〔2026-12-14 实测〕
17. **刷新/分享深链直达**：裸开根地址仍落新会话（URL 变为 `#session=<空白会话>`）；带 `#session=<id>` 刷新停在该会话；`#panel=fenix-overview&route=/projects/dsh-plugins/<spec>` 冷加载直达 SPEC 详情；`#panel=fenix-project-<name>` 冷加载直达项目面板（面板晚注册时宽限轮询直达）；`#session=<不存在>` / `#session=<已归档>` 回落新会话且 URL 改写为真实落点、控制台一条 warn。〔2026-12-14 实测〕
18. **token 登录链保留深链**：无 cookie 浏览器打开 `/?token=<launchToken>#session=<id>` → 303 链后停在该会话。（密码登录表单通道不保留 hash，见 README「已知边界」。）〔2026-12-14 实测〕
19. **同面板重复点击不抖动**：在面板内页（URL 带 `&route=`）再点侧栏同一条目，URL 与 iframe 均无变化；切到别的面板再切回，路由重置为默认首页（URL 不带 `&route`）。〔2026-12-14 实测〕
20. **面板→会话→后退不卡死（面板内历史收编）**：概览里进项目→SPEC 详情（两次内页导航），点一个会话，连按后退：第一次回到面板（iframe 重挂在详情），第二次回到上一个会话/条目，不再出现「后退无反应」；前进往返正常；dashboard 详情页的「返回」（`history.back()`）仍回到 SPEC 列表而不离开面板；内页导航期间 `history.length`/顶层条目数不增长。〔2026-12-14 实测〕
21. **控制台零新增报错**：以上流程 console 无 `fenix-dsh-dashboard-bridge` 相关 error（仅深链失效路径的 warn 留痕）。〔2026-12-14 实测〕

## 卸载

1. 从 `cordis.patch.yml` 移除 loader 条目；
2. （可选）从 profile workspace 移除包目录并重跑 `pnpm install`；
3. 重启 dsh web——prefix 路由随插件卸载经 disposer 注销，侧栏条目与面板消失，dsh web 其余功能不受影响。
