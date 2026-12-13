"""Block-level HTML text replacement by index.

  python3 blk.py list FILE [--all]        # list blocks (default: those containing English letters)
  python3 blk.py apply FILE MAP.json      # MAP: {"b12": "<b>한국어</b> ...", ...}

A block is the outermost element whose descendants are all inline formatting, i.e. a paragraph-like
unit. Its inner HTML is replaced with the given string, tags and attributes of the element itself kept.
"""
import json
import re
import sys
from html.parser import HTMLParser

VOID = {"br", "img", "input", "meta", "link", "hr", "source", "area", "base", "col", "embed", "param", "track", "wbr"}
INLINE = {"b", "strong", "em", "i", "u", "small", "span", "a", "code", "br", "sup", "sub", "time", "abbr", "mark", "svg", "font", "big", "nobr", "s", "strike", "label"} | VOID
SKIP = {"script", "style", "textarea", "template", "head"}
CAND = {"p", "h1", "h2", "h3", "h4", "h5", "h6", "li", "td", "th", "summary", "dt", "dd", "caption",
        "figcaption", "option", "button", "label", "div", "span", "a", "title", "blockquote", "legend", "output"}
LATIN = re.compile(r"[A-Za-z]{2,}")


class Node:
    __slots__ = ("tag", "attrs", "start", "inner_start", "inner_end", "end", "children", "parent", "text")

    def __init__(self, tag, attrs, start, inner_start, parent):
        self.tag = tag
        self.attrs = attrs
        self.start = start
        self.inner_start = inner_start
        self.inner_end = None
        self.end = None
        self.children = []
        self.parent = parent
        self.text = None


class Builder(HTMLParser):
    def __init__(self, src):
        super().__init__(convert_charrefs=False)
        self.src = src
        self.line_off = [0]
        for line in src.split("\n"):
            self.line_off.append(self.line_off[-1] + len(line) + 1)
        self.root = Node("#root", {}, 0, 0, None)
        self.stack = [self.root]

    def pos(self):
        line, col = self.getpos()
        return self.line_off[line - 1] + col

    def handle_starttag(self, tag, attrs):
        p = self.pos()
        n = Node(tag, dict(attrs), p, self.src.find(">", p) + 1, self.stack[-1])
        self.stack[-1].children.append(n)
        if tag not in VOID:
            self.stack.append(n)

    def handle_startendtag(self, tag, attrs):
        p = self.pos()
        n = Node(tag, dict(attrs), p, self.src.find(">", p) + 1, self.stack[-1])
        n.inner_end = n.inner_start
        n.end = self.src.find(">", p) + 1
        self.stack[-1].children.append(n)

    def handle_endtag(self, tag):
        for i in range(len(self.stack) - 1, 0, -1):
            if self.stack[i].tag == tag:
                p = self.pos()
                n = self.stack[i]
                n.inner_end = p
                n.end = self.src.find(">", p) + 1
                del self.stack[i:]
                return

    def handle_data(self, data):
        self.stack[-1].children.append(data)


def parse(src):
    b = Builder(src)
    b.feed(src)
    b.close()
    return b.root


def raw_text(src, n):
    return re.sub(r"<[^>]+>", "", src[n.start:n.end])


def all_inline(n):
    for c in n.children:
        if isinstance(c, Node):
            if c.tag not in INLINE:
                return False
            if not all_inline(c):
                return False
    return True


def collect(root, src):
    out = []

    def walk(n):
        for c in n.children:
            if not isinstance(c, Node):
                continue
            if c.tag in SKIP:
                continue
            if c.tag in CAND and all_inline(c):
                out.append(c)
                continue
            walk(c)

    walk(root)
    return out


def cmd_list(path, only_latin):
    src = open(path, encoding="utf-8").read()
    blocks = collect(parse(src), src)
    for i, b in enumerate(blocks):
        t = re.sub(r"\s+", " ", raw_text(src, b)).strip()
        if only_latin and not LATIN.search(t):
            continue
        cls = b.attrs.get("class", "")
        sys.stdout.write("[b%d] <%s class=%s> %s\n" % (i, b.tag, cls, t[:1500]))


def cmd_apply(path, mappath):
    src = open(path, encoding="utf-8").read()
    blocks = collect(parse(src), src)
    mp = json.load(open(mappath, encoding="utf-8"))
    edits = []
    for k, v in mp.items():
        i = int(k[1:])
        b = blocks[i]
        edits.append((b.inner_start, b.inner_end, v))
    for s, e, new in sorted(edits, reverse=True):
        src = src[:s] + new + src[e:]
    open(path, "w", encoding="utf-8").write(src)
    print("replaced", len(edits), "blocks in", path)


def cmd_show(path, idxs):
    src = open(path, encoding="utf-8").read()
    blocks = collect(parse(src), src)
    for i in idxs:
        b = blocks[i]
        print("[b%d] <%s>" % (i, b.tag))
        print(src[b.inner_start:b.inner_end])
        print()


if __name__ == "__main__":
    if sys.argv[1] == "show":
        cmd_show(sys.argv[2], [int(x) for x in sys.argv[3:]])
        sys.exit(0)
    cmd = sys.argv[1]
    if cmd == "list":
        cmd_list(sys.argv[2], len(sys.argv) < 4)
    elif cmd == "apply":
        cmd_apply(sys.argv[2], sys.argv[3])
