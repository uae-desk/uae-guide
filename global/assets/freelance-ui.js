/* World Pay Desk — freelancer rate UI (uses WPFreelance) */
(function () {
  'use strict';
  if (!window.WPFreelance) { return; }

  var FL = window.WPFreelance;
  var $ = function (id) { return document.getElementById(id); };

  function num(id, fallback) {
    var el = $(id);
    var v = Number(el && el.value);
    return isFinite(v) ? v : fallback;
  }
  function money(v, cur, d) { return FL.money(v, cur, d === undefined ? 0 : d); }

  var mode = 'rate';

  function applyMode() {
    document.querySelectorAll('[data-mode]').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-mode') === mode ? 'true' : 'false');
    });
    $('rateField').hidden = mode !== 'rate';
    $('targetField').hidden = mode !== 'income';
    $('headlineLabel').textContent = mode === 'rate' ? 'Take-home from this rate' : 'Hourly rate needed';
  }

  function render() {
    var cur = $('currency').value;
    var r = FL.calculate({
      mode: mode,
      hourly: num('hourly', 60),
      targetNet: num('targetNet', 60000),
      hoursPerDay: num('hoursPerDay', 6),
      daysPerWeek: num('daysPerWeek', 5),
      weeksOff: num('weeksOff', 6),
      expenses: num('expenses', 6000),
      taxRate: num('taxRate', 25)
    });

    var rate = r.input.hourly;
    var hours = r.billableHours;

    if (mode === 'rate') {
      $('headline').textContent = money(r.net, cur);
      $('headlineSub').textContent = money(r.monthlyNet, cur) + ' a month · ' + money(r.effectiveHourly, cur, 2) + ' an hour after costs and tax';
    } else {
      $('headline').textContent = money(r.requiredHourly, cur, 0) + ' / hour';
      $('headlineSub').textContent = 'to take home ' + money(r.input.targetNet, cur) + ' a year · ' + money(r.requiredDayRate, cur) + ' a day';
    }

    $('figHours').textContent = Math.round(hours).toLocaleString('en-US') + ' h';
    $('figHoursNote').textContent = r.input.hoursPerDay + ' billable h × ' + r.input.daysPerWeek + ' days × ' + r.weeksWorked + ' weeks';
    $('figRevenue').textContent = money(r.revenue, cur);
    $('figRevenueNote').textContent = 'what clients pay, before your costs';
    $('figExpenses').textContent = money(r.expenses, cur);
    $('figExpensesNote').textContent = 'software, insurance, hardware, accounting';
    $('figTax').textContent = money(Math.max(0, r.tax), cur);
    $('figTaxNote').textContent = r.input.taxRate + '% average on profit';
    $('figDay').textContent = money(r.dayRate, cur);
    $('figDayNote').textContent = 'at ' + r.input.hoursPerDay + ' billable hours a day';
    $('figIdle').textContent = money(r.effectiveHourly, cur, 2);
    $('figIdleNote').textContent = 'net income per billable hour';

    var hoursTxt = Math.round(hours).toLocaleString('en-US');
    $('netLine').textContent = mode === 'rate'
      ? 'At ' + money(rate, cur) + ' an hour with ' + hoursTxt + ' billable hours you earn ' + money(r.revenue, cur) + ' of revenue, pay ' + money(r.expenses, cur) + ' of costs, and keep ' + money(r.net, cur) + ' after ' + r.input.taxRate + '% tax.'
      : 'To keep ' + money(r.input.targetNet, cur) + ' a year you need ' + money(r.revenue, cur) + ' of revenue: ' + money(r.profit, cur) + ' of profit plus ' + money(r.expenses, cur) + ' of costs. Across ' + hoursTxt + ' billable hours that is ' + money(r.requiredHourly, cur, 2) + ' an hour, or ' + money(r.requiredDayRate, cur) + ' a day.';

    /* rate ladder */
    var ladder = [20, 30, 40, 50, 60, 75, 100, 125, 150, 200, 250, 300];
    if (ladder.indexOf(rate) === -1 && rate > 0) { ladder.push(rate); ladder.sort(function (a, b) { return a - b; }); }
    var rows = ladder.map(function (h) {
      var x = FL.calculate({
        mode: 'rate', hourly: h, hoursPerDay: r.input.hoursPerDay, daysPerWeek: r.input.daysPerWeek,
        weeksOff: r.input.weeksOff, expenses: r.input.expenses, taxRate: r.input.taxRate, targetNet: r.input.targetNet
      });
      var cls = Math.abs(h - rate) < 0.01 ? ' class="hl"' : '';
      return '<tr' + cls + '><td class="num">' + money(h, cur) + '</td><td class="num">' + money(h * r.input.hoursPerDay, cur) +
        '</td><td class="num">' + money(x.revenue, cur) + '</td><td class="num">' + money(x.net, cur) +
        '</td><td class="num">' + money(x.monthlyNet, cur) + '</td></tr>';
    }).join('');
    $('ladderRows').innerHTML = rows;

    $('utilisation').textContent = 'That is ' + Math.round(r.utilisation * 100) + '% of a 40-hour, 52-week year. ' +
      (r.utilisation > 0.8 ? 'Sustainable only if almost nothing is spent on admin, sales and learning.' :
        r.utilisation < 0.5 ? 'Low: either you work part-time on purpose or a lot of hours are unbillable.' :
          'The usual range for a full-time freelancer is 55-75%.');
  }

  function bind() {
    document.querySelectorAll('[data-mode]').forEach(function (b) {
      b.addEventListener('click', function () {
        mode = b.getAttribute('data-mode');
        applyMode();
        render();
      });
    });
    ['currency', 'hourly', 'targetNet', 'hoursPerDay', 'daysPerWeek', 'weeksOff', 'expenses', 'taxRate'].forEach(function (id) {
      var el = $(id);
      if (el) { el.addEventListener('input', render); el.addEventListener('change', render); }
    });
    var form = $('rateForm');
    if (form) { form.addEventListener('submit', function (e) { e.preventDefault(); render(); }); }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { bind(); applyMode(); render(); });
  } else { bind(); applyMode(); render(); }
})();
