/* UAE Tools Desk — overstay and Emirates ID fine UI (wraps assets/fines.js) */
(function () {
  'use strict';

  var money = new Intl.NumberFormat('en-AE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  var plain = new Intl.NumberFormat('en-AE', { maximumFractionDigits: 0 });

  function aed(n) { return 'AED ' + money.format(n); }
  function days(n) { return plain.format(n) + (n === 1 ? ' day' : ' days'); }
  function today() {
    var t = new Date();
    return new Date(t.getTime() - t.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }

  function row(container, label, value, strong) {
    var r = document.createElement('div');
    if (strong) { r.className = 'strong'; }
    var a = document.createElement('span'); a.textContent = label;
    var b = document.createElement('span'); b.textContent = value;
    r.appendChild(a); r.appendChild(b);
    container.appendChild(r);
  }

  function flag(el, kind, html) {
    el.className = 'verdict ' + kind;
    el.innerHTML = html;
    el.hidden = false;
  }

  /* ------------------------------------------------ overstay */
  var ovForm = document.getElementById('ov-form');
  if (ovForm) {
    var permitEl = document.getElementById('permit');
    var graceEl = document.getElementById('ov-grace');
    var expiryEl = document.getElementById('ov-expiry');
    var asofEl = document.getElementById('ov-asof');
    var feeEl = document.getElementById('ov-fee');
    var ovAmount = document.getElementById('ov-amount');
    var ovSub = document.getElementById('ov-sub');
    var ovDetails = document.getElementById('ov-details');
    var ovNote = document.getElementById('ov-note');
    var ovFlag = document.getElementById('ov-flag');

    if (!asofEl.value) { asofEl.value = today(); }

    permitEl.addEventListener('change', function () {
      if (permitEl.value !== 'custom') {
        graceEl.value = permitEl.value;
      }
      render();
    });

    function renderOverstay() {
      ovDetails.innerHTML = '';
      ovNote.textContent = '';
      ovFlag.hidden = true;

      if (!expiryEl.value || !asofEl.value) {
        ovAmount.textContent = 'AED 0.00';
        ovSub.textContent = '허가 종료일과 출국 또는 신분 정리 예정일을 입력하세요.';
        return;
      }

      var r = window.UAEFines.overstay({
        expiryDate: expiryEl.value,
        asOfDate: asofEl.value,
        graceDays: graceEl.value
      });
      if (!r.valid) {
        ovAmount.textContent = 'AED 0.00';
        ovSub.textContent = '날짜를 확인하세요.';
        return;
      }

      var fee = feeEl.checked ? 100 : 0;
      var total = r.fine + fee;

      ovAmount.textContent = aed(total);
      ovSub.textContent = r.chargeable > 0
        ? days(r.chargeable) + ' 1일 AED 50로 부과' + (fee ? '  + ICP 수수료 AED 100' : '')
        : '이 날짜로는 부과 일수가 없습니다';

      row(ovDetails, '만료·취소 후 경과일', days(Math.max(0, r.elapsed)));
      row(ovDetails, '적용 유예기간', days(r.grace));
      row(ovDetails, 'AED 50 부과 일수', days(r.chargeable));
      row(ovDetails, '과태료  50 × ' + plain.format(r.chargeable), aed(r.fine));
      if (fee) {
        row(ovDetails, 'ICP 온라인 납부 수수료', aed(fee));
      }
      row(ovDetails, '납부 총액', aed(total), true);

      if (r.notStarted) {
        flag(ovFlag, 'warn', '출국일이 허가 만료일보다 앞서 초과체류가 시작되지 않았습니다.');
      } else if (r.inGrace) {
        flag(ovFlag, 'ok', '유예기간 안에 있습니다(' + days(r.grace) + '). 아직 과태료가 쌓이지 않지만, 유예가 끝난 다음 날부터 시작됩니다.');
        ovNote.textContent = '유예기간은 거주허가의 만료·취소에서 시작합니다. 그보다 앞선 취업허가 취소일이 아닙니다. 내 파일의 출입국 날짜를 확인하세요.';
      } else {
        flag(ovFlag, 'warn', '과태료는 수수료 전 ' + aed(r.fine) + '입니다. 초과체류 과태료는 상한이 없어 하루가 더 지날 때마다 AED 50이 붙습니다.');
        ovNote.textContent = '납부는 잔액을 정리할 뿐 파일을 닫지 않습니다. 이후 신분을 정리하거나 UAE를 떠나야 하고, 출국허가를 받으려면 과태료를 먼저 납부해야 합니다.';
      }
    }

    ovForm.addEventListener('input', renderOverstay);
    ovForm.addEventListener('change', renderOverstay);
    renderOverstay();
  }

  /* ------------------------------------------------ Emirates ID */
  var eidForm = document.getElementById('eid-form');
  if (eidForm) {
    var eidExpiry = document.getElementById('eid-expiry');
    var eidRenewal = document.getElementById('eid-renewal');
    var eidAmount = document.getElementById('eid-amount');
    var eidSub = document.getElementById('eid-sub');
    var eidDetails = document.getElementById('eid-details');
    var eidNote = document.getElementById('eid-note');
    var eidFlag = document.getElementById('eid-flag');
    var expiryLabel = document.querySelector('label[for="eid-expiry"]');
    var renewalLabel = document.querySelector('label[for="eid-renewal"]');

    if (!eidRenewal.value) { eidRenewal.value = today(); }

    function kind() {
      var c = eidForm.querySelector('input[name="eid-kind"]:checked');
      return c ? c.value : 'renew';
    }

    function renderEid() {
      eidDetails.innerHTML = '';
      eidNote.textContent = '';
      eidFlag.hidden = true;

      var change = kind() === 'change';
      expiryLabel.textContent = change ? '신상 변경일' : '에미리트 ID 만료일';
      renewalLabel.textContent = change ? '신고일 (또는 예정일)' : '갱신일 (또는 예정일)';

      if (!eidExpiry.value || !eidRenewal.value) {
        eidAmount.textContent = 'AED 0.00';
        eidSub.textContent = '두 날짜를 모두 입력하면 시작됩니다.';
        return;
      }

      var r = window.UAEFines.eid({ expiryDate: eidExpiry.value, renewalDate: eidRenewal.value });
      if (!r.valid) {
        eidAmount.textContent = 'AED 0.00';
        eidSub.textContent = '날짜를 확인하세요.';
        return;
      }

      eidAmount.textContent = aed(r.fine);
      eidSub.textContent = r.chargeable > 0
        ? days(r.chargeable) + ' 1일 AED 20으로 부과' + (r.capped ? '  · 최대 AED 1,000' : '')
        : '이 날짜로는 부과 일수가 없습니다';

      row(eidDetails, change ? '변경 후 경과일' : '만료 후 경과일', days(Math.max(0, r.elapsed)));
      row(eidDetails, '유예기간', days(r.grace));
      row(eidDetails, 'AED 20 부과 일수', days(r.chargeable));
      row(eidDetails, '과태료  20 × ' + plain.format(r.chargeable), aed(r.raw));
      row(eidDetails, '법정 최고액', aed(r.cap));
      row(eidDetails, 'Payable', aed(r.fine), true);

      if (r.notStarted) {
        flag(eidFlag, 'warn', '두 번째 날짜가 첫 날짜보다 앞서 지연이 시작되지 않았습니다.');
      } else if (r.chargeable === 0) {
        flag(eidFlag, 'ok', (change ? '변경 후 30일 안에 신고했으므로 과태료가 없습니다.' : '30일 유예기간 안에 갱신했으므로 과태료가 없습니다.'));
      } else if (r.capped) {
        flag(eidFlag, 'warn', '과태료가 최고액 AED 1,000에 이르렀고, 갱신이 아무리 늦어도 더 늘지 않습니다.');
      } else {
        flag(eidFlag, 'warn', '과태료는 ' + aed(r.fine) + '이며 AED 1,000에 이를 때까지 1일 AED 20씩 늘고 있습니다.');
      }

      eidNote.textContent = change
        ? '30일 신고 규정은 이사, 직책 변경, 혼인 상태, 이름 변경에 적용됩니다. 카드 유효 여부와 무관하게 부과됩니다.'
        : '거주자는 만료 6개월 전부터 갱신할 수 있습니다. ICP는 승인된 사유에 대한 지연 수수료 면제 서비스도 운영하며, 해당 유형이면 납부 전에 적용됩니다.';
    }

    eidForm.addEventListener('input', renderEid);
    eidForm.addEventListener('change', renderEid);
    renderEid();
  }
})();
