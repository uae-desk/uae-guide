/* World Pay Desk — salary comparison UI (uses WPTax) */
(function () {
  'use strict';
  if (!window.WPTax) { return; }

  var T = window.WPTax;
  var $ = function (id) { return document.getElementById(id); };
  var DEC = { USD: 0, GBP: 0, CAD: 0, AUD: 0, SGD: 0, EUR: 0, AED: 0 };

  function money(v, cur, d) { return T.money(v, cur, d === undefined ? 0 : d); }
  function cc(code, name) { return '<span class="cc">' + code + '</span>' + (name || ''); }
  function pct(v, d) { return (v * 100).toFixed(d === undefined ? 1 : d) + '%'; }
  function val(el, fallback) { var n = Number(el && el.value); return isFinite(n) ? n : fallback; }

  function readOptions() {
    return {
      usStatus: $('usStatus') ? $('usStatus').value : 'single',
      ukRegion: $('ukRegion') ? $('ukRegion').value : 'ewni',
      sgStatus: $('sgStatus') ? $('sgStatus').value : 'resident',
      deChildren: $('deChildren') ? $('deChildren').value : 'no',
      us401k: val($('us401k'), 0)
    };
  }

  function render() {
    var gross = Math.max(0, val($('salary'), 100000));
    var base = $('currency').value;
    if ($('baseLabel')) { $('baseLabel').textContent = base; }
    var opt = readOptions();
    var rows = T.COUNTRIES.map(function (c) {
      var r = T.result(c.code, T.convert(gross, base, c.currency), opt);
      r.netBase = T.convert(r.net, c.currency, base);
      r.grossBase = T.convert(r.gross, c.currency, base);
      r.taxBase = T.convert(r.totalTax, c.currency, base);
      r.employerBase = T.convert(r.employer, c.currency, base);
      return r;
    }).sort(function (a, b) { return b.netBase - a.netBase; });

    var best = rows[0];
    var worst = rows[rows.length - 1];
    var spread = best.netBase - worst.netBase;

    /* headline */
    $('bestCountry').innerHTML = cc(best.code, best.name);
    $('bestNet').textContent = money(best.netBase, base);
    $('bestSub').textContent = 'a year · ' + money(best.netBase / 12, base) + ' a month · you keep ' + pct(best.takeHomeRate, 0);
    $('spread').textContent = money(spread, base);
    $('spreadSub').innerHTML = 'more than in ' + cc(worst.code, worst.name) + ' at the same gross salary';
    $('grossLine').textContent = money(gross, base) + ' gross · compared in ' + base;

    /* stacked bars: take-home vs tax vs contributions */
    var bars = rows.map(function (r) {
      var netW = r.takeHomeRate * 100;
      var taxW = r.gross > 0 ? (r.incomeTax / r.gross) * 100 : 0;
      var socW = r.gross > 0 ? (r.social / r.gross) * 100 : 0;
      var retW = r.gross > 0 ? (r.retirement / r.gross) * 100 : 0;
      return '' +
        '<a class="bar-row" href="#c-' + r.code + '">' +
          '<span class="bar-name">' + cc(r.code, r.name) + '</span>' +
          '<span class="bar-track" title="' + money(r.net, r.currency) + ' take-home of ' + money(r.gross, r.currency) + '">' +
            (netW > 0 ? '<i class="seg net" style="width:' + netW.toFixed(2) + '%"></i>' : '') +
            (taxW > 0 ? '<i class="seg tax" style="width:' + taxW.toFixed(2) + '%"></i>' : '') +
            (socW > 0 ? '<i class="seg soc" style="width:' + socW.toFixed(2) + '%"></i>' : '') +
            (retW > 0 ? '<i class="seg ret" style="width:' + retW.toFixed(2) + '%"></i>' : '') +
          '</span>' +
          '<span class="bar-val">' + money(r.netBase, base) + '<small>' + pct(r.takeHomeRate, 0) + ' kept</small></span>' +
        '</a>';
    }).join('');
    $('bars').innerHTML = bars;

    /* table */
    var body = rows.map(function (r, i) {
      return '<tr>' +
        '<td class="num rank">' + (i + 1) + '</td>' +
        '<td><a href="#c-' + r.code + '">' + cc(r.code, r.name) + '</a><br><small class="muted">' + r.geo + '</small></td>' +
        '<td class="num">' + money(r.gross, r.currency) + '</td>' +
        '<td class="num">' + money(r.incomeTax, r.currency) + '</td>' +
        '<td class="num">' + money(r.social, r.currency) + '</td>' +
        '<td class="num strong">' + money(r.net, r.currency) + '</td>' +
        '<td class="num">' + money(r.netBase, base) + '</td>' +
        '<td class="num">' + pct(r.effectiveRate) + '</td>' +
        '</tr>';
    }).join('');
    $('tableBody').innerHTML = body;

    /* detail cards */
    var cards = rows.map(function (r) {
      var parts = r.parts.filter(function (p) { return p.amount > 0.5 || p.key === 'tax'; }).map(function (p) {
        return '<div><span>' + p.label + '</span><span>' + money(p.amount, r.currency) + '</span></div>';
      }).join('');
      var notes = r.notes.map(function (n) { return '<li>' + n + '</li>'; }).join('');
      return '' +
        '<details class="country-card" id="c-' + r.code + '"' + (r.code === best.code ? ' open' : '') + '>' +
          '<summary>' +
            '<span class="flag">' + cc(r.code) + '</span>' +
            '<span class="card-title"><strong>' + r.name + '</strong><small>' + r.geo + ' · ' + money(r.gross, r.currency) + ' gross</small></span>' +
            '<span class="card-net">' + money(r.net, r.currency) + '<small>' + pct(r.takeHomeRate, 0) + ' kept</small></span>' +
          '</summary>' +
          '<div class="card-body">' +
            '<div class="card-cols">' +
              '<div class="mini-figures">' +
                '<div><span>Take-home a month</span><strong>' + money(r.net / 12, r.currency) + '</strong></div>' +
                '<div><span>Take-home in ' + base + '</span><strong>' + money(r.netBase, base) + '</strong></div>' +
                '<div><span>Effective tax rate</span><strong>' + pct(r.effectiveRate) + '</strong></div>' +
                '<div><span>Marginal rate on the next ' + money(1000, base) + '</span><strong>' + pct(r.marginalRate, 0) + '</strong></div>' +
                '<div><span>' + r.employerLabel + '</span><strong>' + money(r.employer, r.currency) + '</strong></div>' +
                '<div><span>Total cost to the employer</span><strong>' + money(r.employerCost, r.currency) + '</strong></div>' +
              '</div>' +
              '<div class="detail-list dark">' + parts +
                '<div class="strong"><span>Take-home</span><span>' + money(r.net, r.currency) + '</span></div>' +
              '</div>' +
            '</div>' +
            '<ul class="notes">' + notes + '</ul>' +
            '<p class="src">Rates: ' + r.source + ' · <a href="' + r.sourceUrl + '" rel="noopener nofollow" target="_blank">source</a></p>' +
          '</div>' +
        '</details>';
    }).join('');
    $('cards').innerHTML = cards;

    /* one-line takeaway */
    var takeaway = best.name + ' leaves you ' + money(best.netBase, base) + ' a year, ' +
      pct(best.takeHomeRate, 0) + ' of the gross. ' + worst.name + ' leaves ' + pct(worst.takeHomeRate, 0) + '.';
    $('takeaway').textContent = takeaway;
  }

  function bind() {
    ['salary', 'currency', 'usStatus', 'ukRegion', 'sgStatus', 'deChildren', 'us401k'].forEach(function (id) {
      var el = $(id);
      if (el) { el.addEventListener('input', render); el.addEventListener('change', render); }
    });
    var form = $('salaryForm');
    if (form) { form.addEventListener('submit', function (e) { e.preventDefault(); render(); }); }
    document.querySelectorAll('[data-quick]').forEach(function (b) {
      b.addEventListener('click', function () {
        var v = b.getAttribute('data-quick');
        $('salary').value = v;
        if (b.getAttribute('data-currency')) { $('currency').value = b.getAttribute('data-currency'); }
        render();
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { bind(); render(); });
  } else { bind(); render(); }
})();
