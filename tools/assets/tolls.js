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
      ['peak', '혼잡 (AED 6)'],
      ['off', '비혼잡 (AED 4)'],
      ['free', '무료 시간 (AED 0)']
    ],
    darb: [
      ['peak', '혼잡 시간대 (AED 4)'],
      ['off', '시간대 밖 (AED 0)']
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
    $('result-sub').textContent = aed(dayCost) + ' 출퇴근일당 · ' + (gates * nTrips) + ' 부과 통행/일';
    $('details').innerHTML = '';
    $('flag').hidden = true;

    row('System', sys === 'salik' ? '두바이 살릭' : '아부다비 다르브');
    row('가는 편 요금', gates ? 'AED ' + rm + ' × ' + gates + ' gate' + (gates > 1 ? 's' : '') : '—');
    if (nTrips === 2) {
      row('오는 편 요금', 'AED ' + re + ' × ' + gates + ' gate' + (gates > 1 ? 's' : ''));
    }
    row('일 비용', aed(dayCost));
    row('월 일수', String(days));
    row('유료 통행', String(gates * nTrips * days) + ' /월');
    row('연 비용', aed(monthly * 12), true);
    row('월 합계', aed(monthly), true);

    var note = sys === 'salik'
      ? '살릭은 일·월 상한이 없습니다. 게이트를 지날 때마다 부과됩니다. 일요일과 공휴일은 무료 시간(01:00–06:00) 밖에서는 정액 AED 4입니다.'
      : '다르브는 다리 게이트 4곳에서 혼잡 시간대(월~토 07:00–09:00·15:00–19:00)에만 통행당 AED 4를 받고, 알 쿰·간투트 게이트는 24시간 부과됩니다. 일 상한 AED 16과 월 상한은 2025년 9월 1일 승용차에 대해 폐지됐습니다.';

    // Cheap alternative: move both trips into the cheapest band
    if (sys === 'salik' && (morningEl.value === 'peak' || eveningEl.value === 'peak')) {
      var cheapest = gates * (4 + (nTrips === 2 ? 4 : 0)) * days;
      var saving = monthly - cheapest;
      if (saving > 0) {
        note += ' 두 번의 이동을 모두 혼잡 시간 밖으로 옮기면 ' + aed(cheapest) + ' /월이 되어 ' + aed(saving) + '.';
      }
    }
    if (sys === 'salik' && morningEl.value === 'free' && eveningEl.value === 'free' && dayCost === 0) {
      note += ' 선택한 시간이 모두 무료 시간대에 들어 통행료가 부과되지 않습니다.';
    }
    $('result-note').textContent = note;

    if (sys === 'salik' && gates > 3) {
      $('flag').className = 'verdict warn';
      $('flag').innerHTML = '편도 게이트 세 개를 넘는 경우는 도시 횡단 출퇴근이 아니면 드뭅니다. 도로 수가 아니라 게이트 수를 세었는지 확인하세요.';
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
