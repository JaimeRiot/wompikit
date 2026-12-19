"""
WompiKit - Python SDK for Wompi Central America.
"""

from .client import WompiClient
from .errors import (
    WompiError,
    AuthenticationError,
    ValidationError,
    NetworkError,
    InvalidResponseError,
    WebhookSignatureError,
)
from .webhooks import verify_webhook, compute_webhook_signature
from .regions import REGIONS, get_region_config

__version__ = "0.1.0"
__all__ = [
    "WompiClient",
    "WompiError",
    "AuthenticationError",
    "ValidationError",
    "NetworkError",
    "InvalidResponseError",
    "WebhookSignatureError",
    "verify_webhook",
    "compute_webhook_signature",
    "REGIONS",
    "get_region_config",
]
