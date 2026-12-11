/**
 * fenix-dsh-dashboard-bridge Host 半：向 dsh web 进程内注册 `/fenix-dashboard/`
 * prefix 路由，把前缀内请求剥离前缀后流式反代到本机 Fenix Dashboard。
 *
 * - 插件形态：默认导出 cordis 插件类（对齐 cc-import / dsh-host-webserver 的
 *   `WebServer as default` 先例），loader 条目按包名装载，config 键
 *   `upstream` / `prefix` 可省略（有代码默认值，见 shared/config.ts）。
 * - 路由注册：`static inject = ['webServer']` 声明对 `@deepseek-ai/dsh-host-webserver`
 *   WebServer 服务的依赖，构造（插件 apply）时经 `register({ kind: 'prefix', ... })`
 *   注册；插件卸载时经 register 返回的 disposer 注销（经 ctx.effect 挂接）。
 * - 无鉴权（用户定调 2026-10-14）：不校验 dsh 浏览器会话 cookie，dashboard 数据
 *   可达性完全等于 dsh web 网络可达性（design D2）。
 * - 上游不可达时由 proxy 层降级 502 提示页，不影响 dsh web 其余路由。
 */
import { Service } from '@deepseek-ai/cordis'
import type { Context } from '@deepseek-ai/cordis'
import { resolveBridgeConfig } from '../shared/config.js'
import type { BridgeConfigInput } from '../shared/config.js'
import { createDashboardProxy } from './proxy.js'
import { VIEWER_WEBSOCKET_PATH, createViewerUpgradeTunnel } from './upgrade.js'

/** 本插件注册为 cordis 服务的名字（诊断/日志定位用）。 */
export const SERVICE_NAME = 'fenix-dashboard-bridge'

/**
 * Host 插件：装载即注册 prefix 反代路由；loader 行 config 覆盖 upstream/prefix，
 * 缺省用 `http://127.0.0.1:8787` + `/fenix-dashboard/`。
 */
export default class FenixDashboardBridge extends Service {
  /** 依赖 WebServer 服务就绪后再装载。 */
  static readonly inject = ['webServer']

  constructor(ctx: Context, config?: BridgeConfigInput | null) {
    super(ctx, SERVICE_NAME)
    const resolved = resolveBridgeConfig(config)
    const log = (message: string): void => {
      // 错误日志是远程侧只见 502 页时定位 upstream 未启动/配置错误的唯一抓手。
      try {
        this.ctx.logger.error('%s', message)
      } catch {
        console.error(message)
      }
    }
    // https 上游能力不对称告警：noVNC 升级隧道半（upgrade.ts，tlsConnect）支持
    // https 上游，HTTP 反代半（proxy.ts，node:http.request）不支持——https 上游
    // 下每个面板 HTTP 请求直接 ERR_INVALID_PROTOCOL 降级 502，仅实况流可用。
    // 装载期显式告警，避免用户只见面板全挂而实况流正常时无从定位。
    if (new URL(resolved.upstream).protocol === 'https:') {
      // 与下方 registerUpgrade 缺席分支同款：logger 不可用时降级 console.warn
      try {
        this.ctx.logger.warn(
          'fenix-dashboard-bridge: HTTP 反代半当前不支持 https 上游，'
            + `面板 HTTP 请求将 502（upstream=${resolved.upstream}），`
            + '仅 noVNC WebSocket 隧道可用；请改用 http: 上游',
        )
      } catch {
        console.warn('fenix-dashboard-bridge: HTTP 反代半不支持 https 上游')
      }
    }
    const unregister = this.ctx.webServer.register({
      kind: 'prefix',
      path: resolved.routePath,
      handler: createDashboardProxy({
        upstream: resolved.upstream,
        prefix: resolved.prefix,
        logger: log,
      }),
    })
    // 插件卸载（loader 条目移除 / fiber 卸载）时经 disposer 注销路由。
    this.ctx.effect(() => unregister, 'fenix-dashboard-bridge: prefix route')

    // noVNC 实况流（WebSocket）：HTTP prefix 反代不接手升级请求——WebServer 只把
    // 升级交给精确路径的 registerUpgrade 路由。注册一条固定路由，轮次端点名经
    // 查询串携带（dashboard 前端嵌入态给 noVNC 页面传 path 参数指向它）。
    const webServer = this.ctx.webServer
    if (typeof webServer.registerUpgrade === 'function') {
      const unregisterUpgrade = webServer.registerUpgrade({
        path: `${resolved.routePath}${VIEWER_WEBSOCKET_PATH}`,
        handler: createViewerUpgradeTunnel({
          upstream: resolved.upstream,
          routePath: resolved.routePath,
          logger: log,
        }),
      })
      this.ctx.effect(
        () => unregisterUpgrade,
        'fenix-dashboard-bridge: viewer upgrade route',
      )
    } else {
      // 旧运行时：HTTP 面不受影响，仅嵌入视图内的 VNC 实况不可用
      try {
        this.ctx.logger.warn(
          'fenix-dashboard-bridge: 当前 dsh WebServer 无 registerUpgrade，'
            + 'noVNC 实况流（WebSocket）升级路由未注册；HTTP 反代不受影响',
        )
      } catch {
        console.warn('fenix-dashboard-bridge: WebServer 无 registerUpgrade')
      }
    }
  }
}
