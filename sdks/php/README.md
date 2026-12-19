# wompikit (PHP SDK)

Community PHP SDK for the Wompi El Salvador REST API. Compatible with PHP 8.1+ and modern frameworks (Laravel, Symfony, WordPress).

> **Not published on Packagist yet.** Until the first release lands, add `sdks/php` as a
> [path repository](https://getcomposer.org/doc/05-repositories.md#path) (or copy the directory
> into your project) instead of running `composer require wompikit/wompikit`.

## Installation

```bash
composer require wompikit/wompikit
```

## Quickstart

```php
use WompiKit\WompiClient;

$client = new WompiClient(
    appId: "your-app-id",
    apiKey: "your-api-key",
    secretKey: "your-secret-key",
    region: "sv" // "sv" (El Salvador), "gt" (Guatemala), or "pa" (Panamá)
);

// Create an order payment link
$link = $client->createPaymentLink([
    "identificadorEnlaceComercio" => "order-101",
    "monto" => 25.00,
    "nombreProducto" => "SaaS Monthly Subscription",
    // NOTE: the canonical field is "permitirTarjetaCreditoDebido" (Debido, not Debito).
    // Wompi silently ignores unknown fields, so a typo here creates the link with
    // card payments disabled and no error.
    "formaPago" => ["permitirTarjetaCreditoDebido" => true],
]);

echo "Checkout URL: " . $link["urlEnlace"];
```

`monto` is expressed in the region's currency unit (USD for `sv`/`pa`, GTQ for `gt`), **not** in cents.

## Configuration

| Option     | Default       | Description                                                                                                                                                          |
| ---------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `region`   | `"sv"`        | `sv`, `gt` or `pa`. Selects the API host and default currency.                                                                                                       |
| `baseUrl`  | `null`        | Overrides **both** the REST API and the OAuth2 auth server (same semantics as the TypeScript SDK). Meant for proxies, mocks and tests; use `https://` in production. |
| `audience` | `"wompi_api"` | OAuth2 `audience` sent to `/connect/token`.                                                                                                                          |
| `timeout`  | `60.0`        | Per-request timeout in seconds (matches the TS SDK's 60s).                                                                                                           |

## Errors

Every failure raises a `WompiKit\Exceptions\WompiException`. The HTTP status is mapped to a typed subclass, so you can catch precisely what you can handle:

| Status       | Exception                                                                                   |
| ------------ | ------------------------------------------------------------------------------------------- |
| 400          | `ValidationException`                                                                       |
| 401          | `AuthenticationException` (also used when `/connect/token` answers 400 for bad credentials) |
| 403          | `AuthorizationException`                                                                    |
| 404          | `NotFoundException`                                                                         |
| 409          | `ConflictException`                                                                         |
| 429          | `RateLimitException`                                                                        |
| 5xx          | `ServerException`                                                                           |
| other >= 300 | `WompiException`                                                                            |

Transport failures (DNS, connection refused, timeout) raise `NetworkException`, and a `2xx` whose body is not valid JSON raises `InvalidResponseException` — never a fake success and never a misleading network error.

```php
use WompiKit\Exceptions\NotFoundException;
use WompiKit\Exceptions\ValidationException;
use WompiKit\Exceptions\WompiException;

try {
    $link = $client->createPaymentLink($payload);
} catch (ValidationException $e) {
    // $e->getStatusCode() === 400
    // $e->getResponseBody() is the decoded JSON error body (or the raw string)
    error_log("Wompi rejected the payload: " . $e->getMessage());
} catch (NotFoundException $e) {
    error_log("Payment link not found");
} catch (WompiException $e) {
    error_log("Wompi error {$e->getStatusCode()}: {$e->getMessage()}");
}
```

Behaviour note: the first release of this SDK returned every `4xx`/`5xx` as a normal array (`["raw" => ...]`) because the HTTP status was never read. It now throws, as above.

## Idempotency

`POST`, `PUT`, `PATCH` and `DELETE` requests automatically carry an `Idempotency-Key` header with a generated UUID v4. Pass your own value as the second argument of `createPaymentLink()` or the fifth argument of `request()` when reconciling a retry:

```php
$client->createPaymentLink($payload, "order-101-attempt-2");
```

Wompi currently **ignores** `Idempotency-Key` server-side (the TS SDK documents the same limitation), so it is sent for gateway/proxy interoperability and SDK parity only. Do not rely on it to deduplicate writes.

## Webhook Verification (Timing-safe HMAC)

Wompi sends the hex HMAC-SHA256 of the **raw body** in the `wompi_hash` header, using your **API Secret** as the key.

In PHP the header arrives as `$_SERVER["HTTP_WOMPI_HASH"]` (verified on PHP 8.3). `getallheaders()["wompi_hash"]` also works under Apache/FPM:

```php
use WompiKit\Webhooks\WebhookVerifier;

$payload = file_get_contents("php://input");
// "wompi_hash" -> HTTP_WOMPI_HASH in the $_SERVER superglobal
$signature = $_SERVER["HTTP_WOMPI_HASH"] ?? "";

try {
    $event = WebhookVerifier::verify($payload, $signature, "your-secret-key");
    if ($event["Evento"] === "TransaccionExitosa") {
        // Mark order as paid
    }
} catch (\Exception $e) {
    http_response_code(401);
    exit("Invalid webhook");
}
```

The comparison uses `hash_equals()` (constant-time), and the webhook `Monto` is in USD, not cents.

## Coverage (partial parity with the TypeScript SDK)

Implemented:

- OAuth2 client-credentials token with in-memory caching and 60s early renewal
- `POST /EnlacePago` — create payment link (`createPaymentLink`)
- `GET /EnlacePago/{id}` — retrieve payment link (`getPaymentLink`)
- `GET /TransaccionCompra/{id}` — retrieve transaction (`getTransaction`)
- Generic `request($method, $path, $params, $body, $idempotencyKey)` for any other endpoint
- Webhook signature verification

**Not implemented** (use `@wompikit/core` from TypeScript or the REST API directly):

- Card tokenization (`/Tokenizacion`) and recurring payment links (`/EnlacePagoRecurrente`)
- 3DS transactions, tokenized charges and VISA Direct
- Listings/pagination, QR, Bitcoin, QuickPay, MPOS, receipts, statistics
- Automatic retries with backoff (only the TS SDK has them) and client-side schema validation
  (the TS SDK validates with zod; this SDK forwards the payload as-is, which is why a
  misspelled field like `permitirTarjetaCreditoDebito` is silently ignored by Wompi)

## Development

Tests run against a local PHP built-in server stub; no external network access is required.

```bash
# Install dev dependencies (PHPUnit) — use the composer image if composer is not installed locally
docker run --rm -v "$PWD/sdks/php":/app -w /app composer:2 composer install

# Run the suite (32 tests) on PHP 8.3, or 8.1 to check the declared minimum
docker run --rm -v "$PWD/sdks/php":/app -w /app php:8.3-cli php vendor/bin/phpunit
docker run --rm -v "$PWD/sdks/php":/app -w /app php:8.1-cli php vendor/bin/phpunit

# Or via the composer script
docker run --rm -v "$PWD/sdks/php":/app -w /app composer:2 composer test
```
