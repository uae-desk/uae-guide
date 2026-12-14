#!/usr/bin/env python3
"""Screenshot the live gratuity page at 390px (full page, top and tables)."""
import base64, json, os, subprocess, time, urllib.request
import websocket

CHROME = "/workspace/.tools/chrome-headless-shell-linux64/chrome-headless-shell"
ENV = dict(os.environ)
ENV["LD_LIBRARY_PATH"] = ":".join([
    "/workspace/.tools/libs3/usr/lib/x86_64-linux-gnu",
    "/workspace/.tools/libs2/usr/lib/x86_64-linux-gnu",
    "/workspace/.tools/libs/usr/lib/x86_64-linux-gnu",
])
CDP = 9419
URL = "https://uae-desk.com/tools/gratuity-calculator.html"


class C:
    def __init__(self, ws):
        self.ws, self.i = ws, 0

    def send(self, method, **params):
        self.i += 1
        mid = self.i
        self.ws.send(json.dumps({"id": mid, "method": method, "params": params}))
        while True:
            m = json.loads(self.ws.recv())
            if m.get("id") == mid:
                return m

    def js(self, expr):
        r = self.send("Runtime.evaluate", returnByValue=True, awaitPromise=True, expression=expr)
        return r.get("result", {}).get("result", {}).get("value")


def shot(c, path):
    r = c.send("Page.captureScreenshot", format="png", captureBeyondViewport=False)
    open(path, "wb").write(base64.b64decode(r["result"]["data"]))
    print("saved", path)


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
        c.send("Page.enable"); c.send("Runtime.enable")
        c.send("Emulation.setDeviceMetricsOverride", width=390, height=844, deviceScaleFactor=1, mobile=True)
        c.send("Page.navigate", url=URL)
        time.sleep(3)
        shot(c, "/workspace/browser/eosb-m1.png")
        c.js("window.scrollTo(0, 780)")
        time.sleep(0.6)
        shot(c, "/workspace/browser/eosb-m2.png")
        c.js("document.querySelectorAll('.table-wrap')[0].scrollIntoView({block:'center'})")
        time.sleep(0.6)
        shot(c, "/workspace/browser/eosb-m3.png")
        print("over:", c.js("document.documentElement.scrollWidth - document.documentElement.clientWidth"))
    finally:
        proc.terminate()


if __name__ == "__main__":
    main()
