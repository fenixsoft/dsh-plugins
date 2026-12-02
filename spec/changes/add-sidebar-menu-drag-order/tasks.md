# Tasks: add-sidebar-menu-drag-order（侧栏功能菜单拖动排序）

## Deliverables

```yaml
- path: fenix-dsh-sidebar-menu-order/package.json
  kind: new
- path: fenix-dsh-sidebar-menu-order/index.js
  kind: new
- path: fenix-dsh-sidebar-menu-order/client.js
  kind: new
- path: fenix-dsh-sidebar-menu-order/cordis.patch.yml
  kind: new
- path: fenix-dsh-sidebar-menu-order/README.zh.md
  kind: new
```

## 1. 插件包与拖动排序核心

- [x] 1.1 落位插件包骨架：`package.json`（`exports` 三入口、`engines.dsh` 钉 0.2.x、`dsh.bundle.patch` 指向 cordis.patch.yml、`dsh.client.platform=web`，对齐 fenix-dsh-sidebar-tabs 形态）、`cordis.patch.yml` 仅 insert 注册、`index.js` 空 `apply()`
- [x] 1.2 `client.js` 锚点发现与实证：对当前安装版 dsh bundle（`/usr/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-client-ui-*/lib/client.js`）核对全局导航容器（`nav[class*="panelList"]`）、面板入口行（`[class*="panelEntry"]`）、「更多」行（`[class*="moreAnchor"]` / `button[aria-haspopup="menu"]`）与指示线配色的 CSS-modules 键名映射与官方 token，钉死选择器签名并记录到 README（升级重钉指引）
- [x] 1.3 `client.js` 拖动排序交互：行元素补挂 `draggable` + nav 容器原生事件委托（dragstart/dragover/drop/dragend）、上/下半判定 before/after 插入指示线（颜色引用官方 token、暗浅主题自适应）、「更多」行不可拖不可落、拖动释放不触发面板打开；drop 时按面板 id 对当前实存行落位，找不到目标行即放弃本次落位
- [x] 1.4 `client.js` 视觉重排与持久化：落位后仅更新行内联 CSS `order`（零 reparent）；localStorage 键 `fenix-dsh-sidebar-menu-order.order`（面板 id JSON 有序数组，不含「更多」）；键缺失/损坏/非数组回官方序不抛错、存储不可用降级会话内记忆；未收录 id 按官方相对顺序追加在已收录项之后
- [x] 1.5 `client.js` 状态自愈：MutationObserver 监听 nav 子树 childList（microtask 去抖），官方重渲染后重贴 draggable/order、nav 重建则重发现锚点重挂监听；pin/unpin 后行集变化的顺序收敛
- [x] 1.6 失配零注入回退：任一必需锚点未命中零注入零异常（不贴 order、不补属性、不挂监听、不写存储），warn 含失配锚点名且按锚点名限流、命中恢复复位、侧栏未挂载 15s 静默宽限、健康启动零告警
- [x] 1.7 `README.zh.md`：机制（锚点/拖动/重排/持久化/自愈/回退）、签名字证快照、失配演练与重钉步骤、真机验收口径（plugin-rollout 能力页引用）

## 2. 静态验证

- [x] 2.1 `node --check` 通过 index.js 与 client.js；package.json/cordis.patch.yml 可被 JSON/YAML 解析器解析
- [x] 2.2 交付物齐平自查：5 个文件全部落位、无多余产物，README 验收小节含 plugin-rollout 口径引用

## 3. 真机隔离验证（隔离 profile，全 Scenario 走查）

- [x] 3.1 搭建隔离验证 profile（临时 `DSH_HOME` + 独立端口、`pnpm add link:` 链接本分支 `fenix-dsh-sidebar-menu-order`、`cordis.patch.yml` 以 `- insert:` 注册、复刻 live 关键面含 `dsh-plugin-loopback-trust` 与 `--trusted-host` 参数），启动 `dsh web` 并经 playwright-cli 走查 specs/sidebar-menu-order 全部 Scenario：拖动入口行到上/下半（指示线出现、落位正确、不触发面板打开）、「更多」恒末位不可拖不可落、刷新后顺序保持、损坏记忆回官方序且下次拖动覆写、存储禁用降级会话内、官方重渲染（新建/删除会话、pin/unpin）后顺序与拖动能力保持、点击/Tooltip/unpin/Account/新会话按钮行为不变、收起窄轨拖动与展开恢复、锚点失配演练（改写锚点键为零注入零样式零存储写入零异常且 warn 含失配锚点名只报一次）；断言一律真实运行时实测值 + 条件轮询（禁固定 sleep）；共装回归：与 `fenix-dsh-sidebar-tabs`（功能/工作区 tab 往返切换后拖动正常、记忆一致）、`fenix-dsh-settings-dock`、`fenix-dsh-session-advanced-search` 同时启用互不破坏；收尾清理临时状态（浏览器会话、隔离进程按 `ss` 取 pid `kill` 不用 `pkill -f dsh`）
- [x] 3.2 依据走查实测回填 `README.zh.md`：签名字证快照更新为实锚命中记录（版本+锚点签名+验证日期）、失配演练结果与重钉步骤有效性确认，文档声明与任务 3.1 实测行为一致
