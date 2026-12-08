"""Runs the production tax engine (assets/tax-engine.js) in QuickJS and checks it against
hand-computed figures derived from the published 2026 rate tables.

Every EXPECTED value below was calculated by hand from the cited statute/table, not produced by
the engine, so a mismatch means the engine is wrong (or the hand figure is - then both get checked
against the source again).
"""
import json
import os
import sys

import quickjs

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENGINE = os.path.join(ROOT, "assets", "tax-engine.js")

ctx = quickjs.Context()
ctx.eval(open(ENGINE, encoding="utf-8").read())


def result(code, gross, opt=None):
    raw = ctx.eval("JSON.stringify(WPTax.result(%s, %s, %s))" % (
        json.dumps(code), json.dumps(gross), json.dumps(opt or {})))
    return json.loads(raw)


def close(a, b, tol=0.75):
    return abs(a - b) <= tol


failures = []
checks = 0


def expect(label, actual, expected, tol=0.75):
    global checks
    checks += 1
    if not close(actual, expected, tol):
        failures.append("%s: got %.2f, expected %.2f" % (label, actual, expected))


# ---------------------------------------------------------------- United States
# 100,000 single: taxable 100,000-16,100 = 83,900
#   12,400x10% = 1,240 ; 38,000x12% = 4,560 ; 33,500x22% = 7,370  -> 13,170
#   FICA 6.2% x 100,000 = 6,200 ; Medicare 1.45% = 1,450          -> 7,650
us = result("US", 100000)
expect("US 100k income tax", us["incomeTax"], 13170)
expect("US 100k social", us["social"], 7650)
expect("US 100k net", us["net"], 79180)

# 200,000 MFJ: taxable 200,000-32,200 = 167,800
#   24,800x10% = 2,480 ; 76,000x12% = 9,120 ; 67,000x22% = 14,740 -> 26,340
#   FICA: 6.2% x 184,500 = 11,439 ; 1.45% x 200,000 = 2,900       -> 14,339
us_mfj = result("US", 200000, {"usStatus": "mfj"})
expect("US MFJ 200k income tax", us_mfj["incomeTax"], 26340)
expect("US MFJ 200k social", us_mfj["social"], 14339)
expect("US MFJ 200k net", us_mfj["net"], 159321)

# 300,000 single: taxable 283,900
#   1,240 + 4,560 + 55,300x22%=12,166 + 96,075x24%=23,058 + 54,450x32%=17,424
#   + 27,675x35%=9,686.25 -> 68,134.25 ; Medicare addl 0.9% x 100,000 = 900
us_high = result("US", 300000)
expect("US 300k income tax", us_high["incomeTax"], 68134.25)
expect("US 300k social", us_high["social"], 0.062 * 184500 + 0.0145 * 300000 + 900)

# ---------------------------------------------------------------- United Kingdom
# 60,000: PA 12,570 -> taxable 47,430
#   37,700x20% = 7,540 ; 9,730x40% = 3,892 -> 11,432
#   NI 37,700x8% = 3,016 ; 9,730x2% = 194.60 -> 3,210.60
uk = result("GB", 60000)
expect("UK 60k income tax", uk["incomeTax"], 11432)
expect("UK 60k NI", uk["social"], 3210.60)
expect("UK 60k net", uk["net"], 45357.40)

# 130,000: PA 0 -> taxable 130,000
#   37,700x20% = 7,540 ; 87,440x40% = 34,976 ; 4,860x45% = 2,187 -> 44,703
#   NI 37,700x8% = 3,016 ; 79,730x2% = 1,594.60
uk_high = result("GB", 130000)
expect("UK 130k income tax", uk_high["incomeTax"], 44703)
expect("UK 130k NI", uk_high["social"], 4610.60)
expect("UK 130k net", uk_high["net"], 80686.40)

# 110,000: PA = 12,570 - 5,000 = 7,570 -> taxable 102,430
#   7,540 + (102,430-37,700)x40% = 25,892 -> 33,432
uk_taper = result("GB", 110000)
expect("UK 110k tapered PA tax", uk_taper["incomeTax"], 33432)

# Scotland, 60,000: taxable 47,430
#   3,967x19%=753.73 ; 12,989x20%=2,597.80 ; 14,136x21%=2,968.56 ; 16,338x42%=6,861.96
scot = result("GB", 60000, {"ukRegion": "scotland"})
expect("UK Scotland 60k tax", scot["incomeTax"], 13182.05, tol=1.0)

# ---------------------------------------------------------------- Canada (Ontario)
# 100,000: CPP 5.95% x 71,100 = 4,230.45 + CPP2 4% x 10,400 = 416 -> 4,646.45
#   EI 1.63% x 68,900 = 1,123.07
#   Federal 58,523x14% + 41,477x20.5% = 8,193.22 + 8,502.79 = 16,696.01
#   credits 14% x (16,452 + 4,646.45 + 1,123.07) = 3,111.01 -> 13,585.00
#   Ontario 53,891x5.05% + 46,109x9.15% = 2,721.50 + 4,218.97 = 6,940.47
#   less credit 5.05% x 12,989 = 655.94 -> 6,284.53 ; surtax 20% x 466.53 = 93.31
#   health premium 750 -> provincial 7,127.84
ca = result("CA", 100000)
expect("CA 100k CPP+EI", ca["social"], 4646.45 + 1123.07)
expect("CA 100k income tax", ca["incomeTax"], 13585.00 + 7127.84, tol=1.5)
expect("CA 100k net", ca["net"], 100000 - 13585.00 - 7127.84 - 4646.45 - 1123.07, tol=2.0)

# ---------------------------------------------------------------- Australia
# 100,000: 4,020 + 55,000x30% = 4,020 + 16,500 = 20,520 ; no LITO ; Medicare 2% = 2,000
au = result("AU", 100000)
expect("AU 100k income tax", au["incomeTax"], 20520)
expect("AU 100k levy", au["social"], 2000)
expect("AU 100k net", au["net"], 77480)

# 60,000: 4,020 + 15,000x30% = 8,520 ; LITO 325 - 1.5c x 15,000 = 100 -> 8,420 ; Medicare 1,200
au_mid = result("AU", 60000)
expect("AU 60k income tax", au_mid["incomeTax"], 8420)
expect("AU 60k net", au_mid["net"], 60000 - 8420 - 1200)

# 30,000: 11,800x15% = 1,770 ; LITO 700 -> 1,070 ; Medicare 10% x (30,000-28,011) = 198.90
au_low = result("AU", 30000)
expect("AU 30k income tax", au_low["incomeTax"], 1070)
expect("AU 30k levy", au_low["social"], 198.90, tol=0.5)

# ---------------------------------------------------------------- Singapore
# 120,000: 3,350 (to 80k) + 4,600 (80-120k) = 7,950 ; CPF 20% x 96,000 = 19,200
sg = result("SG", 120000)
expect("SG 120k tax", sg["incomeTax"], 7950)
expect("SG 120k CPF", sg["social"], 19200)
expect("SG 120k net", sg["net"], 120000 - 7950 - 19200)
sg_foreign = result("SG", 120000, {"sgStatus": "foreigner"})
expect("SG foreigner tax", sg_foreign["incomeTax"], 7950)
expect("SG foreigner CPF", sg_foreign["social"], 0)

# ---------------------------------------------------------------- Germany
# §32a tariff reference points published with the 2026 tariff
for zve, tax in [(12348, 0), (20000, 1570), (30000, 4217), (40000, 7209), (60000, 14233), (100000, 30864)]:
    got = ctx.eval("WPTax.germanTariff(%d)" % zve)
    expect("DE tariff on %d" % zve, got, tax, tol=1.0)

# 60,000 single, childless:
#   SV: pension 9.3% x 60,000 = 5,580 ; unemployment 1.3% = 780
#       health 8.75% = 5,250 ; care 2.4% = 1,440  -> 13,050
#   zvE 60,000 - 13,050 - 1,266 = 45,684 -> tax 9,064 (zone 3) ; Soli 0
de = result("DE", 60000)
expect("DE 60k social", de["social"], 13050)
expect("DE 60k income tax", de["incomeTax"], 9065, tol=2)
expect("DE 60k net", de["net"], 60000 - 13050 - 9065, tol=3)

# ---------------------------------------------------------------- UAE
ae = result("AE", 250000)
expect("AE 250k net", ae["net"], 250000)

# ---------------------------------------------------------------- invariants across all countries
for code in ["US", "GB", "CA", "AU", "SG", "DE", "AE"]:
    prev_net = -1
    for gross in [0, 5000, 12000, 20000, 35000, 50000, 75000, 100000, 150000, 200000, 350000, 600000]:
        r = result(code, gross)
        checks += 1
        if r["net"] > gross + 0.01:
            failures.append("%s at %d: net %.2f exceeds gross" % (code, gross, r["net"]))
        if r["net"] < 0:
            failures.append("%s at %d: negative net" % (code, gross))
        if not (0 <= r["effectiveRate"] <= 0.6):
            failures.append("%s at %d: effective rate %.3f out of range" % (code, gross, r["effectiveRate"]))
        if not (-0.001 <= r["marginalRate"] <= 0.75):
            failures.append("%s at %d: marginal rate %.3f out of range" % (code, gross, r["marginalRate"]))
        if gross > 0 and r["net"] < prev_net - 0.01:
            failures.append("%s: net falls when salary rises (%d -> %.2f)" % (code, gross, r["net"]))
        prev_net = r["net"]
        checks += 1
        parts_sum = sum(p["amount"] for p in r["parts"] if not p.get("soft"))
        if abs(parts_sum - (r["incomeTax"] + r["social"])) > 0.02:
            failures.append("%s at %d: parts %.2f != tax+social %.2f" % (code, gross, parts_sum, r["incomeTax"] + r["social"]))

# no tax-free country above zero for the UAE
ae_any = result("AE", 80000)
expect("AE has no income tax", ae_any["incomeTax"], 0)

# currency conversion round trip
checks += 1
conv = ctx.eval("WPTax.convert(WPTax.convert(1000,'USD','GBP'),'GBP','USD')")
if not close(conv, 1000, 0.01):
    failures.append("FX round trip: %.4f" % conv)

print("checks:", checks)
if failures:
    print("FAILURES (%d):" % len(failures))
    for f in failures:
        print("  -", f)
    sys.exit(1)
print("all passed")
