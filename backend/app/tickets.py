"""One-time tickets: how the desktop app opens an account without a password.

desktop.py puts a ticket into the address it opens in the browser, and the web
app trades it for a session (`POST /api/auth/ticket`). A ticket is signed with
the key that signs the sessions, which only a reader of the data directory
has. So it lets nobody in who could not take the data itself, and other users
of the same computer, who can reach the address too, stay out.

On its way a ticket is part of the browser's command line, which those other
users may be able to see: that is why it works once, and not for long.
"""

from __future__ import annotations

import secrets
import threading
import time

import jwt

from .config import Settings
from .models import User

LIFETIME_SECONDS = 600
#: Keeps tickets and session tokens apart: neither passes for the other.
AUDIENCE = "ticket"

#: The tickets this process has taken, with the time they expire anyway.
_used: dict[str, float] = {}
_lock = threading.Lock()


def create_ticket(user: User, settings: Settings) -> str:
    claims = {
        "aud": AUDIENCE,
        "sub": str(user.id),
        "jti": secrets.token_urlsafe(12),
        "exp": int(time.time()) + LIFETIME_SECONDS,
    }
    return jwt.encode(claims, settings.signing_key, algorithm=settings.jwt_algorithm)


def redeem_ticket(ticket: str, settings: Settings) -> int | None:
    """The id of the account a ticket opens; None if it is not a good one,
    or not any more."""
    try:
        claims = jwt.decode(
            ticket,
            settings.signing_key,
            algorithms=[settings.jwt_algorithm],
            audience=AUDIENCE,
            options={"require": ["sub", "jti", "exp"]},
        )
    except jwt.InvalidTokenError:
        return None
    now = time.time()
    with _lock:
        for old in [jti for jti, expires in _used.items() if expires < now]:
            del _used[old]
        if claims["jti"] in _used:
            return None
        _used[claims["jti"]] = claims["exp"]
    return int(claims["sub"])
