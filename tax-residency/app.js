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
    if (days < 90) missing.push((90 - days) + ' more days');
    if (!visaOK) missing.push('a residence permit or GCC nationality');
    if (!(ppr || work)) missing.push('a permanent home or a UAE job/business');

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
      'Emirates ID and residence visa copy, or a copy of your passport',
      'ICP entry and exit report covering the 12 months you are claiming',
      'EmaraTax application with the period selected (current or a past period)'
    ];
    var treaty = { text: 'The treaty partner’s residency form, if that country asks the FTA to attest it', opt: 'optional' };
    if (r.r183) {
      return [
        { text: id[0] }, { text: id[1] }, { text: id[2] },
        treaty
      ];
    }
    if (r.r90) {
      return [
        { text: id[0] }, { text: id[1] }, { text: id[2] },
        { text: 'Proof of employment or business: salary certificate, proof of income, or trade licence', opt: 'one of' },
        { text: 'Proof of permanent home: certified Ejari / Tawtheeq tenancy, long-term lease, landlord’s signed statement, or title deed with a utility bill in your name', opt: 'one of' },
        treaty
      ];
    }
    return [
      { text: id[0] }, { text: id[1] }, { text: id[2] },
      { text: 'Written statement explaining how your financial and personal interests are in the UAE', opt: 'facts route' },
      { text: 'Proof of your primary home in the UAE', opt: 'facts route' },
      { text: 'Proof of income: salary certificate, share certificate, trade licence or local bank statements', opt: 'facts route' },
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
    $('docRouteNote').textContent = r.r183 ? '183-day route' : (r.r90 ? '90-day route' : 'facts route (if you use it)');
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
      $('daysHint').innerHTML = 'Counted from your trip log: <strong>' + r.tracked + '</strong> days in the UAE, ' + r.ab.days + ' full days outside.' +
        (state.trips.length ? '' : ' Add your stays abroad below, or type the figure from your ICP entry and exit report.');
    } else {
      $('daysHint').innerHTML = 'You typed this figure. Your trip log gives <strong>' + r.tracked + '</strong> days — ' +
        '<button type="button" class="use-log" style="background:none;border:0;padding:0;color:var(--teal);text-decoration:underline;cursor:pointer;font:inherit">use the trip log</button>.';
    }

    /* verdict */
    var assume = ' Assumes you were in the UAE from ' + fmtD(r.anchor) +
      (state.trips.length ? ' apart from the stays in your trip log.' : '.');
    var projNote = r.projected >= 183
      ? ' If you stay for the rest of the period you would finish it with ' + r.projected + ' days.'
      : ' Even staying for the whole period would end at ' + r.projected + ' days.';
    var main, sub, note;
    if (r.r183) {
      main = 'UAE tax resident — 183-day test met';
      sub = r.days + ' days in the UAE in this 12-month period.';
      note = 'You can apply for a certificate covering this period now — the FTA will not certify a period that has not started.' + assume;
    } else if (r.r90) {
      main = 'UAE tax resident — 90-day test met';
      sub = r.days + ' days, a legal right to reside, and ' + (r.ppr ? 'a permanent home' : 'a UAE job or business') + '.';
      note = 'You can apply now. A treaty partner applies its own tie-breaker, and some still expect 183 days.' + assume;
    } else if (r.days >= 90 && r.missing.length === 1) {
      main = '90 days reached — one condition missing';
      sub = 'Short of the 90-day route: ' + r.missing[0] + '.';
      note = 'The 90-day route needs all three parts — the days, the residence permit, and a permanent home or a UAE job or business.' + projNote + assume;
    } else {
      main = 'Not a tax resident on presence yet';
      sub = r.days + ' days counted in this period.';
      note = r.days < 183
        ? 'You need ' + (183 - r.days) + ' more days for the 183-day test' + (r.missing.length ? ', or the 90-day route with ' + r.missing.join(' and ') : '') + '.' + projNote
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
    $('meter').setAttribute('aria-label', r.days + ' of 183 days counted');
    $('meterLeft').textContent = r.days + ' days counted';
    $('meterRight').textContent = r.days >= 183 ? '183 reached' : (183 - r.days) + ' to go';

    /* detail list */
    $('dDays').textContent = r.days + ' of ' + r.wDays;
    $('dProj').textContent = r.projected + ' days';
    $('d183').textContent = r.r183 ? 'Met' : 'Not met — ' + (183 - r.days) + ' short';
    $('d90').textContent = r.r90 ? 'Met' : (r.days >= 90 ? 'Not met — ' + (r.visaOK ? (r.ppr || r.work ? '' : 'no home or job') : 'no residence permit') : 'Not met — ' + (90 - r.days) + ' short');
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
    $('tInNote').textContent = 'of ' + r.wDays + ' days in the period';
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
      var retCell = ret ? fmtD(ret) : '<span style="color:var(--amber)">Still outside</span>';
      var outCell = ret ? String(out) : out + ' <span style="color:var(--muted);font-size:.78rem">so far</span>';
      return '<tr><td class="num">' + fmtD(e) + '</td><td class="num">' + retCell + '</td>' +
        '<td class="num">' + outCell + '</td>' +
        '<td><button class="del" type="button" data-del="' + t.id + '" aria-label="Remove stay starting ' + fmtD(e) + '">Remove</button></td></tr>';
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
    if (e === null) { msg('Enter the date you left the UAE.', 'err'); return; }
    if (rv !== null && rv < e) { msg('The return date cannot be before the departure date.', 'err'); return; }
    var w = windowRange();
    if (e < w.start && (!rv || rv < w.start)) {
      msg('Both dates fall before this 12-month period, so this trip cannot change the count.', 'err');
      return;
    }
    state.trips.push({ id: 't' + Date.now() + Math.floor(Math.random() * 1000), exit: isoD(e), ret: rv ? isoD(rv) : '' });
    state.trips.sort(function (a, b) { return parseD(a.exit) - parseD(b.exit); });
    state.manualDays = null;
    save();
    $('tripExit').value = '';
    $('tripReturn').value = '';
    msg('Added. The day count now includes this stay.', 'ok');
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
    var host = 'uae-desk.github.io';
    var lines = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//UAE Tools Desk//Tax Residency Calculator//EN',
      'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'X-WR-CALNAME:UAE tax residency milestones'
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

    var src = 'Calculated at https://' + host + '/uae-guide/tax-residency/ on ' + fmtD(r.today) + '.';
    if (!r.r90 && r.days < 90) {
      var d90 = r.today + (90 - r.days) * MS;
      event('90', d90, 'UAE 90-day mark reached (estimate)',
        'On this date you would have spent 90 days in the UAE in the period ' + fmtD(r.w.start) + ' to ' + fmtD(r.w.end) +
        ', assuming continuous presence from ' + fmtD(r.today) + '. The 90-day route also needs a UAE residence permit (or GCC nationality) and a permanent home or a UAE job or business. ' + src, 7);
    }
    if (!r.r183 && r.days < 183) {
      var d183 = r.today + (183 - r.days) * MS;
      event('183', d183, 'UAE 183-day tax residency test reached (estimate)',
        'On this date you would have spent 183 days in the UAE in the period ' + fmtD(r.w.start) + ' to ' + fmtD(r.w.end) +
        ', assuming continuous presence from ' + fmtD(r.today) + '. Keep the ICP entry and exit report for the FTA. ' + src, 14);
    }
    if (r.resident) {
      event('apply', r.today, 'Apply for your UAE Tax Residency Certificate',
        'You already meet a UAE tax residency test for ' + fmtD(r.w.start) + ' to ' + fmtD(r.w.end) +
        '. Apply on EmaraTax (Other services, Tax Residency Certificate): AED 50 submission plus AED ' +
        (state.trn ? '500' : '1,000') + ' review. ' + src, 0);
    }
    if (r.w.end > r.today) {
      event('close', r.w.end, 'UAE tax residency period closes',
        'The 12-month period you are testing ends on this date. After it, days in the UAE only count towards a new 12-month period. ' + src, 7);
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
      msg('Stay removed.', '');
      render();
    });
    $('btnClear').addEventListener('click', function () {
      if (!state.trips.length) { msg('There is nothing to clear.', ''); return; }
      if (!window.confirm('Remove all ' + state.trips.length + ' stays from this browser?')) return;
      state.trips = [];
      state.manualDays = null;
      save();
      msg('Trip log cleared.', '');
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
        if (n) n.textContent = 'If no tab opened, the checkout is at uaedesk.gumroad.com/l/uae-expat-toolkit — $19, instant download.';
      });
    }

    render();

    /* test hook */
    window.TRC = { compute: compute, buildICS: buildICS, state: state, render: render, windowRange: windowRange };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
