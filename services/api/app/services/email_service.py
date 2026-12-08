"""Outbound email helper. In dev we print the message to stderr instead of
hitting an SMTP relay so the developer can copy the reset link out of the
backend log. Production should set EMAIL_BACKEND=smtp + SMTP_* vars.

The console backend deliberately formats the output so that grep'ing the
log for ``[reset-link]`` returns the URL on a single line."""

from __future__ import annotations

import os
import smtplib
import sys
from email.mime.text import MIMEText


def _frontend_base_url() -> str:
    return os.getenv("FRONTEND_BASE_URL", "http://localhost:19006")


def _native_scheme() -> str:
    return os.getenv("NATIVE_URL_SCHEME", "runclaim")


def _backend() -> str:
    return os.getenv("EMAIL_BACKEND", "console").lower()


def send_reset_link(email: str, token: str) -> None:
    """Send (or log) a password reset link. Best-effort — exceptions are
    swallowed so a misconfigured SMTP relay does not leak via 5xx during the
    forgot-password request (which should always respond 202)."""
    web_url = f"{_frontend_base_url()}/reset?token={token}"
    native_url = f"{_native_scheme()}://reset?token={token}"
    subject = "RunClaim password reset"
    body = (
        f"Hi,\n\n"
        f"Use one of the links below to set a new password. They are valid for\n"
        f"1 hour and can only be used once.\n\n"
        f"On your phone (RunClaim app):\n  {native_url}\n\n"
        f"On a computer (browser):\n  {web_url}\n\n"
        f"If you did not request this, you can safely ignore this message.\n"
    )
    reset_url = web_url

    _dispatch("[reset-link]", email, subject, body, reset_url)


def send_deletion_link(email: str, token: str) -> None:
    """Send (or log) an account-deletion confirmation link. Same delivery
    semantics as send_reset_link — best-effort, console fallback when SMTP
    is unconfigured."""
    web_url = f"{_frontend_base_url()}/delete?token={token}"
    native_url = f"{_native_scheme()}://delete?token={token}"
    subject = "Confirm RunClaim account deletion"
    body = (
        "Hi,\n\n"
        "We received a request to delete your RunClaim account. This action\n"
        "is irreversible and removes your activities, captures, points, and\n"
        "privacy zones. The link below is valid for 1 hour and can only be\n"
        "used once.\n\n"
        f"On your phone (RunClaim app):\n  {native_url}\n\n"
        f"On a computer (browser):\n  {web_url}\n\n"
        "If you did NOT request deletion, ignore this email and consider\n"
        "changing your password as a precaution.\n"
    )
    _dispatch("[deletion-link]", email, subject, body, web_url)


def _dispatch(tag: str, email: str, subject: str, body: str, fallback_url: str) -> None:
    backend = _backend()
    if backend == "smtp":
        try:
            _send_via_smtp(email, subject, body)
        except Exception as exc:
            print(f"[email_service] SMTP failed: {exc}", file=sys.stderr)
            print(f"{tag} {email} -> {fallback_url}", file=sys.stderr)
    else:
        print(f"{tag} {email} -> {fallback_url}", file=sys.stderr)


def _send_via_smtp(to: str, subject: str, body: str) -> None:
    host = os.environ["SMTP_HOST"]
    port = int(os.getenv("SMTP_PORT", "587"))
    user = os.environ["SMTP_USER"]
    password = os.environ["SMTP_PASS"]
    sender_email = os.getenv("SMTP_FROM", user)
    sender_name = os.getenv("SMTP_FROM_NAME", "RunClaim")
    msg = MIMEText(body, _charset="utf-8")
    msg["Subject"] = subject
    msg["From"] = f"{sender_name} <{sender_email}>"
    msg["To"] = to
    # Port 465 is implicit TLS, 587 is STARTTLS — pick the right ctor.
    if port == 465:
        smtp_cls = smtplib.SMTP_SSL
    else:
        smtp_cls = smtplib.SMTP
    with smtp_cls(host, port) as server:
        if port != 465:
            server.starttls()
        server.login(user, password)
        server.sendmail(sender_email, [to], msg.as_string())
