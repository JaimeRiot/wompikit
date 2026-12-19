---

title: Core Concepts
description: Architectural principles, money handling, and transaction lifecycle in WompiKit.
---

Understanding these core concepts will help you build resilient and fault-tolerant payment systems with Wompi El Salvador.

## 1. Money Handling: Integers vs. Floats

JavaScript uses IEEE 754 double-precision floating point numbers, which causes rounding discrepancies like `0.1 + 0.2 === 0.30000000000000004`.

WompiKit standardizes money handling with utility functions in `@wompikit/core`:

```typescript
import { toCents, toDecimal } from "@wompikit/core";

// Convert dollars to integer cents for storage or transport
const cents = toCents(19.99); // 1999

// Convert cents back to a safe decimal representation for display
const dollars = toDecimal(1999); // 19.99
```

:::caution
Always store transaction amounts as integer cents (`integer` or `bigint`) in your database. Keep in mind that the Wompi API receives amounts in dollars (`decimal`): convert with `toDecimal` right before sending.
:::

---

## 2. Retries and Write Correlation

In distributed payments, a network blip can leave the outcome of a charge in an uncertain state.

`@wompikit/core` transparently retries network errors and `429`/`5xx` responses with exponential backoff and jitter, up to 3 attempts:

- Attempt 1: ~500 ms
- Attempt 2: ~1,000 ms
- Attempt 3: ~2,000 ms

:::danger
**Wompi implements no server-side idempotency.** The SDK adds an `Idempotency-Key` header to mutating operations (`POST`, `PUT`, `DELETE`), but the API ignores it: a retry may create a second transaction. Use `idExterno` to correlate your order and confirm the outcome by querying the transaction or waiting for the webhook. See [Wompi SV API Limitations](/en/guides/limitations#4-no-server-side-idempotency).
:::

---

## 3. Token Concurrency: Single-Flight Mutex

Wompi's OAuth2 Bearer token expires hourly. When a burst of simultaneous payment requests arrives right as a token expires, naive clients send dozens of redundant authentication requests, quickly hitting `429 Too Many Requests` rate limits.

WompiKit solves this with an in-memory **Single-Flight Promise Mutex**:

1. The first expiring call initiates the renewal request.
2. Concurrent callers await the same in-flight Promise.
3. Once resolved, all callers proceed with the newly minted token.

---

## 4. Transaction Lifecycle

```
Customer starts payment
        │
        ▼
[Transaction request]
        │
        ├── Does it require 3D Secure (3DS)?
        │         │
        │         ├─ Yes ──► Redirect to urlCompletarPago3Ds
        │         └─ No  ──► Immediate processing
        │
        ▼
[Wompi response]
        │
        ├── ExitosaAprobada  ──► Webhook to your server
        ├── ExitosaDeclinada ──► Issuing bank declined the charge
        ├── Fallida          ──► Technical error; retry with idExterno
        └── Pendiente        ──► Query again or wait for the webhook
```

Remember that webhooks **only notify successful transactions**: for any other result you must query the transaction with `wompi.transactions.getById(idTransaccion)`.

---

## 5. Ethical Product Design (P7 Principle)

WompiKit adheres strictly to transparent, high-integrity interface design:

- No artificial countdown timers or false urgency.
- No hidden fees or forced opt-ins.
- Clear, real-time feedback on transaction states.
