#!/usr/bin/env python3
"""
geo_audit.py — AI search visibility (GEO/AEO) audit for a list of URLs.

Same twelve checks, same weights and the same 0-100 scale as the browser tool at
https://uae-desk.github.io/uae-guide/geo/ . Standard library only, so it runs on any
machine with Python 3.8+ and no pip install.

    python3 geo_audit.py https://example.com
    python3 geo_audit.py https://example.com https://example.org/page --md report.md
    python3 geo_audit.py --file urls.txt --json out.json --quiet

What it does: fetches the page, /robots.txt and /llms.txt over plain HTTP (the browser
tool cannot, because of CORS), parses them, scores them and prints the ranked fixes.
It reads only public pages; it does not log in, submit forms or store anything.

Rubric v1.0 · 2026-12-09 · no guarantee of rankings or citations, by design.
"""

import argparse
import gzip
import io
import json
import re
import ssl
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from html.parser import HTMLParser

UA = "UAEDeskGeoAudit/1.0 (+https://uae-desk.github.io/uae-guide/geo/)"
TIMEOUT = 20

CHECKS = [
    ("robots",  8,  "access", "robots.txt is published"),
    ("aibots",  12, "access", "AI search crawlers are allowed"),
    ("llms",    14, "access", "llms.txt follows the spec"),
    ("sitemap", 6,  "access", "Sitemap declared"),
    ("h1",      10, "page",   "One clear semantic H1"),
    ("schema",  10, "page",   "JSON-LD structured data"),
    ("faq",     8,  "page",   "FAQ / Q&A markup"),
    ("meta",    8,  "page",   "Title and description tuned"),
    ("og",      6,  "page",   "Open Graph and Twitter cards"),
    ("canon",   5,  "page",   "Canonical URL and language"),
    ("content", 7,  "page",   "Answer text in the HTML"),
    ("fresh",   6,  "page",   "Freshness signal"),
]

GROUP_LABEL = {"access": "How machines reach you", "page": "What your page says about itself"}

REAL_TYPES = {
    "Organization", "LocalBusiness", "Corporation", "Person", "OnlineBusiness",
    "ProfessionalService", "Store", "Restaurant", "Service", "Product", "Offer",
    "Article", "NewsArticle", "BlogPosting", "HowTo", "FAQPage", "WebSite",
    "SoftwareApplication", "WebApplication", "Course", "Event", "MedicalBusiness",
    "RealEstateAgent", "TravelAgency",
}

BOTS = [
    ("oai-searchbot", "OAI-SearchBot"),
    ("perplexitybot", "PerplexityBot"),
    ("claudebot", "ClaudeBot"),
    ("claude-searchbot", "Claude-SearchBot"),
    ("gptbot", "GPTBot"),
    ("googlebot", "Googlebot"),
]

FIX = {
    "robots": "Publish /robots.txt as plain text; check it returns 200, not a themed 404 page.",
    "aibots": "Remove Disallow: / for the AI search bots, or give each one a group with Allow: /.",
    "llms": "Add '# Name', a '> summary' line, then H2 sections of markdown links to your key pages.",
    "sitemap": "Add 'Sitemap: https://yourdomain.com/sitemap.xml' to robots.txt and check it returns XML.",
    "h1": "Use one <h1> holding the question a customer asks, not 'Welcome'.",
    "schema": "Add one application/ld+json block with an Organization and your page type; validate the JSON.",
    "faq": "Add 2-5 real questions with 25-60 word answers, marked up as FAQPage.",
    "meta": "Title 15-60 characters, description 50-160, both specific about what, where and for whom.",
    "og": "Add og:title, og:description, a 1200x630 og:image and twitter:card.",
    "canon": "Add <link rel=\"canonical\"> and <html lang=\"en\">.",
    "content": "Put the answer text in the HTML; JavaScript-only copy is invisible to most AI crawlers.",
    "fresh": "Add dateModified to your JSON-LD and a visible 'Updated <date>' line.",
}


# ─────────────────────────── fetching ───────────────────────────
def fetch(url):
    """Return (status, text, error). Follows redirects, decodes gzip."""
    req = urllib.request.Request(url, headers={
        "User-Agent": UA,
        "Accept": "text/html,text/plain,*/*;q=0.8",
        "Accept-Language": "en",
    })
    ctx = ssl.create_default_context()
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT, context=ctx) as r:
            raw = r.read()
            if r.headers.get("Content-Encoding") == "gzip":
                raw = gzip.GzipFile(fileobj=io.BytesIO(raw)).read()
            charset = r.headers.get_content_charset() or "utf-8"
            return r.status, raw.decode(charset, errors="replace"), None
    except urllib.error.HTTPError as e:
        return e.code, "", "HTTP %s" % e.code
    except urllib.error.URLError as e:
        return None, "", "network error: %s" % e.reason
    except Exception as e:  # noqa: BLE001 - report, don't crash the run
        return None, "", "%s: %s" % (type(e).__name__, e)


# ─────────────────────────── parsing ───────────────────────────
class PageParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.title = ""
        self.lang = ""
        self.meta = {}
        self.canonical = ""
        self.h1 = []
        self.headings = []
        self.details = 0
        self.time_dt = 0
        self.scripts = 0
        self.ld_raw = []
        self._in_title = False
        self._in_h1 = False
        self._in_h23 = False
        self._cap = []
        self._skip = 0
        self._in_ld = False
        self._ld_buf = []
        self.text_parts = []

    def handle_starttag(self, tag, attrs):
        a = {k.lower(): (v or "") for k, v in attrs}
        if tag == "html":
            self.lang = a.get("lang", "").strip()
        elif tag == "title":
            self._in_title = True
        elif tag == "meta":
            name = (a.get("name") or a.get("property") or a.get("itemprop") or "").lower()
            if name:
                self.meta[name] = a.get("content", "").strip()
        elif tag == "link":
            if "canonical" in a.get("rel", "").lower():
                self.canonical = a.get("href", "").strip()
        elif tag == "h1":
            self._in_h1 = True
            self._cap = []
        elif tag in ("h2", "h3"):
            self._in_h23 = True
            self._cap = []
            self.text_parts.append(" ")
        elif tag == "br" and (self._in_h1 or self._in_h23):
            self._cap.append(" ")
        elif tag == "details":
            self.details += 1
        elif tag == "time" and a.get("datetime"):
            self.time_dt += 1
        elif tag == "script":
            self.scripts += 1
            if a.get("type", "").lower() == "application/ld+json":
                self._in_ld = True
                self._ld_buf = []
        elif tag in ("style", "noscript", "svg"):
            self._skip += 1

    def handle_endtag(self, tag):
        if tag == "title":
            self._in_title = False
        elif tag == "h1":
            if self._in_h1:
                self.h1.append(" ".join("".join(self._cap).split()))
            self._in_h1 = False
        elif tag in ("h2", "h3"):
            if self._in_h23:
                self.headings.append(" ".join("".join(self._cap).split()))
            self._in_h23 = False
        elif tag == "script":
            if self._in_ld:
                self.ld_raw.append("".join(self._ld_buf))
                self._in_ld = False
        elif tag in ("style", "noscript", "svg"):
            self._skip = max(0, self._skip - 1)

    def handle_data(self, data):
        if self._in_title:
            self.title += data
        if self._in_ld:
            self._ld_buf.append(data)
            return
        if self._in_h1 or self._in_h23:
            self._cap.append(data)
        if not self._skip:
            self.text_parts.append(data)

    @property
    def text(self):
        return " ".join(" ".join(self.text_parts).split())


def walk_ld(node, types, dates, faq):
    if isinstance(node, list):
        for x in node:
            walk_ld(x, types, dates, faq)
        return
    if not isinstance(node, dict):
        return
    t = node.get("@type")
    ts = t if isinstance(t, list) else [t] if t else []
    for x in ts:
        if isinstance(x, str):
            types.append(x)
    if node.get("dateModified") or node.get("datePublished"):
        dates.append(True)
    if "FAQPage" in ts and isinstance(node.get("mainEntity"), list):
        faq[0] = max(faq[0], len(node["mainEntity"]))
    for v in node.values():
        if isinstance(v, (dict, list)):
            walk_ld(v, types, dates, faq)


def candidate_files(url, name):
    """Paths to try for a file, deepest directory first, then host root.

    llms.txt may sit at any path and covers the pages under it, so the most specific
    file wins. robots.txt is only authoritative at the host root, but static-site
    projects (github.io/user/repo, /blog/) usually publish one at the project root,
    so both are fetched and labelled.
    """
    p = urllib.parse.urlsplit(url)
    origin = "%s://%s" % (p.scheme, p.netloc)
    parts = [x for x in p.path.split("/") if x]
    base = parts if (p.path.endswith("/") or not parts) else parts[:-1]
    dirs = ["/" + "/".join(base[:i]) for i in range(len(base), 0, -1)]
    dirs.append("")
    return [origin + d + "/" + name for d in dirs], origin, (dirs[0] if len(dirs) > 1 else "")


def first_valid(urls):
    """Fetch each candidate in order; return (url, status, text) for the first real text file."""
    last = (urls[0], None, "")
    for u in urls:
        st, txt, err = fetch(u)
        last = (u, st, txt)
        if st == 200 and txt.strip() and not txt.lstrip().startswith("<"):
            return u, st, txt
    return last


def parse_robots(txt):
    groups, sitemaps, cur = [], [], None
    for raw in (txt or "").splitlines():
        line = re.sub(r"#.*$", "", raw).strip()
        if not line:
            continue
        m = re.match(r"^([A-Za-z][A-Za-z-]*)\s*:\s*(.*)$", line)
        if not m:
            continue
        key, val = m.group(1).lower(), m.group(2).strip()
        if key == "user-agent":
            if cur is None or cur["rules"]:
                cur = {"agents": [], "rules": []}
                groups.append(cur)
            cur["agents"].append(val.lower().split("/")[0])
        elif key in ("allow", "disallow"):
            if cur is not None:
                cur["rules"].append((key, val))
        elif key == "sitemap" and val:
            sitemaps.append(val)
    return {"groups": groups, "sitemaps": sitemaps}


def bot_verdict(robots, bot):
    own = [g for g in robots["groups"] if bot in g["agents"]]
    applied = own or [g for g in robots["groups"] if "*" in g["agents"]]
    blocked = any(t == "disallow" and p in ("/", "/*") for g in applied for (t, p) in g["rules"])
    return blocked


def parse_llms(txt):
    lines = (txt or "").lstrip("\ufeff").splitlines()
    first = next((i for i, l in enumerate(lines) if l.strip()), None)
    if first is None:
        return {"h1": False, "quote": False, "sections": 0, "sections_with_links": 0, "links": 0}
    h1 = bool(re.match(r"^#\s+\S", lines[first]))
    quote = False
    sections = with_links = links = cur = 0
    for l in lines[first + 1:]:
        if re.match(r"^##\s+", l):
            if sections and cur:
                with_links += 1
            sections += 1
            cur = 0
        else:
            found = len(re.findall(r"\[[^\]]+\]\(([^)\s]+)\)", l))
            cur += found
            links += found
            if not quote and not sections and re.match(r"^>\s*\S", l):
                quote = True
    if sections and cur:
        with_links += 1
    return {"h1": h1, "quote": quote, "sections": sections,
            "sections_with_links": with_links, "links": links}


def words(s):
    return len([w for w in (s or "").split() if w])


def clip(s, n):
    s = str(s or "")
    return s if len(s) <= n else s[: n - 1] + "…"


# ─────────────────────────── scoring ───────────────────────────
def audit(url):
    status, html, err = fetch(url)

    llms_cands, origin, deepest = candidate_files(url, "llms.txt")
    robots_cands, _, _ = candidate_files(url, "robots.txt")
    # host root is authoritative for robots.txt, so try it first
    robots_cands = [origin + "/robots.txt"] + [c for c in robots_cands if c != origin + "/robots.txt"]

    llms_url, llms_status, llms_txt = first_valid(llms_cands)
    robots_url, robots_status, robots_txt = first_valid(robots_cands)

    robots_ok = robots_status == 200 and bool(robots_txt.strip()) and not robots_txt.lstrip().startswith("<")
    llms_ok = llms_status == 200 and bool(llms_txt.strip()) and not llms_txt.lstrip().startswith("<")

    page = PageParser()
    if html:
        try:
            page.feed(html)
            page.close()
        except Exception:  # noqa: BLE001 - malformed markup still yields partial data
            pass

    types, dates, faq = [], [], [0]
    ld_errors = 0
    for block in page.ld_raw:
        try:
            walk_ld(json.loads(block), types, dates, faq)
        except json.JSONDecodeError:
            ld_errors += 1
    schema_org = any("schema.org" in b for b in page.ld_raw)

    robots = parse_robots(robots_txt) if robots_ok else None
    llms = parse_llms(llms_txt) if llms_ok else None

    r = {}   # id -> (ratio or None, note)
    notes = {}

    # 1 robots
    if not robots_ok:
        r["robots"] = (0, "no robots.txt at %s" % robots_url)
    else:
        note = "%d user-agent group(s) · read from %s" % (len(robots["groups"]), robots_url)
        if robots_url != origin + "/robots.txt":
            note += " (not the host root, so standard crawlers may ignore it)"
        r["robots"] = (1, note)

    # 2 ai bots
    if not robots_ok:
        r["aibots"] = (None, "needs robots.txt")
    else:
        allowed = [label for key, label in BOTS if not bot_verdict(robots, key)]
        blocked = [label for key, label in BOTS if bot_verdict(robots, key)]
        r["aibots"] = (len(allowed) / len(BOTS), "%d of %d AI/search crawlers allowed" % (len(allowed), len(BOTS)))
        notes["aibots_blocked"] = blocked

    # 3 llms
    if not llms_ok:
        r["llms"] = (0, "no llms.txt (tried %s)" % ", ".join(llms_cands))
    else:
        lr = (0.4 if llms["h1"] else 0) + (0.2 if llms["quote"] else 0) + (0.4 if llms["sections_with_links"] else 0)
        r["llms"] = (lr, " · ".join([
            "title ok" if llms["h1"] else "no H1 title",
            "summary ok" if llms["quote"] else "no blockquote summary",
            ("%d links in %d section(s)" % (llms["links"], llms["sections_with_links"])) if llms["sections_with_links"]
            else "no H2 section with links",
        ]))

    # 4 sitemap
    if not robots_ok:
        r["sitemap"] = (None, "needs robots.txt")
    else:
        r["sitemap"] = (1, "sitemap declared: " + robots["sitemaps"][0]) if robots["sitemaps"] else (0, "no Sitemap: line in %s" % robots_url)

    if not html:
        for cid, _, _, _ in CHECKS[4:]:
            r[cid] = (None, "page not fetched (%s)" % (err or "HTTP %s" % status))
    else:
        # 5 h1
        h1s = [h for h in page.h1 if h]
        if len(h1s) == 1:
            if words(h1s[0]) >= 3:
                r["h1"] = (1, 'one h1: "%s"' % clip(h1s[0], 70))
            else:
                r["h1"] = (0.5, 'one h1, but only "%s" - too thin' % clip(h1s[0], 40))
        elif not h1s:
            r["h1"] = (0, "no h1 at all")
        else:
            r["h1"] = (0.5, "%d h1s on one page" % len(h1s))

        # 6 schema
        if not page.ld_raw:
            r["schema"] = (0, "no application/ld+json block")
        elif ld_errors and not types:
            r["schema"] = (0.3, "JSON-LD present but does not parse")
        else:
            has_real = any(t in REAL_TYPES for t in types)
            ratio = 1 if has_real else (0.7 if schema_org else 0.45)
            if ld_errors:
                ratio = min(ratio, 0.7)
            r["schema"] = (ratio, ", ".join(types[:4]) if types else "JSON-LD without a recognised @type")

        # 7 faq
        if faq[0] >= 2:
            r["faq"] = (1, "FAQPage with %d questions" % faq[0])
        elif faq[0] == 1:
            r["faq"] = (0.7, "FAQPage with a single question")
        elif page.details >= 2:
            r["faq"] = (0.6, "%d visible Q&A blocks, no FAQPage schema" % page.details)
        elif sum(1 for h in page.headings if h.strip().endswith("?")) >= 2:
            r["faq"] = (0.5, "question headings, no FAQPage schema")
        else:
            r["faq"] = (0, "no FAQ schema and no Q&A blocks")

        # 8 meta
        title = " ".join(page.title.split())
        desc = " ".join(page.meta.get("description", "").split())
        ratio, bits = 0.0, []
        if not title:
            bits.append("no <title>")
        elif len(title) < 15:
            ratio += 0.2; bits.append("title only %d characters" % len(title))
        elif len(title) > 60:
            ratio += 0.25; bits.append("title %d characters, cut in results" % len(title))
        else:
            ratio += 0.5; bits.append("title %d characters" % len(title))
        if not desc:
            bits.append("no meta description")
        elif len(desc) < 50:
            ratio += 0.2; bits.append("description %d characters, thin" % len(desc))
        elif len(desc) > 160:
            ratio += 0.25; bits.append("description %d characters, truncated" % len(desc))
        else:
            ratio += 0.5; bits.append("description %d characters" % len(desc))
        r["meta"] = (ratio, " · ".join(bits))

        # 9 og
        og_keys = ["og:title", "og:description", "og:image", "twitter:card"]
        have = [k for k in og_keys if page.meta.get(k)]
        missing = [k for k in og_keys if not page.meta.get(k)]
        r["og"] = (len(have) / 4, "%d of 4 tags" % len(have) + (" · missing " + ", ".join(missing) if missing else ""))
        notes["og_missing"] = missing

        # 10 canonical + lang
        cr, cb = 0.0, []
        if page.canonical:
            cr += 0.5; cb.append("canonical set")
        else:
            cb.append("no canonical link")
        if page.lang:
            cr += 0.5; cb.append('lang="%s"' % page.lang)
        else:
            cb.append("no lang attribute")
        r["canon"] = (cr, " · ".join(cb))

        # 11 content
        wc = words(page.text)
        wr = 1 if wc >= 300 else 0.5 if wc >= 150 else 0
        r["content"] = (wr, "%d words of readable text in the HTML" % wc)
        notes["words"] = wc
        notes["scripts"] = page.scripts

        # 12 freshness
        text = page.text
        if dates or page.time_dt or page.meta.get("article:modified_time") or page.meta.get("article:published_time") or page.meta.get("og:updated_time"):
            r["fresh"] = (1, "date found in markup")
        elif re.search(r"(updated|last updated|reviewed|published)\s*[:\-–]?\s*(19|20)\d{2}", text, re.I):
            r["fresh"] = (0.5, "only a visible date in the text")
        else:
            r["fresh"] = (0, "no date anywhere in the markup")

    earned = possible = 0.0
    results = []
    for cid, pts, group, label in CHECKS:
        ratio, note = r.get(cid, (None, ""))
        if ratio is None:
            results.append({"id": cid, "label": label, "points": pts, "ratio": None,
                            "earned": None, "note": note})
            continue
        earned += pts * ratio
        possible += pts
        results.append({"id": cid, "label": label, "points": pts, "ratio": round(ratio, 3),
                        "earned": round(pts * ratio, 1), "note": note})

    score = round(earned / possible * 100) if possible else None
    grade = ("AI-ready" if score >= 85 else "Solid base, fixable gaps" if score >= 65
             else "Half visible" if score >= 40 else "Invisible to AI search") if score is not None else "not scored"

    return {
        "url": url,
        "final_url": url,
        "http_status": status,
        "fetched_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "score": score,
        "grade": grade,
        "earned": round(earned, 1),
        "possible": possible,
        "robots": {"status": robots_status, "bytes": len(robots_txt), "url": robots_url},
        "llms": {"status": llms_status, "bytes": len(llms_txt), "url": llms_url},
        "checks": results,
        "notes": notes,
        "fixes": [FIX[c["id"]] for c in sorted(results, key=lambda x: (x["ratio"] if x["ratio"] is not None else 1.5, -x["points"]))
                  if c["ratio"] is not None and c["ratio"] < 0.99][:5],
    }


# ─────────────────────────── output ───────────────────────────
def bar(ratio, width=10):
    if ratio is None:
        return " " * width
    full = int(round(ratio * width))
    return "█" * full + "·" * (width - full)


def print_report(rep):
    line = "=" * 72
    print(line)
    print("GEO / AEO audit  %s" % rep["url"])
    print(line)
    if rep["http_status"] is None:
        print("  page could not be fetched — nothing below the file checks is meaningful")
    print("  Score: %s / 100   %s" % (rep["score"] if rep["score"] is not None else "–", rep["grade"]))
    print("  robots.txt: %s (%s)   llms.txt: %s (%s)" % (rep["robots"]["status"], rep["robots"]["url"],
                                                          rep["llms"]["status"], rep["llms"]["url"]))
    print()
    for group in ("access", "page"):
        print("  %s" % GROUP_LABEL[group])
        for c in rep["checks"]:
            if next(x[2] for x in CHECKS if x[0] == c["id"]) != group:
                continue
            mark = "  " if c["ratio"] is None else ("OK" if c["ratio"] >= 0.99 else ("~~" if c["ratio"] > 0 else "!!"))
            pts = "  –" if c["earned"] is None else "%4.1f" % c["earned"]
            print("   %s %s %-34s %s/%d" % (mark, bar(c["ratio"]), c["label"][:34], pts, c["points"]))
            if c["note"]:
                print("        %s" % c["note"])
        print()
    if rep["notes"].get("aibots_blocked"):
        print("  Blocked crawlers: %s" % ", ".join(rep["notes"]["aibots_blocked"]))
    print("  Fix in this order:")
    for i, f in enumerate(rep["fixes"], 1):
        print("   %d. %s" % (i, f))
    print()


def to_markdown(reps):
    out = ["# GEO / AEO audit report\n",
           "Rubric v1.0 — same twelve checks as https://uae-desk.github.io/uae-guide/geo/\n"]
    for rep in reps:
        out.append("\n## %s\n" % rep["url"])
        out.append("- **Score:** %s / 100 — %s" % (rep["score"] if rep["score"] is not None else "–", rep["grade"]))
        out.append("- robots.txt: HTTP %s at %s" % (rep["robots"]["status"], rep["robots"]["url"]))
        out.append("- llms.txt: HTTP %s at %s" % (rep["llms"]["status"], rep["llms"]["url"]))
        out.append("- Checked: %s\n" % rep["fetched_at"])
        out.append("| Check | Points | Note |\n| --- | --- | --- |")
        for c in rep["checks"]:
            pts = "–" if c["earned"] is None else "%s / %d" % (c["earned"], c["points"])
            out.append("| %s | %s | %s |" % (c["label"], pts, c["note"].replace("|", "/")))
        if rep["fixes"]:
            out.append("\n**Fix first:**\n")
            for f in rep["fixes"]:
                out.append("- %s" % f)
    return "\n".join(out) + "\n"


def main(argv=None):
    ap = argparse.ArgumentParser(description="AI search visibility (GEO/AEO) audit — rubric v1.0")
    ap.add_argument("urls", nargs="*", help="URLs to audit")
    ap.add_argument("--file", help="text file with one URL per line")
    ap.add_argument("--md", help="also write a Markdown report to this path")
    ap.add_argument("--json", help="also write the full result as JSON to this path")
    ap.add_argument("--quiet", action="store_true", help="only print the summary table")
    args = ap.parse_args(argv)

    urls = list(args.urls)
    if args.file:
        with open(args.file, encoding="utf-8") as fh:
            urls += [l.strip() for l in fh if l.strip() and not l.startswith("#")]
    if not urls:
        ap.print_help()
        return 2
    urls = [u if re.match(r"^https?://", u) else "https://" + u for u in urls]

    reps, failed = [], 0
    for i, u in enumerate(urls):
        if i:
            time.sleep(1.0)  # be polite to the server
        rep = audit(u)
        if rep["score"] is None:
            failed += 1
        reps.append(rep)
        if args.quiet:
            print("%-58s %s  %s" % (u[:58], rep["score"] if rep["score"] is not None else "–", rep["grade"]))
        else:
            print_report(rep)

    if args.quiet:
        print("\n%s url(s), %s scored, %s unreachable" % (len(urls), len(urls) - failed, failed))

    if args.md:
        with open(args.md, "w", encoding="utf-8") as fh:
            fh.write(to_markdown(reps))
        print("wrote %s" % args.md)
    if args.json:
        with open(args.json, "w", encoding="utf-8") as fh:
            json.dump({"rubric_version": "1.0", "generated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                       "results": reps}, fh, ensure_ascii=False, indent=2)
        print("wrote %s" % args.json)
    return 0


if __name__ == "__main__":
    sys.exit(main())
