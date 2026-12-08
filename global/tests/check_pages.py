"""Serve work/global-tools over HTTP and drive it in headless Chrome:
- every page must load with zero JS errors, console errors and failed requests
- the three calculators must render numbers, react to input, and never show NaN/undefined
- screenshots at desktop and mobile widths are saved next to this test

Run: python3 tests/check_pages.py
"""
import base64
import json
import os
import re
import subprocess
import sys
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
SHOTS = os.path.join(ROOT, "browser")
os.makedirs(SHOTS, exist_ok=True)

PAGES = ["index.html", "salary-calculator.html", "fire-calculator.html",
         "freelancer-rate-calculator.html", "about.html", "privacy.html",
         "terms.html", "contact.html", "404.html"]

problems = []


def serve(port=8771):
    os.chdir(ROOT)

    class Handler(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass

    class Server(socketserver.ThreadingTCPServer):
        allow_reuse_address = True

    httpd = Server(("127.0.0.1", port), Handler)
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    return httpd


def main():
    httpd = serve()
    port_cdp = 9379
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

        def collect(url, seconds=2.5):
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

        base = "http://127.0.0.1:8771/"

        for page in PAGES:
            errs = collect(base + page)
            print(("OK   " if not errs else "ERR  ") + page + ("" if not errs else " :: " + " | ".join(errs[:4])))
            problems.extend(errs)

        # ---- salary calculator: numbers, interaction, no NaN
        collect(base + "salary-calculator.html", 2.0)
        best = js("document.getElementById('bestNet').textContent")
        cards = js("document.querySelectorAll('#cards .country-card').length")
        rows = js("document.querySelectorAll('#tableBody tr').length")
        bars = js("document.querySelectorAll('#bars .bar-row').length")
        print("salary: best=%r cards=%r rows=%r bars=%r" % (best, cards, rows, bars))
        if not best or "NaN" in str(best) or "undef" in str(best):
            problems.append("salary headline not rendered: %r" % best)
        if cards != 7 or rows != 7 or bars != 7:
            problems.append("expected 7 countries, got cards=%s rows=%s bars=%s" % (cards, rows, bars))

        js("(()=>{const s=document.getElementById('salary');s.value=50000;s.dispatchEvent(new Event('input'));})()")
        time.sleep(0.3)
        best2 = js("document.getElementById('bestNet').textContent")
        if best2 == best:
            problems.append("salary input did not change the result (%r)" % best2)
        print("salary at 50k:", best2)

        js("(()=>{const c=document.getElementById('currency');c.value='EUR';c.dispatchEvent(new Event('change'));"
           "const s=document.getElementById('usStatus');s.value='mfj';s.dispatchEvent(new Event('change'));"
           "const u=document.getElementById('us401k');u.value=10;u.dispatchEvent(new Event('input'));})()")
        time.sleep(0.3)
        eur_best = js("document.getElementById('bestNet').textContent")
        text = js("document.body.innerText")
        if "NaN" in text or "undefined" in text:
            problems.append("salary page shows NaN/undefined after interaction")
        print("salary in EUR with MFJ + 401k:", eur_best)

        # first expanded country card must contain a take-home line
        detail = js("document.querySelector('#cards .country-card .detail-list').innerText")
        if not detail or "Take-home" not in detail:
            problems.append("country detail did not render: %r" % (detail or "")[:80])

        shot("wd-salary-desktop.png", 1280, 1000, full=True)
        shot("wd-salary-mobile.png", 390, 844, full=True)

        # ---- fire calculator
        collect(base + "fire-calculator.html", 2.0)
        fv = js("document.getElementById('fvNominal').textContent")
        age = js("document.getElementById('fireAge').textContent")
        years_rows = js("document.querySelectorAll('#yearRows tr').length")
        svg = js("document.querySelectorAll('#chart svg path').length")
        print("fire: fv=%r age=%r rows=%r paths=%r" % (fv, age, years_rows, svg))
        if not fv or "NaN" in str(fv):
            problems.append("fire FV missing: %r" % fv)
        if years_rows != 21 or svg != 3:
            problems.append("fire table/chart wrong: rows=%s paths=%s" % (years_rows, svg))
        js("(()=>{const y=document.getElementById('years');y.value=10;y.dispatchEvent(new Event('input'));})()")
        time.sleep(0.3)
        fv2 = js("document.getElementById('fvNominal').textContent")
        rows2 = js("document.querySelectorAll('#yearRows tr').length")
        if fv2 == fv or rows2 != 11:
            problems.append("fire did not react: fv %r rows %r" % (fv2, rows2))
        print("fire after 10y:", fv2, rows2)
        shot("wd-fire-desktop.png", 1280, 1000, full=True)
        shot("wd-fire-mobile.png", 390, 844, full=True)

        # ---- freelancer calculator
        collect(base + "freelancer-rate-calculator.html", 2.0)
        head = js("document.getElementById('headline').textContent")
        ladder = js("document.querySelectorAll('#ladderRows tr').length")
        print("freelance: headline=%r ladder=%r" % (head, ladder))
        if not head or "NaN" in str(head):
            problems.append("freelance headline missing: %r" % head)
        if ladder < 8:
            problems.append("rate ladder too short: %s" % ladder)
        js("(()=>{const h=document.getElementById('hourly');h.value=120;h.dispatchEvent(new Event('input'));})()")
        time.sleep(0.3)
        head2 = js("document.getElementById('headline').textContent")
        if head2 == head:
            problems.append("freelance rate did not change result")
        js("document.querySelector('[data-mode=income]').click()")
        time.sleep(0.3)
        head3 = js("document.getElementById('headline').textContent")
        tgt = js("document.getElementById('targetField').hidden")
        if tgt:
            problems.append("income mode did not reveal the target field")
        if not head3 or "NaN" in str(head3):
            problems.append("income mode headline missing: %r" % head3)
        print("freelance 120/h:", head2, "| income mode:", head3)
        shot("wd-freelance-desktop.png", 1280, 1000, full=True)
        shot("wd-freelance-mobile.png", 390, 844, full=True)

        # ---- navigation and links
        collect(base + "index.html", 1.5)
        broken = js("""(()=>{const bad=[];
          document.querySelectorAll('a[href]').forEach(a=>{const h=a.getAttribute('href');
            if(h.startsWith('http')||h.startsWith('#')||h.startsWith('mailto'))return;
            if(!h.endsWith('.html')&&!h.endsWith('/'))return;
            bad.push(h);});
          return JSON.stringify(bad);})()""")
        print("internal link targets:", broken)

        ws.close()
    finally:
        proc.terminate()
        httpd.shutdown()

    if problems:
        print("\nPROBLEMS (%d):" % len(problems))
        for p in problems:
            print("  -", p)
        return 1
    print("\nall page checks passed")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
