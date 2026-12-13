"""Set head metadata in Korean for one page.

  python3 sethead.py FILE MAP.json
MAP keys (any subset): title, description, og_title, og_desc, twitter_title, twitter_desc,
og_image_alt, site_name, rss_title, lang (default ko), locale (default ko_KR)

Also sets <html lang="ko">, adds og:locale, and adds the Pretendard font links if missing.
"""
import json
import re
import sys

path, mappath = sys.argv[1], sys.argv[2]
mp = json.load(open(mappath, encoding="utf-8"))
src = open(path, encoding="utf-8").read()


def esc(v):
    return v.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")


report = []


def set_meta(prop, value, is_name=False):
    global src
    attr = "name" if is_name else "property"
    pat = re.compile(r'(<meta %s="%s" content=")([^"]*)(")' % (attr, re.escape(prop)))
    if pat.search(src):
        src = pat.sub(lambda m: m.group(1) + esc(value) + m.group(3), src, count=1)
        report.append(prop)
    else:
        report.append("MISSING " + prop)


if "title" in mp:
    m = re.search(r"<title>(.*?)</title>", src, re.S)
    if m:
        src = src[: m.start(1)] + esc(mp["title"]) + src[m.end(1):]
        report.append("title")

if "description" in mp:
    set_meta("description", mp["description"], True)
for key, prop in (("og_title", "og:title"), ("og_desc", "og:description"), ("og_image_alt", "og:image:alt"), ("site_name", "og:site_name")):
    if key in mp:
        set_meta(prop, mp[key])
for key, prop in (("twitter_title", "twitter:title"), ("twitter_desc", "twitter:description")):
    if key in mp:
        if re.search(r'<meta name="%s"' % re.escape(prop), src):
            set_meta(prop, mp[key], True)
        else:
            src = src.replace('<meta name="twitter:card"', '<meta name="%s" content="%s">\n<meta name="twitter:card"' % (prop, esc(mp[key])), 1)
            report.append(prop + " (added)")

if "rss_title" in mp:
    pat = re.compile(r'(<link rel="alternate" type="application/rss\+xml" title=")([^"]*)(")')
    if pat.search(src):
        src = pat.sub(lambda m: m.group(1) + esc(mp["rss_title"]) + m.group(3), src, count=1)
        report.append("rss_title")

lang = mp.get("lang", "ko")
src = re.sub(r'<html lang="[^"]*"', '<html lang="%s"' % lang, src, count=1)

if 'property="og:locale"' not in src:
    anchor = re.search(r'<meta name="twitter:card"[^>]*>', src)
    tag = '<meta property="og:locale" content="%s">' % mp.get("locale", "ko_KR")
    if anchor:
        src = src[: anchor.end()] + "\n" + tag + src[anchor.end():]
    else:
        src = src.replace("</head>", tag + "\n</head>", 1)
    report.append("og:locale (added)")

if "pretendard" not in src:
    links = ('<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>\n'
             '<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">')
    src = src.replace("</head>", links + "\n</head>", 1)
    report.append("font links")

open(path, "w", encoding="utf-8").write(src)
print(path, "->", ", ".join(report))
