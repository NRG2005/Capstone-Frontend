"""Tavily web-search keys with automatic failover (shared by the chatbot and the assignment generator).

Reads every key it can find, in this order: TAVILY_API_KEY, TAVILY_API_KEY1..N, TAVILY_API_KEY_1..N.
A key that reports its usage limit / rate limit / invalid key is parked (an hour for quota, a day for an
invalid key) and the next key is used; parked keys come back automatically.
"""
from __future__ import annotations

import os
import threading
import time

from . import settings  # noqa: F401  (loads .env)

_lock = threading.Lock()
_parked_until: dict[str, float] = {}

QUOTA_PARK_SEC = 3600
INVALID_PARK_SEC = 86400


def all_keys() -> list[str]:
    names = ["TAVILY_API_KEY"] + [f"TAVILY_API_KEY{i}" for i in range(1, 11)] + [f"TAVILY_API_KEY_{i}" for i in range(1, 11)]
    seen: list[str] = []
    for n in names:
        v = (os.getenv(n) or "").strip()
        if v and v not in seen:
            seen.append(v)
    return seen


def usable_keys() -> list[str]:
    now = time.time()
    with _lock:
        return [k for k in all_keys() if _parked_until.get(k, 0) <= now]


def available() -> bool:
    return bool(all_keys())


def classify_error(message: str) -> str | None:
    """'quota' | 'invalid' for errors that mean *this key* is unusable, else None."""
    m = (message or "").lower()
    if any(x in m for x in ("432", "433", "usage limit", "exceeds your plan", "429", "rate limit", "too many requests", "quota")):
        return "quota"
    if any(x in m for x in ("401", "403", "unauthorized", "invalid api key", "forbidden")):
        return "invalid"
    return None


def park(key: str, reason: str) -> None:
    with _lock:
        _parked_until[key] = time.time() + (INVALID_PARK_SEC if reason == "invalid" else QUOTA_PARK_SEC)


def status() -> dict:
    now = time.time()
    keys = all_keys()
    return {"configured": len(keys), "usable": len(usable_keys()),
            "keys": [{"suffix": k[-4:], "parked_for_sec": max(0, int(_parked_until.get(k, 0) - now))} for k in keys]}
