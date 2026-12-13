"""Report English prose left in an HTML page (blocks, attrs, JSON-LD, JS files it loads)."""
import json
import re
import sys

import blk
import js

ALLOW = re.compile(r"^(AED|UAE|DIFC|ADGM|MOHRE|DEWS|KHDA|ADEK|RERA|DMT|TAQA|DEWA|Empower|Tasleem|Salik|Darb|Ejari|IFZA|SHAMS|DMCC|GPT|Claude|Gemini|Grok|DeepSeek|WPS|PINT-AE|TRC|FIRE|IB|MOE|RT|kWh|CO2|XML|VS|INR|USD|GBP|EUR|SAR|kWh|BRL|PHP|EGP|PKR)\b")
LATIN_WORD = re.compile(r"\b[A-Za-z]{3,}\b")


def strip_allowed(t):
    t = ALLOW.sub(" ", t)
    return t


def main(path):
    src = open(path, encoding="utf-8").read()
    print("==", path)
    blocks = blk.collect(blk.parse(src), src)
    n = 0
    for i, b in enumerate(blocks):
        t = re.sub(r"\s+", " ", blk.raw_text(src, b)).strip()
        if LATIN_WORD.search(strip_allowed(t)) and not re.search(r"[\uac00-\ud7a3]", t) or (
            LATIN_WORD.search(strip_allowed(t)) and len(re.findall(r"\b[a-z]{3,}\b", t)) > 2
        ):
            print("  [b%d] %s" % (i, t[:160]))
            n += 1
    # attrs / title
    import krtool
    for i, (s, e, what, v) in enumerate(krtool.attrs_list(src)):
        if LATIN_WORD.search(strip_allowed(v)) and len(re.findall(r"\b[a-z]{3,}\b", v)) > 1:
            print("  [a%d] %s = %s" % (i, what, v[:120]))
            n += 1
    # js files referenced
    for m in re.finditer(r'<script[^>]+src="([^"]+)"', src):
        p = m.group(1)
        if p.startswith("http"):
            continue
        fp = (path.rsplit("/", 1)[0] + "/" + p) if not p.startswith("/") else p[1:]
        try:
            jsrc = open(fp, encoding="utf-8").read()
        except OSError:
            continue
        left = [v for i, (s, e, v) in enumerate(js.literals(jsrc)) if js.is_prose(v)]
        if left:
            print("  JS %s: %d prose literals" % (fp, len(left)))
            n += len(left)
    print("  remaining:", n)


if __name__ == "__main__":
    for p in sys.argv[1:]:
        main(p)
