"""Local HTTP stub used by the test suite. It never touches the external network."""

import json
import socket
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit


def free_port() -> int:
    """Reserves a free TCP port on the loopback interface."""
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


class _StubHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *args):  # keep the test output clean
        pass

    def _record(self, body: str) -> None:
        self.server.requests.append({
            "method": self.command,
            "path": urlsplit(self.path).path,
            "query": urlsplit(self.path).query,
            "headers": {key.lower(): value for key, value in self.headers.items()},
            "body": body,
        })

    def _respond(self, status: int, payload, content_type: str = "application/json") -> None:
        if isinstance(payload, (dict, list)):
            payload = json.dumps(payload)
        if isinstance(payload, str):
            payload = payload.encode("utf-8")

        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        if payload:
            try:
                self.wfile.write(payload)
            except (BrokenPipeError, ConnectionResetError):
                pass  # the client already timed out and closed the socket

    def _handle(self) -> None:
        length = int(self.headers.get("Content-Length") or 0)
        body = self.rfile.read(length).decode("utf-8") if length else ""
        path = urlsplit(self.path).path
        self._record(body)

        if path == "/connect/token":
            if "client_id=bad_app" in body:
                # Wompi answers 400 (not 401) when the client credentials are malformed.
                self._respond(400, {
                    "error": "invalid_client",
                    "error_description": "Malformed client credentials",
                })
                return
            self._respond(200, {
                "access_token": "stub-access-token",
                "expires_in": 3600,
                "token_type": "Bearer",
            })
            return

        if path == "/__echo":
            self._respond(200, {
                "method": self.command,
                "path": path,
                "query": urlsplit(self.path).query,
                "headers": {key.lower(): value for key, value in self.headers.items()},
                "body": body,
            })
            return

        if path.startswith("/__status/"):
            suffix = path[len("/__status/"):]
            if suffix.endswith("-plain"):
                self._respond(int(suffix[:-len("-plain")]), "this is not json", content_type="text/plain")
                return
            code = int(suffix)
            self._respond(code, {"status": code, "mensaje": f"stub error {code}"})
            return

        if path == "/__empty":
            self._respond(200, "")
            return

        if path == "/__slow":
            time.sleep(2)
            self._respond(200, {"ok": True})
            return

        if path == "/EnlacePago" and self.command == "POST":
            self._respond(200, {"idEnlace": "lnk_stub_1", "urlEnlace": "https://s.wompi.sv/stub/lnk_stub_1"})
            return

        if path == "/EnlacePago" and self.command == "GET":
            self._respond(200, {"PaginaActual": 1, "CantidadPorPagina": 20, "Total": 0, "Resultados": []})
            return

        if path == "/TransaccionCompra" and self.command == "POST":
            self._respond(200, {"idTransaccion": "tx_stub_1"})
            return

        if path == "/TransaccionCompra" and self.command == "GET":
            self._respond(200, {"PaginaActual": 1, "CantidadPorPagina": 20, "Total": 0, "Resultados": []})
            return

        if path.startswith("/EnlacePago/") and self.command == "GET":
            self._respond(200, {"idEnlace": path.rsplit("/", 1)[-1]})
            return

        if path.startswith("/TransaccionCompra/") and self.command == "GET":
            self._respond(200, {"idTransaccion": path.rsplit("/", 1)[-1]})
            return

        self._respond(404, {"mensaje": f"stub: no route for {self.command} {path}"})

    do_GET = _handle
    do_POST = _handle
    do_PUT = _handle
    do_PATCH = _handle
    do_DELETE = _handle


class StubServer:
    """Runs the stub on a free loopback port in a background thread."""

    def __init__(self):
        self._httpd = ThreadingHTTPServer(("127.0.0.1", 0), _StubHandler)
        self._httpd.requests = []
        self._thread = threading.Thread(target=self._httpd.serve_forever, daemon=True)
        self._thread.start()

    @property
    def url(self) -> str:
        host, port = self._httpd.server_address[:2]
        return f"http://{host}:{port}"

    @property
    def requests(self):
        return list(self._httpd.requests)

    def clear(self) -> None:
        del self._httpd.requests[:]

    def last_request(self, method: str, path: str):
        matches = [
            request for request in self._httpd.requests
            if request["method"] == method and request["path"] == path
        ]
        if not matches:
            raise AssertionError(f"the stub never received {method} {path}")
        return matches[-1]

    def stop(self) -> None:
        self._httpd.shutdown()
        self._httpd.server_close()
        self._thread.join(timeout=5)
