"""CSS/HTML fix safety — never delete property names when snapping spacing."""

from app.analysis.fixes import generate_fix
from app.analysis.fix_verify import verify_content, verify_fix
from app.analysis.rules import run_rules

CSS = """
.card {
    width: 500px;
    padding: 50px;
    background: white;
}

.button {
    padding: 20px;
    margin: 35px;
}
"""


def test_off_scale_fix_keeps_property_name():
    fix = generate_fix(
        "vibe-off-scale-spacing",
        "50px",
        "css",
        4,
        "Snap to scale",
        line_text="    padding: 50px;",
    )
    assert "padding" in fix
    assert "48px" in fix or "32px" in fix or "64px" in fix
    assert not fix.strip().startswith("50px")


def test_rules_css_spacing_fix_is_full_declaration():
    issues = run_rules(CSS, "css")
    spacing = [i for i in issues if i.rule_id == "vibe-off-scale-spacing"]
    assert spacing, "expected off-scale spacing issues"
    for issue in spacing:
        assert issue.fix_code
        assert ":" in issue.fix_code or "px" in (issue.fix_code or "")
        # Must not be an orphan value
        assert not issue.fix_code.strip().startswith(
            tuple(f"{n}px" for n in (17, 21, 35, 50, 30))
        ) or ":" in issue.fix_code
        assert verify_fix(CSS, issue.line, issue.fix_code, "css")


def test_verify_rejects_orphan_css_value():
    broken = ".card {\n    50px /* FIXME */\n}\n"
    ok, err = verify_content(broken, "css")
    assert not ok
    assert err and "orphan" in err.lower()


def test_verify_accepts_snapped_declaration():
    good = ".card {\n    padding: 48px;\n}\n"
    ok, err = verify_content(good, "css")
    assert ok and err is None


def test_html_style_block_spacing_fix():
    html = """<!DOCTYPE html>
<html><head><style>
.card { padding: 50px; }
</style></head><body></body></html>
"""
    issues = run_rules(html, "html")
    spacing = [i for i in issues if i.rule_id == "vibe-off-scale-spacing"]
    assert spacing
    fix = spacing[0].fix_code or ""
    assert "padding" in fix
    assert "50px /*" not in fix


if __name__ == "__main__":
    failures = 0
    for name, fn in sorted(globals().items()):
        if name.startswith("test_") and callable(fn):
            try:
                fn()
                print(f"PASS {name}")
            except AssertionError as exc:
                failures += 1
                print(f"FAIL {name} — {exc}")
    raise SystemExit(1 if failures else 0)
