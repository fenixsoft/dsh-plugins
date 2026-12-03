# 浮窗最大化与会话自动恢复——安装与验证

两个 dsh 插件（`fenix-dsh-float-maximize` 纯客户端、`fenix-dsh-session-resume` 纯宿主）+ bigmodel-cn 路由 429 无限重试策略的人工安装步骤、合并后验证清单与回滚步骤。三件事互不依赖，但重启一次性生效。

## 前置

- 仓库已合并到主树 `/root/dsh-plugins`；
- dsh web 0.2.0-rc.2 在跑（live 实例 `127.0.0.1:3080`）。

## 安装（人工步骤）

### 1. 构建与自测（宿主插件需要；客户端插件无构建）

```bash
cd /root/dsh-plugins/fenix-dsh-session-resume && pnpm install && pnpm build && pnpm typecheck && pnpm test
node /root/dsh-plugins/fenix-dsh-float-maximize/tests/maximize-logic.test.mjs
python3 /root/dsh-plugins/scripts/tests/test_patch_retry_policy.py
```

全绿后再进下一步。

### 2. web profile 增依赖（link: 形态装载本地插件）

```bash
# 在 dsh web 的 profile 配置（/root/.dsh/profiles/web/package.json dependencies）追加：
#   "fenix-dsh-float-maximize": "link:/root/dsh-plugins/fenix-dsh-float-maximize"
#   "fenix-dsh-session-resume": "link:/root/dsh-plugins/fenix-dsh-session-resume"
```

### 3. loader 清单登记（cordis.patch.yml insert 条目）

把两个插件并入 `/root/.dsh/profiles/web/cordis.patch.yml` 既有的 `- insert:` 列表（与 cc-import 等条目并列）。

**⚠️ 必须用 insert 列表形式**：裸 `- id:/name:` 是对既有条目的覆盖补丁，目标不存在时被 dsh **静默跳过**（dsh-app-boot patchStructure：「Unknown targets … are warned and skipped」）——插件 host 半不装载、client 半不出现在 `/plugins/` 组合 bundle。

```yaml
- insert:
    # ……既有条目……
    - id: fenix-dsh-float-maximize
      name: fenix-dsh-float-maximize
    - id: fenix-dsh-session-resume
      name: fenix-dsh-session-resume
      config:
        enabled: true
        settleDelayMs: 15000
        staggerMs: 30000
```

（会话恢复插件的缺省配置即上面 config 块；可按需调整后再重启。）

### 4. 429 无限重试策略（先 dry-run 后 apply）

```bash
python3 /root/dsh-plugins/scripts/patch-retry-policy.py             # dry-run：打印 diff，不写盘
python3 /root/dsh-plugins/scripts/patch-retry-policy.py --apply     # 写盘（幂等；写盘前后均校验 YAML）
```

机制细节、验证与回滚见 `docs/help/provider-retry-policy.md`。

### 5. 重启 dsh web（**人工步骤，请择时执行**）

```bash
systemctl restart dsh-web
```

**⚠️ 重启会中断当时在跑的所有会话**（进程终止）——请确认没有挂机任务后再执行。重启后中断的会话正是 `fenix-dsh-session-resume` 要自动续接的对象（15 秒稳定延迟后扫描，30 秒错峰逐个恢复）。重启会轮换访问 token，从启动日志获取：`grep -oP 'token=\S+' /var/log/dsh-web.log | tail -1`。

> 注：首次登记（第 2、3 步）必须重启；此后仅改 float-maximize 的 client.js 属纯客户端改动，浏览器强刷即生效，无需重启（live 的 node_modules symlink 直指主树，组合 bundle 按请求现读）。

## 合并后验证清单

**浮窗最大化**（浏览器，打开文件右键「在悬浮窗打开」的浮窗）：

- [ ] 装载核实：组合 bundle `plugins/??…client.js…&rev=` 的 href 含 `fenix-dsh-float-maximize/client.js`；
- [ ] 三按钮：标题栏右上角从左到右为最大化、侧边栏、关闭，样式一致；
- [ ] 最大化/还原：点击铺满视口、按钮换还原形态；还原回到原矩形；
- [ ] 双浮窗互斥：A 最大化后点 B，A 还原、B 铺满；
- [ ] 缩放窗口跟随：最大化态改变视口，浮窗始终铺满；还原仍回最初矩形；
- [ ] 刷新保持：最大化态刷新页面，浮窗以铺满矩形恢复且显示还原按钮；
- [ ] 收回清理：点「侧边栏」收回后，`localStorage` 无 `dsh.float-maximize.v1.<sessionId>` 残留键（或该 pane 条目已清除）。

**会话自动恢复**（日志 + 真机会话）：

- [ ] 重启前开 1–2 个跑到一半的会话（或一个 turn 以 RATE_LIMIT 失败收尾的会话）；
- [ ] 重启后 ≥15 秒，日志出现逐会话判定记录（`session-resume: 会话 <id> 判定=resume 判据=…` / `判定=skip 原因=…`）；
- [ ] 待恢复会话按活跃序每 30 秒一个收到「继续」合成消息（`恢复发送=sent`），会话回合重新拉起；会话记录中新增一条来源 user 的固定模板消息，用户原文无重复；
- [ ] 干净空闲/已归档/挂审批门的会话被排除（skip 日志带原因）；
- [ ] `enabled: false` 重启：仅一条停用日志，零扫描零发送。

**429 重试策略**：

- [ ] 会话日志 `llm/retry` 事件 `mode` 字段为 `always`；
- [ ] （可选压测）持续 429 场景下回合不再以 RATE_LIMIT 终止，重试间隔升级至 10 分钟封顶。

## 回滚

1. cordis.patch.yml 的 `- insert:` 列表中删除两行条目；
2. `git -C /root/dsh-plugins` 无需动（插件在主树无害）；若要彻底移除，删除 profile package.json 中的两条 `link:` 依赖与 `node_modules` 内对应 symlink；
3. 删除 `/root/.dsh/profiles/web/cordis.patch.yml` 中 `bigmodel-cn` 下的 `retryPolicy` 键（或恢复写盘前备份）；
4. `systemctl restart dsh-web`。
   浏览器 localStorage 的 `dsh.float-maximize.v1.*` 残留键无害，可手动清除。
