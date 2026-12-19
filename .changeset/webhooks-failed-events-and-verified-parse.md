---

## "@wompikit/webhooks": minor

Webhook parsing and validation fixes:

- **`Fallida` is no longer reported as `pending`.** `parseWebhook()` now maps `Fallida` — and any other non-standard result that is neither approved, declined nor pending — to the new `transaction.failed` event. `Pendiente` keeps its own `transaction.pending` type. (Minor bump: this adds a new variant to the public `ParsedWebhookEvent` union, which exhaustive `switch` statements must now handle.)
- **No fabricated timestamps.** When `FechaTransaccion` is missing or not a valid date, `parseWebhook()` throws a typed `WebhookError` (`WEBHOOK_MALFORMED`) instead of silently using `new Date()`, which defeated the anti-replay window downstream.
- **`WebhookValidator.parseEvent()` can no longer parse unverified input.** It now requires either the `signature` as a second argument (verify + parse in one step) or a previous successful `verify(payload, signature)` call for the exact same payload; otherwise it throws `WebhookError` (`WEBHOOK_INVALID_SIGNATURE`). The change is source-compatible with the existing `verify()` → `parseEvent()` flow.
