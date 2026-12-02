# ADR-012：官方子树视觉重排走呈现属性级干预（内联 order + 属性补挂）

date: 2026-12-02
status: accepted

## Context

ADR-008 确立 dsh web 展示层注入纪律：CSS-modules 键名子串锚定、display 级可见性切换禁 reparent、失配零注入退出。display 级切换只覆盖显/隐一类需求；当注入插件需要改变官方 React 管理子树的**视觉顺序**（如侧栏功能菜单自定义排序）而官方行序数据源（slot order）不可改时，reparent 与 React reconciliation 冲突，纪律需要回答「重排类需求合法走什么」。同时，官方元素上未被 React 管理的交互属性（如 PanelRow 未设 `draggable`）需要一条补挂与存活规则。

## Decision

呈现属性级干预与 display 级切换同族合法，对全部 dsh web 展示层注入插件成立：(1) 官方子树视觉重排只走元素内联 CSS `order`（容器为 flex 布局时），MUST NOT reparent/搬移/插删官方节点；(2) React 未管理的 DOM 属性（`draggable` 等）可由插件补挂，官方重渲染冲掉后经 MutationObserver 自愈重贴，重贴幂等（值不变零写入）；(3) 交互事件监听挂容器级 capture 委托而非单元素，行集合变化零重绑；插件自身的样式/属性变更不得触发自愈观察器（防反馈环）。

## Consequences

顺序类需求可定制而结构零触碰，React reconciliation 与插件注入互不干扰；与 ADR-008 三条纪律叠加构成完整干预边界（结构禁动、呈现属性可改、失配零注入）。代价：顺序表达受容器布局模型约束（非 flex 容器需另行评估）；每次官方重渲染后状态需自愈重贴；被补挂属性与官方未来同名设置冲突时插件内联值优先，须 dsh 升级走查兜底。
