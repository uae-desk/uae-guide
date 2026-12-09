/* UAE Bank Yield Calculator — model and rendering.
   All rates from bank publications checked 9 December 2026; see index.html sources. */
(function () {
  'use strict';

  var YEAR_DAYS = 365;
  var PROMO_DAYS = 22; /* 9 December 2026 to 31 December 2026 */

  function $(id) { return document.getElementById(id); }
  function num(v) {
    var n = parseFloat(v);
    if (!isFinite(n) || n < 0) return 0;
    return n;
  }
  function round(n) { return Math.round(n); }
  function fmt(n) {
    var r = round(n);
    return (r < 0 ? '\u2212AED ' : 'AED ') + Math.abs(r).toLocaleString('en-US');
  }
  function pct(r) { return (r * 100).toFixed(2) + '%'; }
  function pct1(r) { return (r * 100).toFixed(1) + '%'; }
  function pickBest(rows) {
    var best = rows.reduce(function (a, b) {
      if (b.net > a.net) return b;
      if (b.net === a.net && b.interest > a.interest) return b;
      return a;
    }, rows[0]);
    return best;
  }

  /* ---------- helpers ---------- */

  function banded(a, bands) {
    var total = 0, lower = 0;
    for (var i = 0; i < bands.length; i++) {
      var upper = bands[i][0], rate = bands[i][1];
      if (a <= lower) break;
      var slice = Math.min(a, upper) - lower;
      if (slice > 0) total += slice * rate;
      lower = upper;
    }
    return total;
  }

  function mashreqBonus(salary) {
    if (salary < 5000) return 0;
    if (salary < 10000) return 200;
    if (salary < 20000) return 600;
    if (salary < 50000) return 1800;
    return 4000;
  }
  function rakBonus(salary) {
    if (salary < 10000) return 0;
    if (salary < 20000) return 1000;
    if (salary < 50000) return 2000;
    return 4000;
  }

  /* ---------- products ---------- */

  var PRODUCTS = [
    {
      id: 'wio-salary',
      name: 'Wio Personal — Salary Plan',
      bank: 'Wio Bank',
      short: 'Wio Salary',
      sub: '1-month Fixed Saving Spaces',
      headline: '6% salary plan',
      requiresSalary: true,
      flags: ['salary', 'lock'],
      compute: function (c) {
        var eligible = c.transfer && c.salary >= 15000;
        if (!eligible) {
          return {
            interest: 0, bonus: 0, fee: 0, eligible: false, rate: 0,
            rateNote: 'Needs a salary of AED 15,000+',
            note: c.transfer
              ? 'Your salary is below the AED 15,000 Wio Salary threshold; the Plus plan pays 3.75–4.50% instead.'
              : 'Closed while your salary is paid elsewhere; the Plus plan pays 3.75–4.50%.'
          };
        }
        var rate = c.spend >= 5000 ? 0.06 : 0.05;
        var interest = Math.min(c.deposit, 1000000) * rate +
          Math.max(c.deposit - 1000000, 0) * 0.04;
        return {
          interest: interest, bonus: 0, fee: 0, eligible: true, rate: rate,
          rateNote: c.spend >= 5000
            ? '6% on the first AED 1m, rolled monthly'
            : '5% — card spend under AED 5,000',
          note: c.spend >= 5000
            ? 'The 6% applies to money fixed for one month at a time, so it must be rolled over; above AED 1 million the rate is 4%.'
            : 'Your card spend is under the AED 5,000 the 6% needs, so the same space pays 5%. Moving AED ' +
              Math.max(0, 5000 - c.spend).toLocaleString('en-US') + ' of spending to the card would restore 6%.'
        };
      }
    },
    {
      id: 'wio-plus',
      name: 'Wio Personal — Plus Plan',
      bank: 'Wio Bank',
      short: 'Wio Plus',
      sub: '12-month Fixed Saving Space',
      headline: '4.50% 12-month',
      flags: ['lock'],
      compute: function (c) {
        var interest = c.deposit * 0.045;
        var fee = c.deposit >= 35000 ? 0 : 588;
        return {
          interest: interest, bonus: 0, fee: fee, eligible: true, rate: 0.045,
          rateNote: '4.50% at 12 months · 3.75% at 1–3 months',
          note: fee
            ? 'AED 49 a month applies below a AED 35,000 average balance across Wio accounts — AED 588 a year, which is ' +
              (interest > 0 ? pct(fee / interest) + ' of the interest this deposit earns' : 'more than any interest earned') + '.'
            : 'No monthly fee at this balance. The 12-month rate locks the money for a year.'
        };
      }
    },
    {
      id: 'mashreq',
      name: 'Mashreq NEO PLUS Saver',
      bank: 'Mashreq',
      short: 'Mashreq NEO',
      sub: '6.25% with salary, up to AED 500,000',
      headline: '6.25% with salary',
      requiresSalary: true,
      flags: ['salary', 'new'],
      compute: function (c) {
        var hasSalary = c.transfer && c.salary >= 10000;
        var rate = hasSalary ? 0.0625 : (c.deposit >= 50000 ? 0.05 : 0);
        var earning = Math.min(c.deposit, 500000);
        var interest = earning * rate;
        var bonus = (c.transfer && c.salary >= 5000) ? mashreqBonus(c.salary) : 0;
        var note;
        if (hasSalary) {
          note = 'Pays on the first AED 500,000 only; anything above that earns nothing. Two free debit transactions a month — a third forfeits that month\'s interest.';
        } else if (c.deposit >= 50000) {
          note = 'Without a AED 10,000 salary the rate is 5%, and only because your balance is at least AED 50,000.';
        } else {
          note = 'No salary at Mashreq and less than AED 50,000: the Saver pays nothing at all.';
        }
        return {
          interest: interest, bonus: bonus, fee: 0, eligible: !!(hasSalary || c.deposit >= 50000),
          rate: rate,
          rateNote: hasSalary ? '6.25% on the first AED 500,000' : (rate ? '5% with a AED 50,000+ balance' : '0% below both thresholds'),
          note: note
        };
      }
    },
    {
      id: 'adib',
      name: 'ADIB Ghina Salary Account',
      bank: 'ADIB',
      short: 'ADIB Ghina',
      sub: '5.55% expected profit with salary',
      headline: '5.55% expected',
      requiresSalary: true,
      flags: ['salary'],
      compute: function (c) {
        if (!c.transfer || c.salary < 5000) {
          return {
            interest: 0, bonus: 0, fee: 0, eligible: false, rate: 0,
            rateNote: 'Needs a salary transfer',
            note: 'The 5.55% is paid only when the salary is transferred to the account.'
          };
        }
        return {
          interest: c.deposit * 0.0555, bonus: 0, fee: 0, eligible: true, rate: 0.0555,
          rateNote: '5.55% expected profit, paid monthly',
          note: 'An expected profit rate, not guaranteed; the bank declares the monthly rate. No minimum balance while the salary arrives.'
        };
      }
    },
    {
      id: 'rakbank',
      name: 'RAKBANK Salary Transfer Account',
      bank: 'RAKBANK',
      short: 'RAKBANK',
      sub: '6.25% welcome rate for 3 months',
      headline: '6.25% for 3 months',
      requiresSalary: true,
      flags: ['salary', 'promo'],
      compute: function (c) {
        var salaried = c.transfer && c.salary >= 10000;
        var promoRate = salaried ? 0.0625 : 0.0525;
        var rate = c.deposit >= 100000
          ? (promoRate * 3 + 0.0025 * 9) / 12
          : 0.0025;
        var bonus = salaried ? rakBonus(c.salary) : 0;
        return {
          interest: c.deposit * rate, bonus: bonus, fee: 0, eligible: true, rate: rate,
          rateNote: c.deposit >= 100000
            ? pct1(promoRate) + ' for 3 months, then 0.25%'
            : '0.25% — below the AED 100,000 threshold',
          note: c.deposit >= 100000
            ? 'The welcome rate needs a AED 100,000 monthly average balance for three consecutive months and falls to 0.25% for the other nine. 6.75% needs a further AED 250,000 invested with the bank.'
            : 'The 6.25% welcome rate needs a AED 100,000 monthly average balance; under it the account pays 0.25% all year.'
        };
      }
    },
    {
      id: 'fab',
      name: 'FAB iSave Account',
      bank: 'FAB',
      short: 'FAB iSave',
      sub: '2.465% standing + 5.60% fresh-funds campaign',
      headline: '5.60% campaign → 2.465%',
      flags: ['promo', 'new'],
      compute: function (c) {
        var product = banded(c.deposit, [[500000, 0.02465], [5000000, 0.03251], [Infinity, 0.03251]]);
        var uplift = Math.min(c.deposit, 100000000) * Math.max(0, 0.0560 - 0.02465) * (PROMO_DAYS / YEAR_DAYS);
        var bonus = (c.transfer && c.salary >= 5000)
          ? Math.min(0.0167 * c.salary, 750) * 12
          : 0;
        var blended = c.deposit > 0 ? (product + uplift) / c.deposit : 0;
        return {
          interest: product + uplift, bonus: bonus, fee: 0, eligible: true, rate: blended,
          rateNote: '2.47% standing · 5.60% for 22 more days',
          note: bonus
            ? 'The 5.60% is a fresh-funds campaign ending 31 December 2026 and needs money new to FAB since 31 August. The cashback is for customers new to a FAB salary transfer and needs 20% of salary saved at FAB, or spent on a new FAB card, every month.'
            : 'The 5.60% is a fresh-funds campaign ending 31 December 2026; the standing rate below AED 500,000 is 2.465%. A salary of AED 5,000+ adds FAB\'s 20% cashback.'
        };
      }
    },
    {
      id: 'enbd',
      name: 'Emirates NBD Plus Saver',
      bank: 'Emirates NBD',
      short: 'Emirates NBD',
      sub: 'Tiered 1.00–3.50% + 2% new money',
      headline: '1.00–3.50% tiered',
      flags: ['promo', 'new'],
      compute: function (c) {
        var interest = banded(c.deposit, [
          [100000, 0.0100], [1000000, 0.0125], [3000000, 0.0275],
          [10000000, 0.0300], [25000000, 0.0350], [Infinity, 0.0100]
        ]);
        interest += Math.min(c.deposit, 1000000) * 0.02 * (PROMO_DAYS / YEAR_DAYS);
        var fee = c.deposit >= 3000 ? 0 : 315;
        return {
          interest: interest, bonus: 0, fee: fee, eligible: true,
          rate: c.deposit > 0 ? interest / c.deposit : 0,
          rateNote: 'Tiered by balance + 2% new money to 31 Dec',
          note: fee
            ? 'AED 26.25 a month below a AED 3,000 average balance. The 2% bonus is for money new to the Emirates NBD group and ends 31 December.'
            : 'The 2% bonus applies to money new to the group until 31 December 2026; the standing tier rate is what remains after that.'
        };
      }
    },
    {
      id: 'adcb-ss',
      name: 'ADCB Super Saver',
      bank: 'ADCB',
      short: 'ADCB Super Saver',
      sub: '2.25% + 3.25% new-money bonus',
      headline: '5.50% new money',
      flags: ['new'],
      compute: function (c) {
        var slab = c.deposit < 50000 ? 0.0001 : (c.deposit <= 20000000 ? 0.0225 : 0.0100);
        var interest = c.deposit * slab;
        var bonusRate = (c.deposit >= 50000 && c.deposit <= 20000000) ? 0.0325 : 0;
        interest += c.deposit * bonusRate;
        var fee = (c.deposit >= 20000 || (c.transfer && c.salary >= 15000)) ? 0 : 300;
        return {
          interest: interest, bonus: 0, fee: fee, eligible: true,
          rate: c.deposit > 0 ? interest / c.deposit : 0,
          rateNote: bonusRate ? '5.50% on new money from AED 50,000' : '0.01% under AED 50,000',
          note: fee
            ? 'Below the relationship threshold ADCB charges AED 25 a month; the 5.50% needs AED 50,000 and new-to-bank funds.'
            : (c.deposit >= 50000
              ? 'The 3.25% bonus applies to funds new to ADCB against a March 2026 benchmark; transfers from other ADCB accounts do not count.'
              : 'Under AED 50,000 the Super Saver pays 0.01%, and the bonus does not apply at all.')
        };
      }
    },
    {
      id: 'adcb-mds',
      name: 'ADCB Millionaire Destiny Savings',
      bank: 'ADCB',
      short: 'ADCB Destiny',
      sub: 'Prize-draw savings account',
      headline: '0.01% + draws',
      flags: [],
      compute: function (c) {
        var interest = c.deposit * 0.0001;
        var fee = c.deposit >= 3000 ? 0 : 300;
        return {
          interest: interest, bonus: 0, fee: fee, eligible: true, rate: 0.0001,
          rateNote: '0.01% declared, paid quarterly',
          note: 'A prize-draw account: a AED 5,000 average balance buys entries into the monthly draws, not yield. A draw is a chance, not a return, so it is not counted here' +
            (fee ? '; AED 25 a month applies below AED 3,000.' : '.')
        };
      }
    },
    {
      id: 'adcb-fd',
      name: 'ADCB 12-month Fixed Deposit',
      bank: 'ADCB',
      short: 'ADCB 12-mo FD',
      sub: '5.25% fixed, from AED 5,000',
      headline: '5.25% fixed',
      flags: ['lock'],
      compute: function (c) {
        var interest = c.deposit >= 5000 ? c.deposit * 0.0525 : 0;
        return {
          interest: interest, bonus: 0, fee: 0, eligible: c.deposit >= 5000,
          rate: c.deposit > 0 ? interest / c.deposit : 0,
          rateNote: c.deposit >= 5000 ? '5.25% fixed for 12 months' : 'AED 5,000 minimum',
          note: c.deposit >= 5000
            ? 'No salary condition and no fee. The money is locked for twelve months; early closure pays 1% a year less and nothing inside 30 days.'
            : 'The minimum opening deposit is AED 5,000.'
        };
      }
    },
    {
      id: 'current',
      name: 'Current account, no interest',
      bank: '—',
      short: 'Current account',
      sub: 'The baseline you already have',
      headline: '0%',
      flags: [],
      baseline: true,
      compute: function () {
        return {
          interest: 0, bonus: 0, fee: 0, eligible: true, rate: 0,
          rateNote: '0%',
          note: 'No interest and no reward; a comparison baseline, not a recommendation.'
        };
      }
    }
  ];

  /* ---------- state & compute ---------- */

  function readState() {
    return {
      salary: num($('salary').value),
      deposit: num($('deposit').value),
      spend: num($('spend').value),
      transfer: $('transfer').value === 'yes'
    };
  }

  function compute(c) {
    var rows = PRODUCTS.map(function (p) {
      var r = p.compute(c);
      r.id = p.id;
      r.name = p.name;
      r.bank = p.bank;
      r.short = p.short;
      r.sub = p.sub;
      r.headline = p.headline;
      r.flags = p.flags || [];
      r.requiresSalary = !!p.requiresSalary;
      r.baseline = !!p.baseline;
      r.bonus = r.bonus || 0;
      r.fee = r.fee || 0;
      r.interest = r.interest || 0;
      r.net = r.interest + r.bonus - r.fee;
      r.eff = c.deposit > 0 ? r.net / c.deposit : 0;
      return r;
    });
    rows.sort(function (a, b) { return b.net - a.net; });
    return { c: c, rows: rows };
  }

  /* ---------- rendering ---------- */

  function badgeClass(f) {
    return { salary: 'badge-salary', promo: 'badge-promo', lock: 'badge-lock', new: 'badge-new' }[f] || '';
  }
  function badgeText(f) {
    return { salary: 'salary route', promo: 'promo', lock: 'locked', new: 'new money' }[f] || f;
  }

  function renderTable(out) {
    var body = $('cmpBody');
    var html = '';
    out.rows.forEach(function (r, i) {
      var cls = [];
      if (i === 0 && !r.baseline) cls.push('top');
      if (r.baseline) cls.push('base');
      var badges = r.flags.map(function (f) {
        return '<span class="badge ' + badgeClass(f) + '">' + badgeText(f) + '</span>';
      }).join(' ');
      if (r.requiresSalary && !r.eligible) {
        badges += ' <span class="badge badge-in">salary needed</span>';
      }
      var feeCell = r.fee > 0
        ? '<td class="num neg">\u2212AED ' + round(r.fee).toLocaleString('en-US') + '</td>'
        : '<td class="num">—</td>';
      var bonusCell = r.bonus > 0
        ? '<td class="num">AED ' + round(r.bonus).toLocaleString('en-US') + '</td>'
        : '<td class="num">—</td>';
      html += '<tr' + (cls.length ? ' class="' + cls.join(' ') + '"' : '') + '>' +
        '<td>' + (i + 1) + '</td>' +
        '<td><div class="acct"><b>' + r.name + '</b><small>' + r.sub + '</small>' +
          (badges ? '<div class="badges">' + badges + '</div>' : '') +
          '<small class="m-detail">Interest ' + (r.interest > 0 ? fmt(r.interest) : 'AED 0') +
          (r.bonus > 0 ? ' · cashback ' + fmt(r.bonus) : '') +
          (r.fee > 0 ? ' · fee −' + fmt(r.fee) : '') +
          ' · yield ' + (out.c.deposit > 0 ? pct(r.interest / out.c.deposit) : '—') + '</small></div></td>' +
        '<td><span class="hl">' + r.headline + '</span>' +
          '<span class="rate-sub">' + r.rateNote + '</span></td>' +
        '<td class="num">' + (r.interest > 0 ? fmt(r.interest) : '—') + '</td>' +
        bonusCell + feeCell +
        '<td class="num net' + (r.net < 0 ? ' neg' : '') + '">' + fmt(r.net) + '</td>' +
        '<td class="num">' + (out.c.deposit > 0 ? pct(r.interest / out.c.deposit) : '—') + '</td>' +
        '</tr>';
    });
    body.innerHTML = html;
  }

  function renderChart(out) {
    var wrap = $('bars');
    var rows = out.rows.slice(0);
    var max = Math.max.apply(null, rows.map(function (r) { return Math.max(r.net, 0); }).concat([1]));
    var html = '';
    rows.forEach(function (r) {
      var w = Math.max(0, r.net) / max * 100;
      var fillCls = 'bar-fill' + (r.net <= 0 ? ' zero' : (r === rows[0] ? ' top' : ''));
      html += '<div class="bar-row">' +
        '<div class="bl">' + r.short + '<small>' + r.headline + '</small></div>' +
        '<div class="bar-track"><div class="' + fillCls + '" style="width:' + w.toFixed(1) + '%"></div></div>' +
        '<div class="bv' + (r.net < 0 ? ' neg' : '') + '">' + fmt(r.net) + '</div>' +
        '</div>';
    });
    wrap.innerHTML = html;
  }

  function leaks(c) {
    var list = [];

    if (c.deposit > 0 && c.deposit < 35000) {
      var wioInterest = c.deposit * 0.045;
      list.push({
        amount: 588,
        label: 'Wio Plus minimum-balance fee',
        text: 'AED 49 a month below a AED 35,000 average balance across Wio accounts — AED 588 a year' +
          (wioInterest > 0 ? ', against AED ' + round(wioInterest).toLocaleString('en-US') + ' of interest at 4.50%' : '') + '.',
        fix: 'Keep AED 35,000 across Wio accounts, or use an account with no minimum.'
      });
    }

    if (c.deposit > 0 && c.deposit < 50000) {
      var gap = c.deposit * (0.055 - 0.0001);
      list.push({
        amount: gap,
        label: 'ADCB Super Saver rate cliff',
        text: 'Below AED 50,000 the Super Saver pays 0.01%, so AED ' + round(c.deposit).toLocaleString('en-US') +
          ' earns AED ' + round(c.deposit * 0.0001).toLocaleString('en-US') + ' instead of AED ' +
          round(c.deposit * 0.055).toLocaleString('en-US') + ' at 5.50%.',
        fix: 'Cross AED 50,000, or use the 12-month fixed deposit, which starts at AED 5,000 and pays 5.25%.'
      });
    }

    if (c.deposit > 0 && c.deposit < 100000) {
      var rakGap = c.deposit * (((c.transfer && c.salary >= 10000 ? 0.0625 : 0.0525) * 3 + 0.0025 * 9) / 12 - 0.0025);
      list.push({
        amount: rakGap,
        label: 'RAKBANK welcome-rate threshold',
        text: 'Choose RAKBANK at AED ' + round(c.deposit).toLocaleString('en-US') +
          ' and the welcome rate never starts: the 6.25% needs a AED 100,000 monthly average balance, so the account pays 0.25% all year. ' +
          'The three months at 6.25% would have been worth about AED ' +
          round(c.deposit * ((c.transfer && c.salary >= 10000 ? 0.0625 : 0.0525) - 0.0025) * 3 / 12).toLocaleString('en-US') + '.',
        fix: 'Only worth the switch with AED 100,000 or more; below it a fixed deposit pays more.'
      });
    }

    if (c.deposit > 0 && !(c.transfer && c.salary >= 10000) && c.deposit < 50000) {
      list.push({
        amount: c.deposit * 0.05,
        label: 'Mashreq NEO PLUS Saver pays nothing',
        text: 'Without a AED 10,000 salary transfer, the Saver pays only from a AED 50,000 balance. Your AED ' +
          round(c.deposit).toLocaleString('en-US') + ' would earn nothing.',
        fix: 'Move the salary, keep AED 50,000 there, or leave this account out.'
      });
    }

    if (c.transfer && c.salary >= 15000 && c.spend < 5000) {
      list.push({
        amount: Math.min(c.deposit, 1000000) * 0.01,
        label: 'Wio 6% card-spend condition',
        text: 'The 6% needs AED 5,000 of card spend a month; at AED ' + round(c.spend).toLocaleString('en-US') +
          ' the same money pays 5%, about AED ' + round(Math.min(c.deposit, 1000000) * 0.01).toLocaleString('en-US') + ' less over the year.',
        fix: 'Move about AED ' + Math.max(0, 5000 - round(c.spend)).toLocaleString('en-US') +
          ' of monthly spending to the Wio card.'
      });
    }

    if (c.deposit > 500000) {
      list.push({
        amount: (c.deposit - 500000) * (c.transfer && c.salary >= 10000 ? 0.0625 : 0.05),
        label: 'Mashreq cap above AED 500,000',
        text: 'NEO PLUS Saver pays nothing on the AED ' + round(c.deposit - 500000).toLocaleString('en-US') +
          ' above AED 500,000; that money has to sit in a second account.',
        fix: 'Split the excess into ADCB\'s 5.25% fixed deposit or another capped account.'
      });
    }

    if (c.deposit > 0 && c.deposit < 3000) {
      list.push({
        amount: 315,
        label: 'Emirates NBD fall-below fee',
        text: 'AED 26.25 a month below a AED 3,000 average balance — AED 315 a year on a balance this small.',
        fix: 'Keep AED 3,000 there or choose a zero-balance account.'
      });
    }

    list.sort(function (a, b) { return b.amount - a.amount; });
    return list;
  }

  function renderLeaks(c) {
    var list = leaks(c);
    var topAmount = $('leakTopAmount');
    var topText = $('leakTopText');
    var topFix = $('leakTopFix');
    var all = $('leakAll');

    if (!list.length) {
      topAmount.textContent = 'AED 0';
      topText.textContent = 'None of the fee cliffs on this page bites at your numbers: no monthly fee, and no rate threshold is being missed.';
      topFix.textContent = 'The remaining choice is between rate, access and how much admin you want.';
      all.innerHTML = '';
      return;
    }

    var top = list[0];
    topAmount.textContent = fmt(top.amount);
    topText.textContent = top.label + ' — ' + top.text;
    topFix.textContent = 'What to do: ' + top.fix;

    var html = '';
    list.slice(1, 5).forEach(function (l) {
      html += '<div class="leak-item"><div><b>' + l.label + '</b><span>' + l.text + '</span></div>' +
        '<strong>' + fmt(l.amount) + '</strong></div>';
    });
    all.innerHTML = html;
  }

  function renderCombo(out) {
    var c = out.c;
    var rows = out.rows;
    var active = rows.filter(function (r) { return !r.baseline; });
    var eligible = active.filter(function (r) { return r.eligible; });

    var single = pickBest(eligible);
    if (single.net <= 0) single = rows.filter(function (r) { return r.baseline; })[0];

    var bestSplit = null;
    active.forEach(function (s) {
      if (!s.requiresSalary || !s.eligible || s.bonus <= 0) return;
      active.forEach(function (d) {
        if (d.id === s.id || !d.eligible || d.requiresSalary) return;
        var total = s.bonus + (d.net - d.bonus);
        if (!bestSplit || total > bestSplit.total) {
          bestSplit = { salary: s, deposit: d, total: total };
        }
      });
    });

    var base = rows.filter(function (r) { return r.baseline; })[0];

    $('singleName').textContent = single.name;
    $('singleValue').textContent = fmt(single.net);
    $('singleNote').textContent = 'Interest ' + fmt(single.interest) +
      (single.bonus ? ' + cashback ' + fmt(single.bonus) : '') +
      (single.fee ? ' − fees ' + fmt(single.fee) : '') + '. ' + single.rateNote + '.';

    var splitCard = $('splitCard'), singleCard = $('singleCard');
    if (splitCard && singleCard) {
      var splitWins = bestSplit && bestSplit.total > single.net + 0.5;
      splitCard.className = 'combo-card' + (splitWins ? ' accent' : '');
      singleCard.className = 'combo-card' + (!splitWins ? ' accent' : '');
    }

    if (bestSplit && bestSplit.total > 0) {
      $('splitName').textContent = 'Salary at ' + bestSplit.salary.bank + ', savings at ' + bestSplit.deposit.short;
      $('splitValue').textContent = fmt(bestSplit.total);
      $('splitNote').textContent = 'Salary route worth ' + fmt(bestSplit.salary.bonus) + ' in cashback; ' +
        fmt(c.deposit) + ' earning ' + fmt(bestSplit.deposit.net - bestSplit.deposit.bonus) + ' in ' +
        bestSplit.deposit.name + '. Assumes the salary conditions are met and you are happy running two accounts.';
    } else {
      $('splitName').textContent = 'No salary route available';
      $('splitValue').textContent = fmt(0);
      $('splitNote').textContent = 'Without a movable salary there is nothing to split; the single accounts are the whole choice.';
    }

    $('baseValue').textContent = fmt(0);

    var callout = $('comboCalloutText');
    var diff = bestSplit ? bestSplit.total - single.net : -1;
    if (!c.transfer) {
      callout.textContent = 'Your salary stays where it is, so the 6–6.25% salary plans are closed. ' +
        'The best account that does not need it is ' + single.name + ' at ' + fmt(single.net) +
        ', against ' + fmt(0) + ' for leaving the cash in a current account.';
    } else if (bestSplit && diff > 50) {
      callout.textContent = 'Splitting adds ' + fmt(diff) + ' over the best single account: ' +
        'put the salary where the cashback is worth most and the cash where the rate is highest. ' +
        'The gain is real but it depends on keeping two sets of conditions — a missed salary month or a balance dip costs more than the difference.';
    } else {
      callout.textContent = 'At these numbers one account is enough: ' + single.name + ' pays ' +
        fmt(single.net) + ', and no split beats it by enough to justify the admin.';
    }
  }

  function renderSummary(out) {
    var c = out.c;
    var rows = out.rows;
    var eligible = rows.filter(function (r) { return !r.baseline && r.eligible; });
    var best = pickBest(eligible);
    if (best.net <= 0) best = rows.filter(function (r) { return r.baseline; })[0];
    var worst = eligible.reduce(function (a, b) { return b.net < a.net ? b : a; }, eligible[0]);

    $('bestAmount').textContent = fmt(best.net);
    $('bestName').textContent = best.name + ' · ' + best.rateNote;
    $('bestInterest').textContent = fmt(best.interest);
    $('bestBonus').textContent = best.bonus > 0 ? fmt(best.bonus) : '—';
    $('bestFee').textContent = best.fee > 0 ? '−' + fmt(best.fee) : '—';
    $('bestRate').textContent = c.deposit > 0 ? pct(best.interest / c.deposit) : '—';
    $('bestNote').textContent = best.note;

    $('msDeposit').textContent = fmt(c.deposit);
    $('msTransfer').textContent = c.transfer ? 'Yes' : 'No';
    $('msWorst').textContent = fmt(worst.net);

    var strip = $('verdictStrip');
    strip.hidden = false;
    strip.className = 'verdict-strip';
    var noSalary = eligible.filter(function (r) { return !r.requiresSalary; });
    var bestNoSalary = pickBest(noSalary);

    if (c.transfer && best.requiresSalary && bestNoSalary && best.net - bestNoSalary.net > 50) {
      strip.innerHTML = 'The salary is worth <strong>' + fmt(best.net - bestNoSalary.net) +
        '</strong> more here than in the best account that does not need it (' + bestNoSalary.short + ', ' +
        fmt(bestNoSalary.net) + ').';
    } else if (!c.transfer) {
      strip.className = 'verdict-strip ok';
      strip.innerHTML = 'With your salary staying put, the best route is <strong>' + best.name + '</strong> at ' +
        fmt(best.net) + '. Switch the salary answer above to “Yes” to see what each salary plan would pay.';
    } else {
      strip.innerHTML = 'Best net after interest, cashback and fees: <strong>' + fmt(best.net) +
        '</strong> in ' + best.name + '.';
    }
  }

  function render() {
    var c = readState();
    var out = compute(c);
    renderSummary(out);
    renderTable(out);
    renderChart(out);
    renderLeaks(c);
    renderCombo(out);
    window.BY = { compute: compute, state: c, rows: out.rows, leaks: leaks };
  }

  function loadPreset(btn) {
    $('salary').value = btn.getAttribute('data-salary');
    $('deposit').value = btn.getAttribute('data-deposit');
    $('spend').value = btn.getAttribute('data-spend');
    var tr = btn.getAttribute('data-transfer');
    if (tr) $('transfer').value = tr;
    render();
  }

  function init() {
    ['salary', 'deposit', 'spend'].forEach(function (id) {
      $(id).addEventListener('input', render);
      $(id).addEventListener('change', render);
    });
    $('transfer').addEventListener('change', render);
    Array.prototype.forEach.call(document.querySelectorAll('.preset'), function (b) {
      b.addEventListener('click', function () { loadPreset(b); });
    });

    var tk = $('btnToolkit');
    if (tk) {
      tk.addEventListener('click', function () {
        var url = tk.getAttribute('data-checkout');
        if (url) { window.open(url, '_blank', 'noopener'); return; }
        var n = $('toolkitNote');
        if (n) n.textContent = 'If no tab opened, the checkout is at uaedesk.gumroad.com/l/uae-expat-toolkit \u2014 $19, instant download.';
      });
    }
    render();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
