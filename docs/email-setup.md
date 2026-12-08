# Email Provider Setup

The RunClaim backend uses `services/api/app/services/email_service.py` for
all outbound transactional mail. In dev it prints a `[reset-link]` line to
stderr; in production it relays through SMTP.

## Environment Variables

| Var | Required | Default | What |
|---|---|---|---|
| `EMAIL_BACKEND` | yes for prod | `console` | `console` or `smtp` |
| `FRONTEND_BASE_URL` | for production reset links | `http://localhost:19006` | Base of the web build; used in the email body |
| `NATIVE_URL_SCHEME` | optional | `runclaim` | App's URL scheme; deep-link `<scheme>://reset?token=...` |
| `SMTP_HOST` | for `EMAIL_BACKEND=smtp` | — | mail server hostname |
| `SMTP_PORT` | optional | `587` | use `465` for implicit TLS, `587` for STARTTLS |
| `SMTP_USER` | for smtp | — | username / API key id |
| `SMTP_PASS` | for smtp | — | password / API key value |
| `SMTP_FROM` | optional | `SMTP_USER` | RFC 5322 sender address |
| `SMTP_FROM_NAME` | optional | `RunClaim` | display name shown by mail clients |

## Provider Cheat Sheet

All of the below offer free transactional tiers sufficient for an MVP and
support EU data residency. Pick one; the env vars are identical.

### Resend (recommended for EU starting point)

```
EMAIL_BACKEND=smtp
SMTP_HOST=smtp.resend.com
SMTP_PORT=465
SMTP_USER=resend
SMTP_PASS=re_xxx_your_api_key
SMTP_FROM=noreply@yourdomain.com
SMTP_FROM_NAME=RunClaim
```

- Free tier: 3 000 emails/month, 100/day.
- Domain verification via DNS records before they let mail through.
- EU region selectable when creating the API key (`fra1`).

### Brevo (formerly Sendinblue, EU-native)

```
EMAIL_BACKEND=smtp
SMTP_HOST=smtp-relay.brevo.com
SMTP_PORT=587
SMTP_USER=your-account@yourdomain.com
SMTP_PASS=xkeysib-your-smtp-key
SMTP_FROM=noreply@yourdomain.com
```

- Free tier: 300/day.
- Headquartered in France; default storage in EU.

### Postmark

```
EMAIL_BACKEND=smtp
SMTP_HOST=smtp.postmarkapp.com
SMTP_PORT=587
SMTP_USER=POSTMARK_API_TOKEN_HERE
SMTP_PASS=POSTMARK_API_TOKEN_HERE
SMTP_FROM=noreply@yourdomain.com
```

- 100 free emails/month then paid.
- Best deliverability in the segment.
- US-only data residency unless on Enterprise.

### Amazon SES

```
EMAIL_BACKEND=smtp
SMTP_HOST=email-smtp.eu-central-1.amazonaws.com
SMTP_PORT=587
SMTP_USER=AKIA...your_smtp_user
SMTP_PASS=your_smtp_password
SMTP_FROM=noreply@yourdomain.com
```

- Cheapest at volume; sandboxed until you request production access.
- Region `eu-central-1` keeps data in Frankfurt.

## DNS Records

Once a provider is chosen, set the SPF / DKIM / DMARC records they
specify on the sending domain. Without those, most providers either bounce
the message or queue it indefinitely. The first outbound email will tell
you whether DNS propagated.

## DSGVO Considerations

- Choose a provider that signs an Auftragsverarbeitungsvertrag (AVV / DPA).
- Prefer EU-region delivery (Resend `fra1`, Brevo, AWS `eu-central-1`).
- Add the provider to the privacy policy and `processing-records.md`
  under "Empfänger / Auftragsverarbeiter" once chosen.

## Smoke Test

```powershell
$env:EMAIL_BACKEND="smtp"
$env:SMTP_HOST="smtp.resend.com"
$env:SMTP_PORT="465"
$env:SMTP_USER="resend"
$env:SMTP_PASS="re_xxx"
$env:SMTP_FROM="noreply@yourdomain.com"
python -c "from services.api.app.services.email_service import send_reset_link; send_reset_link('your@inbox.com', 'smoke-test-token')"
```

Then check the inbox. If nothing arrives within 30 s, check the provider
dashboard for bounce events.
