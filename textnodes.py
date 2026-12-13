"""Apply a text-keyed map to matching text nodes and attribute values (keeps surrounding tags).

  python3 textnodes.py FILE MAP.json      # MAP: {"English text": "한국어", ...}
Matches on the unescaped, whitespace-collapsed value.
"""
import html
import json
import re
import sys

import krtool

path, mappath = sys.argv[1], sys.argv[2]
src = open(path, encoding="utf-8").read()
mp = {html.unescape(k).strip(): v for k, v in json.load(open(mappath, encoding="utf-8")).items()}
edits = []
used = set()
for m in re.finditer(r">([^<]+)<", src):
    raw = m.group(1)
    if not raw.strip():
        continue
    key = html.unescape(raw).strip()
    if key in mp:
        edits.append((m.start(1), m.end(1), krtool.esc(" " + mp[key] + " ") if raw.startswith(" ") or raw.endswith(" ") else krtool.esc(mp[key])))
        used.add(key)
for s, e, new in sorted(edits, reverse=True):
    src = src[:s] + new + src[e:]
open(path, "w", encoding="utf-8").write(src)
print("%s: %d text nodes" % (path, len(edits)), end="")
miss = [k for k in mp if k not in used]
if miss:
    print("  unmatched:", len(miss), [m[:50] for m in miss[:5]], end="")
print()
