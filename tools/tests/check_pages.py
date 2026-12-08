"""Serve the tools/ directory over HTTP and drive it in headless Chrome:
- every page must load with zero JS errors, console errors and failed requests
- the two new calculators must render numbers, react to input, and never show NaN/undefined
- screenshots at desktop, tablet and mobile widths are saved under tools/tests/shots/

Run: python3 tests/check_pages.py
"""
import base64
import json
import os
import subprocess
import threading
import time
import urllib.request
import http.server
import socketserver

import websocket

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHROME = "/workspace/.tools/chrome-headless-shell-linux64/chrome-headless-shell"
ENV = dict(os.environ)
ENV["LD_LIBRARY_PATH"] = ":".join([
    "/workspace/.tools/libs3/usr/lib/x86_64-linux-gnu",
    "/workspace/.tools/libs2/usr/lib/x86_64-linux-gnu",
    "/workspace/.tools/libs/usr/lib/x86_64-linux-gnu",
])
SHOTS = os.path.join(ROOT, "tests", "shots")
os.makedirs(SHOTS, exist_ok=True)

PAGES = ["index.html", "corporate-tax-uae.html", "uae-fines-calculator.html",
         "gratuity-calculator.html", "golden-visa-checker.html", "toll-calculator.html",
         "about.html", "privacy.html", "terms.html", "contact.html", "404.html"]

problems = []


def serve(port=8773):
    os.chdir(ROOT)

    class Handler(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass

    class Server(socketserver.ThreadingTCPServer):
        allow_reuse_address = True

    httpd = Server(("127.0.0.1", port), Handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def main():
    serve()
    port_cdp = 9381
    proc = subprocess.Popen([CHROME, "--no-sandbox", "--disable-gpu", f"--remote-debugging-port={port_cdp}",
                             "--remote-allow-origins=*", "--hide-scrollbars", "about:blank"], env=ENV,
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        tabs = None
        for _ in range(40):
            time.sleep(0.5)
            try:
                tabs = json.loads(urllib.request.urlopen(f"http://127.0.0.1:{port_cdp}/json/list", timeout=3).read())
                if tabs:
                    break
            except Exception:
                continue
        if not tabs:
            print("could not start chrome")
            return 1

        ws = websocket.create_connection(tabs[0]["webSocketDebuggerUrl"], timeout=40)
        counter = [0]

        def send(method, **params):
            counter[0] += 1
            ws.send(json.dumps({"id": counter[0], "method": method, "params": params}))
            while True:
                msg = json.loads(ws.recv())
                if msg.get("id") == counter[0]:
                    return msg

        send("Page.enable")
        send("Runtime.enable")
        send("Log.enable")
        send("Network.enable")

        def collect(url, seconds=2.2):
            errors = []
            send("Page.navigate", url=url)
            deadline = time.time() + seconds
            while time.time() < deadline:
                ws.settimeout(max(0.2, deadline - time.time()))
                try:
                    msg = json.loads(ws.recv())
                except Exception:
                    break
                m = msg.get("method")
                if m == "Runtime.exceptionThrown":
                    d = msg["params"]["exceptionDetails"]
                    errors.append("JS: " + (d.get("exception", {}).get("description") or d.get("text")))
                elif m == "Log.entryAdded":
                    e = msg["params"]["entry"]
                    if e.get("level") in ("error", "warning") and "favicon" not in e.get("text", ""):
                        errors.append(f"{e['level'].upper()}: {e['text']}")
                elif m == "Network.loadingFailed":
                    errors.append("NET: " + msg["params"].get("errorText", ""))
            return errors

        def js(expr):
            r = send("Runtime.evaluate", expression=expr, returnByValue=True, awaitPromise=True)
            if "exceptionDetails" in r.get("result", {}):
                return None
            return r["result"]["result"].get("value")

        def shot(name, width, height, full=False):
            send("Emulation.setDeviceMetricsOverride", width=width, height=height, deviceScaleFactor=1, mobile=width < 600)
            time.sleep(0.4)
            kwargs = {"format": "png"}
            if full:
                kwargs["captureBeyondViewport"] = True
            r = send("Page.captureScreenshot", **kwargs)
            data = r["result"].get("data")
            if data:
                path = os.path.join(SHOTS, name)
                open(path, "wb").write(base64.b64decode(data))
                print("shot:", path)
            send("Emulation.clearDeviceMetricsOverride")

        base = "http://127.0.0.1:8773/"

        for page in PAGES:
            errs = collect(base + page)
            if page == "404.html":
                # 404.html links assets by absolute path (/uae-guide/tools/...), which only
                # resolves on the real site; local resource errors there are expected.
                errs = [e for e in errs if not (e.startswith("NET:") or "Failed to load resource" in e)]
            print(("OK   " if not errs else "ERR  ") + page + ("" if not errs else " :: " + " | ".join(errs[:4])))
            problems.extend([page + ": " + e for e in errs])

        # ---- corporate tax
        collect(base + "corporate-tax-uae.html")
        amount = js("document.getElementById('ct-amount').textContent")
        rows = js("document.querySelectorAll('#ct-details div').length")
        nav = js("document.querySelectorAll('#primary-nav a').length")
        cards = js("document.querySelectorAll('.tool-card').length")
        print("ct default: amount=%r rows=%r nav=%r" % (amount, rows, nav))
        if not amount or "20,250" not in str(amount):
            problems.append("ct default (relief not elected) should be AED 20,250.00, got %r" % amount)
        if rows < 3:
            problems.append("ct detail rows missing: %r" % rows)
        if nav != 6:
            problems.append("nav should carry 6 links, got %r" % nav)

        # uncheck the relief -> 9% on 225,000 = 20,250
        js("(()=>{const c=document.getElementById('claimSBR');c.checked=false;c.dispatchEvent(new Event('change',{bubbles:true}));})()")
        time.sleep(0.3)
        amount2 = js("document.getElementById('ct-amount').textContent")
        print("ct no relief:", amount2)
        if "20,250" not in str(amount2):
            problems.append("ct without relief expected AED 20,250.00, got %r" % amount2)

        # revenue above 3m should disable the relief and still charge 20,250
        js("(()=>{const r=document.getElementById('revenue');r.value=5000000;r.dispatchEvent(new Event('input',{bubbles:true}));"
           "const c=document.getElementById('claimSBR');c.checked=true;c.dispatchEvent(new Event('change',{bubbles:true}));})()")
        time.sleep(0.3)
        flag = js("document.getElementById('ct-flag').innerText")
        if "3,000,000" not in str(flag):
            problems.append("ct revenue over 3m did not warn: %r" % flag)

        # free zone: revenue 4m, qualifying 700k at 0%, non-qualifying 100k at 9% = 9,000
        js("(()=>{const q=document.querySelector('input[name=\"entity\"][value=\"qfzp\"]');"
           "q.checked=true;q.dispatchEvent(new Event('change',{bubbles:true}));})()")
        js("(()=>{const set=(id,v)=>{const e=document.getElementById(id);e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));};"
           "set('revenue',4000000);set('taxable',800000);set('qualifying',700000);set('nonQualifying',100000);})()")
        time.sleep(0.3)
        amount3 = js("document.getElementById('ct-amount').textContent")
        visible = js("!document.getElementById('qfzp-fields').hidden")
        print("ct qfzp:", amount3, "fields visible:", visible)
        if "9,000" not in str(amount3):
            problems.append("ct QFZP expected AED 9,000.00, got %r" % amount3)
        if not visible:
            problems.append("ct QFZP fields did not appear")

        text = js("document.body.innerText")
        if "NaN" in text or "undefined" in text:
            problems.append("ct page shows NaN/undefined")

        # reload so the screenshots show the page's default state, not the test's last edit
        collect(base + "corporate-tax-uae.html", 1.5)
        shot("tools-corporate-tax-desktop.png", 1280, 1000, full=True)
        shot("tools-corporate-tax-mobile.png", 390, 844, full=True)

        # ---- fines
        collect(base + "uae-fines-calculator.html")
        ov_amount = js("document.getElementById('ov-amount').textContent")
        eid_amount = js("document.getElementById('eid-amount').textContent")
        print("fines default: overstay=%r eid=%r" % (ov_amount, eid_amount))
        if not ov_amount or "AED" not in ov_amount:
            problems.append("overstay amount not rendered: %r" % ov_amount)
        if not eid_amount or "AED" not in eid_amount:
            problems.append("EID amount not rendered: %r" % eid_amount)

        # fixed dates: 1 Oct -> 30 Dec 2026 = 90 days, 30 grace, 60 x 50 = 3,000 + 100 fee
        js("(()=>{const a=document.getElementById('ov-asof');a.value='2026-12-30';a.dispatchEvent(new Event('change',{bubbles:true}));})()")
        time.sleep(0.3)
        ov2 = js("document.getElementById('ov-amount').textContent")
        print("overstay 1 Oct -> 30 Dec:", ov2)
        if "3,100" not in str(ov2):
            problems.append("overstay expected AED 3,100.00 (3,000 + 100 fee), got %r" % ov2)

        # permit switch to visitor -> grace 0, fine 4,450 + 100
        js("(()=>{const p=document.getElementById('permit');p.value='0';p.dispatchEvent(new Event('change',{bubbles:true}));})()")
        time.sleep(0.3)
        ov3 = js("document.getElementById('ov-amount').textContent")
        ov_sub = js("document.getElementById('ov-sub').textContent")
        print("overstay visitor:", ov3, "|", ov_sub)
        if "4,600" not in str(ov3):
            problems.append("visitor overstay expected AED 4,600.00, got %r" % ov3)

        # EID: 1 Aug -> 30 Sep 2026 = 600
        js("(()=>{const e=document.getElementById('eid-expiry');e.value='2026-08-01';e.dispatchEvent(new Event('change',{bubbles:true}));"
           "const r=document.getElementById('eid-renewal');r.value='2026-09-30';r.dispatchEvent(new Event('change',{bubbles:true}));})()")
        time.sleep(0.3)
        eid2 = js("document.getElementById('eid-amount').textContent")
        print("eid 1 Aug -> 30 Sep:", eid2)
        if "600" not in str(eid2):
            problems.append("EID expected AED 600.00, got %r" % eid2)

        # cap case
        js("(()=>{const r=document.getElementById('eid-renewal');r.value='2026-11-09';r.dispatchEvent(new Event('change',{bubbles:true}));})()")
        time.sleep(0.3)
        eid3 = js("document.getElementById('eid-amount').textContent")
        if "1,000" not in str(eid3):
            problems.append("EID cap expected AED 1,000.00, got %r" % eid3)

        text = js("document.body.innerText")
        if "NaN" in text or "undefined" in text:
            problems.append("fines page shows NaN/undefined")

        collect(base + "uae-fines-calculator.html", 1.5)
        shot("tools-fines-desktop.png", 1280, 1000, full=True)
        shot("tools-fines-mobile.png", 390, 844, full=True)

        # ---- index and nav layout
        collect(base + "index.html")
        cards = js("document.querySelectorAll('.tool-card').length")
        print("index tool cards:", cards)
        if cards != 5:
            problems.append("index should show 5 tool cards, got %r" % cards)
        shot("tools-index-desktop.png", 1280, 1000, full=True)
        shot("tools-index-tablet.png", 1024, 900, full=False)
        shot("tools-index-mobile.png", 390, 844, full=False)
    finally:
        proc.terminate()

    print()
    if problems:
        print("PROBLEMS (%d):" % len(problems))
        for p in problems:
            print(" -", p)
        return 1
    print("all page checks passed")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
