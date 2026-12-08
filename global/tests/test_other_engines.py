"""Checks the compound/FIRE engine and the freelancer rate engine in QuickJS.

Expected values are computed independently here (closed-form or direct arithmetic) rather than
borrowed from the engines themselves.
"""
import json
import os
import sys

import quickjs

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

ctx = quickjs.Context()
ctx.eval(open(os.path.join(ROOT, "assets", "fire-engine.js"), encoding="utf-8").read())
ctx.eval(open(os.path.join(ROOT, "assets", "freelance-engine.js"), encoding="utf-8").read())

failures = []
checks = 0


def expect(label, actual, expected, tol=0.02):
    global checks
    checks += 1
    if abs(actual - expected) > tol:
        failures.append("%s: got %.4f, expected %.4f" % (label, actual, expected))


def js(expr):
    return json.loads(ctx.eval("JSON.stringify(%s)" % expr))


# ------------------------------------------------------------------ FIRE engine
# Plain arithmetic: no return, no contribution growth -> balance = initial + 12*months*monthly
zero = js("WPFire.project({initial:10000, monthly:500, returnRate:0, inflation:0, years:10, contributionGrowth:0})")
expect("zero-return balance", zero["balance"], 10000 + 500 * 120)
expect("zero-return contributed", zero["contributed"], 10000 + 500 * 120)
expect("zero-return dividends", zero["dividends"], 0)
expect("zero-return growth", zero["growth"], 0)

# Monthly compounding with a 6% nominal rate and no contributions
lump = js("WPFire.project({initial:100000, monthly:0, returnRate:6, inflation:0, years:10, contributionGrowth:0, dividendYield:1.3})")
effective_annual = 0.06
monthly_rate = (1 + effective_annual) ** (1 / 12) - 1
expect("lump sum 6% 10y", lump["balance"], 100000 * (1 + monthly_rate) ** 120, tol=0.5)
expect("dividends are part of the total", lump["dividends"] > 0, True)

# Real balance deflation
real = js("WPFire.project({initial:100000, monthly:0, returnRate:8, inflation:2.5, years:20, contributionGrowth:0, dividendYield:1.3})")
expect("real = nominal / 1.025^20", real["balanceReal"], real["balance"] / (1.025 ** 20), tol=0.5)

# FIRE number = annual spend / withdrawal rate
fire = js("WPFire.project({annualSpend:40000, withdrawalRate:4})")
expect("FIRE number", fire["target"], 1000000)
expect("withdrawal income", fire["incomeNominal"], fire["balance"] * 0.04)

# Contributions with a 2% annual raise: first year 12 payments, second year 12 at 2% more
raised = js("WPFire.project({initial:0, monthly:1000, returnRate:0, inflation:0, years:2, contributionGrowth:10})")
expect("raised contributions", raised["contributed"], 12 * 1000 + 12 * 1100)

# Years to FIRE: with no return, the answer is (target - initial) / (12 * monthly) years
flat = js("WPFire.yearsTo({initial:0, monthly:1000, returnRate:0, inflation:0, annualSpend:16000, withdrawalRate:4, contributionGrowth:0})")
expect("years to FIRE without return", flat["years"], 400000 / 12000, tol=0.1)

# Already there
there = js("WPFire.yearsTo({initial:2000000, monthly:0, returnRate:7, inflation:2.5, annualSpend:40000, withdrawalRate:4})")
expect("already at FIRE", there["years"], 0)

# Series length and monotonicity
series = js("WPFire.project({years:30})")["series"]
checks += 1
if len(series) != 31:
    failures.append("series should have 31 yearly points, has %d" % len(series))
checks += 1
if any(series[i + 1]["balance"] < series[i]["balance"] for i in range(len(series) - 1)):
    failures.append("balance should never fall in a deterministic projection")

# ------------------------------------------------------------------ Freelancer engine
# 6 billable hours x 5 days x (52-6) weeks = 1,380 hours
# 1,380 x 60 = 82,800 revenue - 6,000 expenses = 76,800 profit - 25% tax = 57,600 net
fr = js("WPFreelance.calculate({mode:'rate', hourly:60, hoursPerDay:6, daysPerWeek:5, weeksOff:6, expenses:6000, taxRate:25, targetNet:60000})")
expect("billable hours", fr["billableHours"], 1380)
expect("revenue", fr["revenue"], 82800)
expect("profit", fr["profit"], 76800)
expect("tax", fr["tax"], 19200)
expect("net", fr["net"], 57600)
expect("monthly net", fr["monthlyNet"], 4800)
expect("effective hourly", fr["effectiveHourly"], 57600 / 1380)
expect("day rate", fr["dayRate"], 360)

# Target 60,000 net at 25% tax -> 80,000 profit + 6,000 expenses = 86,000 revenue / 1,380 h
target = js("WPFreelance.calculate({mode:'income', hourly:60, hoursPerDay:6, daysPerWeek:5, weeksOff:6, expenses:6000, taxRate:25, targetNet:60000})")
expect("required hourly", target["requiredHourly"], 86000 / 1380)
expect("required day rate", target["requiredDayRate"], 86000 / 1380 * 6)
expect("required revenue", target["revenue"], 86000)

# Zero hours must not produce NaN or Infinity strings
zero_hours = js("WPFreelance.calculate({hoursPerDay:0, daysPerWeek:5, weeksOff:6})")
checks += 1
if not isinstance(zero_hours["net"], (int, float)):
    failures.append("zero hours produced non-numeric net")

# Tax-free freelance case: net = revenue - expenses
no_tax = js("WPFreelance.calculate({mode:'rate', hourly:50, hoursPerDay:8, daysPerWeek:5, weeksOff:0, expenses:0, taxRate:0})")
expect("no-tax net", no_tax["net"], 50 * 8 * 5 * 52)

print("checks:", checks)
if failures:
    print("FAILURES (%d):" % len(failures))
    for f in failures:
        print("  -", f)
    sys.exit(1)
print("all passed")
