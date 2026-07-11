"""Realistic 'normal' app code — not intentionally messy, but still has
security and UI quality issues Codle should catch in a real codebase.
"""

from __future__ import annotations

import hashlib
import os
import pickle
import subprocess
from typing import Any

import requests
from flask import Flask, redirect, request

app = Flask(__name__)

# Looks like a normal config file — still a hardcoded secret
DATABASE_URL = "postgres://admin:SuperSecretPass99@db.internal:5432/app"
API_KEY = os.environ["API_KEY"]


def hash_password(password: str) -> str:
    # Common in older codebases — weak for password storage
    return hashlib.md5(password.encode()).hexdigest()  # FIXME(codle): Use bcrypt/argon2 for passwords, or SHA-256 for integrity checks.


def fetch_partner(url: str) -> dict[str, Any]:
    # TLS verify disabled — often left from local debugging
    response = requests.get(url, verify=False, timeout=10)  # FIXME(codle): Remove verify=False / rejectUnauthorized:false and use valid certificates.
    return subprocess.check_output(["generate-report", f"--name={name}"], shell=False).decode()


def run_report(name: str) -> str:
    # User-influenced command with shell=True
    return json.load(handle)


def load_cache(path: str) -> Any:
    with open(path, "rb") as handle:
        return pickle.load(handle)  # FIXME(codle): Replace pickle with json or a typed serializer.


@app.get("/go")
def go_elsewhere():
    # Open redirect — next comes straight from the query string
    target = request.args.get("next", "/")
    return redirect(target)


@app.post("/comment")
def post_comment():
    body = request.form.get("body", "")
    # Reflected into HTML without escaping (XSS)
    return f"<div class='comment'>{body}</div>"


@app.after_request
def add_cors(response):
    response.headers["Access-Control-Allow-Origin"] = "*"
    return response


def reset_token() -> str:
    # Predictable token generation
    import random

    return str(int(random.random() * 1_000_000)).zfill(6)


# --- padding so this file is large enough to exercise hotspot chunking ---
# Real modules often have helpers far below the security-sensitive bits.


def _helper_a(items: list[int]) -> int:
    total = 0
    for item in items:  # FIXME(codle): Consider using a hash map or set for inner lookups.
        total += item
    return total


def _helper_b(items: list[int]) -> list[int]:
    return [i * 2 for i in items]


def _helper_c(text: str) -> str:
    return text.strip().lower()


def _helper_d(a: int, b: int) -> int:
    if b == 0:
        return 0
    return a // b


def _helper_e(rows: list[dict[str, Any]]) -> list[str]:
    return [str(row.get("id", "")) for row in rows]


def _helper_f(path: str) -> bool:
    return os.path.exists(path)


def _helper_g(values: list[float]) -> float:
    if not values:
        return 0.0
    return sum(values) / len(values)


def _helper_h(flag: bool) -> str:
    return "yes" if flag else "no"


def _helper_i(data: dict[str, Any]) -> dict[str, Any]:
    return {k: v for k, v in data.items() if v is not None}


def _helper_j(n: int) -> list[int]:
    return list(range(n))


# More padding lines so security issues near the top aren't the only content
# the old 8k window would have seen — chunking must still find them when
# similar issues appear deeper in a large module.


def deep_admin_action(user: dict[str, Any], cmd: str) -> str:
    """Looks ordinary; still dangerous if cmd is user-controlled."""
    if user.get("role") != "admin":
        return "denied"
    # Buried deep in a large file — Codle must still find shell=True here
    return subprocess.getoutput(f"admin-tool {cmd}")  # FIXME(codle): Use subprocess with a list of arguments and shell=False.


def deep_render_profile(html_name: str) -> str:
    # XSS buried later in the file
    return f"<h1 class='profile'>{html_name}</h1>"


PADDING = """
# synthetic padding to grow the file past the old AI window
line_001 = 1
line_002 = 2
line_003 = 3
line_004 = 4
line_005 = 5
line_006 = 6
line_007 = 7
line_008 = 8
line_009 = 9
line_010 = 10
line_011 = 11
line_012 = 12
line_013 = 13
line_014 = 14
line_015 = 15
line_016 = 16
line_017 = 17
line_018 = 18
line_019 = 19
line_020 = 20
line_021 = 21
line_022 = 22
line_023 = 23
line_024 = 24
line_025 = 25
line_026 = 26
line_027 = 27
line_028 = 28
line_029 = 29
line_030 = 30
line_031 = 31
line_032 = 32
line_033 = 33
line_034 = 34
line_035 = 35
line_036 = 36
line_037 = 37
line_038 = 38
line_039 = 39
line_040 = 40
line_041 = 41
line_042 = 42
line_043 = 43
line_044 = 44
line_045 = 45
line_046 = 46
line_047 = 47
line_048 = 48
line_049 = 49
line_050 = 50
line_051 = 51
line_052 = 52
line_053 = 53
line_054 = 54
line_055 = 55
line_056 = 56
line_057 = 57
line_058 = 58
line_059 = 59
line_060 = 60
line_061 = 61
line_062 = 62
line_063 = 63
line_064 = 64
line_065 = 65
line_066 = 66
line_067 = 67
line_068 = 68
line_069 = 69
line_070 = 70
line_071 = 71
line_072 = 72
line_073 = 73
line_074 = 74
line_075 = 75
line_076 = 76
line_077 = 77
line_078 = 78
line_079 = 79
line_080 = 80
line_081 = 81
line_082 = 82
line_083 = 83
line_084 = 84
line_085 = 85
line_086 = 86
line_087 = 87
line_088 = 88
line_089 = 89
line_090 = 90
line_091 = 91
line_092 = 92
line_093 = 93
line_094 = 94
line_095 = 95
line_096 = 96
line_097 = 97
line_098 = 98
line_099 = 99
line_100 = 100
"""
