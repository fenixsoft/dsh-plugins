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

			/* 137×30 原生画布（1x 侧栏直接按此尺寸渲染，无 viewBox 缩放；fontTools
			 * 描线自 montserrat-800/600/500，逐字形整数网格取整）。FENIX 16px/800 基线
			 * y=12.5 宽 56.14 → 徽章 x=65（间距 9）；徽章 70×15 rx=5 贴顶；HARNESS
			 * 10.5px/600 基线 y=11 胶囊内水平居中（x=70，宽 60.29）；副标 9.5px/500
			 * ls=2 自然宽 134.79≈主行 135，零 textLength 拉伸。 */
				var FENIX_PATH_30 = "M1.12 12.5V1.3H9.9V3.75H4.29V12.5ZM4.06 8.66V6.21H9.23V8.66Z M13.12 12.5V1.3H21.9V3.75H16.26V10.05H22.11V12.5ZM16.03 8V5.64H21.23V8Z M25.12 12.5V1.3H27.73L33.9 8.76H32.67V1.3H35.78V12.5H33.17L26.99 5.04H28.22V12.5Z M39.12 12.5V1.3H42.29V12.5Z M43.97 12.5 48.86 5.7 48.85 7.96 44.14 1.3H47.71L50.72 5.64L49.2 5.65L52.16 1.3H55.58L50.88 7.83V5.59L55.84 12.5H52.19L49.14 7.94H50.59L47.58 12.5Z"
				var HARNESS_PATH_30 = "M76.15 11V3.65H77.52V11ZM70.99 11V3.65H72.35V11ZM72.24 7.85V6.68H76.26V7.85Z M79.95 11 83.25 3.65H84.6L87.92 11H86.49L83.64 4.37H84.19L81.35 11ZM81.47 9.3 81.84 8.23H85.81L86.17 9.3Z M89.99 11V3.65H93Q94.47 3.65 95.31 4.34Q96.14 5.04 96.14 6.26Q96.14 7.07 95.76 7.66Q95.38 8.24 94.69 8.55Q93.99 8.86 93.01 8.86H90.74L91.35 8.24V11ZM94.8 11 92.94 8.33H94.4L96.27 11ZM91.35 8.39 90.74 7.73H92.95Q93.85 7.73 94.31 7.35Q94.76 6.96 94.76 6.26Q94.76 5.56 94.31 5.18Q93.85 4.8 92.95 4.8H90.74L91.35 4.13Z M98.99 11V3.65H100.11L104.72 9.31H104.16V3.65H105.52V11H104.39L99.78 5.34H100.34V11Z M108.99 11V3.65H114.35V4.79H110.35V9.86H114.5V11ZM110.25 7.83V6.71H113.9V7.83Z M119.27 11.11Q118.4 11.11 117.62 10.86Q116.83 10.61 116.37 10.22L116.84 9.16Q117.28 9.51 117.93 9.74Q118.58 9.97 119.27 9.97Q119.84 9.97 120.2 9.84Q120.56 9.72 120.72 9.5Q120.89 9.29 120.89 9.02Q120.89 8.68 120.65 8.47Q120.41 8.27 120.03 8.15Q119.64 8.03 119.18 7.92Q118.71 7.82 118.24 7.68Q117.77 7.54 117.39 7.31Q117.01 7.08 116.77 6.71Q116.53 6.33 116.53 5.74Q116.53 5.14 116.85 4.64Q117.17 4.14 117.82 3.84Q118.48 3.54 119.49 3.54Q120.15 3.54 120.8 3.71Q121.45 3.88 121.93 4.2L121.5 5.26Q121.01 4.96 120.48 4.82Q119.96 4.68 119.48 4.68Q118.91 4.68 118.56 4.82Q118.2 4.95 118.04 5.17Q117.88 5.39 117.88 5.68Q117.88 6.01 118.12 6.22Q118.35 6.42 118.74 6.54Q119.12 6.65 119.59 6.76Q120.06 6.87 120.53 7.01Q121 7.15 121.38 7.37Q121.76 7.59 122 7.97Q122.24 8.34 122.24 8.92Q122.24 9.51 121.92 10.01Q121.6 10.51 120.94 10.81Q120.27 11.11 119.27 11.11Z M127.27 11.11Q126.4 11.11 125.62 10.86Q124.83 10.61 124.37 10.22L124.84 9.16Q125.28 9.51 125.93 9.74Q126.58 9.97 127.27 9.97Q127.84 9.97 128.2 9.84Q128.56 9.72 128.72 9.5Q128.89 9.29 128.89 9.02Q128.89 8.68 128.65 8.47Q128.41 8.27 128.03 8.15Q127.64 8.03 127.18 7.92Q126.71 7.82 126.24 7.68Q125.77 7.54 125.39 7.31Q125.01 7.08 124.77 6.71Q124.53 6.33 124.53 5.74Q124.53 5.14 124.85 4.64Q125.17 4.14 125.82 3.84Q126.48 3.54 127.49 3.54Q128.15 3.54 128.8 3.71Q129.45 3.88 129.93 4.2L129.5 5.26Q129.01 4.96 128.48 4.82Q127.96 4.68 127.48 4.68Q126.91 4.68 126.56 4.82Q126.2 4.95 126.04 5.17Q125.88 5.39 125.88 5.68Q125.88 6.01 126.12 6.22Q126.35 6.42 126.74 6.54Q127.12 6.65 127.59 6.76Q128.06 6.87 128.53 7.01Q129 7.15 129.38 7.37Q129.76 7.59 130 7.97Q130.24 8.34 130.24 8.92Q130.24 9.51 129.92 10.01Q129.6 10.51 128.94 10.81Q128.27 11.11 127.27 11.11Z"
				var SUB_PATH_30 = "M2.32 26V20.18H0.04V19.35H5.54V20.18H3.26V26Z M13.77 26V19.35H14.72V26ZM9 26V19.35H9.95V26ZM9.85 23.04V22.21H13.85V23.04Z M18 26V19.35H22.69V20.18H18.95V25.17H22.82V26ZM18.86 23.03V22.22H22.28V23.03Z M29.99 26 33 19.35H33.94L36.96 26H35.97L33.28 19.88H33.66L30.97 26ZM31.27 24.34 31.53 23.58H35.27L35.55 24.34Z M40 26V19.35H40.95V26Z M44.54 23.79V23H47.1V23.79Z M51 26V19.35H51.78L56.17 24.81H55.77V19.35H56.72V26H55.94L51.54 20.54H51.95V26Z M58.99 26 62 19.35H62.94L65.96 26H64.97L62.28 19.88H62.66L59.97 26ZM60.27 24.34 60.53 23.58H64.27L64.55 24.34Z M70.32 26V20.18H68.04V19.35H73.54V20.18H71.26V26Z M77 26V19.35H77.95V26Z M83.92 26 80.99 19.35H82.02L84.7 25.49H84.12L86.82 19.35H87.77L84.86 26Z M91 26V19.35H95.69V20.18H91.95V25.17H95.82V26ZM91.86 23.03V22.22H95.28V23.03Z M105.94 26.08Q105.18 26.08 104.48 25.84Q103.79 25.61 103.39 25.24L103.74 24.5Q104.12 24.83 104.71 25.05Q105.3 25.27 105.94 25.27Q106.52 25.27 106.88 25.14Q107.24 25 107.41 24.77Q107.58 24.54 107.58 24.24Q107.58 23.9 107.36 23.69Q107.13 23.48 106.78 23.35Q106.42 23.23 105.99 23.13Q105.56 23.04 105.13 22.91Q104.7 22.78 104.34 22.58Q103.99 22.38 103.77 22.04Q103.55 21.71 103.55 21.17Q103.55 20.66 103.82 20.23Q104.09 19.8 104.66 19.54Q105.22 19.27 106.1 19.27Q106.68 19.27 107.25 19.43Q107.82 19.58 108.23 19.86L107.92 20.62Q107.49 20.34 107.02 20.21Q106.54 20.08 106.1 20.08Q105.54 20.08 105.18 20.22Q104.81 20.37 104.65 20.6Q104.48 20.84 104.48 21.14Q104.48 21.49 104.71 21.7Q104.93 21.91 105.28 22.03Q105.64 22.15 106.07 22.25Q106.5 22.35 106.93 22.48Q107.36 22.6 107.72 22.8Q108.07 23 108.29 23.33Q108.51 23.66 108.51 24.19Q108.51 24.69 108.23 25.12Q107.96 25.55 107.38 25.81Q106.81 26.08 105.94 26.08Z M112 26V19.35H114.8Q115.86 19.35 116.68 19.77Q117.49 20.19 117.94 20.94Q118.39 21.69 118.39 22.68Q118.39 23.66 117.94 24.41Q117.49 25.16 116.68 25.58Q115.86 26 114.8 26ZM112.95 25.17H114.74Q115.57 25.17 116.17 24.86Q116.78 24.55 117.11 23.98Q117.44 23.42 117.44 22.68Q117.44 21.92 117.11 21.36Q116.78 20.8 116.17 20.49Q115.57 20.18 114.74 20.18H112.95Z M121 26V19.35H121.95V25.17H125.55V26Z M131.97 26.08Q131.21 26.08 130.57 25.82Q129.93 25.57 129.46 25.11Q128.99 24.65 128.72 24.03Q128.46 23.42 128.46 22.68Q128.46 21.93 128.72 21.32Q128.99 20.7 129.46 20.24Q129.94 19.78 130.58 19.53Q131.22 19.27 131.98 19.27Q132.75 19.27 133.4 19.54Q134.05 19.8 134.51 20.31L133.89 20.91Q133.51 20.51 133.03 20.31Q132.56 20.12 132.02 20.12Q131.46 20.12 130.98 20.31Q130.5 20.5 130.15 20.84Q129.8 21.18 129.6 21.65Q129.41 22.12 129.41 22.68Q129.41 23.23 129.6 23.7Q129.8 24.17 130.15 24.51Q130.5 24.85 130.98 25.04Q131.46 25.23 132.02 25.23Q132.56 25.23 133.03 25.04Q133.51 24.84 133.89 24.43L134.51 25.03Q134.05 25.54 133.4 25.81Q132.75 26.08 131.97 26.08Z"
				var BADGE_X = 65
				var BADGE_W = 70
				var BADGE_H = 15
				var BADGE_RX = 5
				var LOCKUP_WIDTH = 137
				var LOCKUP_HEIGHT = 30

			/* 2026-12-01 嵌入尺寸调大版：原生 137×30（原 124×24），全字形转 path
			 * （副标也转 path——侧栏不加载 Montserrat，<text> 会回退字体且被
			 * textLength 压缩变形；path 后三端像素一致）。两行行距按用户要求收紧
			 * （副标基线 y=26）。宿主 brand/brandIdentity/brandName 三层固定
			 * height:24px + brand 按钮 overflow:hidden 会把 >24px 的内容裁掉，故由
			 * 本组件注入一条 CSS 放开宿主高度（logoRow 行高 40px 有余量）；类名用
			 * [class*=] 语义后缀匹配（css-modules 哈希前缀 hHd-Xa 跨版本若变则选择
			 * 器失配，svg 回落被裁 24px 高，不致破版）。颜色走官方语义变量，明暗自动翻转。 */
				var FenixName = function () {
					return react.createElement(
						'span',
						{
							className: 'fdxbrand-name',
							style: { display: 'inline-flex', alignItems: 'center' },
						},
						react.createElement('style', null,
							'[class*="hHd-Xa_brand"]{height:auto!important}'
						),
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
								d: FENIX_PATH_30,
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
								d: HARNESS_PATH_30,
								fill: 'var(--dsw-alias-label-primary-inverted, #ffffff)',
							}),
							react.createElement('path', {
								d: SUB_PATH_30,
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
						/* 返回值语义对齐兄弟插件口径「清理是否实际执行」：注入的 style 标签位于本插件槽位 DOM 内部，随槽位卸载自动移除，无监听器等本地资源需手动清理，恒返回 true */
						return true
					}
				},
			}
		},
	})
})()
