"""Rule-based code analysis engine."""

import re
import uuid
from dataclasses import dataclass

from app.analysis.fixes import generate_fix
from app.models import CodeIssue, Severity


@dataclass
class Rule:
    id: str
    severity: Severity
    title: str
    pattern: re.Pattern[str]
    message: str
    impact: str
    explanation: str
    learning_insight: str
    suggested_fix: str | None = None
    fix_pattern: re.Pattern[str] | None = None
    fix_replacement: str | None = None
    target_group: int = 0  # report position of this capture group instead of the whole match


RULES: list[Rule] = [
    Rule(
        id="secret-hardcoded",
        severity=Severity.critical,
        title="Hardcoded secret detected",
        pattern=re.compile(
            r"""(?i)(api[_-]?key|secret|password|token|auth)\s*=\s*['"][^'"]{8,}['"]"""
        ),
        message="Possible hardcoded credential in source code.",
        impact="Secrets in code can be leaked via version control and expose your systems.",
        explanation="Credentials should live in environment variables or a secrets manager, never in source files.",
        learning_insight="Use `.env` files locally (gitignored) and inject secrets at runtime via `os.environ` or your framework's config.",
        suggested_fix="Move the value to an environment variable.",
    ),
    Rule(
        id="sql-injection",
        severity=Severity.critical,
        title="Possible SQL injection",
        pattern=re.compile(
            r"""(?i)(?:(execute|query|raw)\s*\(\s*f?['"].*\{.*\}.*['"]"""
            r'''|f"[^"\n]*\b(select|insert|update|delete)\b[^"\n]*\{[^"\n]*\}[^"\n]*"'''
            r"""|f'[^'\n]*\b(select|insert|update|delete)\b[^'\n]*\{[^'\n]*\}[^'\n]*'"""
            r"""|`[^`\n]*\b(select|insert|update|delete)\b[^`\n]*\$\{[^`\n]*\}[^`\n]*`)"""
        ),
        message="String interpolation in SQL query detected.",
        impact="Attackers can manipulate queries to read, modify, or delete database data.",
        explanation="Dynamic SQL built with f-strings or concatenation is vulnerable to injection attacks.",
        learning_insight="Use parameterized queries: `cursor.execute('SELECT * FROM users WHERE id = ?', (user_id,))`.",
        suggested_fix="Replace string interpolation with parameterized queries.",
    ),
    Rule(
        id="eval-usage",
        severity=Severity.critical,
        title="Unsafe eval() usage",
        pattern=re.compile(r"""\beval\s*\(([^()\n]*)\)"""),
        message="eval() executes arbitrary code and is a security risk.",
        impact="Malicious input can run arbitrary code on the server.",
        explanation="eval() interprets strings as Python code — never use it on untrusted input.",
        learning_insight="Use `ast.literal_eval()` for safe parsing of literals, or a proper parser for your use case.",
        suggested_fix="Replace eval() with a safe alternative.",
    ),
    Rule(
        id="empty-catch",
        severity=Severity.warning,
        title="Empty exception handler",
        pattern=re.compile(r"""except\s*(\w+\s*)?\:\s*(pass|\.\.\.)"""),
        message="Exception is caught but silently ignored.",
        impact="Bugs become invisible — failures happen without any trace.",
        explanation="Swallowing exceptions hides errors and makes debugging extremely difficult.",
        learning_insight="At minimum, log the exception. Only catch exceptions you can actually handle.",
        suggested_fix="Log the exception or handle it explicitly.",
    ),
    Rule(
        id="sync-in-async",
        severity=Severity.warning,
        title="Blocking call in async context",
        pattern=re.compile(r"""async\s+def\s+\w+.*[\n\r].*(time\.sleep|requests\.get|open\s*\()"""),
        target_group=1,
        message="Blocking I/O detected inside an async function.",
        impact="Blocks the event loop, killing concurrency and response times.",
        explanation="Async functions should use non-blocking alternatives like `asyncio.sleep`, `httpx`, or `aiofiles`.",
        learning_insight="In async code, every blocking call stalls ALL concurrent tasks on that loop.",
        suggested_fix="Replace blocking calls with async equivalents.",
    ),
    Rule(
        id="var-single-letter",
        severity=Severity.suggestion,
        title="Unclear variable name",
        pattern=re.compile(r"""\b(?:let|const|var)\s+[a-z]\s*[=;]|^\s*[a-z]\s*=\s*(?!==)""", re.MULTILINE),
        message="Single-letter variable name reduces readability.",
        impact="Code becomes harder to understand and maintain for your team.",
        explanation="Descriptive names communicate intent without requiring comments.",
        learning_insight="Use names that describe what the variable holds, not its type.",
        suggested_fix="Rename to a descriptive identifier.",
    ),
    Rule(
        id="nested-loop",
        severity=Severity.opportunity,
        title="Nested loop — O(n²) risk",
        pattern=re.compile(r"""for\s+\w+\s+in\s+\w+[\s\S]{0,200}for\s+\w+\s+in\s+\w+"""),
        message="Nested iteration may cause quadratic time complexity.",
        impact="Performance degrades quickly as data grows.",
        explanation="Nested loops over large collections often indicate an opportunity for a hash map or set lookup.",
        learning_insight="Converting an inner loop to a dict/set lookup often reduces O(n²) to O(n).",
        suggested_fix="Consider using a hash map or set for inner lookups.",
    ),
    Rule(
        id="console-log",
        severity=Severity.suggestion,
        title="Debug console statement",
        pattern=re.compile(r"""console\.(log|debug|info)\s*\([^)\n]*\)\s*;?"""),
        message="Console statement left in code.",
        impact="Clutters production logs and may leak sensitive data.",
        explanation="Debug logging should be removed or replaced with a proper logger before shipping.",
        learning_insight="Use a structured logger (e.g. `pino`, `winston`) with log levels you can toggle per environment.",
        suggested_fix="Remove or replace with a proper logger.",
        fix_pattern=re.compile(r"""console\.(log|debug|info)\s*\([^)\n]*\)\s*;?"""),
        fix_replacement="",
    ),
    Rule(
        id="todo-naive",
        severity=Severity.suggestion,
        title="Illogical plan — better path available",
        pattern=re.compile(
            r"""(?i)(?:TODO|FIXME)[:\-\s][^\n]*\b\d{2,}\b\s*(?:print|log|console|statement|copies|times|lines)"""
        ),
        message="This TODO plans manual repetition; a loop does the same job in one line.",
        impact="Dozens of copy-pasted statements are unreadable, unmaintainable, and error-prone.",
        explanation="Writing 100 print statements by hand is illogical — wrap one statement in a for loop instead: `for i in range(100): print(i)`. Same output, one line, easy to change later.",
        learning_insight="Whenever a task says 'do X, N times', reach for a loop or a function — repetition in code is a signal to abstract.",
        suggested_fix="Use a for loop instead of repeating the statement.",
    ),
    Rule(
        id="vibe-inverted-auth",
        severity=Severity.critical,
        title="Inverted authentication logic",
        pattern=re.compile(
            r"""(?i)(?:if\s*\(\s*!\s*\w*\.?\w*(?:auth|authenticated|admin|logged)\w*\s*\)\s*\{[^}]*return\s+true"""
            r"""|if\s+not\s+\w*(?:auth|admin|logged)\w*[^\n]*:\s*\n\s*return\s+True)"""
        ),
        message="Unauthenticated users appear to be granted access.",
        impact="Real users get blocked while attackers walk straight in — the exact failure seen in audited AI-generated apps.",
        explanation="The condition allows access when the user is NOT authenticated. AI code generators frequently produce this backward logic. Flip the condition so authenticated users pass and everyone else is rejected.",
        learning_insight="Always write auth checks as deny-by-default: reject first, allow only when every requirement is proven.",
        suggested_fix="Invert the condition: grant access only when authenticated.",
    ),
    Rule(
        id="vibe-client-secret",
        severity=Severity.critical,
        title="Sensitive token stored client-side",
        pattern=re.compile(
            r"""(?i)(?:localStorage|sessionStorage)\.setItem\(\s*['"](?:token|jwt|auth[_-]?token|api[_-]?key|secret)['"][^)\n]*\)\s*;?"""
        ),
        message="Auth tokens in localStorage are readable by any script on the page.",
        impact="A single XSS vulnerability lets an attacker steal every user's session.",
        explanation="Server-side secrets, access tokens, and session material must never live in client-accessible storage. Use httpOnly cookies or keep tokens server-side entirely.",
        learning_insight="localStorage has no protection against XSS. httpOnly cookies can't be read by JavaScript at all — that's the point.",
        suggested_fix="Store the token in an httpOnly cookie set by the server.",
    ),
    Rule(
        id="vibe-purple-gradient",
        severity=Severity.vibe,
        title="Overused purple gradient",
        pattern=re.compile(
            r"""(?i)linear-gradient\([^)]*(?:#(?:a855f7|8b5cf6|7c3aed|9333ea|6d28d9|d946ef|c084fc)|purple|violet)[^)]*\)"""
        ),
        message="The signature look of AI-generated design.",
        impact="Generic styling makes the product look templated and erodes brand identity.",
        explanation="Purple-to-pink gradients are the most recognizable cliché of AI-assisted design. Pick a flat brand color and use it consistently through design tokens.",
        learning_insight="A strong brand usually needs one accent color used with discipline — not a gradient used everywhere.",
        suggested_fix="Replace the gradient with a flat brand color.",
        fix_pattern=re.compile(
            r"""(?i)linear-gradient\([^)]*(?:#(?:a855f7|8b5cf6|7c3aed|9333ea|6d28d9|d946ef|c084fc)|purple|violet)[^)]*\)"""
        ),
        fix_replacement="#18181b",
    ),
    Rule(
        id="vibe-scroll-hijack",
        severity=Severity.vibe,
        title="Scroll hijacking",
        pattern=re.compile(
            r"""(?:window\.|document\.)?addEventListener\(\s*['"](?:wheel|touchmove|scroll)['"][^;\n]*preventDefault[^;\n]*;?"""
        ),
        message="Native scrolling is being overridden.",
        impact="Users lose control of the page — a top complaint about AI-generated landing pages.",
        explanation="Hijacked scrolling breaks accessibility, feels laggy, and fights the user's muscle memory. Use native scrolling with CSS scroll-margin if you need alignment.",
        learning_insight="The browser's scroll physics are better than any reimplementation. Don't take the wheel away from the user.",
        suggested_fix="Remove the preventDefault and restore native scrolling.",
    ),
    Rule(
        id="vibe-emoji-ui",
        severity=Severity.vibe,
        title="Emoji used as UI icon",
        pattern=re.compile(
            "[\U0001F300-\U0001FAFF\U00002600-\U000027BF\U00002B50\U00002705\U00002728\U00002764]"
        ),
        message="Emojis in the interface look unpolished and render differently on every platform.",
        impact="The product instantly reads as an AI-generated template instead of a designed tool.",
        explanation="Emojis vary across operating systems, can't be styled, and clash with any design system. A professional icon set like Lucide or Phosphor gives you consistent stroke width, sizing, and color that matches the rest of the UI.",
        learning_insight="Icons are part of the type system of your design: one family, one stroke width, one size scale — everywhere.",
        suggested_fix="Replace the emoji with a Lucide or Phosphor icon.",
    ),
    Rule(
        id="vibe-neon-colors",
        severity=Severity.vibe,
        title="Bright mismatched color",
        pattern=re.compile(
            r"""(?i)#(?:ff00ff|00ff00|00ffff|ffff00|ff1493|ff69b4|39ff14|fe019a|bc13fe|7df9ff|f0f|0f0|0ff|ff0)\b"""
        ),
        message="Neon colors picked at random don't form a palette.",
        impact="Bright, mismatched colors scream 'AI-generated' and tire the user's eyes.",
        explanation="A cohesive interface uses one restrained palette — for example a dark green scale — where every color is a shade of the same few hues. Random saturated hex values (hot pink here, neon green there) have no relationship to each other, so nothing looks intentional.",
        learning_insight="Pick 1-2 hues and build your palette from their shades. If a color can't say which hue family it belongs to, it doesn't belong in the UI.",
        suggested_fix="Replace with a shade from one cohesive palette (e.g. a dark green scale).",
        fix_pattern=re.compile(
            r"""(?i)#(?:ff00ff|00ff00|00ffff|ffff00|ff1493|ff69b4|39ff14|fe019a|bc13fe|7df9ff|f0f|0f0|0ff|ff0)\b"""
        ),
        fix_replacement="#166534",
    ),
    Rule(
        id="vibe-gradient-avatar",
        severity=Severity.vibe,
        title="Gradient profile circle",
        pattern=re.compile(
            r"""(?i)(?:rounded-full[^\n]{0,80}(?:bg-gradient|linear-gradient)"""
            r"""|(?:bg-gradient-to-\w+|linear-gradient\([^)]*\))[^\n]{0,80}(?:rounded-full|border-radius:\s*(?:50%|9999px))"""
            r"""|border-radius:\s*(?:50%|9999px)[^\n]{0,80}linear-gradient)"""
        ),
        message="A generic gradient circle stands in for the user's identity.",
        impact="Users can't tell accounts apart, and the app looks like every AI-generated dashboard.",
        explanation="A gradient blob says nothing about the user. Replace it with a proper account card: the user's initials or photo, their name, and their plan — and put settings/billing in a popover behind it.",
        learning_insight="Every pixel should carry information. Decoration that could belong to any user in any app is a wasted pixel.",
        suggested_fix="Replace the gradient circle with an account card showing initials or a photo.",
    ),
    Rule(
        id="todo-fixme",
        severity=Severity.suggestion,
        title="Unresolved TODO/FIXME",
        pattern=re.compile(r"""(?i)(TODO|FIXME|HACK|XXX)\s*[:\-]"""),
        message="Unresolved task marker found.",
        impact="Technical debt accumulates when TODOs are never addressed.",
        explanation="Track TODOs in your issue tracker instead of leaving them in code indefinitely.",
        learning_insight="If it's important enough to note, it's important enough to ticket.",
        suggested_fix="Create an issue and remove the inline marker.",
    ),
    # --- Normal-codebase security / quality (not just "messy" samples) ---
    Rule(
        id="xss-innerhtml",
        severity=Severity.critical,
        title="Unsafe HTML injection",
        pattern=re.compile(
            r"""(?i)(?:\.innerHTML\s*=|dangerouslySetInnerHTML\s*=\s*\{\s*\{\s*__html)"""
        ),
        message="User-controlled HTML can run scripts in the page (XSS).",
        impact="An attacker can steal sessions or rewrite the UI for every visitor.",
        explanation="innerHTML and React's dangerouslySetInnerHTML put raw HTML into the page. If any of that string comes from a user or API, a crafted payload can run JavaScript. Prefer textContent, or a sanitizer library, or React's normal JSX children.",
        learning_insight="If the browser is parsing HTML you didn't fully control, assume it can run code.",
        suggested_fix="Use textContent / safe JSX children, or sanitize with a trusted library.",
    ),
    Rule(
        id="ssl-verify-off",
        severity=Severity.critical,
        title="TLS certificate check disabled",
        pattern=re.compile(
            r"""(?i)(?:verify\s*=\s*False|NODE_TLS_REJECT_UNAUTHORIZED\s*=\s*['\"]?0|rejectUnauthorized\s*:\s*false)"""
        ),
        message="HTTPS certificate verification is turned off.",
        impact="Attackers on the network can impersonate the server and steal data mid-flight.",
        explanation="Disabling TLS verification is a common shortcut in 'normal' codebases during debugging that often ships. Leave verification on and fix the real certificate problem instead.",
        learning_insight="Never ship verify=False — fix the cert or use a proper CA bundle.",
        suggested_fix="Remove verify=False / rejectUnauthorized:false and use valid certificates.",
    ),
    Rule(
        id="weak-crypto-md5",
        severity=Severity.warning,
        title="Weak hash for security use",
        pattern=re.compile(
            r"""(?i)(?:hashlib\.md5|hashlib\.sha1|createHash\(\s*['\"]md5['\"]|createHash\(\s*['\"]sha1['\"])"""
        ),
        message="MD5/SHA-1 are too weak for passwords or security tokens.",
        impact="Attackers can crack or collide these hashes far more easily than modern algorithms.",
        explanation="MD5 and SHA-1 are fine for non-security checksums, but not for passwords or signatures. Use bcrypt/argon2 for passwords and SHA-256+ for integrity.",
        learning_insight="If the hash protects something valuable, MD5/SHA-1 are the wrong tools.",
        suggested_fix="Use bcrypt/argon2 for passwords, or SHA-256 for integrity checks.",
    ),
    Rule(
        id="cors-wildcard",
        severity=Severity.warning,
        title="Wide-open CORS",
        pattern=re.compile(
            r"""(?i)(?:Access-Control-Allow-Origin['\"\s:=]+['\"]?\*|allow_origins\s*=\s*\[[^\]]*['\"]\*['\"]|cors\(\s*\{[^}]*origin\s*:\s*['\"]?\*)"""
        ),
        message="Any website is allowed to call this API from the browser.",
        impact="A malicious site can trigger requests using the victim's cookies/session.",
        explanation="CORS * means every origin is trusted. Lock allowlists to your real front-end domains, especially when credentials are involved.",
        learning_insight="CORS is a browser gate — * is the same as leaving the gate open.",
        suggested_fix="Replace * with an explicit list of trusted origins.",
    ),
    Rule(
        id="shell-true",
        severity=Severity.critical,
        title="Shell injection risk",
        pattern=re.compile(
            r"""(?i)(?:subprocess\.(?:getoutput|getstatusoutput)\s*\(|"""
            r"""subprocess\.[a-z]+\([^;\n]*shell\s*=\s*True|"""
            r"""os\.system\s*\(|child_process\.exec\s*\()"""
        ),
        message="Command is run through a shell — user input can inject extra commands.",
        impact="An attacker can run arbitrary commands on the server.",
        explanation="shell=True, os.system, and child_process.exec pass a string to the shell. If any part is user-controlled, they can append ; rm -rf / style payloads. Prefer subprocess with a list of args and shell=False, or execFile.",
        learning_insight="Never build a shell command string from user input — pass argv lists instead.",
        suggested_fix="Use subprocess with a list of arguments and shell=False.",
    ),
    Rule(
        id="math-random-token",
        severity=Severity.warning,
        title="Insecure random for secrets",
        pattern=re.compile(
            r"""(?i)(?:Math\.random\s*\([^\)]*\)[^\n]{0,40}(?:token|secret|password|otp|code|session)|(?:token|secret|password|otp)\s*[:=][^\n]{0,40}Math\.random)"""
        ),
        message="Math.random is not safe for tokens or passwords.",
        impact="Predictable tokens let attackers guess sessions or reset codes.",
        explanation="Math.random is fine for animations, not for security. Use crypto.randomUUID or crypto.getRandomValues (JS) / secrets module (Python).",
        learning_insight="If an attacker benefits from guessing the value, don't use Math.random.",
        suggested_fix="Use crypto.randomUUID() or the secrets module.",
    ),
    Rule(
        id="open-redirect",
        severity=Severity.warning,
        title="Possible open redirect",
        pattern=re.compile(
            r"""(?i)(?:(?:window\.)?location(?:\.href)?\s*=\s*[^;\n]*(?:req\.|request\.|params\.|query\.|searchParams)|redirect\s*\(\s*(?:req\.|request\.|params\.))"""
        ),
        message="Redirect target may come from user input without an allowlist.",
        impact="Attackers can send users to a phishing site that looks like it came from you.",
        explanation="If a redirect URL is taken from the query string or body, validate it against an allowlist of paths/domains before sending the browser there.",
        learning_insight="Never redirect to a raw user-supplied URL — allowlist destinations.",
        suggested_fix="Allowlist redirect targets before calling redirect/location.",
    ),
    Rule(
        id="pickle-load",
        severity=Severity.critical,
        title="Unsafe pickle deserialization",
        pattern=re.compile(r"""(?i)pickle\.loads?\s*\("""),
        message="pickle.load can execute arbitrary code from the byte stream.",
        impact="A crafted file or network payload can take over the process.",
        explanation="Never unpickle data from users or untrusted services. Use JSON or a safe schema format instead.",
        learning_insight="pickle is a code execution format, not a data format.",
        suggested_fix="Replace pickle with json or a typed serializer.",
    ),
    Rule(
        id="ui-missing-alt",
        severity=Severity.suggestion,
        title="Image missing accessible alt text",
        pattern=re.compile(
            r"""(?i)<img\b(?![^>]*\balt\s*=)[^>]*>"""
        ),
        message="Image has no alt attribute for screen readers.",
        impact="Visually impaired users (and SEO) get no description of the image.",
        explanation="Every meaningful <img> needs an alt string. Decorative images should use alt=\"\".",
        learning_insight="If you can see it, describe it — or mark it decorative with empty alt.",
        suggested_fix="Add a descriptive alt=\"...\" attribute.",
    ),
    Rule(
        id="ui-outline-none",
        severity=Severity.suggestion,
        title="Focus outline removed",
        pattern=re.compile(
            r"""(?i)(?:outline\s*:\s*none|outline-none)(?![^;{\n]*(?:focus-visible|box-shadow|ring))"""
        ),
        message="Keyboard focus ring was removed without a replacement.",
        impact="Keyboard users can't see which control is active.",
        explanation="outline: none is fine only if you replace it with a visible :focus-visible style. Otherwise tabbing through the UI becomes guesswork.",
        learning_insight="Never remove focus styles without adding an equal or better one.",
        suggested_fix="Keep a visible :focus-visible ring (e.g. box-shadow or ring utility).",
    ),
    Rule(
        id="vibe-placeholder-copy",
        severity=Severity.vibe,
        title="Placeholder copy shipped in the UI",
        pattern=re.compile(
            r"""(?i)(lorem\s+ipsum|john\s+doe|jane\s+doe|example\s+company|acme\s+(?:corp|inc)|your\s+company\s+here|empowering\s+the\s+future)"""
        ),
        message="Template placeholder text is still in the interface.",
        impact="Placeholder names and slogans instantly signal an unfinished, AI-generated product.",
        explanation="Lorem ipsum, John Doe, and vague slogans like 'Empowering the future of innovation' tell users nothing. Write copy that says what the product actually does, in the product's real voice.",
        learning_insight="If a sentence could appear in any app, it belongs in no app.",
        suggested_fix="Replace with real copy that describes what this product actually does.",
    ),
    Rule(
        id="vibe-off-scale-spacing",
        severity=Severity.vibe,
        title="Off-scale spacing value",
        pattern=re.compile(
            r"""\b(?:5|7|9|10|11|13|14|15|17|18|19|21|22|23|25|26|27|29|30|31|33|34|35|37|38|39|41|42|43|45|46|47|49|50|52|54|55|58|60|62)px\b"""
        ),
        message="This pixel value is not on a spacing scale.",
        impact="Random values (17px, 21px, 30px) make layouts feel subtly off and impossible to keep consistent.",
        explanation="Professional apps pick values from a scale — 4, 8, 12, 16, 24, 32, 48, 64 — and reuse them everywhere. Snap this value to the nearest step of the scale.",
        learning_insight="If a spacing value isn't on your scale, it's a typo waiting to spread.",
        suggested_fix="Snap to the nearest scale value (4/8/12/16/24/32/48/64).",
    ),
    Rule(
        id="vibe-gradient-text",
        severity=Severity.vibe,
        title="Gradient text effect",
        pattern=re.compile(
            r"""(?i)(?:bg-clip-text[^'"\n]*text-transparent|text-transparent[^'"\n]*bg-clip-text|-webkit-background-clip\s*:\s*text)"""
        ),
        message="Gradient-filled text is a signature AI-design flourish.",
        impact="Gradient headlines read as template output, and contrast suffers on parts of the gradient.",
        explanation="Gradient text is the single most recognizable AI-landing-page effect. A solid brand color with strong weight is more legible and more distinctive.",
        learning_insight="Typography earns attention with hierarchy and weight, not paint.",
        suggested_fix="Use a solid brand color for the text.",
    ),
]


def run_rules(content: str, language: str) -> list[CodeIssue]:
    issues: list[CodeIssue] = []
    seen: set[tuple[str, int]] = set()
    lines = content.split("\n")

    for rule in RULES:
        for match in rule.pattern.finditer(content):
            # target_group lets a rule underline just one part of a bigger match
            group = rule.target_group if match.group(rule.target_group) is not None else 0
            target_text = match.group(group)
            start = match.start(group)

            line = content[:start].count("\n") + 1
            last_newline = content.rfind("\n", 0, start)
            col = start - (last_newline + 1) if last_newline >= 0 else start

            key = (rule.id, line)
            if key in seen:
                continue
            # The naive-TODO rule supersedes the generic TODO marker on the same line
            if rule.id == "todo-fixme" and ("todo-naive", line) in seen:
                continue
            # Anti-loop: lines Codle already fixed/annotated are final — never
            # re-flag them, or the user gets stuck in a rewrite cycle.
            line_text = lines[line - 1] if line - 1 < len(lines) else ""
            if "codle" in line_text.lower():
                continue
            seen.add(key)

            fix_code = None
            fix_scope = "line"
            fix_start = None
            fix_end = None
            if rule.fix_pattern is not None and rule.fix_replacement is not None:
                fix_code = rule.fix_pattern.sub(rule.fix_replacement, target_text)
                fix_scope = "fragment"
                fix_start = col
                fix_end = col + len(target_text)
            if fix_code is None:
                fix_code = generate_fix(
                    rule.id,
                    target_text,
                    language,
                    col,
                    rule.suggested_fix,
                    line_text=line_text,
                )

            # CSS/HTML spacing & design rules: always replace the FULL line so
            # Accept never wipes property names (padding:, margin:, etc.).
            css_full_line = rule.id in {
                "vibe-off-scale-spacing",
                "vibe-gradient-text",
                "vibe-placeholder-copy",
            } or (
                language.lower() in {"css", "scss", "less", "html"}
                and ":" in line_text
            )
            issue_col = 0 if css_full_line else col
            issue_end_col = len(line_text) if css_full_line else col + len(target_text)

            issues.append(
                CodeIssue(
                    id=str(uuid.uuid4()),
                    severity=rule.severity,
                    title=rule.title,
                    message=rule.message,
                    line=line,
                    column=issue_col,
                    end_line=line,
                    end_column=issue_end_col,
                    impact=rule.impact,
                    explanation=rule.explanation,
                    suggested_fix=rule.suggested_fix,
                    fix_code=fix_code,
                    fix_scope=fix_scope if fix_code is not None else None,
                    fix_start=fix_start if fix_code is not None else None,
                    fix_end=fix_end if fix_code is not None else None,
                    learning_insight=rule.learning_insight,
                    rule_id=rule.id,
                )
            )

    # Heuristic: dashboard cluttered with repetitive KPI/stat cards
    # (covers StatCard components AND className="stat-card" / "metric" patterns)
    kpi_matches = list(
        re.finditer(
            r"(?i)(?:<\s*(?:kpi|stat|metric)s?[-_]?card\b|class(?:Name)?\s*=\s*['\"][^'\"]*\b(?:stat|kpi|metric)[-_]?(?:card|box|tile|item)\b)",
            content,
        )
    )
    if len(kpi_matches) >= 4:
        first = kpi_matches[0]
        line = content[: first.start()].count("\n") + 1
        last_newline = content.rfind("\n", 0, first.start())
        col = first.start() - (last_newline + 1) if last_newline >= 0 else first.start()
        comment = "#" if language.lower() == "python" else "//"
        issues.append(
            CodeIssue(
                id=str(uuid.uuid4()),
                severity=Severity.vibe,
                title="Cluttered KPI dashboard",
                message=f"{len(kpi_matches)} repetitive stat cards compete for attention.",
                line=line,
                column=col,
                end_line=line,
                end_column=col + len(first.group(0)),
                impact="Users can't tell which number matters — a wall of identical cards communicates nothing.",
                explanation="Rows of near-identical KPI cards are a signature of AI-generated dashboards. Keep the 2-3 numbers that drive decisions and show the rest as micro-charts (small sparklines inside a single card) so trends are visible at a glance.",
                learning_insight="A dashboard is an argument, not an inventory: lead with the few numbers that change decisions, compress the rest.",
                suggested_fix="Consolidate the cards: keep 2-3 headline KPIs and render the rest as micro-charts.",
                fix_code=f"{first.group(0)} {comment} FIXME(codle): consolidate KPIs — keep 2-3 headline stats, use micro-charts for the rest",
                rule_id="vibe-kpi-clutter",
            )
        )

    # Heuristic: link/list cards crowded with visible buttons — secondary
    # actions belong in a triple-dot (kebab) menu
    button_matches = list(re.finditer(r"(?i)<\s*button\b", content))
    for i in range(len(button_matches) - 2):
        window = button_matches[i : i + 3]
        if window[-1].start() - window[0].start() <= 400:
            first = window[0]
            line = content[: first.start()].count("\n") + 1
            last_newline = content.rfind("\n", 0, first.start())
            col = first.start() - (last_newline + 1) if last_newline >= 0 else first.start()
            comment = "#" if language.lower() == "python" else "//"
            issues.append(
                CodeIssue(
                    id=str(uuid.uuid4()),
                    severity=Severity.vibe,
                    title="Button clutter in card",
                    message="Three or more visible buttons crowd this element.",
                    line=line,
                    column=col,
                    end_line=line,
                    end_column=col + len(first.group(0)),
                    impact="Every extra button dilutes the primary action — users hesitate instead of clicking.",
                    explanation="AI-generated cards tend to expose every action as its own button. Keep one primary action visible and collapse the rest into a triple-dot (kebab) menu. Use small icons instead of labeled chips for status.",
                    learning_insight="One card, one primary action. Everything else earns its place in a menu.",
                    suggested_fix="Collapse secondary actions into a kebab (triple-dot) menu.",
                    fix_code=f"{first.group(0)} {comment} FIXME(codle): keep one primary button, move the rest into a kebab menu",
                    rule_id="vibe-button-clutter",
                )
            )
            break  # one report per file is enough

    # ---- Design-system heuristics: one report per file when a pattern is
    # overused everywhere instead of applied intentionally. ----
    def _overuse_report(
        matches: list[re.Match],
        *,
        rule_id: str,
        title: str,
        message: str,
        impact: str,
        explanation: str,
        insight: str,
        advice: str,
    ) -> None:
        first = matches[0]
        line = content[: first.start()].count("\n") + 1
        line_text = lines[line - 1] if line - 1 < len(lines) else first.group(0)
        if "codle" in line_text.lower():
            return
        comment = "/*" if language.lower() in {"css", "scss", "less", "html"} else "//"
        # Always keep the FULL line — never replace with just the matched token.
        if comment == "/*":
            fix = f"{line_text.rstrip()} /* FIXME(codle): {advice} */"
        else:
            fix = f"{line_text.rstrip()} // FIXME(codle): {advice}"
        issues.append(
            CodeIssue(
                id=str(uuid.uuid4()),
                severity=Severity.vibe,
                title=title,
                message=message,
                line=line,
                column=0,
                end_line=line,
                end_column=len(line_text),
                impact=impact,
                explanation=explanation,
                learning_insight=insight,
                suggested_fix=advice,
                fix_code=fix,
                rule_id=rule_id,
            )
        )

    shadow_matches = list(re.finditer(r"(?i)\b(?:shadow(?:-(?:sm|md|lg|xl|2xl))?\b|box-shadow\s*:)", content))
    if len(shadow_matches) >= 6:
        _overuse_report(
            shadow_matches,
            rule_id="vibe-shadow-everywhere",
            title="Shadow on every component",
            message=f"{len(shadow_matches)} drop shadows in one file.",
            impact="When everything floats, nothing does — depth stops meaning anything and the UI looks like a template.",
            explanation="AI-generated UIs put a shadow on every card, button, and input. Professional products separate elements with borders, background contrast, and spacing, and save shadows for things that genuinely overlay (menus, dialogs).",
            insight="Shadows are for elevation, not decoration — if it doesn't float above the page, don't shade it.",
            advice="Use borders and spacing for separation; keep shadows for overlays only.",
        )

    radius_matches = list(re.finditer(r"(?i)\brounded-(?:xl|2xl|3xl|full)\b", content))
    if len(radius_matches) >= 8:
        _overuse_report(
            radius_matches,
            rule_id="vibe-radius-addiction",
            title="Border-radius on everything",
            message=f"{len(radius_matches)} large-radius elements in one file.",
            impact="Uniform heavy rounding on inputs, cards, images, and tables is a strong AI-template signature.",
            explanation="Pick ONE radius token for containers (e.g. 8px) and one for controls, then apply them consistently. rounded-full belongs on avatars and pills, not on every element.",
            insight="A design system has a radius scale with 2-3 steps, not rounded-2xl sprinkled everywhere.",
            advice="Define one container radius and one control radius; reserve rounded-full for avatars/pills.",
        )

    gradient_matches = list(re.finditer(r"(?i)(?:linear-gradient|radial-gradient|bg-gradient-to-\w+)", content))
    if len(gradient_matches) >= 4:
        _overuse_report(
            gradient_matches,
            rule_id="vibe-gradient-overuse",
            title="Gradients everywhere",
            message=f"{len(gradient_matches)} gradients in one file.",
            impact="Gradient buttons + backgrounds + icons + text is the defining look of unedited AI design.",
            explanation="Gradients work when used once, intentionally (a hero glow, a single accent). Flat brand colors everywhere else keep the UI calm and readable.",
            insight="One intentional gradient is a style; four is a template.",
            advice="Keep at most one intentional gradient; use flat brand colors elsewhere.",
        )

    color_families = re.findall(
        r"(?i)\b(?:bg|text|border|from|to|via)-(purple|violet|fuchsia|pink|rose|teal|cyan|sky|indigo|orange|amber|yellow|lime|emerald|green|blue|red)-\d{2,3}\b",
        content,
    )
    distinct_colors = {c.lower() for c in color_families}
    if len(distinct_colors) >= 5:
        color_positions = list(
            re.finditer(
                r"(?i)\b(?:bg|text|border|from|to|via)-(?:purple|violet|fuchsia|pink|rose|teal|cyan|sky|indigo|orange|amber|yellow|lime|emerald|green|blue|red)-\d{2,3}\b",
                content,
            )
        )
        _overuse_report(
            color_positions,
            rule_id="vibe-color-zoo",
            title="Too many accent colors",
            message=f"{len(distinct_colors)} different accent color families in one file.",
            impact="A rainbow of accents destroys hierarchy — users can't tell what's primary, what's status, what's decoration.",
            explanation="Professional palettes are small: 1 primary, 1 secondary, neutral grays, plus semantic colors for success/warning/error. Map each of these accents to one of those roles or drop it.",
            insight="Every color needs a job: primary, secondary, neutral, or semantic. No freelancers.",
            advice="Reduce to 1 primary + 1 secondary + grays + semantic status colors.",
        )

    # Heuristic: deeply nested code (spaghetti complexity)
    for line_number, line_text in enumerate(content.split("\n"), start=1):
        expanded = line_text.expandtabs(4)
        indent = len(expanded) - len(expanded.lstrip(" "))
        if indent >= 16 and expanded.strip():
            comment = "#" if language.lower() == "python" else "//"
            issues.append(
                CodeIssue(
                    id=str(uuid.uuid4()),
                    severity=Severity.warning,
                    title="Overwhelming complexity",
                    message="Code nested more than four levels deep.",
                    line=line_number,
                    column=0,
                    end_line=line_number,
                    end_column=len(line_text),
                    impact="Spaghetti code where each bug fix breaks two more things — a hallmark of unreviewed AI output.",
                    explanation="Deep nesting makes control flow nearly impossible to follow. Extract the inner blocks into named functions and flatten branches with early returns.",
                    learning_insight="If you need to scroll horizontally to read logic, the function is telling you it wants to be split up.",
                    suggested_fix="Extract nested blocks into named functions.",
                    fix_code=f"{line_text}  {comment} FIXME(codle): extract this block into a named function",
                    rule_id="vibe-spaghetti",
                )
            )
            break  # one report per file is enough

    return issues
