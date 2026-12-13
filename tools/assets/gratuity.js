/* UAE Tools Desk — end-of-service gratuity calculator
   Rules: Federal Decree-Law No. 33 of 2021, Article 51 (and Article 67 for 30-day months). */
(function () {
  'use strict';

  var form = document.getElementById('gratuity-form');
  if (!form) { return; }

  var $ = function (id) { return document.getElementById(id); };
  var basicEl = $('basic'), startEl = $('start'), endEl = $('end'), unpaidEl = $('unpaid');
  var amountEl = $('amount'), subEl = $('result-sub'), detailsEl = $('details'), noteEl = $('result-note');
  var flagEl = $('flag');

  var money = new Intl.NumberFormat('en-AE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  var plain = new Intl.NumberFormat('en-AE', { maximumFractionDigits: 2 });

  function aed(n) { return 'AED ' + money.format(n); }
  function days(n) { return plain.format(Math.round(n * 100) / 100) + '일'; }

  // Default the "last working day" to today, in the visitor's local time zone.
  if (!endEl.value) {
    var t = new Date();
    var iso = new Date(t.getTime() - t.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    endEl.value = iso;
  }

  function parseDate(v) {
    if (!v) { return null; }
    var p = v.split('-');
    if (p.length !== 3) { return null; }
    var d = Date.UTC(+p[0], +p[1] - 1, +p[2]);
    return isNaN(d) ? null : d;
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

    var gross = (e - s) / 86400000;            // calendar days, inclusive of the last day
    var netDays = Math.max(0, gross - unpaid);
    var years = netDays / 365;
    var daily = basic / 30;
    var svc = serviceYears(netDays);
    var cap = basic * 24;                      // two years' wage

    if (years < 1) {
      amountEl.textContent = 'AED 0.00';
      subEl.textContent = svcText(svc) + ' 근무';
      addRow('근속 기간', svcText(svc));
      addRow('퇴직금 최소 요건', '1년');
      addRow('부족분', days(netDays >= 365 ? 0 : 365 - netDays));
      noteEl.textContent = '계속 근속 1년 미만이면 퇴직금이 없습니다(제51조 2항). 첫 1년을 넘긴 남는 기간은 비례로 지급합니다.';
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
    addRow('첫 5년 적립', '21 × ' + plain.format(daily) + ' × ' + plain.format(first5) + '년 = ' + days(first5 * 21));
    if (beyond > 0) {
      addRow('5년 초과 적립', '30 × ' + plain.format(daily) + ' × ' + plain.format(Math.round(beyond * 100) / 100) + '년 = ' + days(beyond * 30));
    }
    addRow('퇴직금 산정 일수 합계', days(accrualDays));
    addRow('계산된 퇴직금', aed(raw));
    if (raw > cap) {
      addRow('법정 상한 (2년치 임금)', aed(cap));
      noteEl.textContent = '제51조 6항의 2년치 임금 상한 때문에 계산액에서 다음 금액이 빠집니다: ' + aed(raw - cap) + '.';
      setFlag('warn', '근속이 길어 2년치 임금 상한이 적용됩니다. 지급액은 상한에서 멈춥니다.');
    } else {
      noteEl.textContent = '법정 공제(제51조 7항) 전 금액입니다. 사용자는 마지막 급여와 함께, 보통 계약 종료 후 14일 안에 정산해야 합니다.';
    }

    // Extra context line
    addRow('지급액', aed(payable), true);
  }

  function addRow(label, value, strong) {
    var row = document.createElement('div');
    if (strong) { row.className = 'strong'; }
    var a = document.createElement('span'); a.textContent = label;
    var b = document.createElement('span'); b.textContent = value;
    row.appendChild(a); row.appendChild(b);
    detailsEl.appendChild(row);
  }

  form.addEventListener('input', render);
  form.addEventListener('change', render);
  render();
})();
