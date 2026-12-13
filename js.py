"""List and replace JS string literals by index.

  python3 js.py list FILE...            # JSON {file: [{i, v}]} for literals with English prose
  python3 js.py apply FILE MAP.json     # MAP {"s3": "한국어", ...}
"""
import json
import re
import sys

LIT = re.compile(r"'((?:[^'\\\n]|\\.)*)'|\"((?:[^\"\\\n]|\\.)*)\"")
PROSE = re.compile(r"[A-Za-z]{2,}")
SKIPVAL = re.compile(r"^(https?:|/|\.\.?/|#|[\w-]+\.(js|css|png|jpg|svg|webp|html|json|xml)$|application/|text/|[a-z]+-[A-Za-z]+$)")


def literals(src):
    """Return list of (start, end, value) for string literals outside comments (rough)."""
    out = []
    # blank out comments to avoid matching inside them, keeping length
    masked = re.sub(r"/\*.*?\*/", lambda m: " " * len(m.group(0)), src, flags=re.S)
    masked = re.sub(r"(?m)//[^\n]*", lambda m: " " * len(m.group(0)), masked)
    for m in LIT.finditer(masked):
        val = m.group(1) if m.group(1) is not None else m.group(2)
        out.append((m.start(), m.end(), val))
    return out


def is_prose(v):
    if len(v) < 6:
        return False
    if not PROSE.search(v):
        return False
    if SKIPVAL.match(v.strip()):
        return False
    if re.fullmatch(r"[\w\-\s.:#%/,()]+", v) and not re.search(r"[a-z]{3,}\s", v):
        return False
    return True


def cmd_list(files):
    res = {}
    for f in files:
        src = open(f, encoding="utf-8").read()
        rows = []
        for i, (s, e, v) in enumerate(literals(src)):
            if is_prose(v):
                rows.append({"id": "s%d" % i, "v": v})
        res[f] = rows
    json.dump(res, sys.stdout, ensure_ascii=False, indent=0)


def cmd_apply(f, mappath):
    src = open(f, encoding="utf-8").read()
    lits = literals(src)
    mp = json.load(open(mappath, encoding="utf-8"))
    edits = []
    for k, v in mp.items():
        i = int(k[1:])
        s, e, old = lits[i]
        q = src[s]
        if q == "'":
            new = "'" + v.replace("\\", "\\\\").replace("'", "\\'") + "'"
        else:
            new = '"' + v.replace("\\", "\\\\").replace('"', '\\"') + '"'
        edits.append((s, e, new))
    for s, e, new in sorted(edits, reverse=True):
        src = src[:s] + new + src[e:]
    open(f, "w", encoding="utf-8").write(src)
    print("replaced", len(edits), "strings in", f)


if __name__ == "__main__":
    if sys.argv[1] == "list":
        cmd_list(sys.argv[2:])
    else:
        cmd_apply(sys.argv[2], sys.argv[3])
