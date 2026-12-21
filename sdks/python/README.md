# wompikit — Python SDK

Community Python SDK for Wompi El Salvador. Requires Python 3.9+ and has no external dependencies.

> **Not on PyPI yet.** Install it from this repository instead of running `pip install wompikit`.

## Install

```bash
pip install ./sdks/python
```

## First payment link

```python
from wompikit import WompiClient

client = WompiClient(
    app_id="your-app-id",
    api_key="your-api-key",
    secret_key="your-secret-key",
    region="sv",
)

link = client.payment_links.create({
    "identificadorEnlaceComercio": "order-101",
    "monto": 25.00,
    "nombreProducto": "Monthly subscription",
    "formaPago": {"permitirTarjetaCreditoDebido": True},
})

print(link["urlEnlace"])
```

`monto` is in USD, not cents. `region` defaults to `sv`. Use the exact field name `permitirTarjetaCreditoDebido`: Wompi silently ignores misspelled fields, so a typo can disable card payments without an error.

## What it can do

- Create, read and list payment links and transactions.
- Verify webhook signatures.
- Reuse an OAuth token with early renewal.

## What it cannot do

- Card tokenization, 3D Secure, recurring payment links, QR, Bitcoin, QuickPay or MPOS.
- Automatic retries or payload validation. Wompi receives the payload as-is.

For those features use `@wompikit/core` from TypeScript or the Wompi REST API directly.

## Errors

| Error                 | Exception                                           |
| --------------------- | --------------------------------------------------- |
| 400                   | `ValidationError`                                   |
| 401 / 403             | `AuthenticationError`                               |
| Other HTTP errors     | `WompiError` with `status_code` and `response_body` |
| Connection or timeout | `NetworkError`                                      |
| 2xx with invalid JSON | `InvalidResponseError`                              |

```python
from wompikit.errors import NetworkError, ValidationError, WompiError

try:
    link = client.payment_links.create(payload)
except ValidationError as exc:
    print("Wompi rejected the payload:", exc.status_code, exc.response_body)
except NetworkError as exc:
    print("Could not reach Wompi:", exc)
except WompiError as exc:
    print(f"Wompi error {exc.status_code}: {exc}")
```

## Pages

```python
page = client.payment_links.list(page=2, page_size=10)
```

## Webhooks

Wompi sends the HMAC-SHA256 of the **raw body** in the `wompi_hash` header, using your API secret as the key. Read the header from your framework's request object: `request.headers.get("wompi_hash")` in Flask, FastAPI or Django.

```python
from wompikit import verify_webhook

event = verify_webhook(
    payload=request.body,  # raw bytes, not a parsed dict
    signature=request.headers.get("wompi_hash"),
    secret="your-secret-key",
)

if event["Evento"] == "TransaccionExitosa":
    print("Payment approved:", event["IdTransaccion"])
```

The comparison is constant-time. The webhook `Monto` is in USD, not cents.

## Safe retries

Write requests carry an `Idempotency-Key`, but Wompi currently ignores it. Check whether a payment link or transaction already exists before retrying.

## Tests

```bash
cd sdks/python
python3 -m unittest discover -s tests -v

docker run --rm -v "$PWD":/app -w /app python:3.12-slim python -m unittest discover -s tests
```
