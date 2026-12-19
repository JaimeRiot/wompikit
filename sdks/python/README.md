# wompikit (Python SDK)

Community Python SDK for the Wompi El Salvador REST API. Zero external dependencies (standard library only, Python 3.9+).

> **Not published on PyPI yet.** Until the first release lands, install it from this repository:
>
> ```bash
> pip install ./sdks/python
> ```

## Installation

```bash
pip install wompikit
```

## Quickstart

```python
from wompikit import WompiClient

client = WompiClient(
    app_id="your-app-id",
    api_key="your-api-key",
    secret_key="your-secret-key",
    region="sv"  # "sv" (El Salvador), "gt" (Guatemala), or "pa" (Panamá)
)

# Create a payment link
link = client.payment_links.create({
    "identificadorEnlaceComercio": "order-101",
    "monto": 25.00,
    "nombreProducto": "SaaS Pro Subscription",
    # NOTE: the canonical field is "permitirTarjetaCreditoDebido" (Debido, not Debito).
    # Wompi silently ignores unknown fields, so a typo here creates the link with
    # card payments disabled and no error.
    "formaPago": {"permitirTarjetaCreditoDebido": True}
})

print(f"Checkout URL: {link['urlEnlace']}")
```

`monto` is expressed in the region's currency unit (USD for `sv`/`pa`, GTQ for `gt`), **not** in cents.

## Configuration

| Option     | Default       | Description                                                                                                                            |
| ---------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `region`   | `"sv"`        | `sv`, `gt` or `pa`. Selects the API host and default currency.                                                                         |
| `base_url` | `None`        | Overrides **both** the REST API and the OAuth2 auth server (same semantics as the TypeScript SDK). Meant for proxies, mocks and tests. |
| `timeout`  | `60`          | Per-request timeout in seconds (matches the TS SDK's 60s).                                                                             |
| `audience` | `"wompi_api"` | OAuth2 `audience` sent to `/connect/token`.                                                                                            |

## Errors

All failures raise a `wompikit.WompiError` (or a subclass):

| Condition                                | Exception                                           |
| ---------------------------------------- | --------------------------------------------------- |
| HTTP 400                                 | `ValidationError`                                   |
| HTTP 401/403                             | `AuthenticationError`                               |
| Other HTTP errors                        | `WompiError` with `status_code` and `response_body` |
| DNS, connection refused, timeout         | `NetworkError`                                      |
| `2xx` with a body that is not valid JSON | `InvalidResponseError`                              |

```python
from wompikit.errors import InvalidResponseError, NetworkError, ValidationError, WompiError

try:
    link = client.payment_links.create(payload)
except ValidationError as exc:
    print("Wompi rejected the payload:", exc.status_code, exc.response_body)
except InvalidResponseError as exc:
    print("Wompi answered 2xx but the body was not JSON:", exc.status_code, exc.response_body)
except NetworkError as exc:
    print("Could not reach Wompi:", exc)
except WompiError as exc:
    print(f"Wompi error {exc.status_code}: {exc}")
```

`InvalidResponseError` and `NetworkError` are deliberately distinct: a malformed `2xx` body used to be reported as `"Network error during API request: Expecting value..."`, which pointed debugging at connectivity instead of at the response.

## Pagination

`payment_links.list()` and `transactions.list()` send Wompi's real query parameters, `PaginaActual` and `CantidadPorPagina`:

```python
page = client.payment_links.list(page=2, page_size=10)  # ?PaginaActual=2&CantidadPorPagina=10
```

## Idempotency

`POST`, `PUT`, `PATCH` and `DELETE` requests automatically carry an `Idempotency-Key` header with a generated UUID v4. Pass your own value when reconciling a retry:

```python
client.payment_links.create(payload, idempotency_key="order-101-attempt-2")
```

Wompi currently **ignores** `Idempotency-Key` server-side (the TS SDK documents the same limitation), so it is sent for gateway/proxy interoperability and SDK parity only. Do not rely on it to deduplicate writes.

## Webhook Verification

Wompi sends the hex HMAC-SHA256 of the **raw body** in the `wompi_hash` header, using your **API Secret** as the key. How you read that header depends on the runtime (verified 2026-09-28):

| Runtime                     | Access                                                                     |
| --------------------------- | -------------------------------------------------------------------------- |
| Flask / FastAPI / Starlette | `request.headers.get("wompi_hash")`                                        |
| Django >= 2.2               | `request.headers.get("wompi_hash")` (or `request.META["HTTP_WOMPI_HASH"]`) |
| Raw WSGI                    | `environ["HTTP_WOMPI_HASH"]`                                               |
| Raw ASGI                    | `dict(request.scope["headers"])[b"wompi_hash"]`                            |

```python
from wompikit import verify_webhook

# In your FastAPI, Django, or Flask handler:
event = verify_webhook(
    payload=request.body,          # raw bytes, not a parsed dict
    signature=request.headers.get("wompi_hash"),
    secret="your-secret-key"
)

if event["Evento"] == "TransaccionExitosa":
    print("Payment approved:", event["IdTransaccion"])
```

The comparison uses `hmac.compare_digest` (constant-time), and the webhook `Monto` is in USD, not cents.

## Coverage (partial parity with the TypeScript SDK)

Implemented:

- OAuth2 client-credentials token with in-memory caching and 60s early renewal
- `payment_links.create` / `get` / `list` (`/EnlacePago`)
- `transactions.create` / `get` / `list` (`/TransaccionCompra`)
- Webhook signature verification

**Not implemented** (use `@wompikit/core` from TypeScript or the REST API directly):

- Card tokenization (`/Tokenizacion`) and recurring payment links (`/EnlacePagoRecurrente`)
- 3DS transactions, tokenized charges and VISA Direct
- QR, Bitcoin, QuickPay, MPOS, receipts, statistics, account/business endpoints
- Automatic retries with backoff (only the TS SDK has them) and client-side schema validation
  (the TS SDK validates with zod; this SDK forwards the payload as-is, which is why a
  misspelled field like `permitirTarjetaCreditoDebito` is silently ignored by Wompi)

## Development

The suite uses only the standard library (`unittest` + a local `http.server` stub); no external network access is required.

```bash
cd sdks/python
python3 -m unittest discover -s tests -v

# Same suite on a clean Python 3.12
docker run --rm -v "$PWD":/app -w /app python:3.12-slim python -m unittest discover -s tests
```
