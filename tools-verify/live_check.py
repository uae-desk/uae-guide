#!/usr/bin/env python3
"""Live check of uae-desk.com at 390px: horizontal overflow, console errors, presets.

Usage: python3 tools-verify/live_check.py [base_url] [path ...]
"""
import json
import os
import subprocess
import sys
import time
import urllib.request

import websocket

CHROME = "/workspace/.tools/chrome-headless-shell-linux64/chrome-headless-shell"
ENV = dict(os.environ)
ENV["LD_LIBRARY_PATH"] = ":".join([
    "/workspace/.tools/libs3/usr/lib/x86_64-linux-gnu",
    "/workspace/.tools/libs2/usr/lib/x86_64-linux-gnu",
    "/workspace/.tools/libs/usr/lib/x86_64-linux-gnu",
])
CDP = 9415

PAGES = [
    "/kr-price/", "/travel/planner.html", "/health-insurance/", "/day-pass/",
    "/korean-restaurants/", "/delivery-apps/", "/sim-voip/",
    "/tools/exchange-calculator.html", "/tools/taxi-calculator.html",
    "/tools/tax-refund.html", "/infographics/", "/",
]


class C:
    def __init__(self, ws):
        self.ws, self.i, self.events = ws, 0, []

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
            return "EXC:" + str(res["exceptionDetails"].get("text"))
        return res.get("result", {}).get("value")


def main():
    base = sys.argv[1] if len(sys.argv) > 1 else "https://uae-desk.com"
    paths = sys.argv[2:] or PAGES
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
        c = C(websocket.create_connection(tabs[0]["webSocketDebuggerUrl"], timeout=30))
        c.send("Page.enable")
        c.send("Runtime.enable")
        c.send("Log.enable")
        c.send("Emulation.setDeviceMetricsOverride", width=390, height=844,
               deviceScaleFactor=1, mobile=True)
        bad = 0
        for p in paths:
            c.events = []
            c.send("Page.navigate", url=f"{base}{p}")
            time.sleep(3)
            errs = []
            for e in c.events:
                if e.get("method") == "Runtime.exceptionThrown":
                    errs.append("exception:" + str(e["params"]["exceptionDetails"].get("text")))
                if e.get("method") == "Log.entryAdded":
                    en = e["params"]["entry"]
                    if en.get("level") == "error":
                        t = en.get("text", "")
                        if "googleads" in t or "googletagmanager" in t or "adsbygoogle" in t:
                            continue  # ad blocker / third-party, not this page
                        errs.append("log:" + t[:100])
            over = c.js("document.documentElement.scrollWidth - document.documentElement.clientWidth")
            aeo = c.js("(()=>{const e=document.querySelector('.aeo-def');return e?1:0})()")
            line = f"{p:40s} over={over:>3} errors={len(errs)} aeo={aeo}"
            if isinstance(over, int) and over > 0:
                bad += 1
            if errs:
                bad += 1
                line += "  " + str(errs[:2])
            print(line)
            if "taxi" in p:
                c.js("document.querySelectorAll('#presets .chip')[1].click()")
                time.sleep(0.4)
                print("    taxi presets:", c.js("document.querySelectorAll('#presets .chip').length"),
                      "->", c.js("document.getElementById('total').textContent"))
            if "exchange" in p:
                time.sleep(1)
                c.js("document.querySelectorAll('#scenes .chip')[1].click()")
                time.sleep(0.4)
                print("    exchange scene ->", c.js("document.getElementById('amount').value"),
                      c.js("document.getElementById('out-aed').textContent"))
            if "tax-refund" in p:
                c.js("document.querySelectorAll('#scenes .chip')[3].click()")
                time.sleep(0.3)
                print("    tax scene ->", c.js("document.getElementById('amount').value"),
                      c.js("document.getElementById('refund').textContent"))
        print("\nissues:", bad)
    finally:
        proc.terminate()


if __name__ == "__main__":
    main()
