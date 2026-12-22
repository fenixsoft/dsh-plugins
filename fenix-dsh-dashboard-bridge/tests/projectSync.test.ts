/**
 * Client 半单测（2026-10 分组化数据流 + move-project-nav-to-workspace-rows
 * 工作区自动对齐步）：reconcile 三态与幂等、失败兜底、同步循环（假定时器/
 * 焦点桩）、项目列表解析、数据源（store）契约、工作区对齐四态（新建/已存在
 * 跳过/删除项目不删工作区/拉取失败整轮跳过）、zombie 自愈闸文案锚契约
 * （宿主 inactive context 错误文案漂移防护：源码锚与宿主文案一致性钉）。
 */
import { describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import {
  DEFAULT_POLL_INTERVAL_MS,
  MIN_POLL_INTERVAL_MS,
  compareNames,
  parseProjectNames,
  parseProjectSummaries,
  reconcileProjects,
  startProjectSync,
} from '../src/client/projectSync.js'
import { projectEntrySink } from '../src/client/index.js'
import { installUrlRouter } from '../src/client/urlRouter.js'
import type {
  ProjectEntrySink,
  ProjectRowInfo,
  ProjectSummaryProjection,
  SyncTimer,
  WorkspaceItemLike,
} from '../src/client/projectSync.js'
import { projectGroupStore } from '../src/client/panels.js'

const tick = () => new Promise((resolve) => setTimeout(resolve, 0))

/** 等待启动拉取 + 对齐步整链落定（pull → reconcile → setProjects → align）。 */
const settle = async (): Promise<void> => {
  for (let i = 0; i < 6; i += 1) await tick()
}

interface RecordingSink extends ProjectEntrySink {
  readonly added: string[]
  readonly removed: string[]
  readonly projectSets: readonly (readonly string[])[]
  readonly rowSets: readonly (readonly ProjectRowInfo[])[]
  readonly summarySets: readonly (readonly ProjectSummaryProjection[])[]
  calls(): number
}

function recordingSink(): RecordingSink {
  const added: string[] = []
  const removed: string[] = []
  const projectSets: (readonly string[])[] = []
  const rowSets: (readonly ProjectRowInfo[])[] = []
  const summarySets: (readonly ProjectSummaryProjection[])[] = []
  return {
    added,
    removed,
    projectSets,
    rowSets,
    summarySets,
    addProject(name) {
      added.push(name)
    },
    removeProject(name) {
      removed.push(name)
    },
    setProjects(names) {
      projectSets.push([...names])
    },
    setProjectRows(rows) {
      rowSets.push([...rows])
    },
    setProjectSummaries(summaries) {
      summarySets.push([...summaries])
    },
    calls: () => added.length + removed.length,
  }
}

function fakeTimer(): SyncTimer & {
  triggerInterval(): void
  triggerFocus(): void
  cleared: boolean
  focusUnsubscribed: boolean
  intervalMs: number | undefined
} {
  let intervalFn: (() => void) | undefined
  let focusFn: (() => void) | undefined
  const state = {
    cleared: false,
    focusUnsubscribed: false,
    intervalMs: undefined as number | undefined,
    triggerInterval() {
      void intervalFn?.()
    },
    triggerFocus() {
      void focusFn?.()
    },
  }
  return {
    get cleared() {
      return state.cleared
    },
    get focusUnsubscribed() {
      return state.focusUnsubscribed
    },
    get intervalMs() {
      return state.intervalMs
    },
    triggerInterval: state.triggerInterval,
    triggerFocus: state.triggerFocus,
    setInterval(fn, ms) {
      intervalFn = fn
      state.intervalMs = ms
      return Symbol('interval-handle')
    },
    clear() {
      state.cleared = true
    },
    onFocus(fn) {
      focusFn = fn
      return () => {
        state.focusUnsubscribed = true
      }
    },
  }
}

/** 工作区快照行构造（WorkspaceItemLike）。 */
const wsItem = (workspaceId: string, path: string, title: string): WorkspaceItemLike => ({ workspaceId, path, title })

/** 对齐步依赖装配：固定 payload + 工作区快照 + create 调用迹。 */
function alignFixture(items: readonly WorkspaceItemLike[], payload: unknown) {
  const created: string[] = []
  return {
    created,
    deps: {
      fetchProjectRows: async () => payload,
      workspaceItems: () => items,
      createWorkspace: async (input: { readonly path: string }) => {
        created.push(input.path)
        return { workspaceId: `w-${created.length}` }
      },
    },
  }
}

describe('reconcileProjects（main 面板差异，指纹幂等）', () => {
  it('新增：空 → {a,b} 全部注册（名称序无关差异数）', () => {
    const sink = recordingSink()
    const next = reconcileProjects(new Set(), ['b', 'a'], sink)
    expect(sink.added.sort()).toEqual(['a', 'b'])
    expect(sink.removed).toEqual([])
    expect([...next].sort()).toEqual(['a', 'b'])
  })

  it('移除：消失项目 dispose，保留项零操作', () => {
    const sink = recordingSink()
    const next = reconcileProjects(new Set(['a', 'b']), ['a'], sink)
    expect(sink.removed).toEqual(['b'])
    expect(sink.added).toEqual([])
    expect([...next]).toEqual(['a'])
  })

  it('无变化：指纹一致零操作（连续同列表零重注册）', () => {
    const sink = recordingSink()
    const current = new Set(['a', 'b'])
    const once = reconcileProjects(current, ['a', 'b'], sink)
    expect(sink.calls()).toBe(0)
    const twice = reconcileProjects(once, ['b', 'a'], sink)
    expect(sink.calls()).toBe(0)
    expect(twice).toEqual(once)
  })

  it('重复名去重后视为单项目', () => {
    const sink = recordingSink()
    const next = reconcileProjects(new Set(), ['x', 'x', 'a'], sink)
    expect(sink.added.sort()).toEqual(['a', 'x'])
    expect(next.size).toBe(2)
  })

  it('compareNames 码点序确定', () => {
    expect(compareNames('a', 'b')).toBe(-1)
    expect(compareNames('b', 'a')).toBe(1)
    expect(compareNames('same', 'same')).toBe(0)
  })
})

describe('parseProjectNames', () => {
  it('解析 {projects:[{name}]} 形状', () => {
    expect(parseProjectNames({ projects: [{ name: 'fenix-harness' }, { name: 'dsh-plugins' }] })).toEqual([
      'fenix-harness',
      'dsh-plugins',
    ])
  })

  it('空数组合法', () => {
    expect(parseProjectNames({ projects: [] })).toEqual([])
  })

  it('缺失/非字符串 name 的行跳过并计数 warn（行级漂移可观测）', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      expect(parseProjectNames({ projects: [{ name: 'a' }, {}, { name: 42 }, null, { name: 'b' }] })).toEqual(['a', 'b'])
      expect(warn).toHaveBeenCalledTimes(1)
      expect(String(warn.mock.calls[0]?.[0])).toContain('3/5')
    } finally {
      warn.mockRestore()
    }
  })

  it('projects 非空但全部行无有效 name → 抛形状异常（防「项目全部消失」静默故障）', () => {
    expect(() => parseProjectNames({ projects: [{}, { name: 42 }] })).toThrow(/形状异常/)
    expect(() => parseProjectNames({ projects: [{ title: 'renamed' }] })).toThrow(/形状异常/)
  })

  it('形状异常抛错（按拉取失败处理）', () => {
    expect(() => parseProjectNames({ items: [] })).toThrow(/projects/)
    expect(() => parseProjectNames(null)).toThrow(/projects/)
    expect(() => parseProjectNames({ projects: 'nope' })).toThrow(/projects/)
  })
})

describe('startProjectSync 同步循环', () => {
  it('启动即拉取；周期与焦点触发重拉；幂等；stop 后不再拉取', async () => {
    let list: string[] = ['a']
    let fetchCalls = 0
    const timer = fakeTimer()
    const sink = recordingSink()

    const stop = startProjectSync({
      fetchProjects: async () => {
        fetchCalls += 1
        return list
      },
      sink,
      intervalMs: 6_000,
      timer,
    })
    await tick()
    expect(fetchCalls).toBe(1)
    expect(sink.added).toEqual(['a'])
    expect(sink.projectSets).toEqual([['a']])
    // ≥ 下界的周期原样透传（< 下界的钳制行为见下方专测）。
    expect(timer.intervalMs).toBe(6_000)

    // 周期触发：列表变化 → 差异注册 + 数据源整体替换。
    list = ['a', 'b']
    timer.triggerInterval()
    await tick()
    expect(sink.added).toEqual(['a', 'b'])
    expect(sink.projectSets).toEqual([['a'], ['a', 'b']])

    // 焦点触发：列表无变化 → 面板零操作，数据源仍整体替换（store 内幂等）。
    timer.triggerFocus()
    await tick()
    expect(sink.calls()).toBe(2)
    expect(sink.projectSets).toHaveLength(3)

    // stop：清定时器 + 退订焦点 + 停止拉取。
    stop()
    expect(timer.cleared).toBe(true)
    expect(timer.focusUnsubscribed).toBe(true)
    const callsAtStop = fetchCalls
    timer.triggerInterval()
    timer.triggerFocus()
    await tick()
    expect(fetchCalls).toBe(callsAtStop)
    expect(sink.calls()).toBe(2)

    // 再次 stop 安全。
    expect(() => stop()).not.toThrow()
  })

  it('node 环境（无 window 且未注入 timer 桩）整体跳过：零拉取零计时器泄漏，no-op stop 安全（同 startAlertCountSync 口径）；缺省周期为 60s', async () => {
    expect(typeof window).toBe('undefined')
    const fetchProjects = vi.fn(async () => [] as string[])
    const stop = startProjectSync({
      fetchProjects,
      sink: recordingSink(),
      timer: undefined,
    })
    await tick()
    expect(fetchProjects).not.toHaveBeenCalled()
    expect(DEFAULT_POLL_INTERVAL_MS).toBe(60_000)
    expect(() => stop()).not.toThrow()
  })

  it('fetch reject 失败兜底：sink 不动、无未处理异常，下一轮恢复同步', async () => {
    let shouldFail = true
    const timer = fakeTimer()
    const sink = recordingSink()
    const stop = startProjectSync({
      fetchProjects: async () => {
        if (shouldFail) throw new Error('upstream down')
        return ['a']
      },
      sink,
      intervalMs: 5_000,
      timer,
    })
    await tick()
    await tick()
    expect(sink.calls()).toBe(0)
    expect(sink.projectSets).toHaveLength(0)

    shouldFail = false
    timer.triggerInterval()
    await tick()
    expect(sink.added).toEqual(['a'])
    expect(sink.projectSets).toEqual([['a']])
    stop()
  })

  it('空列表：全部项目 main 面板 dispose（固定条目不受影响），数据源清空', async () => {
    const timer = fakeTimer()
    const sink = recordingSink()
    let list: string[] = ['a', 'b']
    const stop = startProjectSync({
      fetchProjects: async () => list,
      sink,
      intervalMs: 5_000,
      timer,
    })
    await tick()
    expect(sink.calls()).toBe(2)

    list = []
    timer.triggerInterval()
    await tick()
    expect(sink.removed.sort()).toEqual(['a', 'b'])
    expect(sink.added).toHaveLength(2)
    expect(sink.projectSets.at(-1)).toEqual([])
    stop()
  })
})

describe('startProjectSync intervalMs 规整（下界钳制防御）', () => {
  it('非有限/非正数回退缺省 60s 并 warn 一次', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      for (const bad of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
        const timer = fakeTimer()
        const stop = startProjectSync({
          fetchProjects: async () => [],
          sink: recordingSink(),
          intervalMs: bad,
          timer,
        })
        expect(timer.intervalMs).toBe(DEFAULT_POLL_INTERVAL_MS)
        stop()
      }
      expect(warn).toHaveBeenCalledTimes(4)
      expect(String(warn.mock.calls[0]?.[0])).toContain('回退缺省')
    } finally {
      warn.mockRestore()
    }
  })

  it('合法但低于 5s 下界的钳到 5s 并 warn；≥5s 原样透传且不 warn', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const clampedTimer = fakeTimer()
      const stopClamped = startProjectSync({
        fetchProjects: async () => [],
        sink: recordingSink(),
        intervalMs: MIN_POLL_INTERVAL_MS - 1,
        timer: clampedTimer,
      })
      expect(clampedTimer.intervalMs).toBe(MIN_POLL_INTERVAL_MS)
      stopClamped()

      const passthroughTimer = fakeTimer()
      const stopPassthrough = startProjectSync({
        fetchProjects: async () => [],
        sink: recordingSink(),
        intervalMs: 30_000,
        timer: passthroughTimer,
      })
      expect(passthroughTimer.intervalMs).toBe(30_000)
      stopPassthrough()

      expect(warn).toHaveBeenCalledTimes(1)
      expect(String(warn.mock.calls[0]?.[0])).toContain('钳制')
    } finally {
      warn.mockRestore()
    }
  })
})

describe('工作区自动对齐（alignWorkspaces 四态 + 降级路径）', () => {
  it('①新建：exists 可达项目无命中工作区 → workspaces.create({path}) 注册（不开会话）', async () => {
    const sink = recordingSink()
    const timer = fakeTimer()
    const { created, deps } = alignFixture([wsItem('w-other', '/r/other', 'other')], {
      projects: [{ name: 'newproj', path: '/r/newproj', exists: true }],
    })
    const stop = startProjectSync({
      fetchProjects: async () => ['newproj'],
      sink,
      intervalMs: 5_000,
      timer,
      ...deps,
    })
    await settle()
    expect(created).toEqual(['/r/newproj'])
    // 行信息沉淀（名称导航路径判据消费）：names 序，path 来自 payload。
    expect(sink.rowSets.at(-1)).toEqual([{ name: 'newproj', path: '/r/newproj' }])
    stop()
  })

  it('②已存在跳过：归一化路径命中（尾斜杠差异）→ 零 create', async () => {
    const sink = recordingSink()
    const timer = fakeTimer()
    const { created, deps } = alignFixture([wsItem('w-a', '/r/a', 'a')], {
      projects: [{ name: 'a', path: '/r/a/', exists: true }],
    })
    const stop = startProjectSync({
      fetchProjects: async () => ['a'],
      sink,
      intervalMs: 5_000,
      timer,
      ...deps,
    })
    await settle()
    expect(created).toEqual([])
    expect(sink.rowSets.at(-1)).toEqual([{ name: 'a', path: '/r/a/' }])
    stop()
  })

  it('③删除项目不删工作区：项目从列表消失后其工作区保留（只增不改不删，无删除通道）', async () => {
    const sink = recordingSink()
    const timer = fakeTimer()
    const { created, deps } = alignFixture([wsItem('w-gone', '/r/gone', 'gone')], { projects: [] })
    const stop = startProjectSync({
      fetchProjects: async () => [], // 项目已全部删除
      sink,
      intervalMs: 5_000,
      timer,
      ...deps,
    })
    await settle()
    expect(created).toEqual([]) // 无对齐动作
    expect(sink.rowSets.at(-1)).toEqual([]) // 行表为空，快照不动工作区
    stop()
  })

  it('④拉取失败整轮跳过：warn 落日志、不建不删、无未处理异常', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const sink = recordingSink()
      const timer = fakeTimer()
      const { created } = alignFixture([], { projects: [] })
      const stop = startProjectSync({
        fetchProjects: async () => ['a'],
        sink,
        intervalMs: 5_000,
        timer,
        fetchProjectRows: async () => {
          throw new Error('align fetch down')
        },
        workspaceItems: () => [],
        createWorkspace: async () => {
          throw new Error('should not be called')
        },
      })
      await settle()
      expect(created).toEqual([])
      const messages = warn.mock.calls.map((call) => String(call[0]))
      expect(messages.some((message) => message.includes('对齐拉取项目列表失败') && message.includes('本轮跳过'))).toBe(
        true,
      )
      stop()
    } finally {
      warn.mockRestore()
    }
  })

  it('⑤宿主上下文失效（inactive context）：自愈停表，后续轮询 no-op 不再刷屏', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const sink = recordingSink()
      const timer = fakeTimer()
      let shouldFail = true
      const stop = startProjectSync({
        fetchProjects: async () => {
          if (shouldFail) throw new Error('cannot get required service "slots" in inactive context')
          return ['a']
        },
        sink,
        intervalMs: 5_000,
        timer,
      })
      await settle()
      // 启动拉取即命中失效上下文 → 停表自愈 + 一次性说明（不复述原始错误刷屏）。
      const messages = warn.mock.calls.map((call) => String(call[0]))
      expect(messages.some((message) => message.includes('已停用项目轮询'))).toBe(true)
      expect(messages.filter((message) => message.includes('inactive context'))).toHaveLength(0)
      expect(sink.calls()).toBe(0)

      timer.triggerInterval()
      timer.triggerFocus()
      await settle()
      // 后续 tick/focus 全部 no-op：不再触发拉取、不再追加任何 warn（防无限刷屏）。
      expect(warn.mock.calls.map((call) => String(call[0]))).toHaveLength(1)
      expect(sink.calls()).toBe(0)

      // 自愈是终态：即使宿主上下文恢复也不复活（刷新页面才由新代码接管）。
      shouldFail = false
      timer.triggerInterval()
      await settle()
      expect(sink.calls()).toBe(0)
      stop()
      expect(timer.cleared).toBe(true)
      expect(timer.focusUnsubscribed).toBe(true)
    } finally {
      warn.mockRestore()
    }
  })

  it('exists=false（目录不可达）不对齐：path null → continue，不 create', async () => {
    const sink = recordingSink()
    const timer = fakeTimer()
    const { created, deps } = alignFixture([], {
      projects: [{ name: 'ghost', path: '/no/such/dir', exists: false }],
    })
    const stop = startProjectSync({
      fetchProjects: async () => ['ghost'],
      sink,
      intervalMs: 5_000,
      timer,
      ...deps,
    })
    await settle()
    expect(created).toEqual([])
    // 不可达行仍沉淀（path null → 名称导航走 title 兜底）。
    expect(sink.rowSets.at(-1)).toEqual([{ name: 'ghost', path: null }])
    stop()
  })

  it('依赖三缺一整段禁用：fetchProjectRows 不被消费（测试桩零动作零网络）', async () => {
    const fetchRows = vi.fn(async () => ({ projects: [] }))
    const timer = fakeTimer()
    const sink = recordingSink()
    const stop = startProjectSync({
      fetchProjects: async () => ['a'],
      sink,
      intervalMs: 5_000,
      timer,
      fetchProjectRows: fetchRows,
      // workspaceItems / createWorkspace 缺席 → 整段禁用。
    })
    await settle()
    expect(fetchRows).not.toHaveBeenCalled()
    stop()
  })

  it('单项目注册失败：warn 跳过，下一项目继续（下轮重试缺失者）', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const sink = recordingSink()
      const timer = fakeTimer()
      const created: string[] = []
      const stop = startProjectSync({
        fetchProjects: async () => ['bad', 'good'],
        sink,
        intervalMs: 5_000,
        timer,
        fetchProjectRows: async () => ({
          projects: [
            { name: 'bad', path: '/r/bad', exists: true },
            { name: 'good', path: '/r/good', exists: true },
          ],
        }),
        workspaceItems: () => [],
        createWorkspace: async (input) => {
          created.push(input.path)
          if (input.path === '/r/bad') throw new Error('create boom')
          return { workspaceId: 'w-good' }
        },
      })
      await settle()
      // 首项目失败不阻断后续项目。
      expect(created).toEqual(['/r/bad', '/r/good'])
      const messages = warn.mock.calls.map((call) => String(call[0]))
      expect(messages.some((message) => message.includes('对齐注册失败') && message.includes('bad'))).toBe(true)
      stop()
    } finally {
      warn.mockRestore()
    }
  })
})

describe('parseProjectSummaries（tooltip 投影数据面，四类 fixture）', () => {
  it('① 正常摘要：全字段投影（path 判据与 parseProjectPath 同源）', () => {
    expect(
      parseProjectSummaries(
        {
          projects: [
            {
              name: 'fenix-harness',
              path: '/root/fenix-harness',
              description: 'Fenix 主仓',
              description_en: 'Fenix main repo',
              daemon: 'running',
              hosting: 'managed',
              exists: true,
              discovered: true,
              status_counts: { implementing: 2, blocked: 1 },
              task_done: 27,
              task_total: 31,
              active_runs: 2,
              spec_count: 40,
              problems: 0,
              scenario_count: 90,
              updated: 1_700_000_000,
            },
          ],
        },
        ['fenix-harness'],
      ),
    ).toEqual([
      {
        name: 'fenix-harness',
        path: '/root/fenix-harness',
        description: 'Fenix 主仓',
        description_en: 'Fenix main repo',
        daemon: 'running',
        hosting: 'managed',
        exists: true,
        discovered: true,
        error: null,
        status_counts: { implementing: 2, blocked: 1 },
        task_done: 27,
        task_total: 31,
        active_runs: 2,
      },
    ])
  })

  it('② 缺失 description：null 口径（tooltip 显示「暂无简介」不伪装）', () => {
    const [row] = parseProjectSummaries({ projects: [{ name: 'x', exists: true }] }, ['x'])
    expect(row?.description).toBeNull()
    // 英文简介同样 null 口径（project-description-bilingual 双仓镜像）
    expect(row?.description_en).toBeNull()
  })

  it('③ exists:false 降级项：path null + exists false（tooltip 回退判定的降级标记）', () => {
    expect(
      parseProjectSummaries({ projects: [{ name: 'ghost', path: '/no/such/dir', exists: false }] }, ['ghost']),
    ).toEqual([
      {
        name: 'ghost',
        path: null,
        description: null,
        description_en: null,
        daemon: null,
        hosting: null,
        exists: false,
        discovered: false,
        error: null,
        status_counts: null,
        task_done: null,
        task_total: null,
        active_runs: null,
      },
    ])
  })

  it('④ 字段全缺（null 口径）：裸 name 行投影 13 键齐、值域 null/false', () => {
    const rows = parseProjectSummaries({ projects: [{ name: 'bare' }] }, ['bare'])
    expect(rows).toHaveLength(1)
    const row = rows[0]
    if (!row) throw new Error('行缺失')
    expect(Object.keys(row).sort()).toEqual([
      'active_runs',
      'daemon',
      'description',
      'description_en',
      'discovered',
      'error',
      'exists',
      'hosting',
      'name',
      'path',
      'status_counts',
      'task_done',
      'task_total',
    ])
    expect(row.name).toBe('bare')
    expect(row.path).toBeNull()
    expect(row.exists).toBe(false)
    expect(row.status_counts).toBeNull()
    expect(row.task_done).toBeNull()
    expect(row.task_total).toBeNull()
    expect(row.active_runs).toBeNull()
  })

  it('names 序为准；payload 缺行跳过（投影缺失回退判定），行级缺失不 warn（防 60s 刷屏）', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const rows = parseProjectSummaries({ projects: [{ name: 'a', exists: true }] }, ['a', 'ghost', 'b'])
      expect(rows.map((row) => row.name)).toEqual(['a'])
      expect(warn).not.toHaveBeenCalled()
    } finally {
      warn.mockRestore()
    }
  })

  it('error 非空行保留降级标记；status_counts 非对象/非数值键 → null 口径', () => {
    const rows = parseProjectSummaries(
      { projects: [{ name: 'err', exists: true, error: 'describe failed', status_counts: 'bad' }] },
      ['err'],
    )
    expect(rows[0]?.error).toBe('describe failed')
    expect(rows[0]?.status_counts).toBeNull()
    // 空对象 counts → null（全零口径：胶囊组不渲染，与字段缺失同归 null，渲染面等价）。
    expect(parseProjectSummaries({ projects: [{ name: 'a', status_counts: {} }] }, ['a'])[0]?.status_counts).toBeNull()
    // 有键而值全漂移（值非数字）与空对象同归 null（按有效值计数判定，漂移不伪装空 counts）。
    expect(
      parseProjectSummaries({ projects: [{ name: 'a', status_counts: { done: 'x', blocked: 'y' } }] }, ['a'])[0]
        ?.status_counts,
    ).toBeNull()
    expect(
      parseProjectSummaries({ projects: [{ name: 'a', status_counts: { done: 3, bad: 'x' } }] }, ['a'])[0]
        ?.status_counts,
    ).toEqual({ done: 3 })
  })

  it('projects 非数组抛形状异常（按拉取失败处理，保留既有投影）', () => {
    expect(() => parseProjectSummaries({ items: [] }, ['a'])).toThrow(/projects 非数组/)
    expect(() => parseProjectSummaries(null, ['a'])).toThrow(/projects 非数组/)
  })
})

describe('startProjectSync 投影沉淀链路（tooltip 数据源）', () => {
  it('对齐拉取成功：sink.setProjectSummaries 以 names 序沉淀（与 rows 同 payload 零额外请求）', async () => {
    const sink = recordingSink()
    const timer = fakeTimer()
    const stop = startProjectSync({
      fetchProjects: async () => ['fenix-harness'],
      sink,
      intervalMs: 5_000,
      timer,
      fetchProjectRows: async () => ({
        projects: [{ name: 'fenix-harness', path: '/r/fenix-harness', exists: true, task_done: 1, task_total: 2, active_runs: 0 }],
      }),
      workspaceItems: () => [],
      createWorkspace: async () => ({ workspaceId: 'w' }),
    })
    await settle()
    expect(sink.summarySets.at(-1)).toEqual([
      {
        name: 'fenix-harness',
        path: '/r/fenix-harness',
        description: null,
        description_en: null,
        daemon: null,
        hosting: null,
        exists: true,
        discovered: false,
        error: null,
        status_counts: null,
        task_done: 1,
        task_total: 2,
        active_runs: 0,
      },
    ])
    stop()
  })

  it('投影拉取失败/形状漂移：warn 保留既有投影，无未处理异常', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const sink = recordingSink()
      const timer = fakeTimer()
      let fail = true
      const stop = startProjectSync({
        fetchProjects: async () => ['a'],
        sink,
        intervalMs: 5_000,
        timer,
        fetchProjectRows: async () => {
          if (fail) return { projects: 'drifted' }
          return { projects: [{ name: 'a', exists: true }] }
        },
        workspaceItems: () => [],
        createWorkspace: async () => ({ workspaceId: 'w' }),
      })
      await settle()
      expect(sink.summarySets).toHaveLength(0)
      expect(warn.mock.calls.some((call) => String(call[0]).includes('项目投影解析失败'))).toBe(true)

      fail = false
      timer.triggerInterval()
      await settle()
      expect(sink.summarySets).toHaveLength(1)
      expect(sink.summarySets.at(-1)?.[0]?.name).toBe('a')
      stop()
    } finally {
      warn.mockRestore()
    }
  })
})

describe('projectGroupStore（名称导航数据源契约）', () => {
  it('setProjects 去重 + 码点序排序；无变化零通知', () => {
    const seen: string[][] = []
    const unsubscribe = projectGroupStore.subscribe(() => {
      seen.push([...projectGroupStore.getSnapshot().projects])
    })
    projectGroupStore.setProjects(['dsh-plugins', 'fenix-harness', 'fenix-harness'])
    expect(projectGroupStore.getSnapshot().projects).toEqual(['dsh-plugins', 'fenix-harness'])
    projectGroupStore.setProjects(['fenix-harness', 'dsh-plugins'])
    expect(seen).toHaveLength(1)
    unsubscribe()
  })

  it('setProjectRows 整体替换 + 幂等（无变化零通知）；setProjects 不动 rows 段', () => {
    projectGroupStore.reset() // reset 先于订阅（reset 自身也 emit）
    const seen: number[] = []
    const unsubscribe = projectGroupStore.subscribe(() => {
      seen.push(1)
    })
    projectGroupStore.setProjects(['a']) // 通知 1
    projectGroupStore.setProjectRows([{ name: 'a', path: '/r/a' }]) // 通知 2
    expect(projectGroupStore.getSnapshot().projectRows).toEqual([{ name: 'a', path: '/r/a' }])
    projectGroupStore.setProjectRows([{ name: 'a', path: '/r/a' }]) // 同 rows：零通知
    expect(seen).toHaveLength(2)
    projectGroupStore.setProjectRows([{ name: 'a', path: '/r/a2' }]) // 通知 3
    expect(seen).toHaveLength(3)
    expect(projectGroupStore.getSnapshot().projectRows).toEqual([{ name: 'a', path: '/r/a2' }])
    // setProjects 只换 projects 段，rows 保留（滞后容忍）。
    projectGroupStore.setProjects(['b']) // 通知 4
    expect(seen).toHaveLength(4)
    expect(projectGroupStore.getSnapshot().projectRows).toEqual([{ name: 'a', path: '/r/a2' }])
    expect(projectGroupStore.getSnapshot().projects).toEqual(['b'])
    unsubscribe()
  })

  it('setSummaries 整体替换 + 幂等（无变化零通知）；投影行含 counts 深比较', () => {
    projectGroupStore.reset() // reset 先于订阅（reset 自身也 emit）
    const seen: number[] = []
    const unsubscribe = projectGroupStore.subscribe(() => {
      seen.push(1)
    })
    const row = {
      name: 'a',
      path: '/r/a',
      description: null,
      description_en: null,
      daemon: null,
      hosting: null,
      exists: true,
      discovered: false,
      error: null,
      status_counts: null,
      task_done: null,
      task_total: null,
      active_runs: null,
    }
    projectGroupStore.setSummaries([row]) // 通知 1
    expect(projectGroupStore.getSnapshot().summaries).toEqual([row])
    projectGroupStore.setSummaries([{ ...row }]) // 同值：零通知
    expect(seen).toHaveLength(1)
    projectGroupStore.setSummaries([{ ...row, status_counts: { done: 2 } }]) // counts 变化：通知 2
    expect(seen).toHaveLength(2)
    projectGroupStore.setSummaries([{ ...row, status_counts: { done: 2 } }]) // 同 counts：零通知
    expect(seen).toHaveLength(2)
    projectGroupStore.setSummaries([{ ...row, status_counts: { done: 3 } }]) // 通知 3
    expect(seen).toHaveLength(3)
    unsubscribe()
  })

  it('同步驱动共享数据源：sink 落 store（projects 排序 + rows 按 names 序沉淀）', async () => {
    projectGroupStore.reset()
    const sink: ProjectEntrySink = {
      addProject() {},
      removeProject() {},
      setProjects(names) {
        projectGroupStore.setProjects(names)
      },
      setProjectRows(rows) {
        projectGroupStore.setProjectRows(rows)
      },
    }
    const timer = fakeTimer()
    const stop = startProjectSync({
      fetchProjects: async () => ['fenix-harness', 'dsh-plugins'],
      sink,
      intervalMs: 5_000,
      timer,
      fetchProjectRows: async () => ({
        projects: [
          { name: 'fenix-harness', path: '/r/fenix-harness', exists: true },
          { name: 'dsh-plugins', path: '/r/dsh-plugins', exists: true },
        ],
      }),
      workspaceItems: () => [],
      createWorkspace: async ({ path }) => ({ workspaceId: `w-${path}` }),
    })
    await settle()
    expect(projectGroupStore.getSnapshot().projects).toEqual(['dsh-plugins', 'fenix-harness'])
    // rows 保持 names 序（消费方 buildProjectRowMap 自行按名查路径，序无关紧要，
    // 但 store 幂等判据按逐位比较——序稳定是零通知的前提）。
    expect(projectGroupStore.getSnapshot().projectRows).toEqual([
      { name: 'fenix-harness', path: '/r/fenix-harness' },
      { name: 'dsh-plugins', path: '/r/dsh-plugins' },
    ])
    stop()
  })
})

describe('sink 行沉淀回归（2026-11-11 projectEntrySink 漏实现 setProjectRows）', () => {
  it('真 sink（projectEntrySink）+ 对齐步 → store.projectRows 落地（此前漏实现致右键定位/名称导航恒无匹配）', async () => {
    projectGroupStore.reset()
    const ctx = {
      slots: {
        inject() {},
        register(_options: Record<string, unknown>, _component: unknown) {
          return () => {}
        },
      },
    }
    // node 环境无 window → installUrlRouter 返回 no-op 路由器（面板 src 回退注册 route）。
    const sink = projectEntrySink(ctx as never, '/fenix-dashboard/', installUrlRouter({} as never))
    // 类型面 setProjectRows 可选——漏实现时这里是 undefined，运行时被 `?.` 静默吞掉。
    expect(typeof sink.setProjectRows).toBe('function')
    const timer = fakeTimer()
    const stop = startProjectSync({
      fetchProjects: async () => ['fenix-harness'],
      sink,
      intervalMs: 5_000,
      timer,
      fetchProjectRows: async () => ({
        projects: [{ name: 'fenix-harness', path: '/root/fenix-harness', exists: true }],
      }),
      workspaceItems: () => [],
      createWorkspace: async ({ path }) => ({ workspaceId: `w-${path}` }),
    })
    await settle()
    expect(projectGroupStore.getSnapshot().projectRows).toEqual([
      { name: 'fenix-harness', path: '/root/fenix-harness' },
    ])
    stop()
  })

  it('源码钉：projectEntrySink 必须转发 setProjectRows → projectGroupStore.setProjectRows', () => {
    const src = readFileSync(new URL('../src/client/index.ts', import.meta.url), 'utf8')
    expect(src).toContain('setProjectRows(rows)')
    expect(src).toContain('projectGroupStore.setProjectRows(rows)')
  })
})

/**
 * zombie 自愈闸文案锚契约（code-review 4e3341ebecc4）：自愈闸以宿主错误文案
 * 子串「in inactive context」includes 匹配为锚识别 cordis inactive context
 * 陷阱（长寿标签页跨宿主升级/重启后的 zombie interval）。宿主（cordis/dsh）
 * 升级改写该文案会让自愈静默失效、回到 60s 无限刷屏——此处双锚：宿主实际
 * 错误文案整句必须触发自愈（行为面），且源码匹配锚与该文案字面量保持一致
 * （一致性面）——任一漂移测试红，而非线上静默退化。
 */
describe('zombie 自愈闸文案锚契约（宿主 inactive context 文案漂移防护）', () => {
  it('宿主实际错误文案整句命中自愈闸，且源码匹配锚与文案字面量一致（漂移即红）', async () => {
    // 宿主实际错误文案（cordis ctx proxy 陷阱整句，与 projectSync.ts 自愈闸
    // 注释同源；service 名可变，锚取其后缀稳定子串）。
    const hostError = 'cannot get required service "slots" in inactive context'
    const anchor = 'in inactive context'
    // 一致性面①：源码钉——自愈闸匹配语句原样在场（锚被改写/移除时红）。
    const src = readFileSync(new URL('../src/client/projectSync.ts', import.meta.url), 'utf8')
    expect(src).toContain(`message.includes('${anchor}')`)
    // 一致性面②：锚必须是宿主实际错误文案的真子串（宿主改写文案失去该子串时红，
    // 提示同步更新锚，而非线上静默失效）。
    expect(hostError.includes(anchor)).toBe(true)

    // 行为面：以宿主实际错误文案整句构造输入，自愈路径确实被触发。
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const sink = recordingSink()
      const timer = fakeTimer()
      const stop = startProjectSync({
        fetchProjects: async () => {
          throw new Error(hostError)
        },
        sink,
        intervalMs: 5_000,
        timer,
      })
      await settle()
      expect(warn.mock.calls.some((call) => String(call[0]).includes('已停用项目轮询'))).toBe(true)

      // 自愈终态：后续 tick 全部 no-op（不追加 warn、不触碰 sink）。
      timer.triggerInterval()
      await settle()
      expect(warn.mock.calls).toHaveLength(1)
      expect(sink.calls()).toBe(0)
      stop()
    } finally {
      warn.mockRestore()
    }
  })
})
