#!/usr/bin/env python3
"""Local pre-deploy check for uae-desk.com: 390px overflow, console errors, one-click presets.

Serves /workspace/work-uaeguide on 127.0.0.1, drives chrome-headless-shell over CDP.
Usage: python3 tools-verify/predeploy_check.py [url_path ...]
"""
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
PORT = 8765
CDP = 9413


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def serve():
    h = functools.partial(Handler, directory=ROOT)
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(("127.0.0.1", PORT), h) as httpd:
        httpd.serve_forever()


class CDPClient:
    def __init__(self, ws):
        self.ws = ws
        self.i = 0
        self.events = []

    def send(self, method, **params):
        self.i += 1
        mid = self.i
        self.ws.send(json.dumps({"id": mid, "method": method, "params": params}))
        while True:
            m = json.loads(self.ws.recv())
            if m.get("id") == mid:
                return m
            self.events.append(m)

    def js(self, expr):
        r = self.send("Runtime.evaluate", returnByValue=True, awaitPromise=True, expression=expr)
        res = r.get("result", {})
        if res.get("exceptionDetails"):
            return {"error": res["exceptionDetails"].get("text"), "detail": str(res["exceptionDetails"])[:400]}
        return res.get("result", {}).get("value")


def main():
    paths = sys.argv[1:] or [
        "/tools/taxi-calculator.html",
        "/tools/exchange-calculator.html",
        "/tools/tax-refund.html",
        "/kr-price/",
        "/travel/planner.html",
    ]
    t = threading.Thread(target=serve, daemon=True)
    t.start()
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
        c = CDPClient(websocket.create_connection(tabs[0]["webSocketDebuggerUrl"], timeout=30))
        c.send("Page.enable")
        c.send("Runtime.enable")
        c.send("Log.enable")
        c.send("Emulation.setDeviceMetricsOverride", width=390, height=844,
               deviceScaleFactor=1, mobile=True)
        for path in paths:
            c.events = []
            c.send("Page.navigate", url=f"http://127.0.0.1:{PORT}{path}")
            time.sleep(2.5)
            errs = []
            for e in c.events:
                if e.get("method") == "Runtime.exceptionThrown":
                    errs.append("exception: " + str(e["params"]["exceptionDetails"].get("text")))
                if e.get("method") == "Log.entryAdded":
                    en = e["params"]["entry"]
                    if en.get("level") == "error":
                        errs.append("log: " + en.get("text", "")[:120])
            shape = c.js("""(()=>{
              const de=document.documentElement;
              return JSON.stringify({vw:de.clientWidth, scroll:de.scrollWidth,
                over: Math.max(0, de.scrollWidth-de.clientWidth)})})()""")
            print(f"\n=== {path}")
            print("  layout:", shape, " console errors:", len(errs), errs[:3])
            if "taxi" in path:
                print("  presets:", c.js("document.querySelectorAll('#presets .chip').length"))
                print("  before:", c.js("document.getElementById('total').textContent"))
                c.js("document.querySelectorAll('#presets .chip')[0].click()")
                time.sleep(0.4)
                print("  after chip0:", c.js("document.getElementById('total').textContent"),
                      "|", c.js("document.getElementById('total-krw').textContent"))
                print("  after chip5:", c.js("document.querySelectorAll('#presets .chip')[5].click(), document.getElementById('total').textContent"))
            if "exchange" in path:
                time.sleep(1.5)
                print("  scenes:", c.js("document.querySelectorAll('#scenes .chip').length"))
                print("  amount before:", c.js("document.getElementById('amount').value"))
                c.js("document.querySelectorAll('#scenes .chip')[1].click()")
                time.sleep(0.4)
                print("  after family chip:", c.js("document.getElementById('amount').value"),
                      "| unit:", c.js("document.querySelector('input[name=unit]:checked').value"),
                      "| AED out:", c.js("document.getElementById('out-aed').textContent"),
                      "| cmp:", c.js("document.getElementById('cmp-summary').textContent.slice(0,80)"))
                c.js("document.querySelectorAll('#scenes .chip')[2].click()")
                time.sleep(0.4)
                print("  after AED chip:", c.js("document.getElementById('amount').value"),
                      "| unit:", c.js("document.querySelector('input[name=unit]:checked').value"),
                      "| KRW out:", c.js("document.getElementById('out-krw').textContent"))
            if "tax-refund" in path:
                print("  scenes:", c.js("document.querySelectorAll('#scenes .chip').length"))
                c.js("document.querySelectorAll('#scenes .chip')[1].click()")
                time.sleep(0.3)
                print("  after 3-tag chip:", c.js("document.getElementById('amount').value"),
                      c.js("document.getElementById('tags').value"),
                      "|", c.js("document.getElementById('refund').textContent"),
                      "|", c.js("document.getElementById('verdict').textContent"))
            aeo = c.js("""(()=>{const e=document.querySelector('.aeo-def');
              if(!e) return 'MISSING';
              const r=e.getBoundingClientRect();
              return JSON.stringify({text:e.textContent.replace(/\\s+/g,' ').slice(0,110), top:Math.round(r.top), w:Math.round(r.width)})})()""")
            print("  aeo-def:", aeo)
    finally:
        proc.terminate()


if __name__ == "__main__":
    main()
