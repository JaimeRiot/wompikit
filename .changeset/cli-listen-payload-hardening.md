---

## "@wompikit/cli": patch

`wompikit listen` hardening (audit findings: listener crash + LAN bind):

- **No more crashes on incomplete payloads.** The payload is structurally validated before it is formatted or parsed: `Monto` is optional but must be a finite number in USD when present, and the required string fields (`IdTransaccion`, `ResultadoTransaccion`, `ModuloUtilizado`, `FechaTransaccion`) are checked. Invalid payloads now get `400 Invalid webhook payload` (with the list of issues) instead of an uncaught `TypeError` that killed the process. The whole handler is wrapped in a last-resort `try/catch` that always answers the request.
- **Loopback bind.** The server now listens on `127.0.0.1` instead of every interface, so the dev listener (which has no authentication when no secret is configured) is no longer reachable from the LAN.
- **1 MiB body limit.** Oversized bodies are rejected with `413 Payload Too Large` and the buffered chunks are released; the limit is configurable through the new optional `maxBodyBytes` option.
- Simulated payloads from `wompikit test webhook` and `wompikit replay` now use USD amounts (`39.99`, `50.0`) instead of cent-like values (`3999`, `5000`), matching the real Wompi webhook convention and the documented `Monto` unit.
