import http.server
from pathlib import Path
import socket
import struct
import subprocess
import threading
import unittest


class ReadinessTest(unittest.TestCase):
    def verify(self, *, reset_once=False, issue_cookie=True):
        requests = []

        class Handler(http.server.BaseHTTPRequestHandler):
            def do_GET(self):
                requests.append(("GET", self.path))
                if reset_once and len(requests) == 1:
                    self.connection.setsockopt(socket.SOL_SOCKET, socket.SO_LINGER, struct.pack("ii", 1, 0))
                    self.connection.close()
                    return
                self.send_response(200)
                self.end_headers()

            def do_POST(self):
                requests.append((
                    "POST", self.path, self.headers.get("Origin"),
                    self.headers.get("Content-Type"),
                    self.rfile.read(int(self.headers.get("Content-Length", 0))),
                ))
                self.send_response(200)
                if issue_cookie:
                    self.send_header("Set-Cookie", "tourpass-session=" + "a" * 64 + "; HttpOnly")
                self.end_headers()

            def log_message(self, *args):
                pass

        server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        script = (Path(__file__).parents[1] / "deploy/deploy-container.sh").read_text()
        verify = "verify_container() {" + script.split("verify_container() {", 1)[1].split("\n}", 1)[0] + "\n}"
        address = f"127.0.0.1:{server.server_port}"
        try:
            result = subprocess.run(
                ["bash", "-c", f"set -euo pipefail\n{verify}\nLISTEN_ADDR={address}\nAPP_ORIGIN=https://app.example\nverify_container"],
                capture_output=True, text=True, timeout=15,
            )
            self.assertEqual(requests[:-1], [("GET", "/")] * (2 if reset_once else 1))
            self.assertEqual(requests[-1], (
                "POST", "/api/trpc/session.start", "https://app.example", "application/json", b"{}",
            ))
            return result
        finally:
            server.shutdown()
            server.server_close()
            thread.join()

    def test_connection_reset_during_startup_is_retried(self):
        result = self.verify(reset_once=True)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_success_without_session_cookie_fails_readiness(self):
        self.assertNotEqual(self.verify(issue_cookie=False).returncode, 0)


if __name__ == "__main__":
    unittest.main()
