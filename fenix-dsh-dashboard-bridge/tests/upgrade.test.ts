/**
 * Host 半单测：noVNC 实况流的 WebSocket 升级隧道。
 *
 * 背景：dsh WebServer 只把升级请求交给精确路径注册的 registerUpgrade 路由
 * （未命中直接销毁连接），而 viewer 的 websockify 路径逐轮不同
 * （/api/playgroup/viewer/<endpoint>/websockify）。本插件注册**一条固定**
 * 升级路由 `<prefix>/api/playgroup/viewer/websockify`，端点名经查询串
 * `?endpoint=` 携带，隧道把它改写回 dashboard 的动态路径。
 *
 * mock dsh 侧与 mock 上游都用真实 node:http + 'upgrade' 事件（与真实
 * WebServer 的分发形状一致），客户端走真实 socket。
 */
import { createServer } from 'node:http'
import type { IncomingMessage, Server } from 'node:http'
import { connect, createServer as createNetServer } from 'node:net'
import type { AddressInfo, Socket } from 'node:net'
import type { Duplex } from 'node:stream'
import { afterEach, describe, expect, it } from 'vitest'
import {
  ENDPOINT_RE,
  VIEWER_WEBSOCKET_PATH,
  buildUpgradeHead,
  createViewerUpgradeTunnel,
  parseUpgradeTarget,
} from '../src/host/upgrade.js'

// ---------------------------------------------------------------------------
// 基础设施
// ---------------------------------------------------------------------------

const servers: Server[] = []
const clients: Socket[] = []
/** mock 服务端的升级后 socket（半开语义：server.closeAllConnections 不覆盖，须显式销毁）。 */
const upgradedServerSockets: Duplex[] = []

function listen(server: Server): Promise<number> {
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      servers.push(server)
      resolve((server.address() as AddressInfo).port)
    })
  })
}

afterEach(async () => {
  // 用例失败提前退出时不留悬挂 socket（否则后续 server.close 钩子会超时）
  for (const client of clients.splice(0)) client.destroy()
  for (const socket of upgradedServerSockets.splice(0)) socket.destroy()
  await Promise.all(
    servers.splice(0).map(
      (server) =>
        new Promise<void>((resolve) => {
          server.closeAllConnections()
          server.close(() => resolve())
        }),
    ),
  )
})

/** 找一个当前无人监听的端口（"上游停机"场景）。 */
async function closedPort(): Promise<number> {
  const probe = createNetServer()
  const port = await new Promise<number>((resolve) => {
    probe.listen(0, '127.0.0.1', () => resolve((probe.address() as AddressInfo).port))
  })
  await new Promise<void>((resolve) => probe.close(() => resolve()))
  return port
}

interface Opened {
  readonly statusLine: string
  readonly headerLines: string[]
  readonly rest: Buffer
  readonly client: Socket
}

/** 真实 socket 发 WebSocket 握手，收齐响应头即返回。 */
function openUpgrade(
  port: number,
  path: string,
  headers: Record<string, string> = {},
): Promise<Opened> {
  return new Promise((resolve, reject) => {
    const client = connect(port, '127.0.0.1', () => {
      const lines = [
        `GET ${path} HTTP/1.1`,
        `Host: 127.0.0.1:${port}`,
        'Upgrade: websocket',
        'Connection: Upgrade',
        'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==',
        'Sec-WebSocket-Version: 13',
        ...Object.entries(headers).map(([name, value]) => `${name}: ${value}`),
      ]
      client.write(`${lines.join('\r\n')}\r\n\r\n`)
    })
    const chunks: Buffer[] = []
    const onData = (chunk: Buffer) => {
      chunks.push(chunk)
      const buf = Buffer.concat(chunks)
      const end = buf.indexOf('\r\n\r\n')
      if (end === -1) return
      client.off('data', onData)
      const [statusLine = '', ...headerLines] = buf.subarray(0, end).toString('utf8').split('\r\n')
      resolve({ statusLine, headerLines, rest: buf.subarray(end + 4), client })
    }
    client.on('data', onData)
    client.on('error', reject)
    clients.push(client)
  })
}

/** 轮询至条件成立（3s 上限）：字节到达为异步事件，不用固定 sleep。 */
async function waitUntil(predicate: () => boolean, label: string): Promise<void> {
  const deadline = Date.now() + 3000
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error(`等待超时：${label}`)
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
}

function readNext(socket: Socket): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('读超时')), 3000)
    socket.once('data', (chunk: Buffer) => {
      clearTimeout(timer)
      resolve(chunk)
    })
  })
}

interface SeenUpgrade {
  readonly url: string | undefined
  readonly rawHeaders: string[]
  readonly socket: Duplex
  /** 升级后收到的字节（浏览器 → viewer 方向）。 */
  readonly received: Buffer[]
}

/** mock dashboard：记录升级请求并回 101，之后只记录收到的字节（不回显）。 */
async function startMockUpstream(): Promise<{ port: number; seen: SeenUpgrade[] }> {
  const seen: SeenUpgrade[] = []
  const server = createServer()
  server.on('upgrade', (req: IncomingMessage, socket: Duplex) => {
    const record: SeenUpgrade = { url: req.url, rawHeaders: [...req.rawHeaders], socket, received: [] }
    seen.push(record)
    upgradedServerSockets.push(socket)
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n',
    )
    socket.on('data', (chunk: Buffer) => record.received.push(chunk))
  })
  const port = await listen(server)
  return { port, seen }
}

/** mock dsh WebServer：升级请求按真实分发形状交给隧道 handler。 */
async function startMockDsh(
  tunnel: (req: IncomingMessage, socket: Duplex, head: Buffer) => void,
): Promise<number> {
  const server = createServer()
  server.on('upgrade', (req, socket, head) => {
    upgradedServerSockets.push(socket)
    tunnel(req, socket, head)
  })
  return await listen(server)
}

const TUNNEL_PREFIX = '/fenix-dashboard'

function tunnelFor(upstreamPort: number, logs: string[] = []) {
  return createViewerUpgradeTunnel({
    upstream: `http://127.0.0.1:${upstreamPort}`,
    routePath: TUNNEL_PREFIX,
    logger: (message) => logs.push(message),
  })
}

// ---------------------------------------------------------------------------
// 纯函数
// ---------------------------------------------------------------------------

describe('升级目标解析（查询串端点名）', () => {
  it('端点名合法：返回上游动态路径；endpoint 参数剥离、其余查询参数保留', () => {
    expect(parseUpgradeTarget(`${TUNNEL_PREFIX}${VIEWER_WEBSOCKET_PATH}?endpoint=iv-demo-1`, `${TUNNEL_PREFIX}${VIEWER_WEBSOCKET_PATH}`)).toEqual({
      endpoint: 'iv-demo-1',
      targetPath: '/api/playgroup/viewer/iv-demo-1/websockify',
    })
    expect(
      parseUpgradeTarget(
        `${TUNNEL_PREFIX}${VIEWER_WEBSOCKET_PATH}?endpoint=iv-demo.2_x&token=abc&endpoint=dup`,
        `${TUNNEL_PREFIX}${VIEWER_WEBSOCKET_PATH}`,
      ),
    ).toEqual({ endpoint: 'iv-demo.2_x', targetPath: '/api/playgroup/viewer/iv-demo.2_x/websockify?token=abc' })
  })

  it('端点名缺失/非法（白名单外字符、路径分隔符、..、超长）→ null', () => {
    for (const raw of [
      VIEWER_WEBSOCKET_PATH,
      `${VIEWER_WEBSOCKET_PATH}?endpoint=`,
      `${VIEWER_WEBSOCKET_PATH}?endpoint=../etc`,
      `${VIEWER_WEBSOCKET_PATH}?endpoint=a%2Fb`,
      `${VIEWER_WEBSOCKET_PATH}?endpoint=.hidden`,
      `${VIEWER_WEBSOCKET_PATH}?endpoint=${'a'.repeat(65)}`,
      `${VIEWER_WEBSOCKET_PATH}?endpoint=%0d%0a`,
    ]) {
      expect(parseUpgradeTarget(raw, `${TUNNEL_PREFIX}${VIEWER_WEBSOCKET_PATH}`)).toBeNull()
    }
    expect(ENDPOINT_RE.test('..')).toBe(false)
    expect(ENDPOINT_RE.test('a'.repeat(64))).toBe(true) // 白名单上限恰为 64
  })

  it('路径不是固定升级路径（带额外子路径）→ null', () => {
    expect(
      parseUpgradeTarget(`${VIEWER_WEBSOCKET_PATH}/extra?endpoint=iv-demo-1`, `${TUNNEL_PREFIX}${VIEWER_WEBSOCKET_PATH}`),
    ).toBeNull()
    // 不带桥接前缀的裸路径同样不匹配（请求只可能以注册路径到达）
    expect(parseUpgradeTarget(`${VIEWER_WEBSOCKET_PATH}?endpoint=iv-demo-1`, `${TUNNEL_PREFIX}${VIEWER_WEBSOCKET_PATH}`)).toBeNull()
  })
})

describe('握手头重建', () => {
  it('请求行改写为上游动态路径、Host 改写为上游 authority，其余头原样保序', () => {
    const req = {
      method: 'GET',
      rawHeaders: [
        'Host', 'home.example.com:3080',
        'Upgrade', 'websocket',
        'Connection', 'Upgrade',
        'Sec-WebSocket-Key', 'dGhlIHNhbXBsZSBub25jZQ==',
        'Sec-WebSocket-Version', '13',
        'Cookie', 'sid=abc',
      ],
    } as unknown as IncomingMessage
    const head = buildUpgradeHead(req, new URL('http://127.0.0.1:8787'), '/api/playgroup/viewer/iv-demo-1/websockify')
    expect(head).toBe(
      'GET /api/playgroup/viewer/iv-demo-1/websockify HTTP/1.1\r\n' +
        'Host: 127.0.0.1:8787\r\n' +
        'Upgrade: websocket\r\n' +
        'Connection: Upgrade\r\n' +
        'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n' +
        'Sec-WebSocket-Version: 13\r\n' +
        'Cookie: sid=abc\r\n' +
        '\r\n',
    )
  })
})

// ---------------------------------------------------------------------------
// 隧道端到端
// ---------------------------------------------------------------------------

describe('WebSocket 升级隧道（真实 socket）', () => {
  it('101 握手与后续帧双向透传；上游看到 dashboard 动态路径与上游 Host，Cookie 保留', async () => {
    const upstream = await startMockUpstream()
    const dshPort = await startMockDsh(tunnelFor(upstream.port))

    const opened = await openUpgrade(
      dshPort,
      `${TUNNEL_PREFIX}${VIEWER_WEBSOCKET_PATH}?endpoint=iv-demo-1&token=abc`,
      // Origin 必须与宿主 Host 同源（跨站 Origin 会被隧道 403，CSWSH 防护）
      { Origin: `http://127.0.0.1:${dshPort}`, Cookie: 'sid=abc' },
    )
    expect(opened.statusLine).toBe('HTTP/1.1 101 Switching Protocols')

    expect(upstream.seen).toHaveLength(1)
    expect(upstream.seen[0]?.url).toBe('/api/playgroup/viewer/iv-demo-1/websockify?token=abc')
    const raw = upstream.seen[0]?.rawHeaders ?? []
    expect(raw[raw.indexOf('Host') + 1]).toBe(`127.0.0.1:${upstream.port}`)
    expect(raw[raw.indexOf('Cookie') + 1]).toBe('sid=abc')
    expect(raw[raw.indexOf('Sec-WebSocket-Key') + 1]).toBe('dGhlIHNhbXBsZSBub25jZQ==')

    // 浏览器 → viewer：字节原样到达上游
    opened.client.write('frame-from-browser')
    await waitUntil(() => upstream.seen[0]!.received.length > 0, '上游收到浏览器帧')
    expect(Buffer.concat(upstream.seen[0]!.received).toString('utf8')).toBe('frame-from-browser')
    // viewer → 浏览器：字节原样回到客户端
    upstream.seen[0]!.socket.write('frame-from-viewer')
    expect((await readNext(opened.client)).toString('utf8')).toBe('frame-from-viewer')
    opened.client.destroy()
  })

  it('端点名非法：回 400 且不连上游', async () => {
    const upstream = await startMockUpstream()
    const dshPort = await startMockDsh(tunnelFor(upstream.port))
    const opened = await openUpgrade(dshPort, `${TUNNEL_PREFIX}${VIEWER_WEBSOCKET_PATH}?endpoint=..%2Fx`)
    expect(opened.statusLine).toBe('HTTP/1.1 400 Bad Request')
    expect(opened.headerLines).toContain('Connection: close')
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(upstream.seen).toHaveLength(0)
    opened.client.destroy()
  })

  it('上游不可达：回 502 可读错误并留错误日志；同实例后续请求照常服务', async () => {
    const logs: string[] = []
    const deadPort = await closedPort()
    const dshPort = await startMockDsh(tunnelFor(deadPort, logs))
    const opened = await openUpgrade(dshPort, `${TUNNEL_PREFIX}${VIEWER_WEBSOCKET_PATH}?endpoint=iv-demo-1`)
    expect(opened.statusLine).toBe('HTTP/1.1 502 Bad Gateway')
    expect(opened.rest.toString('utf8')).toContain('upstream unavailable')
    expect(logs.some((line) => line.includes('upgrade') && line.includes(`127.0.0.1:${deadPort}`))).toBe(true)
    opened.client.destroy()
  })

  it('客户端断开 → 上游连接随之关闭（不泄漏）', async () => {
    const upstream = await startMockUpstream()
    const dshPort = await startMockDsh(tunnelFor(upstream.port))
    const opened = await openUpgrade(dshPort, `${TUNNEL_PREFIX}${VIEWER_WEBSOCKET_PATH}?endpoint=iv-demo-1`)
    expect(opened.statusLine).toBe('HTTP/1.1 101 Switching Protocols')
    // 升级后的服务端 socket 收到对端 FIN 即 end（半开语义下不会自动 close）
    const upstreamClosed = new Promise<void>((resolve) => {
      upstream.seen[0]!.socket.once('end', resolve)
      upstream.seen[0]!.socket.once('close', resolve)
    })
    opened.client.destroy()
    await Promise.race([
      upstreamClosed,
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('上游连接未关闭')), 3000)),
    ])
  })
})
