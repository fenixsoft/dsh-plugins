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
 *      A 紧凑版起家；2026-12-01 定稿 110×24 全 path 版，用户确认稿
 *      native24-preview2，设计参数以实现区常量与定稿说明为准）：主行 FENIX =
 *      Montserrat 800 字形轮廓 path（13px、基线 y=10、宽 45.55）+ 黑胶囊徽章
 *      （x=53 贴顶 56×12 rx=4，HARNESS 白字 Montserrat 600 轮廓 8.5px、基线
 *      y=9、胶囊内水平居中）；副标「THE AI-NATIVE SDLC」Montserrat 500/7.5px
 *      /字距 1.7px 基线 y=21（行距收紧，自然宽 108.47≈主行 109，零
 *      textLength 拉伸）。文字均转 path（fontTools 描线自
 *      montserrat-800/600/500，逐字形整数网格取整，与 dsh 官方 wordmark 同
 *      做法）：不依赖 @font-face 加载时序，Web/桌面像素级一致。配色走官方
 *      语义：FENIX/胶囊 = --dsw-alias-label-primary，HARNESS =
 *      --dsw-alias-label-primary-inverted，副标 = --dsw-alias-label-tertiary。
 *      画布 110×24 原生尺寸与宿主 24px 高 .brand 容器 1:1（嵌入维持 24px
 *      槽位契约，不放大、不注入宿主覆盖 CSS），SVG 定宽 110px + overflow
 *      visible。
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

			/* 110×24 原生画布（与侧栏槽位 1:1，无缩放；fontTools 描线自
			 * montserrat-800/600/500，逐字形整数网格取整）。FENIX 13px/800 基线
			 * y=10 宽 45.55 → 徽章 x=53（间距 7）；徽章 56×12 rx=4 贴顶；HARNESS
			 * 8.5px/600 基线 y=9 胶囊内水平居中（x=57，宽 48.74）；副标 7.5px/500
			 * ls=1.7 自然宽 108.47≈主行 109，零 textLength 拉伸，基线 y=21（行距收紧）。 */
				var FENIX_PATH_24 = "M0.91 10V0.9H8.05V2.89H3.48V10ZM3.3 6.88V4.89H7.5V6.88Z M9.91 10V0.9H17.05V2.89H12.46V8.01H17.22V10ZM12.28 6.35V4.42H16.5V6.35Z M19.91 10V0.9H22.03L27.05 6.96H26.05V0.9H28.57V10H26.45L21.43 3.94H22.43V10Z M31.91 10V0.9H34.48V10Z M35.97 10 39.95 4.48 39.94 6.31 36.12 0.9H39.02L41.46 4.42L40.23 4.44L42.63 0.9H45.41L41.59 6.2V4.38L45.62 10H42.66L40.17 6.29H41.36L38.91 10Z"
				var HARNESS_PATH_24 = "M61.98 9V3.05H63.09V9ZM57.8 9V3.05H58.9V9ZM58.81 6.45V5.51H62.07V6.45Z M64.96 9 67.64 3.05H68.72L71.41 9H70.25L67.95 3.64H68.39L66.1 9ZM66.19 7.62 66.49 6.76H69.7L70 7.62Z M72.8 9V3.05H75.24Q76.43 3.05 77.1 3.61Q77.78 4.17 77.78 5.17Q77.78 5.82 77.47 6.29Q77.17 6.76 76.6 7.02Q76.04 7.27 75.25 7.27H73.41L73.9 6.76V9ZM76.69 9 75.19 6.84H76.37L77.88 9ZM73.9 6.88 73.41 6.36H75.2Q75.93 6.36 76.3 6.04Q76.67 5.73 76.67 5.17Q76.67 4.6 76.3 4.29Q75.93 3.98 75.2 3.98H73.41L73.9 3.44Z M79.8 9V3.05H80.71L84.44 7.63H83.99V3.05H85.09V9H84.18L80.44 4.42H80.9V9Z M87.8 9V3.05H92.14V3.98H88.9V8.07H92.26V9ZM88.82 6.43V5.52H91.78V6.43Z M96.64 9.09Q95.95 9.09 95.31 8.89Q94.67 8.69 94.3 8.37L94.68 7.51Q95.04 7.79 95.56 7.98Q96.09 8.17 96.64 8.17Q97.11 8.17 97.4 8.06Q97.69 7.96 97.82 7.79Q97.96 7.61 97.96 7.39Q97.96 7.12 97.77 6.96Q97.57 6.79 97.26 6.69Q96.95 6.59 96.57 6.51Q96.19 6.42 95.81 6.31Q95.44 6.2 95.13 6.01Q94.82 5.83 94.62 5.52Q94.42 5.22 94.42 4.74Q94.42 4.26 94.68 3.85Q94.94 3.45 95.47 3.21Q96.01 2.96 96.82 2.96Q97.36 2.96 97.88 3.1Q98.41 3.24 98.8 3.49L98.45 4.35Q98.05 4.11 97.63 4Q97.2 3.88 96.81 3.88Q96.35 3.88 96.07 3.99Q95.78 4.1 95.65 4.28Q95.52 4.46 95.52 4.69Q95.52 4.96 95.71 5.13Q95.9 5.29 96.21 5.39Q96.52 5.48 96.91 5.57Q97.29 5.66 97.67 5.77Q98.05 5.88 98.36 6.06Q98.67 6.24 98.86 6.54Q99.05 6.85 99.05 7.32Q99.05 7.79 98.79 8.2Q98.53 8.6 98 8.84Q97.46 9.09 96.64 9.09Z M102.64 9.09Q101.95 9.09 101.31 8.89Q100.67 8.69 100.3 8.37L100.68 7.51Q101.04 7.79 101.56 7.98Q102.09 8.17 102.64 8.17Q103.11 8.17 103.4 8.06Q103.69 7.96 103.82 7.79Q103.96 7.61 103.96 7.39Q103.96 7.12 103.77 6.96Q103.57 6.79 103.26 6.69Q102.95 6.59 102.57 6.51Q102.19 6.42 101.81 6.31Q101.44 6.2 101.13 6.01Q100.82 5.83 100.62 5.52Q100.42 5.22 100.42 4.74Q100.42 4.26 100.68 3.85Q100.94 3.45 101.47 3.21Q102.01 2.96 102.82 2.96Q103.36 2.96 103.88 3.1Q104.41 3.24 104.8 3.49L104.45 4.35Q104.05 4.11 103.63 4Q103.2 3.88 102.81 3.88Q102.35 3.88 102.07 3.99Q101.78 4.1 101.65 4.28Q101.52 4.46 101.52 4.69Q101.52 4.96 101.71 5.13Q101.9 5.29 102.21 5.39Q102.52 5.48 102.91 5.57Q103.29 5.66 103.67 5.77Q104.05 5.88 104.36 6.06Q104.67 6.24 104.86 6.54Q105.05 6.85 105.05 7.32Q105.05 7.79 104.79 8.2Q104.53 8.6 104 8.84Q103.46 9.09 102.64 9.09Z"
				var SUB_PATH_24 = "M1.83 21V16.4H0.03V15.75H4.37V16.4H2.57V21Z M10.55 21V15.75H11.3V21ZM6.79 21V15.75H7.54V21ZM7.46 18.66V18.01H10.62V18.66Z M14.79 21V15.75H18.49V16.4H15.54V20.35H18.6V21ZM15.47 18.65V18.02H18.17V18.65Z M23.99 21 26.37 15.75H27.11L29.5 21H28.71L26.59 16.17H26.89L24.77 21ZM25 19.69 25.21 19.09H28.16L28.38 19.69Z M32.79 21V15.75H33.54V21Z M36.43 19.25V18.63H38.45V19.25Z M40.79 21V15.75H41.4L44.88 20.06H44.55V15.75H45.3V21H44.69L41.22 16.69H41.54V21Z M47.99 21 50.37 15.75H51.11L53.5 21H52.71L50.59 16.17H50.89L48.77 21ZM49.01 19.69 49.21 19.09H52.16L52.38 19.69Z M56.83 21V16.4H55.03V15.75H59.37V16.4H57.57V21Z M61.79 21V15.75H62.54V21Z M67.3 21 64.99 15.75H65.8L67.92 20.59H67.46L69.6 15.75H70.35L68.05 21Z M72.79 21V15.75H76.49V16.4H73.54V20.35H76.6V21ZM73.47 18.65V18.02H76.17V18.65Z M85.32 21.06Q84.72 21.06 84.17 20.88Q83.62 20.69 83.31 20.4L83.58 19.82Q83.89 20.08 84.35 20.25Q84.81 20.42 85.32 20.42Q85.78 20.42 86.06 20.32Q86.34 20.21 86.48 20.03Q86.61 19.84 86.61 19.61Q86.61 19.34 86.44 19.18Q86.26 19.01 85.98 18.91Q85.7 18.81 85.36 18.73Q85.03 18.66 84.68 18.56Q84.34 18.46 84.06 18.3Q83.78 18.14 83.61 17.88Q83.44 17.61 83.44 17.19Q83.44 16.79 83.65 16.44Q83.86 16.1 84.31 15.9Q84.75 15.69 85.44 15.69Q85.9 15.69 86.35 15.81Q86.8 15.93 87.13 16.16L86.89 16.75Q86.55 16.53 86.17 16.43Q85.8 16.33 85.44 16.33Q85 16.33 84.72 16.44Q84.43 16.55 84.3 16.74Q84.17 16.93 84.17 17.16Q84.17 17.44 84.35 17.6Q84.52 17.77 84.8 17.86Q85.08 17.96 85.42 18.04Q85.76 18.12 86.1 18.22Q86.44 18.32 86.72 18.47Q87 18.63 87.18 18.89Q87.35 19.16 87.35 19.57Q87.35 19.96 87.13 20.31Q86.92 20.65 86.46 20.85Q86.01 21.06 85.32 21.06Z M89.79 21V15.75H92Q92.84 15.75 93.48 16.08Q94.12 16.41 94.48 17Q94.83 17.59 94.83 18.38Q94.83 19.16 94.48 19.75Q94.12 20.34 93.48 20.67Q92.84 21 92 21ZM90.54 20.35H91.95Q92.61 20.35 93.08 20.1Q93.56 19.85 93.82 19.41Q94.08 18.96 94.08 18.38Q94.08 17.78 93.82 17.34Q93.56 16.9 93.08 16.65Q92.61 16.4 91.95 16.4H90.54Z M97.79 21V15.75H98.54V20.35H101.38V21Z M106.14 21.06Q105.53 21.06 105.03 20.86Q104.52 20.66 104.15 20.3Q103.78 19.93 103.57 19.45Q103.36 18.96 103.36 18.38Q103.36 17.79 103.57 17.3Q103.78 16.82 104.16 16.45Q104.53 16.09 105.04 15.89Q105.54 15.69 106.14 15.69Q106.75 15.69 107.26 15.9Q107.78 16.1 108.14 16.51L107.65 16.98Q107.35 16.66 106.97 16.51Q106.6 16.36 106.17 16.36Q105.73 16.36 105.35 16.51Q104.97 16.66 104.69 16.93Q104.42 17.2 104.26 17.57Q104.11 17.94 104.11 18.38Q104.11 18.81 104.26 19.18Q104.42 19.55 104.69 19.82Q104.97 20.09 105.35 20.24Q105.73 20.39 106.17 20.39Q106.6 20.39 106.97 20.24Q107.35 20.09 107.65 19.76L108.14 20.23Q107.78 20.64 107.26 20.85Q106.75 21.06 106.14 21.06Z"
				var BADGE_X = 53
				var BADGE_W = 56
				var BADGE_H = 12
				var BADGE_RX = 4
				var LOCKUP_WIDTH = 110
				var LOCKUP_HEIGHT = 24

			/* 2026-12-01 定稿（110×24 全 path 版，用户确认稿 native24-preview2）：
			 * 相比旧线上版的实质修正——副标转 path（侧栏不加载 Montserrat，<text>
			 * 回退字体且被 textLength 129→107 压缩变形）、消灭 textLength 硬压、
			 * 两行行距收紧、逐字形整数网格取整。嵌入尺寸维持宿主 24px 槽位契约，
			 * 不放大、不注入宿主覆盖 CSS。颜色走官方语义变量，明暗自动翻转。 */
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
								width: LOCKUP_WIDTH,
								height: LOCKUP_HEIGHT,
								viewBox: '0 0 ' + LOCKUP_WIDTH + ' ' + LOCKUP_HEIGHT,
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
								width: BADGE_W,
								height: BADGE_H,
								rx: BADGE_RX,
								fill: 'var(--dsw-alias-label-primary, #0f1115)',
							}),
							react.createElement('path', {
								d: HARNESS_PATH_24,
								fill: 'var(--dsw-alias-label-primary-inverted, #ffffff)',
							}),
							react.createElement('path', {
								d: SUB_PATH_24,
								fill: 'var(--dsw-alias-label-tertiary, #81858c)',
							}),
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
