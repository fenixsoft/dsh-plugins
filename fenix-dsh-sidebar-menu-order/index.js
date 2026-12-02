/**
 * fenix-dsh-sidebar-menu-order — Host 半。
 *
 * 本插件全部逻辑位于 client.js（浏览器侧拖动排序注入 + 顺序持久化 + 自愈）。
 * Host 半保持空 apply：loader 条目按包名装载时需要一个可加载的 cordis 插件，
 * 先例 fenix-dsh-sidebar-tabs/index.js、fenix-dsh-settings-dock/index.js。
 */
export function apply() {}
