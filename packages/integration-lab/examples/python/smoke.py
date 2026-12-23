"""Generic Python HTTP example (standard library only).

Start the lab first:
    node packages/integration-lab/dist/cli.js start

Then run:
    python3 packages/integration-lab/examples/python/smoke.py
"""

import json
import os
import urllib.parse
import urllib.request

REST_URL = os.environ.get("LAB_REST_URL", "http://127.0.0.1:4010")
AUTH_URL = os.environ.get("LAB_AUTH_URL", "http://127.0.0.1:4011")
CLIENT_ID = os.environ.get("LAB_CLIENT_ID", "demo_client_id")
CLIENT_SECRET = os.environ.get("LAB_CLIENT_SECRET", "demo_secret")


def request(url: str, data: bytes | None = None, headers: dict[str, str] | None = None):
    req = urllib.request.Request(url, data=data, headers=headers or {}, method="POST" if data else "GET")
    with urllib.request.urlopen(req, timeout=10) as response:
        return json.loads(response.read().decode("utf-8"))


def main() -> None:
    form = urllib.parse.urlencode(
        {
            "grant_type": "client_credentials",
            "client_id": CLIENT_ID,
            "client_secret": CLIENT_SECRET,
        }
    ).encode("utf-8")
    token = request(
        f"{AUTH_URL}/connect/token",
        data=form,
        headers={"Content-Type": "application/x-www-form-urlencoded"},
    )["access_token"]

    headers = {"Content-Type": "application/json", "Authorization": f"Bearer {token}"}

    created_link = request(
        f"{REST_URL}/EnlacePago",
        data=json.dumps({"nombreProducto": "Producto de ejemplo", "monto": 2.5}).encode("utf-8"),
        headers=headers,
    )
    link = request(f"{REST_URL}/EnlacePago/{created_link['idEnlace']}", headers=headers)
    transaction = request(
        f"{REST_URL}/TransaccionCompra",
        data=json.dumps(
            {
                "monto": 2.5,
                "emailCliente": "buyer@example.invalid",
                "nombreCliente": "Buyer Example",
            }
        ).encode("utf-8"),
        headers=headers,
    )

    print(
        json.dumps(
            {
                "simulation": True,
                "linkId": link["idEnlace"],
                "amountUsd": link["monto"],
                "transactionId": transaction["idTransaccion"],
                "approved": transaction["esAprobada"],
            },
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
