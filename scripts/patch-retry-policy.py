#!/usr/bin/env python3
"""为 live profile 的 bigmodel-cn provider 写入 429 无限重试 retryPolicy 配置。

目标:``/root/.dsh/profiles/web/cordis.patch.yml`` 中 ``llm-pi-ai`` 路由的
``providers.bigmodel-cn`` 条目获得::

    retryPolicy:
      mode: always
      backoff:
        initialDelayMs: 5000
        maxDelayMs: 600000
        jitterRatio: 0.1

即 dsh-llm 的「无限重试」策略(对每次模型请求失败无限重试,直至成功、取消或
会话释放),退避 5 秒起步、指数升级、10 分钟封顶、±10% 对称抖动。策略仅作用于
该 provider 路由,不改变其它路由与 dsh 自身代码的行为;写入后需重启 dsh web
生效(人工步骤,见 docs/help/provider-retry-policy.md)。

行为约束:
- 默认 dry-run:只打印将要写入的内容与 unified diff,不写盘,exit 0。
- ``--apply``:写盘(同目录临时文件 + ``os.replace`` 原子替换,中途失败不破坏原文)。
  写盘前校验目标可 YAML 解析,写盘后回读再校验。
- 幂等:对已打补丁(内容一致)的文件零改动 exit 0;已存在不一致的 retryPolicy
  视为冲突报错退出,绝不静默改写用户配置。
- 保守文本级编辑:行为单位(锚定 ``bigmodel-cn:`` 块、块尾插入),保留既有键序、
  注释与无关条目;不做全文件重排。
- 异常零写入:目标缺失、YAML 坏、``llm-pi-ai``/``providers.bigmodel-cn`` 块
  缺失、锚点行不唯一 → 非零退出,文件逐字节不变。

用法::

    python3 scripts/patch-retry-policy.py             # dry-run
    python3 scripts/patch-retry-policy.py --apply     # 写盘
    python3 scripts/patch-retry-policy.py --file PATH # 覆盖目标路径
"""

from __future__ import annotations

import argparse
import difflib
import os
import re
import sys
import tempfile

DEFAULT_FILE = "/root/.dsh/profiles/web/cordis.patch.yml"

RETRY_POLICY_YAML = (
    "retryPolicy:",
    "  mode: always",
    "  backoff:",
    "    initialDelayMs: 5000",
    "    maxDelayMs: 600000",
    "    jitterRatio: 0.1",
)

# 与 RETRY_POLICY_YAML 等价的期望解析值(幂等判定基准)。
EXPECTED_RETRY_POLICY = {
    "mode": "always",
    "backoff": {
        "initialDelayMs": 5000,
        "maxDelayMs": 600000,
        "jitterRatio": 0.1,
    },
}

BIGMODEL_LINE_RE = re.compile(r"^(?P<indent>[ \t]*)bigmodel-cn:(?:[ \t]*(?:#.*)?)$")
RETRY_KEY_RE = re.compile(r"^(?P<indent>[ \t]*)retryPolicy:(?:[ \t]*(?:#.*)?)$")


class PatchError(Exception):
    """可定位的补丁失败(消息直接面向使用者)。"""


def parse_yaml(text: str):
    """YAML 解析(写盘前/后校验共用)。解析失败抛 PatchError。"""
    try:
        import yaml
    except ImportError as exc:  # pragma: no cover - 环境缺依赖
        raise PatchError(f"缺少 PyYAML 依赖,无法校验 YAML: {exc}") from exc
    try:
        return yaml.safe_load(text)
    except yaml.YAMLError as exc:
        raise PatchError(f"目标文件不是可解析的 YAML: {exc}") from exc


def find_entry(doc, entry_id: str):
    """在顶层 loader 补丁清单里定位 ``id == entry_id`` 的条目。"""
    if not isinstance(doc, list):
        raise PatchError("目标文件顶层不是 loader 补丁清单(YAML 数组)")
    for entry in doc:
        if isinstance(entry, dict) and entry.get("id") == entry_id:
            return entry
    return None


def semantic_validate(doc) -> dict:
    """语义校验:llm-pi-ai 条目存在且 providers.bigmodel-cn 块在位。

    返回解析后的 bigmodel-cn 配置 dict(供幂等判定),缺失/形态不符抛 PatchError。
    """
    entry = find_entry(doc, "llm-pi-ai")
    if entry is None:
        raise PatchError('未找到 "- id: llm-pi-ai" 条目(路由未接入 llm-pi-ai?)')
    config = entry.get("config")
    providers = config.get("providers") if isinstance(config, dict) else None
    if not isinstance(providers, dict) or "bigmodel-cn" not in providers:
        raise PatchError("llm-pi-ai 条目下未找到 providers.bigmodel-cn 块")
    provider = providers["bigmodel-cn"]
    if not isinstance(provider, dict):
        raise PatchError("providers.bigmodel-cn 不是键值映射,无法写入 retryPolicy")
    return provider


def find_anchor(lines: list[str]) -> tuple[int, int]:
    """定位 ``bigmodel-cn:`` 锚点行与块内子键缩进。

    返回 (锚点行下标, 块内子键缩进列数)。块缺失/多义/子键缩进不可判定时抛 PatchError。
    """
    matches = [(i, BIGMODEL_LINE_RE.match(line)) for i, line in enumerate(lines)]
    matches = [(i, m) for i, m in matches if m is not None]
    if not matches:
        raise PatchError('文本锚定失败:未找到 "bigmodel-cn:" 块(先核对 YAML 语义校验输出)')
    if len(matches) > 1:
        rows = ", ".join(str(i + 1) for i, _ in matches)
        raise PatchError(f'"bigmodel-cn:" 块出现 {len(matches)} 处(行 {rows}),拒绝歧义锚定')
    index, match = matches[0]
    block_indent = len(match.group("indent"))

    # 块范围:缩进大于块键的首个非空行给出子键缩进;直到缩进回到 <= 块键为止。
    child_indent = None
    end = len(lines)
    for j in range(index + 1, len(lines)):
        line = lines[j]
        if not line.strip():
            continue
        indent = len(line) - len(line.lstrip(" "))
        if indent <= block_indent:
            end = j
            break
        if child_indent is None:
            child_indent = indent
    if child_indent is None:
        raise PatchError('"bigmodel-cn:" 块没有任何子键(空块),无法确定插入缩进')
    return index, child_indent


def block_retry_policy(lines: list[str], index: int, child_indent: int):
    """读取块内既有 retryPolicy 直接子键(返回其首行下标或 None)。"""
    for j in range(index + 1, len(lines)):
        line = lines[j]
        if not line.strip():
            continue
        indent = len(line) - len(line.lstrip(" "))
        if indent < child_indent:
            # 缩进回落到块子键层级之下:块结束,块内无 retryPolicy。
            return None
        match = RETRY_KEY_RE.match(line)
        if match and len(match.group("indent")) == child_indent:
            return j
    return None


def build_patched_text(lines: list[str], index: int, child_indent: int) -> str:
    """在 bigmodel-cn 块尾插入 retryPolicy(保留既有键序/注释/无关条目)。"""
    pad = " " * child_indent
    insert_lines = [pad + text if text else "" for text in RETRY_POLICY_YAML]
    # 块尾 = 缩进回落到 <= 块键之前的最后一个非空行之后。
    block_indent = len(lines[index]) - len(lines[index].lstrip(" "))
    end = len(lines)
    for j in range(index + 1, len(lines)):
        line = lines[j]
        if not line.strip():
            continue
        if len(line) - len(line.lstrip(" ")) <= block_indent:
            end = j
            break
    patched = lines[:end] + insert_lines + lines[end:]
    return "\n".join(patched) + ("\n" if lines else "")


def read_target(path: str) -> str:
    try:
        with open(path, "r", encoding="utf-8") as handle:
            return handle.read()
    except FileNotFoundError as exc:
        raise PatchError(f"目标文件不存在: {path}") from exc
    except OSError as exc:
        raise PatchError(f"目标文件不可读: {path}: {exc}") from exc


def write_target(path: str, text: str) -> None:
    """原子写盘:先写同目录临时文件,再 ``os.replace`` 原子替换。

    进程中途崩溃/断电不会在目标路径留下半截 YAML;IO 异常统一转 PatchError,
    与 read_target 同口径走 main 的 exit 2 出口。
    """
    tmp_path = None
    try:
        directory = os.path.dirname(path) or "."
        fd, tmp_path = tempfile.mkstemp(
            dir=directory, prefix=f".{os.path.basename(path)}.", suffix=".tmp"
        )
        try:
            # 保留原文件权限(截断写不换 inode,原子替换会换,须显式对齐)。
            os.chmod(tmp_path, os.stat(path).st_mode & 0o777)
        except FileNotFoundError:
            pass  # 目标尚不存在:保留 mkstemp 的 0600 安全缺省
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            handle.write(text)
        os.replace(tmp_path, path)
        tmp_path = None  # 已成功替换,不再清理
    except OSError as exc:
        raise PatchError(f"目标文件不可写: {path}: {exc}") from exc
    finally:
        if tmp_path is not None:
            try:
                os.unlink(tmp_path)
            except OSError:
                pass  # 清理尽力而为,不掩盖原始 IO 错误


def compute_patch(original: str):
    """计算补丁(纯函数,不触盘)。返回 (打补丁后全文, 既有 retryPolicy 首行下标或 None)。

    抛 PatchError 表示当前文件形态下不该打补丁(锚点缺失/多义/空块)。
    """
    lines = original.split("\n")
    if lines and lines[-1] == "":
        lines = lines[:-1]
    index, child_indent = find_anchor(lines)
    existing = block_retry_policy(lines, index, child_indent)
    patched = build_patched_text(lines, index, child_indent)
    return patched, existing


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="为 live profile 的 bigmodel-cn provider 写入 429 无限重试 retryPolicy(默认 dry-run)"
    )
    parser.add_argument("--file", default=DEFAULT_FILE, help=f"目标 cordis.patch.yml 路径(缺省 {DEFAULT_FILE})")
    parser.add_argument("--apply", action="store_true", help="写盘(缺省 dry-run 只打印 diff)")
    args = parser.parse_args(argv)

    try:
        original = read_target(args.file)

        # 写盘前校验:目标必须可 YAML 解析,且语义上 bigmodel-cn 块在位。
        doc = parse_yaml(original)
        provider = semantic_validate(doc)

        patched, existing = compute_patch(original)

        # 幂等判定:解析值与期望一致 → 零改动。
        if provider.get("retryPolicy") == EXPECTED_RETRY_POLICY:
            print(f"已符合目标状态(无需改动): {args.file}")
            return 0
        if existing is not None:
            raise PatchError(
                "块内已存在不一致的 retryPolicy 配置,拒绝静默覆盖;"
                "请先人工核对该键(回滚即删除 retryPolicy 键后重跑)"
            )

        if not args.apply:
            print(f"目标文件: {args.file}")
            print("将写入 llm-pi-ai providers.bigmodel-cn 的 retryPolicy(块尾插入):")
            for text in RETRY_POLICY_YAML:
                print(f"  {text}")
            print("\nUnified diff(dry-run,未写盘):")
            diff = difflib.unified_diff(
                original.splitlines(keepends=True),
                patched.splitlines(keepends=True),
                fromfile=f"{args.file} (current)",
                tofile=f"{args.file} (patched)",
            )
            sys.stdout.writelines(diff)
            print("\ndry-run 完成,文件未改动。加 --apply 写盘。")
            return 0

        # --apply:写盘前二次校验 → 写盘 → 回读校验。
        parse_yaml(patched)  # 打补丁后的文本必须仍可解析
        write_target(args.file, patched)
        reread = read_target(args.file)
        if reread != patched:
            raise PatchError("写盘后回读与预期内容不一致(并发写入?),中止")
        reread_doc = parse_yaml(reread)
        reread_provider = semantic_validate(reread_doc)
        if reread_provider.get("retryPolicy") != EXPECTED_RETRY_POLICY:
            raise PatchError("写盘后回读校验失败:retryPolicy 解析值与期望不符")
        print(f"已写入: {args.file}")
        print("retryPolicy: mode=always, backoff=5000ms 起步 / 600000ms 封顶 / 抖动 0.1")
        print("重启 dsh web 后生效(人工步骤,见 docs/help/provider-retry-policy.md)。")
        return 0
    except PatchError as exc:
        print(f"错误: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
