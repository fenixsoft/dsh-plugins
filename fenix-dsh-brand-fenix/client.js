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
 *      A 起家；2026-12-01 Montserrat 110×24 版；2026-12-18 定稿：与官网
 *      dev.icyfenix.cn 页头同源的 Fenix Harness 锁定标，107.37×24；2026-12-18 用户反馈
 *      侧栏文字偏小，宽度 +12px，高度守 24px 槽位契约，增量全部给右列）：左半 FENIX
 *      科技体连字字形（按用户设计稿逐像素测量矢量化，F–E 共用顶横、45° 切口、
 *      F 左上圆角、X 断臂），右列 HARNESS 胶囊（Archivo 700）+ AI-NATIVE SDLC
 *      （IBM Plex Mono 500，与胶囊等宽）。全部字形为轮廓 path（不依赖
 *      @font-face 加载时序），配色走官方语义变量：FENIX/胶囊 =
 *      --dsw-alias-label-primary，HARNESS = --dsw-alias-label-primary-inverted，
 *      副标 = --dsw-alias-label-tertiary。画布 24 高与宿主 .brand 容器 1:1
 *      （维持 24px 槽位契约，不放大、不注入宿主覆盖 CSS）。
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

			/* 2026-12-18 定稿：与 dev.icyfenix.cn 官网页头同源的 Fenix Harness 锁定标（三端同源，由
			 * design/logo/tools/emit_lockup_js.py 生成）。布局：左半 FENIX 科技体连字字形（按设计稿逐像素
			 * 测量后矢量化：F–E 共用顶横、E 底横接 N 竖笔、45° 切口、F 左上圆角、X 右上臂断开），
			 * 右列上 HARNESS 胶囊（Archivo 700 大写）、下 AI-NATIVE SDLC（IBM Plex Mono 500，与 HARNESS
			 * 等宽对齐）。画布 107.37×24 嵌入 24px 槽位（高度 1:1，宽度由 SVG 定宽撑开，overflow visible）；颜色走官方语义变量明暗自适应。 */
			var LOCKUP_W = 107.37
			var LOCKUP_H = 24.0
			var FENIX_G = {x:0.0,y:6.0,s:0.171429,d:["M0 26V69H17V20A5 5 0 0 0 22 15H110L125 0H26A26 26 0 0 0 0 26Z M34 28H53L39 42H20Z M59 28H62L48 42H45Z M66 28H115L101 42H74V54H137V69H76A18 18 0 0 1 58 51V42Z M121 69V9A9 9 0 0 1 130 0H137V69Z M137 0L172 44.5V69H171L137 24Z M172 0H189V69H172Z M195 0H212V69H195Z M215 0H235L285 69H266Z M266 0H285L263 28.7L253.2 16.7Z M250 20.7L213 69H232L259.2 33.3Z"]}
			var PILL = {x:53.577,y:3.624,w:53.035,h:10.764,rx:2.274}
			var HARNESS_G = {x:56.306,y:12.114,s:0.062158,d:["M11 0V-100.1H32.8V-60.3H77.1V-100.1H98.9V0H77.1V-41.9H32.8V0Z","M116.8 0 155.2 -100.1H182.1L220.6 0H197.1L189.9 -19.7H146.4L139.2 0ZM152.6 -37.2H183.7L174.8 -61.9Q174.2 -63.4 173.4 -65.7Q172.6 -68 171.8 -70.7Q170.9 -73.4 170.1 -76.2Q169.2 -78.9 168.5 -81.1H167.7Q166.9 -78.2 165.7 -74.5Q164.6 -70.8 163.4 -67.4Q162.3 -64 161.5 -61.9Z","M238.5 0V-100.1H293.3Q304.4 -100.1 311.8 -96.1Q319.1 -92.2 322.8 -85.1Q326.4 -78 326.4 -68.8Q326.4 -59.1 322 -51.5Q317.6 -44 309.3 -40.1L329.8 0H305.8L288.1 -36.4H260.3V0ZM260.3 -53.7H290.4Q297 -53.7 300.6 -57.7Q304.3 -61.6 304.3 -68.5Q304.3 -72.9 302.6 -76Q301 -79.1 297.9 -80.8Q294.9 -82.4 290.4 -82.4H260.3Z","M350.9 0V-100.1H371L411.2 -46Q412 -45 413.3 -43.2Q414.6 -41.4 415.8 -39.7Q416.9 -37.9 417.4 -36.8L418.2 -36.9Q418.1 -39.4 418.1 -41.8Q418.1 -44.1 418.1 -46V-100.1H438.8V0H418.8L377.6 -55.3Q376.2 -57.3 374.6 -59.8Q373 -62.3 372.2 -63.6L371.5 -63.5Q371.5 -61.4 371.5 -59.3Q371.5 -57.1 371.5 -55.3V0Z","M466.9 0V-100.1H546.8V-82.2H488.7V-59.9H540V-42.2H488.7V-17.9H547.7V0Z","M611.4 1.7Q602.6 1.7 594.7 -0Q586.8 -1.8 580.8 -5.6Q574.8 -9.4 571.3 -15.4Q567.8 -21.3 567.8 -29.7Q567.8 -30.4 567.9 -31.2Q568 -32 568 -32.5H589.6Q589.5 -32.1 589.5 -31.4Q589.4 -30.7 589.4 -30.1Q589.4 -25.4 592 -22.2Q594.6 -19 599.5 -17.4Q604.5 -15.8 611.1 -15.8Q615.2 -15.8 618.5 -16.3Q621.9 -16.8 624.4 -17.7Q626.9 -18.6 628.6 -20Q630.3 -21.3 631.1 -23.1Q631.9 -24.8 631.9 -27Q631.9 -30.9 629.3 -33.4Q626.7 -35.9 622.4 -37.6Q618 -39.4 612.4 -40.8Q606.9 -42.2 601 -43.8Q595.2 -45.3 589.6 -47.6Q584.1 -49.8 579.7 -53.1Q575.3 -56.3 572.7 -61.3Q570.1 -66.2 570.1 -73.2Q570.1 -80.5 573.3 -86Q576.4 -91.4 582 -94.9Q587.7 -98.4 595.2 -100.1Q602.6 -101.8 611.3 -101.8Q619.5 -101.8 626.8 -100.1Q634.1 -98.4 639.6 -94.8Q645.2 -91.2 648.3 -85.6Q651.5 -80.1 651.5 -72.4V-70.6H630.2V-71.9Q630.2 -75.8 627.9 -78.6Q625.7 -81.4 621.4 -82.9Q617.2 -84.5 611.4 -84.5Q605.3 -84.5 601 -83.4Q596.7 -82.2 594.5 -80Q592.2 -77.8 592.2 -74.6Q592.2 -71.2 594.8 -68.9Q597.4 -66.5 601.8 -64.9Q606.2 -63.3 611.7 -61.9Q617.3 -60.6 623.1 -59Q629 -57.4 634.5 -55.3Q640.1 -53.1 644.5 -49.8Q648.9 -46.5 651.4 -41.7Q654 -36.9 654 -30.2Q654 -18.7 648.5 -11.6Q643 -4.6 633.3 -1.4Q623.7 1.7 611.4 1.7Z","M716.3 1.7Q707.6 1.7 699.7 -0Q691.8 -1.8 685.8 -5.6Q679.7 -9.4 676.3 -15.4Q672.8 -21.3 672.8 -29.7Q672.8 -30.4 672.9 -31.2Q672.9 -32 673 -32.5H694.5Q694.5 -32.1 694.4 -31.4Q694.4 -30.7 694.4 -30.1Q694.4 -25.4 697 -22.2Q699.6 -19 704.5 -17.4Q709.4 -15.8 716 -15.8Q720.2 -15.8 723.5 -16.3Q726.9 -16.8 729.4 -17.7Q731.9 -18.6 733.6 -20Q735.3 -21.3 736.1 -23.1Q736.9 -24.8 736.9 -27Q736.9 -30.9 734.3 -33.4Q731.7 -35.9 727.3 -37.6Q722.9 -39.4 717.4 -40.8Q711.9 -42.2 706 -43.8Q700.2 -45.3 694.6 -47.6Q689.1 -49.8 684.7 -53.1Q680.3 -56.3 677.7 -61.3Q675.1 -66.2 675.1 -73.2Q675.1 -80.5 678.2 -86Q681.4 -91.4 687 -94.9Q692.7 -98.4 700.1 -100.1Q707.6 -101.8 716.3 -101.8Q724.5 -101.8 731.8 -100.1Q739 -98.4 744.6 -94.8Q750.1 -91.2 753.3 -85.6Q756.4 -80.1 756.5 -72.4V-70.6H735.2V-71.9Q735.2 -75.8 732.9 -78.6Q730.6 -81.4 726.4 -82.9Q722.2 -84.5 716.4 -84.5Q710.3 -84.5 706 -83.4Q701.7 -82.2 699.5 -80Q697.2 -77.8 697.2 -74.6Q697.2 -71.2 699.8 -68.9Q702.4 -66.5 706.8 -64.9Q711.2 -63.3 716.7 -61.9Q722.3 -60.6 728.1 -59Q734 -57.4 739.5 -55.3Q745 -53.1 749.4 -49.8Q753.8 -46.5 756.4 -41.7Q759 -36.9 759 -30.2Q759 -18.7 753.5 -11.6Q748 -4.6 738.3 -1.4Q728.7 1.7 716.3 1.7Z"]}
			var TAGLINE_G = {x:53.577,y:20.376,s:0.037143,d:["M66.2 0 58.6 -26.6H26.8L19.2 0H2.9L32.1 -100H54L83.2 0ZM43.3 -83.8H42.1L29.8 -40H55.6Z","M116.1 0V-12.2H139.6V-87.8H116.1V-100H179.2V-87.8H155.7V-12.2H179.2V0Z","M230.7 -35.8V-51.4H273.9V-35.8Z","M339.6 -76.9H338.3V0H324.3V-100H344.9L374.3 -23.1H375.6V-100H389.6V0H369Z","M484.8 0 477.3 -26.6H445.4L437.9 0H421.5L450.7 -100H472.7L501.9 0ZM461.9 -83.8H460.8L448.5 -40H474.2Z","M574.3 -86.5V0H558.3V-86.5H526.9V-100H605.7V-86.5Z","M639.4 0V-12.2H662.9V-87.8H639.4V-100H702.5V-87.8H679V-12.2H702.5V0Z","M764.5 0 736.2 -100H753.6L766.7 -49.6L775.5 -15.6H776.3L785.1 -49.6L798.4 -100H815L786.8 0Z","M849.6 0V-100H912.2V-86.5H865.7V-57.4H910.5V-44H865.7V-13.5H912.2V0Z","M1088.8 1.7Q1075.7 1.7 1066.8 -2.9Q1058 -7.4 1052.2 -15L1062.5 -24.9Q1068.3 -18.1 1074.7 -14.8Q1081.2 -11.6 1089.3 -11.6Q1098.8 -11.6 1103.9 -15.9Q1109 -20.2 1109 -28.2Q1109 -34.7 1105.2 -38.2Q1101.5 -41.7 1092.5 -43.3L1081.6 -45Q1074.4 -46.1 1069.6 -48.8Q1064.7 -51.4 1061.7 -55.1Q1058.7 -58.7 1057.3 -63.3Q1056 -67.8 1056 -72.8Q1056 -87 1065.1 -94.3Q1074.3 -101.7 1090.3 -101.7Q1102.2 -101.7 1110.6 -97.9Q1119 -94.1 1124.1 -87.2L1114.1 -77.2Q1110 -82.2 1104.3 -85.3Q1098.6 -88.4 1090.3 -88.4Q1081.5 -88.4 1076.8 -84.6Q1072.1 -80.8 1072.1 -73.5Q1072.1 -67.3 1075.8 -63.8Q1079.4 -60.3 1088.8 -58.7L1099.4 -56.9Q1112.8 -54.4 1119 -47.1Q1125.2 -39.7 1125.2 -29.1Q1125.2 -22.2 1122.8 -16.5Q1120.4 -10.7 1115.8 -6.7Q1111.1 -2.7 1104.3 -0.5Q1097.5 1.7 1088.8 1.7Z","M1163.1 -100H1192.9Q1212 -100 1221.3 -87.2Q1230.5 -74.5 1230.5 -50Q1230.5 -25.5 1221.3 -12.8Q1212 0 1192.9 0H1163.1ZM1191.8 -13.2Q1202.9 -13.2 1208.3 -20.6Q1213.6 -27.9 1213.6 -41.7V-58.3Q1213.6 -72.1 1208.3 -79.4Q1202.9 -86.8 1191.8 -86.8H1179V-13.2Z","M1271.4 0V-100H1287.5V-13.5H1333V0Z","M1406.5 1.7Q1387.4 1.7 1378.2 -11.7Q1368.9 -25.2 1368.9 -50Q1368.9 -74.8 1378.2 -88.3Q1387.4 -101.7 1406.5 -101.7Q1413.8 -101.7 1419.2 -99.8Q1424.5 -97.9 1428.4 -94.5Q1432.3 -91.1 1434.9 -86.6Q1437.6 -82.1 1439.3 -76.9L1424.8 -72.1Q1423.7 -75.5 1422.2 -78.5Q1420.8 -81.5 1418.7 -83.7Q1416.5 -85.8 1413.6 -87.1Q1410.6 -88.4 1406.3 -88.4Q1395.7 -88.4 1390.9 -80.3Q1386 -72.2 1386 -58.5V-41.5Q1386 -27.8 1390.9 -19.7Q1395.7 -11.6 1406.3 -11.6Q1410.6 -11.6 1413.6 -12.9Q1416.5 -14.2 1418.7 -16.3Q1420.8 -18.5 1422.2 -21.5Q1423.7 -24.5 1424.8 -27.9L1439.3 -23.1Q1437.6 -17.9 1434.9 -13.4Q1432.3 -8.9 1428.4 -5.5Q1424.5 -2.1 1419.2 -0.2Q1413.8 1.7 1406.5 1.7Z"]}

			var FenixName = function () {
				var glyphGroup = function (g, fill) {
					return react.createElement(
						'g',
						{ transform: 'translate(' + g.x + ',' + g.y + ') scale(' + g.s + ')', fill: fill },
						g.d.map(function (d) { return react.createElement('path', { d: d }) }),
					)
				}
				return react.createElement(
					'span',
					{ className: 'fdxbrand-name', style: { display: 'inline-flex', alignItems: 'center' } },
					react.createElement(
						'svg',
						{
							width: LOCKUP_W,
							height: LOCKUP_H,
							viewBox: '0 0 ' + LOCKUP_W + ' ' + LOCKUP_H,
							role: 'img',
							'aria-label': 'Fenix Harness — AI-Native SDLC',
							style: { display: 'block', overflow: 'visible' },
						},
						react.createElement('rect', {
							x: PILL.x, y: PILL.y, width: PILL.w, height: PILL.h, rx: PILL.rx,
							fill: 'var(--dsw-alias-label-primary, #0f1115)',
						}),
						glyphGroup(FENIX_G, 'var(--dsw-alias-label-primary, #0f1115)'),
						glyphGroup(HARNESS_G, 'var(--dsw-alias-label-primary-inverted, #ffffff)'),
						glyphGroup(TAGLINE_G, 'var(--dsw-alias-label-tertiary, #81858c)'),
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
