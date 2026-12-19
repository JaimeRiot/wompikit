<?php

namespace WompiKit\Exceptions;

/**
 * Transport failure: DNS resolution, connection refused, TLS or timeout.
 *
 * A timeout on a write may still complete server-side (Wompi ignores
 * `Idempotency-Key`), so reconcile with a read before retrying manually.
 */
class NetworkException extends WompiException
{
}
