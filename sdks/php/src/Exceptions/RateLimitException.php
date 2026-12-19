<?php

namespace WompiKit\Exceptions;

/**
 * HTTP 429: Wompi rate limit exceeded. Safe to retry with backoff.
 */
class RateLimitException extends WompiException
{
}
