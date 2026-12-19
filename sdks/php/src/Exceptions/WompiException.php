<?php

namespace WompiKit\Exceptions;

use Exception;

/**
 * Base exception for every error raised by the SDK.
 *
 * HTTP failures are mapped to typed subclasses by {@see WompiException::fromHttpResponse()}:
 *
 *  - 400 -> ValidationException
 *  - 401 -> AuthenticationException
 *  - 403 -> AuthorizationException
 *  - 404 -> NotFoundException
 *  - 409 -> ConflictException
 *  - 429 -> RateLimitException
 *  - 5xx -> ServerException
 *  - any other status >= 300 -> this base class
 *
 * Transport failures (DNS, connection refused, timeout) raise NetworkException and
 * a 2xx response whose body is not valid JSON raises InvalidResponseException.
 */
class WompiException extends Exception
{
    protected ?int $statusCode;
    protected mixed $responseBody;

    public function __construct(string $message, int $statusCode = 0, mixed $responseBody = null, ?Exception $previous = null)
    {
        parent::__construct($message, $statusCode, $previous);
        $this->statusCode = $statusCode;
        $this->responseBody = $responseBody;
    }

    public function getStatusCode(): ?int
    {
        return $this->statusCode;
    }

    /**
     * Decoded JSON body when the API answered with JSON, the raw string otherwise.
     */
    public function getResponseBody(): mixed
    {
        return $this->responseBody;
    }

    /**
     * Builds the most specific exception for an HTTP error response.
     *
     * @param int    $status  Real HTTP status code returned by Wompi.
     * @param string $rawBody Raw response body (may be empty or non-JSON).
     * @param string $context Optional human-readable prefix, e.g. "GET /EnlacePago".
     */
    public static function fromHttpResponse(int $status, string $rawBody, string $context = ""): WompiException
    {
        $decoded = null;
        $trimmed = trim($rawBody);
        if ($trimmed !== "") {
            $attempt = json_decode($trimmed, true);
            if (json_last_error() === JSON_ERROR_NONE) {
                $decoded = $attempt;
            }
        }

        $body = $decoded ?? ($trimmed === "" ? null : $rawBody);
        $message = sprintf(
            "%sWompi API error (HTTP %d): %s",
            $context === "" ? "" : $context . ": ",
            $status,
            self::describeBody($decoded, $rawBody)
        );

        return match (true) {
            $status === 400 => new ValidationException($message, $status, $body),
            $status === 401 => new AuthenticationException($message, $status, $body),
            $status === 403 => new AuthorizationException($message, $status, $body),
            $status === 404 => new NotFoundException($message, $status, $body),
            $status === 409 => new ConflictException($message, $status, $body),
            $status === 429 => new RateLimitException($message, $status, $body),
            $status >= 500 => new ServerException($message, $status, $body),
            default => new WompiException($message, $status, $body),
        };
    }

    /**
     * Extracts a readable message from a JSON error body, falling back to the raw text.
     */
    private static function describeBody(mixed $decoded, string $rawBody): string
    {
        if (is_array($decoded)) {
            foreach (["mensaje", "message", "error_description", "error", "title"] as $key) {
                if (isset($decoded[$key]) && is_string($decoded[$key]) && $decoded[$key] !== "") {
                    return $decoded[$key];
                }
            }

            $json = json_encode($decoded, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            if ($json !== false) {
                return $json;
            }
        }

        $raw = trim($rawBody);

        return $raw === "" ? "no response body" : substr($raw, 0, 500);
    }
}
