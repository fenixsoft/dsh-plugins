#!/usr/bin/env python3
"""patch-retry-policy.py 的四态 fixture 单测(python3 直跑,零三方依赖)。

四态:未打补丁 / 已打补丁 / 缺 bigmodel-cn 块 / 坏 YAML。
覆盖:dry-run 零写入、apply 写入正确且幂等、异常输入零写入退出码、
既有键序/注释/无关条目保留、retryPolicy 恰好一个、冲突 retryPolicy 拒绝。

运行:`python3 scripts/tests/test_patch_retry_policy.py`(全绿 exit 0)。
"""

from __future__ import annotations

import subprocess
import sys
import tempfile
from pathlib import Path

import yaml

SCRIPT = Path(__file__).resolve().parent.parent / "patch-retry-policy.py"

# 形态对齐真实 live profile(键序/注释/无关条目俱全),不含 retryPolicy。
UNPATCHED = """\
# Your patch layer for this dsh profile, applied after every bundle layer:
# a top-level YAML array of loader patch entries.
- id: ui-theme
  name: "@deepseek-ai/dsh-client-ui-theme"
  config:
    preference: light
- id: llm-pi-ai
  name: "@deepseek-ai/dsh-llm-pi-ai"
  config:
    providers:
      bigmodel-cn:
        apiKeyEnv: BIGMODEL_CN_API_KEY
        api: anthropic-messages
        baseURL: https://open.bigmodel.cn/api/anthropic
        models:
          - id: glm-5.3-flash
            contextWindow: 1000000
          - id: glm-5.3
            name: GLM-5.3
        displayName: bigmodel.cn
- id: locale
  name: "@deepseek-ai/dsh-client-locale"
  config:
    preference: zh
"""

# UNPATCHED 经 --apply 后的期望语义由断言逐步核对;此常量供幂等态 fixture:
# 与 UNPATCHED 逐字相同但已含目标 retryPolicy(插在块尾 displayName 之后)。
PATCHED = """\
# Your patch layer for this dsh profile, applied after every bundle layer:
# a top-level YAML array of loader patch entries.
- id: ui-theme
  name: "@deepseek-ai/dsh-client-ui-theme"
  config:
    preference: light
- id: llm-pi-ai
  name: "@deepseek-ai/dsh-llm-pi-ai"
  config:
    providers:
      bigmodel-cn:
        apiKeyEnv: BIGMODEL_CN_API_KEY
        api: anthropic-messages
        baseURL: https://open.bigmodel.cn/api/anthropic
        models:
          - id: glm-5.3-flash
            contextWindow: 1000000
          - id: glm-5.3
            name: GLM-5.3
        displayName: bigmodel.cn
        retryPolicy:
          mode: always
          backoff:
            initialDelayMs: 5000
            maxDelayMs: 600000
            jitterRatio: 0.1
- id: locale
  name: "@deepseek-ai/dsh-client-locale"
  config:
    preference: zh
"""

MISSING_BLOCK = UNPATCHED.replace(
    """    providers:
      bigmodel-cn:
        apiKeyEnv: BIGMODEL_CN_API_KEY
        api: anthropic-messages
        baseURL: https://open.bigmodel.cn/api/anthropic
        models:
          - id: glm-5.3-flash
            contextWindow: 1000000
          - id: glm-5.3
            name: GLM-5.3
        displayName: bigmodel.cn
""",
    """    providers:
      other-provider:
        apiKeyEnv: OTHER_KEY
        displayName: other
""",
)

BAD_YAML = UNPATCHED.replace("displayName: bigmodel.cn", "displayName: [unclosed")

CONFLICTING = PATCHED.replace("initialDelayMs: 5000", "initialDelayMs: 1000")

EXPECTED_RETRY_POLICY = {
    "mode": "always",
    "backoff": {"initialDelayMs": 5000, "maxDelayMs": 600000, "jitterRatio": 0.1},
}

_passed = 0
_failed = 0


def test(name, fn):
    global _passed, _failed
    try:
        fn()
        _passed += 1
        print(f"ok - {name}")
    except AssertionError as error:
        _failed += 1
        print(f"FAIL - {name}")
        print(f"    {error}")
    except Exception as error:  # noqa: BLE001 - 用例内异常按失败计,不中断其余用例
        _failed += 1
        print(f"FAIL - {name}")
        print(f"    {type(error).__name__}: {error}")


def assert_eq(actual, expected, message):
    if actual != expected:
        raise AssertionError(f"{message}: 期望 {expected!r},实际 {actual!r}")


def run_script(path: Path, *extra: str):
    return subprocess.run(
        [sys.executable, str(SCRIPT), "--file", str(path), *extra],
        capture_output=True,
        text=True,
        timeout=60,
    )


def write_fixture(content: str) -> Path:
    tmp = tempfile.mkdtemp(prefix="patch-retry-policy-test-")
    path = Path(tmp) / "cordis.patch.yml"
    path.write_text(content, encoding="utf-8")
    return path


def bigmodel_of(path: Path) -> dict:
    doc = yaml.safe_load(path.read_text(encoding="utf-8"))
    for entry in doc:
        if isinstance(entry, dict) and entry.get("id") == "llm-pi-ai":
            return entry["config"]["providers"]["bigmodel-cn"]
    raise AssertionError("fixture 丢失 llm-pi-ai 条目")


def assert_retry_policy_exactly_once(path: Path):
    lines = path.read_text(encoding="utf-8").splitlines()
    hits = [line for line in lines if line.strip().startswith("retryPolicy:")]
    assert_eq(len(hits), 1, "retryPolicy 键出现次数")


def assert_provider_intact(provider: dict, message: str):
    assert_eq(provider.get("apiKeyEnv"), "BIGMODEL_CN_API_KEY", f"{message}: apiKeyEnv")
    assert_eq(provider.get("api"), "anthropic-messages", f"{message}: api")
    assert_eq(provider.get("baseURL"), "https://open.bigmodel.cn/api/anthropic", f"{message}: baseURL")
    assert_eq(provider.get("displayName"), "bigmodel.cn", f"{message}: displayName")
    models = provider.get("models")
    assert isinstance(models, list) and len(models) == 2, f"{message}: models 保留"
    assert_eq(models[0]["id"], "glm-5.3-flash", f"{message}: models[0].id")


def assert_entries_intact(doc, message: str):
    ids = [entry.get("id") for entry in doc if isinstance(entry, dict)]
    assert_eq(ids, ["ui-theme", "llm-pi-ai", "locale"], f"{message}: 无关条目保留")
    assert_eq(doc[0]["config"]["preference"], "light", f"{message}: ui-theme 配置保留")
    assert_eq(doc[2]["config"]["preference"], "zh", f"{message}: locale 配置保留")
    assert_eq(doc[2]["name"], "@deepseek-ai/dsh-client-locale", f"{message}: locale name 保留")


# ── 态 1:未打补丁 ──


def case_unpatched_dry_run_zero_write():
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "cordis.patch.yml"
        path.write_text(UNPATCHED, encoding="utf-8")
        result = run_script(path)
        assert_eq(result.returncode, 0, "dry-run 退出码")
        assert_eq(path.read_text(encoding="utf-8"), UNPATCHED, "dry-run 零写入")
        assert "retryPolicy" in result.stdout, "dry-run 打印将写入的内容"
        assert "---" in result.stdout and "+++" in result.stdout, "dry-run 打印 diff"
        assert "dry-run" in result.stdout, "dry-run 标注未写盘"


def case_unpatched_apply_writes_expected():
    with tempfile.TemporaryDirectory() as tmp:
        path = write_fixture(UNPATCHED)
        result = run_script(path, "--apply")
        assert_eq(result.returncode, 0, "apply 退出码")
        text = path.read_text(encoding="utf-8")
        doc = yaml.safe_load(text)  # 写盘后仍可解析
        provider = bigmodel_of(path)
        assert_eq(provider.get("retryPolicy"), EXPECTED_RETRY_POLICY, "retryPolicy 解析值")
        assert_retry_policy_exactly_once(path)
        assert_provider_intact(provider, "apply 后既有配置保留")
        assert_entries_intact(doc, "apply 后无关条目保留")
        assert "# Your patch layer" in text, "既有注释保留"
        assert "- id: glm-5.3" in text, "models 列表形态保留"


def case_apply_then_idempotent():
    with tempfile.TemporaryDirectory() as tmp:
        path = write_fixture(UNPATCHED)
        first = run_script(path, "--apply")
        assert_eq(first.returncode, 0, "第一次 apply 退出码")
        after_first = path.read_text(encoding="utf-8")
        second = run_script(path, "--apply")
        assert_eq(second.returncode, 0, "第二次 apply(幂等)退出码")
        assert "已符合目标状态" in second.stdout, "幂等输出标注"
        assert_eq(path.read_text(encoding="utf-8"), after_first, "第二次 apply 零改动")


def case_apply_reaches_patched_fixture_semantics():
    """脚本产物语义与 PATCHED fixture 语义一致(两态互为印证)。"""
    with tempfile.TemporaryDirectory() as tmp:
        path = write_fixture(UNPATCHED)
        assert_eq(run_script(path, "--apply").returncode, 0, "apply")
        produced = yaml.safe_load(path.read_text(encoding="utf-8"))
        expected = yaml.safe_load(PATCHED)
        assert_eq(produced, expected, "apply 产物与已打补丁 fixture 语义一致")


# ── 态 2:已打补丁 ──


def case_patched_dry_run_zero_write():
    with tempfile.TemporaryDirectory() as tmp:
        path = write_fixture(PATCHED)
        result = run_script(path)
        assert_eq(result.returncode, 0, "已打补丁 dry-run 退出码")
        assert_eq(path.read_text(encoding="utf-8"), PATCHED, "零写入")


def case_patched_apply_idempotent_zero_change():
    with tempfile.TemporaryDirectory() as tmp:
        path = write_fixture(PATCHED)
        result = run_script(path, "--apply")
        assert_eq(result.returncode, 0, "已打补丁 apply 退出码")
        assert "已符合目标状态" in result.stdout, "幂等输出标注"
        assert_eq(path.read_text(encoding="utf-8"), PATCHED, "零改动")


# ── 态 3:缺 bigmodel-cn 块 ──


def case_missing_block_error_zero_write():
    for label, content in (("缺 bigmodel-cn 块", MISSING_BLOCK), ("缺 llm-pi-ai 条目", UNPATCHED.replace('id: llm-pi-ai', 'id: other-route'))):
        with tempfile.TemporaryDirectory() as tmp:
            path = write_fixture(content)
            dry = run_script(path)
            assert dry.returncode != 0, f"{label}: dry-run 非零退出"
            assert_eq(path.read_text(encoding="utf-8"), content, f"{label}: dry-run 零写入")
            apply_result = run_script(path, "--apply")
            assert apply_result.returncode != 0, f"{label}: apply 非零退出"
            assert_eq(path.read_text(encoding="utf-8"), content, f"{label}: apply 零写入")


# ── 态 4:坏 YAML ──


def case_bad_yaml_error_zero_write():
    with tempfile.TemporaryDirectory() as tmp:
        path = write_fixture(BAD_YAML)
        dry = run_script(path)
        assert dry.returncode != 0, "坏 YAML: dry-run 非零退出"
        assert_eq(path.read_text(encoding="utf-8"), BAD_YAML, "坏 YAML: dry-run 零写入")
        apply_result = run_script(path, "--apply")
        assert apply_result.returncode != 0, "坏 YAML: apply 非零退出"
        assert_eq(path.read_text(encoding="utf-8"), BAD_YAML, "坏 YAML: apply 零写入")


# ── 冲突 retryPolicy ──


def case_conflicting_retry_policy_rejected():
    with tempfile.TemporaryDirectory() as tmp:
        path = write_fixture(CONFLICTING)
        result = run_script(path, "--apply")
        assert result.returncode != 0, "不一致 retryPolicy 拒绝"
        assert_eq(path.read_text(encoding="utf-8"), CONFLICTING, "冲突态零写入")


# ── 目标缺失 ──


def case_missing_file_error():
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "not-exists.yml"
        result = run_script(path)
        assert result.returncode != 0, "目标缺失非零退出"
        assert not path.exists(), "目标缺失不创建文件"


def main() -> int:
    test("未打补丁 dry-run 零写入且打印 diff", case_unpatched_dry_run_zero_write)
    test("未打补丁 apply 写入期望 retryPolicy 且保留既有内容", case_unpatched_apply_writes_expected)
    test("apply 两次幂等(第二次零改动)", case_apply_then_idempotent)
    test("apply 产物与已打补丁 fixture 语义一致", case_apply_reaches_patched_fixture_semantics)
    test("已打补丁 dry-run 零写入", case_patched_dry_run_zero_write)
    test("已打补丁 apply 幂等零改动", case_patched_apply_idempotent_zero_change)
    test("缺 bigmodel-cn 块/缺 llm-pi-ai 条目 非零退出零写入", case_missing_block_error_zero_write)
    test("坏 YAML 非零退出零写入", case_bad_yaml_error_zero_write)
    test("不一致 retryPolicy 冲突拒绝且零写入", case_conflicting_retry_policy_rejected)
    test("目标文件缺失报错且不创建", case_missing_file_error)
    print(f"\n{_passed} passed, {_failed} failed")
    return 0 if _failed == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
