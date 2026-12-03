import { defineConfig } from 'tsdown'

// 单入口 host 半插件（纯 host，无 client UI）：
// - lib/index.js：loader 按包名装载的 cordis 插件（package.json main）。
// @deepseek-ai/* 全部 external（随宿主解析）；对 dsh 服务缝零静态导入
// （唯一例外 index.ts 对 @deepseek-ai/cordis Service 基类与 resume.ts 对
// @deepseek-ai/dsh-llm createUserMessage 消息工厂——均为构建期类型缝 +
// 运行时 external，由宿主 node_modules 解析）。
const base = () => ({
  outDir: 'lib',
  format: 'esm' as const,
  platform: 'node' as const,
  target: 'node24',
  external: ['@deepseek-ai/cordis', '@deepseek-ai/dsh-llm'],
  // dsh loader 按 package.json main/exports 解析 lib/*.js；锁死 .js 后缀。
  outExtensions: () => ({ js: '.js' }),
  dts: false,
})

export default defineConfig([{ ...base(), entry: ['src/host/index.ts'], clean: true }])
