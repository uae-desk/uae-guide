"""Extract visible text nodes / translatable attributes from an HTML file, and apply Korean replacements.

Usage:
  python3 krtool.py extract FILE OUT.json
  python3 krtool.py apply FILE MAP.json
  python3 krtool.py dump FILE        # plain text with item ids

JSON shape:
  {"text": ["...", ...],            # visible text nodes (outside script/style/comment)
   "attrs": [["tag","attr","value"], ...],
   "ko": {"text": {...idx: "..."}, "attrs": {...idx: "..."}}  # in map files: provided keys
  }
For apply, the map is a JSON object: {"t0": "한국어", "a3": "...", "raw": [["old","new"], ...]}
 - tN replaces text node N, aN replaces attr N, raw is literal source replacement.
"""
import json
import re
import sys

SKIP_BLOCKS = re.compile(r"<(script|style|textarea|pre)\b[^>]*>.*?</\1\s*>", re.S | re.I)
COMMENT = re.compile(r"<!--.*?-->", re.S)
TAG = re.compile(r"<[^>]*>")
ATTR = re.compile(r"([A-Za-z_:][-A-Za-z0-9_:.]*)\s*=\s*(\"([^\"]*)\"|'([^']*)')")
TRANSLATABLE_ATTRS = {"content", "placeholder", "aria-label", "title", "alt", "label", "data-label"}


def masked_regions(src):
    regs = []
    for m in SKIP_BLOCKS.finditer(src):
        regs.append((m.start(), m.end()))
    for m in COMMENT.finditer(src):
        regs.append((m.start(), m.end()))
    return sorted(regs)


def inside(pos, regs):
    for s, e in regs:
        if s <= pos < e:
            return True
        if s > pos:
            break
    return False


def text_nodes(src):
    regs = masked_regions(src)
    out = []
    for m in re.finditer(r">([^<]+)<", src):
        start, end = m.start(1), m.end(1)
        if inside(start, regs):
            continue
        val = m.group(1)
        if not val.strip():
            continue
        out.append((start, end, val))
    return out


def attrs_list(src):
    regs = masked_regions(src)
    out = []
    for m in TAG.finditer(src):
        if inside(m.start(), regs):
            continue
        tag = re.match(r"<\s*([A-Za-z0-9]+)", m.group(0))
        tag = tag.group(1).lower() if tag else ""
        for a in ATTR.finditer(m.group(0)):
            name = a.group(1).lower()
            if name not in TRANSLATABLE_ATTRS:
                continue
            if name == "content" and tag not in ("meta",):
                continue
            v = a.group(3) if a.group(3) is not None else a.group(4)
            if not v.strip():
                continue
            pos = m.start() + a.start(2)
            key = ""
            for kk in ("property", "name", "rel", "id"):
                km = re.search(kk + r'\s*=\s*"([^"]*)"', m.group(0))
                if km:
                    key = km.group(1)
                    break
            out.append((pos, pos + len(a.group(2)), tag + "[" + (key + "/" if key else "") + name + "]", v))
    return out


def extract(path):
    src = open(path, encoding="utf-8").read()
    tn = text_nodes(src)
    at = attrs_list(src)
    data = {
        "file": path,
        "text": [{"id": "t%d" % i, "value": v[2]} for i, v in enumerate(tn)],
        "attrs": [{"id": "a%d" % i, "what": v[2], "value": v[3]} for i, v in enumerate(at)],
    }
    json.dump(data, sys.stdout, ensure_ascii=False, indent=0)
    sys.stdout.write("\n")


LATIN = re.compile(r"[A-Za-z]{2,}")


def dump(path, only_latin=True):
    src = open(path, encoding="utf-8").read()
    tn = text_nodes(src)
    for i, v in enumerate(tn):
        val = v[2].strip()
        if only_latin and not LATIN.search(val):
            continue
        sys.stdout.write("[t%d] %s\n" % (i, val))
    sys.stdout.write("--- attrs ---\n")
    for i, v in enumerate(attrs_list(src)):
        val = v[3]
        if only_latin and not LATIN.search(val):
            continue
        sys.stdout.write("[a%d] %s = %s\n" % (i, v[2], val))


def esc(s, quote='"'):
    if quote == '"':
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def apply(path, mappath):
    src = open(path, encoding="utf-8").read()
    mp = json.load(open(mappath, encoding="utf-8"))
    tn = text_nodes(src)
    at = attrs_list(src)
    repl = []
    missing = 0
    for k, v in mp.items():
        if k.startswith("t") and k[1:].isdigit():
            i = int(k[1:])
            if i >= len(tn):
                print("OUT OF RANGE", k)
                continue
            s, e, old = tn[i]
            lead = re.match(r"\s*", old).group(0)
            tail = re.search(r"\s*$", old).group(0)
            repl.append((s, e, esc(lead + v + tail)))
        elif k.startswith("a") and k[1:].isdigit():
            i = int(k[1:])
            if i >= len(at):
                print("OUT OF RANGE", k)
                continue
            s, e, what, old = at[i]
            raw = src[s:e]
            q = raw[0]
            repl.append((s, e, q + quote_esc(v, q) + q))
        elif k == "raw":
            for old, new in v:
                cnt = src.count(old)
                if cnt == 0:
                    print("RAW NOT FOUND:", old[:80])
                    continue
                repl.append((src.find(old), src.find(old) + len(old), new))
        else:
            print("unknown key", k)
    for s, e, new in sorted(repl, reverse=True):
        src = src[:s] + new + src[e:]
    open(path, "w", encoding="utf-8").write(src)
    print("applied", len(repl), "replacements to", path)


def quote_esc(v, q):
    if q == "'":
        return v.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("'", "&#39;")
    return esc(v, '"')


if __name__ == "__main__":
    cmd = sys.argv[1]
    if cmd == "extract":
        extract(sys.argv[2])
    elif cmd == "dump":
        dump(sys.argv[2], len(sys.argv) < 4)
    elif cmd == "apply":
        apply(sys.argv[2], sys.argv[3])
