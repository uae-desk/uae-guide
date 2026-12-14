/* UAE Tools Desk — AED / KRW / USD exchange and exchange-route calculator
   Live mid rate: https://open.er-api.com/v6/latest/AED (ExchangeRate-API, no key, CORS open).
   The dirham has been pegged at 1 USD = 3.6725 AED since 1997, so USD is fixed and KRW moves.
   Route spreads are user-editable assumptions; the defaults are the middle of the published
   ranges quoted on the page (see "가정" panel). Nothing typed here leaves the browser. */
(function () {
  'use strict';

  var form = document.getElementById('ex-form');
  if (!form) { return; }

  var PEG = 3.6725;                 // AED per USD, fixed
  var FALLBACK_KRW = 360.94;        // KRW per AED at 2026-12-13, used when the API does not answer
  var FALLBACK_STAMP = '2026-12-13';
  var API = 'https://open.er-api.com/v6/latest/AED';

  var state = {
    amount: 1000000,
    unit: 'KRW',
    krwPerAed: FALLBACK_KRW,
    live: false,
    stamp: FALLBACK_STAMP
  };

  // Assumption defaults, percent of the amount (all legs included)
  var cfg = { travel: 0.25, usd: 1.75, city: 0.75, krAed: 5.5, airport: 10, };

  var $ = function (id) { return document.getElementById(id); };
  var krwFmt = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 0 });
  var aedFmt = new Intl.NumberFormat('en-AE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  var usdFmt = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  var rateFmt = new Intl.NumberFormat('ko-KR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  var rate1Fmt = new Intl.NumberFormat('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  function krw(n) { return krwFmt.format(Math.round(n)) + '원'; }
  function aed(n) { return 'AED ' + aedFmt.format(n); }
  function usd(n) { return '$' + usdFmt.format(n); }
  function pct(n) { return new Intl.NumberFormat('ko-KR', { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(n) + '%'; }

  function unit() {
    var r = form.querySelector('input[name="unit"]:checked');
    return r ? r.value : 'KRW';
  }

  function number(el) {
    var v = parseFloat(String(el.value).replace(/,/g, ''));
    return isFinite(v) && v >= 0 ? v : 0;
  }

  function inAed(amount, u) {
    if (u === 'AED') { return amount; }
    if (u === 'USD') { return amount * PEG; }
    return state.krwPerAed > 0 ? amount / state.krwPerAed : 0;
  }

  function stampOf(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) { return FALLBACK_STAMP; }
    var p = {};
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Dubai', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hour12: false
    }).formatToParts(d).forEach(function (x) { p[x.type] = x.value; });
    return p.year + '-' + p.month + '-' + p.day + ' ' + p.hour + ':' + p.minute;
  }

  // ---- route model -------------------------------------------------------
  function routes() {
    return [
      {
        key: 'r-travel',
        cost: cfg.travel,
        // one leg: card charges near the mid rate
        note: ''
      },
      {
        key: 'r-usd',
        cost: cfg.usd + cfg.city,
        note: '한국 달러 ' + pct(cfg.usd) + ' + 시내 ' + pct(cfg.city)
      },
      {
        key: 'r-kr',
        cost: cfg.krAed,
        note: ''
      },
      {
        key: 'r-airport',
        cost: cfg.usd + cfg.airport,
        note: '한국 달러 ' + pct(cfg.usd) + ' + 공항 ' + pct(cfg.airport)
      }
    ];
  }

  function renderRates() {
    var perUsd = state.krwPerAed * PEG;
    $('rate-aedkrw').textContent = rateFmt.format(state.krwPerAed) + '원';
    $('rate-usdkrw').textContent = rate1Fmt.format(perUsd) + '원';
    $('rate-usdaed').textContent = '1 USD = 3.6725 AED';

    var badge = $('rate-status');
    if (state.live) {
      badge.className = 'rate-badge live';
      badge.textContent = '실시간 환율 · ' + state.stamp + ' (두바이) · open.er-api.com';
    } else {
      badge.className = 'rate-badge fallback';
      badge.textContent = '최근 기준 환율 ' + state.stamp + ' · 실시간 환율을 받지 못해 고정값으로 계산합니다';
    }
  }

  function renderConvert() {
    var u = unit();
    var a = inAed(state.amount, u);
    $('out-aed').textContent = aed(a);
    $('out-krw').textContent = krw(a * state.krwPerAed);
    $('out-usd').textContent = usd(a / PEG);

    ['AED', 'KRW', 'USD'].forEach(function (c) {
      var row = $('row-' + c.toLowerCase());
      if (row) { row.classList.toggle('is-active', c === u); }
    });

    $('unit-hint').textContent = u === 'KRW'
      ? '원화를 기준으로 디르함·달러를 계산합니다.'
      : (u === 'AED' ? '디르함을 기준으로 원화·달러를 계산합니다.' : '달러를 기준으로 디르함·원화를 계산합니다.');
  }

  function renderCompare() {
    var u = unit();
    var krwAmount = inAed(state.amount, u) * state.krwPerAed;
    var nodes = document.querySelectorAll('#cmp-table tbody tr');
    if (!(krwAmount > 0)) {
      nodes.forEach(function (tr) { tr.classList.remove('best'); });
      ['r-travel', 'r-usd', 'r-kr', 'r-airport'].forEach(function (k) {
        $(k + '-rate').textContent = '—';
        $(k + '-pct').textContent = '—';
        $(k + '-aed').textContent = '—';
        $(k + '-loss').textContent = '—';
      });
      $('cmp-summary').textContent = '위 계산기에 금액을 넣으면 경로별 수령액을 비교합니다.';
      return;
    }

    var list = routes().map(function (r) {
      var rate = state.krwPerAed * (1 + r.cost / 100);
      var got = rate > 0 ? krwAmount / rate : 0;
      r.rate = rate;
      r.got = got;
      return r;
    });
    var best = list.reduce(function (m, r) { return r.got > m ? r.got : m; }, 0);

    list.forEach(function (r) {
      $(r.key + '-rate').textContent = rateFmt.format(r.rate) + '원';
      $(r.key + '-pct').textContent = pct(r.cost);
      $(r.key + '-aed').textContent = aedFmt.format(r.got);
      var loss = (best - r.got) * state.krwPerAed;
      $(r.key + '-loss').textContent = loss < 1 ? '최선' : '-' + krw(loss);
      var noteEl = $(r.key + '-note');
      if (noteEl) { noteEl.textContent = r.note; }
      var tr = $(r.key + '-rate').closest('tr');
      if (tr) { tr.classList.toggle('best', loss < 1); }
    });

    var worst = list.reduce(function (w, r) { return r.got < w.got ? r : w; }, list[0]);
    var bestRow = list.reduce(function (b, r) { return r.got > b.got ? r : b; }, list[0]);
    $('cmp-summary').innerHTML = krw(krwAmount) + '을 디르함으로 바꾸면 가장 유리한 <strong>' +
      $('label-' + bestRow.key).textContent.trim() + '</strong>에서 ' + aed(bestRow.got) +
      ', 가장 불리한 <strong>' + $('label-' + worst.key).textContent.trim() + '</strong>에서 ' +
      aed(worst.got) + ' — 차이는 <strong>' + krw((bestRow.got - worst.got) * state.krwPerAed) + '</strong>입니다.';
  }

  function render() {
    renderRates();
    renderConvert();
    renderCompare();
  }

  // ---- live rate ---------------------------------------------------------
  function fetchRate() {
    var badge = $('rate-status');
    badge.className = 'rate-badge loading';
    badge.textContent = '환율을 불러오는 중…';

    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 8000) : null;

    fetch(API, { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { if (!r.ok) { throw new Error('HTTP ' + r.status); } return r.json(); })
      .then(function (d) {
        if (!d || d.result !== 'success' || !d.rates || typeof d.rates.KRW !== 'number') {
          throw new Error('unexpected payload');
        }
        state.krwPerAed = d.rates.KRW;
        state.live = true;
        state.stamp = stampOf(d.time_last_update_utc || '');
        render();
      })
      .catch(function () {
        state.krwPerAed = FALLBACK_KRW;
        state.live = false;
        state.stamp = FALLBACK_STAMP;
        render();
      })
      .then(function () { if (timer) { clearTimeout(timer); } });
  }

  // ---- events ------------------------------------------------------------
  form.addEventListener('input', function (e) {
    if (e.target.name === 'unit') {
      state.unit = unit();
      // reload the chips for the chosen unit
      chips(state.unit);
    } else if (e.target.id === 'amount') {
      state.amount = number(e.target);
    }
    render();
  });

  form.addEventListener('change', function (e) {
    if (e.target.name === 'unit') { state.unit = unit(); chips(state.unit); render(); }
  });

  var CHIPS = {
    KRW: [100000, 500000, 1000000, 3000000],
    AED: [500, 1000, 3000, 5000],
    USD: [100, 500, 1000, 3000]
  };
  function chipLabel(v, u) {
    if (u === 'KRW') { return v >= 10000 ? (v / 10000) + '만원' : v + '원'; }
    if (u === 'AED') { return 'AED ' + krwFmt.format(v); }
    return '$' + krwFmt.format(v);
  }
  function chips(u) {
    var box = $('chips');
    box.innerHTML = '';
    CHIPS[u].forEach(function (v) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.textContent = chipLabel(v, u);
      b.addEventListener('click', function () {
        state.amount = v;
        $('amount').value = v;
        render();
      });
      box.appendChild(b);
    });
  }

  var refresh = $('rate-refresh');
  if (refresh) { refresh.addEventListener('click', fetchRate); }

  ['cfg-travel', 'cfg-usd', 'cfg-city', 'cfg-kraed', 'cfg-airport'].forEach(function (id) {
    var el = $(id);
    if (!el) { return; }
    el.addEventListener('input', function () {
      var v = parseFloat(el.value);
      if (!isFinite(v) || v < 0) { v = 0; }
      if (v > 50) { v = 50; }
      if (id === 'cfg-travel') { cfg.travel = v; }
      if (id === 'cfg-usd') { cfg.usd = v; }
      if (id === 'cfg-city') { cfg.city = v; }
      if (id === 'cfg-kraed') { cfg.krAed = v; }
      if (id === 'cfg-airport') { cfg.airport = v; }
      renderCompare();
    });
  });

  var reset = $('cfg-reset');
  if (reset) {
    reset.addEventListener('click', function (e) {
      e.preventDefault();
      cfg = { travel: 0.25, usd: 1.75, city: 0.75, krAed: 5.5, airport: 10 };
      $('cfg-travel').value = cfg.travel;
      $('cfg-usd').value = cfg.usd;
      $('cfg-city').value = cfg.city;
      $('cfg-kraed').value = cfg.krAed;
      $('cfg-airport').value = cfg.airport;
      render();
    });
  }

  // 상황별 프리셋 — 한 번 누르면 통화·금액이 같이 바뀌고 바로 계산된다
  var SCENES = [
    { t: '여행자 100만원', u: 'KRW', a: 1000000 },
    { t: '4인 가족 300만원', u: 'KRW', a: 3000000 },
    { t: '월급 송금 AED 5,000', u: 'AED', a: 5000 }
  ];
  function scenes() {
    var box = $('scenes');
    if (!box) { return; }
    box.innerHTML = '';
    var lbl = document.createElement('span');
    lbl.className = 'chips-lbl';
    lbl.textContent = '상황별';
    box.appendChild(lbl);
    SCENES.forEach(function (s) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip chip-scene';
      b.textContent = s.t;
      b.addEventListener('click', function () {
        var r = form.querySelector('input[name="unit"][value=' + s.u + ']');
        if (r) { r.checked = true; }
        state.unit = s.u;
        state.amount = s.a;
        $('amount').value = s.a;
        chips(state.unit);
        render();
      });
      box.appendChild(b);
    });
  }

  // initial paint, then live rate
  state.unit = unit();
  state.amount = number($('amount'));
  chips(state.unit);
  scenes();
  render();
  fetchRate();
})();
