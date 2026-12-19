<?php

declare(strict_types=1);

namespace WompiKit\Tests;

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use WompiKit\Exceptions\AuthenticationException;
use WompiKit\Exceptions\AuthorizationException;
use WompiKit\Exceptions\ConflictException;
use WompiKit\Exceptions\InvalidResponseException;
use WompiKit\Exceptions\NetworkException;
use WompiKit\Exceptions\NotFoundException;
use WompiKit\Exceptions\RateLimitException;
use WompiKit\Exceptions\ServerException;
use WompiKit\Exceptions\ValidationException;
use WompiKit\Tests\Support\StubServer;
use WompiKit\WompiClient;

final class WompiClientTest extends TestCase
{
    private const UUID_V4 = '/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/';

    private static StubServer $server;
    private WompiClient $client;

    public static function setUpBeforeClass(): void
    {
        self::$server = new StubServer();
        self::$server->start();
    }

    public static function tearDownAfterClass(): void
    {
        self::$server->stop();
    }

    protected function setUp(): void
    {
        self::$server->clearRequests();
        $this->client = $this->clientWith();
    }

    private function clientWith(
        string $appId = "app_test",
        string $apiKey = "key_test",
        string $secretKey = "secret_test",
        float $timeout = 60.0,
        string $audience = "wompi_api",
        ?string $baseUrl = null
    ): WompiClient {
        return new WompiClient(
            $appId,
            $apiKey,
            $secretKey,
            "sv",
            $baseUrl ?? self::$server->baseUrl(),
            $audience,
            $timeout
        );
    }

    // ---------------------------------------------------------------- auth --

    public function testGetTokenReturnsAccessToken(): void
    {
        self::assertSame("stub-access-token", $this->client->getToken());
    }

    public function testGetTokenCachesTheToken(): void
    {
        $this->client->getToken();
        $this->client->getToken();

        $tokenRequests = array_filter(
            self::$server->requests(),
            static fn (array $request): bool => $request["uri"] === "/connect/token"
        );

        self::assertCount(1, $tokenRequests);
    }

    public function testAuthRequestSendsAudienceAndAcceptHeaders(): void
    {
        $this->client->getToken();

        $request = self::$server->lastRequest("POST", "/connect/token");
        self::assertSame("application/x-www-form-urlencoded", $request["headers"]["content-type"]);
        self::assertSame("application/json", $request["headers"]["accept"]);
        self::assertStringContainsString("audience=wompi_api", $request["body"]);
        self::assertStringContainsString("grant_type=client_credentials", $request["body"]);
    }

    public function testAuthRequestUsesTheConfiguredAudience(): void
    {
        $this->clientWith(audience: "custom_audience")->getToken();

        $request = self::$server->lastRequest("POST", "/connect/token");
        self::assertStringContainsString("audience=custom_audience", $request["body"]);
    }

    public function testAuthFailureWithBadCredentialsThrowsAuthenticationException(): void
    {
        $client = $this->clientWith(appId: "bad_app");

        try {
            $client->getToken();
            self::fail("Expected an AuthenticationException.");
        } catch (AuthenticationException $exception) {
            // Wompi answers 400 for malformed credentials; the real status is preserved.
            self::assertSame(400, $exception->getStatusCode());
            self::assertStringContainsString("Malformed client credentials", $exception->getMessage());
        }
    }

    // ------------------------------------------------------------ requests --

    public function testSuccessfulRequestReturnsDecodedJson(): void
    {
        $response = $this->client->request("GET", "/__echo");

        self::assertSame("GET", $response["method"]);
        self::assertSame("/__echo", $response["uri"]);
    }

    public function testGetRequestSendsAcceptWithoutContentType(): void
    {
        $response = $this->client->request("GET", "/__echo");
        $headers = $response["headers"];

        self::assertSame("application/json", $headers["accept"]);
        self::assertArrayNotHasKey("content-type", $headers);
        self::assertArrayNotHasKey("idempotency-key", $headers);
        self::assertSame("Bearer stub-access-token", $headers["authorization"]);
    }

    public function testWriteRequestSendsJsonContentTypeAndGeneratedIdempotencyKey(): void
    {
        $response = $this->client->request("POST", "/__echo", null, ["monto" => 25.0]);
        $headers = $response["headers"];

        self::assertSame("application/json", $headers["content-type"]);
        self::assertMatchesRegularExpression(self::UUID_V4, $headers["idempotency-key"]);
        self::assertSame('{"monto":25}', $response["body"]);
    }

    public function testWriteRequestUsesACustomIdempotencyKey(): void
    {
        $response = $this->client->request("PUT", "/__echo", null, ["nombreProducto" => "Plan"], "my-own-key");

        self::assertSame("my-own-key", $response["headers"]["idempotency-key"]);
    }

    public function testEachWriteRequestGetsItsOwnIdempotencyKey(): void
    {
        $first = $this->client->request("POST", "/__echo", null, ["a" => 1]);
        $second = $this->client->request("POST", "/__echo", null, ["a" => 2]);

        self::assertNotSame(
            $first["headers"]["idempotency-key"],
            $second["headers"]["idempotency-key"]
        );
    }

    public function testCreatePaymentLinkPostsToEnlacePago(): void
    {
        $link = $this->client->createPaymentLink([
            "identificadorEnlaceComercio" => "order-101",
            "monto" => 25.0,
            "nombreProducto" => "SaaS Monthly Subscription",
            "formaPago" => ["permitirTarjetaCreditoDebido" => true],
        ]);

        self::assertSame("lnk_stub_1", $link["idEnlace"]);
        $request = self::$server->lastRequest("POST", "/EnlacePago");
        self::assertMatchesRegularExpression(self::UUID_V4, $request["headers"]["idempotency-key"]);
    }

    public function testQueryParametersAreSent(): void
    {
        $response = $this->client->request("GET", "/__echo", ["PaginaActual" => 2, "CantidadPorPagina" => 10]);

        self::assertSame("PaginaActual=2&CantidadPorPagina=10", $response["query"]);
    }

    // -------------------------------------------------------------- errors --

    /**
     * @return array<string, array{int, class-string}>
     */
    public static function httpErrorProvider(): array
    {
        return [
            "400 validation" => [400, ValidationException::class],
            "401 authentication" => [401, AuthenticationException::class],
            "403 authorization" => [403, AuthorizationException::class],
            "404 not found" => [404, NotFoundException::class],
            "409 conflict" => [409, ConflictException::class],
            "429 rate limit" => [429, RateLimitException::class],
            "500 server" => [500, ServerException::class],
            "503 server" => [503, ServerException::class],
        ];
    }

    /**
     * @param class-string $expected
     */
    #[DataProvider("httpErrorProvider")]
    public function testHttpErrorsAreTyped(int $status, string $expected): void
    {
        try {
            $this->client->request("GET", "/__status/{$status}");
            self::fail("Expected {$expected} for HTTP {$status}.");
        } catch (\WompiKit\Exceptions\WompiException $exception) {
            self::assertInstanceOf($expected, $exception);
            self::assertSame($status, $exception->getStatusCode());
            self::assertStringContainsString("stub error {$status}", $exception->getMessage());
            self::assertSame(
                ["status" => $status, "mensaje" => "stub error {$status}"],
                $exception->getResponseBody()
            );
        }
    }

    public function testErrorWithNonJsonBodyIsStillTyped(): void
    {
        try {
            $this->client->request("GET", "/__status/500-plain");
            self::fail("Expected a ServerException.");
        } catch (ServerException $exception) {
            self::assertSame(500, $exception->getStatusCode());
            self::assertStringContainsString("this is not json", $exception->getMessage());
            self::assertSame("this is not json", $exception->getResponseBody());
        }
    }

    public function testNonJsonSuccessBodyThrowsInvalidResponseException(): void
    {
        try {
            $this->client->request("GET", "/__status/200-plain");
            self::fail("Expected an InvalidResponseException.");
        } catch (InvalidResponseException $exception) {
            self::assertSame(200, $exception->getStatusCode());
            self::assertStringContainsString("not valid JSON", $exception->getMessage());
            self::assertSame("this is not json", $exception->getResponseBody());
        }
    }

    public function testEmptySuccessBodyReturnsEmptyArray(): void
    {
        self::assertSame([], $this->client->request("GET", "/__empty"));
    }

    public function testNetworkErrorThrowsNetworkException(): void
    {
        // Nothing listens on this port: the connection is refused.
        $client = $this->clientWith(baseUrl: "http://127.0.0.1:" . StubServer::freePort());

        $this->expectException(NetworkException::class);
        $client->request("GET", "/__echo");
    }

    public function testTimeoutThrowsNetworkException(): void
    {
        $client = $this->clientWith(timeout: 1.0);

        try {
            $client->request("GET", "/__slow");
            self::fail("Expected a NetworkException for the timed-out request.");
        } catch (NetworkException $exception) {
            self::assertStringContainsString("timeout", $exception->getMessage());
        }
    }

    public function testMissingCredentialsThrowValidationException(): void
    {
        $this->expectException(ValidationException::class);
        new WompiClient("", "", "");
    }

    public function testInvalidTimeoutThrowsValidationException(): void
    {
        $this->expectException(ValidationException::class);
        $this->clientWith(timeout: 0.0);
    }
}
