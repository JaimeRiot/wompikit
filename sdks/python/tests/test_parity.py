import re
import unittest

from wompikit import WompiClient

from stub_server import StubServer

UUID_V4 = re.compile(
    r"^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$"
)


class TestParity(unittest.TestCase):
    """Header, idempotency and pagination parity with the TypeScript SDK."""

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

    def test_defaults(self):
        self.assertEqual(self.client.audience, "wompi_api")
        self.assertEqual(self.client.timeout, 60)
        self.assertEqual(self.client.auth_url, self.server.url)
        self.assertEqual(self.client.api_url, self.server.url)

    def test_auth_request_sends_audience_and_accept(self):
        self.client.get_token()

        request = self.server.last_request("POST", "/connect/token")
        self.assertEqual(request["headers"]["accept"], "application/json")
        self.assertEqual(
            request["headers"]["content-type"], "application/x-www-form-urlencoded"
        )
        self.assertIn("audience=wompi_api", request["body"])
        self.assertIn("grant_type=client_credentials", request["body"])

    def test_auth_request_uses_the_configured_audience(self):
        client = WompiClient(
            "app_test", "key_test", "secret_test",
            base_url=self.server.url, audience="custom_audience",
        )

        client.get_token()

        self.assertIn("audience=custom_audience", self.server.last_request("POST", "/connect/token")["body"])

    def test_get_request_sends_accept_without_content_type(self):
        self.client.payment_links.get("lnk_1")

        request = self.server.last_request("GET", "/EnlacePago/lnk_1")
        self.assertEqual(request["headers"]["accept"], "application/json")
        self.assertEqual(request["headers"]["authorization"], "Bearer stub-access-token")
        self.assertNotIn("content-type", request["headers"])
        self.assertNotIn("idempotency-key", request["headers"])

    def test_create_sends_json_content_type_and_generated_idempotency_key(self):
        self.client.payment_links.create({
            "identificadorEnlaceComercio": "order-101",
            "monto": 25.00,
            "nombreProducto": "SaaS Pro Subscription",
            "formaPago": {"permitirTarjetaCreditoDebido": True},
        })

        request = self.server.last_request("POST", "/EnlacePago")
        self.assertEqual(request["headers"]["content-type"], "application/json")
        self.assertRegex(request["headers"]["idempotency-key"], UUID_V4)

    def test_create_uses_a_custom_idempotency_key(self):
        self.client.transactions.create({"monto": 10.0}, idempotency_key="my-own-key")

        request = self.server.last_request("POST", "/TransaccionCompra")
        self.assertEqual(request["headers"]["idempotency-key"], "my-own-key")

    def test_each_write_request_gets_its_own_idempotency_key(self):
        self.client.payment_links.create({"monto": 1.0})
        first = self.server.last_request("POST", "/EnlacePago")["headers"]["idempotency-key"]

        self.client.payment_links.create({"monto": 2.0})
        second = self.server.last_request("POST", "/EnlacePago")["headers"]["idempotency-key"]

        self.assertNotEqual(first, second)

    def test_pagination_uses_wompi_query_parameters(self):
        self.client.payment_links.list(page=2, page_size=10)
        self.assertEqual(
            self.server.last_request("GET", "/EnlacePago")["query"],
            "PaginaActual=2&CantidadPorPagina=10",
        )

        self.client.transactions.list(page=3, page_size=5)
        self.assertEqual(
            self.server.last_request("GET", "/TransaccionCompra")["query"],
            "PaginaActual=3&CantidadPorPagina=5",
        )

    def test_pagination_defaults(self):
        self.client.payment_links.list()
        self.assertEqual(
            self.server.last_request("GET", "/EnlacePago")["query"],
            "PaginaActual=1&CantidadPorPagina=20",
        )


if __name__ == "__main__":
    unittest.main()
