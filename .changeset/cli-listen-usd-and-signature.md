---
"@wompikit/cli": patch
---

`wompikit listen`: display the webhook `Monto` in USD instead of dividing it by 100 (a real `2.5` payment showed as `$0.03`), and reject POSTs that omit the `wompi_hash` header with `400 Missing wompi_hash signature` when a secret is configured. Without a secret, the listener keeps accepting payloads unverified in development mode, now with an explicit warning.
