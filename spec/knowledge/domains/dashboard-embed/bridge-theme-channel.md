# 面板桥主题通道
<!-- knowledge: capability=bridge-theme-channel rev=1
     sources=spec/changes/add-bridge-theme-channel -->

fenix-dsh-dashboard-bridge 插件的宿主侧主题跟随能力：把 dsh web 宿主的明暗主题档传导给嵌入的 fenix dashboard iframe——首帧经 URL `theme` 参数注入、运行中经 host→iframe postMessage 广播实时跟随，宿主主题 API 缺席时整体降级为零影响。

## 规则

### 初始主题参数注入

- `buildPanelSrc(prefix, hashRoute, theme?)` 第三可选参数为主题档，值域白名单 `dark|light`；提供合法值时在 `apiBase` 之后、hash 之前拼 `&theme=<档>`，产出形如 `<prefix>/?embed=1&apiBase=<prefix>&theme=dark#<route>`，dashboard 首帧即深色。
- 参数未提供、值非法或宿主主题 API 缺席时，产出与无主题能力时逐字符一致（`<prefix>/?embed=1&apiBase=<prefix>#<route>`），既有合同测试零改动通过。
- 三个挂载点（固定条目面板、项目 main 面板、右缘页签）全部以宿主主题快照 `active.colorScheme` 注入初始档；注入档 SHALL 为宿主最近档而非插件安装时快照。
- 主题快照缓存的初始化先于项目面板注册：项目 main 面板的 src 在 `registerProjectPanel` 注册期即拼串（非渲染惰性求值），晚取缓存会拿到过期档。

### theme/change 实时广播

- 插件订阅宿主 `ctx.on("theme/change")` 事件，把 `snapshot.active.colorScheme` 经白名单映射后向全部已挂载 dashboard iframe 的 `contentWindow` 广播，页面即时切档、无需刷新。
- 消息形状 `{kind:'fenix-theme', theme:'dark'|'light'}`，与 Fenix Harness 侧 iframe 契约一致；目标 origin 为宿主页面自身 origin（反代同源，即 `window.location.origin`，`postMessage` 的 targetOrigin 不接受路径前缀）。
- `colorScheme` 为白名单外值时不向任何 iframe 发送消息，已挂载面板主题保持不变。
- 事件处理先刷新模块级快照缓存再广播：右缘页签首次打开、项目面板新注册等晚于宿主切换的挂载从缓存取最新初始档，只广播不刷新则这些面板首帧错档且无后续广播可补。
- 事件订阅随插件生命周期注销（订阅安装返回 disposer 随插件清理）。

### 面板窗口注册表

- `DashboardPanel` 挂载时把 iframe `contentWindow` 登记进主题广播注册表、卸载时注销；再次打开重新登记，防泄漏、防发往已销毁窗口。
- 广播仅发给注册表在册窗口（注册表成员资格为唯一发送闸）；postMessage 以 try/catch 兜底，单个窗口已销毁时跳过该窗口、不抛未捕获异常、不中断其余窗口广播。

### 宿主 API 缺席降级

- `ctx.theme` 缺席、`getTheme` 不可调用或事件订阅不可用时降级为无主题能力行为：不注入初始参数、不订阅广播、控制台与功能零新增错误。
- 降级面收敛在 themeFollow 单模块内，其它模块不感知主题能力存在与否。

## 代码锚点

- 主实现：`fenix-dsh-dashboard-bridge/src/client/themeFollow.ts`（快照缓存 `currentThemeScheme`、注册表 `registerPanelWindow`/`unregisterPanelWindow`、广播 `broadcastTheme`、订阅安装 `installThemeFollow`）。
- 单源符号：`fenix-dsh-dashboard-bridge/src/shared/config.ts`（`buildPanelSrc` 第三参与广播 theme 值共用的主题档白名单）。
- 消费方：`fenix-dsh-dashboard-bridge/src/client/panels.tsx`（DashboardPanel 挂载/卸载登记注销）、`fenix-dsh-dashboard-bridge/src/client/index.ts` 与 `fenix-dsh-dashboard-bridge/src/client/rightTab.tsx`（三挂载点注入初始档、订阅安装先于项目同步注册）。
- 守卫测试：`fenix-dsh-dashboard-bridge/tests/themeFollow.test.ts`（注册表挂载注销对称、广播闸、快照缓存与降级）、`fenix-dsh-dashboard-bridge/tests/srcContract.test.ts`（`buildPanelSrc` 主题参数合同与缺省逐字符一致）。

## 溯源

- 2026-12-02 add-bridge-theme-channel（spec/changes/add-bridge-theme-channel/）— 新建本页：初始 theme 参数注入契约（三挂载点 + 最近档语义）、theme/change 订阅与 postMessage 广播形状、iframe 窗口注册表生命周期、宿主 API 缺席降级。
