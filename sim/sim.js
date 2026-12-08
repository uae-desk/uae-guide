/* Dubai Wealth Simulator — page behaviour.
 * Tax maths comes from ../global/assets/tax-engine.js (window.WPTax), the same
 * engine the World Pay Desk calculators use, so every figure on this page can be
 * reproduced there with the sources attached.
 * Nothing here talks to a network.
 */
(function () {
  'use strict';

  var T = window.WPTax;
  if (!T) { return; }

  var $ = function (id) { return document.getElementById(id); };
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var SHARE_URL = 'https://uae-desk.github.io/uae-guide/sim/';
  var PROMO_URL = location.protocol === 'file:' ? SHARE_URL : (location.origin + location.pathname);
  var INVEST_RATE = 0.06;            /* nominal, before inflation — stated on the page */
  var DEFAULT_SPEND_SHARE = 0.55;    /* of monthly take-home */

  var state = {
    currency: 'USD',
    salaryLocal: 120000,
    home: 'GB',
    spendLocal: 0,
    spendTouched: false,
    goal: null,
    calc: null
  };

  /* ---------------- helpers ---------------- */

  function fx(c) { return T.FX[c]; }
  function toUSD(local, cur) { return local / fx(cur || state.currency); }
  function fromUSD(usd, cur) { return usd * fx(cur || state.currency); }
  function country(code) {
    for (var i = 0; i < T.COUNTRIES.length; i++) {
      if (T.COUNTRIES[i].code === code) { return T.COUNTRIES[i]; }
    }
    return T.COUNTRIES[0];
  }
  function moneyLocal(amount, cur) { return T.money(amount, cur || state.currency, 0); }
  function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }

  function niceStep(span, target) {
    var raw = span / target;
    var pow = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10));
    var mult = raw / pow;
    var nice = mult < 1.5 ? 1 : mult < 2.25 ? 2 : mult < 3.5 ? 2.5 : mult < 7.5 ? 5 : 10;
    return Math.max(1, nice * pow);
  }

  function monthsToAfford(priceUSD, monthlyUSD) {
    if (monthlyUSD <= 0) { return Infinity; }
    var i = INVEST_RATE / 12;
    var n = Math.log(1 + (priceUSD * i) / monthlyUSD) / Math.log(1 + i);
    return Math.ceil(n);
  }

  function yearsLabel(months) {
    if (!isFinite(months)) { return null; }
    if (months <= 0) { return { big: 'now', small: 'already affordable' }; }
    if (months < 24) { return { big: months + (months === 1 ? ' month' : ' months'), small: 'of saving at 6%' }; }
    var y = months / 12;
    if (y < 10) { return { big: y.toFixed(1) + ' years', small: 'of saving at 6%' }; }
    if (y > 120) { return { big: '100+ years', small: 'at this salary' }; }
    return { big: Math.round(y) + ' years', small: 'of saving at 6%' };
  }

  function monthName(d) {
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
  }

  /* gross needed in country `code` to take home `targetLocal` (same currency as country) */
  function grossForNet(code, targetLocal) {
    var lo = 0, hi = Math.max(targetLocal * 3, 100000);
    for (var k = 0; k < 60; k++) {
      var mid = (lo + hi) / 2;
      if (T.result(code, mid).net < targetLocal) { lo = mid; } else { hi = mid; }
    }
    return hi;
  }

  /* ---------------- the core calculation ---------------- */

  function calculate() {
    var usdGross = Math.max(0, toUSD(state.salaryLocal));

    var ae = T.result('AE', usdGross * T.FX.AED);
    var dubaiNetUSD = ae.net / T.FX.AED;

    var home = country(state.home);
    var homeCur = home.currency;
    var homeGrossLocal = usdGross * T.FX[homeCur];
    var hr = T.result(state.home, homeGrossLocal);
    var homeNetLocal = hr.net;
    var homeNetUSD = homeNetLocal / T.FX[homeCur];

    var monthlyNetLocal = fromUSD(dubaiNetUSD / 12);
    if (!state.spendTouched) { state.spendLocal = Math.round(monthlyNetLocal * DEFAULT_SPEND_SHARE); }
    state.spendLocal = clamp(state.spendLocal, 0, Math.max(0, monthlyNetLocal * 1.6));

    var spendMonthlyUSD = toUSD(state.spendLocal);
    var saveMonthlyUSD = Math.max(0, dubaiNetUSD / 12 - spendMonthlyUSD);
    var saveYearlyUSD = saveMonthlyUSD * 12;

    var gapUSD = dubaiNetUSD - homeNetUSD;

    /* what gross at home would pay the same net */
    var matchGrossLocal = null;
    if (state.home !== 'AE' && gapUSD > 0) {
      matchGrossLocal = grossForNet(state.home, dubaiNetUSD * T.FX[homeCur]);
    }

    var pot = function (years) {
      var i = INVEST_RATE / 12, n = years * 12;
      return saveMonthlyUSD * (Math.pow(1 + i, n) - 1) / i;
    };

    /* score: 50 for saving half of take-home, 50 for reach (full at $250k) */
    var saveRate = dubaiNetUSD > 0 ? saveYearlyUSD / dubaiNetUSD : 0;
    var score = Math.round(50 * clamp(saveRate / 0.5, 0, 1) + 50 * clamp(dubaiNetUSD / 250000, 0, 1));

    var all = T.COUNTRIES.map(function (c) {
      var r = T.result(c.code, usdGross * T.FX[c.currency]);
      return {
        code: c.code, name: c.name, flag: c.flag, currency: c.currency,
        netLocal: r.net, netUSD: r.net / T.FX[c.currency],
        takeHomeRate: r.takeHomeRate, effectiveRate: r.effectiveRate
      };
    });

    return {
      usdGross: usdGross,
      dubaiNetUSD: dubaiNetUSD,
      ae: ae,
      home: state.home, homeName: home.name, homeCurrency: homeCur,
      hr: hr, homeNetLocal: homeNetLocal, homeNetUSD: homeNetUSD,
      gapUSD: gapUSD, matchGrossLocal: matchGrossLocal,
      saveMonthlyUSD: saveMonthlyUSD, saveYearlyUSD: saveYearlyUSD, saveRate: saveRate,
      gate: state.spendLocal,
      pot10: pot(10), pot20: pot(20),
      score: score, all: all
    };
  }

  /* ---------------- rendering ---------------- */

  var TITLES = [
    { min: 0, name: 'Studio in Karama' },
    { min: 22, name: 'Marina High-Riser' },
    { min: 38, name: 'JLT Contender' },
    { min: 54, name: 'Downtown Player' },
    { min: 70, name: 'Palm Jumeirah Resident' },
    { min: 85, name: 'Burj Royalty' }
  ];
  function titleFor(score) {
    var t = TITLES[0];
    for (var i = 0; i < TITLES.length; i++) { if (score >= TITLES[i].min) { t = TITLES[i]; } }
    return t.name;
  }

  var TROPHIES = [
    { ico: '⌚', name: 'Rolex Submariner Date', usd: 11350, cur: 'USD', priceLabel: '$11,350' },
    { ico: '🥇', name: '1 kg gold bar', usd: 135000, cur: 'USD', priceLabel: '$135,000' },
    { ico: '🚙', name: 'Mercedes-AMG G 63', usd: 1049900 / T.FX.AED, cur: 'AED', priceLabel: 'AED 1,049,900' },
    { ico: '🏎️', name: 'Lamborghini Urus S', usd: 900000 / T.FX.AED, cur: 'AED', priceLabel: 'AED 900,000' },
    { ico: '🏠', name: 'Dubai Marina 1-bedroom', usd: 300000, cur: 'USD', priceLabel: 'from $300,000' },
    { ico: '🌇', name: 'Burj Khalifa residence', usd: 2200000, cur: 'USD', priceLabel: 'from $2,200,000' },
    { ico: '🏝️', name: 'Palm Jumeirah villa', usd: 6000000, cur: 'USD', priceLabel: 'from $6,000,000' },
    { ico: '🛥️', name: '30-metre yacht', usd: 9000000, cur: 'USD', priceLabel: 'from $9,000,000' },
    { ico: '✈️', name: 'Gulfstream G700', usd: 79000000, cur: 'USD', priceLabel: '$79,000,000' }
  ];

  function renderTrophies(c) {
    var host = $('trophies');
    if (!host) { return; }
    var html = '';
    TROPHIES.forEach(function (t, i) {
      var m = monthsToAfford(t.usd, c.saveMonthlyUSD);
      var lab = yearsLabel(m);
      var priceLocal = moneyLocal(fromUSD(t.usd));
      var on = state.goal === i;
      html += '<button type="button" class="trophy' + (lab ? '' : ' never') + (on ? ' is-goal' : '') +
        '" data-goal="' + i + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
        '<span class="t-ico" aria-hidden="true">' + t.ico + '</span>' +
        '<span class="t-name">' + t.name + '</span>' +
        '<span class="t-price">' + t.priceLabel + (state.currency === t.cur ? '' : ' · ' + priceLocal) + '</span>' +
        '<span class="t-years">' +
          (lab
            ? '<b>' + lab.big + '</b><span>' + lab.small + '</span>'
            : '<b>Out of reach</b><span>at this spending — nothing left over</span>') +
        '</span></button>';
    });
    host.innerHTML = html;
  }

  function renderGoal(c) {
    var panel = $('goalPanel');
    var hint = $('goalHint');
    if (!panel) { return; }
    if (state.goal === null) {
      panel.hidden = true;
      if (hint) { hint.hidden = false; }
      return;
    }
    var t = TROPHIES[state.goal];
    var m = monthsToAfford(t.usd, c.saveMonthlyUSD);
    var lab = yearsLabel(m);
    panel.hidden = false;
    if (hint) { hint.hidden = true; }
    panel.innerHTML =
      '<span class="gp-k">Your goal</span>' +
      '<span class="gp-name">' + t.name + '</span>' +
      '<span class="gp-big">' + (lab ? lab.big : 'out of reach') + '</span>' +
      '<span class="gp-s">' + (lab
        ? 'saving ' + moneyLocal(fromUSD(c.saveMonthlyUSD)) + ' a month at 6%'
        : 'nothing left over at this spending') + '</span>';
  }

  function renderBars(c) {
    var host = $('barsLive');
    if (!host) { return; }
    var sorted = c.all.slice().sort(function (a, b) { return b.netUSD - a.netUSD; });
    var max = Math.max.apply(null, sorted.map(function (r) { return r.netUSD; })) || 1;
    var html = '';
    sorted.forEach(function (r) {
      var cls = 'bl-row';
      if (r.code === 'AE') { cls += ' is-dubai'; }
      if (r.code === state.home && r.code !== 'AE') { cls += ' is-home'; }
      var pct = Math.round(r.takeHomeRate * 100);
      html += '<div class="' + cls + '">' +
        '<div class="bl-name"><span class="fi" aria-hidden="true">' + r.flag + '</span>' + r.name + '</div>' +
        '<div class="bl-track"><div class="bl-fill" style="width:' + (r.netUSD / max * 100).toFixed(1) + '%"></div></div>' +
        '<div class="bl-val">' + moneyLocal(r.netLocal, r.currency) + ' <span class="bl-pct">' + pct + '%</span></div>' +
        '</div>';
    });
    host.innerHTML = html;
  }

  function renderTaxDay(c) {
    var rate = c.home === 'AE' ? 0 : c.hr.effectiveRate;
    var pct = clamp(rate, 0, 1);
    $('tdTax').style.width = (pct * 100) + '%';
    $('tdYou').style.left = (pct * 100) + '%';
    $('tdYou').style.width = (100 - pct * 100) + '%';
    $('tdMark').style.left = (pct * 100) + '%';
    $('taxDayRate').textContent = c.home === 'AE' ? 'no income tax' : (pct * 100).toFixed(1) + '% of the salary';
    $('tdLegendTax').textContent = c.home === 'AE' ? 'Tax and social contributions' : 'Tax and social contributions · ' + moneyLocal(c.hr.incomeTax + c.hr.social, c.homeCurrency);
    $('tdLegendYou').textContent = 'Yours · ' + moneyLocal(c.homeNetLocal, c.homeCurrency);

    if (c.home === 'AE') {
      $('taxDayNote').textContent = 'There is no tax day in the UAE: the salary is the pay. Choose another country above to see how far into the year its tax office keeps you working.';
    } else {
      var d = new Date(2026, 0, 1);
      d.setDate(d.getDate() + Math.round(pct * 365));
      $('taxDayNote').textContent = 'On a calendar year in ' + shortName(c.home) + ', you work for the tax office until ' + monthName(d) +
        ' and for yourself after that. In Dubai the whole year is yours — which is the entire argument, before living costs.';
    }
  }

  function render() {
    var c = calculate();
    state.calc = c;

    var homeName = c.homeName;
    var gapLocal = fromUSD(c.gapUSD);

    /* hero sentence */
    if (c.home !== 'AE') {
      $('heroLive').innerHTML =
        '<strong>' + moneyLocal(state.salaryLocal) + '</strong> leaves you <strong>' + moneyLocal(c.dubaiNetUSD ? fromUSD(c.dubaiNetUSD) : 0) +
        '</strong> in Dubai and <strong>' + moneyLocal(c.homeNetLocal, c.homeCurrency) + '</strong> in ' + shortName(c.home) + '.' +
        (c.gapUSD > 0
          ? ' The gap is <span class="pos">' + moneyLocal(gapLocal) + ' a year</span>' +
            (c.matchGrossLocal ? ' — at home you would need a gross of <strong>' + moneyLocal(c.matchGrossLocal, c.homeCurrency) + '</strong> to keep the same money.' : '.')
          : ' At this salary the gap has gone — the comparison is not in Dubai\'s favour.');
    } else {
      $('heroLive').innerHTML = 'You are already on the UAE side of the ledger: <strong>' +
        moneyLocal(fromUSD(c.dubaiNetUSD)) + '</strong> of a ' + moneyLocal(state.salaryLocal) +
        ' salary, with no income tax. Pick the country you came from to price the gap.';
    }

    /* strip */
    $('outKeepDubai').textContent = moneyLocal(fromUSD(c.dubaiNetUSD));
    $('outKeepDubaiSub').textContent = c.usdGross > 0 ? 'per year · ' + Math.round(c.dubaiNetUSD / c.usdGross * 100) + '% of gross, 0% income tax' : 'per year, after tax';
    $('outHomeLabel').textContent = c.home !== 'AE' ? homeName : 'Home country';
    $('outKeepHome').textContent = c.home !== 'AE' ? moneyLocal(c.homeNetLocal, c.homeCurrency) : '—';
    $('outKeepHomeSub').textContent = c.home !== 'AE'
      ? 'per year · ' + Math.round(c.hr.takeHomeRate * 100) + '% of gross, after tax and social'
      : 'pick the country you came from above';
    var gapCell = $('outGapCell');
    gapCell.classList.toggle('negative', c.gapUSD < 0);
    $('outGap').textContent = c.home === 'AE' ? '—' : (c.gapUSD >= 0 ? '+' : '−') + moneyLocal(Math.abs(gapLocal));
    $('outGapSub').textContent = c.home === 'AE'
      ? 'the same salary, priced at home'
      : (c.dubaiNetUSD > 0 ? (c.gapUSD >= 0
          ? 'a year · ' + (c.dubaiNetUSD / Math.max(1, c.homeNetUSD)).toFixed(2) + '× your take-home at home'
          : 'a year · Dubai pays less at this salary') : 'enter a salary');

    /* savings panel */
    $('saveYear').textContent = moneyLocal(fromUSD(c.saveYearlyUSD));
    $('saveMonth').textContent = moneyLocal(fromUSD(c.saveMonthlyUSD)) + ' a month · ' + Math.round(c.saveRate * 100) + '% of your take-home';
    $('saveWarn').hidden = c.saveMonthlyUSD > 0;
    $('gapTen').textContent = c.home === 'AE' ? '—' : moneyLocal(fromUSD(Math.abs(c.gapUSD) * 10));
    $('potTen').textContent = moneyLocal(fromUSD(c.pot10));
    $('potTwenty').textContent = moneyLocal(fromUSD(c.pot20));

    /* controls echo */
    $('salaryEcho').textContent = moneyLocal(state.salaryLocal);
    $('spendEcho').textContent = moneyLocal(state.spendLocal) + ' / month';
    if (document.activeElement !== $('salaryInput')) { $('salaryInput').value = Math.round(state.salaryLocal); }
    if (document.activeElement !== $('spendInput')) { $('spendInput').value = Math.round(state.spendLocal); }

    renderBars(c);
    renderTaxDay(c);
    renderTrophies(c);
    renderGoal(c);

    /* score */
    $('scoreNum').innerHTML = c.score + '<small>/100</small>';
    $('scoreTitle').textContent = titleFor(c.score);
    $('scoreMeter').style.width = c.score + '%';
    $('scoreSub').textContent = 'You keep ' + Math.round(c.saveRate * 100) + '% of a ' + moneyLocal(fromUSD(c.dubaiNetUSD)) +
      ' take-home in Dubai' + (c.home !== 'AE' ? ', ' + Math.round(c.gapUSD > 0 ? (c.gapUSD / Math.max(1, c.homeNetUSD)) * 100 : 0) + '% more than the same salary in ' + shortName(c.home) : '') +
      '. 55 points for the saving rate, 45 for how far the salary reaches.';

    scaleSpendRange(c);
    paintCard();
    updateShareLinks(c);
  }

  /* ---------------- share links ---------------- */

  function shareText(c) {
    if (c.home === 'AE') {
      return 'Same salary, no income tax: ' + moneyLocal(state.salaryLocal) + ' a year in Dubai leaves ' +
        moneyLocal(fromUSD(c.dubaiNetUSD)) + ' in my account. Dubai wealth score ' + c.score + '/100 (' + titleFor(c.score) + '). Run your own: ' + SHARE_URL;
    }
    return 'Same salary, different country: ' + moneyLocal(state.salaryLocal) + ' a year leaves ' +
      moneyLocal(fromUSD(c.dubaiNetUSD)) + ' in Dubai and ' + moneyLocal(c.homeNetLocal, c.homeCurrency) + ' in ' + shortName(c.home) + '. ' +
      (c.gapUSD >= 0 ? 'That is ' + moneyLocal(fromUSD(c.gapUSD)) + ' more a year' : 'The gap goes the other way') +
      '. My Dubai wealth score: ' + c.score + '/100 (' + titleFor(c.score) + ')' +
      (state.goal !== null
        ? ', and ' + TROPHIES[state.goal].name + ' in ' + (yearsLabel(monthsToAfford(TROPHIES[state.goal].usd, c.saveMonthlyUSD)) || { big: 'never' }).big
        : '') +
      '. Run yours: ' + SHARE_URL;
  }

  function updateShareLinks(c) {
    var text = shareText(c);
    var u = encodeURIComponent(PROMO_URL);
    var t = encodeURIComponent(text);
    $('btnX').href = 'https://twitter.com/intent/tweet?text=' + t + '&url=' + u;
    $('btnReddit').href = 'https://www.reddit.com/submit?url=' + u + '&title=' + encodeURIComponent(
      'Same salary, 0% income tax: what ' + moneyLocal(state.salaryLocal) + ' a year leaves you in Dubai');
    $('btnWhatsapp').href = 'https://wa.me/?text=' + encodeURIComponent(text + ' ' + PROMO_URL);
  }

  /* ---------------- share card (canvas) ---------------- */

  var CARD = { w: 1080, h: 1350 };
  var lastWide = null;

  function paintCard() {
    var cv = $('shareCanvas');
    if (!cv || !cv.getContext) { return; }
    CARD.w = 1080; CARD.h = 1350;
    cv.width = CARD.w; cv.height = CARD.h;
    drawCard(cv.getContext('2d'), CARD.w, CARD.h, state.calc);
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  var SHORT = { US: 'the US', GB: 'the UK', CA: 'Canada', AU: 'Australia', SG: 'Singapore', DE: 'Germany', AE: 'the UAE' };
  function shortName(code) { return SHORT[code] || country(code).name; }

  function drawCard(ctx, W, H, c) {
    if (!c) { return; }
    var nb = W / 1080;
    ctx.clearRect(0, 0, W, H);

    var g = ctx.createLinearGradient(0, 0, W * 0.55, H);
    g.addColorStop(0, '#061922');
    g.addColorStop(0.5, '#0a2836');
    g.addColorStop(1, '#0b3a47');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    var glow = ctx.createRadialGradient(W * 0.88, H * 0.02, 10, W * 0.88, H * 0.02, W * 0.8);
    glow.addColorStop(0, 'rgba(216,165,72,.34)');
    glow.addColorStop(1, 'rgba(216,165,72,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);


    var P = 76 * nb;
    ctx.textBaseline = 'top';

    /* header */
    ctx.fillStyle = '#d8a548';
    ctx.font = '700 ' + (24 * nb) + 'px Inter, system-ui, sans-serif';
    if ('letterSpacing' in ctx) { ctx.letterSpacing = (4 * nb) + 'px'; }
    ctx.fillText('UAE DESK', P, 58 * nb);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(234,242,244,.50)';
    ctx.font = '600 ' + (21 * nb) + 'px Inter, system-ui, sans-serif';
    ctx.fillText('DUBAI WEALTH SIMULATOR', W - P, 60 * nb);
    ctx.textAlign = 'left';
    if ('letterSpacing' in ctx) { ctx.letterSpacing = '0px'; }

    var body = '600 ' + (32 * nb) + 'px Inter, system-ui, sans-serif';
    var label = '700 ' + (24 * nb) + 'px Inter, system-ui, sans-serif';

    /* salary */
    ctx.fillStyle = 'rgba(234,242,244,.55)';
    ctx.font = label;
    if ('letterSpacing' in ctx) { ctx.letterSpacing = (2 * nb) + 'px'; }
    ctx.fillText('MY SALARY', P, 160 * nb);
    if ('letterSpacing' in ctx) { ctx.letterSpacing = '0px'; }
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 ' + (100 * nb) + 'px Inter, system-ui, sans-serif';
    ctx.fillText(moneyLocal(state.salaryLocal), P, 198 * nb);

    var y = 352 * nb;

    if (c.home !== 'AE') {
      ctx.fillStyle = 'rgba(234,242,244,.66)';
      ctx.font = body;
      ctx.fillText('In ' + shortName(c.home) + ' you keep', P, y);
      ctx.fillStyle = '#d7e4e8';
      ctx.font = '800 ' + (66 * nb) + 'px Inter, system-ui, sans-serif';
      ctx.fillText(moneyLocal(c.homeNetLocal, c.homeCurrency), P, y + 44 * nb);
      y += 172 * nb;

      ctx.fillStyle = 'rgba(234,242,244,.66)';
      ctx.font = body;
      ctx.fillText('In Dubai you keep', P, y);
      y += 44 * nb;
    } else {
      ctx.fillStyle = 'rgba(234,242,244,.66)';
      ctx.font = body;
      ctx.fillText('In Dubai you keep', P, y);
      y += 44 * nb;
    }

    var gold = ctx.createLinearGradient(P, 0, W - P, 0);
    gold.addColorStop(0, '#f4d79b');
    gold.addColorStop(0.55, '#d8a548');
    gold.addColorStop(1, '#b9822d');
    ctx.fillStyle = gold;
    ctx.font = '800 ' + (92 * nb) + 'px Inter, system-ui, sans-serif';
    ctx.fillText(moneyLocal(fromUSD(c.dubaiNetUSD)), P, y);
    y += 132 * nb;

    if (c.home !== 'AE') {
      var pill = (c.gapUSD >= 0 ? '+' : '\u2212') + moneyLocal(Math.abs(fromUSD(c.gapUSD))) + ' A YEAR';
      ctx.font = '800 ' + (32 * nb) + 'px Inter, system-ui, sans-serif';
      var pw = ctx.measureText(pill).width + 54 * nb;
      ctx.fillStyle = 'rgba(44,168,149,.18)';
      roundRect(ctx, P, y, pw, 60 * nb, 30 * nb);
      ctx.fill();
      ctx.strokeStyle = 'rgba(87,214,183,.5)';
      ctx.lineWidth = 2 * nb;
      ctx.stroke();
      ctx.fillStyle = '#9ff0d5';
      ctx.fillText(pill, P + 27 * nb, y + 14 * nb);
      y += 100 * nb;
    }

    /* score */
    ctx.strokeStyle = 'rgba(255,255,255,.13)';
    ctx.lineWidth = 2 * nb;
    ctx.beginPath();
    ctx.moveTo(P, y); ctx.lineTo(W - P, y); ctx.stroke();
    y += 34 * nb;

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 ' + (72 * nb) + 'px Inter, system-ui, sans-serif';
    var sc = c.score + '/100';
    ctx.fillText(sc, P, y);
    var scw = ctx.measureText(sc).width;
    ctx.fillStyle = '#d8a548';
    ctx.font = '700 ' + (36 * nb) + 'px Inter, system-ui, sans-serif';
    ctx.fillText(titleFor(c.score).toUpperCase(), P + scw + 24 * nb, y + 24 * nb);

    /* what it buys */
    y += 116 * nb;
    ctx.fillStyle = 'rgba(234,242,244,.5)';
    ctx.font = label;
    if ('letterSpacing' in ctx) { ctx.letterSpacing = (2 * nb) + 'px'; }
    ctx.fillText(state.goal !== null ? 'YOUR GOAL, AT THIS SAVING RATE' : 'AT THIS SAVING RATE', P, y);
    if ('letterSpacing' in ctx) { ctx.letterSpacing = '0px'; }
    y += 44 * nb;

    var picks;
    if (state.goal !== null) {
      picks = [TROPHIES[state.goal]].concat([TROPHIES[0], TROPHIES[2], TROPHIES[6]].filter(function (t, i) {
        return TROPHIES.indexOf(t) !== state.goal;
      })).slice(0, 3);
    } else {
      picks = [TROPHIES[0], TROPHIES[2], TROPHIES[6]];
    }
    picks.forEach(function (t) {
      var lab = yearsLabel(monthsToAfford(t.usd, c.saveMonthlyUSD));
      ctx.fillStyle = 'rgba(234,242,244,.72)';
      ctx.font = '500 ' + (30 * nb) + 'px Inter, system-ui, sans-serif';
      ctx.fillText(t.name, P, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = lab ? '#ffffff' : '#e0b06a';
      ctx.font = '800 ' + (34 * nb) + 'px Inter, system-ui, sans-serif';
      ctx.fillText(lab ? lab.big : 'out of reach', W - P, y);
      ctx.textAlign = 'left';
      y += 50 * nb;
    });

    /* footer */
    ctx.fillStyle = 'rgba(234,242,244,.62)';
    ctx.font = '600 ' + (28 * nb) + 'px Inter, system-ui, sans-serif';
    ctx.fillText('Run yours \u2192 uae-desk.github.io/uae-guide/sim/', P, H - 120 * nb);
    ctx.fillStyle = 'rgba(234,242,244,.38)';
    ctx.font = '500 ' + (23 * nb) + 'px Inter, system-ui, sans-serif';
    ctx.fillText('2026 tax rates \u00b7 estimates, not financial advice', P, H - 80 * nb);

    var bar = ctx.createLinearGradient(0, 0, W, 0);
    bar.addColorStop(0, 'rgba(216,165,72,0)');
    bar.addColorStop(0.5, 'rgba(240,207,139,.85)');
    bar.addColorStop(1, 'rgba(216,165,72,0)');
    ctx.fillStyle = bar;
    ctx.fillRect(0, H - 4 * nb, W, 4 * nb);
  }

  function canvasBlob(cb) {
    var cv = $('shareCanvas');
    if (cv.toBlob) { cv.toBlob(function (b) { cb(b); }, 'image/png'); }
    else { cb(null); }
  }

  function downloadCard(c, wide) {
    if (!c) { return; }
    var W = wide ? 1200 : 1080, H = wide ? 630 : 1350;
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    if (wide) { drawWide(cv.getContext('2d'), W, H, c); }
    else { drawCard(cv.getContext('2d'), W, H, c); }
    var name = wide ? 'dubai-wealth-card-wide.png' : 'dubai-wealth-story.png';
    cv.toBlob(function (blob) {
      if (!blob) { return; }
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      $('copyStatus').textContent = 'Saved ' + name + ' to your downloads.';
    }, 'image/png');
  }

  function drawWide(ctx, W, H, c) {
    var nb = H / 630;
    var g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#061922');
    g.addColorStop(1, '#0b3a47');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    var glow = ctx.createRadialGradient(W * 0.92, H * 0.05, 10, W * 0.92, H * 0.05, W * 0.65);
    glow.addColorStop(0, 'rgba(216,165,72,.34)');
    glow.addColorStop(1, 'rgba(216,165,72,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    var P = 60 * nb;
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#d8a548';
    ctx.font = '700 ' + (20 * nb) + 'px Inter, system-ui, sans-serif';
    ctx.fillText('UAE DESK  \u00b7  DUBAI WEALTH SIMULATOR', P, 44 * nb);

    ctx.fillStyle = '#fff';
    ctx.font = '800 ' + (50 * nb) + 'px Inter, system-ui, sans-serif';
    ctx.fillText(moneyLocal(state.salaryLocal) + ' a year', P, 88 * nb);

    var y = 168 * nb;
    if (c.home !== 'AE') {
      ctx.fillStyle = 'rgba(234,242,244,.7)';
      ctx.font = '600 ' + (26 * nb) + 'px Inter, system-ui, sans-serif';
      ctx.fillText('Keeps ' + moneyLocal(c.homeNetLocal, c.homeCurrency) + ' in ' + shortName(c.home), P, y);
      y += 40 * nb;
      ctx.fillStyle = '#fff';
      ctx.font = '700 ' + (26 * nb) + 'px Inter, system-ui, sans-serif';
      ctx.fillText('Keeps ' + moneyLocal(fromUSD(c.dubaiNetUSD)) + ' in Dubai', P, y);
      y += 48 * nb;
      ctx.fillStyle = '#9ff0d5';
      ctx.font = '800 ' + (40 * nb) + 'px Inter, system-ui, sans-serif';
      ctx.fillText((c.gapUSD >= 0 ? '+' : '\u2212') + moneyLocal(Math.abs(fromUSD(c.gapUSD))) + ' a year', P, y);
    } else {
      ctx.fillStyle = '#fff';
      ctx.font = '700 ' + (28 * nb) + 'px Inter, system-ui, sans-serif';
      ctx.fillText('Keeps ' + moneyLocal(fromUSD(c.dubaiNetUSD)) + ' in Dubai, no income tax', P, y);
    }

    var rx = W * 0.63;
    ctx.fillStyle = 'rgba(255,255,255,.5)';
    ctx.font = '700 ' + (18 * nb) + 'px Inter, system-ui, sans-serif';
    ctx.fillText('WEALTH SCORE', rx, 96 * nb);
    ctx.fillStyle = '#fff';
    ctx.font = '800 ' + (100 * nb) + 'px Inter, system-ui, sans-serif';
    ctx.fillText(String(c.score), rx, 122 * nb);
    ctx.fillStyle = '#d8a548';
    ctx.font = '700 ' + (28 * nb) + 'px Inter, system-ui, sans-serif';
    ctx.fillText(titleFor(c.score), rx, 240 * nb);
    ctx.fillStyle = 'rgba(234,242,244,.6)';
    ctx.font = '500 ' + (21 * nb) + 'px Inter, system-ui, sans-serif';
    ctx.fillText(moneyLocal(fromUSD(c.saveMonthlyUSD)) + '/month at 6% \u00b7 ' + moneyLocal(fromUSD(c.pot10)) + ' in 10 years', rx, 286 * nb);

    ctx.fillStyle = 'rgba(234,242,244,.5)';
    ctx.font = '600 ' + (21 * nb) + 'px Inter, system-ui, sans-serif';
    ctx.fillText('uae-desk.github.io/uae-guide/sim/', P, H - 62 * nb);

    var bar2 = ctx.createLinearGradient(0, 0, W, 0);
    bar2.addColorStop(0, 'rgba(216,165,72,0)');
    bar2.addColorStop(0.5, 'rgba(240,207,139,.85)');
    bar2.addColorStop(1, 'rgba(216,165,72,0)');
    ctx.fillStyle = bar2;
    ctx.fillRect(0, H - 3 * nb, W, 3 * nb);
  }

  /* ---------------- input wiring ---------------- */

  function setSalary(local, fromSlider) {
    state.salaryLocal = Math.max(0, Math.min(50000000, local));
    if (fromSlider) {
      $('salaryInput').value = Math.round(state.salaryLocal);
    } else {
      var r = $('salaryRange');
      r.value = clamp(state.salaryLocal, +r.min, +r.max);
      paintRange($('salaryRange'));
    }
    render();
  }

  function paintRange(el) {
    var min = +el.min, max = +el.max, v = +el.value;
    var pctv = max > min ? ((v - min) / (max - min)) * 100 : 0;
    el.style.setProperty('--fill', pctv + '%');
  }

  function scaleSalaryRange() {
    var r = $('salaryRange');
    var min = 12000 * fx(state.currency);
    var max = 500000 * fx(state.currency);
    var step = niceStep(max - min, 200);
    r.min = Math.round(min / step) * step;
    r.max = Math.round(max / step) * step;
    r.step = step;
    $('rangeMin').textContent = moneyLocal(+r.min);
    $('rangeMax').textContent = moneyLocal(+r.max);
  }

  function scaleSpendRange(c) {
    var r = $('spendRange');
    var monthlyNet = fromUSD(c.dubaiNetUSD / 12);
    var max = Math.max(1000, Math.ceil(monthlyNet * 1.6 / 250) * 250);
    var step = niceStep(max, 80);
    r.min = 0;
    r.max = Math.round(max / step) * step;
    r.step = step;
    r.value = clamp(state.spendLocal, 0, +r.max);
    paintRange(r);
  }

  function wire() {
    var salaryRange = $('salaryRange');
    var salaryInput = $('salaryInput');
    var spendRange = $('spendRange');
    var spendInput = $('spendInput');

    salaryRange.addEventListener('input', function () {
      setSalary(+salaryRange.value, true);
      paintRange(salaryRange);
    });
    salaryInput.addEventListener('input', function () {
      var v = parseFloat(salaryInput.value);
      if (isNaN(v)) { return; }
      setSalary(v, false);
    });
    salaryInput.addEventListener('blur', function () {
      salaryInput.value = Math.round(state.salaryLocal);
    });

    spendRange.addEventListener('input', function () {
      state.spendTouched = true;
      state.spendLocal = +spendRange.value;
      spendInput.value = Math.round(state.spendLocal);
      paintRange(spendRange);
      render();
    });
    spendInput.addEventListener('input', function () {
      var v = parseFloat(spendInput.value);
      if (isNaN(v)) { return; }
      state.spendTouched = true;
      state.spendLocal = Math.max(0, v);
      var r = $('spendRange');
      r.value = clamp(state.spendLocal, +r.min, +r.max);
      paintRange(r);
      render();
    });

    $('currencySelect').addEventListener('change', function () {
      var usdSalary = toUSD(state.salaryLocal);
      var usdSpend = toUSD(state.spendLocal);
      state.currency = $('currencySelect').value;
      state.salaryLocal = Math.round(fromUSD(usdSalary));
      state.spendLocal = Math.round(fromUSD(usdSpend));
      scaleSalaryRange();
      salaryInput.value = Math.round(state.salaryLocal);
      salaryRange.value = clamp(state.salaryLocal, +salaryRange.min, +salaryRange.max);
      paintRange(salaryRange);
      render();
      scaleSpendRange(state.calc);
    });

    $('homeSelect').addEventListener('change', function () {
      state.home = $('homeSelect').value;
      render();
    });

    document.querySelectorAll('.presets button').forEach(function (b) {
      b.addEventListener('click', function () {
        setSalary(fromUSD(+b.getAttribute('data-preset')), false);
      });
    });

    $('btnCopy').addEventListener('click', function () {
      var c = state.calc;
      if (!c) { return; }
      var text = shareText(c);
      var done = function () { $('copyStatus').textContent = 'Link and text copied \u2014 paste it anywhere.'; };
      var fallback = function () {
        $('copyStatus').textContent = legacyCopy(text)
          ? 'Link and text copied \u2014 paste it anywhere.'
          : 'Copy is blocked in this browser \u2014 the link is ' + PROMO_URL;
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, fallback);
      } else {
        fallback();
      }
    });

    $('trophies').addEventListener('click', function (ev) {
      var btn = ev.target.closest ? ev.target.closest('[data-goal]') : null;
      if (!btn) { return; }
      var i = +btn.getAttribute('data-goal');
      state.goal = state.goal === i ? null : i;
      render();
    });

    $('btnDownload').addEventListener('click', function () { downloadCard(state.calc, false); });
    $('btnDownloadWide').addEventListener('click', function () { downloadCard(state.calc, true); });

    $('btnShare').addEventListener('click', function () {
      var c = state.calc;
      if (!c) { return; }
      var text = shareText(c);
      var cv = $('shareCanvas');
      if (navigator.canShare && cv.toBlob) {
        cv.toBlob(function (blob) {
          var file = blob ? new File([blob], 'dubai-wealth-story.png', { type: 'image/png' }) : null;
          if (file && navigator.canShare({ files: [file] })) {
            navigator.share({ files: [file], text: text, url: PROMO_URL }).catch(function () {});
          } else if (navigator.share) {
            navigator.share({ title: 'Dubai wealth simulator', text: text, url: PROMO_URL }).catch(function () {});
          } else {
            downloadCard(c, false);
            $('copyStatus').textContent = 'This browser cannot share directly — the card was saved, and the link is in the copy button.';
          }
        }, 'image/png');
      } else if (navigator.share) {
        navigator.share({ title: 'Dubai wealth simulator', text: text, url: PROMO_URL }).catch(function () {});
      } else {
        downloadCard(c, false);
        $('copyStatus').textContent = 'This browser cannot share directly — the card was saved to your downloads.';
      }
    });

    /* toolkit placeholder: one line to switch on when the Polar store clears verification */
    $('btnToolkit').addEventListener('click', function () {
      var url = this.getAttribute('data-checkout');
      if (url) { window.open(url, '_blank', 'noopener'); return; }
      var note = document.getElementById('toolkitNote');
      if (!note) {
        note = document.createElement('p');
        note.id = 'toolkitNote';
        note.style.cssText = 'font-size:.84rem;color:#7c5616;font-weight:600;margin-top:4px';
        this.parentNode.insertBefore(note, this.nextSibling);
      }
      note.textContent = 'Not open yet: the store is in its final payment verification. The $19 checkout will be linked here — nothing to sign up for in the meantime.';
    });

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { if (state.calc) { paintCard(); } });
    }

    window.addEventListener('resize', function () {
      if (window.innerWidth > 700) { paintCard(); }
    });
  }

  function init() {
    scaleSalaryRange();
    $('salaryRange').value = clamp(state.salaryLocal, +$('salaryRange').min, +$('salaryRange').max);
    paintRange($('salaryRange'));
    wire();
    render();
    scaleSpendRange(state.calc);
    paintRange($('spendRange'));
    document.querySelectorAll('[data-year]').forEach(function (el) {
      el.textContent = new Date().getFullYear();
    });
    if (!reduceMotion) {
      document.documentElement.classList.add('sim-ready');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
