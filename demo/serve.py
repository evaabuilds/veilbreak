"""Serves the demo folder at http://127.0.0.1:8899 (the shop) and http://localhost:8899 (the fake tracker).

Run from the veilbreak folder:  python demo/serve.py
"""
import functools
import http.server
import json
from pathlib import Path

DEMO_DIR = Path(__file__).parent


# Fake "leaky" API answers for the Shadow API Map demo (all data is made up).
FAKE_API = {
    "/api/users/1042": {"id": 1042, "name": "Demo User", "email": "demo.user@example.com",
                        "phone": "+91 9000000000", "aadhaar": "1234 5678 9010", "city": "Bhopal"},
    "/api/orders": {"orders": [{"id": 77, "item": "Headphones", "total": 1499}]},
}


class Handler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        path = self.path.split("?")[0]
        if path in FAKE_API:
            body = json.dumps(FAKE_API[path]).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()

    def do_POST(self):  # the fake tracker accepts POSTs and ignores them
        self.send_response(204)
        self.end_headers()

    def log_message(self, fmt, *args):  # keep the terminal quiet
        pass


if __name__ == "__main__":
    handler = functools.partial(Handler, directory=str(DEMO_DIR))
    print("Demo shop: http://127.0.0.1:8899/shop.html  (Ctrl+C to stop)")
    http.server.ThreadingHTTPServer(("", 8899), handler).serve_forever()
