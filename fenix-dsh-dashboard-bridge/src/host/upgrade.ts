/**
 * WebSocket 升级隧道：集成验证 noVNC 实况流经同源反代（design D6）。
 *
 * 为什么需要单独一条隧道：dsh WebServer 只把升级请求交给**精确路径**注册的
 * `registerUpgrade` 路由（未命中直接销毁连接），而 dashboard 的 viewer 反代
 * WebSocket 路径逐轮不同（`/api/playgroup/viewer/<endpoint>/websockify`）。
 * 这里注册**一条固定**路由 `<prefix>/api/playgroup/viewer/websockify`，轮次
 * 端点名经查询串 `?endpoint=` 携带（dashboard 前端嵌入态给 noVNC 页面传
 * `path` 参数指向它），隧道把请求行改写回 dashboard 的动态路径后做原始 TCP
 * 双向搬运——握手字节与后续帧全透传、零协议实现（与 dashboard 侧
 * `_proxy_viewer_websocket` 同款语义）。
 *
 * 实现要点：
 * - 端点名白名单（与 fenixd-playgroup `ENDPOINT_ID_RE` 同值域）不命中 → 400，
 *   且不建立任何上游连接（本路由不是开放代理）；
 * - 握手头按 rawHeaders 原样保序重建，仅把 Host 改写为上游 authority；
 * - 上游连接失败 / 连接超时（尚未连通）→ 502 可读错误 + 错误日志；已开始
 *   双向搬运后不再降级；
 * - 收尾：任一侧 `end` / `close` / `error` 即销毁双方。升级后的 socket 是半开
 *   语义——浏览器关页时服务端只收到 `end` 不会自动 `close`（2026-12-11 探针
 *   实证：只监听 `close` 的隧道两端都不关），必须显式 destroy；
 * - 上游为 https 时走 TLS（SNI 取上游主机名），与 proxy.ts 的 http(s) 上游
 *   配置口径一致。
 */
import { connect as netConnect } from 'node:net'
import type { IncomingMessage } from 'node:http'
import type { Duplex } from 'node:stream'
import { connect as tlsConnect } from 'node:tls'
import { normalizeUpstream } from '../shared/config.js'

/** 固定升级路径（上游路径，不含桥接前缀）：端点名经查询串 endpoint= 携带。 */
export const VIEWER_WEBSOCKET_PATH = '/api/playgroup/viewer/websockify'

/** 轮次端点名白名单（与 fenixd-playgroup ENDPOINT_ID_RE 同值域）。 */
export const ENDPOINT_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/

/** 上游连接超时（握手尚未发出的阶段；已连通的双向隧道不设超时）。 */
const CONNECT_TIMEOUT_MS = 10_000

export interface UpgradeTarget {
  readonly endpoint: string
  /** 转发给 dashboard 的路径 + 查询串（endpoint 参数已剥离）。 */
  readonly targetPath: string
}

/**
 * 解析升级目标：已注册的固定路径 + 白名单端点名 → dashboard 动态路径；不合法返回 null。
 *
 * ``registeredPath`` = 桥接前缀（无尾斜杠）+ {@link VIEWER_WEBSOCKET_PATH}，即
 * registerUpgrade 的注册路径（WebServer 本就只对该精确路径派发，此处防御性
 * 再判一次）。
 */
export function parseUpgradeTarget(rawUrl: string, registeredPath: string): UpgradeTarget | null {
  let url: URL
  try {
    url = new URL(rawUrl, 'http://x')
  } catch {
    return null
  }
  if (url.pathname !== registeredPath) return null
  const endpoint = url.searchParams.get('endpoint')
  if (!endpoint || !ENDPOINT_RE.test(endpoint)) return null
  const rest = new URLSearchParams(url.search)
  rest.delete('endpoint')
  const query = rest.toString()
  return {
    endpoint,
    targetPath: `/api/playgroup/viewer/${endpoint}/websockify${query ? `?${query}` : ''}`,
  }
}

/** 握手头重建：请求行改写为上游路径，Host 改写为上游 authority，其余头原样保序。 */
export function buildUpgradeHead(
  req: IncomingMessage,
  upstream: URL,
  targetPath: string,
): string {
  const lines = [`${req.method ?? 'GET'} ${targetPath} HTTP/1.1`]
  const raw = req.rawHeaders ?? []
  for (let i = 0; i + 1 < raw.length; i += 2) {
    const name = raw[i]!
    lines.push(`${name}: ${name.toLowerCase() === 'host' ? upstream.host : raw[i + 1]}`)
  }
  return `${lines.join('\r\n')}\r\n\r\n`
}

export interface ViewerUpgradeTunnelOptions {
  /** 上游 dashboard 地址（无尾斜杠，如 `http://127.0.0.1:8787`）。 */
  readonly upstream: string
  /** 已注册的升级路由路径（桥接前缀无尾斜杠 + VIEWER_WEBSOCKET_PATH）。 */
  readonly routePath: string
  /** 错误日志出口（host 半传 ctx.logger；缺省落 console.error）。 */
  readonly logger?: (message: string) => void
}

export type ViewerUpgradeHandler = (
  req: IncomingMessage,
  socket: Duplex,
  head: Buffer,
) => void

/** 升级失败阶段的可读 HTTP 应答（浏览器 WebSocket 随即 error/close）。 */
function respondBeforeUpgrade(socket: Duplex, status: string, body: string): void {
  if (socket.destroyed) return
  socket.end(
    `HTTP/1.1 ${status}\r\n` +
      'Content-Type: text/plain; charset=utf-8\r\n' +
      `Content-Length: ${Buffer.byteLength(body)}\r\n` +
      'Cache-Control: no-store\r\n' +
      'Connection: close\r\n' +
      '\r\n' +
      body,
  )
}

/** 创建升级隧道 handler（挂到 WebServer.registerUpgrade 精确路由上）。 */
export function createViewerUpgradeTunnel(
  options: ViewerUpgradeTunnelOptions,
): ViewerUpgradeHandler {
  const upstream = new URL(normalizeUpstream(options.upstream))
  const secure = upstream.protocol === 'https:'
  const port = Number(upstream.port) || (secure ? 443 : 80)
  const logError = options.logger ?? ((message: string) => {
    console.error(message)
  })
  const registeredPath = `${options.routePath}${VIEWER_WEBSOCKET_PATH}`

  return function handleViewerUpgrade(req, socket, head) {
    const target = parseUpgradeTarget(req.url ?? '/', registeredPath)
    if (target === null) {
      // 白名单外端点名：不建立任何上游连接（本路由不是开放代理）
      respondBeforeUpgrade(socket, '400 Bad Request', 'invalid playgroup endpoint')
      return
    }
    const upstreamSocket: Duplex = secure
      ? tlsConnect({ host: upstream.hostname, port, servername: upstream.hostname })
      : netConnect({ host: upstream.hostname, port })
    let connected = false
    let tornDown = false
    /** 幂等收尾：销毁双方（半开语义下任一侧结束都必须显式 destroy 另一侧）。 */
    const teardown = () => {
      if (tornDown) return
      tornDown = true
      clearTimeout(connectTimer)
      upstreamSocket.destroy()
      if (!socket.destroyed) socket.destroy()
    }
    const connectTimer = setTimeout(() => {
      logError(
        `fenix-dashboard-bridge: viewer upgrade route 上游连接超时 upstream=${upstream.origin} endpoint=${target.endpoint}`,
      )
      if (!connected) respondBeforeUpgrade(socket, '502 Bad Gateway', 'fenix dashboard upstream unavailable')
      teardown()
    }, CONNECT_TIMEOUT_MS)
    upstreamSocket.once('connect', () => {
      connected = true
      clearTimeout(connectTimer)
      upstreamSocket.write(buildUpgradeHead(req, upstream, target.targetPath))
      if (head.length > 0) upstreamSocket.write(head)
      // 双向搬运：握手响应与后续帧全透传（零协议实现）
      upstreamSocket.pipe(socket)
      socket.pipe(upstreamSocket)
    })
    upstreamSocket.on('error', (error) => {
      const reason = error instanceof Error ? `${error.name}: ${error.message}` : String(error)
      logError(
        `fenix-dashboard-bridge: viewer upgrade route 上游不可达 upstream=${upstream.origin} endpoint=${target.endpoint} reason=${reason}`,
      )
      if (!connected) respondBeforeUpgrade(socket, '502 Bad Gateway', 'fenix dashboard upstream unavailable')
      teardown()
    })
    // 浏览器关页/刷新、上游断开：任一侧结束即销毁双方
    socket.once('end', teardown)
    socket.once('close', teardown)
    socket.on('error', teardown)
    upstreamSocket.once('end', teardown)
    upstreamSocket.once('close', teardown)
  }
}

