"""A* decision engine.

For every detected issue we model the situation as a search problem:
the start state is the issue's current risk score, actions reduce risk
at some effort cost, and the goal is risk <= 0. A* finds the cheapest
sequence of actions — that sequence is presented to the user as the
"best path" to resolve the issue.
"""

import heapq
import itertools
from dataclasses import dataclass

from app.models import CodeIssue


@dataclass(frozen=True)
class Action:
    name: str
    cost: float  # developer effort
    reduction: float  # how much risk it removes


RISK_BY_SEVERITY = {
    "critical": 10.0,
    "vibe": 8.0,
    "warning": 6.0,
    "suggestion": 3.0,
    "opportunity": 2.0,
}

DEFAULT_PLAN: tuple[Action, ...] = (
    Action("Apply the suggested fix", 1, 10),
)

ACTION_PLANS: dict[str, tuple[Action, ...]] = {
    "secret-hardcoded": (
        Action("Move the secret into an environment variable", 2, 6),
        Action("Rotate the leaked credential immediately", 2, 4),
        Action("Add .env to .gitignore", 1, 1),
        Action("Install a pre-commit secret scanner", 4, 2),
    ),
    "sql-injection": (
        Action("Switch to a parameterized query", 2, 8),
        Action("Validate and constrain the input", 2, 2),
        Action("Adopt an ORM or query builder", 5, 3),
    ),
    "eval-usage": (
        Action("Replace eval() with ast.literal_eval or a real parser", 2, 8),
        Action("Never pass user input to code execution", 1, 2),
    ),
    "empty-catch": (
        Action("Log the exception with context", 1, 4),
        Action("Handle the failure case or re-raise", 2, 2),
    ),
    "sync-in-async": (
        Action("Swap the blocking call for its async equivalent", 2, 5),
        Action("Audit the function for other blocking I/O", 2, 1),
    ),
    "var-single-letter": (
        Action("Rename to a descriptive identifier", 1, 3),
    ),
    "nested-loop": (
        Action("Replace the inner loop with a set/dict lookup", 2, 5),
        Action("Break early once a match is found", 1, 1),
    ),
    "console-log": (
        Action("Delete the debug statement", 1, 2),
        Action("Adopt a leveled logger for future debugging", 3, 1),
    ),
    "todo-fixme": (
        Action("Create a tracked issue for this task", 1, 2),
        Action("Remove the inline marker", 1, 1),
    ),
    "todo-naive": (
        Action("Wrap the repeated statement in a for loop", 1, 5),
        Action("Extract the repeated logic into a function", 2, 2),
        Action("Delete the TODO once implemented", 1, 1),
    ),
    "vibe-purple-gradient": (
        Action("Replace the gradient with a flat brand color", 1, 5),
        Action("Define design tokens so styling stays consistent", 3, 3),
    ),
    "vibe-client-secret": (
        Action("Move the token server-side (httpOnly cookie or session)", 3, 6),
        Action("Rotate the exposed token", 2, 2),
    ),
    "vibe-inverted-auth": (
        Action("Invert the condition so authenticated users are allowed", 1, 6),
        Action("Add a test that unauthenticated access is rejected", 3, 2),
    ),
    "vibe-scroll-hijack": (
        Action("Remove preventDefault and restore native scrolling", 1, 5),
        Action("Use CSS scroll-margin/scroll-padding if alignment is needed", 2, 3),
    ),
    "vibe-spaghetti": (
        Action("Extract the deepest block into a named function", 3, 5),
        Action("Flatten branches with early returns", 2, 3),
    ),
}


def a_star_plan(initial_risk: float, actions: tuple[Action, ...]) -> list[Action]:
    """Classic A*: minimize total effort to bring risk down to zero."""
    if not actions:
        return []

    best_rate = max(a.reduction / a.cost for a in actions if a.cost > 0)
    if best_rate <= 0:
        return []

    def heuristic(risk: float) -> float:
        # Admissible: assumes remaining risk removed at the best possible rate
        return max(0.0, risk) / best_rate

    counter = itertools.count()  # heap tie-breaker
    start_state = (round(initial_risk, 4), frozenset())
    open_heap: list = [(heuristic(initial_risk), next(counter), 0.0, start_state, [])]
    best_g: dict = {}

    while open_heap:
        _f, _tie, g, (risk, applied), path = heapq.heappop(open_heap)

        if risk <= 1e-9:
            return path

        if best_g.get((risk, applied), float("inf")) <= g:
            continue
        best_g[(risk, applied)] = g

        for index, action in enumerate(actions):
            if index in applied:
                continue
            new_risk = round(max(0.0, risk - action.reduction), 4)
            new_g = g + action.cost
            heapq.heappush(
                open_heap,
                (
                    new_g + heuristic(new_risk),
                    next(counter),
                    new_g,
                    (new_risk, applied | {index}),
                    path + [action],
                ),
            )

    return []


def enrich(issue: CodeIssue) -> None:
    """Attach the A*-derived best action plan to an issue in place."""
    plan = ACTION_PLANS.get(issue.rule_id, DEFAULT_PLAN)
    risk = RISK_BY_SEVERITY.get(issue.severity.value, 5.0)
    path = a_star_plan(risk, plan)
    if path:
        issue.best_action = path[0].name
        issue.action_steps = [action.name for action in path]
