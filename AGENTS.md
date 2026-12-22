# AGENTS.md — dsh-plugins 项目约定

本仓库全部项目约定以本文件为唯一真相源；Claude Code 类 harness 读同目录 `CLAUDE.md`（仅指向本文件）。任何 Agent 会话接手本仓库任务前 MUST 先读本文件。

## 仓库是什么

Fenix Harness 的 DSH 插件集：每个含 `package.json` 的顶层目录是一个插件；用户经 `dsh plugin add` 从 GitHub Release 的全插件 zip 装配（免 Node 工具链）。两条发布链路：`.github/workflows/release.yml` 按 tag 构建打包发布；`fenix-release-sync.yml` 在 Fenix Harness 发版后检查是否有未发版的插件变更（`scripts/should_release.sh`），有则 patch+1 自动打 tag 发版。

## 发布与打 tag（Release 正文 = 版本说明）

`release.yml` 发布时按顺序取 Release 正文：① `docs/releases/<tag>.md`（长说明，既有约定，流水线读的是 tag 指向的树——**先提交说明文件再打 tag**）；② tag 附注（annotated tag message）。**两者都没有（轻量 tag 且无说明文件）会被拒绝发布**——打 tag 的那一刻就是写版本说明的时刻，GitHub 自动生成的对比链接只是附录。

- **只打附注 tag**：`git tag -a vX.Y.Z -F <说明文件> --cleanup=whitespace`（短说明可 `-m`），禁止 `git tag vX.Y.Z` 轻量 tag。版本号规则不变（`v*`，tag 名即制品版本号）。`--cleanup=whitespace` 不能省：`git tag` 默认的 `strip` 清理模式会把以 `#` 开头的行当注释删掉，Markdown 的 `## 变更` 标题会在 Release 正文里消失。
- **说明写给装插件的用户看，中英双语**（Markdown）：中文段在前，单独一行 `---` 分隔，英文段在后，两段结构相同；官网 community「近期动态」按界面语言取对应段。长说明放 `docs/releases/vX.Y.Z.md`（格式见 v0.1.14），每段建议 3–10 行：
  1. 首行一句话定位本版：功能版 / 修复版 / 适配版（如 dsh 0.3.0 适配）/ 联调版，冒号衔接（`vX.Y.Z：适配版：…` / `vX.Y.Z: Adaptation release: …`）；
  2. `## 变更` / `## Changes` 按插件分组：每条一行，用户可感知的变化 + 在哪看到（如「设置 → Fenix 插件」新增「轮次导航靠右」开关，默认开）；纯内部重构、测试、文档、知识回写类提交不列；
  3. `## 兼容` / `## Compatibility`：`engines.dsh` / 配套 Fenix Harness 版本、localStorage 或配置格式变化、需要用户动作的迁移步骤；没有就写「无」/ `No changes`。
  **不用破折号「——」**：定位句用冒号，句内用逗号或括号（官网与帮助文档同一口径）。
- **自动发版**（fenix-release-sync 打的 patch+1 tag）：流水线按上一 tag 以来落在插件目录的提交自动生成附注（提交标题列表），作为最低限度的版本说明；本版若值得长说明，发版后补 `docs/releases/<tag>.md` 并 `gh release edit <tag> --notes-file` 更新正文。
- **已发布后修正说明**：只改正文用 `gh release edit vX.Y.Z --notes-file <文件>`；改附注要删 tag 重打（`git tag -d` → `git push origin :refs/tags/vX.Y.Z` → 重打重推），会重跑整条流水线，非必要不走。
