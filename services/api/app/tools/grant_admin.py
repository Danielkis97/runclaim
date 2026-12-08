"""Promote a user to admin via the CLI.

Usage:
    python -m app.tools.grant_admin --email you@example.com
    python -m app.tools.grant_admin --username someuser --revoke
"""

from __future__ import annotations

import argparse
import sys

from app.db.models import User
from app.db.session import SessionLocal


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--email", help="User email")
    parser.add_argument("--username", help="User username (alt to --email)")
    parser.add_argument("--revoke", action="store_true", help="Remove admin instead of granting")
    args = parser.parse_args()
    if not args.email and not args.username:
        parser.error("--email or --username required")

    with SessionLocal() as db:
        query = db.query(User)
        if args.email:
            query = query.filter(User.email == args.email)
        else:
            query = query.filter(User.username == args.username)
        user = query.first()
        if user is None:
            print(f"User not found", file=sys.stderr)
            return 1
        user.is_admin = not args.revoke
        db.commit()
        action = "revoked from" if args.revoke else "granted to"
        print(f"Admin {action} {user.username} <{user.email}> (id={user.id})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
