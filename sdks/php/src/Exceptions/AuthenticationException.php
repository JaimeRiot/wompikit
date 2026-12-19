<?php

namespace WompiKit\Exceptions;

/**
 * HTTP 401: credentials were rejected by Wompi (also raised when the OAuth
 * token endpoint answers 400 because the client credentials are malformed).
 */
class AuthenticationException extends WompiException
{
}
