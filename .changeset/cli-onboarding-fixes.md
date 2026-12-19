---

## "@wompikit/cli": minor

CLI onboarding fixes:

- `wompikit doctor` reads `.env` from the current directory (real environment variables take precedence), validates the credentials by requesting an OAuth token, and reports the setup as pending when they are missing or rejected.
- `wompikit test webhook` and `wompikit replay` read `WOMPI_WEBHOOK_SECRET` from the environment or `.env` and fail with a clear message when no secret is available, instead of silently signing with `test_secret_12345`. `wompikit listen` also reads the secret from `.env`.
- Removed the incomplete `wompikit init` command; project generation lives in `create-wompikit`.
