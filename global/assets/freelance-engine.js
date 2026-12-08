/* World Pay Desk — freelancer / remote worker rate engine
 * Turns an hourly rate into a year of income, or a target income into the rate you have to charge.
 * Pure arithmetic on the hours you actually bill; nothing is assumed about your country's tax beyond
 * the average tax rate you enter.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) { module.exports = api; }
  else { root.WPFreelance = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var DEFAULTS = {
    mode: 'rate',            // 'rate' = hourly rate -> income, 'income' = target income -> rate
    hourly: 60,
    targetNet: 60000,
    hoursPerDay: 6,          // billable hours in a working day
    daysPerWeek: 5,
    weeksOff: 6,             // holiday + sick + quiet weeks
    expenses: 6000,          // business costs a year: software, insurance, hardware, accountant, coworking
    taxRate: 25,             // average tax + social security rate on profit, %
    paidDaysOff: 0           // unpaid leave not counted above; kept at 0 by default
  };

  function n(v, f) { var x = Number(v); return isFinite(x) ? x : f; }

  function normalise(input) {
    var p = {};
    p.mode = input && input.mode === 'income' ? 'income' : 'rate';
    ['hourly', 'targetNet', 'hoursPerDay', 'daysPerWeek', 'weeksOff', 'expenses', 'taxRate'].forEach(function (key) {
      var raw = input ? input[key] : undefined;
      p[key] = (raw === undefined || raw === null || raw === '') ? DEFAULTS[key] : n(raw, DEFAULTS[key]);
    });
    p.hoursPerDay = Math.min(16, Math.max(0, p.hoursPerDay));
    p.daysPerWeek = Math.min(7, Math.max(0, p.daysPerWeek));
    p.weeksOff = Math.min(51, Math.max(0, p.weeksOff));
    p.taxRate = Math.min(70, Math.max(0, p.taxRate));
    p.expenses = Math.max(0, p.expenses);
    p.hourly = Math.max(0, p.hourly);
    p.targetNet = Math.max(0, p.targetNet);
    return p;
  }

  function weeksWorked(p) { return 52 - p.weeksOff; }
  function billableHours(p) { return p.hoursPerDay * p.daysPerWeek * weeksWorked(p); }

  /* Rate -> income */
  function fromRate(p) {
    var hours = billableHours(p);
    var revenue = p.hourly * hours;
    var profit = revenue - p.expenses;
    var tax = Math.max(0, profit) * p.taxRate / 100;
    var net = profit - tax;
    return {
      hours: hours,
      revenue: revenue,
      expenses: p.expenses,
      profit: profit,
      tax: tax,
      net: net,
      monthlyNet: net / 12,
      dayRate: p.hourly * p.hoursPerDay,
      weekRate: p.hourly * p.hoursPerDay * p.daysPerWeek,
      effectiveHourly: hours > 0 ? net / hours : 0,
      breakEvenHourly: hours > 0 ? (p.expenses + p.targetNet) / (1 - p.taxRate / 100) / hours : 0
    };
  }

  /* Target take-home -> required rate */
  function fromTarget(p) {
    var hours = billableHours(p);
    var profit = p.taxRate < 100 ? p.targetNet / (1 - p.taxRate / 100) : Infinity;
    var revenue = profit + p.expenses;
    var rate = hours > 0 ? revenue / hours : Infinity;
    return {
      hours: hours,
      revenue: revenue,
      expenses: p.expenses,
      profit: profit,
      tax: profit - p.targetNet,
      net: p.targetNet,
      monthlyNet: p.targetNet / 12,
      dayRate: rate * p.hoursPerDay,
      weekRate: rate * p.hoursPerDay * p.daysPerWeek,
      effectiveHourly: rate,
      requiredHourly: rate
    };
  }

  function calculate(input) {
    var p = normalise(input);
    var rateInfo = fromRate(p);
    var targetInfo = fromTarget(p);
    var base = p.mode === 'income' ? targetInfo : rateInfo;
    var out = {}, k;
    for (k in base) { out[k] = base[k]; }
    out.input = p;
    out.weeksWorked = weeksWorked(p);
    out.billableHours = billableHours(p);
    out.rate = rateInfo;        // what the hourly rate produces
    out.target = targetInfo;    // what the target take-home requires
    out.requiredHourly = targetInfo.requiredHourly;
    out.dayRate = p.hourly * p.hoursPerDay;
    out.requiredDayRate = targetInfo.requiredHourly * p.hoursPerDay;
    out.fteHourlyFromSalary = rateInfo.net / 2080;
    out.utilisation = p.hoursPerDay > 0 ? (p.hoursPerDay * p.daysPerWeek * weeksWorked(p)) / (8 * 5 * 52) : 0;
    return out;
  }

  function money(amount, currency, decimals) {
    var d = decimals === undefined ? 0 : decimals;
    var sym = { USD: '$', GBP: '£', CAD: 'C$', AUD: 'A$', SGD: 'S$', EUR: '€', AED: 'AED ' }[currency] || '';
    return sym + Number(amount || 0).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  }

  return { DEFAULTS: DEFAULTS, calculate: calculate, billableHours: billableHours, money: money };
});
