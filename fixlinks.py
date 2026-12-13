"""Restore <a> tags lost when a <li> innerHTML was replaced wholesale.

  python3 fixlinks.py CURRENT ORIGINAL [--write]

Pairs <li> elements inside each <ul> by order; where the original <li> contains an <a href>
and the current one does not, wraps the current content in that link.
"""
import html
import re
import sys

cur_path, orig_path = sys.argv[1], sys.argv[2]
write = "--write" in sys.argv
cur = open(cur_path, encoding="utf-8").read()
orig = open(orig_path, encoding="utf-8").read()

UL = re.compile(r"<ul\b[^>]*>(.*?)</ul>", re.S)
LI = re.compile(r"<li\b([^>]*)>(.*?)</li>", re.S)
A = re.compile(r"<a\b([^>]*?)>(.*?)</a>", re.S)


def href_of(m):
    h = re.search(r'href="([^"]*)"', m.group(1))
    return h.group(1) if h else None


orig_uls = UL.findall(orig)
cur_uls = list(UL.finditer(cur))
fixes = 0
edits = []
for idx, m in enumerate(cur_uls):
    if idx >= len(orig_uls):
        break
    orig_lis = LI.findall(orig_uls[idx])
    cur_lis = list(LI.finditer(m.group(1)))
    if len(orig_lis) != len(cur_lis):
        continue
    for j, cl in enumerate(cur_lis):
        if "<a" in cl.group(2):
            continue
        om = A.search(orig_lis[j][1])
        if not om:
            continue
        href = href_of(om)
        if not href:
            continue
        attrs = re.sub(r'\s*href="[^"]*"', "", om.group(1)).strip()
        new_inner = '<a href="%s"%s>%s</a>' % (href, (" " + attrs if attrs else ""), cl.group(2))
        start = m.start(1) + cl.start(2)
        end = m.start(1) + cl.end(2)
        edits.append((start, end, new_inner))
        fixes += 1

if write:
    for s, e, new in sorted(edits, reverse=True):
        cur = cur[:s] + new + cur[e:]
    open(cur_path, "w", encoding="utf-8").write(cur)
print("%s: %d li links restored" % (cur_path, fixes))
