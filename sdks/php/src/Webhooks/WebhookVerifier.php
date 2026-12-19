<?php

namespace WompiKit\Webhooks;

use WompiKit\Exceptions\WompiException;

class WebhookVerifier
{
    /**
     * Verifies the HMAC-SHA256 signature of an incoming Wompi webhook using constant-time comparison.
     *
     * @param string $payload Raw request body string.
     * @param string $signature Hex signature received in header.
     * @param string $secret Wompi secret key.
     * @return array Decoded webhook payload array.
     * @throws WompiException If verification fails.
     */
    public static function verify(string $payload, string $signature, string $secret): array
    {
        if (empty($signature) || empty($secret)) {
            throw new WompiException("Missing webhook signature or secret");
        }

        $expectedSig = hash_hmac("sha256", $payload, $secret);

        if (!hash_equals(strtolower($expectedSig), strtolower($signature))) {
            throw new WompiException("Invalid webhook signature");
        }

        $decoded = json_decode($payload, true);
        if ($decoded === null && json_last_error() !== JSON_ERROR_NONE) {
            throw new WompiException("Failed to decode webhook JSON: " . json_last_error_msg());
        }

        return $decoded;
    }
}
