"""
Core WompiClient implementation for Python using standard library (zero external dependencies).
"""

import json
import time
import urllib.request
import urllib.parse
import urllib.error
import uuid
from typing import Optional, Dict, Any
from .errors import (
    WompiError,
    AuthenticationError,
    ValidationError,
    NetworkError,
    InvalidResponseError,
)
from .regions import get_region_config
from .webhooks import verify_webhook

DEFAULT_TIMEOUT = 60
DEFAULT_AUDIENCE = "wompi_api"
_WRITE_METHODS = ("POST", "PUT", "PATCH", "DELETE")


def _parse_error_body(raw: str) -> Any:
    """Returns the decoded JSON error body, or a ``{"raw": ...}`` wrapper for non-JSON text."""
    try:
        return json.loads(raw)
    except ValueError:
        return {"raw": raw} if raw else None


class PaymentLinksResource:
    def __init__(self, client: "WompiClient"):
        self._client = client

    def create(self, data: Dict[str, Any], idempotency_key: Optional[str] = None) -> Dict[str, Any]:
        return self._client._request(
            "POST", "/EnlacePago", json_body=data, idempotency_key=idempotency_key
        )

    def get(self, link_id: str) -> Dict[str, Any]:
        return self._client._request("GET", f"/EnlacePago/{link_id}")

    def list(self, page: int = 1, page_size: int = 20) -> Dict[str, Any]:
        # Wompi's real query parameters are PaginaActual / CantidadPorPagina.
        return self._client._request(
            "GET",
            "/EnlacePago",
            params={"PaginaActual": page, "CantidadPorPagina": page_size},
        )


class TransactionsResource:
    def __init__(self, client: "WompiClient"):
        self._client = client

    def get(self, transaction_id: str) -> Dict[str, Any]:
        return self._client._request("GET", f"/TransaccionCompra/{transaction_id}")

    def list(self, page: int = 1, page_size: int = 20) -> Dict[str, Any]:
        return self._client._request(
            "GET",
            "/TransaccionCompra",
            params={"PaginaActual": page, "CantidadPorPagina": page_size},
        )

    def create(self, data: Dict[str, Any], idempotency_key: Optional[str] = None) -> Dict[str, Any]:
        return self._client._request(
            "POST", "/TransaccionCompra", json_body=data, idempotency_key=idempotency_key
        )


class WompiClient:
    """Official Wompi Central America Python Client."""

    def __init__(
        self,
        app_id: str,
        api_key: str,
        secret_key: str,
        region: str = "sv",
        base_url: Optional[str] = None,
        timeout: int = DEFAULT_TIMEOUT,
        audience: str = DEFAULT_AUDIENCE,
    ):
        """
        :param base_url: Overrides BOTH the REST API and the OAuth2 auth server (same
            semantics as the TypeScript SDK). Useful for proxies, mocks and tests.
        :param timeout: Per-request timeout in seconds. Defaults to 60s (as in the TS SDK).
        :param audience: OAuth2 audience. Defaults to ``wompi_api``.
        """
        if not app_id or not api_key or not secret_key:
            raise ValidationError("app_id, api_key, and secret_key are required.")
        if timeout <= 0:
            raise ValidationError("timeout must be greater than 0 seconds.")

        self.app_id = app_id
        self.api_key = api_key
        self.secret_key = secret_key
        self.region = region.lower()
        self.timeout = timeout
        self.audience = audience

        config = get_region_config(self.region)
        self.auth_url = base_url if base_url else config["auth_url"]
        self.api_url = base_url if base_url else config["api_url"]
        self.default_currency = config["default_currency"]

        self._access_token: Optional[str] = None
        self._token_expires_at: float = 0

        self.payment_links = PaymentLinksResource(self)
        self.transactions = TransactionsResource(self)

    def get_token(self) -> str:
        """Retrieves a cached token or fetches a fresh OAuth2 Bearer token."""
        now = time.time()
        if self._access_token and now < (self._token_expires_at - 60):
            return self._access_token

        url = f"{self.auth_url.rstrip('/')}/connect/token"
        payload = urllib.parse.urlencode({
            "grant_type": "client_credentials",
            "client_id": self.app_id,
            "client_secret": self.api_key,
            "audience": self.audience,
        }).encode("utf-8")

        req = urllib.request.Request(
            url,
            data=payload,
            headers={
                "Content-Type": "application/x-www-form-urlencoded",
                "Accept": "application/json",
            },
            method="POST",
        )

        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                raw = resp.read().decode("utf-8", errors="replace")
        except urllib.error.HTTPError as e:
            err_body = e.read().decode("utf-8", errors="replace")
            if e.code in (400, 401, 403):
                # Wompi answers 400 (not 401) when the client credentials are malformed.
                raise AuthenticationError(
                    f"Authentication failed ({e.code}): {err_body}",
                    status_code=e.code,
                    response_body=_parse_error_body(err_body),
                )
            raise WompiError(
                f"HTTP Error {e.code}: {err_body}",
                status_code=e.code,
                response_body=_parse_error_body(err_body),
            )
        except (urllib.error.URLError, TimeoutError, OSError) as e:
            raise NetworkError(f"Network error during authentication: {e}")

        data = self._decode_json(raw, "POST /connect/token", 200)
        if not isinstance(data, dict) or not data.get("access_token"):
            raise AuthenticationError(
                "Authentication failed: the OAuth token endpoint did not return an access_token.",
                status_code=200,
                response_body=data,
            )

        self._access_token = data["access_token"]
        expires_in = data.get("expires_in", 3600)
        if not isinstance(expires_in, (int, float)):
            expires_in = 3600
        self._token_expires_at = now + expires_in

        return self._access_token

    def _request(
        self,
        method: str,
        path: str,
        params: Optional[Dict[str, Any]] = None,
        json_body: Optional[Dict[str, Any]] = None,
        idempotency_key: Optional[str] = None,
    ) -> Any:
        method = method.upper()
        token = self.get_token()
        url = f"{self.api_url.rstrip('/')}/{path.lstrip('/')}"
        if params:
            url += f"?{urllib.parse.urlencode(params)}"

        data = json.dumps(json_body).encode("utf-8") if json_body is not None else None
        headers = {
            "Authorization": f"Bearer {token}",
            "Accept": "application/json",
            "User-Agent": f"wompikit-python/0.1.0 ({self.region})",
        }
        if data is not None:
            headers["Content-Type"] = "application/json"
        if method in _WRITE_METHODS:
            # Wompi currently ignores Idempotency-Key (same note as the TS SDK); it is
            # sent for gateway/proxy interoperability and SDK parity.
            headers["Idempotency-Key"] = idempotency_key or str(uuid.uuid4())

        req = urllib.request.Request(url, data=data, headers=headers, method=method)

        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                status = resp.status
                raw = resp.read().decode("utf-8", errors="replace")
        except urllib.error.HTTPError as e:
            raw = e.read().decode("utf-8", errors="replace")
            body = _parse_error_body(raw)
            if e.code == 400:
                raise ValidationError(
                    f"Wompi Validation Error: {body}", status_code=400, response_body=body
                )
            if e.code in (401, 403):
                raise AuthenticationError(
                    f"Unauthorized request ({e.code})", status_code=e.code, response_body=body
                )
            raise WompiError(
                f"API Error {e.code}: {body}", status_code=e.code, response_body=body
            )
        except (urllib.error.URLError, TimeoutError, OSError) as e:
            raise NetworkError(f"Network error during API request {method} {path}: {e}")

        return self._decode_json(raw, f"{method} {path}", status)

    @staticmethod
    def _decode_json(raw: str, context: str, status: int) -> Any:
        """Decodes a 2xx body, raising a typed error instead of a network error when it is not JSON."""
        if not raw.strip():
            return {}

        try:
            return json.loads(raw)
        except ValueError as e:
            raise InvalidResponseError(
                f"Invalid response from Wompi for {context} (HTTP {status}): "
                f"the body is not valid JSON ({e})",
                status_code=status,
                response_body={"raw": raw},
            )

    def verify_webhook(self, payload: Any, signature: str) -> Dict[str, Any]:
        """Convenience method to verify webhooks using the client's secret_key."""
        return verify_webhook(payload, signature, self.secret_key)
