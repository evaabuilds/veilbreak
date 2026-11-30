"""Serves the demo folder at http://127.0.0.1:8899 (the shop) and http://localhost:8899 (the fake tracker).

Run from the veilbreak folder:  python demo/serve.py
"""
import functools
import http.server
from pathlib import Path

DEMO_DIR = Path(__file__).parent


class Handler(http.server.SimpleHTTPRequestHandler):
    def do_POST(self):  # the fake tracker accepts POSTs and ignores them
        self.send_response(204)
        self.end_headers()

    def log_message(self, fmt, *args):  # keep the terminal quiet
        pass


if __name__ == "__main__":
    handler = functools.partial(Handler, directory=str(DEMO_DIR))
    print("Demo shop: http://127.0.0.1:8899/shop.html  (Ctrl+C to stop)")
    http.server.ThreadingHTTPServer(("", 8899), handler).serve_forever()
