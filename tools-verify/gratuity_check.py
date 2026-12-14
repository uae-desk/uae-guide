#!/usr/bin/env python3
"""Live interaction check for the gratuity calculator at 390px."""
import json, os, subprocess, time, urllib.request
import websocket

CHROME = "/workspace/.tools/chrome-headless-shell-linux64/chrome-headless-shell"
ENV = dict(os.environ)
ENV["LD_LIBRARY_PATH"] = ":".join([
    "/workspace/.tools/libs3/usr/lib/x86_64-linux-gnu",
    "/workspace/.tools/libs2/usr/lib/x86_64-linux-gnu",
    "/workspace/.tools/libs/usr/lib/x86_64-linux-gnu",
])
CDP = 9417
URL = "https://uae-desk.com/tools/gratuity-calculator.html"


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
        c.send("Page.enable"); c.send("Runtime.enable"); c.send("Log.enable")
        c.send("Emulation.setDeviceMetricsOverride", width=390, height=844, deviceScaleFactor=1, mobile=True)
        c.send("Page.navigate", url=URL)
        time.sleep(3)
        print("overflow:", c.js("document.documentElement.scrollWidth - document.documentElement.clientWidth"))
        print("chips:", c.js("document.querySelectorAll('#presets .chip').length"))
        for i in range(5):
            c.js(f"document.querySelectorAll('#presets .chip')[{i}].click()")
            time.sleep(0.3)
            print("chip", i, "->", c.js("document.getElementById('amount').textContent"),
                  "|", c.js("document.getElementById('basic').value"),
                  "|", c.js("document.getElementById('start').value"),
                  "| flag:", c.js("document.getElementById('flag').hidden ? 'hidden' : document.getElementById('flag').textContent"))
        c.js("document.getElementById('basic').value='12000';document.getElementById('start').value='2016-01-01';document.getElementById('gratuity-form').dispatchEvent(new Event('input'))")
        time.sleep(0.3)
        print("manual 10y:", c.js("document.getElementById('amount').textContent"))
        c.js("document.getElementById('unpaid').value='400';document.getElementById('gratuity-form').dispatchEvent(new Event('input'))")
        time.sleep(0.3)
        print("unpaid 400d:", c.js("document.getElementById('amount').textContent"), "|", c.js("document.getElementById('result-sub').textContent"))
        print("faq schema questions:", c.js("document.querySelectorAll('script[type=\"application/ld+json\"]').length"),
              c.js("JSON.parse([...document.querySelectorAll('script[type=\"application/ld+json\"]')].map(s=>s.textContent).find(t=>t.includes('FAQPage'))).mainEntity.length"))
        print("share bar:", c.js("document.querySelectorAll('.uds-share').length"), "related:", c.js("document.querySelectorAll('.udr').length"))
        print("log errors:", [e["params"]["entry"].get("text", "")[:80] for e in c.events if e.get("method") == "Log.entryAdded" and e["params"]["entry"].get("level") == "error"])
    finally:
        proc.terminate()


if __name__ == "__main__":
    main()
