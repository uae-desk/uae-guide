/* UAE Tax Residency (TRC) 183-day / 90-day calculator
   Pure browser-side. No network calls. Dates persisted in localStorage. */
(function () {
  'use strict';

  var MS = 86400000;
  var STORE = 'trc-state-v1';
  var DOCSTORE = 'trc-docs-v1';

  function $(id) { return document.getElementById(id); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function todayUTC() { var n = new Date(); return Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()); }
  function parseD(s) {
    if (!s) return null;
    var p = String(s).split('-');
    if (p.length !== 3) return null;
    var t = Date.UTC(+p[0], +p[1] - 1, +p[2]);
    return isNaN(t) ? null : t;
  }
  function isoD(ms) { var d = new Date(ms); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function fmtD(ms) { var d = new Date(ms); return d.getUTCDate() + ' ' + MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); }
  function addYear(ms) {
    var d = new Date(ms), y = d.getUTCFullYear() + 1, m = d.getUTCMonth(), dd = d.getUTCDate();
    var t = Date.UTC(y, m, dd);
    if (new Date(t).getUTCMonth() !== m) t = Date.UTC(y, m + 1, 0);
    return t;
  }
  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }

  /* ---------- state ---------- */
  var state = { preset: 'cy2026', customStart: '', anchor: '', trips: [], trn: false, hard: false, manualDays: null };

  function load() {
    try {
      var raw = localStorage.getItem(STORE);
      if (raw) {
        var o = JSON.parse(raw);
        if (o && typeof o === 'object') {
          if (typeof o.preset === 'string') state.preset = o.preset;
          if (typeof o.customStart === 'string') state.customStart = o.customStart;
          if (typeof o.anchor === 'string') state.anchor = o.anchor;
          if (Array.isArray(o.trips)) state.trips = o.trips.filter(function (t) { return t && t.exit; });
          state.trn = !!o.trn;
          state.hard = !!o.hard;
        }
      }
    } catch (e) { /* storage unavailable */ }
  }
  function save() {
    try {
      localStorage.setItem(STORE, JSON.stringify({
        preset: state.preset, customStart: state.customStart, anchor: state.anchor,
        trips: state.trips, trn: state.trn, hard: state.hard
      }));
    } catch (e) { /* ignore */ }
  }

  /* ---------- period ---------- */
  function windowRange() {
    var today = todayUTC();
    if (state.preset === 'cy2026') return { start: Date.UTC(2026, 0, 1), end: Date.UTC(2026, 11, 31) };
    if (state.preset === 'cy2025') return { start: Date.UTC(2025, 0, 1), end: Date.UTC(2025, 11, 31) };
    if (state.preset === 'rolling') return { start: today - 364 * MS, end: today };
    var s = parseD(state.customStart);
    if (s === null) s = Date.UTC(new Date(today).getUTCFullYear(), 0, 1);
    return { start: s, end: addYear(s) - MS };
  }

  /* Absence = full days between departure and return, clipped to [from, to].
     The departure day and the return day stay UAE days (any part of a day counts). */
  function absences(from, to) {
    if (to < from) return { days: 0, intervals: [] };
    var today = todayUTC();
    var ivs = [];
    state.trips.forEach(function (t) {
      var e = parseD(t.exit);
      if (e === null) return;
      var s = e + MS;
      var r = t.ret ? parseD(t.ret) : null;
      var end = r ? r - MS : Math.min(today, to);
      if (end < s) return;
      s = Math.max(s, from);
      end = Math.min(end, to);
      if (end < s) return;
      ivs.push([s, end]);
    });
    ivs.sort(function (a, b) { return a[0] - b[0]; });
    var merged = [];
    ivs.forEach(function (iv) {
      var last = merged[merged.length - 1];
      if (!last || iv[0] > last[1] + MS) merged.push([iv[0], iv[1]]);
      else last[1] = Math.max(last[1], iv[1]);
    });
    var total = 0;
    merged.forEach(function (iv) { total += Math.round((iv[1] - iv[0]) / MS) + 1; });
    return { days: total, intervals: merged };
  }

  /* ---------- core calculation ---------- */
  function compute() {
    var w = windowRange();
    var wDays = Math.round((w.end - w.start) / MS) + 1;
    var today = todayUTC();

    /* Presence starts on the anchor date (period start by default) and is counted
       only up to today, then reduced by the full days spent outside the UAE. */
    var anchorRaw = parseD(state.anchor);
    var anchor = anchorRaw === null ? w.start : clamp(anchorRaw, w.start, w.end);
    var soEnd = Math.min(today, w.end);
    var rawPresence = today >= w.start ? Math.round((soEnd - anchor) / MS) + 1 : 0;
    if (rawPresence < 0) rawPresence = 0;

    var ab = absences(Math.max(anchor, w.start), soEnd);
    var tracked = clamp(rawPresence - ab.days, 0, wDays);

    var abAll = absences(anchor, w.end);
    var projected = clamp(Math.round((w.end - anchor) / MS) + 1 - abAll.days, 0, wDays);

    var days = state.manualDays === null ? tracked : clamp(state.manualDays, 0, wDays);

    var residence = $('residence').value;
    var visaOK = residence === 'permit' || residence === 'national';
    var ppr = $('ppr').value === 'yes';
    var work = $('work').value !== 'none';

    var r183 = days >= 183;
    var r90 = days >= 90 && visaOK && (ppr || work);
    var missing = [];
    if (days < 90) missing.push((90 - days) + '일 더');
    if (!visaOK) missing.push('거주허가 또는 GCC 국적');
    if (!(ppr || work)) missing.push('영구 주거지 또는 UAE 직장·사업');

    var left = Math.max(0, Math.round((w.end - Math.max(today, w.start)) / MS) + (today < w.start ? 0 : 1));
    if (today > w.end) left = 0;
    if (today < w.start) left = wDays;

    return {
      w: w, wDays: wDays, anchor: anchor, ab: ab, tracked: tracked, days: days, projected: projected,
      r183: r183, r90: r90, visaOK: visaOK, ppr: ppr, work: work, missing: missing,
      resident: r183 || r90, left: left, today: today
    };
  }

  /* ---------- documents ---------- */
  function docsFor(r) {
    var id = [
      '에미리트 ID와 거주비자 사본, 또는 여권 사본',
      '신청 기간 12개월을 포함한 ICP 출입국 기록',
      '기간을 선택한 EmaraTax 신청 (현재 또는 과거 기간)'
    ];
    var treaty = { text: '상대국이 FTA 확인을 요구하면 그 나라 거주 양식', opt: 'optional' };
    if (r.r183) {
      return [
        { text: id[0] }, { text: id[1] }, { text: id[2] },
        treaty
      ];
    }
    if (r.r90) {
      return [
        { text: id[0] }, { text: id[1] }, { text: id[2] },
        { text: '고용·사업 증명: 급여증명서, 소득 증빙, 또는 상업면허', opt: '중 하나' },
        { text: '영구 주거지 증명: 인증된 Ejari/Tawtheeq 임대차, 장기 임대차, 집주인 서명 확인서, 또는 등기부와 본인 명의 공과금 청구서', opt: '중 하나' },
        treaty
      ];
    }
    return [
      { text: id[0] }, { text: id[1] }, { text: id[2] },
      { text: '금융·인적 이익이 UAE에 있다는 설명서', opt: '사실관계 경로' },
      { text: 'UAE 주거지 증명', opt: '사실관계 경로' },
      { text: '소득 증빙: 급여증명서, 주식 증명, 상업면허 또는 현지 은행 거래내역', opt: '사실관계 경로' },
      treaty
    ];
  }

  function docKey(text) {
    var h = 0;
    for (var i = 0; i < text.length; i++) { h = (h * 31 + text.charCodeAt(i)) | 0; }
    return 'd' + h;
  }
  function loadDocs() {
    try { return JSON.parse(localStorage.getItem(DOCSTORE) || '{}') || {}; } catch (e) { return {}; }
  }
  function saveDocs(o) { try { localStorage.setItem(DOCSTORE, JSON.stringify(o)); } catch (e) {} }

  function renderDocs(r, list) {
    var saved = loadDocs();
    var html = list.map(function (d) {
      var k = docKey(d.text);
      var on = saved[k] ? ' checked' : '';
      var opt = d.opt ? '<span class="opt">' + d.opt + '</span>' : '';
      return '<li><input type="checkbox" id="' + k + '" data-doc="' + k + '"' + on + '>' +
        '<label for="' + k + '">' + d.text + opt + '</label></li>';
    }).join('');
    list = $('docList');
    list.innerHTML = html;
    list.onchange = function (e) {
      if (!e.target || !e.target.getAttribute('data-doc')) return;
      var s = loadDocs();
      s[e.target.getAttribute('data-doc')] = e.target.checked;
      saveDocs(s);
    };
    $('docRouteNote').textContent = r.r183 ? '183일 경로' : (r.r90 ? '90일 경로' : '사실관계 경로 (사용하는 경우)');
  }

  /* ---------- render ---------- */
  function render() {
    var r = compute();

    /* period label */
    $('periodLabel').innerHTML = '<strong>' + fmtD(r.w.start) + ' – ' + fmtD(r.w.end) + '</strong> · ' + r.wDays + ' days';

    /* days input */
    var inp = $('daysInUae');
    inp.max = String(r.wDays);
    if (state.manualDays === null) {
      if (inp.value !== String(r.days)) inp.value = String(r.days);
    } else if (document.activeElement !== inp && inp.value !== String(r.days)) {
      inp.value = String(r.days);
    }
    if (state.manualDays === null) {
      $('daysHint').innerHTML = '여행 기록에서 계산: UAE <strong>' + r.tracked + '</strong>일, ' + r.ab.days + ' 해외 온전한 날.' +
        (state.trips.length ? '' : ' 아래에 해외 체류를 추가하거나 ICP 출입국 기록의 숫자를 입력하세요.');
    } else {
      $('daysHint').innerHTML = '직접 입력한 값입니다. 여행 기록으로는 <strong>' + r.tracked + '</strong>일 — ' +
        '<button type="button" class="use-log" style="background:none;border:0;padding:0;color:var(--teal);text-decoration:underline;cursor:pointer;font:inherit">여행 기록 사용</button>.';
    }

    /* verdict */
    var assume = ' 기간 내내 UAE에 있었고 여행 기록의 체류만 빠진 것으로 가정합니다(' + fmtD(r.anchor) +
      (state.trips.length ? '부터).' : '.');
    var projNote = r.projected >= 183
      ? ' 기간이 끝날 때까지 계속 있으면 ' + r.projected + ' days.'
      : ' 기간 내내 있어도 ' + r.projected + ' days.';
    var main, sub, note;
    if (r.r183) {
      main = 'UAE 세무상 거주자 — 183일 판정 충족';
      sub = r.days + '일 체류 (이 12개월 기간).';
      note = '이 기간으로 지금 증명서를 신청할 수 있습니다. FTA는 시작되지 않은 기간은 증명하지 않습니다.' + assume;
    } else if (r.r90) {
      main = 'UAE 세무상 거주자 — 90일 판정 충족';
      sub = r.days + '일 체류, 거주할 법적 권리, 그리고 ' + (r.ppr ? '영구 주거지' : 'UAE 직장 또는 사업') + '.';
      note = '지금 신청할 수 있습니다. 다만 조약 상대국은 자체 tie-breaker를 적용하고 일부는 여전히 183일을 기대합니다.' + assume;
    } else if (r.days >= 90 && r.missing.length === 1) {
      main = '90일 도달 — 조건 하나 부족';
      sub = '90일 경로 미달: ' + r.missing[0] + '.';
      note = '90일 경로는 세 가지가 모두 필요합니다. 일수, 거주허가, 그리고 영구 주거지나 UAE 직장·사업.' + projNote + assume;
    } else {
      main = '아직 체류일수 기준 세무상 거주자가 아닙니다';
      sub = r.days + '일 계산됨 (이 기간).';
      note = r.days < 183
        ? '필요: ' + (183 - r.days) + '일 더 (183일 판정)' + (r.missing.length ? ', 또는 90일 경로: ' + r.missing.join(' and ') : '') + '.' + projNote
        : '';
      note += assume;
    }
    $('verdictMain').textContent = main;
    $('verdictSub').textContent = sub;
    $('resultNote').textContent = note;

    /* meter */
    var pct = clamp(r.days / 183 * 100, 0, 100);
    var fill = $('meterFill');
    fill.style.width = pct.toFixed(1) + '%';
    fill.className = 'meter-fill' + (r.days >= 183 ? ' done' : '');
    $('meter').setAttribute('aria-label', r.days + '/ 183일 계산됨');
    $('meterLeft').textContent = r.days + '일 계산됨';
    $('meterRight').textContent = r.days >= 183 ? '183 reached' : (183 - r.days) + ' to go';

    /* detail list */
    $('dDays').textContent = r.days + ' of ' + r.wDays;
    $('dProj').textContent = r.projected + ' days';
    $('d183').textContent = r.r183 ? 'Met' : '미충족 — ' + (183 - r.days) + ' short';
    $('d90').textContent = r.r90 ? 'Met' : (r.days >= 90 ? '미충족 — ' + (r.visaOK ? (r.ppr || r.work ? '' : '주거지·직장 없음') : '거주허가 없음') : '미충족 — ' + (90 - r.days) + ' short');
    $('dLeft').textContent = r.left + (r.left === 1 ? ' day' : ' days');

    /* route table */
    var c183 = $('r183'), c90 = $('r90');
    c183.textContent = r.r183 ? 'Met' : 'Not met';
    c183.className = r.r183 ? 'ok' : 'no';
    c90.textContent = r.r90 ? 'Met' : 'Not met';
    c90.className = r.r90 ? 'ok' : 'no';
    $('row183').className = r.r183 ? 'current' : '';
    $('row90').className = (!r.r183 && r.r90) ? 'current' : '';

    /* fee */
    var review = state.trn ? 500 : 1000;
    var total = 50 + review + (state.hard ? 250 : 0);
    $('feeReview').textContent = 'AED ' + review.toLocaleString('en-US');
    $('feeHardLine').hidden = !state.hard;
    $('feeTotal').textContent = 'AED ' + total.toLocaleString('en-US');

    /* documents */
    renderDocs(r, docsFor(r));

    /* anchor date field */
    var aInp = $('anchorDate');
    if (document.activeElement !== aInp && aInp.value !== isoD(r.anchor)) aInp.value = isoD(r.anchor);

    /* trip table + totals */
    renderTrips(r);
    $('tIn').textContent = String(r.days);
    $('tInNote').textContent = 'of ' + r.wDays + '일 (기간 중)';
    $('tOut').textContent = String(r.ab.days);
    $('tWin').textContent = String(r.wDays);
    $('tWinNote').textContent = fmtD(r.w.start) + ' – ' + fmtD(r.w.end);
  }

  function renderTrips(r) {
    var body = $('tripBody');
    var wrap = $('tripTableWrap');
    var empty = $('tripEmpty');
    if (!state.trips.length) {
      body.innerHTML = '';
      wrap.hidden = true;
      empty.hidden = false;
      return;
    }
    wrap.hidden = false;
    empty.hidden = true;
    var today = todayUTC();
    body.innerHTML = state.trips.map(function (t) {
      var e = parseD(t.exit), ret = t.ret ? parseD(t.ret) : null;
      var out = ret ? Math.max(0, Math.round((ret - e) / MS) - 1) : Math.max(0, Math.round((today - e) / MS));
      var retCell = ret ? fmtD(ret) : '<span style="color:var(--amber)">아직 해외</span>';
      var outCell = ret ? String(out) : out + ' <span style="color:var(--muted);font-size:.78rem">현재까지</span>';
      return '<tr><td class="num">' + fmtD(e) + '</td><td class="num">' + retCell + '</td>' +
        '<td class="num">' + outCell + '</td>' +
        '<td><button class="del" type="button" data-del="' + t.id + '" aria-label="출발일 ' + fmtD(e) + ' 체류 삭제">삭제</button></td></tr>';
    }).join('');
  }

  /* ---------- trip actions ---------- */
  function msg(text, kind) {
    var el = $('tripMsg');
    el.textContent = text || '';
    el.className = 'trip-msg' + (kind ? ' ' + kind : '');
  }

  function addTrip() {
    var e = parseD($('tripExit').value);
    var rv = $('tripReturn').value ? parseD($('tripReturn').value) : null;
    if (e === null) { msg('출국일을 입력하세요.', 'err'); return; }
    if (rv !== null && rv < e) { msg('귀국일은 출국일보다 앞설 수 없습니다.', 'err'); return; }
    var w = windowRange();
    if (e < w.start && (!rv || rv < w.start)) {
      msg('두 날짜 모두 이 12개월 기간 이전이라 이 여행은 일수를 바꾸지 못합니다.', 'err');
      return;
    }
    state.trips.push({ id: 't' + Date.now() + Math.floor(Math.random() * 1000), exit: isoD(e), ret: rv ? isoD(rv) : '' });
    state.trips.sort(function (a, b) { return parseD(a.exit) - parseD(b.exit); });
    state.manualDays = null;
    save();
    $('tripExit').value = '';
    $('tripReturn').value = '';
    msg('추가했습니다. 이제 일수에 이 체류가 포함됩니다.', 'ok');
    render();
  }

  /* ---------- .ics ---------- */
  function icsEsc(s) {
    return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  }
  function fold(line) {
    if (line.length <= 73) return line;
    var out = '', i = 0;
    while (i < line.length) {
      var n = i === 0 ? 73 : 72;
      out += (i === 0 ? '' : '\r\n ') + line.substr(i, n);
      i += n;
    }
    return out;
  }
  function icsDate(ms) { var d = new Date(ms); return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()); }
  function icsStamp() {
    var d = new Date();
    return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + 'T' +
      pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + pad(d.getUTCSeconds()) + 'Z';
  }

  function buildICS() {
    var r = compute();
    var stamp = icsStamp();
    var host = 'uae-desk.com';
    var lines = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//UAE Tools Desk//Tax Residency Calculator//EN',
      'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'X-WR-CALNAME:UAE 세무상 거주 기준일'
    ];
    var seq = 0;
    function event(uidBase, startMs, summary, description, alarmDays) {
      seq++;
      var end = startMs + MS;
      lines.push('BEGIN:VEVENT');
      lines.push('UID:trc-' + uidBase + '-' + stamp + '-' + seq + '@' + host);
      lines.push('DTSTAMP:' + stamp);
      lines.push('DTSTART;VALUE=DATE:' + icsDate(startMs));
      lines.push('DTEND;VALUE=DATE:' + icsDate(end));
      lines.push('SUMMARY:' + icsEsc(summary));
      lines.push('DESCRIPTION:' + icsEsc(description));
      lines.push('TRANSP:TRANSPARENT');
      if (alarmDays) {
        lines.push('BEGIN:VALARM');
        lines.push('TRIGGER:-P' + alarmDays + 'D');
        lines.push('ACTION:DISPLAY');
        lines.push('DESCRIPTION:' + icsEsc(summary));
        lines.push('END:VALARM');
      }
      lines.push('END:VEVENT');
    }

    var src = 'Calculated at https://' + host + '/tax-residency/ on ' + fmtD(r.today) + '.';
    if (!r.r90 && r.days < 90) {
      var d90 = r.today + (90 - r.days) * MS;
      event('90', d90, 'UAE 90일 도달 (예상)',
        '이 날짜에 기간 중 UAE 체류 90일이 됩니다' + fmtD(r.w.start) + ' to ' + fmtD(r.w.end) +
        ', 다음 날부터 계속 체류한다고 가정: ' + fmtD(r.today) + '. 90일 경로는 UAE 거주허가(또는 GCC 국적)와 영구 주거지나 UAE 직장·사업도 필요합니다. ' + src, 7);
    }
    if (!r.r183 && r.days < 183) {
      var d183 = r.today + (183 - r.days) * MS;
      event('183', d183, 'UAE 183일 세무상 거주 판정 도달 (예상)',
        '이 날짜에 기간 중 UAE 체류 183일이 됩니다' + fmtD(r.w.start) + ' to ' + fmtD(r.w.end) +
        ', 다음 날부터 계속 체류한다고 가정: ' + fmtD(r.today) + '. FTA를 위해 ICP 출입국 기록을 보관하세요. ' + src, 14);
    }
    if (r.resident) {
      event('apply', r.today, 'UAE 세무상 거주 증명서 신청',
        '이미 UAE 세무상 거주 판정을 충족합니다: ' + fmtD(r.w.start) + ' to ' + fmtD(r.w.end) +
        '. EmaraTax(기타 서비스 → 세무상 거주 증명서)에서 신청하세요. 접수 AED 50 + 심사 AED ' +
        (state.trn ? '500' : '1,000') + ' review. ' + src, 0);
    }
    if (r.w.end > r.today) {
      event('close', r.w.end, 'UAE 세무상 거주 기간 종료',
        '판정 중인 12개월 기간이 이 날 끝납니다. 이후 체류일은 새 12개월 기간에만 계산됩니다. ' + src, 7);
    }

    lines.push('END:VCALENDAR');
    return lines.map(fold).join('\r\n') + '\r\n';
  }

  function downloadICS() {
    var text = buildICS();
    var blob = new Blob([text], { type: 'text/calendar;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'uae-tax-residency-reminders.ics';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  /* ---------- wiring ---------- */
  function syncCustomField() {
    $('periodStartWrap').hidden = state.preset !== 'custom';
  }

  function init() {
    load();

    /* period */
    var sel = $('periodPreset');
    sel.value = state.preset;
    $('periodStart').value = state.customStart || isoD(Date.UTC(new Date().getFullYear(), 0, 1));
    $('anchorDate').value = state.anchor || isoD(windowRange().start);
    syncCustomField();

    sel.addEventListener('change', function () {
      state.preset = sel.value;
      if (state.preset === 'custom' && !state.customStart) {
        state.customStart = $('periodStart').value;
      }
      syncCustomField();
      var wr = windowRange();
      var a = parseD(state.anchor);
      if (a === null || a < wr.start || a > wr.end) state.anchor = '';
      state.manualDays = null;
      save();
      render();
    });
    $('periodStart').addEventListener('change', function () {
      state.customStart = this.value;
      state.preset = 'custom';
      sel.value = 'custom';
      var wr = windowRange();
      var a = parseD(state.anchor);
      if (a === null || a < wr.start || a > wr.end) state.anchor = '';
      state.manualDays = null;
      save();
      render();
    });
    $('anchorDate').addEventListener('change', function () {
      state.anchor = this.value;
      state.manualDays = null;
      save();
      render();
    });

    /* days input */
    var inp = $('daysInUae');
    inp.addEventListener('input', function () {
      var v = parseInt(this.value, 10);
      if (isNaN(v)) { state.manualDays = null; render(); return; }
      var wDays = compute().wDays;
      if (v > wDays) { v = wDays; this.value = String(wDays); }
      if (v < 0) { v = 0; this.value = '0'; }
      state.manualDays = v;
      render();
    });
    $('daysHint').addEventListener('click', function (e) {
      if (e.target && e.target.className === 'use-log') {
        state.manualDays = null;
        render();
      }
    });

    /* other inputs */
    ['residence', 'ppr', 'work'].forEach(function (id) {
      $(id).addEventListener('change', render);
    });
    $('feeTrn').checked = state.trn;
    $('feeHard').checked = state.hard;
    $('feeTrn').addEventListener('change', function () { state.trn = this.checked; save(); render(); });
    $('feeHard').addEventListener('change', function () { state.hard = this.checked; save(); render(); });

    /* trips */
    $('btnAddTrip').addEventListener('click', addTrip);
    $('tripExit').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); addTrip(); } });
    $('tripReturn').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); addTrip(); } });
    $('tripBody').addEventListener('click', function (e) {
      var id = e.target && e.target.getAttribute('data-del');
      if (!id) return;
      state.trips = state.trips.filter(function (t) { return t.id !== id; });
      state.manualDays = null;
      save();
      msg('체류를 삭제했습니다.', '');
      render();
    });
    $('btnClear').addEventListener('click', function () {
      if (!state.trips.length) { msg('지울 내용이 없습니다.', ''); return; }
      if (!window.confirm('이 브라우저에서 체류 ' + state.trips.length + '건을 모두 삭제할까요?')) return;
      state.trips = [];
      state.manualDays = null;
      save();
      msg('여행 기록을 지웠습니다.', '');
      render();
    });

    /* ics */
    $('btnICS').addEventListener('click', downloadICS);

    /* toolkit checkout (live: Gumroad) */
    var tk = $('btnToolkit');
    if (tk) {
      tk.addEventListener('click', function () {
        var url = tk.getAttribute('data-checkout');
        if (url) { window.open(url, '_blank', 'noopener'); return; }
        var n = $('toolkitNote');
        if (n) n.textContent = '탭이 열리지 않으면 결제는 uaedesk.gumroad.com/l/uae-expat-toolkit 에서 — $19, 즉시 다운로드.';
      });
    }

    render();

    /* test hook */
    window.TRC = { compute: compute, buildICS: buildICS, state: state, render: render, windowRange: windowRange };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
