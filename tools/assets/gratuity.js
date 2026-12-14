/* UAE Tools Desk — end-of-service gratuity calculator (2026)
   Rules: Federal Decree-Law No. 33 of 2021, Article 51 (and Article 67 for 30-day months,
   Article 53 for the 14-day payment deadline). Part-time is not modelled here on purpose:
   it is prorated by contracted hours under Article 30 of Cabinet Resolution 1/2022. */
(function () {
  'use strict';

  var form = document.getElementById('gratuity-form');
  if (!form) { return; }

  var $ = function (id) { return document.getElementById(id); };
  var basicEl = $('basic'), startEl = $('start'), endEl = $('end'), unpaidEl = $('unpaid');
  var amountEl = $('amount'), subEl = $('result-sub'), detailsEl = $('details'), noteEl = $('result-note');
  var flagEl = $('flag'), presetsEl = $('presets');

  var money = new Intl.NumberFormat('en-AE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  var plain = new Intl.NumberFormat('en-AE', { maximumFractionDigits: 2 });

  function aed(n) { return 'AED ' + money.format(n); }
  function days(n) { return plain.format(Math.round(n * 100) / 100) + '일'; }
  function todayISO() {
    var t = new Date();
    return new Date(t.getTime() - t.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }

  if (!endEl.value) { endEl.value = todayISO(); }

  function parseDate(v) {
    if (!v) { return null; }
    var p = v.split('-');
    if (p.length !== 3) { return null; }
    var d = Date.UTC(+p[0], +p[1] - 1, +p[2]);
    return isNaN(d) ? null : d;
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function subtractYearsMonths(iso, years, months) {
    var p = iso.split('-');
    var y = +p[0] - years, m = +p[1] - 1 - months, d = +p[2];
    while (m < 0) { m += 12; y -= 1; }
    var last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    if (d > last) { d = last; }
    return y + '-' + pad(m + 1) + '-' + pad(d);
  }

  function svcText(s) { return s.y + '년 ' + s.m + '개월 ' + s.d + '일'; }

  function serviceYears(totalDays) {
    var y = Math.floor(totalDays / 365);
    var rest = totalDays - y * 365;
    var m = Math.floor(rest / 30);
    var d = Math.round(rest - m * 30);
    return { y: y, m: m, d: d };
  }

  function setFlag(kind, html) {
    flagEl.className = 'verdict ' + kind;
    flagEl.innerHTML = html;
    flagEl.hidden = false;
  }

  function addRow(label, value, strong) {
    var row = document.createElement('div');
    if (strong) { row.className = 'strong'; }
    var a = document.createElement('span'); a.textContent = label;
    var b = document.createElement('span'); b.textContent = value;
    row.appendChild(a); row.appendChild(b);
    detailsEl.appendChild(row);
  }

  function render() {
    var basic = parseFloat(basicEl.value);
    var s = parseDate(startEl.value);
    var e = parseDate(endEl.value);
    var unpaid = Math.max(0, parseFloat(unpaidEl.value) || 0);

    detailsEl.innerHTML = '';
    noteEl.textContent = '';
    flagEl.hidden = true;

    if (!basic || basic <= 0) {
      amountEl.textContent = 'AED 0.00';
      subEl.textContent = '월 기본급을 입력하면 계산이 시작됩니다.';
      setFlag('warn', '기본급은 0보다 커야 합니다.');
      return;
    }
    if (!s || !e) {
      amountEl.textContent = 'AED 0.00';
      subEl.textContent = '입사일과 마지막 근무일을 모두 입력하세요.';
      return;
    }
    if (e <= s) {
      amountEl.textContent = 'AED 0.00';
      subEl.textContent = '마지막 근무일은 입사일보다 뒤여야 합니다.';
      setFlag('warn', '날짜를 확인하세요. 마지막 근무일이 입사일과 같거나 앞섭니다.');
      return;
    }

    var gross = (e - s) / 86400000;
    var netDays = Math.max(0, gross - unpaid);
    var years = netDays / 365;
    var daily = basic / 30;
    var svc = serviceYears(netDays);
    var cap = basic * 24;

    if (years < 1) {
      amountEl.textContent = 'AED 0.00';
      subEl.textContent = svcText(svc) + ' 근무 — 1년 미만은 지급 대상이 아닙니다';
      addRow('근속 기간', svcText(svc) + (unpaid ? ' (무급 ' + Math.round(unpaid) + '일 제외)' : ''));
      addRow('일 기본급', aed(daily) + '  (기본급 ÷ 30)');
      addRow('지급 요건', '계속 근속 1년 이상 (제51조 2항)');
      addRow('1년까지 남은 기간', days(365 - netDays));
      noteEl.textContent = '1년을 채우지 못하면 퇴직금이 없습니다. 1년을 넘긴 뒤의 남는 기간만 비례로 지급합니다(제51조 3항). 무급 휴직·무급 결근일은 근속에서 빠집니다.';
      setFlag('warn', '계속 근속 1년 미만이라 아직 퇴직금이 쌓이지 않았습니다.');
      return;
    }

    var first5 = Math.min(years, 5);
    var beyond = Math.max(0, years - 5);
    var accrualDays = first5 * 21 + beyond * 30;
    var raw = daily * accrualDays;
    var payable = Math.min(raw, cap);

    amountEl.textContent = aed(payable);
    subEl.textContent = aed(basic) + ' 기본급 기준 · ' + svcText(svc) + ' 근무' + (unpaid ? ' (무급 ' + Math.round(unpaid) + '일 제외)' : '');

    addRow('근속 기간', svcText(svc) + (unpaid ? ' (무급 ' + Math.round(unpaid) + '일 제외)' : ''));
    addRow('일 기본급', aed(daily) + '  (기본급 ÷ 30)');
    addRow('첫 5년 적립 (21일/년)', '21 × ' + plain.format(daily) + ' × ' + plain.format(first5) + '년 = ' + days(first5 * 21));
    if (beyond > 0) {
      addRow('5년 초과 적립 (30일/년)', '30 × ' + plain.format(daily) + ' × ' + plain.format(Math.round(beyond * 100) / 100) + '년 = ' + days(beyond * 30));
    }
    addRow('적립일수 합계', days(accrualDays));
    addRow('계산된 퇴직금', aed(raw));
    addRow('법정 상한 (기본급 24개월)', aed(cap));
    if (raw > cap) {
      addRow('상한 초과분', '− ' + aed(raw - cap));
      noteEl.textContent = '2년치 임금 상한(제51조 6항)이 적용돼 ' + aed(raw - cap) + '이 빠집니다. 근속 25년 6개월부터 상한에 닿습니다.';
      setFlag('warn', '근속이 길어 2년치 임금 상한이 적용됩니다. 지급액은 상한에서 멈춥니다.');
    } else {
      noteEl.textContent = '공제 전 금액입니다. 지급 기한은 계약 종료일부터 14일(제53조)이고, 공제는 법령·판결로 정해진 금액만 가능합니다(제51조 7항, 시행령 제29조).';
    }
    addRow('지급액', aed(payable), true);
  }

  /* One-click presets — the situations Koreans in the UAE ask about most. */
  var PRESETS = [
    { t: '1년 6개월', basic: 8000, y: 1, m: 6 },
    { t: '3년', basic: 10000, y: 3, m: 0 },
    { t: '5년', basic: 12000, y: 5, m: 0 },
    { t: '7년 6개월', basic: 15000, y: 7, m: 6 },
    { t: '26년 (상한 확인)', basic: 20000, y: 26, m: 0 }
  ];

  if (presetsEl) {
    presetsEl.innerHTML = '<span class="chips-lbl">바로 계산</span>' + PRESETS.map(function (p, i) {
      return '<button type="button" class="chip" data-i="' + i + '"><b>' + p.t + '</b> · AED ' + p.basic.toLocaleString('en-AE') + '</button>';
    }).join('');

    presetsEl.addEventListener('click', function (ev) {
      var b = ev.target.closest('.chip');
      if (!b) { return; }
      var p = PRESETS[+b.getAttribute('data-i')];
      var end = endEl.value || todayISO();
      basicEl.value = p.basic;
      unpaidEl.value = 0;
      endEl.value = end;
      startEl.value = subtractYearsMonths(end, p.y, p.m);
      render();
    });
  }

  form.addEventListener('input', render);
  form.addEventListener('change', render);
  render();
})();
