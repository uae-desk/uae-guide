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
  function days(n) { return plain.format(Math.round(n * 100) / 100) + ' days'; }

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

  function svcText(s) { return s.y + 'y ' + s.m + 'm ' + s.d + 'd'; }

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
      subEl.textContent = 'Enter your monthly basic salary to begin.';
      setFlag('warn', 'Enter a basic salary greater than zero.');
      return;
    }
    if (!s || !e) {
      amountEl.textContent = 'AED 0.00';
      subEl.textContent = 'Enter both a start date and a last working day.';
      return;
    }
    if (e <= s) {
      amountEl.textContent = 'AED 0.00';
      subEl.textContent = 'The last working day must be after the start date.';
      setFlag('warn', 'Check your dates: the last working day is on or before the start date.');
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
      subEl.textContent = svcText(svc) + ' of service';
      addRow('Service completed', svcText(svc));
      addRow('Minimum for gratuity', '1 year');
      addRow('Shortfall', days(netDays >= 365 ? 0 : 365 - netDays));
      noteEl.textContent = 'No gratuity is due below one year of continuous service (Article 51(2)). Part-years past the first full year are paid in proportion.';
      setFlag('warn', 'Under one year of continuous service, so no gratuity accrues yet.');
      return;
    }

    var first5 = Math.min(years, 5);
    var beyond = Math.max(0, years - 5);
    var accrualDays = first5 * 21 + beyond * 30;
    var raw = daily * accrualDays;
    var payable = Math.min(raw, cap);

    amountEl.textContent = aed(payable);
    subEl.textContent = 'on ' + aed(basic) + ' basic · ' + svcText(svc) + ' of service' + (unpaid ? ' (excl. ' + Math.round(unpaid) + ' unpaid days)' : '');

    addRow('Service length', svcText(svc) + (unpaid ? ' (excl. ' + Math.round(unpaid) + ' unpaid days)' : ''));
    addRow('Daily basic wage', aed(daily) + '  (basic ÷ 30)');
    addRow('Accrual — first 5 years', '21 × ' + plain.format(daily) + ' × ' + plain.format(first5) + ' yr = ' + days(first5 * 21));
    if (beyond > 0) {
      addRow('Accrual — beyond 5 years', '30 × ' + plain.format(daily) + ' × ' + plain.format(Math.round(beyond * 100) / 100) + ' yr = ' + days(beyond * 30));
    }
    addRow('Total gratuity days', days(accrualDays));
    addRow('Calculated gratuity', aed(raw));
    if (raw > cap) {
      addRow('Statutory ceiling (2 years\' wage)', aed(cap));
      noteEl.textContent = 'The two-year wage ceiling in Article 51(6) reduces the calculated amount by ' + aed(raw - cap) + '.';
      setFlag('warn', 'Your service is long enough for the two-year ceiling to apply, so the payable amount is capped.');
    } else {
      noteEl.textContent = 'This is the amount due before any lawful deductions (Article 51(7)). Your employer must settle it with your final pay, normally within 14 days of the end of the contract.';
    }

    // Extra context line
    addRow('Payable', aed(payable), true);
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
