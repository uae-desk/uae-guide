"""Replace the JSON-LD blocks of an HTML file in order.

  python3 setld.py FILE NEW.json     # NEW.json: ["{...}", "{...}", ...] one per existing ld+json block
"""
import json
import re
import sys

p = sys.argv[1]
src = open(p, encoding="utf-8").read()
new = json.load(open(sys.argv[2], encoding="utf-8"))
blocks = list(re.finditer(r'(<script type="application/ld\+json">)(.*?)(</script>)', src, re.S))
if len(new) != len(blocks):
    print("WARN: %d new vs %d existing blocks" % (len(new), len(blocks)))
for m, body in zip(reversed(blocks), reversed(new)):
    src = src[: m.start()] + m.group(1) + "\n" + body + "\n" + m.group(3) + src[m.end():]
open(p, "w", encoding="utf-8").write(src)
for body in new:
    json.loads(body)
print("set", min(len(new), len(blocks)), "ld+json blocks in", p)
