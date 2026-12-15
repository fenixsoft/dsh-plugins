# Tasks: fix-pinned-tabs-popup-and-session-race（修复固定页签弹层可点性与会话打开竞争）

> 基线：主树 `fenix-dsh-pinned-tabs/`（add-pinned-tabs-bar 已合入，29/33 通过态）。全部任务在隔离 worktree 内由实现 Agent 独立完成；真机验证只碰隔离 profile，不触碰 live（127.0.0.1:3080）。

## Deliverables

```yaml
- path: fenix-dsh-pinned-tabs/client.js
  kind: modify
- path: fenix-dsh-pinned-tabs/README.zh.md
  kind: modify
```

## 1. 复现与根因实证

- [x] 1.1 搭建隔离验证 profile（临时 `DSH_HOME` + 独立端口、`pnpm add link:` 链接本分支、`cordis.patch.yml` 以 `- insert:` 注册、复刻 live 关键面含 `dsh-plugin-loopback-trust` 与 `--trusted-host`），用 playwright-cli 复现三项目标缺陷并按 design D1 采样定根因：① 页签右键菜单项「关闭右侧全部」与 ② ▾ 列表项「插件」——对条目连续采样 `getBoundingClientRect` 判几何是否持续变化、记录打开到关闭的事件时序判是否被 document 级「点击外部关闭」或官方 context-menu 全局关闭误关、`elementFromPoint` 判是否被舞台 / `shell.bottom` 兄弟层遮挡；③ 拖拽会话行到页签栏后捕获顶层与 iframe 控制台的 `Sidebar Session opening failed … Session reference … is released`，复现官方行 drop 打开与嵌入实例 `openSession` 的竞争时序（条件轮询，禁固定 sleep）；根因结论写入 `README.zh.md`「已知问题与修复记录」小节

## 2. 修复实现

- [x] 2.1 `client.js` 弹层可点性修复（按 1.1 实证根因对症处理，并统一满足 design D2 纪律）：弹层打开动画只允许一次性 ≤150ms 透明度过渡、无循环动画；「点击外部关闭」监听跳过打开该弹层的同一事件（打开事件 `stopPropagation` 或事件标识去重），不因官方 context-menu 系统的全局关闭逻辑误关；弹层 `z-index` 高于舞台与 `shell.bottom` 行且不被裁剪层叠上下文包裹；菜单项集合与语义不变
- [x] 2.2 `client.js` 拖放落点语义不外溢（design D3）：优先路径 A——页签栏 `drop` 处理 `preventDefault` + `stopPropagation`，并在 document 捕获阶段拦截官方行 drop 处理对「落点为页签栏内」的打开语义（`Element.contains` 严格判定落点，树内 drop 不进入拦截分支，官方重排不受影响）；若实证官方打开语义无法干净拦截则走路径 B——嵌入实例 `openSession` 延迟到顶层当前会话引用稳定（监听官方目录 `retainedBy.mainView` 或条件轮询等待引用非 released）后执行；两条路径均不改官方会话树 DOM 与拖拽实现；修复后顶层与 iframe 控制台零 `Session reference … is released` 错误
- [x] 2.3 `README.zh.md` 新增「主题跟随验收」小节（design D4）：写明可执行路径——在页签栏可见态（有页签）或空态提示行下，经官方主题入口或 `body[data-ds-dark-theme]` 属性探针切换亮暗，断言页签栏计算样式（背景 / 文字 / 边框）等于官方 token 对应取值；并注明有活动页签时主面板按 SPEC 隐藏、不得以主面板内设置页为验收前提

## 3. 静态验证

- [x] 3.1 `node --check` 通过 `client.js`；`git grep` 确认改动无字面色值、无 reparent 官方节点、无 `document.body.appendChild`、拖放拦截仅限落点在页签栏内（`Element.contains` 判定在位）

## 4. 真机隔离验证（plugin-rollout 口径）

- [x] 4.1 在 1.1 的隔离 profile 上走查 `specs/pinned-tabs` delta 新增 4 个 Scenario（复用原场景 ID：`ptb-tab-contextmenu-close-others-right`、`ptb-overflow-shrink-and-dropdown`、`ptb-drag-session-row-to-bar`、`ptb-dark-theme-follow`，按 delta 的 WHEN/THEN 重建步骤）：弹层条目打开后 1s 内几何稳定且真实指针点击命中、菜单不无故自关；拖拽固定零会话打开错误且官方树顺序不变、无额外会话被置为当前；主题切换后页签栏计算样式等于官方 token 深 / 浅取值；回归：原 29 个通过场景中抽验核心 10 条（固定三入口 / 切换常驻 / 关闭销毁 / 邻位规则 / 共存分流 / 空态 / 刷新恢复），并确认官方会话行右键菜单与树内拖拽重排不受 2.2 拦截影响、与 fenix-dsh-sidebar-tabs / fenix-dsh-sidebar-menu-order 共装无回归；断言一律真实运行时实测值 + 条件轮询；收尾清理临时状态（浏览器会话、隔离进程按 `ss` 取 pid `kill`，不用 `pkill -f dsh`）
- [x] 4.2 依据走查实测回填 `README.zh.md`：根因实证结论、修复路径（A/B）与依据、4 个场景的实测记录与日期；清理隔离 profile 残留
