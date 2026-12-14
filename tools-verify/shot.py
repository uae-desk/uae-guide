#!/usr/bin/env python3
"""Screenshot helper (local http server + chrome-headless-shell over CDP).
Usage: python3 tools-verify/shot.py <path> <width> <outfile> [full|top]
"""
import base64
import functools
import http.server
import json
import os
import socketserver
import subprocess
import sys
import threading
import time
import urllib.request

import websocket

ROOT = "/workspace/work-uaeguide"
CHROME = "/workspace/.tools/chrome-headless-shell-linux64/chrome-headless-shell"
ENV = dict(os.environ)
ENV["LD_LIBRARY_PATH"] = ":".join([
    "/workspace/.tools/libs3/usr/lib/x86_64-linux-gnu",
    "/workspace/.tools/libs2/usr/lib/x86_64-linux-gnu",
    "/workspace/.tools/libs/usr/lib/x86_64-linux-gnu",
])
PORT = 8766
CDP = 9414


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def serve():
    h = functools.partial(Handler, directory=ROOT)
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(("127.0.0.1", PORT), h) as httpd:
        httpd.serve_forever()


def main():
    path, width, out = sys.argv[1], int(sys.argv[2]), sys.argv[3]
    mode = sys.argv[4] if len(sys.argv) > 4 else "top"
    threading.Thread(target=serve, daemon=True).start()
    proc = subprocess.Popen([CHROME, "--no-sandbox", "--disable-gpu",
                             f"--remote-debugging-port={CDP}", "--remote-allow-origins=*",
                             "--hide-scrollbars", "about:blank"],
                            env=ENV, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        tabs = None
        for _ in range(60):
            time.sleep(0.4)
            try:
                tabs = json.loads(urllib.request.urlopen(f"http://127.0.0.1:{CDP}/json/list", timeout=3).read())
                if tabs:
                    break
            except Exception:
                pass
        ws = websocket.create_connection(tabs[0]["webSocketDebuggerUrl"], timeout=30)
        i = 0

        def send(method, **params):
            nonlocal i
            i += 1
            ws.send(json.dumps({"id": i, "method": method, "params": params}))
            while True:
                m = json.loads(ws.recv())
                if m.get("id") == i:
                    return m

        send("Page.enable")
        send("Emulation.setDeviceMetricsOverride", width=width, height=900,
             deviceScaleFactor=1, mobile=width < 600)
        send("Page.navigate", url=f"http://127.0.0.1:{PORT}{path}")
        time.sleep(2.5)
        params = {"format": "png", "captureBeyondViewport": mode == "full"}
        r = send("Page.captureScreenshot", **params)
        with open(out, "wb") as fh:
            fh.write(base64.b64decode(r["result"]["data"]))
        print("saved", out)
    finally:
        proc.terminate()


if __name__ == "__main__":
    main()
