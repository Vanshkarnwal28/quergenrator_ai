"""Optional SMTP email helper for password reset links (zero extra dependencies)."""
from __future__ import annotations

import logging
import smtplib
from email.message import EmailMessage

from app.core.config import get_settings

logger = logging.getLogger(__name__)


def is_smtp_configured() -> bool:
    s = get_settings()
    return bool(s.SMTP_HOST.strip() and s.SMTP_USER.strip() and s.SMTP_PASSWORD.strip())


def send_password_reset_email(to_email: str, raw_token: str) -> bool:
    s = get_settings()
    if not is_smtp_configured():
        return False

    reset_url = f"{s.FRONTEND_URL.rstrip('/')}/forgot-password?token={raw_token}"
    msg = EmailMessage()
    msg["Subject"] = "GraphQuery AI — Password Reset Request"
    msg["From"] = s.SMTP_FROM
    msg["To"] = to_email
    msg.set_content(
        f"You requested a password reset for your GraphQuery AI account.\n\n"
        f"Reset token (valid 30 minutes): {raw_token}\n"
        f"Or open: {reset_url}\n\n"
        f"If you did not request this, you can safely ignore this email."
    )
    try:
        with smtplib.SMTP(s.SMTP_HOST, s.SMTP_PORT, timeout=10) as server:
            if s.SMTP_USE_TLS:
                server.starttls()
            server.login(s.SMTP_USER, s.SMTP_PASSWORD)
            server.send_message(msg)
        return True
    except Exception as exc:
        logger.warning("Failed to send password reset email: %s", exc)
        return False
