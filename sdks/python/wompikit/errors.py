"""
Canonical error hierarchy for the WompiKit Python SDK.
"""

class WompiError(Exception):
    """Base error for all Wompi API errors."""
    def __init__(self, message: str, status_code: int = None, response_body: dict = None):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.response_body = response_body


class AuthenticationError(WompiError):
    """Raised when authentication fails (HTTP 401/403 or rejected OAuth credentials)."""
    pass


class ValidationError(WompiError):
    """Raised when request payload validation fails (HTTP 400)."""
    pass


class NetworkError(WompiError):
    """Raised when the request never reached Wompi: DNS, connection refused or timeout."""
    pass


class InvalidResponseError(WompiError):
    """Raised when Wompi answered 2xx but the body is not the expected JSON document.

    Kept separate from :class:`NetworkError` so a malformed response is never
    misreported as a connectivity problem.
    """
    pass


class WebhookSignatureError(WompiError):
    """Raised when an incoming webhook signature is invalid or tampered with."""
    pass
