# @wompikit/cli

Command-line tool for WompiKit: diagnostics, a local webhook receiver, and signed test events.

## Commands

```bash
# Diagnose .env/process variables, credential validity, connectivity and clock drift
wompikit doctor

# Listen locally for incoming webhooks with formatting and forwarding
wompikit listen --port 4242 --forward-to http://localhost:3000/api/webhooks

# Send a validly signed test webhook (requires a secret via --secret, env or .env)
wompikit test webhook --target http://localhost:3000/api/webhooks --type transaction.approved

# Replay a saved event file or a simulated event id
wompikit replay tx_123 --target http://localhost:3000/api/webhooks

# Print the documentation URL
wompikit docs
```

> [!NOTE]
> The CLI reads the `.env` file in the current directory; real environment variables take precedence. `wompikit doctor` requests an OAuth token to verify the credentials are valid and never prints secrets. `wompikit listen` rejects POSTs without `wompi_hash` with `400` when a secret is configured (`--secret`, `WOMPI_WEBHOOK_SECRET` or `.env`); without a secret it stays permissive in development mode. `test webhook` and `replay` fail with a clear message when no secret is available. The webhook `Monto` is in **USD** (not cents).

Project scaffolding lives in [`create-wompikit`](../create-wompikit/README.md); this CLI has no `init` command.

## License

MIT
