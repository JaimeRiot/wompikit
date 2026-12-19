---
"@wompikit/types": minor
---

Add the `transaction.failed` variant to `ParsedWebhookEvent` so terminal failures such as Wompi's `Fallida` result have a dedicated event type instead of being reported as `transaction.pending`. (Minor bump: additive union member; exhaustive `switch` statements over `ParsedWebhookEvent["type"]` must handle it.)
