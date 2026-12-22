import unittest
import json
from wompikit.webhooks import verify_webhook, compute_webhook_signature
from wompikit.errors import WebhookSignatureError

class TestWebhooks(unittest.TestCase):
    def setUp(self):
        self.secret = "whsec_test_secret_12345"
        self.payload_dict = {
            "Evento": "TransaccionExitosa",
            "IdTransaccion": "tx_998877",
            "Monto": 45.0,
            "Moneda": "USD",
        }
        self.payload_str = json.dumps(self.payload_dict)

    def test_verify_valid_signature(self):
        signature = compute_webhook_signature(self.payload_str, self.secret)
        event = verify_webhook(self.payload_str, signature, self.secret)
        self.assertEqual(event["IdTransaccion"], "tx_998877")
        self.assertEqual(event["Monto"], 45.0)

    def test_reject_tampered_payload(self):
        signature = compute_webhook_signature(self.payload_str, self.secret)
        tampered_str = json.dumps({**self.payload_dict, "Monto": 999.0})
        with self.assertRaises(WebhookSignatureError):
            verify_webhook(tampered_str, signature, self.secret)

    def test_reject_invalid_secret(self):
        signature = compute_webhook_signature(self.payload_str, self.secret)
        with self.assertRaises(WebhookSignatureError):
            verify_webhook(self.payload_str, signature, "wrong-secret")

    def test_reject_signed_non_object_payload(self):
        for payload in ("null", "[]", "123", '"text"', "true"):
            with self.subTest(payload=payload):
                signature = compute_webhook_signature(payload, self.secret)
                with self.assertRaises(WebhookSignatureError):
                    verify_webhook(payload, signature, self.secret)

if __name__ == "__main__":
    unittest.main()
