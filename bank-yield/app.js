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
    return (r < 0 ? '\\u2212AED ' : 'AED ') + Math.abs(r).toLocaleString('en-US');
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
      name: 'Wio Personal — 급여 플랜',
      bank: 'Wio Bank',
      short: 'Wio Salary',
      sub: '1개월 고정 저축공간',
      headline: '6% 급여 플랜',
      requiresSalary: true,
      flags: ['salary', 'lock'],
      compute: function (c) {
        var eligible = c.transfer && c.salary >= 15000;
        if (!eligible) {
          return {
            interest: 0, bonus: 0, fee: 0, eligible: false, rate: 0,
            rateNote: '월급 AED 15,000 이상 필요',
            note: c.transfer
              ? '월급이 Wio Salary 기준 AED 15,000 미만이라 Plus 플랜이 3.75~4.50%를 줍니다.'
              : '월급이 다른 곳으로 들어가 닫혀 있습니다. Plus 플랜은 3.75~4.50%.'
          };
        }
        var rate = c.spend >= 5000 ? 0.06 : 0.05;
        var interest = Math.min(c.deposit, 1000000) * rate +
          Math.max(c.deposit - 1000000, 0) * 0.04;
        return {
          interest: interest, bonus: 0, fee: 0, eligible: true, rate: rate,
          rateNote: c.spend >= 5000
            ? '첫 AED 100만까지 6%, 매달 재예치'
            : '5% — 카드 사용 AED 5,000 미만',
          note: c.spend >= 5000
            ? '6%는 1개월 단위로 고정한 돈에 적용되어 매달 굴려야 하고, AED 100만 초과분은 4%입니다.'
            : '카드 사용이 6% 요건인 AED 5,000 미만이라 같은 공간이 5%입니다. 사용액 ' +
              Math.max(0, 5000 - c.spend).toLocaleString('en-US') + '을 카드로 옮기면 6%가 돌아옵니다.'
        };
      }
    },
    {
      id: 'wio-plus',
      name: 'Wio Personal — Plus 플랜',
      bank: 'Wio Bank',
      short: 'Wio Plus',
      sub: '12개월 고정 저축공간',
      headline: '4.50% 12-month',
      flags: ['lock'],
      compute: function (c) {
        var interest = c.deposit * 0.045;
        var fee = c.deposit >= 35000 ? 0 : 588;
        return {
          interest: interest, bonus: 0, fee: fee, eligible: true, rate: 0.045,
          rateNote: '12개월 4.50% · 1~3개월 3.75%',
          note: fee
            ? 'Wio 계좌 평균잔액 AED 35,000 아래면 월 AED 49 — 연 AED 588로, 이 예금이 버는 이자의 ' +
              (interest > 0 ? pct(fee / interest) + '입니다' : '이자보다 많습니다') + '.'
            : '이 잔액이면 월 수수료가 없습니다. 12개월 요율은 돈을 1년 묶습니다.'
        };
      }
    },
    {
      id: 'mashreq',
      name: 'Mashreq NEO PLUS Saver',
      bank: 'Mashreq',
      short: 'Mashreq NEO',
      sub: '급여 있으면 6.25%, AED 500,000까지',
      headline: '급여 있으면 6.25%',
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
          note = '첫 AED 500,000에만 지급하고 초과분은 아무것도 주지 않습니다. 체크카드 거래 월 2회 무료, 세 번째에 그 달 이자를 잃습니다.';
        } else if (c.deposit >= 50000) {
          note = '월급 AED 10,000이 없어 요율은 5%이고, 그것도 잔액이 AED 50,000 이상이라서입니다.';
        } else {
          note = 'Mashreq에 월급이 없고 잔액도 AED 50,000 미만이라 Saver는 아무것도 주지 않습니다.';
        }
        return {
          interest: interest, bonus: bonus, fee: 0, eligible: !!(hasSalary || c.deposit >= 50000),
          rate: rate,
          rateNote: hasSalary ? '첫 AED 500,000에 6.25%' : (rate ? '잔액 AED 50,000 이상이면 5%' : '두 기준 모두 미달이면 0%'),
          note: note
        };
      }
    },
    {
      id: 'adib',
      name: 'ADIB Ghina 급여 계좌',
      bank: 'ADIB',
      short: 'ADIB Ghina',
      sub: '급여 이체 시 기대수익률 5.55%',
      headline: '5.55% expected',
      requiresSalary: true,
      flags: ['salary'],
      compute: function (c) {
        if (!c.transfer || c.salary < 5000) {
          return {
            interest: 0, bonus: 0, fee: 0, eligible: false, rate: 0,
            rateNote: '급여 이체 필요',
            note: '5.55%는 월급이 이 계좌로 들어올 때만 지급됩니다.'
          };
        }
        return {
          interest: c.deposit * 0.0555, bonus: 0, fee: 0, eligible: true, rate: 0.0555,
          rateNote: '기대수익률 5.55%, 월 지급',
          note: '보장이 아닌 기대수익률이고 은행이 월 요율을 선언합니다. 급여가 들어오는 동안은 최소잔액이 없습니다.'
        };
      }
    },
    {
      id: 'rakbank',
      name: 'RAKBANK 급여 이체 계좌',
      bank: 'RAKBANK',
      short: 'RAKBANK',
      sub: '3개월 웰컴 6.25%',
      headline: '3개월 6.25%',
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
            ? pct1(promoRate) + ' 3개월, 이후 0.25%'
            : '0.25% — AED 100,000 기준 미달',
          note: c.deposit >= 100000
            ? '웰컴 요율은 3개월 연속 월평균잔액 AED 100,000이 필요하고 나머지 9개월은 0.25%로 떨어집니다. 6.75%는 은행에 AED 250,000을 추가 투자해야 합니다.'
            : '6.25% 웰컴 요율은 월평균잔액 AED 100,000이 필요하고, 그 아래면 1년 내내 0.25%입니다.'
        };
      }
    },
    {
      id: 'fab',
      name: 'FAB iSave 계좌',
      bank: 'FAB',
      short: 'FAB iSave',
      sub: '상설 2.465% + 신규자금 캠페인 5.60%',
      headline: '캠페인 5.60% → 2.465%',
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
          rateNote: '상설 2.47% · 5.60%는 22일 남음',
          note: bonus
            ? '5.60%는 2026년 12월 31일 종료되는 신규자금 캠페인이고 8월 31일 이후 FAB에 새로 들어온 돈이 대상입니다. 캐시백은 FAB 급여 이체 신규 고객이 매달 월급의 20%를 FAB에 저축하거나 새 FAB 카드로 써야 합니다.'
            : '5.60%는 2026년 12월 31일 종료 캠페인이고, AED 500,000 아래 상설 요율은 2.465%입니다. 월급 AED 5,000 이상이면 FAB의 20% 캐시백이 붙습니다.'
        };
      }
    },
    {
      id: 'enbd',
      name: 'Emirates NBD Plus Saver',
      bank: 'Emirates NBD',
      short: 'Emirates NBD',
      sub: '구간 1.00~3.50% + 신규자금 2%',
      headline: '구간 1.00~3.50%',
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
          rateNote: '잔액별 구간 + 12월 31일까지 신규자금 2%',
          note: fee
            ? '평균잔액 AED 3,000 아래면 월 AED 26.25. 2% 보너스는 Emirates NBD 그룹에 새로 들어온 돈이 대상이고 12월 31일 종료됩니다.'
            : '2% 보너스는 2026년 12월 31일까지 그룹 신규자금에 적용되고, 그 뒤에는 상설 구간 요율만 남습니다.'
        };
      }
    },
    {
      id: 'adcb-ss',
      name: 'ADCB Super Saver',
      bank: 'ADCB',
      short: 'ADCB Super Saver',
      sub: '2.25% + 신규자금 3.25% 보너스',
      headline: '신규자금 5.50%',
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
          rateNote: bonusRate ? 'AED 50,000 이상 신규자금에 5.50%' : 'AED 50,000 아래 0.01%',
          note: fee
            ? '관계 기준 아래면 ADCB가 월 AED 25를 받습니다. 5.50%는 AED 50,000과 은행 신규자금이 필요합니다.'
            : (c.deposit >= 50000
              ? '3.25% 보너스는 2026년 3월 기준 대비 ADCB 신규자금에 적용되고, 다른 ADCB 계좌에서 옮긴 돈은 해당되지 않습니다.'
              : 'AED 50,000 아래면 Super Saver는 0.01%이고 보너스는 아예 적용되지 않습니다.')
        };
      }
    },
    {
      id: 'adcb-mds',
      name: 'ADCB Millionaire Destiny 저축',
      bank: 'ADCB',
      short: 'ADCB Destiny',
      sub: '추첨 저축계좌',
      headline: '0.01% + 추첨',
      flags: [],
      compute: function (c) {
        var interest = c.deposit * 0.0001;
        var fee = c.deposit >= 3000 ? 0 : 300;
        return {
          interest: interest, bonus: 0, fee: fee, eligible: true, rate: 0.0001,
          rateNote: '선언 0.01%, 분기 지급',
          note: '추첨 계좌입니다. 평균잔액 AED 5,000이면 매월 추첨 응모권이 생길 뿐 수익률은 아닙니다. 추첨은 수익이 아니라 기회라 여기서는 계산하지 않습니다' +
            (fee ? '. AED 3,000 아래면 월 AED 25가 붙습니다.' : '.')
        };
      }
    },
    {
      id: 'adcb-fd',
      name: 'ADCB 12개월 정기예금',
      bank: 'ADCB',
      short: 'ADCB 12-mo FD',
      sub: 'AED 5,000부터 5.25% 고정',
      headline: '5.25% fixed',
      flags: ['lock'],
      compute: function (c) {
        var interest = c.deposit >= 5000 ? c.deposit * 0.0525 : 0;
        return {
          interest: interest, bonus: 0, fee: 0, eligible: c.deposit >= 5000,
          rate: c.deposit > 0 ? interest / c.deposit : 0,
          rateNote: c.deposit >= 5000 ? '12개월 5.25% 고정' : 'AED 5,000 minimum',
          note: c.deposit >= 5000
            ? '급여 조건도 수수료도 없습니다. 돈은 12개월 묶이고, 중도 해지하면 연 1% 낮게, 30일 안에는 아무것도 받지 못합니다.'
            : '최소 개설 금액은 AED 5,000입니다.'
        };
      }
    },
    {
      id: 'current',
      name: '입출금 계좌, 이자 없음',
      bank: '—',
      short: '입출금 계좌',
      sub: '지금 이미 있는 기준선',
      headline: '0%',
      flags: [],
      baseline: true,
      compute: function () {
        return {
          interest: 0, bonus: 0, fee: 0, eligible: true, rate: 0,
          rateNote: '0%',
          note: '이자도 보상도 없습니다. 권유가 아니라 비교 기준선입니다.'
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
    return { salary: '급여 경로', promo: 'promo', lock: 'locked', new: '신규 자금' }[f] || f;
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
        badges += ' <span class="badge badge-in">급여 필요</span>';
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
          '<small class="m-detail">이자 ' + (r.interest > 0 ? fmt(r.interest) : 'AED 0') +
          (r.bonus > 0 ? ' · 캐시백 ' + fmt(r.bonus) : '') +
          (r.fee > 0 ? ' · 수수료 −' + fmt(r.fee) : '') +
          ' · 수익률 ' + (out.c.deposit > 0 ? pct(r.interest / out.c.deposit) : '—') + '</small></div></td>' +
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
