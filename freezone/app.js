/* UAE Free Zone Cost Calculator (2026)
   Data checked 9 December 2026. Every zone model is built from published
   packages and fee schedules; derived or estimated lines are marked "est."
   in the interface and in the breakdown tables. */
(function () {
  'use strict';

  var AED_PER_USD = 3.6725;

  var ZONES = [
    { id: 'ifza',   name: 'IFZA',               city: 'Dubai',            short: '두바이 · 비자 0~3개는 사무실 불필요' },
    { id: 'meydan', name: 'Meydan Free Zone',   city: 'Dubai',            short: '두바이 · 플렉시 데스크 포함' },
    { id: 'shams',  name: 'SHAMS',              city: 'Sharjah',          short: '샤르자 · 가장 싼 진입' },
    { id: 'rakez',  name: 'RAKEZ',              city: 'Ras Al Khaimah',   short: '라스알카이마 · 가격에 비자 포함' },
    { id: 'dmcc',   name: 'DMCC',               city: '두바이 (JLT)',      short: 'JLT · 프리미엄 주소' }
  ];

  var KINDS = {
    base:   { label: '면허 / 패키지',   color: '#0c2c3d' },
    alloc:  { label: '비자 배정',    color: '#128a7d' },
    setup:  { label: '설립카드',  color: '#a9641f' },
    visa:   { label: '비자 처리',     color: '#5fb3a7' },
    office: { label: 'Workspace',           color: '#8b9aa3' },
    extra:  { label: 'Extras',              color: '#c08a5a' }
  };
  var KIND_ORDER = ['base', 'alloc', 'setup', 'visa', 'office', 'extra'];

  function add(list, kind, text, amount, est) {
    if (!amount && !est) return;
    list.push({ kind: kind, text: text, amount: amount, est: !!est, inc: !amount });
  }
  function sum(list) {
    return list.reduce(function (a, l) { return a + l.amount; }, 0);
  }

  /* ---------------------------------------------------------------- IFZA */
  function ifza(s) {
    var v = s.visas, lines = [], flags = [], notes = [];
    add(lines, 'base', '면허 패키지: 활동 3개, 주주 3명, 플렉시 데스크', 12900);
    if (v) {
      add(lines, 'alloc', '비자 배정 × ' + v + ' (AED 2,000 each)', 2000 * v);
      add(lines, 'setup', '설립카드 (회사당 1회)', 2000);
      add(lines, 'visa', '거주비자 × ' + v + ' (2년 단위 발급)', 3750 * v);
      if (s.inside) add(lines, 'visa', '국내 신분 변경 × ' + v, 1600 * v);
      add(lines, 'visa', '건강검진 + 에미리트 ID × ' + v, 850 * v, true);
    }
    var deskAdd = 0, officeReq = 0;
    if (s.office === 'desk') {
      deskAdd = 9900;
      add(lines, 'office', 'Flexi Desk+ (무제한 전용 데스크, 공개 요율표)', deskAdd);
    } else if (v >= 4) {
      officeReq = 11500;
      add(lines, 'office', '비자 4개 이상이면 두 번째 플렉시 데스크 필요', officeReq, true);
      flags.push('IFZA는 포함된 플렉시 데스크로 비자 3개까지입니다. 4개부터는 두 번째 데스크나 사무실이 필요해 여기서는 추정치로 더했습니다.');
    }
    if (v > 3) notes.push('플렉시 데스크 패키지의 IFZA 비자 쿼터는 실제로 3개이고, 4번째부터는 추가 업무공간이 필요합니다.');
    var y1 = sum(lines);
    var y2 = 12900 + (v ? 2000 * v + 2200 : 0) + deskAdd + officeReq;
    var y3 = y2 + (v ? 4600 * v : 0);
    return { lines: lines, y1: y1, y2: y2, y3: y3, flags: flags, notes: notes };
  }

  /* ------------------------------------------------------------- MEYDAN */
  function meydan(s) {
    var v = s.visas, lines = [], flags = [];
    add(lines, 'base', '일반 면허: 활동군 3개, 플렉시 데스크', 12500);
    if (v) {
      add(lines, 'alloc', '비자 배정 × ' + v + ' (각 AED 1,850, 최대 6개)', 1850 * v);
      add(lines, 'setup', '출입국 설립카드 (1회)', 2000);
      add(lines, 'visa', '투자자·파트너 비자 × ' + v + ' (2 years)', 4000 * v);
      if (s.inside) add(lines, 'visa', '신분 변경 × ' + v, 1500 * v);
      add(lines, 'visa', '건강검진 + 에미리트 ID 지원 × ' + v, 2250 * v);
    }
    if (s.office === 'desk') {
      add(lines, 'office', '메이단 비즈니스센터 전용 데스크 (월 AED 3,500)', 42000);
    }
    var y1 = sum(lines);
    var y2 = 12500 + (v ? 1850 * v + 2200 : 0) + (s.office === 'desk' ? 42000 : 0);
    var y3 = y2 + (v ? 6250 * v : 0);
    if (v > 6) flags.push('메이단은 면허당 비자 배정 최대 6개를 공고합니다.');
    return { lines: lines, y1: y1, y2: y2, y3: y3, flags: flags, notes: [] };
  }

  /* -------------------------------------------------------------- SHAMS */
  function shams(s) {
    var v = s.visas, lines = [], flags = [], notes = [];
    var media = s.activity === 'media';
    var base = media ? 5760 : 6885;
    add(lines, 'base', (media ? 'Media 패키지 (미디어 활동 5개)' : 'Standard 패키지 (비즈니스 활동 5개)') + ': 플렉시 데스크, 임대차계약', base);
    if (v) {
      add(lines, 'alloc', '비자 배정 × ' + v + ' (연 각 AED 1,600)', 1600 * v);
      add(lines, 'setup', 'E채널 등록 + 출입국 카드 (첫 비자, 1회)', 2920);
      add(lines, 'visa', '투자자 비자 × ' + v, 2200 * v);
      add(lines, 'visa', '에미리트 ID 타이핑 × ' + v, 330 * v);
      if (s.inside) add(lines, 'visa', '국내 신분 변경 × ' + v, 1600 * v, true);
      add(lines, 'visa', '건강검진 × ' + v + ' (클리닉에 납부)', 450 * v);
    }
    if (s.shareholders > 1) {
      add(lines, 'extra', '추가 주주 × ' + (s.shareholders - 1) + ' (계정 매니저 서비스)', 1000 * (s.shareholders - 1), true);
      notes.push('SHAMS는 계정 매니저 서비스에서 추가 주주 1인당 AED 1,000을 받습니다. 다른 프리존은 주주 3~50명을 패키지에 포함합니다.');
    }
    if (s.office === 'desk') {
      add(lines, 'office', '사무실 / 전용 데스크 (SHAMS가 면적 기준 견적)', 12000, true);
    }
    var y1 = sum(lines);
    var y2 = base + (v ? 1600 * v : 0) + (s.shareholders > 1 ? 1000 * (s.shareholders - 1) : 0) + (s.office === 'desk' ? 12000 : 0);
    var y3 = y2 + (v ? 2980 * v : 0);
    flags.push('SHAMS는 패키지와 계산기 합계만 공개하고 상설 요율표는 없습니다. 자사 계산기 결과도 추정치라고 밝힙니다.');
    return { lines: lines, y1: y1, y2: y2, y3: y3, flags: flags, notes: notes };
  }

  /* -------------------------------------------------------------- RAKEZ */
  function rakez(s) {
    var v = s.visas, lines = [], flags = [], notes = [];
    var table = [6000, 14000, 18000, 22000, 26000, 31000, 36000];
    var pkg = table[Math.min(v, 6)];
    if (v === 0) {
      add(lines, 'base', 'Biz Starter 면허: 활동 10개, 주주 최대 50명, 코워킹, 비자 없음', pkg);
    } else {
      add(lines, 'base', '올인클루시브 패키지: 면허, 거주비자 ' + v + '개' + (v > 1 ? 's' : '') + ', 10 activities', pkg);
      add(lines, 'visa', '거주비자 처리 (입국허가, 건강검진, 에미리트 ID, 스탬프)', 0, true);
      add(lines, 'setup', '설립카드, e채널 등록, 신분 변경', 0, true);
    }
    if (s.office === 'desk') add(lines, 'office', '서비스드 오피스 / 전용 데스크 (RAKEZ는 요청 시 견적)', 12000, true);
    var y1 = sum(lines);
    var y2 = y1;
    var y3 = y1;
    if (v > 4) flags.push('비자 4개를 넘으면 RAKEZ는 Pro 패키지로 바뀝니다. 공개된 비자 단계는 이어지지만 시설이 달라지므로 견적을 확인하세요.');
    if (v === 0) notes.push('RAKEZ는 Biz Starter 면허를 AED 6,000으로 제시합니다. 갱신도 같은 금액으로 가정했으니 서면으로 확인하세요.');
    if (v > 0) notes.push('RAKEZ 올인클루시브에는 비자 절차 자체가 들어 있어, 다른 프리존이 따로 청구하는 건강검진·에미리트 ID·출입국 파일이 1년차에 이미 포함됩니다.');
    return { lines: lines, y1: y1, y2: y2, y3: y3, flags: flags, notes: notes };
  }

  /* --------------------------------------------------------------- DMCC */
  function dmcc(s) {
    var v = s.visas, lines = [], flags = [], notes = [];
    var perVisa = 2972.5 + 451.4 + 785; /* 2-year visa + EID typing + medical typing */
    var insideExtra = s.inside ? 435 : 0;
    if (v <= 1) {
      add(lines, 'base', 'Basic Biz 패키지: 면허, 설립카드, 특별 플렉시 데스크', 35484);
      if (v) add(lines, 'visa', '거주비자 (2년) + 에미리트 ID·건강검진 타이핑', perVisa + insideExtra);
    } else {
      add(lines, 'base', 'Jump Start 패키지: 면허, 설립카드, 플렉시 데스크, 2년 비자 1개', 43780);
      add(lines, 'visa', '추가 거주비자 × ' + (v - 1) + ' (2 years, all-in)', (perVisa + insideExtra) * (v - 1));
    }
    if (s.office === 'desk') add(lines, 'office', '플렉시 데스크 대신 코워킹 공간', 6161);
    if (v >= 4) {
      add(lines, 'office', '비자 3개 초과 시 사무실 임대 필요 (비즈니스센터 월 AED 4,000부터)', 48000, true);
      flags.push('DMCC는 비자 쿼터를 사무실 면적에 연동합니다. 플렉시 데스크는 3개까지, 그 이상은 실제 사무실이 필요합니다.');
    }
    var y1 = sum(lines);
    var officeExtra = (s.office === 'desk' ? 6161 : 0) + (v >= 4 ? 48000 : 0);
    var y2 = (v <= 1 ? 35564 : 43720 + (perVisa + insideExtra) * (v - 1)) + officeExtra;
    var y3 = y2;
    notes.push('DMCC 갱신 패키지(Basic Flexi AED 35,564, Flexi Boost AED 43,720)에는 2년 거주비자가 포함되어 2·3년차가 같습니다.');
    flags.push('DMCC 가격은 부가세 포함이고 2026년 프로모션 기준입니다. 표준 요율은 더 높으니 서면으로 확인하세요.');
    return { lines: lines, y1: y1, y2: y2, y3: y3, flags: flags, notes: notes };
  }

  var CALC = { ifza: ifza, meydan: meydan, shams: shams, rakez: rakez, dmcc: dmcc };

  /* ----------------------------------------------------------- formatting */
  function money(amount, currency) {
    var value = currency === 'USD' ? amount / AED_PER_USD : amount;
    var rounded = Math.round(value);
    return (currency === 'USD' ? 'USD ' : 'AED ') + rounded.toLocaleString('en-US');
  }
  function num(amount, currency) {
    var value = currency === 'USD' ? amount / AED_PER_USD : amount;
    return Math.round(value).toLocaleString('en-US');
  }

  /* --------------------------------------------------------------- state */
  function clampInput(id, min, max) {
    var el = document.getElementById(id);
    var v = parseInt(el.value, 10);
    if (isNaN(v)) v = min;
    v = Math.max(min, Math.min(max, v));
    if (String(v) !== el.value) el.value = v;
    return v;
  }

  function readState() {
    var activity = document.getElementById('activity').value;
    var office = document.querySelector('input[name="office"]:checked').value;
    var inside = document.querySelector('input[name="residency"]:checked').value === 'inside';
    var currency = document.querySelector('input[name="currency"]:checked').value;
    return {
      visas: clampInput('visas', 0, 6),
      shareholders: clampInput('shareholders', 1, 4),
      activity: activity,
      office: office,
      inside: inside,
      currency: currency
    };
  }

  /* ------------------------------------------------------------ rendering */
  function render() {
    var s = readState();
    document.getElementById('visaOut').textContent = s.visas;
    document.getElementById('shareOut').textContent = s.shareholders;

    var rows = ZONES.map(function (z) {
      var r = CALC[z.id](s);
      r.zone = z;
      r.tco = r.y1 + r.y2 + r.y3;
      return r;
    });
    var byTco = rows.slice().sort(function (a, b) { return a.tco - b.tco; });
    var best = byTco[0];
    var worst = byTco[byTco.length - 1];
    var bestY1 = rows.slice().sort(function (a, b) { return a.y1 - b.y1; })[0];

    document.getElementById('kpiYear').textContent = money(bestY1.y1, s.currency);
    document.getElementById('kpiYearZone').textContent = bestY1.zone.name;

    document.getElementById('kpiBest').textContent = money(best.tco, s.currency);
    document.getElementById('kpiBestZone').textContent = best.zone.name;

    document.getElementById('kpiWorst').textContent = money(worst.tco, s.currency);
    document.getElementById('kpiWorstZone').textContent = worst.zone.name;

    var spread = worst.tco - best.tco;
    document.getElementById('kpiSpread').textContent = money(spread, s.currency);
    document.getElementById('kpiSpreadNote').textContent = '3년 기준 최저 vs 최고 (+' + Math.round(spread / best.tco * 100) + '%)';

    renderTable(byTco, s, best);
    renderBars(byTco, s, best);
    renderTco(byTco, s, best);
    renderBreakdown(rows, s);
    renderVerdict(best, byTco[1], rows, s);
    renderNotes(rows);
  }

  function renderTable(rows, s, best) {
    var body = document.getElementById('cmpBody');
    var html = '';
    rows.forEach(function (r, i) {
      var diff = r.tco === best.tco ? '<span class="badge-best">3년 최저</span>' : '+' + Math.round((r.tco - best.tco) / best.tco * 100) + '%';
      html += '<tr' + (i === 0 ? ' class="is-best"' : '') + '>' +
        '<td class="rank">' + (i + 1) + '</td>' +
        '<td class="zone"><strong>' + r.zone.name + '</strong><span>' + r.zone.city + '</span>' + (i === 0 ? '<span class="badge-best badge-mobile">최저</span>' : '') + '</td>' +
        '<td class="num">' + num(r.y1, s.currency) + '</td>' +
        '<td class="num">' + num(r.y2, s.currency) + '</td>' +
        '<td class="num">' + num(r.y3, s.currency) + '</td>' +
        '<td class="num strong">' + num(r.tco, s.currency) + '</td>' +
        '<td class="num diff">' + diff + '</td>' +
        '</tr>';
    });
    body.innerHTML = html;
    document.getElementById('tableCurrency').textContent = s.currency;
  }

  function renderBars(rows, s, best) {
    var max = Math.max.apply(null, rows.map(function (r) { return r.y1; }));
    var html = '';
    rows.forEach(function (r) {
      var segs = '';
      var label = r.zone.name + ' 1년차: ';
      KIND_ORDER.forEach(function (k) {
        var amount = r.lines.filter(function (l) { return l.kind === k; })
          .reduce(function (a, l) { return a + l.amount; }, 0);
        if (!amount) return;
        segs += '<i style="flex:' + Math.round(amount) + ';background:' + KINDS[k].color + '"></i>';
        label += KINDS[k].label + ' ' + money(amount, s.currency) + '; ';
      });
      html += '<div class="bar-row">' +
        '<div class="bar-name">' + r.zone.name + '<span>' + r.zone.city + '</span></div>' +
        '<div class="bar-track"><div class="bar-fill" role="img" aria-label="' + label + '" style="width:' + (r.y1 / max * 100) + '%">' + segs + '</div></div>' +
        '<div class="bar-val">' + money(r.y1, s.currency) + '</div>' +
        '</div>';
    });
    document.getElementById('barChart').innerHTML = html;

    var legend = '';
    KIND_ORDER.forEach(function (k) {
      legend += '<span><i style="background:' + KINDS[k].color + '"></i>' + KINDS[k].label + '</span>';
    });
    document.getElementById('barLegend').innerHTML = legend;
  }

  function renderTco(rows, s, best) {
    var max = Math.max.apply(null, rows.map(function (r) { return r.tco; }));
    var html = '';
    rows.forEach(function (r) {
      var isBest = r.tco === best.tco;
      html += '<div class="bar-row' + (isBest ? ' is-best' : '') + '">' +
        '<div class="bar-name">' + r.zone.name + '<span>' + r.zone.city + '</span></div>' +
        '<div class="bar-track"><div class="bar-fill single' + (isBest ? ' best' : '') + '" style="width:' + (r.tco / max * 100) + '%"></div></div>' +
        '<div class="bar-val">' + money(r.tco, s.currency) + (isBest ? ' <span class="badge-best">최저</span>' : '') + '</div>' +
        '</div>';
    });
    document.getElementById('tcoChart').innerHTML = html;
  }

  function renderBreakdown(rows, s) {
    var html = '';
    rows.forEach(function (r) {
      var lines = r.lines.map(function (l) {
        var mark = (l.est && !l.inc) ? ' <em class="est" title="추정 또는 파생 항목">est.</em>' : '';
        var value = l.inc ? '<span class="inc">포함</span>' : money(l.amount, s.currency);
        return '<li><span>' + l.text + mark + '</span><b>' + value + '</b></li>';
      }).join('');
      var flags = r.flags.length ? '<ul class="zone-flags">' + r.flags.map(function (f) { return '<li>' + f + '</li>'; }).join('') + '</ul>' : '';
      var notes = r.notes.length ? '<ul class="zone-notes">' + r.notes.map(function (n) { return '<li>' + n + '</li>'; }).join('') + '</ul>' : '';
      html += '<article class="zone-card">' +
        '<header><h3>' + r.zone.name + '</h3><p>' + r.zone.city + ' · 3년 합계 <strong>' + money(r.tco, s.currency) + '</strong></p></header>' +
        '<ul class="line-list">' + lines + '</ul>' +
        '<div class="line-total"><span>1년차</span><b>' + money(r.y1, s.currency) + '</b></div>' +
        flags + notes +
        '</article>';
    });
    document.getElementById('zoneCards').innerHTML = html;
  }

  function renderVerdict(best, second, rows, s) {
    var gap = second ? second.tco - best.tco : 0;
    var text = '이 조건에서는 <strong>' + best.zone.name + '</strong>가 3년 비용 <strong>' +
      money(best.tco, s.currency) + '</strong>으로 가장 낮습니다 — ' + money(gap, s.currency) + ' 적음, ' +
      (second ? second.zone.name : '다음 프리존 대비 3년 기준') + ' over three years.';
    if (best.zone.id === 'dmcc') text += ' DMCC는 JLT 주소와 은행 프로필이 그 프리미엄만큼 값어치 있을 때만 이깁니다.';
    document.getElementById('verdictText').innerHTML = text;
    document.getElementById('verdictInputs').textContent =
      s.visas + ' visa' + (s.visas === 1 ? '' : 's') + ' · ' + s.shareholders + ' shareholder' + (s.shareholders === 1 ? '' : 's') + ' · ' +
      activityLabel(s.activity) + ' · ' + (s.office === 'desk' ? '전용 데스크' : '플렉시 데스크') + ' · ' +
      (s.inside ? '이미 UAE에 있는 신청자' : 'UAE 밖에서 신청');
  }

  function activityLabel(a) {
    return { tech: '기술·컨설팅', ecom: '이커머스·무역', media: '미디어·크리에이터', holding: 'holding' }[a] || a;
  }

  function renderNotes(rows) {
    var all = [];
    rows.forEach(function (r) {
      r.flags.forEach(function (f) { if (all.indexOf(f) === -1) all.push(f); });
    });
    document.getElementById('flagList').innerHTML = all.map(function (f) { return '<li>' + f + '</li>'; }).join('');
  }

  /* ---------------------------------------------------------------- init */
  function init() {
    var form = document.getElementById('calcForm');
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    document.querySelectorAll('.step').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var input = document.getElementById(btn.dataset.target);
        var step = parseInt(btn.dataset.step, 10);
        var min = parseInt(input.min, 10), max = parseInt(input.max, 10);
        input.value = Math.max(min, Math.min(max, parseInt(input.value, 10) + step));
        render();
      });
    });
    document.getElementById('year').textContent = new Date().getFullYear();
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
