"""Generate FAQPage JSON-LD from a page's own (already Korean) <details> blocks, and fix inLanguage.

  python3 mkld.py FILE [name description]
Replaces an existing FAQPage ld+json block; if none exists and details exist, nothing is added.
Also rewrites "inLanguage":"en" to "ko" in every ld+json block.
"""
import html
import json
import re
import sys

p = sys.argv[1]
src = open(p, encoding="utf-8").read()


def text_of(fragment):
    t = re.sub(r"<[^>]+>", " ", fragment)
    t = html.unescape(t)
    return re.sub(r"\s+", " ", t).strip()


faqs = []
for m in re.finditer(r"<details[^>]*>(.*?)</details>", src, re.S):
    body = m.group(1)
    sm = re.search(r"<summary[^>]*>(.*?)</summary>", body, re.S)
    if not sm:
        continue
    q = text_of(sm.group(1))
    ans = re.sub(r"<summary[^>]*>.*?</summary>", "", body, flags=re.S)
    a = text_of(ans)
    if q and a:
        faqs.append((q, a))

blocks = list(re.finditer(r'(<script type="application/ld\+json">)(.*?)(</script>)', src, re.S))
changed = []
for i, m in enumerate(blocks):
    body = m.group(2)
    try:
        data = json.loads(body)
    except Exception:
        continue
    kind = data.get("@type")
    if kind == "FAQPage" and faqs:
        new = {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "inLanguage": "ko",
            "mainEntity": [
                {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in faqs
            ],
        }
        src = src[: m.start(2)] + "\n" + json.dumps(new, ensure_ascii=False) + "\n" + src[m.end(2):]
        changed.append("FAQPage(%d)" % len(faqs))
        break

# inLanguage fixes on remaining blocks
def fix_lang(m):
    inner = m.group(2)
    inner2 = re.sub(r'"inLanguage"\s*:\s*"en"', '"inLanguage": "ko"', inner)
    return m.group(1) + inner2 + m.group(3)


src = re.sub(r'(<script type="application/ld\+json">)(.*?)(</script>)', fix_lang, src, flags=re.S)
open(p, "w", encoding="utf-8").write(src)
print(p, "ld:", changed or "no FAQPage replaced")
