"""Extract inline <script> (no src, not ld+json) bodies to temp files and splice them back.

  python3 inline.py extract PAGE [tag]
  python3 inline.py inject PAGE [tag]
Temp files: kr/tmp/<slug>.s0.js, .s1.js ...
"""
import os
import re
import sys

MODE = sys.argv[1]
PAGE = sys.argv[2]
TAG = sys.argv[3] if len(sys.argv) > 3 else re.sub(r"[^a-z0-9]+", "_", PAGE.lower())[-40:]
TMP = os.path.join("kr/tmp")
os.makedirs(TMP, exist_ok=True)
src = open(PAGE, encoding="utf-8").read()
pat = re.compile(r'(<script(?![^>]*ld\+json)(?![^>]*\bsrc=)[^>]*>)(.*?)(</script>)', re.S)
blocks = list(pat.finditer(src))
if MODE == "extract":
    for i, m in enumerate(blocks):
        p = "%s/%s.s%d.js" % (TMP, TAG, i)
        body = m.group(2)
        # keep leading newline out so line numbers roughly match
        open(p, "w", encoding="utf-8").write(body)
        print(p, len(body))
else:
    new = src
    for i, m in enumerate(reversed(blocks)):
        idx = len(blocks) - 1 - i
        p = "%s/%s.s%d.js" % (TMP, TAG, idx)
        if not os.path.exists(p):
            print("missing", p)
            continue
        body = open(p, encoding="utf-8").read()
        new = new[: m.start(2)] + body + new[m.end(2):]
    open(PAGE, "w", encoding="utf-8").write(new)
    print("injected", len(blocks), "inline scripts into", PAGE)
