#!/usr/bin/env python3
"""Internal broken-link check for uae-desk.com pages.

Collects same-origin href/src targets from the given live pages and requests each
once, in order, printing anything that is not 2xx/3xx.
Usage: python3 tools-verify/linkcheck.py [path ...]
"""
import re
import sys
import time
import urllib.error
import urllib.request
from urllib.parse import urljoin, urlparse

BASE = "https://uae-desk.com"
PAGES = [
    "/kr-price/", "/travel/planner.html", "/health-insurance/", "/day-pass/",
    "/korean-restaurants/", "/delivery-apps/", "/sim-voip/",
    "/tools/exchange-calculator.html", "/tools/taxi-calculator.html",
    "/tools/tax-refund.html", "/infographics/",
]
ATTR = re.compile(r'(?:href|src)\s*=\s*["\']([^"\']+)["\']', re.I)


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (uae-desk linkcheck)"})
    try:
        with urllib.request.urlopen(req, timeout=25) as r:
            return r.status, r.read(400)
    except urllib.error.HTTPError as e:
        return e.code, b""
    except Exception as e:
        return "ERR", str(e)[:80].encode()


def main():
    pages = sys.argv[1:] or PAGES
    targets = {}
    for p in pages:
        code, body = get(BASE + p)
        if code != 200:
            print("PAGE FAIL", code, p)
            continue
        html = body.decode("utf-8", "ignore")
        if len(body) >= 400:
            req = urllib.request.Request(BASE + p, headers={"User-Agent": "Mozilla/5.0"})
            html = urllib.request.urlopen(req, timeout=25).read().decode("utf-8", "ignore")
        for raw in ATTR.findall(html):
            u = raw.strip()
            if not u or u.startswith(("#", "mailto:", "tel:", "javascript:", "data:")):
                continue
            full = urljoin(BASE + p, u)
            if urlparse(full).netloc != "uae-desk.com":
                continue
            clean = full.split("#")[0]
            targets.setdefault(clean, set()).add(p)
    print(f"internal targets: {len(targets)}")
    bad = 0
    for url in sorted(targets):
        code, _ = get(url)
        if code == 200 or (isinstance(code, int) and 300 <= code < 400):
            continue
        bad += 1
        print("BROKEN", code, url, "on", sorted(targets[url])[:3])
        time.sleep(0.2)
    print("broken:", bad)


if __name__ == "__main__":
    main()
