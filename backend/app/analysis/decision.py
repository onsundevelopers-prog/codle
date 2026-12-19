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

from app.models import CodeIssue, SolutionOption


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


def _opt(
    title: str,
    summary: str,
    pros: list[str],
    cons: list[str],
    effort: str = "small",
    recommended: bool = False,
) -> SolutionOption:
    return SolutionOption(
        title=title,
        summary=summary,
        pros=pros,
        cons=cons,
        effort=effort,  # type: ignore[arg-type]
        recommended=recommended,
    )


SOLUTIONS: dict[str, list[SolutionOption]] = {
    "secret-hardcoded": [
        _opt(
            "Read the value from an environment variable",
            "Replace the literal with os.environ/config lookup and set the value in your local .env and deploy settings.",
            ["Smallest change", "Keeps secrets out of source"],
            ["Every environment needs the variable set", "Existing copies in git history still need rotation"],
            "small",
            True,
        ),
        _opt(
            "Rotate the credential and use a secret manager",
            "Issue a new credential, store it in a managed secret store, and revoke the old one.",
            ["Strongest protection", "Auditable access and rotation"],
            ["Extra service to configure", "More moving parts for local development"],
            "medium",
        ),
        _opt(
            "Purge the secret from git history",
            "Rewrite history with a tool such as git-filter-repo after rotating the key.",
            ["Removes the exposed value from old commits"],
            ["Rewrites shared history", "Must be coordinated with collaborators"],
            "large",
        ),
    ],
    "sql-injection": [
        _opt(
            "Use a parameterized query",
            "Pass values as query parameters instead of building the SQL string with f-strings.",
            ["Fixes the root cause", "Works with every common database driver"],
            ["Some dynamic identifiers (table or column names) still need an allowlist"],
            "small",
            True,
        ),
        _opt(
            "Use an ORM or query builder",
            "Express the lookup through an ORM that binds values for you.",
            ["Less hand-written SQL", "Easier to test and compose"],
            ["Adds a dependency and learning curve"],
            "medium",
        ),
        _opt(
            "Allowlist input plus bound parameters",
            "Validate the shape of the input, then bind it as a parameter.",
            ["Defense in depth", "Clear rejection of bad input"],
            ["Validation rules must be maintained"],
            "medium",
        ),
    ],
    "eval-usage": [
        _opt(
            "Use ast.literal_eval or a real parser",
            "Parse literals or structured input with a parser instead of executing it.",
            ["Removes code execution", "Close to a drop-in fix for literals"],
            ["Does not parse arbitrary expressions"],
            "small",
            True,
        ),
        _opt(
            "Validate input with a schema before handling it",
            "Use JSON or a schema validator and handle only known fields.",
            ["Explicit contract", "Clear error messages"],
            ["Requires a schema definition"],
            "medium",
        ),
    ],
    "empty-catch": [
        _opt(
            "Log the exception and re-raise when unsure",
            "Record the error with context; re-raise unless the failure can be handled.",
            ["Failures become visible", "Keeps the original stack trace"],
            ["May surface errors that were hidden on purpose"],
            "small",
            True,
        ),
        _opt(
            "Handle the failure explicitly",
            "Return a safe fallback or user-facing error for the expected exception.",
            ["Graceful behavior for users"],
            ["Needs a product decision for the failure case"],
            "small",
        ),
    ],
    "sync-in-async": [
        _opt(
            "Swap the blocking call for its async equivalent",
            "Use asyncio.sleep, httpx.AsyncClient or aiofiles inside async functions.",
            ["Keeps the event loop free", "Best throughput"],
            ["Library APIs differ from the sync versions"],
            "small",
            True,
        ),
        _opt(
            "Offload the blocking call with asyncio.to_thread",
            "Run the synchronous call in a worker thread.",
            ["Works with libraries that have no async API"],
            ["Adds thread overhead and still needs a bounded executor"],
            "small",
        ),
    ],
    "console-log": [
        _opt(
            "Remove the debug statement",
            "Delete the console call or replace it with a debugger breakpoint.",
            ["No noise or leaked values in production", "Zero cost"],
            ["You lose the message if it was still needed"],
            "small",
            True,
        ),
        _opt(
            "Use a leveled logger",
            "Replace console calls with the project logger at debug level.",
            ["Can be enabled per environment", "Consistent log handling"],
            ["Adds logger setup if the project has none"],
            "small",
        ),
    ],
    "var-single-letter": [
        _opt(
            "Rename to a descriptive identifier",
            "Use a short name that says what the value holds, such as user_count or index.",
            ["Readable without a comment", "Safe local change"],
            ["Avoid loop conventions such as i or x only when the scope is tiny"],
            "small",
            True,
        )
    ],
    "nested-loop": [
        _opt(
            "Replace the inner loop with a set or dict lookup",
            "Build a lookup table once and check membership in O(1).",
            ["Usually O(n²) to O(n)", "Simple to test"],
            ["Uses extra memory for the lookup"],
            "small",
            True,
        ),
        _opt(
            "Break early or sort and merge",
            "Stop as soon as a match is found, or use sorting and two pointers.",
            ["No extra data structure for small inputs"],
            ["Worst case stays quadratic"],
            "small",
        ),
    ],
}


def enrich(issue: CodeIssue) -> None:
    """Attach the A*-derived best action plan and solution trade-offs in place."""
    plan = ACTION_PLANS.get(issue.rule_id, DEFAULT_PLAN)
    risk = RISK_BY_SEVERITY.get(issue.severity.value, 5.0)
    path = a_star_plan(risk, plan)
    if path:
        issue.best_action = path[0].name
        issue.action_steps = [action.name for action in path]

    options = SOLUTIONS.get(issue.rule_id)
    if options:
        issue.solutions = [option.model_copy() for option in options]
    else:
        suggested = issue.suggested_fix or "Review the finding in context and apply the smallest safe change."
        issue.solutions = [
            _opt(
                suggested,
                issue.best_action or suggested,
                ["Targets the reported line", "Can be reviewed before applying"],
                ["Review surrounding context; automated rules can miss edge cases"],
                "small",
                True,
            ),
            _opt(
                "Inspect the surrounding code manually",
                "Open the file and check callers, tests and the data flow before editing.",
                ["Catches context the rule cannot see"],
                ["Takes more developer time"],
                "small",
            ),
        ]
