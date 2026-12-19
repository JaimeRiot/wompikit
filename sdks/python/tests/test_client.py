import unittest
from wompikit import WompiClient
from wompikit.errors import ValidationError

class TestClient(unittest.TestCase):
    def test_client_initialization_defaults(self):
        client = WompiClient("app_1", "key_1", "sec_1", region="sv")
        self.assertEqual(client.region, "sv")
        self.assertEqual(client.default_currency, "USD")
        self.assertEqual(client.api_url, "https://api.wompi.sv")
        self.assertEqual(client.auth_url, "https://id.wompi.sv")

    def test_client_gt_region(self):
        client = WompiClient("app_1", "key_1", "sec_1", region="gt")
        self.assertEqual(client.region, "gt")
        self.assertEqual(client.default_currency, "GTQ")
        self.assertEqual(client.api_url, "https://api.wompi.gt")

    def test_client_pa_region(self):
        client = WompiClient("app_1", "key_1", "sec_1", region="pa")
        self.assertEqual(client.region, "pa")
        self.assertEqual(client.default_currency, "USD")
        self.assertEqual(client.api_url, "https://api.wompi.pa")

    def test_client_missing_credentials(self):
        with self.assertRaises(ValidationError):
            WompiClient("", "", "")

if __name__ == "__main__":
    unittest.main()
