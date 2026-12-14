/**
 * fenix-dsh-pinned-tabs — Host 半。
 *
 * 本插件全部逻辑位于 client.js（浏览器侧页签栏 React 组件 + 常驻 iframe 舞台 +
 * 三种固定入口 + 嵌入模式）。Host 半保持空 apply：loader 条目按包名装载时需要
 * 一个可加载的 cordis 插件，先例 fenix-dsh-sidebar-tabs/index.js、
 * fenix-dsh-settings-dock/index.js。
 */
export function apply() {}
