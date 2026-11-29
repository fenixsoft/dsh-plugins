/**
 * 独立高级搜索页（转向轮：用户指令 m00937「转向自己定制的高级搜索页面，
 * 不要再会话界面上修改元素」）。
 *
 * 形态：host 半 exact 路由 `GET /session-advanced-search` 直出自包含 HTML
 * （无外部依赖、无构建步骤；fenix-dsh-auth `/` 页面同姿势）。页面 UI 与
 * 定稿原型 specs/optimize-session-advanced-search/prototype/index.html
 * （Round 2）同源：DSH light 令牌、底部 composer（952px/28px 圆角）、
 * AI 分析步骤流面板、琥珀降级横幅、置信度条结果卡。
 *
 * 与原型的差异（诚实化，不保留假控件）：
 *   - 无左侧栏/聊天视图（本页即搜索页，独立于会话界面）；
 *   - 无预览模式切换（AI/机械形态由后端 degraded 决定，非人工切换）；
 *   - 无 scope/filter 假 chips 与 ws:/since:/in: 语法提示（后端不解析前缀，
 *     原型中为装饰；原型初始态 syntax-row 语法 chips 同此口径，不落地）；
 *   - 无初始态 recent-row「最近搜索」区块（原型内为「最近搜索」标签 + 3 个
 *     recent-chip 假数据装饰，本页无搜索历史数据面；恢复须先提供真实历史
 *     数据面，不以假数据形式回归）。
 *
 * 真实数据面（与 shared/protocol.ts 契约对齐）：
 *   POST /api/session-advanced-search/jobs        {query} → {jobId}
 *   GET  /api/session-advanced-search/jobs/:id    轮询：phase/progress[]/
 *                                                 results/degraded/
 *                                                 degradedReason/message
 *   DELETE /api/session-advanced-search/jobs/:id  中断（幂等）
 *
 * 跳回会话（同源缝）：结果卡点击 → localStorage['dsh.sessions.current']
 * = {"sessionId":...} → location '/' → workspace restoreSelection 打开该
 * 会话（dsh-client-store attachPersistence 直读写 raw JSON，bundle 实证）。
 *
 * 实现约束：模板串内不得出现反引号与 ${（页面 JS 全部单引号+拼接），保证
 * TS 模板字面量零转义；所有插值经 esc() 出 HTML。
 */
import { PAGE_PATH } from '../shared/protocol.js'

/** 页面 exact 路由路径（常量收口在 shared/protocol，client 入口按钮同源引用）。 */
export const PAGE_ROUTE = PAGE_PATH

/** 页面路由依赖（log 门面；测试桩对账面）。 */
export interface PageRouteDeps {
  readonly log: { warn(message: string): void }
}

/** 注册结果（注册/卸载对称）。 */
export interface RegisteredPageRoute {
  readonly dispose: () => void
}

/** webServer.register 缝的最小被消费面（与 routes.ts 同形）。 */
export interface WebServerSeam {
  register(route: { kind: 'exact' | 'prefix' | 'fallback'; path: string; handler: (req: unknown, res: unknown) => void | Promise<void> }): () => void
}

/** 注册独立页路由（exact 座位无冲突；GET 出页，其余 405）。 */
export function registerPageRoute(webServer: WebServerSeam, deps: PageRouteDeps): RegisteredPageRoute {
  const dispose = webServer.register({
    kind: 'exact',
    path: PAGE_ROUTE,
    handler: (req: unknown, res: unknown) => handlePageRequest(req, res),
  })
  if (typeof dispose !== 'function') {
    deps.log.warn(`session-advanced-search: register(${PAGE_ROUTE}) returned no disposer; route persists until reload`)
  }
  return {
    dispose: () => {
      if (typeof dispose === 'function') {
        try {
          dispose()
        } catch {
          // 注销异常尽力而为（与 routes.ts 同策略）。
        }
      }
    },
  }
}

function handlePageRequest(req: unknown, res: unknown): void {
  const r = req as { method?: string }
  const w = res as { writeHead(status: number, headers?: Record<string, string>): unknown; end(body?: string): unknown }
  if (r.method !== 'GET' && r.method !== 'HEAD') {
    const body = JSON.stringify({ error: 'method not allowed; use GET' })
    // RFC 7231：405 响应 MUST 生成 Allow 头声明该资源支持的方法。
    w.writeHead(405, { 'content-type': 'application/json; charset=utf-8', 'content-length': String(Buffer.byteLength(body)), allow: 'GET, HEAD' })
    w.end(body)
    return
  }
  const html = renderPageHtml()
  w.writeHead(200, {
    'cache-control': 'no-store',
    'content-type': 'text/html; charset=utf-8',
    /* 与 fenix-dsh-auth 直出页同口径加固：本页含内联脚本/样式与动态插值，
       CSP 作第二道防线；数据面仅同源 fetch/EventSource（connect-src），无
       外链资源与图片；预期被同源 iframe 嵌入，故 frame-ancestors 'self'。 */
    'content-security-policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src data:; frame-ancestors 'self'",
    'referrer-policy': 'same-origin',
    'x-content-type-options': 'nosniff',
    'content-length': String(Buffer.byteLength(html)),
  })
  w.end(r.method === 'HEAD' ? undefined : html)
}

/** 渲染整页 HTML（自包含；与定稿原型 Round 2 同源样式）。 */
export function renderPageHtml(): string {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>高级搜索 · DeepSeek Harness</title>
<style>
/* ===== DSH 真实主题令牌（dsh web 0.2.2-rc.1 真机 getComputedStyle 采集，双档）=====
   light 档 = 原令牌；dark 档 = 宿主 data-ds-theme-source="dark" 实测值
   （bg-base #151517 / layer-1 #232324 / markdown-code-block #1b1b1c / border
   白系低透 / link #7aaaff / warn-tertiary #27241f / success #22c55e 等）。
   派生档（ds-50/100/200 深蓝 tint、卡片阴影、琥珀描边）无同款宿主令牌，
   由对应 dark 值按宿主「低透明叠层」口径推导，注释逐项标注。 */
:root {
  --dsw-font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Helvetica Neue", Helvetica, Arial, sans-serif;
  --dsw-font-mono: ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace;
  --n-00: #ffffff; --n-50: #f9fafb; --n-60: #f5f6f7; --n-100: #ebeef2; --n-150: #e9ecf2;
  --n-300: #cfd3d6; --n-400: #adb2b8; --n-600: #81858c; --n-700: #61666b; --n-1000: #0f1115;
  --label-primary: var(--n-1000); --label-secondary: var(--n-700);
  --label-tertiary: var(--n-600); --label-caption: var(--n-400);
  --bg-base: var(--n-00); --bg-hover: var(--n-60);
  --divider: var(--n-100);
  --ds-500: #4176e6; --ds-400: #7aaaff; --ds-50: #edf3fe; --ds-100: #e4edfd; --ds-200: #d3e2ff;
  --amber-bg: #fff7e8; --amber-fg: #b45309; --amber-dot: #f59e0b;
  --red-fg: #b42318; --green-fg: #067647;
  --r-xs: 4px; --r-sm: 8px; --r-md: 12px; --r-lg: 16px;
  /* 派生态（模板内曾硬编码、dark 需换值的场面全部变量化） */
  --page-rgb: 249,250,251;            /* page-composer 渐变起点色 = --n-50 */
  --card-border: #00000029;           /* composer 卡片描边（border-l4 light） */
  --card-shadow: 0 1px 3px rgba(15,17,21,.05);
  --card-shadow-s: 0 1px 2px rgba(15,17,21,.04);
  --done-bg: #ecfdf3;                 /* status-pill.done 底 */
  --amber-border: #fde3b7;            /* 降级横幅/amber 按钮描边 */
  --amber-hover: #ffffff;             /* btn-amber:hover 底 */
  --amber-mono-bg: #ffffffb3;         /* db-d .mono 底 */
  --accent-hover: #3565cc;            /* send-btn:hover */
}
html[data-theme="dark"] {
  --n-00: #1b1b1c; --n-50: #151517; --n-60: #232324; --n-100: #ffffff0f; --n-150: #1f1f22;
  --n-300: #43454a; --n-400: #81858c; --n-600: #adb2b8; --n-700: #cfd3d6; --n-1000: #f9fafb;
  --bg-hover: #232324;
  --divider: #ffffff0f;
  --ds-500: #7aaaff; --ds-400: #9ec2ff; --ds-50: #7aaaff1f; --ds-100: #7aaaff33; --ds-200: #7aaaff4d;
  --amber-bg: #27241f; --amber-fg: #f7ad31; --amber-dot: #f59e0b;
  --red-fg: #f25a5a; --green-fg: #22c55e;
  --page-rgb: 27,27,28;
  --card-border: #ffffff1f;
  --card-shadow: 0 1px 3px rgba(0,0,0,.45);
  --card-shadow-s: 0 1px 2px rgba(0,0,0,.4);
  --done-bg: #22c55e1f;
  --amber-border: #f59e0b3d;
  --amber-hover: #2c2c2e;
  --amber-mono-bg: #ffffff1a;
  --accent-hover: #699ff2;
  color-scheme: dark;
}
* { margin: 0; padding: 0; box-sizing: border-box; }
html, body { height: 100%; }
body { font-family: var(--dsw-font-family); font-size: 13px; line-height: 20px; color: var(--label-primary); background: var(--bg-base); overflow: hidden; -webkit-font-smoothing: antialiased; }
button { font-family: inherit; border: none; background: none; cursor: pointer; color: inherit; }
svg { display: block; flex: none; }
.icon-btn { width: 24px; height: 24px; display: inline-flex; align-items: center; justify-content: center; border-radius: var(--r-sm); color: var(--label-secondary); transition: background .12s ease, color .12s ease; }
.icon-btn:hover { background: var(--bg-hover); color: var(--label-primary); }
.icon-btn:focus-visible { outline: 2px solid var(--ds-500); outline-offset: 1px; }

/* ===== 页面骨架：全页搜索视图 ===== */
.page { height: 100vh; height: 100dvh; display: flex; flex-direction: column; background: var(--n-50); }
.page-header { flex: none; display: flex; align-items: center; gap: 10px; padding: 12px 20px; background: var(--bg-base); border-bottom: 1px solid var(--divider); }
.page-header .ttl { font-size: 15px; font-weight: 600; display: flex; align-items: center; gap: 8px; }
.page-header .ttl svg { color: var(--label-secondary); }
.scope-chip { display: inline-flex; align-items: center; gap: 4px; height: 24px; padding: 0 8px; border-radius: 999px; background: var(--n-100); color: var(--label-secondary); font-size: 12px; }
.page-header .spacer { flex: 1; }
.back-btn { height: 26px; padding: 0 10px; border-radius: var(--r-sm); font-size: 12px; color: var(--label-secondary); border: 1px solid var(--divider); background: var(--bg-base); display: inline-flex; align-items: center; gap: 5px; transition: all .12s ease; }
.back-btn:hover { border-color: var(--ds-200); color: var(--ds-500); }

.page-body { flex: 1; overflow-y: auto; padding: 14px 20px 24px; }

/* 底部输入区（对齐 DSH 会话 composer：max 952px / 28px / 底部渐变座）*/
.page-composer { flex: none; position: relative; background: linear-gradient(180deg, rgba(var(--page-rgb),0) 0px, var(--n-50) 36px); padding: 10px 20px 14px; }
.composer-card { width: min(calc(100% - 16px), 952px); margin: 0 auto; background: var(--bg-base); border: 1px solid var(--card-border); border-radius: 28px; padding: 8px 10px 8px 16px; box-shadow: var(--card-shadow); transition: border-color .15s ease, box-shadow .15s ease; display: flex; flex-direction: column; gap: 6px; }
.composer-card:focus-within { border-color: var(--ds-400); box-shadow: 0 0 0 3px var(--ds-100); }
.composer-row { display: flex; align-items: center; gap: 8px; }
.composer-row .q-ic { color: var(--label-caption); }
.composer-row input { flex: 1; border: none; outline: none; font: inherit; font-size: 13px; color: var(--label-primary); background: none; }
.composer-row input::placeholder { color: var(--label-caption); }
.send-btn { width: 32px; height: 32px; flex: none; border-radius: 50%; background: var(--ds-500); color: #fff; display: inline-flex; align-items: center; justify-content: center; transition: background .12s ease, opacity .12s ease, transform .12s ease; }
.send-btn:hover { background: var(--accent-hover); }
.send-btn:active { transform: scale(.96); }
.send-btn:disabled { opacity: .4; cursor: default; }
.composer-meta { display: flex; align-items: center; gap: 8px; }
.composer-meta .hint { margin-left: auto; font-size: 12px; color: var(--label-caption); }
.composer-meta .hint kbd { font-family: var(--dsw-font-mono); font-size: 11px; background: var(--n-100); border-radius: 4px; padding: 1px 5px; }

/* AI 分析面板（Agent 对话风格）*/
.ai-panel { background: var(--bg-base); border: 1px solid var(--divider); border-radius: var(--r-lg); margin-bottom: 14px; overflow: hidden; box-shadow: var(--card-shadow-s); animation: viewIn .2s ease; }
@keyframes viewIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
.ai-panel-head { display: flex; align-items: center; gap: 8px; padding: 10px 14px; border-bottom: 1px solid var(--divider); background: linear-gradient(180deg, var(--ds-50), var(--bg-base)); }
.ai-panel-head .ai-ic { color: var(--ds-500); }
.ai-panel-head .ai-ttl { font-size: 13px; font-weight: 600; }
.status-pill { display: inline-flex; align-items: center; gap: 6px; height: 22px; padding: 0 9px; border-radius: 999px; font-size: 12px; }
.status-pill.run { background: var(--ds-50); color: var(--ds-500); }
.status-pill.done { background: var(--done-bg); color: var(--green-fg); }
.status-pill.fail { background: var(--amber-bg); color: var(--amber-fg); }
.status-pill .dot { width: 6px; height: 6px; border-radius: 50%; }
.status-pill.run .dot { background: var(--ds-500); animation: pulse 1.2s ease infinite; }
.status-pill.done .dot { background: var(--green-fg); }
.status-pill.fail .dot { background: var(--amber-dot); }
@keyframes pulse { 0%,100% { opacity: 1; transform: scale(1); } 50% { opacity: .35; transform: scale(.8); } }
.ai-panel-head .spacer { flex: 1; }
.btn-ghost { height: 24px; padding: 0 9px; border-radius: var(--r-xs); font-size: 12px; color: var(--label-secondary); display: inline-flex; align-items: center; gap: 5px; transition: all .12s ease; }
.btn-ghost:hover { background: var(--bg-hover); color: var(--label-primary); }
.btn-ghost.stop { color: var(--red-fg); }
.progress-track { height: 3px; background: var(--n-100); }
.progress-bar { height: 100%; width: 0%; background: linear-gradient(90deg, var(--ds-400), var(--ds-500)); border-radius: 0 3px 3px 0; transition: width .4s ease; }
.ai-steps { padding: 6px 0; }
.step { display: flex; gap: 10px; padding: 7px 14px; align-items: flex-start; animation: viewIn .25s ease; }
.step .st-ic { margin-top: 2px; color: var(--label-caption); }
.step.ok .st-ic { color: var(--green-fg); }
.step.run .st-ic { color: var(--ds-500); }
.step.fail .st-ic { color: var(--red-fg); }
.step .st-body { flex: 1; min-width: 0; }
.step .st-l1 { font-size: 13px; color: var(--label-primary); }
.step.run .st-l1 { color: var(--ds-500); }
.step.fail .st-l1 { color: var(--amber-fg); }
.step .st-l2 { font-size: 12px; line-height: 16px; color: var(--label-tertiary); margin-top: 1px; overflow-wrap: anywhere; }
.step .st-l2 .mono, .mono { font-family: var(--dsw-font-mono); font-size: 11.5px; }
.step .st-time { font-size: 11px; color: var(--label-caption); margin-top: 2px; font-family: var(--dsw-font-mono); }
.streaming-dots { display: inline-flex; gap: 3px; margin-left: 6px; vertical-align: 1px; }
.streaming-dots i { width: 4px; height: 4px; border-radius: 50%; background: var(--ds-400); animation: pulse 1s ease infinite; }
.streaming-dots i:nth-child(2) { animation-delay: .15s; }
.streaming-dots i:nth-child(3) { animation-delay: .3s; }
.detail-toggle { padding: 4px 14px 10px; }
.detail-body { padding: 8px 14px 12px 38px; }
.log-line { font-family: var(--dsw-font-mono); font-size: 11px; line-height: 18px; color: var(--label-tertiary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.log-line .ts { color: var(--label-caption); margin-right: 8px; }
.log-line.warn { color: var(--amber-fg); }

/* 降级横幅 */
.degrade-banner { display: flex; gap: 10px; align-items: flex-start; background: var(--amber-bg); border: 1px solid var(--amber-border); border-radius: var(--r-md); padding: 10px 12px; margin-bottom: 14px; animation: viewIn .2s ease; }
.degrade-banner svg { color: var(--amber-dot); margin-top: 1px; }
.degrade-banner .db-body { flex: 1; }
.degrade-banner .db-t { font-size: 13px; font-weight: 600; color: var(--amber-fg); }
.degrade-banner .db-d { font-size: 12px; line-height: 17px; color: var(--amber-fg); opacity: .85; margin-top: 2px; }
.degrade-banner .db-d .mono { background: var(--amber-mono-bg); border-radius: 4px; padding: 0 4px; }
.degrade-banner .db-actions { display: flex; gap: 8px; margin-top: 8px; }
.btn-amber { height: 26px; padding: 0 10px; border-radius: var(--r-sm); font-size: 12px; background: var(--bg-base); border: 1px solid var(--amber-border); color: var(--amber-fg); display: inline-flex; align-items: center; gap: 5px; transition: all .12s ease; }
.btn-amber:hover { background: var(--amber-hover); border-color: var(--amber-dot); }

/* 结果区 */
.results-head { display: flex; align-items: baseline; gap: 8px; padding: 2px 2px 10px; }
.results-head .r-ttl { font-size: 12px; font-weight: 600; color: var(--label-secondary); letter-spacing: .3px; }
.results-head .r-cnt { font-size: 12px; color: var(--label-caption); }
.results-head .sort-by { margin-left: auto; display: inline-flex; align-items: center; gap: 4px; font-size: 12px; color: var(--label-tertiary); }
.result-card { background: var(--bg-base); border: 1px solid var(--divider); border-radius: var(--r-md); padding: 12px 14px; margin-bottom: 8px; cursor: pointer; transition: border-color .12s ease, box-shadow .12s ease, transform .12s ease; animation: viewIn .25s ease backwards; }
.result-card:hover { border-color: var(--ds-200); box-shadow: var(--card-shadow-s); transform: translateY(-1px); }
.rc-top { display: flex; align-items: center; gap: 8px; }
.rc-title { font-size: 13px; font-weight: 600; color: var(--label-primary); flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.conf { display: inline-flex; align-items: center; gap: 6px; flex: none; }
.conf .c-track { width: 64px; height: 4px; border-radius: 2px; background: var(--n-100); overflow: hidden; }
.conf .c-fill { height: 100%; border-radius: 2px; background: linear-gradient(90deg, var(--ds-400), var(--ds-500)); width: 0%; transition: width .6s ease; }
.conf .c-val { font-family: var(--dsw-font-mono); font-size: 11px; color: var(--ds-500); width: 30px; text-align: right; }
.conf.mech .c-fill { background: var(--n-300); }
.conf.mech .c-val { color: var(--label-tertiary); }
.rc-meta { display: flex; align-items: center; gap: 10px; margin-top: 6px; font-size: 12px; line-height: 16px; color: var(--label-caption); flex-wrap: wrap; }
.rc-meta .ws-chip { display: inline-flex; align-items: center; gap: 4px; font-family: var(--dsw-font-mono); font-size: 11px; color: var(--label-tertiary); background: var(--n-60); border-radius: 5px; padding: 1px 6px; }
.rc-meta .dot-sep { width: 3px; height: 3px; border-radius: 50%; background: var(--n-300); }
.rc-reason { display: flex; gap: 6px; align-items: flex-start; margin-top: 6px; font-size: 12px; color: var(--label-secondary); }
.rc-reason svg { color: var(--label-caption); margin-top: 2px; }
.rc-kw { display: flex; gap: 4px; align-items: center; margin-top: 6px; }
.rc-kw .kw-label { font-size: 11px; color: var(--label-caption); }
.match-kw { display: inline-flex; gap: 4px; }
.match-kw span { background: var(--n-100); border-radius: 4px; padding: 0 5px; font-size: 11px; font-family: var(--dsw-font-mono); color: var(--label-secondary); }
.rc-empty { text-align: center; color: var(--label-tertiary); padding: 32px 0; }
.msg-banner { background: var(--bg-base); border: 1px solid var(--divider); border-radius: var(--r-md); padding: 12px 14px; margin-bottom: 14px; color: var(--label-secondary); font-size: 12px; }

/* 初始态 */
.initial-state { padding: 48px 0 0; text-align: center; color: var(--label-tertiary); animation: viewIn .2s ease; }
.initial-state .big-ic { margin: 0 auto 12px; width: 44px; height: 44px; border-radius: var(--r-md); background: var(--bg-base); border: 1px solid var(--divider); display: flex; align-items: center; justify-content: center; color: var(--label-caption); box-shadow: var(--card-shadow-s); }
.initial-state .h { font-size: 14px; font-weight: 600; color: var(--label-secondary); margin-bottom: 4px; }
.initial-state .d { font-size: 12px; color: var(--label-caption); }

::-webkit-scrollbar { width: 8px; height: 8px; }
::-webkit-scrollbar-thumb { background: var(--n-300); border-radius: 4px; border: 2px solid transparent; background-clip: content-box; }
::-webkit-scrollbar-track { background: transparent; }
.spinner { animation: spin 1s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
</style>
<script>
/* 早执行 boot（防首帧错档闪烁）：主题档与语言档先于 body 渲染落到 <html>。
   ① URL ?theme=dark|light / ?locale=en|zh（client 半创建 iframe 时已知档即拼入）；
   ② 兜底同源直读宿主 <html> 属性（data-ds-theme-source / lang——dsh web
      同步主题与语言档的真实挂点，真机实证）；③ 再兜底 zh / 不设主题档。
   实时变化由页尾主脚本 message 监听（fenix-theme / fenix-locale）接管。 */
(function () {
  var m = String(location.search).match(/[?&]theme=([a-z]+)/);
  var th = m && (m[1] === 'dark' || m[1] === 'light') ? m[1] : null;
  if (!th) {
    try { var pth = window.parent.document.documentElement.getAttribute('data-ds-theme-source'); if (pth === 'dark' || pth === 'light') th = pth; } catch (e) { /* 跨源宿主：兜底不设档 */ }
  }
  if (th) document.documentElement.setAttribute('data-theme', th);
  var lm = String(location.search).match(/[?&]locale=([A-Za-z_-]+)/);
  var loc = lm ? lm[1] : null;
  if (loc !== 'en' && loc !== 'en-US' && loc !== 'zh' && loc !== 'zh-CN') {
    try { loc = window.parent.document.documentElement.getAttribute('lang'); } catch (e) { loc = null; }
  }
  document.documentElement.lang = (loc === 'en' || loc === 'en-US') ? 'en-US' : 'zh-CN';
})();
</script>
</head>
<body>
<div class="page">
  <header class="page-header">
    <div class="ttl">
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><path d="M6.58727 11.8586C9.55061 11.8586 11.9529 9.45637 11.9529 6.49304C11.9529 3.5297 9.55061 1.12744 6.58727 1.12744C3.62394 1.12744 1.22168 3.5297 1.22168 6.49304C1.22168 9.45637 3.62394 11.8586 6.58727 11.8586Z"/><path d="M10.2991 10.3933L14.7783 14.8725"/><path d="M8 4.2V7.8" stroke-width="1.1"/><path d="M6.2 6H9.8" stroke-width="1.1"/></svg>
      <span id="ttlText">高级搜索</span>
    </div>
    <span class="scope-chip" id="scopeChip">全部工作区</span>
    <span class="spacer"></span>
    <button class="back-btn" id="backBtn" title="返回会话界面">
      <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" aria-hidden="true"><path d="M11.7256 2.77441C12.5538 2.77469 13.2256 3.44616 13.2256 4.27441V10.1416H12.2256V4.27441C12.2256 3.99844 12.0015 3.77469 11.7256 3.77441H5.7207V2.77441H11.7256Z"/><path d="M2.77441 13.2255L12.3756 3.62427"/></svg>
      <span id="backBtnText">返回会话</span>
    </button>
  </header>

  <div class="page-body" id="pageBody">
    <div class="initial-state" id="initialState">
      <div class="big-ic">
        <svg width="20" height="20" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><path d="M6.58727 11.8586C9.55061 11.8586 11.9529 9.45637 11.9529 6.49304C11.9529 3.5297 9.55061 1.12744 6.58727 1.12744C3.62394 1.12744 1.22168 3.5297 1.22168 6.49304C1.22168 9.45637 3.62394 11.8586 6.58727 11.8586Z"/><path d="M10.2991 10.3933L14.7783 14.8725"/><path d="M8 4.2V7.8" stroke-width="1.1"/><path d="M6.2 6H9.8" stroke-width="1.1"/></svg>
      </div>
      <div class="h" id="initialH">用自然语言搜索历史会话</div>
      <div class="d" id="initialD">先机械预筛，再由 AI 按语义相关性排序；分析过程实时可见，随时可中断</div>
    </div>
    <div id="dynamicArea"></div>
  </div>

  <footer class="page-composer">
    <div class="composer-card">
      <div class="composer-row">
        <span class="q-ic">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><path d="M6.58727 11.8586C9.55061 11.8586 11.9529 9.45637 11.9529 6.49304C11.9529 3.5297 9.55061 1.12744 6.58727 1.12744C3.62394 1.12744 1.22168 3.5297 1.22168 6.49304C1.22168 9.45637 3.62394 11.8586 6.58727 11.8586Z"/><path d="M10.2991 10.3933L14.7783 14.8725"/></svg>
        </span>
        <input id="queryInput" placeholder="描述你想找的会话内容，例如「上周调试登录超时的会话」" autocomplete="off">
        <button class="send-btn" id="runBtn" title="搜索（Enter）">
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><path d="M6.97211 1.94476C7.55785 1.35914 8.50767 1.35919 9.09343 1.94476L13.921 6.77228L13.2138 7.47939L8.38632 2.65187C8.19108 2.45682 7.87443 2.45677 7.67922 2.65187L2.74397 7.58711L2.03687 6.88L6.97211 1.94476Z"/><path d="M7.97571 14.5732L8.02421 2.34139"/></svg>
        </button>
      </div>
      <div class="composer-meta">
        <span class="hint" id="composerHint"><kbd>Enter</kbd> 搜索 · 点击结果卡跳回对应会话</span>
      </div>
    </div>
  </footer>
</div>

<script>
"use strict";
/* ===== 官方图标（dsh-client-ui-primitives 0.2.2-rc.1 原样几何）===== */
var ICONS = {
  search: function (sw) { return '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="' + sw + '" aria-hidden="true"><path d="M6.58727 11.8586C9.55061 11.8586 11.9529 9.45637 11.9529 6.49304C11.9529 3.5297 9.55061 1.12744 6.58727 1.12744C3.62394 1.12744 1.22168 3.5297 1.22168 6.49304C1.22168 9.45637 3.62394 11.8586 6.58727 11.8586Z"/><path d="M10.2991 10.3933L14.7783 14.8725"/></svg>'; },
  check: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" aria-hidden="true"><path d="M12.5303 6.53027L8.80273 10.2578C8.54967 10.5109 8.31796 10.7439 8.10645 10.9141C7.88375 11.0932 7.616 11.2602 7.27344 11.3145C7.09229 11.3431 6.90771 11.3431 6.72656 11.3145C6.384 11.2602 6.11625 11.0932 5.89355 10.9141C5.68204 10.7439 5.45033 10.5109 5.19727 10.2578L3.46973 8.53027L4.53027 7.46973L6.25781 9.19727C6.53457 9.47402 6.70036 9.63859 6.83398 9.74609C6.95637 9.84453 6.98241 9.83644 6.96094 9.83301C6.98679 9.83709 7.01321 9.83709 7.03906 9.83301C7.01759 9.83644 7.04363 9.84453 7.16602 9.74609C7.29964 9.63859 7.46543 9.47402 7.74219 9.19727L11.4697 5.46973L12.5303 6.53027Z"/><path d="M14.5996 8C14.5996 4.35492 11.6451 1.40039 8 1.40039C4.35492 1.40039 1.40039 4.35492 1.40039 8C1.40039 11.6451 4.35492 14.5996 8 14.5996C11.6451 14.5996 14.5996 11.6451 14.5996 8ZM15.9004 8C15.9004 12.363 12.363 15.9004 8 15.9004C3.63695 15.9004 0.0996094 12.363 0.0996094 8C0.0996094 3.63695 3.63695 0.0996094 8 0.0996094C12.363 0.0996094 15.9004 8 15.9004 8Z"/></svg>',
  warn: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" aria-hidden="true"><path d="M6.87 2.6a1.33 1.33 0 0 1 2.26 0l5.34 9.33A1.33 1.33 0 0 1 13.33 14H2.67a1.33 1.33 0 0 1-1.14-2.07Z"/><path d="M8 6v3m0 2.33h.01"/></svg>',
  refresh: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><path d="M14.5001 8C14.5 9.28552 14.1188 10.5422 13.4045 11.611C12.6903 12.6799 11.6752 13.5129 10.4875 14.0049C9.29982 14.4968 7.99295 14.6255 6.73212 14.3747C5.4713 14.124 4.31314 13.505 3.4041 12.596C2.49514 11.687 1.87614 10.5288 1.62537 9.26798C1.37459 8.00716 1.50331 6.70028 1.99525 5.51261C2.48719 4.32494 3.32025 3.30981 4.3891 2.59557C5.45795 1.88134 6.71458 1.50008 8.0001 1.5C9.9001 1.5 11.7001 2.3 13.0001 3.6L14.5001 5.1"/><path d="M14.4999 1.5V5.1H10.8999"/></svg>',
  stop: '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><path d="M12.5 2.5H3.5C2.94772 2.5 2.5 2.94772 2.5 3.5V12.5C2.5 13.0523 2.94772 13.5 3.5 13.5H12.5C13.0523 13.5 13.5 13.0523 13.5 12.5V3.5C13.5 2.94772 13.0523 2.5 12.5 2.5Z"/></svg>',
  sparkle: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><path d="M5.875 3C5.875 6.33333 7.54167 8 10.875 8C7.54167 8 5.875 9.66667 5.875 13C5.875 9.66667 4.20833 8 0.875 8C4.20833 8 5.875 6.33333 5.875 3Z"/><path d="M12.375 1.55823C12.375 3.39156 13.2917 4.30823 15.125 4.30823C13.2917 4.30823 12.375 5.22489 12.375 7.05823C12.375 5.22489 11.4583 4.30823 9.625 4.30823C11.4583 4.30823 12.375 3.39156 12.375 1.55823Z"/><path d="M12.375 10.4418C12.375 11.7751 13.0417 12.4418 14.375 12.4418C13.0417 12.4418 12.375 13.1084 12.375 14.4418C12.375 13.1084 11.7083 12.4418 10.375 12.4418C11.7083 12.4418 12.375 11.7751 12.375 10.4418Z"/></svg>',
  archive: '<svg width="12" height="12" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.1" aria-hidden="true"><path d="M13.5 2.5H2.5C1.94772 2.5 1.5 2.94772 1.5 3.5V4.5C1.5 5.05228 1.94772 5.5 2.5 5.5H13.5C14.0523 5.5 14.5 5.05228 14.5 4.5V3.5C14.5 2.94772 14.0523 2.5 13.5 2.5Z"/><path d="M2.5 5.5V13.5C2.5 13.7652 2.60536 14.0196 2.79289 14.2071C2.98043 14.3946 3.23478 14.5 3.5 14.5H12.5C12.7652 14.5 13.0196 14.3946 13.2071 14.2071C13.3946 14.0196 13.5 13.7652 13.5 13.5V5.5"/><path d="M6.5 9.5H9.5"/></svg>',
  clock: '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" aria-hidden="true"><path d="M8.11646 4.78442V8.03442L10.6165 9.53442"/><path d="M8.11646 13.4094C11.154 13.4094 13.6165 10.947 13.6165 7.90942C13.6165 4.87186 11.154 2.40942 8.11646 2.40942C5.07889 2.40942 2.61646 4.87186 2.61646 7.90942C2.61646 10.947 5.07889 13.4094 8.11646 13.4094Z"/></svg>',
  rightUp: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" aria-hidden="true"><path d="M11.7256 2.77441C12.5538 2.77469 13.2256 3.44616 13.2256 4.27441V10.1416H12.2256V4.27441C12.2256 3.99844 12.0015 3.77469 11.7256 3.77441H5.7207V2.77441H11.7256Z"/><path d="M2.77441 13.2255L12.3756 3.62427"/></svg>',
  chevron: '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><path d="M6 12L9.29289 8.70711C9.68342 8.31658 9.68342 7.68342 9.29289 7.29289L6 4"/></svg>',
  /* [fenix-ignore:6c97dc4a0f16] 现行实现无 fenix-sas-spin 死类：spinner 旋转由本 path 外层 svg 的 .spinner 类 + @keyframes spin（见上方样式）单一 CSS 驱动 */
  spinner: '<svg class="spinner" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><path d="M8 1.5A6.5 6.5 0 1 1 1.5 8" stroke-linecap="round"/><circle cx="8" cy="8" r="6.5" stroke-opacity=".2"/></svg>',
  x: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" aria-hidden="true"><path d="M2.5 2.5L13.5 13.5"/><path d="M13.5 2.5L2.5 13.5"/></svg>'
};

/* ===== 端点与文案 ===== */
var API = '/api/session-advanced-search/jobs';

/* ===== i18n（宿主语言档跟随；与 bridge 菜单词典同款 [zh,en] 单源）=====
   档位：head boot script 已按 ?locale= / 宿主 lang 落 <html lang>；此处重读
   同源决定 LOC，后续经 fenix-locale message 实时切档（applyI18n 静态面 +
   refreshDoneI18n 已完成结果面；运行中面板由下一帧渲染自愈）。 */
var T = {
  zh: {
    'page.title': '高级搜索 · DeepSeek Harness',
    'header.ttl': '高级搜索',
    'scope.chip': '全部工作区',
    'back.title': '返回会话界面',
    'back.btn': '返回会话',
    'initial.h': '用自然语言搜索历史会话',
    'initial.d': '先机械预筛，再由 AI 按语义相关性排序；分析过程实时可见，随时可中断',
    'input.placeholder': '描述你想找的会话内容，例如「上周调试登录超时的会话」',
    'run.title': '搜索（Enter）',
    'composer.hint': '<kbd>Enter</kbd> 搜索 · 点击结果卡跳回对应会话',
    'ai.title': 'AI 语义分析',
    'pill.preparing': '准备中',
    'pill.analyzing': '分析中',
    'pill.doneAi': 'AI 分析完成',
    'pill.doneMech': '机械搜索 · 已完成',
    'pill.fail': '失败',
    'pill.auth': '未登录',
    'pill.cancelled': '已中断',
    'detail.toggle': '详细信息',
    'action.stop': '中断',
    'step.collecting': '收集与解析会话内容',
    'step.filtering': '机械预筛候选会话',
    'step.analyzing': 'AI 语义分析',
    'step.analyzing.run': '调用 AI 语义分析',
    'step.done': '整理搜索结果',
    'degraded.llm-missing': 'LLM 分析服务不可用，已按机械匹配排序',
    'degraded.credential-missing': '分析模型路由缺少凭证，已按机械匹配排序',
    'degraded.timeout': '分析超时，守卫已中断等待，已按机械匹配排序',
    'degraded.call-failed': '模型调用失败，已按机械匹配排序',
    'degraded.parse-failed': '分析输出解析失败，已按机械匹配排序',
    'degraded.fallback': 'LLM 分析不可用，已按机械匹配排序',
    'detail.credential-missing': '请在 DSH「设置 → 模型」为分析模型路由的 provider 配置凭证（环境变量或凭据库）后重试。',
    'banner.cause': '原因：',
    'action.goConfig': '返回主界面，前往「设置 → 模型」',
    'action.retryAiOnly': '仅重试 AI 分析',
    'action.retryAi': '重试 AI 分析',
    'action.goLogin': '打开 DSH 登录',
    'results.title': '搜索结果',
    'results.countSuffix': ' 个会话',
    'results.sortAi': '按 AI 相关性排序',
    'results.sortMech': '按机械匹配排序',
    'results.empty': '未找到匹配的会话',
    'card.mechPrefix': '机械匹配 · ',
    'card.sortAi': 'AI 相关性排序',
    'card.sortMech': '机械匹配排序',
    'card.kw': '命中',
    'card.noTitle': '(无标题会话)',
    'card.ungrouped': '(未归组)',
    'time.today': '今天 ',
    'time.yesterday': '昨天 ',
    'err.timeout': '请求超时（30 秒无响应），请稍后重试',
    'err.auth': '未登录或会话已过期：请先打开 DSH 主界面登录后再使用本页',
    'err.createShape': '任务创建响应异常，请稍后重试',
    'err.badPayload': '任务状态载荷形状非法',
    'err.searchFailed': '搜索失败',
    'fail.bannerPrefix': '搜索失败：',
    'mark.aiFailed': 'AI 分析失败',
    'mark.aiCancelled': 'AI 分析已中断'
  },
  en: {
    'page.title': 'Advanced Search · DeepSeek Harness',
    'header.ttl': 'Advanced Search',
    'scope.chip': 'All workspaces',
    'back.title': 'Back to session view',
    'back.btn': 'Back to sessions',
    'initial.h': 'Search session history in natural language',
    'initial.d': 'Mechanical prefilter first, then AI semantic relevance ranking; analysis streams live and can be interrupted anytime',
    'input.placeholder': 'Describe the sessions you are looking for, e.g. "debugging a login timeout last week"',
    'run.title': 'Search (Enter)',
    'composer.hint': '<kbd>Enter</kbd> to search · click a result card to jump back to that session',
    'ai.title': 'AI semantic analysis',
    'pill.preparing': 'Preparing',
    'pill.analyzing': 'Analyzing',
    'pill.doneAi': 'AI analysis complete',
    'pill.doneMech': 'Mechanical search · done',
    'pill.fail': 'Failed',
    'pill.auth': 'Not signed in',
    'pill.cancelled': 'Interrupted',
    'detail.toggle': 'Details',
    'action.stop': 'Stop',
    'step.collecting': 'Collecting and parsing sessions',
    'step.filtering': 'Mechanical candidate prefilter',
    'step.analyzing': 'AI semantic analysis',
    'step.analyzing.run': 'Running AI semantic analysis',
    'step.done': 'Organizing results',
    'degraded.llm-missing': 'LLM analysis service unavailable, sorted by mechanical match',
    'degraded.credential-missing': 'Analysis model route has no credentials, sorted by mechanical match',
    'degraded.timeout': 'Analysis timed out (guard interrupted the wait), sorted by mechanical match',
    'degraded.call-failed': 'Model call failed, sorted by mechanical match',
    'degraded.parse-failed': 'Failed to parse analysis output, sorted by mechanical match',
    'degraded.fallback': 'LLM analysis unavailable, sorted by mechanical match',
    'detail.credential-missing': 'Configure credentials (environment variables or the credential store) for the analysis model route provider in DSH "Settings → Models", then retry.',
    'banner.cause': 'Cause: ',
    'action.goConfig': 'Back to home, then "Settings → Models"',
    'action.retryAiOnly': 'Retry AI analysis only',
    'action.retryAi': 'Retry AI analysis',
    'action.goLogin': 'Open DSH sign-in',
    'results.title': 'Results',
    'results.countSuffix': ' sessions',
    'results.sortAi': 'Sorted by AI relevance',
    'results.sortMech': 'Sorted by mechanical match',
    'results.empty': 'No matching sessions',
    'card.mechPrefix': 'Mechanical match · ',
    'card.sortAi': 'AI relevance ranking',
    'card.sortMech': 'Mechanical match ranking',
    'card.kw': 'Matched',
    'card.noTitle': '(untitled session)',
    'card.ungrouped': '(ungrouped)',
    'time.today': 'Today ',
    'time.yesterday': 'Yesterday ',
    'err.timeout': 'Request timed out (no response for 30s), please retry',
    'err.auth': 'Not signed in or session expired: sign in from the DSH main UI first, then use this page',
    'err.createShape': 'Unexpected job creation response, please retry',
    'err.badPayload': 'Job status payload has an invalid shape',
    'err.searchFailed': 'Search failed',
    'fail.bannerPrefix': 'Search failed: ',
    'mark.aiFailed': 'AI analysis failed',
    'mark.aiCancelled': 'AI analysis interrupted'
  }
};
var LOC = 'zh';
function tr(key) {
  var row = T[LOC];
  if (row && row[key] !== undefined) return row[key];
  return T.zh[key];
}
function normalizeLoc(v) {
  return (v === 'en' || v === 'en-US' || v === 'en_US') ? 'en' : ((v === 'zh' || v === 'zh-CN' || v === 'zh_CN') ? 'zh' : null);
}
var STREAM_DOTS = '<span class="streaming-dots"><i></i><i></i><i></i></span>';

/* 静态文案面整体刷写（id 锚点见静态 HTML 包装）。 */
function applyI18n() {
  var el;
  document.documentElement.lang = LOC === 'en' ? 'en-US' : 'zh-CN';
  document.title = tr('page.title');
  if ((el = $('#ttlText'))) el.textContent = tr('header.ttl');
  if ((el = $('#scopeChip'))) el.textContent = tr('scope.chip');
  if ((el = $('#backBtnText'))) el.textContent = tr('back.btn');
  if ((el = $('#backBtn'))) el.title = tr('back.title');
  if ((el = $('#initialH'))) el.textContent = tr('initial.h');
  if ((el = $('#initialD'))) el.textContent = tr('initial.d');
  if ((el = $('#queryInput'))) el.placeholder = tr('input.placeholder');
  if ((el = $('#runBtn'))) el.title = tr('run.title');
  if ((el = $('#composerHint'))) el.innerHTML = tr('composer.hint');
}
/* boot 档位（head boot script 已落 <html lang>，此处对齐内层状态）。 */
LOC = normalizeLoc(document.documentElement.lang) || 'zh';
applyI18n();

/* 宿主实时通道（bridge themeFollow/localeFollow 的 iframe 侧契约镜像：
   {kind:'fenix-theme',theme} / {kind:'fenix-locale',locale}，仅认父窗口）。
   主题：换 data-theme attr（CSS 变量全档切换）。语言：静态面 + 已完成结果
   面即时重渲染；运行中面板/耗时 pill 由下一帧渲染自然换档（renderProgress
   增量协调按词典值比较后写、elapsedTimer 逐秒重写），失败横幅等下一次
   runSearch 自愈——有意取舍，不为此重建在途面板。 */
window.addEventListener('message', function (ev) {
  if (ev.source !== window.parent) return;
  var d = ev.data;
  if (!d || typeof d !== 'object') return;
  if (d.kind === 'fenix-theme' && (d.theme === 'dark' || d.theme === 'light')) {
    document.documentElement.setAttribute('data-theme', d.theme);
    return;
  }
  if (d.kind === 'fenix-locale') {
    var loc = normalizeLoc(d.locale);
    if (loc && loc !== LOC) {
      LOC = loc;
      applyI18n();
      refreshDoneI18n();
    }
  }
});

/* 语言切换时已完成态结果面重渲染（finishDone 缓存载荷；未见完成态则空转）。
   finishKind 区分「收尾进行中」与「已落终态」：beginFinish 置 finishingRun 起、
   终态分支写入 finishKind 前为收尾在途（其间迟到帧由 handleStatus 顶部闸门
   拦截），refresh 空转；已落 'done' 终态后语言切档即时重写降级横幅、结果卡与
   完成态 pill（fail/cancelled 横幅按既有取舍留待下一轮 runSearch 自愈）。 */
var lastDone = null;
var finishKind = null;
var doneElapsed = '';
function refreshDoneI18n() {
  if (!lastDone || finishKind !== 'done') return;
  var pill = $('#aiStatus');
  if (pill) pill.className = 'status-pill ' + (lastDone.degraded === true ? 'fail' : 'done');
  var pillText = $('#aiStatusText');
  if (pillText) pillText.textContent = lastDone.degraded === true ? tr('pill.doneMech') : tr('pill.doneAi') + ' · ' + doneElapsed + 's';
  var banner = document.querySelector('#dynamicArea .degrade-banner');
  if (banner && lastDone.degraded) {
    banner.outerHTML = degradeBannerHTML(lastDone.degradedReason, lastDone.degradedDetail);
  }
  var wrap = $('#resultsWrap');
  if (wrap) {
    wrap.innerHTML = resultsHTML(Array.isArray(lastDone.results) ? lastDone.results : [], lastDone.degraded === true);
    animateBars();
    bindAreaActions();
  }
}

/* ===== 状态 ===== */
var runToken = 0;
var jobId = null;
var pollTimer = null;
var elapsedTimer = null;
var t0 = 0;
var lastQuery = '';
var logs = [];
var detailOpen = false;
/* 日志增量对账键（最后一条已入 logs 的 progress 条目 step|detail|at）：
   host 对 progress[] 有界保留最近 50 条（protocol.ts PROGRESS_MAX_STEPS），
   淘汰启动后数组整体滑动、长度恒 50，数组下标对账在此场景失效。 */
var lastLogKey = '';
var finishingRun = false;

function $(sel) { return document.querySelector(sel); }
function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
function pad(n) { return n < 10 ? '0' + n : '' + n; }
function fmtTime(ms) {
  var d = new Date(ms);
  var now = new Date();
  var hm = pad(d.getHours()) + ':' + pad(d.getMinutes());
  if (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate()) return tr('time.today') + hm;
  var yest = new Date(now);
  yest.setDate(yest.getDate() - 1);
  if (d.getFullYear() === yest.getFullYear() && d.getMonth() === yest.getMonth() && d.getDate() === yest.getDate()) return tr('time.yesterday') + hm;
  var md = pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + hm;
  if (d.getFullYear() === now.getFullYear()) return md;
  return d.getFullYear() + '-' + md;
}

/* ===== API（同源 fetch；401 提示登录；30s 定时中止防请求悬挂锁死输入口）===== */
async function api(method, path, body) {
  /* 手动 AbortController+setTimeout（AbortSignal.timeout 较新，兼容面不稳）：
     请求悬挂（如反向代理黑洞）时 30s 后中止，走各调用点既有失败路径收尾——
     建任务 POST 落 runSearch catch→finishFail 复位 runBtn，DELETE 落各自
     尽力而为 catch，轮询 GET 落连续失败计数；不再等浏览器自行断开（可达
     数分钟）导致按钮持续禁用、中断停留「分析中」。
     计时器覆盖到 body 读取完成才清：fetch 在响应头到达即 settle，若此刻
     就清 timer，res.json() 读 body 悬挂（半开代理、网关截断）便无兜底，
     poll()/watchdogTick 的 await api 永不落定、串行自调度链全断（同
     fenix-dsh-auth fetchWithTimeout 根因口径）——故 json() 收口（含解析
     失败/超时中止）才清 timer；不读 body 的路径（fetch 失败、401）各自
     分支清理。 */
  var ctl = new AbortController();
  var timer = setTimeout(function () { ctl.abort(); }, 30000);
  var res;
  try {
    res = await fetch(path, {
      method: method,
      headers: body !== undefined ? { 'content-type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: ctl.signal
    });
  } catch (e) {
    clearTimeout(timer);
    /* 仅超时中止转可读文案；非中止网络异常保持原样传播（既有容错口径不变） */
    if (ctl.signal.aborted) throw new Error(tr('err.timeout'));
    throw e;
  }
  if (res.status === 401) {
    clearTimeout(timer); /* 401 不读 body，计时器在本分支清理 */
    var err = new Error(tr('err.auth'));
    err.authRequired = true;
    throw err;
  }
  var data = null;
  try {
    data = await res.json();
  } catch (e) {
    data = null;
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    var msg = (data && data.error) ? data.error : ('HTTP ' + res.status);
    throw new Error(msg);
  }
  return data;
}

/* ===== 载荷形状守卫（shared/protocol.ts parseJobStatus 同源最小移植）=====
   页面自包含无模块导入（头注释实现约束），故按 protocol.ts 同形状内联：
   GET 轮询与 SSE 帧消费前先过守卫，非法载荷不进渲染（漂移由契约测试对账）。 */
var SEARCH_PHASES = ['collecting', 'filtering', 'analyzing', 'done', 'error', 'cancelled'];
var SEARCH_DEGRADED_REASONS = ['llm-missing', 'credential-missing', 'timeout', 'call-failed', 'parse-failed'];
function isPlainObject(v) { return v !== null && typeof v === 'object'; }
function isCandidateRow(v) {
  if (!isPlainObject(v)) return false;
  if (typeof v.sessionId !== 'string' || v.sessionId.length === 0) return false;
  if (typeof v.title !== 'string' || typeof v.workspacePath !== 'string') return false;
  if (typeof v.activityTime !== 'number' || !isFinite(v.activityTime)) return false;
  if (typeof v.reason !== 'string') return false;
  if (typeof v.confidence !== 'number' || !isFinite(v.confidence) || v.confidence < 0 || v.confidence > 1) return false;
  if (v.degraded !== undefined && typeof v.degraded !== 'boolean') return false;
  return true;
}
function isProgressStep(v) {
  if (!isPlainObject(v)) return false;
  if (typeof v.step !== 'string' || v.step.length === 0) return false;
  if (v.detail !== undefined && typeof v.detail !== 'string') return false;
  if (typeof v.at !== 'number' || !isFinite(v.at)) return false;
  return true;
}
function parseJobStatus(v) {
  if (!isPlainObject(v)) return null;
  if (typeof v.jobId !== 'string' || v.jobId.length === 0) return null;
  if (SEARCH_PHASES.indexOf(v.phase) < 0) return null;
  if (v.results !== undefined) {
    if (!Array.isArray(v.results)) return null;
    for (var ri = 0; ri < v.results.length; ri++) { if (!isCandidateRow(v.results[ri])) return null; }
  }
  if (v.degraded !== undefined && typeof v.degraded !== 'boolean') return null;
  if (v.degradedReason !== undefined && SEARCH_DEGRADED_REASONS.indexOf(v.degradedReason) < 0) return null;
  if (v.degradedDetail !== undefined && typeof v.degradedDetail !== 'string') return null;
  if (v.progress !== undefined) {
    if (!Array.isArray(v.progress)) return null;
    for (var pi = 0; pi < v.progress.length; pi++) { if (!isProgressStep(v.progress[pi])) return null; }
  }
  if (v.message !== undefined && typeof v.message !== 'string') return null;
  return v;
}

/* ===== 面板渲染 ===== */
function stopTimers() {
  /* pollTimer 现持串行自调度的待触发 setTimeout 句柄（原 setInterval）：clearTimeout 即断自调度链 */
  if (pollTimer) { clearTimeout(pollTimer); pollTimer = null; }
  if (elapsedTimer) { clearInterval(elapsedTimer); elapsedTimer = null; }
  stopStatusStream();
}

function renderAiPanel() {
  return '<div class="ai-panel" id="aiPanel">'
    + '<div class="ai-panel-head">'
    + '<span class="ai-ic">' + ICONS.sparkle + '</span>'
    + '<span class="ai-ttl">' + esc(tr('ai.title')) + '</span>'
    + '<span class="status-pill run" id="aiStatus"><span class="dot"></span><span id="aiStatusText">' + esc(tr('pill.preparing')) + ' · 0.0s</span></span>'
    + '<span class="spacer"></span>'
    + '<button class="btn-ghost" id="detailToggle">' + esc(tr('detail.toggle')) + ' ' + ICONS.chevron + '</button>'
    + '<button class="btn-ghost stop" id="stopBtn">' + ICONS.stop + ' ' + esc(tr('action.stop')) + '</button>'
    + '</div>'
    + '<div class="progress-track"><div class="progress-bar" id="aiProgress"></div></div>'
    + '<div class="ai-steps" id="aiSteps"></div>'
    + '<div class="detail-body" id="detailBody" style="display:none"></div>'
    + '</div>';
}

function stepHTML(icon, l1, l2, cls, at) {
  var time = at ? '<span class="st-time">' + fmtTime(at) + '</span>' : '';
  return '<div class="step ' + (cls || '') + '">'
    + '<span class="st-ic">' + icon + '</span>'
    + '<span class="st-body"><span class="st-l1">' + l1 + '</span>'
    + (l2 ? '<span class="st-l2">' + l2 + '</span>' : '')
    + time + '</span></div>';
}

/* 按 host 推进点顺序渲染 progress[]：**增量协调**——已有行原位更新（类名/
   图标/标题/detail/时间），仅新增行追加 DOM，绝不整体重建（整体 innerHTML
   重建会重启 spinner CSS 动画 = 用户反馈的过程记录闪烁）。host 对
   progress[] 有界保留最近 50 条（protocol.ts PROGRESS_MAX_STEPS）：淘汰
   启动后数组整体滑动，本函数全字段（类名/图标/标题/detail/时间）比较后写
   的原位同步使行内容随滑移整体刷新，行为仍为「显示最近 50 条」；日志收集
   的对账（handleStatus）按条目内容键而非数组下标，滑移不冻结。 */
function renderProgress(progress, finished, failed) {
  var steps = $('#aiSteps');
  if (!steps) return;
  while (steps.children.length > progress.length) steps.removeChild(steps.lastChild);
  for (var i = 0; i < progress.length; i++) {
    var p = progress[i];
    var isLast = i === progress.length - 1;
    var inFlight = !finished && !failed && isLast;
    var failing = failed && isLast;
    var title = esc(tr('step.' + p.step) || p.step);
    var cls = failing ? 'fail' : (inFlight ? 'run' : 'ok');
    var icon = failing ? ICONS.x : (inFlight ? ICONS.spinner : ICONS.check);
    if (p.step === 'analyzing' && inFlight) {
      title = esc(tr('step.analyzing.run')) + STREAM_DOTS;
    }
    var detail = p.detail ? esc(p.detail) : '';
    var row = steps.children[i];
    if (!row) {
      steps.insertAdjacentHTML('beforeend', stepHTML(icon, title, detail, cls, p.at));
      continue;
    }
    /* 原位同步：仅变更字段落 DOM（比较后写，避免无谓重排/动画重启）。 */
    var wantCls = 'step ' + cls;
    if (row.className !== wantCls) row.className = wantCls;
    var ic = row.querySelector('.st-ic');
    if (ic && ic.innerHTML !== icon) ic.innerHTML = icon;
    var l1 = row.querySelector('.st-l1');
    if (l1 && l1.innerHTML !== title) l1.innerHTML = title;
    var l2 = row.querySelector('.st-l2');
    if (detail) {
      /* 比较用原始值 + textContent 纯文本口径：esc 产物含 &#39;/&quot; 时
         innerHTML 读回不转义引号、与写入串恒失配，优化退化为每轮无条件重写。 */
      if (l2) { if (l2.textContent !== p.detail) l2.textContent = p.detail; }
      else row.querySelector('.st-body').insertAdjacentHTML('beforeend', '<span class="st-l2">' + detail + '</span>');
    } else if (l2) {
      /* 数组下标复用的行可能换成了无 detail 的条目：必须移除旧详情节点，
         否则滑动窗口滑移后会残留上一条目的详情（张冠李戴）。 */
      l2.remove();
    }
    /* 时间戳同步（与 stepHTML 同构：at 为真值才渲染）：滑移后行复用为
       新条目，不同步则全部行时间停格在首次创建时的条目时刻。置于 l2
       处理之后以保持 st-body 内 l1→l2→time 的 DOM 顺序。 */
    var time = p.at ? fmtTime(p.at) : '';
    var tEl = row.querySelector('.st-time');
    if (time) {
      if (tEl) { if (tEl.textContent !== time) tEl.textContent = time; }
      else row.querySelector('.st-body').insertAdjacentHTML('beforeend', '<span class="st-time">' + time + '</span>');
    } else if (tEl) {
      /* 同上：条目无时间戳（at=0）时移除旧节点，避免滑移后残留上一条目时刻。 */
      tEl.remove();
    }
  }
  var pct = finished ? 100 : Math.min(12 + progress.length * 22, 90);
  var bar = $('#aiProgress');
  if (bar) bar.style.width = pct + '%';
}

function renderLogs() {
  var detail = $('#detailBody');
  if (!detail) return;
  /* T+ 以首条日志的 at（服务器推进打点，与步骤行 fmtTime(p.at) 同源）为基准
     计算真实耗时；不再按行号伪造。 */
  var base = (logs.length > 0 && typeof logs[0].at === 'number') ? logs[0].at : 0;
  var html = '';
  for (var i = 0; i < logs.length; i++) {
    var at = typeof logs[i].at === 'number' ? logs[i].at : base;
    html += '<div class="log-line ' + (logs[i].cls || '') + '"><span class="ts">T+' + Math.max(0, (at - base) / 1000).toFixed(1) + 's</span>' + esc(logs[i].text) + '</div>';
  }
  detail.innerHTML = html;
}

/* ===== 结果渲染 ===== */
function resultCard(r, i) {
  var degraded = r.degraded === true;
  var pct = Math.round(Math.min(r.confidence, 1) * 100);
  var confCls = degraded ? 'conf mech' : 'conf';
  var confVal = degraded ? (Math.round(r.confidence * 10) / 10).toFixed(1) : pct + '%';
  var reason = degraded
    ? '<span class="rc-reason">' + ICONS.search(1) + '<span>' + esc(tr('card.mechPrefix')) + esc(r.reason) + '</span></span>'
    : '<span class="rc-reason">' + ICONS.sparkle + '<span>' + esc(r.reason) + '</span></span>';
  var ws = r.workspacePath || tr('card.ungrouped');
  /* 命中关键词 chips 行（对齐定稿原型）：机械命中词非空才渲染（旧载荷无此
     字段时省略整行，向后兼容）。 */
  var kws = Array.isArray(r.matchedKeywords) ? r.matchedKeywords.filter(function (k) { return typeof k === 'string' && k.length > 0; }) : [];
  var kwRow = kws.length > 0
    ? '<div class="rc-kw"><span class="kw-label">' + esc(tr('card.kw')) + '</span><span class="match-kw">'
      + kws.map(function (k) { return '<span>' + esc(k) + '</span>'; }).join('') + '</span></div>'
    : '';
  return '<div class="result-card" data-session="' + esc(r.sessionId) + '" style="animation-delay:' + (i * 60) + 'ms">'
    + '<div class="rc-top"><span class="rc-title">' + esc(r.title || tr('card.noTitle')) + '</span>'
    + '<span class="' + confCls + '"><span class="c-track"><span class="c-fill" data-pct="' + pct + '"></span></span><span class="c-val">' + confVal + '</span></span></div>'
    + '<div class="rc-meta"><span class="ws-chip">' + ICONS.archive + esc(ws) + '</span>'
    + '<span class="dot-sep"></span><span>' + ICONS.clock + '</span><span>' + fmtTime(r.activityTime) + '</span>'
    + '<span class="dot-sep"></span><span>' + (degraded ? esc(tr('card.sortMech')) : esc(tr('card.sortAi'))) + '</span></div>'
    + reason + kwRow + '</div>';
}

function resultsHTML(results, degraded) {
  var head = '<div class="results-head"><span class="r-ttl">' + esc(tr('results.title')) + '</span><span class="r-cnt">' + results.length + esc(tr('results.countSuffix')) + '</span>'
    + '<span class="sort-by">' + (degraded ? ICONS.search(1) + esc(tr('results.sortMech')) : ICONS.sparkle + esc(tr('results.sortAi'))) + '</span></div>';
  if (results.length === 0) {
    return head + '<div class="rc-empty">' + esc(tr('results.empty')) + '</div>';
  }
  return head + results.map(resultCard).join('');
}

function degradeBannerHTML(reason, degradedDetail) {
  var text = tr('degraded.' + reason) || tr('degraded.fallback');
  /* 动态原因行（host 降级点拼装的 provider·model·根因 一句话）优先；静态
     DEGRADED_DETAIL 指引（凭证缺失配置路径）保留在其后。 */
  var cause = (typeof degradedDetail === 'string' && degradedDetail.length > 0) ? esc(degradedDetail) : '';
  var detail = tr('detail.' + reason) || '';
  var actions = '';
  if (reason === 'credential-missing') {
    /* 本页（独立页/iframe 宿主）无 uiWorkspace 设置导航缝：按知识页「不可用
       时降级为提示文案」口径，按钮退化为回主界面指引（措辞与 shared/
       protocol.ts credentialHint 一致），完整路径见 db-d 提示文案。 */
    actions = '<div class="db-actions">'
      + '<button class="btn-amber" id="goConfigBtn">' + ICONS.rightUp + ' ' + esc(tr('action.goConfig')) + '</button>'
      // [fenix-ignore:a62977cabf80] 文案为 spec 钉死口径：session-advanced-search.md 规定 credential-missing 横幅必含「仅重试 AI 分析」（同 query 重新 POST），protocol.ts UI_TEXT.actionRetryAiOnly 同源且注释明示行为=重新 POST；协议仅 POST/GET/DELETE /jobs 端点、无分析段重放端点，文案与行为均按 spec 实现（两分支同 handler），改文案即偏离 spec。
      + '<button class="btn-amber" id="retryAiBtn">' + ICONS.refresh + ' ' + esc(tr('action.retryAiOnly')) + '</button>'
      + '</div>';
  } else {
    actions = '<div class="db-actions"><button class="btn-amber" id="retryAiBtn">' + ICONS.refresh + ' ' + esc(tr('action.retryAi')) + '</button></div>';
  }
  return '<div class="degrade-banner">' + ICONS.warn
    + '<div class="db-body"><div class="db-t">' + esc(text) + '</div>'
    + (cause ? '<div class="db-d">' + esc(tr('banner.cause')) + cause + '</div>' : '')
    + (detail ? '<div class="db-d">' + esc(detail) + '</div>' : '')
    + actions + '</div></div>';
}

/* ===== 跳回会话：父级 uiWorkspace.openSession 服务缝优先 ===== */
/* 嵌入形态（iframe）：同源直调父级 window.__fenixSas.openSession(sessionId)
   ——由 client 半从 ctx.uiWorkspace 服务解析（官方侧栏搜索结果打开会话同走
   此缝），应用内导航、不整页刷新、跨工作区由服务内部处理。服务缝缺失（独立
   页/异常宿主）退化为 localStorage dsh.sessions.current + 首页导航
   （restoreSelection 缝）。 */
function parentWin() { return (window.self !== window.top) ? window.parent : window; }
function jumpToSession(sessionId) {
  var w = parentWin();
  /* 服务缝读取包 try：跨源宿主（页面被跨源页 iframe 嵌套）下读父窗口属性
     直接抛 SecurityError，不捕获会使「缝缺失退化为 localStorage + 首页
     导航」对跨域宿主不成立。读取失败一律走下方兜底。 */
  var api = null;
  try { api = w && w.__fenixSas; } catch (e) { /* 跨域宿主：缝不可得 */ }
  if (api && typeof api.openSession === 'function') {
    try { api.openSession(sessionId); return; } catch (e) { /* 服务缝抛错走兜底 */ }
  }
  try { localStorage.setItem('dsh.sessions.current', JSON.stringify({ sessionId: sessionId })); } catch (e) { /* 存储不可用时仍跳首页 */ }
  try { parentWin().location.href = '/'; } catch (e) { /* 跨源宿主不进此 catch：跨源 location.href 写入被 HTML 规范放行，该导航仍会执行，会把父页面导航至本服务首页 */ }
}

/* 嵌入形态关闭缝：父级 client 装配注册 window.__fenixSas.close（同源直调）；
   未注册（异常宿主）退化为父级回首页。独立页形态不变（整页回 '/'）。 */
function closeEmbedded() {
  var w = parentWin();
  /* 服务缝读取与 close 调用、导航兜底各自包 try：跨源宿主下读父窗口属性
     抛 SecurityError（下方对父窗口 location.href 的写入则被规范放行、
     跨源也不进 catch，见其行内注释），全程无捕获会使 Escape 关闭与
     返回会话按钮在这种宿主下因缝读取抛错而毫无响应。 */
  var api = null;
  try { api = w && w.__fenixSas; } catch (e) { /* 跨域宿主：缝不可得 */ }
  if (api && typeof api.close === 'function') {
    try { api.close(); return; } catch (e) { /* 服务缝抛错走兜底 */ }
  }
  try { w.location.href = '/'; } catch (e) { /* 跨源宿主不进此 catch：跨源 location.href 写入被 HTML 规范放行，该导航仍会执行，会把父页面导航至本服务首页 */ }
}

/* ===== 主流程 ===== */
/* 终态收尾重入门：poll 重叠、SSE 帧与轮询竞速、中断与终态帧并发时，仅首个
   到达的终态分支执行收尾（结果区/横幅只插入一次，按钮监听不重复绑定）。
   runSearch 每轮重置。 */
function beginFinish() {
  if (finishingRun) return false;
  finishingRun = true;
  return true;
}

async function runSearch(query) {
  var token = ++runToken;
  lastQuery = query;
  stopTimers();
  logs = [];
  detailOpen = false;
  lastLogKey = '';
  lastStatusJson = '';
  finishingRun = false;
  finishKind = null;
  lastDone = null;
  $('#initialState').style.display = 'none';
  $('#runBtn').disabled = true;
  var area = $('#dynamicArea');
  area.innerHTML = renderAiPanel();
  renderLogs();

  try {
    /* 中断/详情监听在面板渲染后立即绑定（原在 POST 返回后才绑）：建任务请求
       在途期间面板与「中断」按钮已可见，点击须有反馈。interrupt 对 jobId 为空
       的建任务窗口跳过 DELETE（本 run token 随即过期，POST 返回后由下方过期
       分支回收刚建成的任务）；详情切换不依赖 jobId，窗口期同样可用。 */
    $('#stopBtn').addEventListener('click', function () { interrupt(token); });
    $('#detailToggle').addEventListener('click', function () {
      detailOpen = !detailOpen;
      var d = $('#detailBody');
      if (d) d.style.display = detailOpen ? 'block' : 'none';
      /* 展开时补渲染当前全量日志：终态后轮询与 SSE 均已停、不再有新帧触发
         renderLogs，此处不补则此时才点开的详情面板恒为空/陈旧。 */
      if (detailOpen) renderLogs();
    });
    /* 单在途契约（知识页/jobs.ts 头注释：同一 client 重复提交先 DELETE 旧任务
       再建新任务，host 不做隐式取消）。DELETE 幂等（未知 id 404/终态 noop），
       结果尽力而为，不阻塞建新任务。 */
    var prevJob = jobId;
    jobId = null;
    if (prevJob) {
      try { await api('DELETE', API + '/' + encodeURIComponent(prevJob)); } catch (e) { /* 尽力而为 */ }
    }
    var created = await api('POST', API, { query: query });
    /* POST 建任务响应形状守卫（口径同上方 parseJobStatus 的 jobId 非空串纪律，
       与 GET 轮询/SSE 帧同一数据面纪律）：api() 把非 JSON 的 2xx 响应吞成
       null，裸取 created.jobId 会以「Cannot read properties of null」类
       TypeError 漏进 finishFail，用户看到的不是可读原因；不满足最小形状时
       按既有失败路径报可读文案。 */
    if (!isPlainObject(created) || typeof created.jobId !== 'string' || created.jobId.length === 0) {
      throw new Error(tr('err.createShape'));
    }
    if (token !== runToken) {
      /* 过期响应（快速连续提交/提交后即中断）：本 run 已被取代，取代方登记
         时 jobId 还是 null（本 POST 未返回）无人可 DELETE 本任务——此处删除
         刚建成的任务，不留 host 侧在途孤儿（DELETE 幂等，尽力而为）。 */
      try { await api('DELETE', API + '/' + encodeURIComponent(created.jobId)); } catch (e) { /* 尽力而为 */ }
      return;
    }
    jobId = created.jobId;
    t0 = performance.now();
    elapsedTimer = setInterval(function () {
      if (token !== runToken) { return; }
      var el = $('#aiStatusText');
      if (el) el.textContent = tr('pill.analyzing') + ' · ' + ((performance.now() - t0) / 1000).toFixed(1) + 's';
    }, 100);

    /* SSE 优先（用户反馈：轮询刷新令过程记录闪烁）——任务变更即推帧，有新
       内容才更新；EventSource 不可用/连接失败退化为 700ms 轮询兜底。 */
    startStatusStream(jobId, token);
  } catch (err) {
    if (token !== runToken) return;
    if (!beginFinish()) return;
    stopTimers();
    finishFail(err);
  }
}

/* ===== 状态接收（SSE 帧与轮询共用）：去重 + 单点渲染分派 ===== */
var lastStatusJson = '';
/* progress 条目对账键（step+detail+at 组合）：host 有界保留最近 50 条的
   淘汰滑动后数组下标不再稳定，条目自身字段才稳定（at 为 epoch ms 推进打点，
   同 step 同 at 同 detail 重复概率可忽略）。 */
function progressKey(p) { return p.step + '|' + (p.detail || '') + '|' + p.at; }
function handleStatus(status, token) {
  /* 终态闸门：收尾（beginFinish 置 finishingRun）不递增 runToken，轮询失败/
     看门狗非法载荷/SSE error 帧三条 finishFail 路径之后，await api('GET')
     返回前的在途轮询/看门狗请求仍会带着合法非终态载荷迟到——仅 token 校验
     挡不住，且整帧 JSON 去重对「迟到帧≠已处理终态帧」不生效，会落入 else
     分支 renderProgress 把 markAllStepsFailed 已置 fail 的步骤行翻回
     「分析中」spinner。终态收尾后一律丢弃迟到帧（合法终态分支本就经
     beginFinish 单次收尾，此闸门只拦收尾后的残留帧）。 */
  if (token !== runToken || finishingRun || !status) return;
  var json = JSON.stringify(status);
  if (json === lastStatusJson) return;   /* 重复帧/相同轮询载荷：跳过渲染 */
  lastStatusJson = json;
  var progress = Array.isArray(status.progress) ? status.progress : [];
  /* 日志增量按条目内容键对账而非数组下标：progress[] 只追加/头部淘汰（host
     保留最近 50 条），自尾部定位上次入账条目，其后全部为新条目；定位不到
     （首轮 / 单帧推进超窗口，后者协议侧本就只留 50 条无从补齐）整帧追加。 */
  var logged = 0;
  for (var i = progress.length - 1; i >= 0; i--) {
    if (progressKey(progress[i]) === lastLogKey) { logged = i + 1; break; }
  }
  if (logged < progress.length) {
    for (var j = logged; j < progress.length; j++) {
      logs.push({ text: progress[j].step + (progress[j].detail ? ': ' + progress[j].detail : ''), at: progress[j].at });
      lastLogKey = progressKey(progress[j]);
    }
    if (detailOpen) renderLogs();
  }
  var phase = status.phase;
  if (phase === 'done') {
    if (!beginFinish()) return;
    stopStatusStream();
    stopTimers();
    finishDone(status, token);
  } else if (phase === 'error') {
    if (!beginFinish()) return;
    stopStatusStream();
    stopTimers();
    finishFail(new Error(status.message || tr('err.searchFailed')));
  } else if (phase === 'cancelled') {
    if (!beginFinish()) return;
    stopStatusStream();
    stopTimers();
    finishCancelled();
  } else {
    renderProgress(progress, false, false);
  }
}

/* ===== SSE 状态流（/jobs/:id/events；失败退化轮询）===== */
var statusSource = null;
var watchdogTimer = null;
function stopStatusStream() {
  /* 看门狗轮询与 SSE 同生命周期：撤流即撤表（终态三分支/中断/换 run 均经
     stopTimers→stopStatusStream 汇合，见下方 startStatusStream 内看门狗注释）。 */
  if (watchdogTimer) { clearTimeout(watchdogTimer); watchdogTimer = null; }
  if (statusSource) { try { statusSource.close(); } catch (e) { /* 已关闭 */ } statusSource = null; }
}
function startStatusStream(id, token) {
  /* 不在此处 stopTimers：调用方 runSearch 入口已清理旧计时器/旧流；此处再清
     会误杀刚启动的计时 pill（elapsedTimer）——真实缺陷，勿回加。 */
  if (typeof EventSource !== 'function') { startPolling(id, token); return; }
  var es;
  try { es = new EventSource(API + '/' + encodeURIComponent(id) + '/events'); } catch (e) { startPolling(id, token); return; }
  statusSource = es;
  /* 看门狗轮询（补「连上却无帧」停滞档）：SSE 连接成功建立但始终收不到
     status 帧（反向代理默认缓冲 text/event-stream、服务端事件名漂移）时
     onerror 不触发，仅靠它自身则任务完成后界面仍无限显示「分析中」。SSE
     激活期间并行保留一条低频轮询兜底；handleStatus 的整帧 JSON 去重保证
     相同载荷不渲染、无闪烁，中途帧流停滞同样被下一次拉取对账到终态。单次
     网络类拉取失败静默容忍（鉴权类 401 失败除外，立即收尾见下方 catch；真实
     断连由 onerror→轮询容错路径收尾，不在此误判终局）；非法载荷不是网络类
     失败，静默吞掉会永停「分析中」，容忍连续 2 次（计数 <= 2 早退），第 3 次
     升级判失败（口径对齐 startPolling，见下方守卫分支）；撤表随 stopStatusStream
     统一进行。 */
  var watchdogBadCount = 0;
  var watchdogTick = async function () {
    if (token !== runToken || finishingRun) { stopStatusStream(); return; }
    var status = null;
    try { status = parseJobStatus(await api('GET', API + '/' + encodeURIComponent(id))); }
    catch (e) {
      /* 鉴权类失败（401 authRequired）不静默容忍：SSE 假健康（连上却无帧、
         onerror 不触发）时本看门狗是唯一仍在工作的拉取路径，吞掉 401 会无任何
         路径收尾、界面永停「分析中」；与 startPolling 的 authRequired 跳过失败
         计数立即判失败同口径（beginFinish→stopTimers→finishFail 同一套收尾）。 */
      if (token !== runToken || !(e && e.authRequired)) return;
      if (!beginFinish()) return;
      stopTimers();
      finishFail(e);
      return;
    }
    /* 载荷形状守卫升级：SSE 连接健康而载荷形状漂移/终态帧缺失时 onerror 不
       触发、handleStatus 对 null 静默早退，唯此处计数升级才不永停「分析中」。
       容忍连续 2 次非法载荷（计数 <= 2 早退），第 3 次按 finishFail 收尾复位
       runBtn（与 startPolling 失败计数口径对齐）；网络类拉取异常仍静默容忍
       （断连由 onerror→轮询收尾）。 */
    if (!status) {
      if (token !== runToken) return;
      watchdogBadCount++;
      if (watchdogBadCount <= 2) return;
      if (!beginFinish()) return;
      stopTimers();
      finishFail(new Error(tr('err.badPayload')));
      return;
    }
    watchdogBadCount = 0;
    handleStatus(status, token);
  };
  /* 看门狗同理串行自调度（与 startPolling 同模式）：固定 setInterval 叠加慢请求
     时在途拉取无界堆积、迟到响应乱序进 handleStatus；改为上一轮 settle 后
     （无论成败）再计时 5s，频率语义不变（首轮仍 5s 后起拉）。watchdogTimer 现
     持待触发 setTimeout 句柄，撤表仍随 stopStatusStream→clearTimeout 断链；
     watchdogNext 以 token/finishingRun/watchdogTimer 三重守卫保证终态后停止
     （终态三分支/中断经 beginFinish 与 ++runToken 收敛），不破坏既有终止条件。 */
  var watchdogNext = function () {
    if (token !== runToken || finishingRun || !watchdogTimer) return;
    watchdogTimer = setTimeout(watchdogKick, 5000);
  };
  var watchdogKick = function () { watchdogTick().then(watchdogNext, watchdogNext); };
  watchdogTimer = setTimeout(watchdogKick, 5000);
  es.addEventListener('status', function (ev) {
    if (token !== runToken) { stopStatusStream(); return; }
    var data = null;
    try { data = JSON.parse(ev.data); } catch (e) { data = null; }
    handleStatus(parseJobStatus(data), token);
  });
  es.onerror = function () {
    /* 流断开：终态早已渲染（handleStatus 终态先停流）则忽略；非终态断连
       （代理空闲/网络抖动）转轮询兜底，去重逻辑保证无闪烁。终态后服务端
       关流会再触发一次 error 任务，finishingRun（beginFinish 置位）守住
       该迟到事件，避免重启永不停止的轮询。 */
    if (token !== runToken || finishingRun) return;
    stopStatusStream();
    startPolling(id, token);
  };
}
async function startPolling(id, token) {
  if (token !== runToken || finishingRun) return;
  var pollFailCount = 0;
  var poll = async function () {
    if (token !== runToken || finishingRun) return;
    var status;
    try {
      /* 载荷形状守卫（protocol.ts parseJobStatus 同源移植）：非法载荷走既有
         轮询容错路径收尾，不进渲染。 */
      status = parseJobStatus(await api('GET', API + '/' + encodeURIComponent(id)));
      if (!status) throw new Error(tr('err.badPayload'));
      pollFailCount = 0;
    } catch (err) {
      if (token !== runToken) return;
      /* 轮询容错：容忍连续 2 次失败（计数 <= 2 早退），第 3 次失败才判失败（与 client 半同策略） */
      pollFailCount++;
      if (pollFailCount <= 2 && !(err && err.authRequired)) return;
      if (!beginFinish()) return;
      stopTimers();
      finishFail(err);
      return;
    }
    handleStatus(status, token);
  };
  /* 串行自调度：上一轮 poll settle 后（无论成败）再 setTimeout 下一轮，天然防
     重叠——固定 setInterval 叠加 30s 慢请求时旧请求未 settle 新请求已发出，
     30s 超时窗口内在途 GET 可无界堆积（~40 个），多个迟到响应还会按 settle
     顺序乱序进 handleStatus。间隔保持 700ms 语义（settle 后再计 700ms，慢请求
     下天然退避）；首轮仍立即拉取（setTimeout 0）。pollTimer 现持当前待触发的
     setTimeout 句柄，stopTimers→clearTimeout 即断自调度链；scheduleNext 以
     token/finishingRun/pollTimer 三重守卫保证终态后停止（终态三分支先
     beginFinish 置 finishingRun 再 stopTimers，中断先 ++runToken），不破坏
     既有轮询终止条件。 */
  var scheduleNext = function () {
    if (token !== runToken || finishingRun || !pollTimer) return;
    pollTimer = setTimeout(pollKick, 700);
  };
  var pollKick = function () { poll().then(scheduleNext, scheduleNext); };
  pollTimer = setTimeout(pollKick, 0);
}

function finishDone(status, token) {
  if (token !== runToken) return;
  var degraded = status.degraded === true;
  lastDone = status;
  finishKind = 'done';
  doneElapsed = ((performance.now() - t0) / 1000).toFixed(1);
  var pill = $('#aiStatus');
  if (pill) pill.className = 'status-pill ' + (degraded ? 'fail' : 'done');
  var pillText = $('#aiStatusText');
  if (pillText) pillText.textContent = degraded ? tr('pill.doneMech') : tr('pill.doneAi') + ' · ' + doneElapsed + 's';
  renderProgress(Array.isArray(status.progress) ? status.progress : [], true, false);
  var stop = $('#stopBtn');
  if (stop) stop.style.display = 'none';
  var area = $('#dynamicArea');
  var progress = Array.isArray(status.progress) ? status.progress : [];
  var doneDetail = '';
  for (var i = progress.length - 1; i >= 0; i--) { if (progress[i].step === 'done') { doneDetail = progress[i].detail || ''; break; } }
  if (degraded) logs.push({ text: 'degraded: ' + (status.degradedReason || 'unknown') + (doneDetail ? ' · ' + doneDetail : ''), cls: 'warn', at: Date.now() });
  if (detailOpen) renderLogs();
  area.insertAdjacentHTML('beforeend', (degraded ? degradeBannerHTML(status.degradedReason, status.degradedDetail) : '') + '<div id="resultsWrap">' + resultsHTML(Array.isArray(status.results) ? status.results : [], degraded) + '</div>');
  animateBars();
  $('#runBtn').disabled = false;
  bindAreaActions();
}

function finishFail(err) {
  finishKind = 'fail';
  var pill = $('#aiStatus');
  if (pill) pill.className = 'status-pill fail';
  var pillText = $('#aiStatusText');
  if (pillText) pillText.textContent = err && err.authRequired ? tr('pill.auth') : tr('pill.fail');
  markAllStepsFailed(false);
  var stop = $('#stopBtn');
  if (stop) stop.style.display = 'none';
  var area = $('#dynamicArea');
  var msg = err && err.message ? err.message : tr('err.searchFailed');
  var html = '<div class="msg-banner">' + esc(tr('fail.bannerPrefix')) + esc(msg);
  if (err && err.authRequired) html += ' <button class="btn-amber" id="goLoginBtn" style="margin-left:8px">' + ICONS.rightUp + ' ' + esc(tr('action.goLogin')) + '</button>';
  html += '</div>';
  area.insertAdjacentHTML('beforeend', html);
  var go = $('#goLoginBtn');
  if (go) go.addEventListener('click', function () { window.location.href = '/'; });
  $('#runBtn').disabled = false;
}

function finishCancelled() {
  finishKind = 'cancelled';
  var pill = $('#aiStatus');
  if (pill) pill.className = 'status-pill fail';
  var pillText = $('#aiStatusText');
  if (pillText) pillText.textContent = tr('pill.cancelled');
  markAllStepsFailed(true);
  var stop = $('#stopBtn');
  if (stop) stop.style.display = 'none';
  $('#runBtn').disabled = false;
}

/* 失败/中断收尾：把在途步骤（最后一格 run）置为 fail。终态语义分文案：
   error 终态写 tr('mark.aiFailed')、cancelled 终态写 tr('mark.aiCancelled')，
   与顶部 pill 的失败/已中断口径一致（cancelled 由调用方传入）。在途判定改
   以 streaming-dots 标记识别（原 zh 前缀 indexOf 判定对 en 档失明）：运行中
   的「调用 AI 语义分析」行是唯一带 streaming-dots 的步骤行（en/zh 同形）。 */
function markAllStepsFailed(cancelled) {
  var runText = cancelled ? tr('mark.aiCancelled') : tr('mark.aiFailed');
  var runSteps = document.querySelectorAll('#aiSteps .step.run');
  for (var i = 0; i < runSteps.length; i++) {
    runSteps[i].className = 'step fail';
    var ic = runSteps[i].querySelector('.st-ic');
    if (ic) ic.innerHTML = ICONS.x;
    var l1 = runSteps[i].querySelector('.st-l1');
    if (l1 && l1.innerHTML.indexOf('streaming-dots') !== -1) l1.textContent = runText;
  }
}

function animateBars() {
  var fills = document.querySelectorAll('#dynamicArea .c-fill');
  for (var i = 0; i < fills.length; i++) {
    (function (el) {
      requestAnimationFrame(function () {
        /* 先同步读 offsetWidth 强制 insertAdjacentHTML 插入的初始 width:0%
           入计算树（一次已完成的样式计算 = 过渡的「前状态」），随后写终值才有
           可动画的前后差异；否则首次样式计算直接落终值，width .6s ease 不播放。 */
        void el.offsetWidth;
        el.style.width = el.getAttribute('data-pct') + '%';
      });
    })(fills[i]);
  }
}

function bindAreaActions() {
  var retry = $('#retryAiBtn');
  if (retry) retry.addEventListener('click', function () { if (lastQuery) runSearch(lastQuery); });
  var goCfg = $('#goConfigBtn');
  if (goCfg) goCfg.addEventListener('click', function () { window.location.href = '/'; });
  var cards = document.querySelectorAll('#resultsWrap .result-card');
  for (var i = 0; i < cards.length; i++) {
    (function (card) {
      card.addEventListener('click', function () { jumpToSession(card.getAttribute('data-session')); });
    })(cards[i]);
  }
}

function interrupt(token) {
  runToken++;
  stopTimers();
  var id = jobId;
  jobId = null;
  /* 先收尾 UI 再尽力而为 DELETE：DELETE 自带 30s 超时，服务器无响应/反向代理
     黑洞时请求挂满超时，押后收尾会让耗时 pill 停格「分析中 · N.Ns」、「中断」
     按钮仍在——中断点击须即时反馈（口径同 runSearch 建任务窗口「点击须有反馈」）。
     DELETE 幂等（未知 id 404/终态 noop），失败仅留服务端在途任务由其自身超时
     收敛，不阻塞用户可见的中断反馈：改 fire-and-forget 并挂 catch 吞错（防
     unhandled rejection）。beginFinish 落空（终态帧已抢先收尾）时不重复渲染
     「已中断」，DELETE 照发（口径同原 await 版先发后闸）。 */
  if (beginFinish()) finishCancelled();
  if (id) api('DELETE', API + '/' + encodeURIComponent(id)).catch(function () { /* 中断尽力而为 */ });
}

/* ===== 装配 ===== */
function submit() {
  /* 在途即拒绝：与 runBtn disabled（runSearch 入口置位、终态收尾复位）同
     一信号同一语义，防止运行中 Enter 静默 DELETE 旧任务重启分析——按钮
     禁用与快捷键口径统一（重试走降级横幅 retryAiBtn 直调 runSearch，不受此限）。 */
  if ($('#runBtn').disabled) return;
  var q = $('#queryInput').value.trim();
  if (!q) { $('#queryInput').focus(); return; }
  runSearch(q);
}
$('#runBtn').addEventListener('click', submit);
/* IME 合成期按键不参与（Safari 等合成期派发 key='Enter' 且 isComposing=true，
   中文选词按 Enter 会误提交半成品 query）。 */
$('#queryInput').addEventListener('keydown', function (e) { if (e.isComposing) return; if (e.key === 'Enter') submit(); });
$('#backBtn').addEventListener('click', function () { closeEmbedded(); });
/* 嵌入形态：iframe 内 Escape 关闭视图（父层 keydown 不跨 iframe 冒泡）。
   IME 合成期按键不参与：合成期按 Esc 取候选词（key='Escape'、isComposing=true）
   不得误关视图。 */
document.addEventListener('keydown', function (e) { if (e.isComposing) return; if (e.key === 'Escape' && window.self !== window.top) closeEmbedded(); });
$('#queryInput').focus();
</script>
</body>
</html>
`
}
