# fenix-dsh-sidebar-menu-order

dsh web 侧栏「功能」页全局导航菜单拖动排序插件（零构建 client 插件）：整行拖动、上/下半 before/after 插入指示线（与「工作区」页官方会话拖动同视觉语言）、顺序 localStorage 持久化、显示层内联 CSS `order` 重排（零 reparent）、官方重渲染自愈、锚点失配零注入回退。

## 安装

```sh
pnpm add link:fenix-dsh-sidebar-menu-order
```

profile 的 `cordis.patch.yml` 注册（必须 `- insert:` 列表形式；裸 `- id:` 是对既有条目的覆盖补丁、目标不存在时被 dsh 静默跳过）：

```yaml
- insert:
    - id: fenix-dsh-sidebar-menu-order
      name: fenix-dsh-sidebar-menu-order
```

无设置开关（用户确认始终启用）；停用唯一路径 = 插件清单 `enabled: false`（loader 不装载，零动作）。

## 机制

### 锚点（必需 / 软锚）

| 锚点 | 选择器 | 性质 |
| --- | --- | --- |
| 全局导航容器 | `nav[class*="panelList"]` | 必需（缺席走 15s 静默宽限，超时告警退出） |
| 面板入口行 | nav 直子 `[class*="panelEntry"]` ≥1 个 | 必需（缺席立即告警退出） |
| 「更多」行触发钮 | nav 内 `button[aria-haspopup="menu"]` | 软锚（缺席只降级「更多」行处理，不退出） |

CSS-modules 键名子串匹配（哈希前缀免疫）。必需锚点任一未命中 → 零注入（不贴 order、不补 draggable、不挂监听、不写 localStorage）、零异常，warn 含失配锚点名且按锚点名限流（同锚只报一次、命中恢复复位）；侧栏未挂载（应用启动中）走 15s 静默宽限期，健康路径启动零告警噪声。

### 行标识（记忆数组的载体）

行元素 `div.panelEntry` 上无面板 id，三级来源按序取用（前缀防跨形态撞名）：

1. **React fiber**：行元素 `__reactFiber$` 键 → `return` 链上 PanelRow `memoizedProps.id`（真实面板 id，如 `plugins`；只读不写，零侵入）；
2. **官方图标**：行内 `[data-icon]` → 前缀 `icon:`（i18n 无关；官方图标无 class，`data-icon` 是唯一稳定锚——plugin-rollout 知识页实证）；
3. **aria-label**：行按钮 `button[aria-label]` → 前缀 `label:`（i18n 相关，末位兜底）。

标识取不到（null）的行视为「未收录」：按官方 DOM 序追加在已收录项之后、不写入记忆数组；以其为拖/落方的 drop 直接放弃（无稳定标识无法可靠落位，不写存储）。

### 拖动交互

- 行元素补 `draggable="true"`（官方 PanelRow 未设该 prop，React diff 不管理，行节点被官方重建后由自愈重贴）；
- 事件全部挂在 nav 容器 capture 委托（`dragstart`/`dragover`/`drop`/`dragend`/`dragleave`），行集合变化零重绑；
- 拖起 `dataTransfer` 写行标识、`effectAllowed='move'`；拖动预览 = 浏览器原生拖影（被拖行快照）；
- 上/下半判定复刻官方 workspace `Rows.tsx` rowHalf：光标在目标行上半 → 行上缘 before 指示线，下半 → 行下缘 after 指示线；指示线视觉逐字复刻官方 `.sessionRow.dropBefore/dropAfter` 伪元素（55deg/125deg 斜纹虚线 + 2px 实线层）；
- 落位：drop 时以当前 nav 内实存行按标识重新解析（官方重渲染竞态缓解：目标行已不存在即放弃本次落位，不写存储）；
- 「更多」行不可拖（不补 draggable）、不可落（不进落置判定、悬停零指示线）、恒居末位；
- 点击与拖动隔离：HTML5 DnD 由浏览器拖动阈值区分 click 与 drag（拖起释放不派发 click），官方行 onClick=selectPanel、Tooltip、unpin 按钮、Account/新会话按钮均不受影响。

### 实现注记：「更多」恒末位与负序 order

CSS `order` 默认值为 0。若行元素贴正序 1..n，则未贴 order 的「更多」行（0）会排到**全部行之前**——与 SPEC「更多恒末位」矛盾（design D4 原文「无 order 值时按源序排在全部有 order 值元素之后」对 CSS 语义的陈述有误，SPEC 要求优先）。本插件实现取**负序**：行元素贴 `-N..-1`（N=行数），「更多」行等零序元素按源序天然排在全部负序行之后——恒居末位，且官方「更多」元素零写入。

### 顺序持久化

- localStorage 键 `fenix-dsh-sidebar-menu-order.order`，值 = 面板标识 JSON 有序数组（不含「更多」）；
- 读取容错：键缺失 / JSON 损坏 / 非数组 / 任一元素非字符串 → 整体视为无记忆回官方默认顺序（不抛错）；
- 写入失败（存储被禁用抛错）→ 静默降级会话内记忆（内存变量），不抛错，刷新后回官方顺序；
- 无有效记忆时不贴 order（官方源序零样式残留），首次拖动落位起记忆生效；
- pin/unpin：记忆保留未展示面板的槽位，重新 pin 回导航即回记忆位置；官方新增面板（记忆未收录）按官方相对顺序追加在已收录项之后。

### 视觉重排与自愈

- 视觉重排仅更新行元素内联 `style.order`（panelList 为 flex column 容器），零 reparent、不搬移/插入删除官方 React 管理的 DOM 节点；样式/属性变更不触发 childList 观察器，自愈无反馈环；幂等重贴（值不变零写入）；
- MutationObserver（documentElement 子树 childList）+ microtask 去抖：官方重渲染（会话增删、pin/unpin、布局切换）后重贴 draggable/order；nav 自身被重建则重发现锚点重挂监听。

### 共装约束

- fenix-dsh-sidebar-tabs：其 tab 切换只改 nav/regionArea 的 display——nav 隐藏时拖动交互天然不可达；两 tab 态共用同一份记忆顺序；本插件不触碰 tab 栏；
- fenix-dsh-settings-dock（侧栏列几何）、fenix-dsh-session-advanced-search（Workspaces 区内）与本插件无容器交集；
- 各方 MutationObserver 只维护自有元素，互不写对方 DOM。

## 签名字证与重钉指引

### 签名字证快照（实锚命中记录）

| 项 | 值 |
| --- | --- |
| 实证安装版 | `@deepseek-ai/dsh` **0.2.2-rc.5**（`/usr/lib/node_modules/@deepseek-ai/dsh`） |
| 证源 bundle | `node_modules/@deepseek-ai/dsh-client-ui-sidebar/lib/client.js`（nav/行/更多键名）、`dsh-client-ui-workspace/lib/client.js`（指示线官方样式与 token） |
| sidebar CSS-modules 哈希前缀 | `hHd-Xa_`（键名：`panelList` / `panelEntry` / `panelEntryWide` / `panelEntryActive` / `panelRow` / `panelGlyph` / `panelTitle` / `panelUnpin` / `moreAnchor`；子串匹配免疫前缀漂移） |
| workspace 指示线哈希前缀 | `YDXeBa_`（`dropBefore` / `dropAfter`，仅作视觉参照不参与锚点） |
| 指示线颜色 token | `var(--dsw-alias-state-business-primary)`；左右偏移沿用 `var(--dsh-sidebar-paint-inset)`（附 0px 兜底） |
| 行标识实证 | React fiber `__reactFiber$` 键在 production bundle 在位（React 事件系统依赖）；PanelRow props = `{id, label, wide, ...}`；面板经 slot `sidebar.panellist` 注册 `{id, order}` |
| 隔离实例实锚命中（2026-12-02） | `nav[class*="panelList"]` 命中 rc.5 平铺结构（`hHd-Xa_panelList`）；行集合 = nav 直子 `hHd-Xa_panelEntry(+Wide)`；「更多」行 = `hHd-Xa_moreAnchor > button[aria-haspopup="menu"]`；fiber 标识实测取得真实面板 id（`plugins`/`schedules`），aria-label 序列（插件/自动化任务/更多）与存储数组逐字对账 |
| 验证日期 | 2026-12-02（隔离 profile 真机走查，见「真机验收口径」） |

### 失配演练（验证有效，2026-12-02 实测）

把 `client.js` 内 `SEL.nav` 键名改写为不存在的键（如 `panelListX`）后加载页面：零注入（无 order 样式、无 draggable 属性、无 localStorage 键写入、无插件 style 标签）、零异常，15s 静默宽限后 console 出现一条含 `panelList(nav[class*="panelListX"])` 的 warn（按锚限流只报一次——实测窗口内仅 1 条，15s 宽限期内零告警噪声），侧栏保持官方原生形态。恢复键名后自愈重注入（draggable/order/style 全部回到位，记忆顺序恢复渲染）。

> 演练注记：改写源码须重启隔离实例使组合 bundle 重算 rev；仅换 node_modules 符号链接不触发重算（profile package.json `link:` 路径才是解析源），会得到旧新两份并存的服务面——重钉演练时以「改源码 → 重启 → 走查 → git 还原 → 重启」为准绳。

### 重钉步骤（dsh 升级后第一修缝点；2026-12-02 失配演练实测有效）

演练中实际走了第 1 步（改键名 → 失配复现）与第 5 步（恢复键名 → 重启 → 重新生效），两向均按预期工作，证明该指引可作为升级修缝的操作口径。

1. 对新安装版 bundle 复核 CSS-modules 键名映射：
   `grep -o '"[a-zA-Z_]*panel[A-Za-z]*"' /usr/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-client-ui-sidebar/lib/client.js`
   与 `grep -o '"[a-zA-Z_]*more[A-Za-z]*"'` 同源；确认 `panelList` / `panelEntry` / `moreAnchor` 键名未漂移；
2. 复核 nav 结构事实：panelList 仍为 flex column、行元素仍为 nav 直子 div、「更多」行仍为 nav 内 `button[aria-haspopup="menu"]` 所在直子容器；
3. 复核行标识来源：`grep -o '__reactFiber\$'` 在 bundle 在位、PanelRow props 仍含 `{id, label}`（`grep -o 'aria-label.\{0,120\}selectPanel'`）；漂移时改走 `data-icon` / `aria-label` 兜底或更新 fiber 签名；
4. 复核指示线官方样式与 token（`dsh-client-ui-workspace/lib/client.js` 内 `dropBefore:before` 语句）是否换 token/换几何；
5. 修改 `client.js` 顶部 `SEL` 签名与（如有变化的）指示线 CSS；刷新页面确认 warn 消失、拖动与持久化恢复。

## 真机验收口径

按 `spec/knowledge/domains/plugin-rollout/dsh-plugin-rollout.md`（能力页 dsh-plugin-rollout）执行：隔离验证 profile（临时 `DSH_HOME` + 独立端口 + `pnpm add link:` + `- insert:` 注册 + 复刻 live 关键面含 `dsh-plugin-loopback-trust` 与 `--trusted-host`），playwright-cli 真机走查 `specs/sidebar-menu-order/spec.md` 全部 Scenario：

- 拖动入口行到目标行上/下半：指示线出现（before/after 位置正确）、释放落位正确、不触发面板打开；
- 「更多」恒末位：不可拖、不可落、悬停零指示线；
- 刷新后顺序保持（localStorage 可读到有序数组）；损坏记忆回官方顺序且下次拖动覆写；存储禁用降级会话内记忆；
- 官方重渲染（新建/删除会话、pin/unpin）后顺序与拖动能力保持；pin 往返回记忆位置；
- 点击/Tooltip/unpin/Account/新会话按钮行为不变；收起窄轨拖动与展开恢复共用同一记忆；
- 锚点失配演练（改写锚点键 → 零注入零样式零存储写入零异常，warn 含失配锚点名只报一次）；
- 共装回归：fenix-dsh-sidebar-tabs（功能/工作区 tab 往返切换后拖动正常、记忆一致）、fenix-dsh-settings-dock、fenix-dsh-session-advanced-search 同时启用互不破坏。

时序断言一律真实运行时实测值 + 条件轮询（禁固定 sleep）；收尾清理临时状态（浏览器会话、隔离进程按 `ss` 取 pid `kill`，不用 `pkill -f dsh`）。
