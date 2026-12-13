/* UAE Tools Desk — corporate tax calculator UI (wraps assets/corporate-tax.js) */
(function () {
  'use strict';

  var form = document.getElementById('ct-form');
  if (!form) { return; }

  var $ = function (id) { return document.getElementById(id); };
  var revenueEl = $('revenue'), taxableEl = $('taxable'), periodEndEl = $('periodEnd');
  var claimEl = $('claimSBR'), qfzpFields = $('qfzp-fields'), sbrField = $('sbr-field');
  var qualifyingEl = $('qualifying'), nonQualifyingEl = $('nonQualifying'), nqRevenueEl = $('nqRevenue');
  var amountEl = $('ct-amount'), subEl = $('ct-sub'), detailsEl = $('ct-details'), noteEl = $('ct-note');
  var flagEl = $('ct-flag');
  var lastEntity = null;
  var seeded = false;

  qfzpFields.addEventListener('input', function () { seeded = true; });

  var money = new Intl.NumberFormat('en-AE', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
  var money2 = new Intl.NumberFormat('en-AE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  var pct = new Intl.NumberFormat('en-AE', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

  function aed(n) { return 'AED ' + money.format(Math.round(n)); }
  function aed2(n) { return 'AED ' + money2.format(n); }
  function pc(n) { return pct.format(n * 100) + '%'; }

  function entity() {
    var checked = form.querySelector('input[name="entity"]:checked');
    return checked && checked.value === 'qfzp' ? 'qfzp' : 'standard';
  }

  function addRow(label, value, strong) {
    var row = document.createElement('div');
    if (strong) { row.className = 'strong'; }
    var a = document.createElement('span'); a.textContent = label;
    var b = document.createElement('span'); b.textContent = value;
    row.appendChild(a); row.appendChild(b);
    detailsEl.appendChild(row);
  }

  function setFlag(kind, html) {
    flagEl.className = 'verdict ' + kind;
    flagEl.innerHTML = html;
    flagEl.hidden = false;
  }

  function syncVisibility() {
    var qfzp = entity() === 'qfzp';
    if (qfzp && lastEntity !== 'qfzp' && !seeded) {
      // First switch to the free zone view: start from all-qualifying so the visitor is not
      // greeted with a de minimis breach built from the mainland default figures.
      qualifyingEl.value = taxableEl.value === '' ? '0' : taxableEl.value;
      nonQualifyingEl.value = '0';
      nqRevenueEl.value = '';
    }
    lastEntity = qfzp ? 'qfzp' : 'standard';
    qfzpFields.hidden = !qfzp;
    sbrField.hidden = qfzp;
  }

  function render() {
    var qfzp = entity() === 'qfzp';
    detailsEl.innerHTML = '';
    noteEl.textContent = '';
    flagEl.hidden = true;

    var revenueRaw = revenueEl.value;
    var taxableRaw = taxableEl.value;

    if (revenueRaw === '' || taxableRaw === '') {
      amountEl.textContent = 'AED 0';
      subEl.textContent = '매출과 과세소득을 입력하면 계산이 시작됩니다.';
      setFlag('warn', '매출과 과세소득을 모두 입력해야 합니다.');
      return;
    }

    var input = {
      entity: qfzp ? 'qfzp' : 'standard',
      revenue: revenueRaw,
      taxable: taxableRaw,
      periodEnd: periodEndEl.value,
      claimSBR: claimEl.checked,
      qualifying: qualifyingEl.value,
      nonQualifying: nonQualifyingEl.value,
      nonQualifyingRevenue: nqRevenueEl.value
    };
    var r = window.UAECT.result(input);

    amountEl.textContent = aed2(r.tax);
    subEl.textContent = r.taxable > 0
      ? 'on ' + aed(r.taxable) + '의 과세소득 · ' + pc(r.effectiveRate) + ' effective'
      : '과세소득이 입력되지 않음';

    addRow('연 매출', aed(r.revenue));
    addRow('과세소득', aed(r.taxable));

    if (!qfzp) {
      if (r.sbrClaimed) {
        addRow('소규모기업 감면', 'Elected', true);
        addRow('과세소득을 다음으로 처리', 'AED 0');
        addRow('매출 요건 (AED 3,000,000)', aed(r.revenue) + ' — 기준 이내');
        addRow('법인세', 'AED 0.00', true);
        noteEl.textContent = '감면은 해당 기간 신고서에서 선택해야 합니다. 선택하면 과세소득을 없는 것으로 보지만, 세무상 결손이 생기거나 쓰이지 않고, 순이자비용도 손금·이월되지 않으며, 이전가격 문서화가 면제됩니다.';
        setFlag('ok', '소규모기업 감면 적용: 이 과세기간에는 법인세가 없습니다.');
        return;
      }

      addRow('0% 적용 구간', aed(r.bandAtZero) + '첫 AED 375,000 중');
      addRow('9% 적용 금액', aed(r.amountAtNine));
      addRow('9% × ' + aed(r.amountAtNine), aed2(r.tax), true);

      if (r.sbrExpired) {
        setFlag('warn', '이 과세기간은 2029년 12월 31일 이후에 끝나 소규모기업 감면이 적용되지 않습니다(2026년 장관결정 제131호). 따라서 표준 0%/9% 세율로 계산합니다.');
        noteEl.textContent = '신고와 납부는 기간 종료 후 9개월 안입니다. 지연 신고는 첫 12개월 월 AED 500, 그 뒤 월 AED 1,000입니다.';
      } else if (r.revenue > window.UAECT.SBR_LIMIT) {
        setFlag('warn', '매출 ' + aed(r.revenue) + '은(는) AED 3,000,000 기준을 넘어 이 과세기간과 이후 기간에 소규모기업 감면을 받을 수 없습니다.');
        noteEl.textContent = '매출 판정은 한 방향입니다. 한 과세기간에 매출이 AED 3,000,000을 넘으면 그 기간과 그 뒤 모든 기간에 감면이 사라지고, 매출이 다시 줄어도 돌아오지 않습니다.';
      } else {
        noteEl.textContent = '이 매출 수준이면 소규모기업 감면 대상이지만 선택되지 않았습니다. 표준 0%/9% 구간으로 계산합니다. 신고와 납부는 기간 종료 후 9개월 안입니다.';
      }
      return;
    }

    // ---- Qualifying Free Zone Person
    addRow('적격소득 0%', aed(r.qualifying));
    addRow('비적격소득 9%', aed(r.nonQualifying));
    addRow('최소기준 (AED 500만 또는 5% 중 작은 값)', aed(r.deMinimisLimit));
    addRow('최소기준 판정', r.deMinimisOk ? '기준 이내' : 'Exceeded');

    if (r.qfzpLost) {
      addRow('0% 적용 구간', aed(r.bandAtZero) + '첫 AED 375,000 중');
      addRow('9% 적용 금액', aed(r.amountAtNine));
      addRow('표준 세율 기준 법인세', aed2(r.tax), true);
      setFlag('no', '비적격 매출이 최소기준 ' + aed(r.deMinimisLimit) + '을(를) 넘어, 이 과세기간 초부터 이후 4개 과세기간 동안 QFZP가 아닙니다. 여기서는 표준 0%/9% 구간으로 계산합니다.');
      noteEl.textContent = 'QFZP는 소규모기업 감면을 받을 수 없습니다. 지위를 잃으면 일반 과세 대상이 되어 첫 AED 375,000은 0%, 초과분은 9%입니다.';
      return;
    }

    addRow('9% × ' + aed(r.nonQualifying), aed2(r.nonQualifyingTax), true);
    noteEl.textContent = '적격소득은 제18조 요건이 유지되는 동안에만 0%입니다. 충분한 실체, 적격활동, 특수관계자와의 정상가격 거래, 이전가격 문서, 감사받은 재무제표가 필요합니다. QFZP는 소규모기업 감면을 받을 수 없습니다.';

    var declared = r.qualifying + r.nonQualifying;
    if (r.taxable > 0 && Math.abs(declared - r.taxable) > 1) {
      setFlag('warn', '적격·비적격 소득 합계가 ' + aed(declared) + '으로 과세소득 ' + aed(r.taxable) + '과(와) 다릅니다. 위 세금은 두 소득 값으로 계산했습니다.');
    } else if (r.tax === 0 && r.taxable > 0) {
      setFlag('ok', '이 소득이 전부 적격소득이라 QFZP 요건을 지키는 동안에는 법인세가 없습니다.');
    }
  }

  form.addEventListener('input', function () { syncVisibility(); render(); });
  form.addEventListener('change', function () { syncVisibility(); render(); });

  // Default the period end to the end of the current calendar year.
  if (!periodEndEl.value) {
    periodEndEl.value = new Date().getUTCFullYear() + '-12-31';
  }

  syncVisibility();
  render();
})();
