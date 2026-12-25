"""Accounts from the command line, for whoever runs the instance.

    centriminds users list
    centriminds users add bob@example.com --name Bob  # prints a password
    centriminds users password bob@example.com        # prints a new one
    centriminds users disable bob@example.com         # and `enable`

There is no administrator in the web app and no email to reset a password
with: access to the command line is what makes an administrator. Passwords
are generated and printed once, so none lands in the shell history; their
owner changes them in Settings.
"""

from __future__ import annotations

import argparse
import secrets
import sys

from pydantic import EmailStr, TypeAdapter, ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from .auth import end_sessions, get_user_by_email, hash_password
from .db import open_session, run_migrations
from .models import User


class UserError(RuntimeError):
    """The command cannot run as asked (no such account, …)."""


def _require(session: Session, email: str) -> User:
    user = get_user_by_email(session, email)
    if user is None:
        raise UserError(f"no account for {email}")
    return user


def add(session: Session, email: str, name: str = "") -> str:
    """Create an account and return its password."""
    try:
        email = TypeAdapter(EmailStr).validate_python(email).lower()
    except ValidationError as exc:
        raise UserError(f"{email!r} is not an email address") from exc
    if get_user_by_email(session, email) is not None:
        raise UserError(f"{email} already has an account")
    password = secrets.token_urlsafe(12)
    session.add(User(email=email, name=name.strip(), password_hash=hash_password(password)))
    session.commit()
    return password


def new_password(session: Session, email: str) -> str:
    """Give an account a new password, end its sessions, return the password."""
    user = _require(session, email)
    password = secrets.token_urlsafe(12)
    user.password_hash = hash_password(password)
    end_sessions(session, user)
    session.commit()
    return password


def set_active(session: Session, email: str, active: bool) -> None:
    """Let an account sign in, or not: a disabled one is refused at once,
    and its data stays."""
    _require(session, email).is_active = active
    session.commit()


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="centriminds users", description="Accounts of this instance."
    )
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("list", help="every account")
    for command, text in {
        "add": "create an account and print its password",
        "password": "give an account a new password and print it",
        "disable": "refuse an account; its data stays",
        "enable": "let a disabled account sign in again",
    }.items():
        cmd = sub.add_parser(command, help=text)
        cmd.add_argument("email")
        if command == "add":
            cmd.add_argument("--name", default="")
    args = parser.parse_args(argv)

    run_migrations()
    try:
        with open_session() as session:
            match args.command:
                case "list":
                    for user in session.scalars(select(User).order_by(User.id)):
                        state = "" if user.is_active else "  (disabled)"
                        print(f"{user.email}  {user.name}{state}")
                case "add":
                    print(add(session, args.email, args.name))
                case "password":
                    print(new_password(session, args.email))
                case "disable" | "enable":
                    set_active(session, args.email, args.command == "enable")
    except UserError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1
    return 0
