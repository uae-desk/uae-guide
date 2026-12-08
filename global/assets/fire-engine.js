/* World Pay Desk — compound interest / dividend / FIRE engine
 * No rates to get wrong here: this is arithmetic on the assumptions you enter.
 * Defaults lean on long-run S&P 500 history (total return ~10% a year nominal since 1926,
 * dividend yield ~1.3% today) and a 4% safe withdrawal rate, and every default is editable.
 *
 * Runs in the browser as window.WPFire and as a module in Node/QuickJS.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) { module.exports = api; }
  else { root.WPFire = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var DEFAULTS = {
    initial: 10000,
    monthly: 500,
    returnRate: 8,        // % a year, nominal, total return including dividends
    dividendYield: 1.3,   // % a year, part of returnRate
    inflation: 2.5,       // % a year
    years: 20,
    contributionGrowth: 2, // % a year, pay rises raising the monthly contribution
    withdrawalRate: 4,     // % a year, FIRE safe withdrawal rate
    annualSpend: 40000,    // today's money, what you want to live on in retirement
    currentAge: 35
  };

  function toNumber(v, fallback) {
    var n = Number(v);
    return isFinite(n) ? n : fallback;
  }

  function monthlyRate(annualPct) {
    return Math.pow(1 + annualPct / 100, 1 / 12) - 1;
  }

  function normalise(input) {
    var p = {}, k;
    for (k in DEFAULTS) { p[k] = toNumber(input && input[k], DEFAULTS[k]); }
    return p;
  }

  /* Month-by-month projection, keeping nominal and today's-money (real) balances. */
  function project(input) {
    var p = normalise(input);
    var months = Math.max(0, Math.round(p.years * 12));
    var rNom = monthlyRate(p.returnRate);
    var rReal = (1 + p.returnRate / 100) / (1 + p.inflation / 100) - 1;
    var rRealM = Math.pow(1 + rReal, 1 / 12) - 1;
    var growthY = 1 + p.contributionGrowth / 100;
    var divShare = p.returnRate > 0 ? Math.min(1, p.dividendYield / p.returnRate) : 0;

    var bal = p.initial, balReal = p.initial;
    var contributed = p.initial;
    var dividends = 0;
    var monthly = p.monthly;
    var series = [{ year: 0, balance: bal, real: balReal, contributed: contributed, dividends: dividends }];

    for (var m = 1; m <= months; m++) {
      var div = bal * rNom * divShare;
      dividends += div;
      bal = bal * (1 + rNom) + monthly;
      balReal = balReal * (1 + rRealM) + monthly;
      contributed += monthly;
      if (m % 12 === 0) {
        series.push({ year: m / 12, balance: bal, real: balReal, contributed: contributed, dividends: dividends });
        monthly *= growthY; // one pay review a year
      }
    }

    var yearsElapsed = months / 12;
    var deflator = Math.pow(1 + p.inflation / 100, yearsElapsed);
    var target = p.withdrawalRate > 0 ? p.annualSpend / (p.withdrawalRate / 100) : Infinity;
    var incomeNominal = bal * p.withdrawalRate / 100;
    var incomeReal = balReal * p.withdrawalRate / 100;

    return {
      input: p,
      years: yearsElapsed,
      months: months,
      balance: bal,
      balanceReal: balReal,
      contributed: contributed,
      contributionGrowthPart: bal - contributed,
      growth: bal - contributed,
      dividends: dividends,
      deflator: deflator,
      target: target,            // FIRE number in today's money
      targetFuture: target * deflator,
      progress: target > 0 ? balReal / target : 1,
      incomeNominal: incomeNominal,
      incomeReal: incomeReal,
      ageAtEnd: p.currentAge + yearsElapsed,
      series: series,
      fire: fireNumber(p, target)
    };
  }

  /* Years of saving at the same monthly rate until the real portfolio reaches the FIRE number. */
  function fireNumber(p, target) {
    if (!(target > 0) || !isFinite(target)) { return { years: null, age: null, reachable: false }; }
    var rNom = monthlyRate(p.returnRate);
    var rRealM = Math.pow((1 + p.returnRate / 100) / (1 + p.inflation / 100), 1 / 12) - 1;
    var growthY = 1 + p.contributionGrowth / 100;
    var bal = p.initial, monthly = p.monthly, m = 0;
    var cap = 12 * 80;
    if (bal >= target) { return { years: 0, age: p.currentAge, reachable: true }; }
    while (m < cap) {
      m++;
      bal = bal * (1 + rRealM) + monthly;
      if (m % 12 === 0) { monthly *= growthY; }
      if (bal >= target) { return { years: m / 12, age: p.currentAge + m / 12, reachable: true }; }
      if (rRealM <= 0 && bal <= p.initial) { break; }
    }
    return { years: null, age: null, reachable: false };
  }

  /* S&P 500-ish split of a total return into price and dividends for the "what if you spent the dividends" line. */
  function dividendSplit(totalReturnPct, dividendYieldPct) {
    var priceReturn = (1 + totalReturnPct / 100) / (1 + dividendYieldPct / 100) - 1;
    return { priceReturn: priceReturn * 100, dividendReturn: dividendYieldPct };
  }

  function money(amount, currency, decimals) {
    var d = decimals === undefined ? 0 : decimals;
    var sym = { USD: '$', GBP: '£', CAD: 'C$', AUD: 'A$', SGD: 'S$', EUR: '€', AED: 'AED ' }[currency] || '';
    return sym + Number(amount || 0).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  }

  /* Years until the portfolio (in today's money) covers the spending target. */
  function yearsTo(input) {
    var p = normalise(input);
    var target = p.withdrawalRate > 0 ? p.annualSpend / (p.withdrawalRate / 100) : Infinity;
    return fireNumber(p, target);
  }

  return {
    DEFAULTS: DEFAULTS,
    normalise: normalise,
    project: project,
    fireNumber: fireNumber,
    yearsTo: yearsTo,
    dividendSplit: dividendSplit,
    money: money,
    monthlyRate: monthlyRate
  };
});
