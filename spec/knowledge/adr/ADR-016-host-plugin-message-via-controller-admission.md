# ADR-016：宿主插件编程注入会话用户消息必须走控制器同款准入通道

date: 2026-12-21
status: accepted

## Context

dsh 会话控制器没有「自动恢复 / 编程续接」类机制；用户输入的唯一入口是 Remote `prompt` RPC，其最终动作是 `createUserMessage({ content, source: { kind: 'user' } })` 后 `agent.followup(message)`。宿主侧插件（如重启后自动续接中断会话）需要以编程方式向会话注入一条用户消息时，可选路径：自建 Remote RPC 客户端走 prompt、修改会话控制器加启动钩子、或直接复用控制器内部的准入通道。

## Decision

宿主插件编程注入会话用户消息时：(1) MUST 走控制器 prompt 同款准入通道——经注入的 `agents` 服务解析会话 Agent（冷 Agent 由 `resolveAgent` 既有机制按需拉起），用 dsh-llm `createUserMessage` 构造非空合成消息（来源记 user）后 `agent.followup()` 准入，消息以普通用户消息形态进入会话记录与模型上下文；(2) MUST NOT 自建 Remote RPC 旁路（Remote 面面向网关 / web 客户端传输，宿主进程内自建连接徒增复杂度）；(3) MUST NOT 修改会话控制器；(4) 合成消息 MUST 是固定模板非空短文本，不重放 / 改写用户原始消息、不依会话内容动态生成。与控制器分歧处仅是跳过对固定模板无意义的 Remote 校验层（非空校验、图片模态、文件回执）——准入路径本身逐字相同，不是绕开记账的旁路。

## Consequences

自动化消息与用户手发消息走同一记账与生命周期（会话日志、模型上下文、权限门均一致），控制器零改动、升级零维护；代价是依赖 `agents` 服务注入缝（不进 static inject，须经 `ctx.inject` 可用性回调解析），且合成消息永久留在会话记录中可见——文案必须固定模板化以保持可辨识与可审计。
