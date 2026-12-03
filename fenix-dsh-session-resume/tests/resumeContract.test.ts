/**
 * Host 插件装载契约守卫：static inject 声明（真机装载缝——缺声明时 cordis
 * 代理构造期即抛 cannot get property … without inject → loader
 * 「1 entry did not activate」，grouper 0.2.0-rc.2 实锤）、服务名、
 * 合成消息契约（固定模板、非空、来源 user）。
 */
import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import FenixSessionResume, { SERVICE_NAME } from '../src/host/index.js'
import { RESUME_MESSAGE_TEXT, createDefaultResumeMessage } from '../src/host/resumeScan.js'
import { startResumeSchedule } from '../src/host/resume.js'
import type { ResumeUserMessage } from '../src/types/seam.js'

describe('装载契约：static inject 声明', () => {
  it('static inject = workspaceRegistry + sessionPersistence（逐名守卫）', () => {
    const inject = FenixSessionResume.inject as unknown
    expect(Array.isArray(inject)).toBe(true)
    expect(inject).toContain('workspaceRegistry')
    expect(inject).toContain('sessionPersistence')
  })

  it('恢复通道 sessionController 不进 static inject（经 ctx.inject 晚绑，官方 dsh-schedule 姿势）', () => {
    const inject = FenixSessionResume.inject as readonly string[]
    expect(inject).not.toContain('sessionController')
  })

  it('服务名常量 = fenix-dsh-session-resume（loader 条目 id 对齐）', () => {
    expect(SERVICE_NAME).toBe('fenix-dsh-session-resume')
  })
})

describe('合成续接消息契约', () => {
  it('固定模板短文本非空且不依会话内容（MUST NOT 重放用户原文）', () => {
    expect(typeof RESUME_MESSAGE_TEXT).toBe('string')
    expect(RESUME_MESSAGE_TEXT.length).toBeGreaterThan(0)
    expect(RESUME_MESSAGE_TEXT.length).toBeLessThanOrEqual(10)
  })

  it('缺省工厂产出控制器同款形态：来源 user、content 含非空 text 块', async () => {
    // dsh-llm 真实 lib 由 vitest 解析（本机 dsh 安装布局）；缺失则跳过
    // （结构性契约已由上一用例与 resumeRules/scheduler 替身覆盖）。
    const message = await createDefaultResumeMessage()
    if (message === undefined) return
    const userMessage = message as ResumeUserMessage
    expect(userMessage.role).toBe('user')
    expect(userMessage.source).toEqual({ kind: 'user' })
    expect(userMessage.id).toBeTruthy()
    const textBlock = userMessage.content[0] as { type: string; text?: string } | undefined
    expect(textBlock?.type).toBe('text')
    expect((textBlock?.text ?? '').length).toBeGreaterThan(0)
  }, 15_000)
})

describe('调度器装配契约', () => {
  it('startResumeSchedule 返回可停止句柄（卸载语义）', () => {
    const handle = startResumeSchedule({
      items: [],
      staggerMs: 30_000,
      resumedThisBoot: new Set(),
      isActiveSession: () => false,
      resolveAgent: async () => {
        throw new Error('不应被调用')
      },
      createResumeMessage: async () => {
        throw new Error('不应被调用')
      },
      log: { info: () => undefined, warn: () => undefined },
    })
    expect(typeof handle.stop).toBe('function')
    handle.stop()
  })
})

describe('构建产物契约（lib 不入库，源文件存在性守卫）', () => {
  it('交付面文件齐备（package.json main/exports、patch、README）', () => {
    expect(existsSync(new URL('../package.json', import.meta.url))).toBe(true)
    expect(existsSync(new URL('../cordis.patch.yml', import.meta.url))).toBe(true)
    expect(existsSync(new URL('../README.zh.md', import.meta.url))).toBe(true)
    expect(existsSync(new URL('../src/host/index.ts', import.meta.url))).toBe(true)
    expect(existsSync(new URL('../src/host/resumeScan.ts', import.meta.url))).toBe(true)
    expect(existsSync(new URL('../src/host/resume.ts', import.meta.url))).toBe(true)
    expect(existsSync(new URL('../src/shared/resumeRules.ts', import.meta.url))).toBe(true)
    expect(existsSync(new URL('../src/types/dsh-runtime.d.ts', import.meta.url))).toBe(true)
  })
})
