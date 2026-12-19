<?php

namespace WompiKit\Exceptions;

/**
 * HTTP 5xx: Wompi server-side failure.
 *
 * GET requests may be retried with backoff. Writes are attempted exactly once
 * because Wompi ignores `Idempotency-Key` and a retry can duplicate the operation.
 */
class ServerException extends WompiException
{
}
