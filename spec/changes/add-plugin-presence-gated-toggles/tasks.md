## Deliverables

```yaml
- path: fenix-dsh-pinned-tabs/client.js
  kind: modify
- path: fenix-dsh-pinned-tabs/tests/presence.test.mjs
  kind: new
- path: fenix-dsh-pinned-tabs/README.zh.md
  kind: modify
- path: fenix-dsh-sidebar-tabs/client.js
  kind: modify
- path: fenix-dsh-sidebar-tabs/tests/presence.test.mjs
  kind: new
- path: fenix-dsh-sidebar-tabs/README.zh.md
  kind: modify
- path: fenix-dsh-chat-polish/client.js
  kind: modify
- path: fenix-dsh-chat-polish/tests/client.test.mjs
  kind: modify
- path: fenix-dsh-chat-polish/README.zh.md
  kind: modify
```

> 实现前先读 `design.md` D1–D6 与两份 spec 全文。三插件均为零构建单文件 `client.js`（IIFE），协议片段**内联**、MUST NOT 新增共享模块或构建步；键名 `__fenixPluginPresence` 与事件名 `fenix-plugin-presence` 三处 MUST 逐字一致。MUST NOT 改各插件 `package.json`（engines 口径与脚本面不动）。

## 1. 协议接入：公告侧

- [ ] 1.1 fenix-dsh-pinned-tabs/client.js：内联协议片段（登记表 `(globalThis.__fenixPluginPresence ||= new Set())` 读写 + window `CustomEvent('fenix-plugin-presence', { detail: { name, loaded } })` 派发，全部 try/catch 零异常外溢）；订阅既有 `anchorStore`，`ok === true` 且舞台与 style 注入完成后公告 `loaded: true`，转失配时撤销；公告/撤销放在 `ctx.effect` 内随 dispose / HMR 换代收敛；失配零注入退出路径不公告
- [ ] 1.2 fenix-dsh-sidebar-tabs/client.js：同一协议片段；`apply` 内必需锚点全部命中并完成 tab 栏与 style 注入后公告一次，`ctx.effect` 清理函数中撤销；锚点失配零注入退出不公告
- [ ] 1.3 fenix-dsh-pinned-tabs/tests/presence.test.mjs（node:test 零依赖，`node --test tests/presence.test.mjs` 直跑）：源码钉——登记表键名与事件名常量串、公告位于注入完成之后、撤销位于 `ctx.effect` 清理/失配路径、失配退出路径无公告调用
- [ ] 1.4 fenix-dsh-sidebar-tabs/tests/presence.test.mjs（同形态）：源码钉——两常量串、公告位于必需锚点命中与注入之后、`ctx.effect` 清理中撤销、失配路径无公告

## 2. 消费侧：chat-polish 联动行显隐

- [ ] 2.1 fenix-dsh-chat-polish/client.js：FEATURES 第 7 / 8 行加 `requires`（`sidebar-tabs` → `fenix-dsh-sidebar-tabs`，`pinned-tabs-empty-bar` → `fenix-dsh-pinned-tabs`）；新增模块级纯函数 `isPluginLoaded(name)`（`globalThis.__fenixPluginPresence?.has(name) === true`，非 Set / 不可调用一律 `false` 不抛）与 `visibleFeatures(FEATURES, isLoaded)` 过滤；`PolishSection` 渲染前过滤，末行样式按过滤后列表判定；新增 `usePluginPresenceVersion()`（镜像既有 `useAuthSlotVersion()`：监听 `fenix-plugin-presence` 递增版本号强制重渲染，监听器可释放）；`FEATURES` 常量与 `FEATURE_IDS` 保持完整，隐藏行不清值不写 store
- [ ] 2.2 fenix-dsh-chat-polish/tests/client.test.mjs：直测 `isPluginLoaded`（登记表桩：含 / 不含 / `undefined` / 非 Set 三态）与 `visibleFeatures`（两行在场 / 仅一行在场 / 均不在场 / 无 requires 行恒通过）；源码钉——两行 `requires` 值、`PolishSection` 内过滤点与 `usePluginPresenceVersion()` 订阅点、事件名与键名常量串；既有用例零回归

## 3. README 跨插件联动契约同步

- [ ] 3.1 fenix-dsh-chat-polish/README.zh.md「跨插件联动契约」节：补「联动行按目标插件在场显隐」——判据（client 半已加载而非已安装）、协议常量、隐藏行保值、旧版目标插件配新版本插件时行隐藏的兼容说明；功能行表格第 7 / 8 行注明「目标插件不在场时隐藏」
- [ ] 3.2 fenix-dsh-pinned-tabs/README.zh.md 与 fenix-dsh-sidebar-tabs/README.zh.md：各补「在场公告」小节（公告/撤销时机、协议常量、对 chat-polish 无反向依赖）

## 4. 回归验证

- [ ] 4.1 三插件测试直跑全绿：`node --test fenix-dsh-chat-polish/tests/client.test.mjs`、`node --test fenix-dsh-pinned-tabs/tests/presence.test.mjs`、`node --test fenix-dsh-sidebar-tabs/tests/presence.test.mjs`；三份 client.js 各做一次 `node --check` 语法校验
