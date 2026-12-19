<?php

namespace WompiKit;

use WompiKit\Exceptions\AuthenticationException;
use WompiKit\Exceptions\InvalidResponseException;
use WompiKit\Exceptions\NetworkException;
use WompiKit\Exceptions\ValidationException;
use WompiKit\Exceptions\WompiException;
use WompiKit\Support\Uuid;
use WompiKit\Webhooks\WebhookVerifier;

class WompiClient
{
    private const USER_AGENT = "wompikit-php/0.1.0";
    private const DEFAULT_TIMEOUT = 60.0;

    private string $appId;
    private string $apiKey;
    private string $secretKey;
    private string $region;
    private string $authUrl;
    private string $apiUrl;
    private string $defaultCurrency;
    private string $audience;
    private float $timeout;
    private ?string $accessToken = null;
    private float $tokenExpiresAt = 0;

    private const REGIONS = [
        "sv" => [
            "auth_url" => "https://id.wompi.sv",
            "api_url" => "https://api.wompi.sv",
            "default_currency" => "USD",
        ],
        "gt" => [
            "auth_url" => "https://id.wompi.gt",
            "api_url" => "https://api.wompi.gt",
            "default_currency" => "GTQ",
        ],
        "pa" => [
            "auth_url" => "https://id.wompi.pa",
            "api_url" => "https://api.wompi.pa",
            "default_currency" => "USD",
        ],
    ];

    /**
     * @param string      $baseUrl  Overrides BOTH the REST API and the OAuth2 auth server
     *                              (same semantics as the TypeScript SDK). Must be
     *                              `https://` in production; `http://127.0.0.1` is useful for tests.
     * @param string      $audience OAuth2 audience. Defaults to `wompi_api`.
     * @param float       $timeout  Per-request timeout in seconds. Defaults to 60s (as in the TS SDK).
     */
    public function __construct(
        string $appId,
        string $apiKey,
        string $secretKey,
        string $region = "sv",
        ?string $baseUrl = null,
        string $audience = "wompi_api",
        float $timeout = self::DEFAULT_TIMEOUT
    ) {
        if (empty($appId) || empty($apiKey) || empty($secretKey)) {
            throw new ValidationException("appId, apiKey, and secretKey are required.");
        }
        if ($timeout <= 0) {
            throw new ValidationException("timeout must be greater than 0 seconds.");
        }

        $this->appId = $appId;
        $this->apiKey = $apiKey;
        $this->secretKey = $secretKey;
        $this->region = strtolower($region);
        $this->audience = $audience;
        $this->timeout = $timeout;

        $regConfig = self::REGIONS[$this->region] ?? self::REGIONS["sv"];
        $this->authUrl = $baseUrl ?: $regConfig["auth_url"];
        $this->apiUrl = $baseUrl ?: $regConfig["api_url"];
        $this->defaultCurrency = $regConfig["default_currency"];
    }

    public function getToken(): string
    {
        $now = microtime(true);
        if ($this->accessToken && $now < ($this->tokenExpiresAt - 60)) {
            return $this->accessToken;
        }

        $url = rtrim($this->authUrl, "/") . "/connect/token";
        $postFields = http_build_query([
            "grant_type" => "client_credentials",
            "client_id" => $this->appId,
            "client_secret" => $this->apiKey,
            "audience" => $this->audience,
        ]);

        $response = $this->sendRequest("POST", $url, [
            "Content-Type: application/x-www-form-urlencoded",
            "Accept: application/json",
        ], $postFields);

        if ($response["status"] >= 300) {
            $exception = WompiException::fromHttpResponse($response["status"], $response["body"], "OAuth token request");
            if ($exception instanceof ValidationException) {
                // Wompi answers 400 (not 401) when the client credentials are malformed.
                $exception = new AuthenticationException(
                    $exception->getMessage(),
                    $exception->getStatusCode(),
                    $exception->getResponseBody()
                );
            }
            throw $exception;
        }

        $data = $this->decodeJson($response["body"], "POST /connect/token", $response["status"]);
        if (!isset($data["access_token"]) || !is_string($data["access_token"])) {
            throw new AuthenticationException(
                "Authentication failed: the OAuth token endpoint did not return an access_token.",
                401,
                $data
            );
        }

        $this->accessToken = $data["access_token"];
        $expiresIn = isset($data["expires_in"]) && is_numeric($data["expires_in"]) ? (float) $data["expires_in"] : 3600.0;
        $this->tokenExpiresAt = $now + $expiresIn;

        return $this->accessToken;
    }

    /**
     * Performs an authenticated API request.
     *
     * @param array<string, mixed>|null $params         Query string parameters.
     * @param array<string, mixed>|null $body           JSON body. `null` sends no body (and no Content-Type).
     * @param string|null               $idempotencyKey Custom value for the `Idempotency-Key` header on writes.
     *
     * @return array<mixed> Decoded JSON body (`[]` for an empty or `null` body).
     *
     * @throws WompiException Subclass matching the HTTP status (or NetworkException /
     *                        InvalidResponseException for transport and parsing failures).
     */
    public function request(string $method, string $path, ?array $params = null, ?array $body = null, ?string $idempotencyKey = null): array
    {
        $method = strtoupper($method);
        $token = $this->getToken();
        $url = rtrim($this->apiUrl, "/") . "/" . ltrim($path, "/");
        if ($params) {
            $url .= "?" . http_build_query($params);
        }

        $headers = [
            "Authorization: Bearer " . $token,
            "Accept: application/json",
            "User-Agent: " . self::USER_AGENT . " (" . $this->region . ")",
        ];

        $payload = null;
        if ($body !== null) {
            $payload = json_encode($body);
            if ($payload === false) {
                throw new ValidationException("Unable to JSON-encode the request body: " . json_last_error_msg());
            }
            $headers[] = "Content-Type: application/json";
        }

        if (in_array($method, ["POST", "PUT", "PATCH", "DELETE"], true)) {
            // Wompi currently ignores Idempotency-Key (same note as the TS SDK); it is
            // sent for gateway/proxy interoperability and SDK parity.
            $headers[] = "Idempotency-Key: " . ($idempotencyKey ?: Uuid::v4());
        }

        $response = $this->sendRequest($method, $url, $headers, $payload);

        if ($response["status"] >= 300) {
            throw WompiException::fromHttpResponse($response["status"], $response["body"], "{$method} {$path}");
        }

        return $this->decodeJson($response["body"], "{$method} {$path}", $response["status"]);
    }

    public function createPaymentLink(array $data, ?string $idempotencyKey = null): array
    {
        return $this->request("POST", "/EnlacePago", null, $data, $idempotencyKey);
    }

    public function getPaymentLink(string $id): array
    {
        return $this->request("GET", "/EnlacePago/{$id}");
    }

    public function getTransaction(string $id): array
    {
        return $this->request("GET", "/TransaccionCompra/{$id}");
    }

    public function verifyWebhook(string $payload, string $signature): array
    {
        return WebhookVerifier::verify($payload, $signature, $this->secretKey);
    }

    /**
     * @param list<string> $headers
     *
     * @return array{status: int, body: string}
     *
     * @throws NetworkException When no HTTP response is received (DNS, connection, timeout).
     */
    private function sendRequest(string $method, string $url, array $headers, ?string $body = null): array
    {
        $http = [
            "method" => $method,
            "header" => implode("\r\n", $headers) . "\r\n",
            "ignore_errors" => true,
            "timeout" => $this->timeout,
            "follow_location" => 1,
            "max_redirects" => 5,
        ];
        if ($body !== null) {
            $http["content"] = $body;
        }

        $context = stream_context_create(["http" => $http]);
        $response = @file_get_contents($url, false, $context);

        if ($response === false) {
            throw new NetworkException(sprintf(
                "Network error requesting %s %s: no HTTP response received (timeout %.1fs).",
                $method,
                $url,
                $this->timeout
            ));
        }

        $status = self::parseStatusCode($http_response_header ?? null);
        if ($status === 0) {
            throw new NetworkException(sprintf(
                "Network error requesting %s %s: the response contained no HTTP status line.",
                $method,
                $url
            ));
        }

        return ["status" => $status, "body" => $response];
    }

    /**
     * Reads the real HTTP status from the `$http_response_header` magic variable.
     * The last status line wins: it is the final response after any redirect.
     *
     * @param list<string>|null $responseHeaders
     */
    private static function parseStatusCode(?array $responseHeaders): int
    {
        if (!is_array($responseHeaders)) {
            return 0;
        }

        $status = 0;
        foreach ($responseHeaders as $header) {
            if (preg_match('#^HTTP/\S+\s+(\d{3})#i', $header, $matches) === 1) {
                $status = (int) $matches[1];
            }
        }

        return $status;
    }

    /**
     * @return array<mixed>
     *
     * @throws InvalidResponseException When a 2xx body is not valid JSON.
     */
    private function decodeJson(string $body, string $context, int $status): array
    {
        $trimmed = trim($body);
        if ($trimmed === "") {
            return [];
        }

        $decoded = json_decode($trimmed, true);
        if (json_last_error() !== JSON_ERROR_NONE) {
            throw new InvalidResponseException(
                sprintf(
                    "Invalid response from Wompi for %s (HTTP %d): the body is not valid JSON (%s).",
                    $context,
                    $status,
                    json_last_error_msg()
                ),
                $status,
                $body
            );
        }

        if ($decoded === null) {
            return [];
        }

        if (!is_array($decoded)) {
            throw new InvalidResponseException(
                sprintf(
                    "Invalid response from Wompi for %s (HTTP %d): expected a JSON object or array, got %s.",
                    $context,
                    $status,
                    get_debug_type($decoded)
                ),
                $status,
                $decoded
            );
        }

        return $decoded;
    }
}
