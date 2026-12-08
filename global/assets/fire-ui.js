/* World Pay Desk — compound interest / FIRE UI (uses WPFire) */
(function () {
  'use strict';
  if (!window.WPFire) { return; }

  var F = window.WPFire;
  var $ = function (id) { return document.getElementById(id); };

  function num(id, fallback) {
    var el = $(id);
    var v = Number(el && el.value);
    return isFinite(v) ? v : fallback;
  }

  function money(v, cur, d) { return F.money(v, cur, d === undefined ? 0 : d); }
  function pctNum(v, d) { return v.toFixed(d === undefined ? 0 : d) + '%'; }

  function readInputs() {
    return {
      initial: num('initial', 10000),
      monthly: num('monthly', 500),
      returnRate: num('returnRate', 8),
      dividendYield: num('dividendYield', 1.3),
      inflation: num('inflation', 2.5),
      years: num('years', 20),
      contributionGrowth: num('contributionGrowth', 2),
      withdrawalRate: num('withdrawalRate', 4),
      annualSpend: num('annualSpend', 40000),
      currentAge: num('currentAge', 35)
    };
  }

  function chart(series, maxYears, cur) {
    var w = 660, h = 250, padL = 8, padR = 8, padT = 14, padB = 26;
    var max = 0;
    series.forEach(function (p) { max = Math.max(max, p.balance, p.real); });
    if (max <= 0) { max = 1; }
    var n = series.length;
    function x(i) { return padL + (i / (n - 1)) * (w - padL - padR); }
    function y(v) { return h - padB - (v / max) * (h - padT - padB); }
    function line(key) {
      return series.map(function (p, i) { return (i === 0 ? 'M' : 'L') + x(i).toFixed(1) + ' ' + y(p[key]).toFixed(1); }).join(' ');
    }
    var grid = '';
    for (var g = 1; g <= 3; g++) {
      var gy = y(max * g / 4).toFixed(1);
      grid += '<line x1="' + padL + '" x2="' + (w - padR) + '" y1="' + gy + '" y2="' + gy + '" stroke="#e2e7ea" stroke-width="1"/>';
      grid += '<text x="' + (w - padR) + '" y="' + (+gy - 4) + '" text-anchor="end" font-size="10" fill="#8a9aa2">' + money(max * g / 4, cur) + '</text>';
    }
    var ticks = '';
    var stepYears = maxYears <= 12 ? 2 : (maxYears <= 25 ? 5 : 10);
    for (var yr = 0; yr <= maxYears; yr += stepYears) {
      var i = Math.round(yr);
      if (i >= n) { break; }
      ticks += '<text x="' + x(i).toFixed(1) + '" y="' + (h - 8) + '" text-anchor="middle" font-size="10" fill="#8a9aa2">' + yr + 'y</text>';
    }
    return '' +
      '<svg viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="Portfolio value over time">' +
        grid +
        '<path d="' + line('balance') + '" fill="none" stroke="#0c2c3d" stroke-width="2.4" stroke-linejoin="round"/>' +
        '<path d="' + line('real') + '" fill="none" stroke="#128a7d" stroke-width="2.2" stroke-dasharray="5 3" stroke-linejoin="round"/>' +
        '<path d="' + line('contributed') + '" fill="none" stroke="#b9c4c9" stroke-width="1.8" stroke-linejoin="round"/>' +
        ticks +
      '</svg>' +
      '<div class="chart-legend">' +
        '<span><i style="background:#0c2c3d"></i>Balance (nominal)</span>' +
        '<span><i style="background:#128a7d"></i>Balance in today\'s money</span>' +
        '<span><i style="background:#b9c4c9"></i>Money you put in</span>' +
      '</div>';
  }

  function render() {
    var p = readInputs();
    var cur = $('currency').value;
    var r = F.project(p);

    $('fvNominal').textContent = money(r.balance, cur);
    $('fvReal').textContent = money(r.balanceReal, cur) + ' in today\'s money';
    $('fvSub').textContent = 'after ' + Math.round(p.years) + ' years, at age ' + Math.round(r.ageAtEnd);

    if (r.fire && r.fire.years !== null) {
      $('fireAge').textContent = 'age ' + Math.round(r.fire.age);
      $('fireSub').textContent = 'about ' + r.fire.years.toFixed(1) + ' more years of saving to cover ' + money(p.annualSpend, cur) + ' a year';
    } else {
      $('fireAge').textContent = 'out of reach';
      $('fireSub').textContent = 'at this rate the target is not reached within 80 years — raise the monthly amount or the return assumption';
    }

    $('figContributed').textContent = money(r.contributed, cur);
    $('figContributedNote').textContent = 'including ' + money(r.input.initial, cur) + ' you already have';
    $('figGrowth').textContent = money(r.growth, cur);
    $('figGrowthNote').textContent = 'of which ' + money(r.dividends, cur) + ' dividends reinvested';
    $('figTarget').textContent = money(r.target, cur);
    $('figTargetNote').textContent = 'at a ' + pctNum(p.withdrawalRate, 1) + ' withdrawal rate';
    $('figIncome').textContent = money(r.incomeReal, cur) + ' / yr';
    $('figIncomeNote').textContent = money(r.incomeReal / 12, cur) + ' a month in today\'s money';

    var progress = Math.max(0, Math.min(1, r.progress));
    $('progressBar').style.width = (progress * 100).toFixed(1) + '%';
    $('progressText').textContent = (progress * 100).toFixed(0) + '% of the way to ' + money(r.target, cur) + ' (today\'s money)';
    $('chart').innerHTML = chart(r.series, p.years, cur);

    var rows = r.series.map(function (s) {
      return '<tr><td class="num">' + s.year + '</td><td class="num">' + money(s.contributed, cur) + '</td>' +
        '<td class="num">' + money(s.balance - s.contributed, cur) + '</td>' +
        '<td class="num strong">' + money(s.balance, cur) + '</td>' +
        '<td class="num">' + money(s.real, cur) + '</td>' +
        '<td class="num">' + money(s.balance * p.withdrawalRate / 100 / 12, cur) + '</td></tr>';
    }).join('');
    $('yearRows').innerHTML = rows;

    var split = F.dividendSplit(p.returnRate, p.dividendYield);
    $('splitNote').textContent = 'Of the ' + pctNum(p.returnRate, 1) + ' total return, ' + pctNum(split.dividendReturn, 1) +
      ' comes from dividends and ' + pctNum(split.priceReturn, 1) + ' from price growth. Both are reinvested here.';
  }

  function bind() {
    ['initial', 'monthly', 'returnRate', 'dividendYield', 'inflation', 'years', 'contributionGrowth',
      'withdrawalRate', 'annualSpend', 'currentAge', 'currency'].forEach(function (id) {
      var el = $(id);
      if (el) { el.addEventListener('input', render); el.addEventListener('change', render); }
    });
    var form = $('fireForm');
    if (form) { form.addEventListener('submit', function (e) { e.preventDefault(); render(); }); }
    document.querySelectorAll('[data-years]').forEach(function (b) {
      b.addEventListener('click', function () {
        $('years').value = b.getAttribute('data-years');
        render();
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { bind(); render(); });
  } else { bind(); render(); }
})();
