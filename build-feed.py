#!/usr/bin/env python3
"""Build the RSS 2.0 feeds for this site (uae-desk.github.io/uae-guide/).

Writes:
  feed.xml          (whole site: English calculators + Korean settlement guides)
  tools/feed.xml    (UAE Tools Desk: English calculators)
  global/feed.xml   (World Pay Desk: English global calculators)
  feed-items.json   (pubDate memory: path -> first publication date)

Run with no arguments from anywhere; feeds are written next to this file.

    python3 build-feed.py

New pages do not need to be listed by hand: every URL in sitemap.xml that is
not excluded below becomes an item automatically, taking its title and meta
description from the page itself and its first publication date from
git log (then frozen in feed-items.json). So the daily publishing action only
has to keep sitemap.xml current, rerun this script, and commit the feeds.
The curated lists below still win for pages where the longer hand-written
summary reads better.
"""
import html
import json
import os
import re
import subprocess
from datetime import datetime, timezone, timedelta
from xml.sax.saxutils import escape

BASE = "https://uae-desk.github.io/uae-guide/"
ROOT = os.path.dirname(os.path.abspath(__file__))

# Feed readers and the WebSub hub in work/rss/ping.py use this to hear about
# new items as soon as the feed is republished.
WEBSUB_HUBS = ["https://pubsubhubbub.appspot.com/"]
REPO = ROOT
DUBAI = timezone(timedelta(hours=4))

BUILD = datetime.now(DUBAI).replace(microsecond=0)


def rfc822(dt):
    return dt.strftime("%a, %d %b %Y %H:%M:%S %z")


def item(title, path, desc_html, cats, dt):
    return {"title": title, "path": path, "desc": desc_html, "cats": cats, "dt": dt}


# Pages deployed through 2026-12-09. Kept in a separate list because they come first in the
# feeds, and the tools feed carries all of them except the Korean infographics gallery.
NEW_ITEMS = [
    item(
        "UAE 데이터 인포그래픽 8종 | 프리존 3년 비용·두바이 vs 아부다비·무세금 연봉 (2026)",
        "infographics/",
        "<p>UAE Desk가 라이브 계산기로 다시 계산한 데이터 인포그래픽 8종. 프리존 3년 총비용, 두바이 vs 아부다비 가족 5년, 한국 vs UAE 실수령, 순수익률, 은행 금리 함정. 1080×1350 카드 한 장씩.</p>",
        ["한국어", "인포그래픽", "데이터"],
        datetime(2026, 12, 9, 8, 1, tzinfo=DUBAI),
    ),
    item(
        "UAE living cost 2026: Dubai vs Abu Dhabi budget calculator",
        "living-cost/",
        "<p>What a household really spends in Dubai or Abu Dhabi: rent, 5% housing fee, DEWA or TAQA bills, cooling, schools, cars and help — and what is left.</p>",
        ["Cost of living", "Budget", "Relocation"],
        datetime(2026, 12, 9, 7, 43, tzinfo=DUBAI),
    ),
    item(
        "Holiday Home vs Annual Lease Calculator — Dubai & Abu Dhabi",
        "holiday-home/",
        "<p>What a Dubai or Abu Dhabi flat keeps as a short-let after DET permit, Tourism Dirham, Airbnb's 15.5% fee, management and furniture — against a 12-month lease.</p>",
        ["Property", "Short-let", "Rental"],
        datetime(2026, 12, 9, 7, 19, tzinfo=DUBAI),
    ),
    item(
        "UAE Family Visa Cost 2026: Spouse, Children, Parents",
        "family-visa/",
        "<p>Family visa cost in Dubai and Abu Dhabi for 2026: every fee per person, the salary you need, the documents, and the 60-day deadline after landing.</p>",
        ["Immigration", "Residency", "Family"],
        datetime(2026, 12, 9, 7, 1, tzinfo=DUBAI),
    ),
    item(
        "Rent vs Buy in Dubai & Abu Dhabi: Break-Even Year",
        "rent-vs-buy/",
        "<p>See the year buying overtakes renting in Dubai or Abu Dhabi: DLD 4% or DARI 2% fees, mortgage interest, service charges and the return you give up.</p>",
        ["Property", "Mortgages", "Cost of living"],
        datetime(2026, 12, 9, 6, 46, tzinfo=DUBAI),
    ),
    item(
        "Dubai & Abu Dhabi Car Cost: Buy vs Rent vs Lease",
        "car-cost/",
        "<p>Three years of a car in Dubai or Abu Dhabi: depreciation, flat-rate loan interest, insurance, RTA or TAMM fees, servicing, fuel and Salik, side by side.</p>",
        ["Motoring", "Cost of living"],
        datetime(2026, 12, 9, 6, 44, tzinfo=DUBAI),
    ),
    item(
        "UAE School Fees: 5-Year Cost & Allowance Calculator",
        "school-cost/",
        "<p>Five years of school fees in Dubai or Abu Dhabi: KHDA and ADEK fee ladders, sibling discounts, bus and joining costs — and the allowance that covers only part.</p>",
        ["Schools", "Family", "Cost of living"],
        datetime(2026, 12, 9, 6, 42, tzinfo=DUBAI),
    ),
    item(
        "UAE Bank Interest, Salary Bonus & Fee-Leakage Calculator (2026)",
        "bank-yield/",
        "<p>Compare UAE bank savings rates, salary-transfer cashback and minimum-balance fees on your own salary and savings. See the year-one net gain for Wio, Mashreq, ADIB, RAKBANK, FAB, Emirates NBD and ADCB — including the fee that silently eats the interest.</p>",
        ["Banking", "Savings", "Pay"],
        datetime(2026, 12, 9, 6, 42, tzinfo=DUBAI),
    ),
    item(
        "UAE Tax Residency (TRC) 183-Day & 90-Day Eligibility Calculator (2026)",
        "tax-residency/",
        "<p>Test the UAE 183-day and 90-day tax residency rules, count your days abroad, and see the FTA TRC fee and the documents you need. Free, browser-only.</p>",
        ["Tax", "Residency", "TRC"],
        datetime(2026, 12, 9, 6, 0, tzinfo=DUBAI),
    ),
]

TOOLS_ITEMS = [
    item(
        "UAE Corporate Tax in 2026: 9% Above AED 375,000, and Small Business Relief Extended to 2029",
        "tools/corporate-tax-uae.html",
        "<p>0% on the first AED 375,000 of taxable income, 9% above it, and Small Business Relief now runs to tax periods ending on or before 31 December 2029 under Ministerial Decision No. 131 of 2026. Free zone companies split Qualifying Income at 0% from everything else at 9%. Work out the bill, the effective rate and the de minimis test.</p>",
        ["Tax", "Small business", "Free zones"],
        datetime(2026, 12, 9, 2, 20, tzinfo=DUBAI),
    ),
    item(
        "UAE Overstay and Emirates ID Fines in 2026: AED 50 a Day, and How the Grace Period Works",
        "tools/uae-fines-calculator.html",
        "<p>Overstaying costs AED 50 for every day after your permit's grace period ends, with no ceiling; a late Emirates ID renewal costs AED 20 a day after 30 days, capped at AED 1,000. Grace runs 0 to 180 days depending on the permit category. Enter your dates and see the exact balance.</p>",
        ["Immigration", "Fines", "Residency"],
        datetime(2026, 12, 9, 2, 15, tzinfo=DUBAI),
    ),
    item(
        "UAE Gratuity Calculator: 21 Days, Then 30, Capped at Two Years",
        "tools/gratuity-calculator.html",
        "<p>End-of-service gratuity under Federal Decree-Law No. 33 of 2021: 21 days of basic pay for each of the first five years, 30 days after that, capped at two years' wages, and nothing under one year of service. Enter basic salary and dates for the exact figure.</p>",
        ["Employment", "Gratuity"],
        datetime(2026, 12, 9, 1, 40, tzinfo=DUBAI),
    ),
    item(
        "UAE Golden Visa Checker 2026: AED 30,000 Basic Salary or AED 2 Million Property",
        "tools/golden-visa-checker.html",
        "<p>The two routes that cover most applicants, the fees that follow (about AED 2,856.75 for the ten-year permit), and the points where a file fails — basic pay rather than package, six months of bank statements, a share that must itself reach AED 2 million in Dubai.</p>",
        ["Residency", "Golden Visa"],
        datetime(2026, 12, 9, 1, 38, tzinfo=DUBAI),
    ),
    item(
        "Salik and Darb Toll Cost 2026: What a Dubai or Abu Dhabi Commute Really Costs",
        "tools/toll-calculator.html",
        "<p>Dubai's Salik charges AED 6 at peak and AED 4 off-peak per gate, with a daily cap; Abu Dhabi's Darb charges AED 4 per crossing in the 07:00-09:00 and 15:00-19:00 windows and nothing outside them. Enter your gates and days for the monthly and yearly number.</p>",
        ["Motoring", "Cost of living"],
        datetime(2026, 12, 9, 1, 36, tzinfo=DUBAI),
    ),
]

GLOBAL_ITEMS = [
    item(
        "$100,000 Salary in 7 Countries: Why the UAE Keeps $40,371 More Than Germany",
        "global/salary-calculator.html",
        "<p>One gross salary, seven take-home figures on 2026 rate tables: the UAE $100,000, the US $79,180, Singapore $77,923, Australia $73,465, the UK $71,719, Canada $69,604 and Germany $59,629. Every band, allowance and contribution is shown country by country, with the source named.</p>",
        ["Pay", "Tax", "Relocation"],
        datetime(2026, 12, 9, 2, 0, tzinfo=DUBAI),
    ),
    item(
        "Compound Interest and FIRE Calculator: What Monthly Investing Becomes",
        "global/fire-calculator.html",
        "<p>Project a portfolio year by year with reinvested S&amp;P 500 dividends, inflation-adjusted value, and the FIRE number and age your savings rate actually reaches. Assumptions and historical return series are printed beside the result.</p>",
        ["Investing", "FIRE"],
        datetime(2026, 12, 9, 1, 55, tzinfo=DUBAI),
    ),
    item(
        "Freelance Hourly Rate Calculator: Rate to Salary and Back",
        "global/freelancer-rate-calculator.html",
        "<p>Turn an hourly or day rate into a real annual income, or work out what you must charge to take home a target salary once unbillable hours, expenses and leave are counted. Both directions, with the working shown.</p>",
        ["Freelancing", "Pay"],
        datetime(2026, 12, 9, 1, 50, tzinfo=DUBAI),
    ),
]

GUIDE_ITEMS = [
    item(
        "아부다비 가족비자 2026: 한국 서류 MOFA 인증과 체류자격 변경",
        "guide-visa.html",
        "<p>AED 4,000 기본급 요건(주거 제공 시 3,000), 외교부 영사확인 → 주한 UAE 대사관 → MOFA로 이어지는 4단계 인증과 수수료, 실제로 반려되는 지점 6가지, 관광·방문비자에서 체류자격 변경이 되는 경우와 안 되는 경우를 2026년 12월 기준으로 정리했습니다.</p>",
        ["비자", "가족", "한국어"],
        datetime(2026, 12, 9, 1, 25, tzinfo=DUBAI),
    ),
    item(
        "두바이 프리존 법인설립 2026: 실제 비용과 법인세 0%의 조건",
        "guide-business.html",
        "<p>\"AED 12,500부터\"에 비자가 포함되지 않는 이유, Meydan·IFZA·DMCC·ADGM의 공개 가격, 라이선스 뒤에 붙는 이민·사무실 비용, 그리고 0%가 성립하는 QFZP 요건과 제외 활동, 계좌 개설에서 걸리는 지점까지.</p>",
        ["법인설립", "프리존", "한국어"],
        datetime(2026, 12, 9, 1, 22, tzinfo=DUBAI),
    ),
    item(
        "아부다비 가족 정착 첫 90일: 빌라 렌트·국제학교·운전기사",
        "guide-living.html",
        "<p>Tawtheeq, 수표, 관리비, chiller, AMC까지 임대차 계약 전 체크리스트, 국제학교 입학 준비 순서, Tadbeer를 통한 운전기사·가사도우미 채용 구조와 비용, 방문 튜터 구인 시 확인할 것.</p>",
        ["생활", "주거", "한국어"],
        datetime(2026, 12, 9, 1, 18, tzinfo=DUBAI),
    ),
    item(
        "UAE 중고차 침수·사고차 피하는 법: 사고이력 조회와 검수",
        "guide-car.html",
        "<p>RTA 기술 상태 리포트, MOI·경찰 사고 조회, EVG 조회의 범위, 3자 검수(PPI), 그리고 한국어 검수 리포트 900 AED와 구매 대행 3,000 AED의 진행 방식.</p>",
        ["차량", "구매", "한국어"],
        datetime(2026, 12, 9, 1, 15, tzinfo=DUBAI),
    ),
    item(
        "아부다비·두바이 현지 실사·대행: 전시회 참관부터 매장 유통 조사까지",
        "guide-biz-support.html",
        "<p>ADIPEC·GITEX 등 전시회 대리 참관과 자료 수거, 한국 브랜드 매장·유통 실사, 바이어 실존 확인, 차량 검수, 부동산 현장 실사의 범위와 4단계 진행 방식, 공개 가격표.</p>",
        ["실사", "B2B", "한국어"],
        datetime(2026, 12, 9, 1, 12, tzinfo=DUBAI),
    ),
    item(
        "한국 브랜드 UAE 진출 패키지: 바이어 리스트와 매장 실사",
        "guide-buyer.html",
        "<p>매장 매대 실사(가격·진열·경쟁사), 현지 유통사·바이어 후보 리스트, 영문 1차 컨택, 샘플 전달까지 묶은 B2B 패키지의 범위와 가격.</p>",
        ["B2B", "유통", "한국어"],
        datetime(2026, 12, 9, 1, 10, tzinfo=DUBAI),
    ),
]


def render(channel):
    out = ['<?xml version="1.0" encoding="UTF-8"?>']
    out.append('<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">')
    out.append("  <channel>")
    out.append("    <title>%s</title>" % escape(channel["title"]))
    out.append("    <link>%s</link>" % escape(channel["link"]))
    out.append("    <description>%s</description>" % escape(channel["description"]))
    out.append("    <language>%s</language>" % channel["language"])
    out.append("    <copyright>%s</copyright>" % escape("Copyright 2026 UAE Desk"))
    out.append("    <lastBuildDate>%s</lastBuildDate>" % rfc822(BUILD))
    out.append("    <generator>uae-desk static feed builder</generator>")
    out.append("    <docs>https://www.rssboard.org/rss-specification</docs>")
    out.append("    <ttl>720</ttl>")
    out.append('    <atom:link href="%s" rel="self" type="application/rss+xml"/>' % escape(channel["self"]))
    for hub in WEBSUB_HUBS:
        out.append('    <atom:link rel="hub" href="%s"/>' % escape(hub))
    out.append("")
    for it in channel["items"]:
        url = BASE + it["path"]
        out.append("    <item>")
        out.append("      <title>%s</title>" % escape(it["title"]))
        out.append("      <link>%s</link>" % escape(url))
        out.append('      <guid isPermaLink="true">%s</guid>' % escape(url))
        out.append("      <pubDate>%s</pubDate>" % rfc822(it["dt"]))
        for c in it["cats"]:
            out.append("      <category>%s</category>" % escape(c))
        out.append("      <description>%s</description>" % escape(it["desc"]))
        out.append("    </item>")
        out.append("")
    out.append("  </channel>")
    out.append("</rss>")
    return "\n".join(out) + "\n"


# ---------------------------------------------------------------------------
# Auto-discovery from sitemap.xml
# ---------------------------------------------------------------------------

STATE_FILE = os.path.join(ROOT, "feed-items.json")

# Not articles: legal and contact boilerplate, and the sub-pages of the two
# separate products that happen to live in this repository.
EXCLUDE_SUFFIX = (
    "about.html", "privacy.html", "terms.html", "contact.html",
    "refunds.html", "support.html", "how-it-works.html",
)
EXCLUDE_PREFIX = ("astro/", "pet-aura/")
EXCLUDE_EXACT = {"", "store/embed/"}

# The tools feed carries English calculators only.
TOOLS_EXCLUDE_EXACT = {"infographics/", "podcast/", "store/"}
TOOLS_EXCLUDE_PREFIX = ("global/",)

CATEGORY_HINTS = [
    ("gratuity", "Employment"), ("freelance", "Freelancing"),
    ("invoice", "Invoicing"), ("freezone", "Company setup"),
    ("golden", "Residency"), ("visa", "Residency"), ("residency", "Tax"),
    ("fine", "Fines"), ("toll", "Motoring"), ("car", "Motoring"),
    ("school", "Education"), ("bank", "Banking"), ("yield", "Banking"),
    ("rent", "Property"), ("roi", "Property"), ("holiday", "Property"),
    ("salary", "Pay"), ("sim", "Pay"), ("living-cost", "Cost of living"),
    ("cost", "Cost of living"), ("tax", "Tax"), ("ai-", "AI"),
    ("geo", "SEO"), ("sniper", "Auctions"), ("podcast", "Podcast"),
]


def load_state():
    if os.path.exists(STATE_FILE):
        with open(STATE_FILE, encoding="utf-8") as f:
            return json.load(f)
    return {}


def save_state(state):
    with open(STATE_FILE, "w", encoding="utf-8") as f:
        json.dump(dict(sorted(state.items())), f, ensure_ascii=False, indent=2)
        f.write("\n")


def sitemap_paths():
    with open(os.path.join(ROOT, "sitemap.xml"), encoding="utf-8") as f:
        xml = f.read()
    return [m[len(BASE):] if m.startswith(BASE) else m
            for m in re.findall(r"<loc>\s*([^<]+?)\s*</loc>", xml)]


def html_file(rel):
    if rel.endswith(".html"):
        return os.path.join(ROOT, rel)
    return os.path.join(ROOT, rel, "index.html")


def page_meta(rel):
    """Title, meta description and <html lang> read from the page itself."""
    try:
        with open(html_file(rel), encoding="utf-8", errors="replace") as f:
            head = f.read(30000)
    except OSError:
        return "", "", ""
    m = re.search(r"<title>(.*?)</title>", head, re.S)
    title = html.unescape(m.group(1)).strip() if m else ""
    d = re.search(r'<meta\s+name="description"\s+content="([^"]*)"', head)
    desc = html.unescape(d.group(1)).strip() if d else ""
    lang = re.search(r'<html[^>]*\blang="([^"]*)"', head)
    return title, desc, (lang.group(1) if lang else "")


def git_added(rel):
    """The date the page first entered git, used as its first pubDate."""
    try:
        out = subprocess.run(
            ["git", "log", "--diff-filter=A", "--format=%aI", "--", rel],
            cwd=ROOT, capture_output=True, text=True, check=False,
        ).stdout.strip().splitlines()
    except OSError:
        out = []
    if out:
        return out[-1]
    return BUILD.replace(hour=9, minute=0, second=0).isoformat()


def auto_items(state):
    """One item per sitemap URL that the curated lists do not already cover."""
    known = {it["path"] for it in NEW_ITEMS + TOOLS_ITEMS + GLOBAL_ITEMS + GUIDE_ITEMS}
    found = []
    for rel in sitemap_paths():
        if rel in known or rel in EXCLUDE_EXACT or rel.startswith(EXCLUDE_PREFIX):
            continue
        if rel.endswith(EXCLUDE_SUFFIX):
            continue
        title, desc, lang = page_meta(rel)
        if not title:
            print("  skip (no page or title):", rel)
            continue
        if rel not in state:
            state[rel] = git_added(rel)
            print("  new page in feed:", rel, state[rel])
        dt = datetime.fromisoformat(state[rel])
        if lang.lower().startswith("ko"):
            cats = ["한국어", "가이드"]
        else:
            cats = list(dict.fromkeys(n for k, n in CATEGORY_HINTS if k in rel))[:3]
            cats.append("UAE")
        body = "<p>%s</p>" % desc if desc else "<p>%s</p>" % html.escape(title)
        found.append(item(title, rel, body, cats, dt))
    return found


CHANNEL_DEFS = [
    {
        "file": "feed.xml",
        "self": BASE + "feed.xml",
        "title": "UAE Desk — UAE guides and calculators",
        "link": BASE,
        "description": "Free, dated answers to the money and paperwork questions of living in the UAE: corporate tax and Small Business Relief, overstay and Emirates ID fines, gratuity, the Golden Visa, Salik and Darb tolls, take-home pay across seven countries, tax residency, bank yield, car cost, rent vs buy, school fees, family visas, holiday homes and household budgets — plus Korean-language settlement and due-diligence guides for Abu Dhabi and Dubai, and the infographics gallery.",
        "language": "en",
    },
    {
        "file": "tools/feed.xml",
        "self": BASE + "tools/feed.xml",
        "title": "UAE Tools Desk — UAE tax, fines, visa and pay calculators",
        "link": BASE + "tools/",
        "description": "Free English calculators for the UAE, each with the law or tariff behind it and the date it was checked: 9% corporate tax and Small Business Relief, overstay and Emirates ID fines, end-of-service gratuity, Golden Visa eligibility and fees, Salik and Darb tolls, and — newest — tax residency, bank yield, three-year car cost, rent vs buy, school fees, family visas, holiday homes and household budgets.",
        "language": "en",
    },
    {
        "file": "global/feed.xml",
        "self": BASE + "global/feed.xml",
        "title": "World Pay Desk — pay, tax and wealth calculators",
        "link": BASE + "global/",
        "description": "Free calculators for what a salary is worth in seven countries, what monthly investing becomes over decades, and what an hourly rate really earns once the unbillable hours are counted. 2026 rate tables, sources named, everything runs in your browser.",
        "language": "en",
    },
]


if __name__ == "__main__":
    state = load_state()
    everything = sorted(
        NEW_ITEMS + TOOLS_ITEMS + GLOBAL_ITEMS + GUIDE_ITEMS + auto_items(state),
        key=lambda it: it["dt"], reverse=True,
    )
    tools_items = [
        it for it in everything
        if it["path"] not in TOOLS_EXCLUDE_EXACT
        and not it["path"].startswith(TOOLS_EXCLUDE_PREFIX)
        and "한국어" not in it["cats"]
    ]
    items_for = {
        "feed.xml": everything,
        "tools/feed.xml": tools_items,
        "global/feed.xml": [it for it in everything if it["path"].startswith("global/")],
    }
    save_state(state)
    for ch in CHANNEL_DEFS:
        ch = dict(ch, items=items_for[ch["file"]])
        path = os.path.join(REPO, ch["file"])
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8") as f:
            f.write(render(ch))
        print("wrote", os.path.relpath(path, REPO), len(ch["items"]), "items")
