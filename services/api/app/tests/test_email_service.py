from __future__ import annotations

import os
from unittest import mock

import pytest

from app.services import email_service


@pytest.fixture(autouse=True)
def restore_env():
    keys = ["EMAIL_BACKEND", "FRONTEND_BASE_URL", "NATIVE_URL_SCHEME", "SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "SMTP_FROM", "SMTP_FROM_NAME"]
    snapshot = {k: os.environ.get(k) for k in keys}
    yield
    for k, v in snapshot.items():
        if v is None:
            os.environ.pop(k, None)
        else:
            os.environ[k] = v


def test_console_backend_prints_reset_link_to_stderr(capsys):
    os.environ["EMAIL_BACKEND"] = "console"
    os.environ["FRONTEND_BASE_URL"] = "https://app.example.com"
    email_service.send_reset_link("user@example.com", "tok-123")
    captured = capsys.readouterr()
    assert "[reset-link] user@example.com" in captured.err
    assert "https://app.example.com/reset?token=tok-123" in captured.err


def test_console_backend_is_default_without_env():
    os.environ.pop("EMAIL_BACKEND", None)
    assert email_service._backend() == "console"


def test_smtp_backend_calls_smtplib_with_starttls(capsys):
    os.environ["EMAIL_BACKEND"] = "smtp"
    os.environ["SMTP_HOST"] = "smtp.example.com"
    os.environ["SMTP_PORT"] = "587"
    os.environ["SMTP_USER"] = "noreply@example.com"
    os.environ["SMTP_PASS"] = "secret"
    os.environ["SMTP_FROM_NAME"] = "RunClaim"
    with mock.patch.object(email_service.smtplib, "SMTP", autospec=True) as smtp_mock:
        instance = smtp_mock.return_value.__enter__.return_value
        email_service.send_reset_link("alice@example.com", "tok-abc")
    smtp_mock.assert_called_once_with("smtp.example.com", 587)
    instance.starttls.assert_called_once_with()
    instance.login.assert_called_once_with("noreply@example.com", "secret")
    sender, recipients, payload = instance.sendmail.call_args.args
    assert sender == "noreply@example.com"
    assert recipients == ["alice@example.com"]
    assert "From: RunClaim <noreply@example.com>" in payload
    assert "Subject: RunClaim password reset" in payload


def test_smtp_failure_falls_back_to_console(capsys):
    os.environ["EMAIL_BACKEND"] = "smtp"
    os.environ["SMTP_HOST"] = "smtp.example.com"
    os.environ["SMTP_PORT"] = "587"
    os.environ["SMTP_USER"] = "noreply@example.com"
    os.environ["SMTP_PASS"] = "secret"
    with mock.patch.object(email_service.smtplib, "SMTP", side_effect=ConnectionError("dns")):
        email_service.send_reset_link("bob@example.com", "tok-xyz")
    captured = capsys.readouterr()
    assert "[email_service] SMTP failed" in captured.err
    assert "[reset-link] bob@example.com" in captured.err


def test_smtp_port_465_uses_implicit_ssl():
    os.environ["EMAIL_BACKEND"] = "smtp"
    os.environ["SMTP_HOST"] = "smtp.example.com"
    os.environ["SMTP_PORT"] = "465"
    os.environ["SMTP_USER"] = "noreply@example.com"
    os.environ["SMTP_PASS"] = "secret"
    with mock.patch.object(email_service.smtplib, "SMTP_SSL", autospec=True) as ssl_mock, \
         mock.patch.object(email_service.smtplib, "SMTP", autospec=True) as starttls_mock:
        instance = ssl_mock.return_value.__enter__.return_value
        email_service.send_reset_link("c@example.com", "tok")
    ssl_mock.assert_called_once_with("smtp.example.com", 465)
    starttls_mock.assert_not_called()
    instance.starttls.assert_not_called()


def test_native_scheme_can_be_overridden(capsys):
    os.environ["EMAIL_BACKEND"] = "console"
    os.environ["NATIVE_URL_SCHEME"] = "runclaim-prod"
    email_service.send_reset_link("scheme@example.com", "tok-scheme")
    # The console fallback only prints the web URL by design, but the body
    # builder still has to know the native scheme so the SMTP path includes
    # it. We exercise the helper directly here.
    assert email_service._native_scheme() == "runclaim-prod"
