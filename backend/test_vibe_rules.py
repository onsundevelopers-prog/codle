"""Tests for the design-system vibe rules (25-point checklist coverage)."""

from app.analysis.rules import run_rules

VIBE_JSX = """
export default function Landing() {
  return (
    <div className="bg-gradient-to-r from-purple-500 to-pink-500" style={{ padding: "17px", margin: "21px" }}>
      <h1 className="bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-teal-300">Empowering the future</h1>
      <p>Lorem ipsum dolor sit amet, John Doe from Example Company.</p>
      <div className="shadow-lg rounded-2xl bg-orange-400">
        <div className="shadow-md rounded-xl text-yellow-500">a</div>
        <div className="shadow-sm rounded-2xl border-green-500">b</div>
        <div className="shadow-xl rounded-full bg-red-300">c</div>
        <div className="shadow rounded-3xl text-indigo-600">d</div>
        <div className="shadow-2xl rounded-xl bg-cyan-200">e</div>
        <div className="rounded-xl rounded-2xl rounded-full">f</div>
      </div>
      <div className="bg-gradient-to-b from-violet-600" style={{ background: "linear-gradient(#fff, #000)", gap: "30px" }} />
    </div>
  );
}
"""


def rule_ids(content: str) -> set[str]:
    return {i.rule_id for i in run_rules(content, "javascriptreact")}


def test_placeholder_copy_flagged():
    assert "vibe-placeholder-copy" in rule_ids(VIBE_JSX)


def test_off_scale_spacing_flagged():
    assert "vibe-off-scale-spacing" in rule_ids(VIBE_JSX)


def test_gradient_text_flagged():
    assert "vibe-gradient-text" in rule_ids(VIBE_JSX)


def test_shadow_everywhere_flagged():
    assert "vibe-shadow-everywhere" in rule_ids(VIBE_JSX)


def test_radius_addiction_flagged():
    assert "vibe-radius-addiction" in rule_ids(VIBE_JSX)


def test_gradient_overuse_flagged():
    assert "vibe-gradient-overuse" in rule_ids(VIBE_JSX)


def test_color_zoo_flagged():
    assert "vibe-color-zoo" in rule_ids(VIBE_JSX)


CLEAN_JSX = """
export default function Card({ user }) {
  return (
    <div className="rounded-lg border border-gray-200 p-4">
      <h2 className="text-lg font-semibold">{user.name}</h2>
      <p className="text-sm text-gray-600">{user.role}</p>
      <button className="bg-blue-600 text-white rounded-md px-4 py-2">Message</button>
    </div>
  );
}
"""


def test_clean_ui_not_flagged():
    ids = rule_ids(CLEAN_JSX)
    design_rules = {
        "vibe-placeholder-copy",
        "vibe-off-scale-spacing",
        "vibe-gradient-text",
        "vibe-shadow-everywhere",
        "vibe-radius-addiction",
        "vibe-gradient-overuse",
        "vibe-color-zoo",
    }
    assert not (ids & design_rules), f"clean UI wrongly flagged: {ids & design_rules}"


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
