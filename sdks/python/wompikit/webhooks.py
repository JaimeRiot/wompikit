"""
Timing-safe HMAC-SHA256 webhook signature verification for Wompi Central America.
"""

import hmac
import hashlib
import json
from typing import Union, Dict, Any
from .errors import WebhookSignatureError

def compute_webhook_signature(payload: Union[str, bytes], secret: str) -> str:
    """Computes HMAC-SHA256 hex digest for a webhook payload."""
    if isinstance(payload, str):
        payload_bytes = payload.encode("utf-8")
    else:
        payload_bytes = payload
    secret_bytes = secret.encode("utf-8")
    return hmac.new(secret_bytes, payload_bytes, hashlib.sha256).hexdigest()

def verify_webhook(
    payload: Union[str, bytes],
    signature: str,
    secret: str
) -> Dict[str, Any]:
    """
    Verifies that the incoming webhook payload matches the HMAC-SHA256 signature
    using constant-time comparison to prevent timing attacks.
    """
    if not signature or not secret:
        raise WebhookSignatureError("Missing webhook signature or secret")

    expected_sig = compute_webhook_signature(payload, secret)

    # Constant-time comparison
    if not hmac.compare_digest(expected_sig.lower(), signature.lower()):
        raise WebhookSignatureError("Invalid webhook signature")

    raw_str = payload if isinstance(payload, str) else payload.decode("utf-8")
    try:
        decoded = json.loads(raw_str)
    except Exception as e:
        raise WebhookSignatureError(f"Failed to parse webhook JSON payload: {e}")

    # A Wompi webhook payload is always a JSON object: reject `null`, arrays
    # and primitives even when the signature over them is valid.
    if not isinstance(decoded, dict):
        raise WebhookSignatureError("Webhook payload must be a JSON object")

    return decoded
