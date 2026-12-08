/* UAE Tools Desk — Salik and Darb toll calculator
   Salik: RTA variable pricing from 31 Jan 2025 (peak 6, off-peak 4, free 01:00-06:00, Sunday flat 4).
   Darb: AED 4 per crossing Mon-Sat 07:00-09:00 and 15:00-19:00 (from 1 Sep 2025), free otherwise. */
(function () {
  'use strict';

  var form = document.getElementById('toll-form');
  if (!form) { return; }

  var $ = function (id) { return document.getElementById(id); };
  var money = new Intl.NumberFormat('en-AE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  function aed(n) { return 'AED ' + money.format(n); }

  var BANDS = {
    salik: [
      ['peak', 'Peak (AED 6)'],
      ['off', 'Off-peak (AED 4)'],
      ['free', 'Free hours (AED 0)']
    ],
    darb: [
      ['peak', 'Peak window (AED 4)'],
      ['off', 'Outside the window (AED 0)']
    ]
  };

  var morningEl = $('morning'), eveningEl = $('evening');

  function system() {
    return (form.querySelector('input[name="system"]:checked') || {}).value || 'salik';
  }

  function trips() {
    return parseInt((form.querySelector('input[name="trips"]:checked') || {}).value, 10) || 2;
  }

  function fillBands() {
    var sys = system();
    [morningEl, eveningEl].forEach(function (el) {
      var keep = el.value;
      el.innerHTML = '';
      BANDS[sys].forEach(function (b) {
        var o = document.createElement('option');
        o.value = b[0]; o.textContent = b[1];
        el.appendChild(o);
      });
      var stillThere = BANDS[sys].some(function (b) { return b[0] === keep; });
      el.value = stillThere ? keep : (BANDS[sys][0][0]);
    });
    eveningEl.value = 'peak';
    $('darb-extra').hidden = sys !== 'darb';
  }

  function rate(sys, band, hasOuter) {
    if (sys === 'salik') {
      return band === 'peak' ? 6 : band === 'off' ? 4 : 0;
    }
    if (band === 'peak') { return 4; }
    return hasOuter ? 4 : 0;
  }

  function row(label, value, strong) {
    var d = document.createElement('div');
    if (strong) { d.className = 'strong'; }
    var a = document.createElement('span'); a.textContent = label;
    var b = document.createElement('span'); b.textContent = value;
    d.appendChild(a); d.appendChild(b);
    $('details').appendChild(d);
  }

  function render() {
    var sys = system();
    var gates = Math.max(0, parseInt($('gates').value, 10) || 0);
    var nTrips = trips();
    var days = Math.max(0, Math.min(31, parseInt($('days').value, 10) || 0));
    var hasOuter = sys === 'darb' && $('outer').checked;

    var rm = rate(sys, morningEl.value, hasOuter);
    var re = rate(sys, eveningEl.value, hasOuter);

    var dayCost = gates * (rm + (nTrips === 2 ? re : 0));
    var monthly = dayCost * days;

    $('amount').textContent = aed(monthly);
    $('result-sub').textContent = aed(dayCost) + ' per commuting day · ' + (gates * nTrips) + ' charged crossings a day';
    $('details').innerHTML = '';
    $('flag').hidden = true;

    row('System', sys === 'salik' ? 'Dubai Salik' : 'Abu Dhabi Darb');
    row('Outbound rate', gates ? 'AED ' + rm + ' × ' + gates + ' gate' + (gates > 1 ? 's' : '') : '—');
    if (nTrips === 2) {
      row('Return rate', 'AED ' + re + ' × ' + gates + ' gate' + (gates > 1 ? 's' : ''));
    }
    row('Cost per day', aed(dayCost));
    row('Days per month', String(days));
    row('Charged crossings', String(gates * nTrips * days) + ' per month');
    row('Cost per year', aed(monthly * 12), true);
    row('Monthly total', aed(monthly), true);

    var note = sys === 'salik'
      ? 'Salik has no daily or monthly cap: every gate passage is charged. Sundays and public holidays are charged at the flat AED 4 rate outside the free 01:00–06:00 window.'
      : 'Darb charges AED 4 per crossing inside the peak windows only. The daily cap of AED 16 and the monthly caps were removed for private vehicles on 1 September 2025.';

    // Cheap alternative: move both trips into the cheapest band
    if (sys === 'salik' && (morningEl.value === 'peak' || eveningEl.value === 'peak')) {
      var cheapest = gates * (4 + (nTrips === 2 ? 4 : 0)) * days;
      var saving = monthly - cheapest;
      if (saving > 0) {
        note += ' Shifting both trips out of peak hours would cost ' + aed(cheapest) + ' a month, saving ' + aed(saving) + '.';
      }
    }
    if (sys === 'salik' && morningEl.value === 'free' && eveningEl.value === 'free' && dayCost === 0) {
      note += ' Your chosen hours fall entirely inside the free window, so no toll is charged.';
    }
    $('result-note').textContent = note;

    if (sys === 'salik' && gates > 3) {
      $('flag').className = 'verdict warn';
      $('flag').innerHTML = 'More than three gates one way is unusual outside a cross-city commute — check that you have counted gates, not roads.';
      $('flag').hidden = false;
    }
  }

  form.addEventListener('change', function (e) {
    if (e.target.name === 'system') { fillBands(); }
    render();
  });
  form.addEventListener('input', render);

  fillBands();
  render();
})();
