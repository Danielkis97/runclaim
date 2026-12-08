"""Single-port reverse proxy that lets one ngrok tunnel reach both Metro
(JS bundle) and the FastAPI backend.

Listens on 0.0.0.0:8090 and dispatches:
  /api/<rest>      ->  http://127.0.0.1:8000/<rest>
  everything else  ->  http://127.0.0.1:8081/<as-is>

Why: ngrok free tier allows only one public endpoint per session, so we
multiplex both dev servers behind one URL. The mobile .env then points
EXPO_PUBLIC_API_BASE_URL at "<ngrok-url>/api" and Metro is served from
the root.
"""

from __future__ import annotations

import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib import request as urlrequest
from urllib.error import HTTPError, URLError

LISTEN_PORT = 8090
METRO_BASE = "http://127.0.0.1:8081"
API_BASE = "http://127.0.0.1:8000"
HOP_BY_HOP = {
    "connection",
    "keep-alive",
    "proxy-authenticate",
    "proxy-authorization",
    "te",
    "trailers",
    "transfer-encoding",
    "upgrade",
    "host",
    "content-length",
}


class ProxyHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def do_request(self) -> None:
        path = self.path or "/"
        if path.startswith("/api/"):
            target_base = API_BASE
            forward_path = path[len("/api"):] or "/"
        elif path == "/api":
            target_base = API_BASE
            forward_path = "/"
        else:
            target_base = METRO_BASE
            forward_path = path

        target_url = target_base + forward_path
        method = self.command
        body_len = int(self.headers.get("Content-Length") or 0)
        body = self.rfile.read(body_len) if body_len > 0 else None

        headers = {k: v for k, v in self.headers.items() if k.lower() not in HOP_BY_HOP}
        # Forward the ngrok-Host so the backend can build correct URLs.
        req = urlrequest.Request(target_url, data=body, headers=headers, method=method)
        try:
            with urlrequest.urlopen(req, timeout=120) as resp:
                self._write_response(resp.status, resp.headers.items(), resp.read())
        except HTTPError as exc:
            content = exc.read() if hasattr(exc, "read") else b""
            self._write_response(exc.code, exc.headers.items() if exc.headers else [], content)
        except URLError as exc:
            msg = f"[dev-proxy] upstream {target_url} unreachable: {exc}".encode()
            self._write_response(502, [("Content-Type", "text/plain")], msg)

    def _write_response(self, status: int, header_items, body: bytes) -> None:
        self.send_response(status)
        sent_content_length = False
        for k, v in header_items:
            if k.lower() in HOP_BY_HOP:
                continue
            if k.lower() == "content-length":
                sent_content_length = True
            self.send_header(k, v)
        if not sent_content_length:
            self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if body:
            self.wfile.write(body)

    do_GET = do_request
    do_POST = do_request
    do_PUT = do_request
    do_PATCH = do_request
    do_DELETE = do_request
    do_OPTIONS = do_request
    do_HEAD = do_request

    def log_message(self, fmt: str, *args) -> None:  # quieter than default
        sys.stderr.write(f"[dev-proxy] {fmt % args}\n")


def main() -> None:
    server = ThreadingHTTPServer(("0.0.0.0", LISTEN_PORT), ProxyHandler)
    print(f"[dev-proxy] listening on 0.0.0.0:{LISTEN_PORT}")
    print(f"[dev-proxy]   /api/*  -> {API_BASE}")
    print(f"[dev-proxy]   /*       -> {METRO_BASE}")
    threading.Thread(target=server.serve_forever, daemon=False).start()


if __name__ == "__main__":
    main()
