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
      subEl.textContent = 'Enter your revenue and taxable income to begin.';
      setFlag('warn', 'Both the revenue and the taxable income figures are needed.');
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
      ? 'on ' + aed(r.taxable) + ' of taxable income · ' + pc(r.effectiveRate) + ' effective'
      : 'No taxable income entered';

    addRow('Annual revenue', aed(r.revenue));
    addRow('Taxable income', aed(r.taxable));

    if (!qfzp) {
      if (r.sbrClaimed) {
        addRow('Small Business Relief', 'Elected', true);
        addRow('Taxable income treated as', 'AED 0');
        addRow('Revenue test (AED 3,000,000)', aed(r.revenue) + ' — within the limit');
        addRow('Corporate tax', 'AED 0.00', true);
        noteEl.textContent = 'The relief must be elected in the return for this period. Electing treats taxable income as nil, but no tax losses arise or are used, net interest expenditure cannot be deducted or carried forward, and transfer pricing documentation is not required.';
        setFlag('ok', 'Small Business Relief applies: no corporate tax is due for this period.');
        return;
      }

      addRow('Band charged at 0%', aed(r.bandAtZero) + ' of the first AED 375,000');
      addRow('Amount charged at 9%', aed(r.amountAtNine));
      addRow('9% × ' + aed(r.amountAtNine), aed2(r.tax), true);

      if (r.sbrExpired) {
        setFlag('warn', 'This tax period ends after 31 December 2029, when Small Business Relief stops applying (Ministerial Decision No. 131 of 2026), so the standard 0%/9% rates are used.');
        noteEl.textContent = 'The return and the tax are due within nine months of the period end. Late filing costs AED 500 a month for the first twelve months and AED 1,000 a month after that.';
      } else if (r.revenue > window.UAECT.SBR_LIMIT) {
        setFlag('warn', 'Revenue of ' + aed(r.revenue) + ' is above the AED 3,000,000 limit, so Small Business Relief is not available for this period or a later one.');
        noteEl.textContent = 'The revenue test is one-way: once revenue passes AED 3,000,000 in a tax period, the relief is lost for that period and every later one, even if turnover falls back.';
      } else {
        noteEl.textContent = 'Small Business Relief is available at this revenue level but was not elected. The standard 0%/9% bands are used. The return and the tax are due within nine months of the period end.';
      }
      return;
    }

    // ---- Qualifying Free Zone Person
    addRow('Qualifying Income at 0%', aed(r.qualifying));
    addRow('Non-qualifying income at 9%', aed(r.nonQualifying));
    addRow('De minimis limit (lower of AED 5m or 5%)', aed(r.deMinimisLimit));
    addRow('De minimis test', r.deMinimisOk ? 'Within the limit' : 'Exceeded');

    if (r.qfzpLost) {
      addRow('Band charged at 0%', aed(r.bandAtZero) + ' of the first AED 375,000');
      addRow('Amount charged at 9%', aed(r.amountAtNine));
      addRow('Corporate tax under standard rates', aed2(r.tax), true);
      setFlag('no', 'Non-qualifying revenue exceeds the de minimis limit of ' + aed(r.deMinimisLimit) + ', so the company stops being a QFZP from the beginning of this tax period and for the four following. The standard 0%/9% bands are used here.');
      noteEl.textContent = 'A QFZP cannot claim Small Business Relief. Once the status is lost, the company is taxed as a standard taxable person: 0% on the first AED 375,000 and 9% above it.';
      return;
    }

    addRow('9% × ' + aed(r.nonQualifying), aed2(r.nonQualifyingTax), true);
    noteEl.textContent = 'Qualifying Income is taxed at 0% only while the Article 18 conditions hold: adequate substance, qualifying activities, arm\'s length dealings with related parties, transfer pricing documentation and audited financial statements. A QFZP cannot claim Small Business Relief.';

    var declared = r.qualifying + r.nonQualifying;
    if (r.taxable > 0 && Math.abs(declared - r.taxable) > 1) {
      setFlag('warn', 'Your qualifying and non-qualifying income add up to ' + aed(declared) + ', which differs from the taxable income of ' + aed(r.taxable) + '. The tax above is charged on the two income figures.');
    } else if (r.tax === 0 && r.taxable > 0) {
      setFlag('ok', 'All of this income is Qualifying Income, so no corporate tax is due while the QFZP conditions are met.');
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
