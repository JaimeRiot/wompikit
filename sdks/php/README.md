# wompikit — PHP SDK

Community PHP SDK for Wompi El Salvador. Requires PHP 8.1+ and works with Laravel, Symfony and WordPress.

> **Not on Packagist yet.** Install it from this repository as a path repository, or copy `sdks/php` into your project.

## Install

```bash
composer config repositories.wompikit path ../wompikit/sdks/php
composer require wompikit/wompikit:@dev
```

## First payment link

```php
use WompiKit\WompiClient;

$client = new WompiClient(
    appId: "your-app-id",
    apiKey: "your-api-key",
    secretKey: "your-secret-key",
    region: "sv"
);

$link = $client->createPaymentLink([
    "identificadorEnlaceComercio" => "order-101",
    "monto" => 25.00,
    "nombreProducto" => "Monthly subscription",
    "formaPago" => ["permitirTarjetaCreditoDebido" => true],
]);

echo $link["urlEnlace"];
```

`monto` is in USD, not cents. `region` defaults to `sv`. Use the exact field name `permitirTarjetaCreditoDebido`: Wompi silently ignores misspelled fields, so a typo can disable card payments without an error.

## What it can do

- Create and read payment links.
- Read a transaction and make generic requests to the API.
- Verify webhook signatures.
- Reuse an OAuth token with early renewal.

## What it cannot do

- Card tokenization, 3D Secure, recurring payment links, QR, Bitcoin, QuickPay or MPOS.
- Automatic retries or payload validation. Wompi receives the payload as-is.

For those features use `@wompikit/core` from TypeScript or the Wompi REST API directly.

## Errors

Every failure throws a `WompiException` subclass, so you can handle each case:

| Error                 | Exception                  |
| --------------------- | -------------------------- |
| 400                   | `ValidationException`      |
| 401                   | `AuthenticationException`  |
| 403                   | `AuthorizationException`   |
| 404                   | `NotFoundException`        |
| 409                   | `ConflictException`        |
| 429                   | `RateLimitException`       |
| 5xx                   | `ServerException`          |
| Connection or timeout | `NetworkException`         |
| 2xx with invalid JSON | `InvalidResponseException` |

```php
use WompiKit\Exceptions\ValidationException;
use WompiKit\Exceptions\WompiException;

try {
    $link = $client->createPaymentLink($payload);
} catch (ValidationException $e) {
    error_log("Wompi rejected the payload: " . $e->getMessage());
} catch (WompiException $e) {
    error_log("Wompi error {$e->getStatusCode()}: {$e->getMessage()}");
}
```

## Webhooks

Wompi sends the HMAC-SHA256 of the **raw body** in the `wompi_hash` header, using your API secret as the key. In PHP the header arrives as `$_SERVER["HTTP_WOMPI_HASH"]`.

```php
use WompiKit\Webhooks\WebhookVerifier;

$payload = file_get_contents("php://input");
$signature = $_SERVER["HTTP_WOMPI_HASH"] ?? "";

try {
    $event = WebhookVerifier::verify($payload, $signature, "your-secret-key");
    if ($event["Evento"] === "TransaccionExitosa") {
        // Mark the order as paid
    }
} catch (\Exception $e) {
    http_response_code(401);
    exit("Invalid webhook");
}
```

The comparison is constant-time. The webhook `Monto` is in USD, not cents.

## Safe retries

Write requests carry an `Idempotency-Key`, but Wompi currently ignores it. Check whether a payment link or transaction already exists before retrying.

## Tests

```bash
docker run --rm -v "$PWD/sdks/php":/app -w /app composer:2 composer install
docker run --rm -v "$PWD/sdks/php":/app -w /app php:8.3-cli php vendor/bin/phpunit
docker run --rm -v "$PWD/sdks/php":/app -w /app php:8.1-cli php vendor/bin/phpunit
```
