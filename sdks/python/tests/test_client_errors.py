import unittest

from wompikit import WompiClient
from wompikit.errors import (
    WompiError,
    AuthenticationError,
    ValidationError,
    NetworkError,
    InvalidResponseError,
)

from stub_server import StubServer, free_port


class TestClientErrors(unittest.TestCase):
    """Error classification of the HTTP layer (local stub, no external network)."""

    @classmethod
    def setUpClass(cls):
        cls.server = StubServer()

    @classmethod
    def tearDownClass(cls):
        cls.server.stop()

    def setUp(self):
        self.server.clear()
        self.client = WompiClient(
            "app_test", "key_test", "secret_test", base_url=self.server.url
        )

    def test_successful_json_response_is_returned(self):
        response = self.client._request("GET", "/__echo")
        self.assertEqual(response["method"], "GET")
        self.assertEqual(response["path"], "/__echo")

    def test_empty_200_body_returns_empty_dict(self):
        self.assertEqual(self.client._request("GET", "/__empty"), {})

    def test_non_json_200_raises_invalid_response_error(self):
        with self.assertRaises(InvalidResponseError) as ctx:
            self.client._request("GET", "/__status/200-plain")

        self.assertEqual(ctx.exception.status_code, 200)
        self.assertIn("not valid JSON", str(ctx.exception))
        self.assertNotIn("Network error", str(ctx.exception))
        self.assertEqual(ctx.exception.response_body, {"raw": "this is not json"})

    def test_http_status_codes_are_classified(self):
        cases = [
            (400, ValidationError),
            (401, AuthenticationError),
            (403, AuthenticationError),
            (404, WompiError),
            (429, WompiError),
            (500, WompiError),
            (503, WompiError),
        ]
        for status, expected in cases:
            with self.subTest(status=status):
                with self.assertRaises(expected) as ctx:
                    self.client._request("GET", f"/__status/{status}")
                self.assertEqual(ctx.exception.status_code, status)
                if expected is WompiError:
                    self.assertIs(type(ctx.exception), WompiError)

    def test_http_400_keeps_the_json_error_body(self):
        with self.assertRaises(ValidationError) as ctx:
            self.client._request("GET", "/__status/400")

        self.assertEqual(
            ctx.exception.response_body,
            {"status": 400, "mensaje": "stub error 400"},
        )

    def test_non_json_error_body_is_still_classified(self):
        with self.assertRaises(ValidationError) as ctx:
            self.client._request("GET", "/__status/400-plain")

        self.assertEqual(ctx.exception.status_code, 400)
        self.assertEqual(ctx.exception.response_body, {"raw": "this is not json"})

    def test_auth_failure_raises_authentication_error(self):
        client = WompiClient("bad_app", "key_test", "secret_test", base_url=self.server.url)

        with self.assertRaises(AuthenticationError) as ctx:
            client.get_token()

        # Wompi answers 400 for malformed credentials; the real status is preserved.
        self.assertEqual(ctx.exception.status_code, 400)
        self.assertIn("invalid_client", str(ctx.exception))

    def test_connection_refused_raises_network_error(self):
        client = WompiClient(
            "app_test", "key_test", "secret_test",
            base_url=f"http://127.0.0.1:{free_port()}",
        )

        with self.assertRaises(NetworkError):
            client._request("GET", "/__echo")

    def test_timeout_raises_network_error(self):
        client = WompiClient(
            "app_test", "key_test", "secret_test", base_url=self.server.url, timeout=1
        )

        with self.assertRaises(NetworkError):
            client._request("GET", "/__slow")


if __name__ == "__main__":
    unittest.main()
