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
        ovSub.textContent = 'Enter the date your permit ended and the date you will leave or fix it.';
        return;
      }

      var r = window.UAEFines.overstay({
        expiryDate: expiryEl.value,
        asOfDate: asofEl.value,
        graceDays: graceEl.value
      });
      if (!r.valid) {
        ovAmount.textContent = 'AED 0.00';
        ovSub.textContent = 'Check the dates.';
        return;
      }

      var fee = feeEl.checked ? 100 : 0;
      var total = r.fine + fee;

      ovAmount.textContent = aed(total);
      ovSub.textContent = r.chargeable > 0
        ? days(r.chargeable) + ' chargeable at AED 50 a day' + (fee ? ' + AED 100 ICP fee' : '')
        : 'No chargeable days on these dates';

      row(ovDetails, 'Days since expiry or cancellation', days(Math.max(0, r.elapsed)));
      row(ovDetails, 'Grace period applied', days(r.grace));
      row(ovDetails, 'Days charged at AED 50', days(r.chargeable));
      row(ovDetails, 'Fine  50 × ' + plain.format(r.chargeable), aed(r.fine));
      if (fee) {
        row(ovDetails, 'ICP online payment fee', aed(fee));
      }
      row(ovDetails, 'Total payable', aed(total), true);

      if (r.notStarted) {
        flag(ovFlag, 'warn', 'The leave date is before the permit expiry date, so no overstay has started.');
      } else if (r.inGrace) {
        flag(ovFlag, 'ok', 'You are inside the ' + days(r.grace) + ' grace period. No overstay fine accrues yet, but the fine starts the day after it ends.');
        ovNote.textContent = 'The grace period runs from the expiry or cancellation of the residence permit, not from an earlier work-permit cancellation. Check the immigration date on your file.';
      } else {
        flag(ovFlag, 'warn', 'The fine is ' + aed(r.fine) + ' before fees. There is no ceiling on the overstay fine, so every further day adds AED 50.');
        ovNote.textContent = 'Paying clears the balance, not the file: you must still adjust your status or leave the UAE, and a departure permit requires the fines to be settled first.';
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
      expiryLabel.textContent = change ? 'Date the details changed' : 'Emirates ID expired on';
      renewalLabel.textContent = change ? 'Reported or report on' : 'Renewed or renew on';

      if (!eidExpiry.value || !eidRenewal.value) {
        eidAmount.textContent = 'AED 0.00';
        eidSub.textContent = 'Enter both dates to begin.';
        return;
      }

      var r = window.UAEFines.eid({ expiryDate: eidExpiry.value, renewalDate: eidRenewal.value });
      if (!r.valid) {
        eidAmount.textContent = 'AED 0.00';
        eidSub.textContent = 'Check the dates.';
        return;
      }

      eidAmount.textContent = aed(r.fine);
      eidSub.textContent = r.chargeable > 0
        ? days(r.chargeable) + ' chargeable at AED 20 a day' + (r.capped ? ' · capped at AED 1,000' : '')
        : 'No chargeable days on these dates';

      row(eidDetails, change ? 'Days since the change' : 'Days since expiry', days(Math.max(0, r.elapsed)));
      row(eidDetails, 'Grace period', days(r.grace));
      row(eidDetails, 'Days charged at AED 20', days(r.chargeable));
      row(eidDetails, 'Fine  20 × ' + plain.format(r.chargeable), aed(r.raw));
      row(eidDetails, 'Statutory maximum', aed(r.cap));
      row(eidDetails, 'Payable', aed(r.fine), true);

      if (r.notStarted) {
        flag(eidFlag, 'warn', 'The second date is before the first, so no delay has started.');
      } else if (r.chargeable === 0) {
        flag(eidFlag, 'ok', (change ? 'Reported within 30 days of the change, so no fine is due.' : 'Renewed within the 30-day grace period, so no fine is due.'));
      } else if (r.capped) {
        flag(eidFlag, 'warn', 'The fine has reached its AED 1,000 maximum and stops growing there, however late the renewal.');
      } else {
        flag(eidFlag, 'warn', 'The fine is ' + aed(r.fine) + ' and still growing by AED 20 a day until it reaches AED 1,000.');
      }

      eidNote.textContent = change
        ? 'The 30-day reporting rule applies to a move, a change of job title, marital status or name. It runs whether or not the card itself is valid.'
        : 'Renewal opens six months before expiry for residents. ICP also runs an exemption service for delay fees in approved cases, applied before payment where the category qualifies.';
    }

    eidForm.addEventListener('input', renderEid);
    eidForm.addEventListener('change', renderEid);
    renderEid();
  }
})();
