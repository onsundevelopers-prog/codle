"""Tests for the pre-flight fix verifier."""

from app.analysis.fix_verify import apply_fix, verify_content, verify_fix

PY = "def f(x):\n    if x > 0:\n        return eval(x)\n    return 0\n"
JS = "function f(x) {\n  el.innerHTML = data;\n  return x;\n}\n"


def test_python_good_fix():
    assert verify_fix(PY, 3, "        return int(x)", "python")


def test_python_bad_indent_rejected():
    assert not verify_fix(PY, 3, "return int(x)", "python")


def test_python_unbalanced_paren_rejected():
    assert not verify_fix(PY, 3, "        return int(x", "python")


def test_python_multiline_fix():
    fix = "        value = int(x)\n        return value"
    assert verify_fix(PY, 3, fix, "python")


def test_js_good_fix():
    assert verify_fix(JS, 2, "  el.textContent = data;", "javascript")


def test_js_unbalanced_rejected():
    assert not verify_fix(JS, 2, "  el.textContent = data((;", "javascript")


def test_js_net_open_block_rejected():
    assert not verify_fix(JS, 2, "  if (x) {", "javascript")


def test_js_brackets_in_string_ignored():
    assert verify_fix(JS, 2, '  el.textContent = "(safe)";', "javascript")


def test_apply_fix_replaces_line():
    patched = apply_fix(PY, 3, "        return int(x)")
    assert "eval" not in patched
    assert "return int(x)" in patched


def test_block_fix_replaces_group():
    code = "def f(x):\n    if x > 0:\n        return 1\n    else:\n        return 2\n"
    fix = "    if x > 0:\n        return 1\n    else:\n        return 0"
    assert verify_fix(code, 2, fix, "python", line_end_1based=5)
    patched = apply_fix(code, 2, fix, 5)
    assert patched.count("else:") == 1
    assert "return 2" not in patched


def test_block_fix_bad_group_rejected():
    code = "def f(x):\n    if x > 0:\n        return 1\n    else:\n        return 2\n"
    # Half a group: replaces the whole if/else with a dangling else
    fix = "    else:\n        return 0"
    assert not verify_fix(code, 2, fix, "python", line_end_1based=5)


def test_verify_content_valid_python():
    valid, error = verify_content(PY, "python")
    assert valid and error is None


def test_verify_content_bad_indent_python():
    broken = "def f(x):\nreturn x\n"
    valid, error = verify_content(broken, "python")
    assert not valid
    assert error is not None


def test_verify_content_unbalanced_python():
    valid, _ = verify_content("def f(:\n    pass\n", "python")
    assert not valid


def test_verify_content_valid_js():
    valid, _ = verify_content(JS, "javascript")
    assert valid


def test_verify_content_unbalanced_js():
    valid, error = verify_content("function f() {\n  return 1;\n", "javascript")
    assert not valid
    assert error == "unbalanced brackets"


def test_verify_content_crossed_pairs_js():
    valid, error = verify_content("const a = ([)];\n", "javascript")
    assert not valid


if __name__ == "__main__":
    failures = 0
    for name, fn in sorted(globals().items()):
        if name.startswith("test_") and callable(fn):
            try:
                fn()
                print(f"PASS {name}")
            except AssertionError:
                failures += 1
                print(f"FAIL {name}")
    raise SystemExit(1 if failures else 0)
