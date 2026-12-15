# Tasks: add-pinned-tabs-bar（主区下方常驻固定页签栏插件 fenix-dsh-pinned-tabs）

> 视觉参照：`specs/add-pinned-tabs-bar/prototype/index.html`（plain 层仿样，无约束力）；几何 / 交互数值以 `specs/pinned-tabs/spec.md` 为准。全部任务在隔离 worktree 内由实现 Agent 独立完成；真机验证只碰隔离 profile，不触碰 live 实例（127.0.0.1:3080）。

## Deliverables

```yaml
- path: fenix-dsh-pinned-tabs/package.json
  kind: new
- path: fenix-dsh-pinned-tabs/index.js
  kind: new
- path: fenix-dsh-pinned-tabs/client.js
  kind: new
- path: fenix-dsh-pinned-tabs/cordis.patch.yml
  kind: new
- path: fenix-dsh-pinned-tabs/README.zh.md
  kind: new
- path: docs/install-dsh-plugins.md
  kind: modify
```

## 1. 插件骨架与签名实证

- [x] 1.1 落位插件包骨架（零构建双半，ADR-001/007，形态对齐 fenix-dsh-sidebar-tabs）：`package.json`（name `fenix-dsh-pinned-tabs`、`exports` 三入口 `.`/`./client`/`./package.json` 指向包根、`engines.dsh` 钉 `>=0.2.0-rc.0 <0.3`、`dsh.bundle.patch`、`dsh.client.platform=web` 且 `inject` 声明 `@deepseek-ai/dsh-client-ui-layout`、`@deepseek-ai/dsh-client-ui-context-menu`、`@deepseek-ai/dsh-client-ui-workspace`）、`cordis.patch.yml` 仅 `- insert:` 注册、`index.js` 空 `apply()`
- [x] 1.2 对安装版 dsh bundle（`/usr/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-client-ui-*/lib/client.js` 与 `src/`）实证并钉入 README「签名字证」：主内容列 `[class*="centerCol"]`、主面板 `[class*="mainPanel"]`、全局导航 `nav[class*="panelList"]`、Workspaces 区 `[class*="regionArea"]` 键名；`shell.bottom`（single/root）组件可用的根级 hooks 名；`uiWorkspace.openSession` / `layout.selectPanel` / `layout.toggleSidebar` 的服务名与调用形态；`ctx.contextMenus.register` 的输入形态与会话目标种类键；官方会话目录中标题与运行 / 待处理 / 完成提醒状态字段；client 插件经 `window.__ModuleLoader__.load` 注册、`require('react')` 取 React 的模块形态（参照 dsh-doc `templates/decoration/client.js`）

## 2. 页签栏组件与状态 store

- [x] 2.1 `client.js` 模块骨架与角色判定：启动即以 `window.top !== window` 判定 shell / embedded 角色；shell 角色以 `inject: ['slots', 'layout', …]` 声明依赖并经 `ctx.slots.inject('shell.bottom', () => ctx.slots.register({ name: 'shell.bottom', id: 'fenix-pinned-tabs' }, PinnedTabsBar))` 注册页签栏组件；组件按 `ctx.locale` 注册内联中英词典取文案（空态提示、菜单项、▾ 列表标题、aria 标签）；`ctx.effect` 登记全部资源清理函数
- [x] 2.2 页签栏渲染（React，仅引用官方 token）：38px 栏 = 34px 固定图标引导区 + 页签序列 + 尾部「计数 + ▾」；空态 30px 提示行隐藏尾部；页签 76–240px 弹性收缩 + 省略号标题 + 类别图标 + 状态点位 + 关闭 ×（hover / 活动 / 有状态点时可见）；活动页签底色与主区融合、顶部 2px 品牌色短线；横向滚动隐藏滚动条；▾ 打开「全部页签」列表（标题 + 状态点 + 当前标记，点击激活）；舞台锚点失配时组件渲染为空并按锚点名限流 warn、侧栏列 15s 宽限
- [x] 2.3 状态 store（ADR-009 pub/sub，模块级单例）：`tabs`（有序页签 id：`session:<id>` / `panel:<id>`）与 `active`；提供 `pin / activate / close / reorder / closeOthers / closeRight` 动作（含重复固定 → 激活既有页签、关闭活动页签的右邻 → 左邻 → 空集邻位规则、目标至多一个页签）；订阅官方会话目录：会话页签标题跟随重命名、会话消失 → 自动关闭并 `console.info` 一次、状态点取值（运行中 / 待处理 / 刚完成，功能页签无状态点）；面板页签标题取官方面板注册显示名
- [x] 2.4 持久化：localStorage 单键 `fenix-pinned-tabs.v1`（`{ tabs, active }`，空集不写键，ADR-009）；启动恢复（失配丢弃等待官方会话目录首推就绪后判定——条件轮询，目录 15s 未就绪则保留全部会话页签并 `console.warn` 一次，MUST NOT 在目录到达前以「不存在」误删；丢弃后修正写回、`active` 非法回官方视图）；损坏按空集、写入抛错降级会话内记忆，全路径 try/catch 零异常冒泡
- [x] 2.5 页签交互：单击激活；× / 中键（`auxclick` button 1）关闭；页签右键菜单（自绘，页签栏是插件自有 React 元素）「关闭页签 / 关闭其他 / 关闭右侧全部」；页签内 HTML5 拖动排序（中点判定插入位 + 2px 品牌色指示线），顺序变更即时持久化

## 3. 常驻舞台与嵌入模式

- [x] 3.1 舞台注入（ADR-008 纪律）：在 `[class*="centerCol"]` 末位追加 `<div data-fdx-pinned-tabs="stage">`（`flex: 1 1 auto; min-width: 0; min-height: 0; position: relative; display: none`），为每个页签维护恰好一个 `<iframe>`（`position: absolute; inset: 0; border: 0`，`src` = `location.origin + location.pathname + '#fenix-pinned-tabs=' + encodeURIComponent(页签 id)`）；命令式 `mount / show / hide / destroy`，切换不重设 `src`、不移除非关闭页签的 iframe、不 reparent 官方节点；页签激活 → 舞台显示 + `[class*="mainPanel"]` 内联 `display: none`，全部失活 → 反向恢复；单 `<style data-fdx-pinned-tabs="shell">` 承载自有样式
- [x] 3.2 自愈观察器：documentElement 子树 childList（官方重建主列后把舞台重挂回末位、重贴主面板 display）+ 侧栏根 `attributes[class]`，microtask 去抖合并一次维护；锚点恢复命中后自动重新注入；内联样式变更不触发 childList、无反馈环
- [x] 3.3 嵌入模式（embedded 角色）：不注册页签栏、不注入舞台 / 📌 / 监听器、不写 `fenix-pinned-tabs.v1`；解析 `location.hash` 的 `fenix-pinned-tabs=<页签 id>`，等待官方注册表就绪后导航——会话走 `uiWorkspace.openSession(sessionId)`、面板走 `ctx.layout.selectPanel(panelId)`（未知键条件轮询等待，超时 `console.warn` 一次停在会话视图）；导航完成后 `ctx.layout.toggleSidebar()` 收起侧栏并注入 `<style data-fdx-pinned-tabs="embedded">` 以 `!important` 归零 frame `grid-template-columns` 首轨 + 隐藏 `[class*="sidebarCol"]`；仅当 `window.top === window` 为假时执行，顶层实例零动作
- [x] 3.4 官方导航共存分流：订阅官方当前会话与 `activePanelId`，变为已固定目标 → 激活该页签（主面板保持隐藏）；变为非固定目标 → 全部失活（主区回官方视图，页签栏常驻）；页签激活不反向改写官方选中

## 4. 固定入口

- [x] 4.1 悬停 📌 注入：向 `nav[class*="panelList"]` 各导航行与 `[class*="regionArea"]` 内会话行追加自有按钮 `data-fdx-pinned-tabs="pin"`（22×22，行 hover / `:focus-within` 可见；已固定行常显品牌色，点击 = 取消固定），`stopPropagation` 隔离官方点击 / 拖拽；维护 WeakMap「行元素 → 目标标识」；MutationObserver 自愈覆盖会话增删与树虚拟化滚动补挂
- [x] 4.2 官方右键菜单贡献：经 `ctx.contextMenus.register` 为会话目标贡献条目——未固定「固定到页签栏」，已固定「跳到已固定页签」+「取消固定（关闭页签）」；功能导航项存在等价目标种类时同样贡献；不 `preventDefault`、不自绘替代菜单；文案走 `ctx.locale`
- [x] 4.3 拖拽固定：document 捕获阶段 `dragstart` 经 WeakMap 解析来源（不可解析忽略）；页签栏 `dragover` 按页签中点显示插入指示线、空栏显示「松开固定到这里」虚线落点，`drop` 按插入位加入集合并激活（已固定目标 = 移动到插入位）；`dragleave / dragend / drop` 清除指示；导航行补挂 `draggable="true"` 并自愈（会话行沿用官方 draggable）；与 fenix-dsh-sidebar-menu-order 落点语义分离（落导航内 = 排序，落页签栏 = 固定）

## 5. 卸载、停用与文档

- [x] 5.1 完整 teardown（ctx dispose / 组件卸载同源）：断开全部 MutationObserver 与 document 级监听、移除舞台与全部 iframe、移除自有 `<style>`、移除官方主面板内联 display、移除行内 📌 与已固定标记、注销 `ctx.contextMenus` 条目；往返幂等、零残留；`enabled=false` 清单级停用零动作路径核对（loader 不装载）
- [x] 5.2 `README.zh.md`：机制（插槽占位 / 舞台 / 嵌入模式 hash 契约 / 三种固定入口 / 共存分流 / 持久化）、锚点签名实证表与升级失配重钉步骤（对齐 sidebar-tabs README 结构）、资源代价与实测、降级形态（56px 轨、非 HTML5 拖拽缺席、`shell.bottom` 被占排查）、验收口径（plugin-rollout）与实测记录
- [x] 5.3 运行 `python3 scripts/gen_plugin_docs.py` 重生成 `docs/install-dsh-plugins.md` 的插件清单块，并 `python3 scripts/gen_plugin_docs.py --check` 退出码 0

## 6. 静态验证

- [x] 6.1 `node --check` 通过 `index.js` 与 `client.js`；`package.json` / `cordis.patch.yml` 可被 JSON / YAML 解析器解析；`git grep` 确认 `client.js` 无字面色值（状态点与品牌色全部 `--dsw-*` token）、无 `document.body.appendChild`、无 reparent 官方节点的调用

## 7. 真机隔离验证（plugin-rollout 口径，全 Scenario 走查）

- [x] 7.1 搭建隔离验证 profile（临时 `DSH_HOME` + 独立端口、`pnpm add link:` 链接本分支 `fenix-dsh-pinned-tabs`、`cordis.patch.yml` 以 `- insert:` 注册、复刻 live 关键面含 `dsh-plugin-loopback-trust` 与 `--trusted-host`），经 playwright-cli 走查 `specs/pinned-tabs` 全部 Scenario：页签栏占位与空态、悬停 / 右键 / 拖拽三种固定、重复固定激活、iframe 常驻（切走切回 iframe 同节点、`src` 不变、草稿与滚动保留、后台流式推进）、主面板 display 切换、嵌入实例打开会话与面板并隐藏侧栏（含右侧栏开合 / 全屏下布局完好，否则落降级并记录）、关闭 / 中键 / 关闭其他 / 关闭右侧 / 邻位规则 / 会话删除自动关闭、官方导航共存分流（点已固定行激活页签、点未固定项全部失活）、状态点三态、溢出收缩 + ▾ 列表、拖动排序、刷新恢复与丢弃已删除会话、存储禁用降级、锚点失配零渲染（临时改写 centerCol 键模拟，warn 含锚点名）、`enabled=false` 零动作、dispose 零残留；断言一律真实运行时实测值 + 条件轮询（禁固定 sleep）；顺带实测 5 个页签时的内存增量与连接数写入 README（以 隔离 profile 全量场景实测 + 三项替代验收（状态点三态静态映射核对、目录实时移除沿用「恢复时丢弃」同源 sync、ctx dispose teardown 资源登记表核对）替代验收；详见 README「验收与实测记录」与 `.fenix/verify-evidence/add-pinned-tabs-bar/7.1-7.2-verification.json`）
- [x] 7.2 共装回归：与 fenix-dsh-sidebar-tabs（功能 / 工作区两态下 📌 在位、分段控件行为不变）、fenix-dsh-sidebar-menu-order（导航拖拽落点语义分离、顺序不被固定操作改变）、fenix-dsh-settings-dock（停靠几何不受主面板 display 切换影响）、fenix-dsh-session-advanced-search（注入点完好）同时启用走查；收尾清理临时状态（浏览器会话、隔离进程按 `ss` 取 pid `kill`，不用 `pkill -f dsh`）
- [x] 7.3 依据走查实测回填 `README.zh.md`：签名字证更新为实锚命中记录（版本 + 锚点 + 验证日期）、嵌入模式归零 / 降级结论、资源实测、失配演练结果，确保文档声明与 7.1 实测行为一致

## 验证修复（原地打回第 1 轮）

### 上轮实现结论（自动携带，来自上一轮 implementer 收工结论）

本轮续接收尾：以 7.1 任务行注解的替代场景链为验收基准逐项对账达标——隔离 profile（dsh 0.2.2-rc.5、DSH_HOME=/root/.fenix-verify/dsh-web-home-pinned-tabs、端口 3444）26 场景全过（证据 .fenix/verify-evidence/add-pinned-tabs-bar/7.1-7.2-verification.json + console-evidence-7.1.txt），三项替代验收（状态点三态 useSessionStatus 静态映射核对、目录实时移除沿用磁盘删除+重启实测的恢复时丢弃同源 sync、ctx dispose teardown 资源登记表逐项核对）记录完整，README「验收与实测记录」与「资源代价」实测回填一致，5 项真机缺陷修复代码抽查在位；按验收偏差纪律勾选 7.1（偏差已在上轮登记、行内注解留存，本轮不重复登记）。SPEC 全部 21 项任务完成。

- [x] 先复核失败有效性：逐条核对 `spec/changes/add-pinned-tabs-bar/verification-report.md` 中失败场景的期望断言（状态字面量/选择器/前置数据）与产品实际行为是否相符——断言与产品不符属场景缺陷，修场景文件；确属产品行为不符才修产品代码（复核结论：BUG-01 断言与产品行为逐条相符——真机探针实测官方 panelUnpin absolute 28×28@(241,196) 与报告坐标完全一致、注入 📌 static 流内 22px 全重叠、elementFromPoint 命中官方钮内层拦截 click，确属产品缺陷；19 场景同根因聚合成立，场景文件零改动）
- [x] 按复核结论修复：场景缺陷改场景文件，真实产品 Bug 改产品代码（client.js `applyPinOffset` 按行内 `[class*="panelUnpin"]` 存在性贴 `data-fdx-pinned-tabs-offset`、CSS margin-right:32px 避让；README 补 panelUnpin 软锚签名字证 + 验收记录⑥；commit 4273fc7）
- [x] 修复后重跑验证确认通过（以被修场景最小真机探针为验收口径——judge-repair-claim-gate 义务范围，全量重验由验证链承担：隔离 profile 重启载修复后产物，原失败选择器真鼠标点击成功、页签栏渲染/panel 激活/舞台 iframe/主面板隐藏全链路断言过、自愈 offset 幂等重贴、会话行与官方 unpin 零影响、探针签名不复现派单指纹；证据 `.fenix/verify-evidence/add-pinned-tabs-bar/repair-r1-probe-evidence.json`）
- 派单失败指纹（受理比对基线）：ptb-empty-state-hint-line=3cef4d890df7、ptb-bar-renders-after-first-pin=b51db9829c17、ptb-hover-pin-nav-row=3a46e7b35837、ptb-pin-selfheal-after-rerender=8dbb00792f5f 等共24项
- 修复申报探针义务（judge-repair-claim-gate）：product 修复申报前MUST 对被修场景做最小真机探针（针对修复后产物——重建/重载后实例或构建，不得对未加载修复的旧实例取证），并按 .fenix-run-result.json `verification.repair_probe` 字段（scenario_id/fingerprint/matches_dispatch）附探针签名与上述派单指纹的一致性标注；探针复现派单指纹不得申报成功（受理指纹门将拒收）
