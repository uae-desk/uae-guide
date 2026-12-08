"""Runs the two production engines (assets/corporate-tax.js, assets/fines.js) in QuickJS and
checks them against hand-computed figures taken from the cited instruments.

Every EXPECTED value below was worked out by hand from the law, not produced by the engine, so a
mismatch means the engine is wrong (or the hand figure is — then both are checked against the
source again).

Run: python3 tests/test_engines.py
"""
import json
import os

import quickjs

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, "assets")

ctx = quickjs.Context()
ctx.eval(open(os.path.join(ASSETS, "corporate-tax.js"), encoding="utf-8").read())
ctx.eval(open(os.path.join(ASSETS, "fines.js"), encoding="utf-8").read())

failures = []
checks = 0


def expect(label, actual, expected, tol=0.005):
    global checks
    checks += 1
    if isinstance(expected, str) or isinstance(expected, bool):
        ok = actual == expected
    else:
        ok = actual is not None and abs(actual - expected) <= tol
    if not ok:
        failures.append("%s: got %r, expected %r" % (label, actual, expected))


def ct(**kw):
    return json.loads(ctx.eval("JSON.stringify(UAECT.result(%s))" % json.dumps(kw)))


def ov(**kw):
    return json.loads(ctx.eval("JSON.stringify(UAEFines.overstay(%s))" % json.dumps(kw)))


def eid(**kw):
    return json.loads(ctx.eval("JSON.stringify(UAEFines.eid(%s))" % json.dumps(kw)))


# ---------------------------------------------------------------- corporate tax, standard
# 600,000 - 375,000 = 225,000 ; 9% = 20,250
r = ct(entity="standard", revenue=5000000, taxable=600000, periodEnd="2026-12-31", claimSBR=True)
expect("standard 5m revenue / 600k taxable -> tax", r["tax"], 20250)
expect("standard 5m revenue -> SBR not eligible", r["sbrEligible"], False)
expect("standard 600k -> band at 0%", r["bandAtZero"], 375000)
expect("standard 600k -> amount at 9%", r["amountAtNine"], 225000)
expect("standard 600k -> effective rate", r["effectiveRate"], 20250 / 600000, 1e-9)

# Small Business Relief: revenue 1.2m <= 3m, taxable 600k, relief elected -> 0
r = ct(entity="standard", revenue=1200000, taxable=600000, periodEnd="2026-12-31", claimSBR=True)
expect("SBR elected -> tax", r["tax"], 0)
expect("SBR elected -> claimed flag", r["sbrClaimed"], True)

# Same company, relief not elected -> 20,250
r = ct(entity="standard", revenue=1200000, taxable=600000, periodEnd="2026-12-31", claimSBR=False)
expect("SBR declined -> tax", r["tax"], 20250)
expect("SBR declined -> claimed flag", r["sbrClaimed"], False)

# Boundary: revenue exactly AED 3,000,000 is inside the threshold
r = ct(entity="standard", revenue=3000000, taxable=100000, periodEnd="2026-12-31", claimSBR=True)
expect("revenue exactly 3m -> SBR eligible", r["sbrEligible"], True)
expect("revenue exactly 3m -> tax", r["tax"], 0)

# One dirham over the threshold: relief lost, but taxable income is below the band so still 0 tax
r = ct(entity="standard", revenue=3000001, taxable=100000, periodEnd="2026-12-31", claimSBR=True)
expect("revenue 3,000,001 -> SBR not eligible", r["sbrEligible"], False)
expect("revenue 3,000,001 -> tax at 100k taxable", r["tax"], 0)

# Band edges: 375,000 exactly -> 0 ; 375,001 -> 0.09
expect("taxable 375,000 -> tax", ct(entity="standard", revenue=4000000, taxable=375000, claimSBR=False)["tax"], 0)
expect("taxable 375,001 -> tax", ct(entity="standard", revenue=4000000, taxable=375001, claimSBR=False)["tax"], 0.09)

# Sunset: a period ending 30 June 2030 is outside the extended relief window
r = ct(entity="standard", revenue=2000000, taxable=500000, periodEnd="2030-06-30", claimSBR=True)
expect("period ending 2030-06-30 -> relief expired", r["sbrExpired"], True)
expect("period ending 2030-06-30 -> tax", r["tax"], 125000 * 0.09)
# Last eligible day is 31 December 2029
r = ct(entity="standard", revenue=2000000, taxable=500000, periodEnd="2029-12-31", claimSBR=True)
expect("period ending 2029-12-31 -> relief still available", r["sbrClaimed"], True)

# ---------------------------------------------------------------- corporate tax, free zone
# revenue 4m -> de minimis limit = lower of 5m and 200,000 = 200,000
# qualifying 700k at 0% + non-qualifying 100k at 9% = 9,000 (no 375,000 band)
r = ct(entity="qfzp", revenue=4000000, taxable=800000, qualifying=700000,
       nonQualifying=100000, nonQualifyingRevenue="", periodEnd="2026-12-31")
expect("QFZP de minimis limit", r["deMinimisLimit"], 200000)
expect("QFZP within de minimis", r["deMinimisOk"], True)
expect("QFZP tax", r["tax"], 9000)
expect("QFZP band not applied", r["bandAtZero"], 0)

# Breach: 300,000 of non-qualifying revenue against a 200,000 limit
# -> status lost, standard bands: 800,000 - 375,000 = 425,000 ; 9% = 38,250
r = ct(entity="qfzp", revenue=4000000, taxable=800000, qualifying=500000,
       nonQualifying=300000, nonQualifyingRevenue=300000, periodEnd="2026-12-31")
expect("QFZP de minimis breach", r["qfzpLost"], True)
expect("QFZP breach -> standard tax", r["tax"], 425000 * 0.09)

# A QFZP with all income qualifying pays nothing
r = ct(entity="qfzp", revenue=2000000, taxable=400000, qualifying=400000,
       nonQualifying=0, nonQualifyingRevenue="", periodEnd="2026-12-31")
expect("QFZP all qualifying -> tax", r["tax"], 0)

# No taxable income anywhere -> no tax, no division by zero
r = ct(entity="standard", revenue=100000, taxable=0, periodEnd="2026-12-31", claimSBR=False)
expect("zero taxable -> tax", r["tax"], 0)
expect("zero taxable -> effective rate", r["effectiveRate"], 0)

# ---------------------------------------------------------------- overstay
# 1 Oct 2026 to 30 Dec 2026 = 90 days ; 30-day grace ; 60 charged ; 50 x 60 = 3,000
r = ov(expiryDate="2026-10-01", asOfDate="2026-12-30", graceDays=30)
expect("overstay elapsed days", r["elapsed"], 90)
expect("overstay chargeable days", r["chargeable"], 60)
expect("overstay fine", r["fine"], 3000)

# Visitor, no grace: 1 Nov to 11 Nov = 10 days
r = ov(expiryDate="2026-11-01", asOfDate="2026-11-11", graceDays=0)
expect("visitor overstay days", r["chargeable"], 10)
expect("visitor overstay fine", r["fine"], 500)

# Inside the grace period: nothing due
r = ov(expiryDate="2026-11-01", asOfDate="2026-11-20", graceDays=30)
expect("inside grace -> chargeable", r["chargeable"], 0)
expect("inside grace -> flag", r["inGrace"], True)

# Grace boundary: exactly 30 days elapsed still costs nothing; 31 days costs 50
r = ov(expiryDate="2026-11-01", asOfDate="2026-12-01", graceDays=30)
expect("30 days elapsed -> zero", r["fine"], 0)
r = ov(expiryDate="2026-11-01", asOfDate="2026-12-02", graceDays=30)
expect("31 days elapsed -> 50", r["fine"], 50)

# Leap year: 1 Feb 2028 to 1 Mar 2028 = 29 days
r = ov(expiryDate="2028-02-01", asOfDate="2028-03-01", graceDays=0)
expect("leap February days", r["elapsed"], 29)
expect("leap February fine", r["fine"], 1450)

# 180-day Golden Visa grace, 200 days elapsed -> 20 chargeable days
r = ov(expiryDate="2026-05-01", asOfDate="2026-11-17", graceDays=180)
expect("180-day grace elapsed", r["elapsed"], 200)
expect("180-day grace fine", r["fine"], 1000)

# A leave date before expiry
r = ov(expiryDate="2026-12-01", asOfDate="2026-11-01", graceDays=30)
expect("early leave -> not started", r["notStarted"], True)
expect("early leave -> fine", r["fine"], 0)

# ---------------------------------------------------------------- Emirates ID
# 1 Aug 2026 to 30 Sep 2026 = 60 days ; 30-day grace ; 30 charged ; 20 x 30 = 600
r = eid(expiryDate="2026-08-01", renewalDate="2026-09-30")
expect("EID elapsed", r["elapsed"], 60)
expect("EID chargeable", r["chargeable"], 30)
expect("EID fine", r["fine"], 600)

# Exactly 30 days late -> no fine
r = eid(expiryDate="2026-08-01", renewalDate="2026-08-31")
expect("EID at 30 days -> fine", r["fine"], 0)

# 80 days late -> 50 chargeable -> exactly the 1,000 cap
r = eid(expiryDate="2026-08-01", renewalDate="2026-10-20")
expect("EID 80 days -> raw", r["raw"], 1000)
expect("EID 80 days -> capped", r["capped"], True)

# 100 days late -> still 1,000
r = eid(expiryDate="2026-08-01", renewalDate="2026-11-09")
expect("EID 100 days -> fine", r["fine"], 1000)
expect("EID 100 days -> capped", r["capped"], True)

# Renewed before expiry
r = eid(expiryDate="2026-12-01", renewalDate="2026-11-01")
expect("EID early renewal -> fine", r["fine"], 0)

print("%d checks" % checks)
if failures:
    print("FAILURES (%d):" % len(failures))
    for f in failures:
        print(" -", f)
    raise SystemExit(1)
print("all engine checks passed")
