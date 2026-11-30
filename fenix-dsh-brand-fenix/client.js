/**
 * fenix-dsh-brand-fenix — dsh web 品牌替换（Fenix Harness）。
 *
 * 以 priority -10 遮蔽三处官方品牌槽位（dsh 0.2.0-rc.2 ui-slots 契约：single 槽
 * cell 内最低优先级者渲染，默认 0；组件崩溃经宿主 abdicate 机制自动退位回官方
 * 渲染器，升级失配时整体回落官方品牌）：
 *
 *   1. sidebar.brand.mark（size 24）——左上角图标：官方鲸鱼剪影 → Fenix 环结
 *      （取自 dashboard 顶栏 logo-64.png，data URI 内联，明暗主题同素材）。
 *   2. sidebar.brand.name（24px 高容器）——自绘 SVG lockup（2026-11-07 概念稿
 *      A 紧凑版起家；2026-11-30 用户定稿方案 1，对齐 dashboard 顶栏同款）：
 *      主行 FENIX = Montserrat 800 字形轮廓 path（12.5px、字距 1px）+ 黑胶囊
 *      徽章（贴顶 h=10.5 rx=3.5，HARNESS 白字 Montserrat 600 轮廓 8px、胶囊内
 *      水平居中）；副标「THE AI-NATIVE SDLC」Montserrat 500/9px/字距 2.2px
 *      基线 y=23（textLength 锁主行总宽 106.95 = FENIX 43.95 + 间距 7 + 徽章 56，
 *      lengthAdjust=spacing 与旧稿同做法）。文字均转 path（与 dsh 官方 wordmark
 *      同做法）：不依赖 @font-face 加载时序，Web/桌面像素级一致。配色走官方
 *      语义：FENIX/胶囊 = --dsw-alias-label-primary，HARNESS =
 *      --dsw-alias-label-primary-inverted（官方主题运行时两档 #ffffff/#353638）。
 *      画布 124×24 贴合宿主 24px 高 .brand 容器 overflow:hidden（2026-11-16
 *      收窄 38→24；本次胶囊贴顶 y=0，墨迹跨度 0..23，居中于裁剪窗内），
 *      SVG 定宽 124px + overflow visible。
 *   3. conversation.hero.brand.mark（size 34）——新建会话界面的空会话品牌标：
 *      官方动画鱼 fallback → 同款 Fenix 环结。不透传宿主 className（fish 类在
 *      hover 时对 mark 施加游动动画，不适用位图）。
 *
 * 宿主注入面：@deepseek-ai/dsh-client-ui-sidebar（sidebar 两槽）+
 * @deepseek-ai/dsh-client-ui-conversation（hero 槽）；模块装载器保证插件晚于
 * inject 宿主到达，ctx.slots.inject 的注册回调由宿主框架管理声明时序。
 */
(function () {
	'use strict'

	window.__ModuleLoader__.load({
		id: 'fenix-dsh-brand-fenix',
		factory(require) {
			var react = require('react')

			/* dashboard 顶栏同款 Fenix 环结（logo-64.png 内联，64×64 RGBA）。
			 * 2026-11-17 剥离 Photoshop 导出残留的 tEXt(Software)/iTXt(XML:com.adobe.xmp)
			 * 附属块，仅保留 IHDR/IDAT/IEND；IDAT 字节与像素扫描线逐字节不变。 */
			var FENIX_LOGO_URI = 'data:image/png;base64,' +
				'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'

			/* 环结图标：方形位图，随宿主槽位给定的边长。sidebar.brand.mark 与
			 * conversation.hero.brand.mark 两槽位共用本组件（实现完全一致，仅槽位
			 * 语义不同：sidebar 顶栏图标 24px；hero 空会话品牌标 34px，不透传宿主
			 * className——官方 fish 类挂 hover 游动动画，不适用位图） */
			var FenixMark = function (props) {
				/* 缺省回退 24px：对齐 sidebar.brand.mark 槽位契约尺寸（hero 槽位
				 * 34px 仍由宿主透传），防止宿主未传 size 时按 64px 位图自然尺寸渲染撑破槽位 */
				var size = props.size || 24
				return react.createElement('img', {
					src: FENIX_LOGO_URI,
					width: size,
					height: size,
					alt: '',
					style: { display: 'block' },
					draggable: false,
				})
			}

			var FENIX_PATH_24 = 'M0.88 9.5V0.75H7.74V2.66H3.35V9.5ZM3.18 6.5V4.59H7.21V6.5Z M9.9 9.5V0.75H16.76V2.66H12.35V7.59H16.93V9.5ZM12.18 5.99V4.14H16.24V5.99Z M19.3 9.5V0.75H21.34L26.16 6.57H25.2V0.75H27.62V9.5H25.59L20.76 3.67H21.73V9.5Z M30.38 9.5V0.75H32.85V9.5Z M34.71 9.5 38.54 4.19 38.52 5.95 34.85 0.75H37.64L39.99 4.14L38.8 4.15L41.11 0.75H43.79L40.11 5.85V4.1L43.99 9.5H41.14L38.75 5.94H39.89L37.54 9.5Z'
			var HARNESS_PATH_24 = 'M60.53 8.05V2.45H61.57V8.05ZM56.59 8.05V2.45H57.63V8.05ZM57.54 5.65V4.76H60.61V5.65Z M63.28 8.05 65.8 2.45H66.82L69.35 8.05H68.26L66.1 3H66.51L64.35 8.05ZM64.44 6.75 64.72 5.94H67.74L68.02 6.75Z M71.06 8.05V2.45H73.36Q74.48 2.45 75.12 2.98Q75.75 3.51 75.75 4.44Q75.75 5.06 75.46 5.5Q75.18 5.95 74.64 6.18Q74.11 6.42 73.37 6.42H71.64L72.1 5.95V8.05ZM74.73 8.05 73.31 6.02H74.42L75.85 8.05ZM72.1 6.06 71.64 5.56H73.32Q74.01 5.56 74.36 5.27Q74.7 4.97 74.7 4.44Q74.7 3.91 74.36 3.62Q74.01 3.33 73.32 3.33H71.64L72.1 2.82Z M77.91 8.05V2.45H78.77L82.28 6.76H81.86V2.45H82.89V8.05H82.03L78.52 3.74H78.94V8.05Z M85.39 8.05V2.45H89.48V3.32H86.43V7.18H89.59V8.05ZM86.35 5.63V4.78H89.14V5.63Z M93.49 8.13Q92.83 8.13 92.23 7.94Q91.63 7.75 91.28 7.46L91.64 6.65Q91.98 6.91 92.47 7.09Q92.97 7.27 93.49 7.27Q93.93 7.27 94.2 7.17Q94.47 7.07 94.6 6.91Q94.73 6.75 94.73 6.54Q94.73 6.28 94.54 6.13Q94.36 5.97 94.07 5.88Q93.78 5.79 93.42 5.71Q93.06 5.63 92.71 5.52Q92.35 5.41 92.06 5.24Q91.77 5.07 91.58 4.78Q91.4 4.49 91.4 4.04Q91.4 3.59 91.64 3.21Q91.89 2.83 92.39 2.6Q92.89 2.37 93.66 2.37Q94.16 2.37 94.66 2.5Q95.15 2.63 95.52 2.87L95.19 3.67Q94.82 3.45 94.42 3.34Q94.02 3.23 93.65 3.23Q93.22 3.23 92.95 3.34Q92.68 3.44 92.56 3.61Q92.43 3.78 92.43 3.99Q92.43 4.25 92.61 4.41Q92.79 4.56 93.08 4.65Q93.38 4.74 93.74 4.82Q94.1 4.91 94.45 5.01Q94.81 5.11 95.1 5.28Q95.39 5.45 95.57 5.74Q95.75 6.03 95.75 6.47Q95.75 6.91 95.51 7.29Q95.26 7.67 94.76 7.9Q94.26 8.13 93.49 8.13Z M99.52 8.13Q98.86 8.13 98.26 7.94Q97.66 7.75 97.31 7.46L97.67 6.65Q98.01 6.91 98.5 7.09Q99 7.27 99.52 7.27Q99.96 7.27 100.23 7.17Q100.5 7.07 100.63 6.91Q100.76 6.75 100.76 6.54Q100.76 6.28 100.58 6.13Q100.39 5.97 100.1 5.88Q99.81 5.79 99.45 5.71Q99.1 5.63 98.74 5.52Q98.38 5.41 98.09 5.24Q97.8 5.07 97.62 4.78Q97.43 4.49 97.43 4.04Q97.43 3.59 97.68 3.21Q97.92 2.83 98.42 2.6Q98.92 2.37 99.69 2.37Q100.19 2.37 100.69 2.5Q101.18 2.63 101.55 2.87L101.22 3.67Q100.85 3.45 100.45 3.34Q100.05 3.23 99.68 3.23Q99.25 3.23 98.98 3.34Q98.71 3.44 98.59 3.61Q98.46 3.78 98.46 3.99Q98.46 4.25 98.64 4.41Q98.82 4.56 99.12 4.65Q99.41 4.74 99.77 4.82Q100.13 4.91 100.48 5.01Q100.84 5.11 101.13 5.28Q101.42 5.45 101.6 5.74Q101.78 6.03 101.78 6.47Q101.78 6.91 101.54 7.29Q101.3 7.67 100.79 7.9Q100.29 8.13 99.52 8.13Z'
			var BADGE_X = 50.95
			var LOCKUP_WIDTH = 106.95

			/* 2026-11-30 用户定稿方案 1：FENIX 主行 Montserrat 800 + 黑胶囊 HARNESS
			 * 白字。字形轮廓 path 由 montserrat-800/600 woff2 经 fontTools 描线生成
			 * （与 dashboard assets/brandLockup.ts 同源，脚本 .history/logo-svg/gen_paths2.py），
			 * 不依赖页面 @font-face。徽章 x=50.95（FENIX 43.95 + 间距 7）贴顶
			 * h=10.5 rx=3.5（宿主 24px 容器放不下 dashboard 版 h=14，贴顶后 cap band
			 * 0.75..9.5 视觉居中）；HARNESS 8px 在胶囊内水平居中（x=55.84，基线 8.05）。
			 * 副标保持 <text> Montserrat 500（页面全局 @font-face）+ textLength=106.95
			 * 与主行等宽。颜色走官方语义变量，明暗自动翻转。 */
			var FenixName = function () {
				return react.createElement(
					'span',
					{
						className: 'fdxbrand-name',
						style: { display: 'inline-flex', alignItems: 'center' },
					},
					react.createElement(
						'svg',
						{
							width: 124,
							height: 24,
							viewBox: '0 0 124 24',
							role: 'img',
							'aria-label': 'Fenix Harness — The AI-Native SDLC',
							style: { display: 'block', overflow: 'visible' },
						},
						react.createElement('path', {
							d: FENIX_PATH_24,
							fill: 'var(--dsw-alias-label-primary, #0f1115)',
						}),
						react.createElement('rect', {
							x: BADGE_X,
							y: 0,
							width: 56,
							height: 10.5,
							rx: 3.5,
							fill: 'var(--dsw-alias-label-primary, #0f1115)',
						}),
						react.createElement('path', {
							d: HARNESS_PATH_24,
							fill: 'var(--dsw-alias-label-primary-inverted, #ffffff)',
						}),
						react.createElement(
							'text',
							{
								x: 0,
								y: 23,
								textLength: LOCKUP_WIDTH,
								lengthAdjust: 'spacing',
								fontFamily: 'Montserrat, var(--dsw-font-family, sans-serif)',
								fontSize: '9px',
								fontWeight: 500,
								letterSpacing: '2.2px',
								fill: 'var(--dsw-alias-label-tertiary, #81858c)',
							},
							'THE AI-NATIVE SDLC',
						),
					),
				)
			}

			return {
				inject: ['slots'],
				apply(ctx) {
					var stage = function (name, err) {
						var detail = err && err.stack ? err.stack : String(err)
						console.warn('[fenix-dsh-brand-fenix] activation stage "' + name + '" rejected: ' + detail)
					}
					var occupy = function (slot, component) {
						return function () {
							return ctx.slots.register({ name: slot, priority: -10 }, component)
						}
					}
					var attempts = [
						['sidebar.brand.mark', occupy('sidebar.brand.mark', FenixMark)],
						['sidebar.brand.name', occupy('sidebar.brand.name', FenixName)],
						['conversation.hero.brand.mark', occupy('conversation.hero.brand.mark', FenixMark)],
					]
					for (var i = 0; i < attempts.length; i++) {
						try {
							ctx.slots.inject(attempts[i][0], attempts[i][1])
						} catch (err) {
							stage(attempts[i][0], err)
						}
					}

					return function dispose() {
						/* 返回值语义对齐兄弟插件口径「清理是否实际执行」：本插件无 style 标签/监听器等本地资源需清理（槽位注册由宿主框架管理），恒返回 true */
						return true
					}
				},
			}
		},
	})
})()
