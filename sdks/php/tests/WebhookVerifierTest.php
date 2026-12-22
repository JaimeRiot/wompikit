<?php

declare(strict_types=1);

namespace WompiKit\Tests;

use PHPUnit\Framework\TestCase;
use WompiKit\Exceptions\WompiException;
use WompiKit\Webhooks\WebhookVerifier;

final class WebhookVerifierTest extends TestCase
{
    private const SECRET = "whsec_test_secret_12345";

    public function testValidSignatureReturnsDecodedPayload(): void
    {
        $payload = json_encode(["Evento" => "TransaccionExitosa", "IdTransaccion" => "tx_1"]);
        $signature = hash_hmac("sha256", $payload, self::SECRET);

        $event = WebhookVerifier::verify($payload, $signature, self::SECRET);

        self::assertSame("TransaccionExitosa", $event["Evento"]);
        self::assertSame("tx_1", $event["IdTransaccion"]);
    }

    public function testSignatureComparisonIsCaseInsensitive(): void
    {
        $payload = json_encode(["Evento" => "TransaccionExitosa"]);
        $signature = strtoupper(hash_hmac("sha256", $payload, self::SECRET));

        $event = WebhookVerifier::verify($payload, $signature, self::SECRET);

        self::assertSame("TransaccionExitosa", $event["Evento"]);
    }

    public function testTamperedPayloadIsRejected(): void
    {
        $payload = json_encode(["Evento" => "TransaccionExitosa", "Monto" => 45.0]);
        $signature = hash_hmac("sha256", $payload, self::SECRET);
        $tampered = json_encode(["Evento" => "TransaccionExitosa", "Monto" => 999.0]);

        $this->expectException(WompiException::class);
        WebhookVerifier::verify($tampered, $signature, self::SECRET);
    }

    public function testMissingSignatureIsRejected(): void
    {
        $this->expectException(WompiException::class);
        WebhookVerifier::verify('{"Evento":"TransaccionExitosa"}', "", self::SECRET);
    }

    public function testNonJsonPayloadWithValidSignatureIsRejected(): void
    {
        $payload = "not json at all";
        $signature = hash_hmac("sha256", $payload, self::SECRET);

        $this->expectException(WompiException::class);
        WebhookVerifier::verify($payload, $signature, self::SECRET);
    }

    public function testSignedNullPayloadIsRejectedAsMalformed(): void
    {
        $payload = "null";
        $signature = hash_hmac("sha256", $payload, self::SECRET);

        $this->expectException(WompiException::class);
        WebhookVerifier::verify($payload, $signature, self::SECRET);
    }

    public function testSignedJsonArrayPayloadIsRejectedAsMalformed(): void
    {
        $payload = "[]";
        $signature = hash_hmac("sha256", $payload, self::SECRET);

        $this->expectException(WompiException::class);
        WebhookVerifier::verify($payload, $signature, self::SECRET);
    }
}
