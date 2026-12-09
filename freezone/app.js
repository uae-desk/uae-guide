/* UAE Free Zone Cost Calculator (2026)
   Data checked 9 December 2026. Every zone model is built from published
   packages and fee schedules; derived or estimated lines are marked "est."
   in the interface and in the breakdown tables. */
(function () {
  'use strict';

  var AED_PER_USD = 3.6725;

  var ZONES = [
    { id: 'ifza',   name: 'IFZA',               city: 'Dubai',            short: 'Dubai · no office for 0–3 visas' },
    { id: 'meydan', name: 'Meydan Free Zone',   city: 'Dubai',            short: 'Dubai · flexi desk included' },
    { id: 'shams',  name: 'SHAMS',              city: 'Sharjah',          short: 'Sharjah · cheapest entry' },
    { id: 'rakez',  name: 'RAKEZ',              city: 'Ras Al Khaimah',   short: 'RAK · visa inside the price' },
    { id: 'dmcc',   name: 'DMCC',               city: 'Dubai (JLT)',      short: 'JLT · premium address' }
  ];

  var KINDS = {
    base:   { label: 'Licence / package',   color: '#0c2c3d' },
    alloc:  { label: 'Visa allocations',    color: '#128a7d' },
    setup:  { label: 'Establishment card',  color: '#a9641f' },
    visa:   { label: 'Visa processing',     color: '#5fb3a7' },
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
    add(lines, 'base', 'Licence package: 3 activities, 3 shareholders, flexi desk', 12900);
    if (v) {
      add(lines, 'alloc', 'Visa allocation × ' + v + ' (AED 2,000 each)', 2000 * v);
      add(lines, 'setup', 'Establishment card (once per company)', 2000);
      add(lines, 'visa', 'Residence visa × ' + v + ' (issued for 2 years)', 3750 * v);
      if (s.inside) add(lines, 'visa', 'In-country status change × ' + v, 1600 * v);
      add(lines, 'visa', 'Medical test + Emirates ID × ' + v, 850 * v, true);
    }
    var deskAdd = 0, officeReq = 0;
    if (s.office === 'desk') {
      deskAdd = 9900;
      add(lines, 'office', 'Flexi Desk+ (unlimited dedicated desk, published rate card)', deskAdd);
    } else if (v >= 4) {
      officeReq = 11500;
      add(lines, 'office', 'Second flexi desk required at 4+ visas', officeReq, true);
      flags.push('IFZA covers up to 3 visas on the included flexi desk. From 4 visas it requires a second desk or an office, added here as an estimate.');
    }
    if (v > 3) notes.push('IFZA visa quota on a flexi-desk package is 3 in practice; the 4th and later visas need extra workspace.');
    var y1 = sum(lines);
    var y2 = 12900 + (v ? 2000 * v + 2200 : 0) + deskAdd + officeReq;
    var y3 = y2 + (v ? 4600 * v : 0);
    return { lines: lines, y1: y1, y2: y2, y3: y3, flags: flags, notes: notes };
  }

  /* ------------------------------------------------------------- MEYDAN */
  function meydan(s) {
    var v = s.visas, lines = [], flags = [];
    add(lines, 'base', 'Regular licence: 3 activity groups, flexi desk', 12500);
    if (v) {
      add(lines, 'alloc', 'Visa allocation × ' + v + ' (AED 1,850 each, max 6)', 1850 * v);
      add(lines, 'setup', 'Immigration establishment card (once)', 2000);
      add(lines, 'visa', 'Investor / partner visa × ' + v + ' (2 years)', 4000 * v);
      if (s.inside) add(lines, 'visa', 'Change of status × ' + v, 1500 * v);
      add(lines, 'visa', 'Medical test + Emirates ID assistance × ' + v, 2250 * v);
    }
    if (s.office === 'desk') {
      add(lines, 'office', 'Dedicated desk at Meydan Business Centre (AED 3,500/month)', 42000);
    }
    var y1 = sum(lines);
    var y2 = 12500 + (v ? 1850 * v + 2200 : 0) + (s.office === 'desk' ? 42000 : 0);
    var y3 = y2 + (v ? 6250 * v : 0);
    if (v > 6) flags.push('Meydan publishes a maximum of 6 visa allocations per licence.');
    return { lines: lines, y1: y1, y2: y2, y3: y3, flags: flags, notes: [] };
  }

  /* -------------------------------------------------------------- SHAMS */
  function shams(s) {
    var v = s.visas, lines = [], flags = [], notes = [];
    var media = s.activity === 'media';
    var base = media ? 5760 : 6885;
    add(lines, 'base', (media ? 'Media package (5 media activities)' : 'Standard package (5 business activities)') + ': flexi desk, lease agreement', base);
    if (v) {
      add(lines, 'alloc', 'Visa allocation × ' + v + ' (AED 1,600 each per year)', 1600 * v);
      add(lines, 'setup', 'E-channel registration + immigration card (first visa, once)', 2920);
      add(lines, 'visa', 'Investor visa × ' + v, 2200 * v);
      add(lines, 'visa', 'Emirates ID typing × ' + v, 330 * v);
      if (s.inside) add(lines, 'visa', 'In-country change of status × ' + v, 1600 * v, true);
      add(lines, 'visa', 'Medical test × ' + v + ' (paid to the clinic)', 450 * v);
    }
    if (s.shareholders > 1) {
      add(lines, 'extra', 'Extra stakeholder × ' + (s.shareholders - 1) + ' (account-manager service)', 1000 * (s.shareholders - 1), true);
      notes.push('SHAMS quotes AED 1,000 per additional stakeholder under its account-manager service; other zones include 3–50 shareholders in the package.');
    }
    if (s.office === 'desk') {
      add(lines, 'office', 'Office / dedicated desk (quoted by SHAMS by size)', 12000, true);
    }
    var y1 = sum(lines);
    var y2 = base + (v ? 1600 * v : 0) + (s.shareholders > 1 ? 1000 * (s.shareholders - 1) : 0) + (s.office === 'desk' ? 12000 : 0);
    var y3 = y2 + (v ? 2980 * v : 0);
    flags.push('SHAMS publishes package and calculator totals, not a standing rate card; its calculator calls its own output an estimate.');
    return { lines: lines, y1: y1, y2: y2, y3: y3, flags: flags, notes: notes };
  }

  /* -------------------------------------------------------------- RAKEZ */
  function rakez(s) {
    var v = s.visas, lines = [], flags = [], notes = [];
    var table = [6000, 14000, 18000, 22000, 26000, 31000, 36000];
    var pkg = table[Math.min(v, 6)];
    if (v === 0) {
      add(lines, 'base', 'Biz Starter licence: 10 activities, up to 50 shareholders, coworking, no visa', pkg);
    } else {
      add(lines, 'base', 'All-inclusive package: licence, ' + v + ' residence visa' + (v > 1 ? 's' : '') + ', 10 activities', pkg);
      add(lines, 'visa', 'Residence visa processing (entry permit, medical, Emirates ID, stamping)', 0, true);
      add(lines, 'setup', 'Establishment card, e-channel registration, status change', 0, true);
    }
    if (s.office === 'desk') add(lines, 'office', 'Serviced office / private desk (RAKEZ quotes on request)', 12000, true);
    var y1 = sum(lines);
    var y2 = y1;
    var y3 = y1;
    if (v > 4) flags.push('Above 4 visas RAKEZ moves to a Pro package; the published visa steps continue but the facility changes. Confirm the quote.');
    if (v === 0) notes.push('RAKEZ quotes AED 6,000 for the Biz Starter licence. The renewal is assumed at the same figure; confirm it in writing.');
    if (v > 0) notes.push('RAKEZ all-inclusive includes the visa process itself, so year 1 already contains the medical, Emirates ID and immigration file that other zones bill separately.');
    return { lines: lines, y1: y1, y2: y2, y3: y3, flags: flags, notes: notes };
  }

  /* --------------------------------------------------------------- DMCC */
  function dmcc(s) {
    var v = s.visas, lines = [], flags = [], notes = [];
    var perVisa = 2972.5 + 451.4 + 785; /* 2-year visa + EID typing + medical typing */
    var insideExtra = s.inside ? 435 : 0;
    if (v <= 1) {
      add(lines, 'base', 'Basic Biz package: licence, establishment card, special flexi desk', 35484);
      if (v) add(lines, 'visa', 'Residence visa (2 years) + Emirates ID and medical typing', perVisa + insideExtra);
    } else {
      add(lines, 'base', 'Jump Start package: licence, establishment card, flexi desk, one 2-year visa', 43780);
      add(lines, 'visa', 'Additional residence visas × ' + (v - 1) + ' (2 years, all-in)', (perVisa + insideExtra) * (v - 1));
    }
    if (s.office === 'desk') add(lines, 'office', 'Co-working space instead of the flexi desk', 6161);
    if (v >= 4) {
      add(lines, 'office', 'Office lease required above 3 visas (business centre from AED 4,000/month)', 48000, true);
      flags.push('DMCC links visa quota to office space: a flexi desk allows up to 3, a physical office is needed beyond that.');
    }
    var y1 = sum(lines);
    var officeExtra = (s.office === 'desk' ? 6161 : 0) + (v >= 4 ? 48000 : 0);
    var y2 = (v <= 1 ? 35564 : 43720 + (perVisa + insideExtra) * (v - 1)) + officeExtra;
    var y3 = y2;
    notes.push('DMCC renewal packages (Basic Flexi AED 35,564, Flexi Boost AED 43,720) already include a two-year residence visa, which is why years 2 and 3 are the same.');
    flags.push('DMCC prices are quoted VAT-inclusive and come from a 2026 promotion; the standard rate is higher. Confirm in writing.');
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
    document.getElementById('kpiSpreadNote').textContent = 'cheapest vs dearest, over three years (+' + Math.round(spread / best.tco * 100) + '%)';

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
      var diff = r.tco === best.tco ? '<span class="badge-best">Best 3-year</span>' : '+' + Math.round((r.tco - best.tco) / best.tco * 100) + '%';
      html += '<tr' + (i === 0 ? ' class="is-best"' : '') + '>' +
        '<td class="rank">' + (i + 1) + '</td>' +
        '<td class="zone"><strong>' + r.zone.name + '</strong><span>' + r.zone.city + '</span>' + (i === 0 ? '<span class="badge-best badge-mobile">Best</span>' : '') + '</td>' +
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
      var label = r.zone.name + ' year 1: ';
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
        '<div class="bar-val">' + money(r.tco, s.currency) + (isBest ? ' <span class="badge-best">Best</span>' : '') + '</div>' +
        '</div>';
    });
    document.getElementById('tcoChart').innerHTML = html;
  }

  function renderBreakdown(rows, s) {
    var html = '';
    rows.forEach(function (r) {
      var lines = r.lines.map(function (l) {
        var mark = (l.est && !l.inc) ? ' <em class="est" title="Estimated or derived line">est.</em>' : '';
        var value = l.inc ? '<span class="inc">included</span>' : money(l.amount, s.currency);
        return '<li><span>' + l.text + mark + '</span><b>' + value + '</b></li>';
      }).join('');
      var flags = r.flags.length ? '<ul class="zone-flags">' + r.flags.map(function (f) { return '<li>' + f + '</li>'; }).join('') + '</ul>' : '';
      var notes = r.notes.length ? '<ul class="zone-notes">' + r.notes.map(function (n) { return '<li>' + n + '</li>'; }).join('') + '</ul>' : '';
      html += '<article class="zone-card">' +
        '<header><h3>' + r.zone.name + '</h3><p>' + r.zone.city + ' · 3-year total <strong>' + money(r.tco, s.currency) + '</strong></p></header>' +
        '<ul class="line-list">' + lines + '</ul>' +
        '<div class="line-total"><span>Year 1</span><b>' + money(r.y1, s.currency) + '</b></div>' +
        flags + notes +
        '</article>';
    });
    document.getElementById('zoneCards').innerHTML = html;
  }

  function renderVerdict(best, second, rows, s) {
    var gap = second ? second.tco - best.tco : 0;
    var text = 'On these inputs, <strong>' + best.zone.name + '</strong> has the lowest three-year cost at <strong>' +
      money(best.tco, s.currency) + '</strong> — ' + money(gap, s.currency) + ' less than ' +
      (second ? second.zone.name : 'the next zone') + ' over three years.';
    if (best.zone.id === 'dmcc') text += ' DMCC only wins when the JLT address and banking profile are worth the premium.';
    document.getElementById('verdictText').innerHTML = text;
    document.getElementById('verdictInputs').textContent =
      s.visas + ' visa' + (s.visas === 1 ? '' : 's') + ' · ' + s.shareholders + ' shareholder' + (s.shareholders === 1 ? '' : 's') + ' · ' +
      activityLabel(s.activity) + ' · ' + (s.office === 'desk' ? 'dedicated desk' : 'flexi desk') + ' · ' +
      (s.inside ? 'applicant already in the UAE' : 'applying from outside the UAE');
  }

  function activityLabel(a) {
    return { tech: 'tech & consulting', ecom: 'e-commerce & trading', media: 'media & creator', holding: 'holding' }[a] || a;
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
