<?php

namespace WompiKit\Exceptions;

/**
 * The API answered 2xx but the body was not the expected JSON document.
 *
 * Kept separate from NetworkException so a malformed response is never
 * misreported as a connectivity problem.
 */
class InvalidResponseException extends WompiException
{
}
