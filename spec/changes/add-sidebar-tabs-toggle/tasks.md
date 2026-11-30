# Tasks: add-sidebar-tabs-toggle（侧栏功能/工作区切换总开关）

## Deliverables

```yaml
- path: fenix-dsh-chat-polish/package.json
  kind: modify
- path: fenix-dsh-chat-polish/client.js
  kind: modify
- path: fenix-dsh-chat-polish/tests/client.test.mjs
  kind: modify
- path: fenix-dsh-chat-polish/README.zh.md
  kind: modify
- path: fenix-dsh-sidebar-tabs/package.json
  kind: modify
- path: fenix-dsh-sidebar-tabs/client.js
  kind: modify
- path: fenix-dsh-sidebar-tabs/README.zh.md
  kind: modify
```

## 1. chat-polish：开关行与联动发布端

- [x] 1.1 `fenix-dsh-chat-polish/client.js`：`FEATURES` 清单（client.js:1378-1385）末尾追加 `{ id: 'sidebar-tabs', labelKey: 'features.sidebar-tabs.label', descKey: 'features.sidebar-tabs.desc' }`；`uiText` 词条区（client.js:520-533）增补双语 label/desc（zh 名称「侧栏功能/工作区切换」，desc 说明开启=侧栏顶部「功能/工作区」双 tab 分段控件、关闭=恢复官方默认布局工作区在菜单下方；en 对应），行随既有行渲染与开关控件复用（行 onChange 直连 toggleStore.set，client.js:1587）；`FEATURE_IDS` 白名单（client.js:349）增补 `sidebar-tabs`——`set()` 未知 featureId 早退守卫（client.js:477）与 `readOverrides`/`snapshot` 循环基准（client.js:400/429）使白名单增补成为硬前提，缺则点击 no-op、持久化值刷新即丢；此为 store 唯一改动（派发与持久化机制不变）
- [x] 1.2 `fenix-dsh-chat-polish/client.js`：toggleStore 对 `sidebar-tabs` 项变更向 `window` 同步派发 `CustomEvent('fenix-sidebar-tabs:enabled', { detail: { enabled: <bool> } })`（事件名以模块常量承载、注释指认 sidebar-tabs 侧同名常量；派发在持久化落盘之后；其余 6 个 featureId 变更不派发）
- [x] 1.3 `fenix-dsh-chat-polish/package.json` 版本 0.4.0 → 0.5.0；`fenix-dsh-chat-polish/tests/client.test.mjs` 增补：第 7 行渲染于 dsh-ui 组既有 6 行之后、双语词条命中、开关点击写 store 只记关闭项、派发事件名与 `detail.enabled` 断言、既有行数钉死断言 6 → 7 同步更新（client.test.mjs:528/589/766）、既有 6 行/快捷登录组注册契约回归不变；`node --test fenix-dsh-chat-polish/tests/` 全绿
- [x] 1.4 `fenix-dsh-chat-polish/README.zh.md`：功能开关表补 `sidebar-tabs` 行（跨插件语义注明），新增「跨插件联动契约」小节（键 `fenix-chat-polish.toggles` featureId `sidebar-tabs`、事件 `fenix-sidebar-tabs:enabled`、detail 形态、缺省开启口径）

## 2. sidebar-tabs：启用门控与可逆挂载/卸载

- [x] 2.1 `fenix-dsh-sidebar-tabs/client.js` 新增门控读取：`localStorage.getItem('fenix-chat-polish.toggles')` → JSON.parse → `sidebar-tabs === false` 判禁用（严格 `=== false`）；键缺失/非对象/无该键/非布尔/读抛异常一律视为启用；全路径 try/catch 无异常冒泡
- [x] 2.2 `fenix-dsh-sidebar-tabs/client.js` 装配路径重构：现有 IIFE 顶层「锚点发现 → 注入 style/tab 栏 → 观察器/语言跟随启动」提为可重入 `activate()`（冷启动启用态与运行期启用事件共用同一路径，失配回退、15s 宽限、锚点限流语义逐字不变）；门控禁用时不走 activate，仅装配 `window.addEventListener('fenix-sidebar-tabs:enabled', handler)` 轻常驻监听（事件名模块常量、注释与 chat-polish 侧互指）；`activate()` 入口复位装配瞬态 `missingColSince`/`lastGood`（design D3：否则宽限期内收到禁用事件后再激活，以陈旧时间戳跳过 15s 宽限直接消耗失配限流，违反 client.js:487-496 不变量）
- [x] 2.3 `fenix-dsh-sidebar-tabs/client.js` 新增 `deactivate()`：与宿主 dispose（client.js:583）同源 teardown（tree/root observer disconnect、grace/locale 定时器清理、`teardownDom()`、styleTag 摘除），保证两容器内联 display 与 footArea `margin-top` 清空、不置永久 disposed、不移除联动监听；宿主 `dispose()` 在既有全清之上额外摘除联动监听器
- [x] 2.4 `fenix-dsh-sidebar-tabs/client.js` 事件处理：`detail.enabled === true` 且当前未挂载 → `activate()`（锚点失配走既有零注入回退）；`=== false` 且已挂载 → `deactivate()`；同态重复事件幂等忽略；handler 内 try/catch 不抛未处理异常
- [x] 2.5 `fenix-dsh-sidebar-tabs/package.json` 版本 0.1.0 → 0.2.0；`node --check` 通过 client.js

## 3. 静态验证与文档

- [x] 3.1 `node --check` 两插件全部改动 JS；`node --test fenix-dsh-chat-polish/tests/` 全绿；跨插件契约字面一致性静态断言（单测或脚本核对两源文件内事件名字面量与 localStorage 键名一致）
- [x] 3.2 `fenix-dsh-sidebar-tabs/README.zh.md`：新增「设置总开关」段（门控读取与容错缺省表、禁用态零加载清单、即时挂载/卸载语义、与 chat-polish 的契约键与事件名），签名字证快照核对不变；两 README 声明与实测行为一致口径预检

## 4. 真机隔离验证（隔离 profile，全 Scenario 走查 + 共装回归）

- [x] 4.1 搭建隔离验证 profile（临时 `DSH_HOME` + 独立端口、`pnpm add link:` 链接本分支两插件、复刻 live 关键面含 `dsh-plugin-loopback-trust` 与 `--trusted-host` 参数），经 playwright-cli 走查 specs/sidebar-tabs（本 delta）全部 Scenario：缺省启用与 0.1.0 行为一致；设置分区第 7 行渲染与既有 6 行/快捷登录组不受影响；开→关即时卸载（tab 栏与 style 消失、工作区在菜单下方、内联 display/margin 清空、console 无 warn/error、`fenix-dsh-sidebar-tabs.tab` 不新增写入）；关→开即时重挂载（记忆 tab 恢复/缺省工作区）；关→开→关往复零残留（style 标签数、observer 数、内联样式逐项断言）；禁用态刷新零加载（DOM 无插件痕迹、无观察器）；持久化跨刷新保持；`fenix-chat-polish.toggles` 损坏 JSON/非对象容错按启用；sidebar-tabs 停用时开关行死开关降级无报错；宿主 dispose 全清含联动监听摘除；断言一律真实运行时实测值 + 条件轮询（禁固定 sleep）；收尾清理临时状态（浏览器会话、隔离进程按 `ss` 取 pid `kill` 不用 `pkill -f dsh`）（宿主 dispose 子项收口口径：2026-11-30 官方管理页实证本版 dsh 停用=配置持久化、进程重启生效，mid-session 不触发 client dispose——以 teardown 同源的运行期卸载零残留实测 + 宿主停用零加载实测 + 管理页停用语义实证三路收口，证据 .fenix/verify-evidence/add-sidebar-tabs-toggle/walkthrough-evidence-log.json dispose_note）
- [x] 4.2 共装回归：`fenix-dsh-settings-dock`、`fenix-dsh-session-advanced-search` 与本两插件新版同 profile 启用——dock 停靠、高级搜索入口、既有 6 开关（whitespace/page-fill/composer-width/markdown/history-nav/settings-embed）、快捷登录组（若 profile 含 auth）在开关往复前后互不破坏；走查实测回填两 README（门控/契约段与实测一致）
