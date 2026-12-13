"""Apply a text-keyed translation map to every block whose plain text matches exactly.

  python3 common.py FILE MAP.json   # MAP: {"English plain text": "Korean innerHTML", ...}
"""
import html
import json
import re
import sys

import blk

path, mappath = sys.argv[1], sys.argv[2]
src = open(path, encoding="utf-8").read()
mp = {html.unescape(k): v for k, v in json.load(open(mappath, encoding="utf-8")).items()}
blocks = blk.collect(blk.parse(src), src)
edits = []
used = set()
for b in blocks:
    t = html.unescape(re.sub(r"\s+", " ", blk.raw_text(src, b)).strip())
    if t in mp:
        edits.append((b.inner_start, b.inner_end, mp[t]))
        used.add(t)
for s, e, new in sorted(edits, reverse=True):
    src = src[:s] + new + src[e:]
open(path, "w", encoding="utf-8").write(src)
print("%s: %d blocks" % (path, len(edits)), end="")
miss = [k for k in mp if k not in used]
if miss:
    print("  unmatched:", len(miss), [m[:40] for m in miss[:6]], end="")
print()
