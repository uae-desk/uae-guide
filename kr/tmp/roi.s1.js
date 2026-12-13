
(function(){
  "use strict";
  var $ = function(id){ return document.getElementById(id); };
  var GOLDEN = 2000000, VAT = 1.05, SERVICE_INFLATION = 0.03;

  var FEE = {
    dubai:     { transferPct: 4.0, adminFixed: 580, trusteeHigh: 4200, trusteeLow: 2100, trustThreshold: 500000, mortRegPct: 0.25, mortRegFixed: 290, mortRegVat: false, agencyCap: Infinity },
    abudhabi:  { transferPct: 2.0, eService: 875, mortRegPct: 0.10, mortRegFixed: 450, mortRegVat: true, agencyCap: 500000 }
  };

  var state = { emirate: "dubai", mortgage: false };
  var lastRows = [];

  function num(id){ var el = $(id); if(!el) return 0; var v = parseFloat(String(el.value).replace(/,/g,"")); return isFinite(v) ? v : 0; }
  function setVal(id, v){ var el = $(id); if(el) el.value = v; }
  function fmt(n){ return Math.round(n).toLocaleString("en-US"); }
  function aed(n){ return n < 0 ? "−AED " + fmt(Math.abs(n)) : "AED " + fmt(n); }
  function shortAed(n){
    var s = n < 0 ? "-" : "";
    var a = Math.abs(n);
    if (a >= 1e6) return s + (a/1e6).toFixed(a >= 1e7 ? 0 : 1) + "M";
    if (a >= 1e3) return s + Math.round(a/1e3) + "k";
    return s + Math.round(a);
  }
  function pct(n){ return n.toFixed(2) + "%"; }
  function clamp(v, lo, hi){ return Math.min(hi, Math.max(lo, v)); }

  function monthlyPayment(loan, annualPct, years){
    if (loan <= 0 || years <= 0) return 0;
    var r = annualPct / 100 / 12, n = years * 12;
    if (r === 0) return loan / n;
    var f = Math.pow(1 + r, -n);
    return loan * r / (1 - f);
  }
  function balanceAfter(loan, annualPct, years, afterYears){
    if (loan <= 0) return 0;
    if (afterYears >= years) return 0;
    var r = annualPct / 100 / 12, n = years * 12, m = afterYears * 12;
    if (r === 0) return loan * (1 - m/n);
    return loan * (Math.pow(1 + r, n) - Math.pow(1 + r, m)) / (Math.pow(1 + r, n) - 1);
  }

  function compute(){
    var E = state.emirate;
    var f = FEE[E];
    var P = Math.max(0, num("price"));
    var S = Math.max(0, num("size"));
    var R = Math.max(0, num("rent"));
    var c = Math.max(0, num("sc"));
    var vac = clamp(num("vac"), 0, 365);
    var m = clamp(num("mgmt"), 0, 100) / 100;
    var k = clamp(num("maint"), 0, 100) / 100;
    var other = Math.max(0, num("other"));
    var feeShare = num("feeShare") / 100 || 1;
    var agencyPct = Math.max(0, num("agency")) / 100;
    var own = clamp(num("own"), 1, 100) / 100;
    var ltv = state.mortgage ? clamp(num("ltv"), 0, 85) / 100 : 0;
    var rate = Math.max(0, num("rate"));
    var term = Math.max(1, Math.round(num("term")));
    var arrPct = Math.max(0, num("arr")) / 100;
    var valFee = Math.max(0, num("valfee"));
    var rentG = num("rentg") / 100, priceG = num("priceg") / 100;

    var loan = P * ltv;

    // ---- acquisition ----
    var transfer = P * (f.transferPct / 100) * feeShare;
    var fixed;
    if (E === "dubai") {
      fixed = f.adminFixed + (P >= f.trustThreshold ? f.trusteeHigh : f.trusteeLow);
    } else {
      fixed = f.eService;
    }
    var agencyBase = Math.min(P * agencyPct, f.agencyCap);
    var agency = agencyBase * VAT;
    var mortFees = 0;
    if (loan > 0) {
      mortFees += loan * arrPct + valFee;
      var reg = loan * (f.mortRegPct / 100) + f.mortRegFixed;
      if (f.mortRegVat) reg *= VAT;
      mortFees += reg;
    }
    var acq = transfer + fixed + agency + mortFees;

    // ---- year 1 operations ----
    var collected = R * (1 - vac / 365);
    var service = c * S;
    var mgmtFee = collected * m;
    var maintFee = collected * k;
    var noi = collected - service - mgmtFee - maintFee - other;

    var grossYield = P > 0 ? R / P * 100 : 0;
    var netYield = P > 0 ? noi / P * 100 : 0;
    var yieldCapital = (P + acq) > 0 ? noi / (P + acq) * 100 : 0;
    var payMonthly = monthlyPayment(loan, rate, term);
    var debtYear = payMonthly * 12;
    var cashFlow = noi - debtYear;
    var cashInvested = P - loan + acq;
    var coc = cashInvested > 0 ? cashFlow / cashInvested * 100 : 0;
    var dscr = debtYear > 0 ? noi / debtYear : null;

    // ---- golden visa ----
    var gvValue = P * own;
    var gvEquity = (P - loan) * own;
    var needsPaid = loan > 0;
    var gvOk = gvValue >= GOLDEN && (!needsPaid || gvEquity >= GOLDEN);
    var gapValue = Math.max(0, GOLDEN - gvValue);
    var gapPaid = needsPaid ? Math.max(0, GOLDEN - gvEquity) : 0;

    // ---- projection ----
    var rows = [], cum = 0;
    for (var y = 1; y <= 10; y++) {
      var rentY = R * Math.pow(1 + rentG, y - 1);
      var collectedY = rentY * (1 - vac / 365);
      var serviceY = service * Math.pow(1 + SERVICE_INFLATION, y - 1);
      var otherY = other * Math.pow(1 + SERVICE_INFLATION, y - 1);
      var noiY = collectedY - serviceY - collectedY * m - collectedY * k - otherY;
      var debtY = (loan > 0 && y <= term) ? debtYear : 0;
      var cfY = noiY - debtY;
      cum += cfY;
      var bal = loan > 0 ? balanceAfter(loan, rate, term, y === term ? term : y) : 0;
      var valueY = P * Math.pow(1 + priceG, y);
      rows.push({ y: y, noi: noiY, debt: debtY, cf: cfY, cum: cum, value: valueY, balance: bal, equity: valueY - bal });
    }

    return {
      E: E, P: P, S: S, R: R, c: c, vac: vac, m: m, k: k, other: other,
      feeShare: feeShare, agencyPct: agencyPct, own: own,
      loan: loan, ltv: ltv, rate: rate, term: term, arrPct: arrPct, valFee: valFee,
      transfer: transfer, fixed: fixed, agency: agency, mortFees: mortFees, acq: acq,
      collected: collected, service: service, mgmtFee: mgmtFee, maintFee: maintFee, noi: noi,
      grossYield: grossYield, netYield: netYield, yieldCapital: yieldCapital,
      payMonthly: payMonthly, debtYear: debtYear, cashFlow: cashFlow, cashInvested: cashInvested,
      coc: coc, dscr: dscr, gvValue: gvValue, gvEquity: gvEquity, needsPaid: needsPaid,
      gvOk: gvOk, gapValue: gapValue, gapPaid: gapPaid, rows: rows,
      rentG: rentG, priceG: priceG
    };
  }

  function render(){
    var d = compute();
    lastRows = d.rows;
    var mortgage = d.loan > 0;

    // headline tiles
    $("outNet").textContent = pct(d.netYield);
    $("outGross").textContent = pct(d.grossYield);
    var dragPts = d.grossYield - d.netYield;
    $("outDrag").textContent = dragPts > 0 ? dragPts.toFixed(2) + " pts" : "nothing";    $("netTile").classList.toggle("neg", d.netYield < 0);

    $("outCoc").textContent = d.cashInvested > 0 ? pct(d.coc) : "—";
    $("outCoc").className = "v " + (d.coc < 0 ? "bad" : d.coc > 0 ? "" : "neutral");
    $("cocNote").textContent = mortgage ? "On " + aed(d.cashInvested) + " (투입현금 기준)" : "현금 구매 · 총투입자본 기준";

    $("outMonthly").textContent = aed(d.cashFlow / 12);
    $("outMonthly").className = "v " + (d.cashFlow < 0 ? "bad" : "");
    $("monthlyNote").textContent = mortgage ? "상환 후 " + aed(d.payMonthly) + " 대출 상환액" : "No mortgage";

    $("outCash").textContent = aed(d.cashInvested);
    $("cashNote").textContent = mortgage ? "계약금 " + aed(d.P - d.loan) + " + 비용" : "가격 + 비용";

    $("outNoi").textContent = aed(d.noi);
    $("outNoi").className = "v " + (d.noi < 0 ? "bad" : "");
    if (mortgage) {
      $("outDscr").textContent = "DSCR " + d.dscr.toFixed(2) + (d.dscr < 1 ? " · 임대료가 대출을 덮지 못함" : "");
    } else {
      var costShare2 = d.collected > 0 ? (d.collected - d.noi - d.other) / d.collected * 100 : 0;
      $("outDscr").textContent = d.collected > 0 ? "비용이 임대료의 " + costShare2.toFixed(1) + "%를 가져감" : "임대료가 입력되지 않음";
    }

    $("modeNote").textContent = mortgage ? Math.round(d.ltv * 100) + "% LTV · " + d.rate + "% · " + d.term + " yrs" : "현금 구매";

    // acquisition table
    var ar = [];
    var transferRate = (d.E === "dubai" ? 4 : 2) * d.feeShare;
    var label = (d.E === "dubai" ? "DLD 이전세 " : "DARI 등록 ") + (Math.round(transferRate * 100) / 100) + "%";
    ar.push(row(label, aed(d.transfer), d.feeShare < 1 ? "계약서상 절반 분담" : "전액 부담, 시장 관행"));
    ar.push(row(d.E === "dubai" ? "트러스티 + 등기·행정" : "DARI e-service", aed(d.fixed), d.E === "dubai" ? "AED 50만 초과 시 AED 4,200" : "매매 등록 전자서비스"));
    ar.push(row("중개 " + (Math.round(d.agencyPct * 1000) / 10) + "% + 부가세", aed(d.agency), d.E === "abudhabi" ? "상한 2%, 최대 AED 50만" : "2% + 부가세 5%"));
    if (d.loan > 0) {
      ar.push(row("저당 등록", aed(d.mortFees - (d.loan * d.arrPct + d.valFee)), d.E === "dubai" ? "0.25% + AED 290" : "0.1% + AED 450 + 부가세"));
      ar.push(row("은행 취급 + 감정", aed(d.loan * d.arrPct + d.valFee), d.arrPct * 100 + "% (대출액) + " + aed(d.valFee)));
    }
    ar.push(row("총 취득 비용", aed(d.acq), d.P > 0 ? (d.acq / d.P * 100).toFixed(2) + "% of price" : "—", true));
    $("acqRows").innerHTML = ar.join("");

    // operations table
    var op = [];
    op.push(row("수취 임대료", aed(d.collected), Math.round(d.vac) + " 공실 일수"));
    op.push(row("서비스차지", "−" + aed(d.service), aed(d.c) + "/sqft × " + fmt(d.S) + " sqft"));
    op.push(row("Management", "−" + aed(d.mgmtFee), Math.round(d.m * 100) + "% of rent"));
    op.push(row("유지·보험", "−" + aed(d.maintFee), Math.round(d.k * 100) + "% of rent"));
    if (d.other > 0) op.push(row("기타 소유주 비용", "−" + aed(d.other), "as entered"));
    op.push(row("순영업소득", aed(d.noi), "대출 상환 전", true));
    $("opRows").innerHTML = op.join("");

    // quick checks
    var targetYield = 0.05;
    var factor = (1 - d.vac / 365) * (1 - d.m - d.k);
    var rentFor5 = factor > 0 ? (targetYield * d.P + d.service + d.other) / factor : 0;
    var priceFor5 = d.noi > 0 ? d.noi / targetYield : 0;
    var costShare = d.collected > 0 ? (d.collected - d.noi - d.other) / d.collected * 100 : 0;
    var qr = [];
    if (rentFor5 > 0) qr.push(row("순수익률 5.00%가 되는 임대료", aed(rentFor5), rentFor5 > d.R ? aed(rentFor5 - d.R) + " 현재 임대료보다 높음" : aed(d.R - rentFor5) + " 현재 임대료보다 낮음"));
    if (priceFor5 > 0) qr.push(row("이 임대료로 5.00%가 되는 가격", aed(priceFor5), priceFor5 < d.P ? aed(d.P - priceFor5) + " 내 가격보다 낮음" : aed(priceFor5 - d.P) + " 내 가격보다 높음"));
    if (mortgage) {
      var up = monthlyPayment(d.loan, d.rate + 1, d.term) - d.payMonthly;
      qr.push(row("금리가 1%포인트 오르면", "+" + aed(up) + " / mo", "상환액은 " + aed(d.payMonthly + up)));
    } else {
      qr.push(row("임대료 대비 비용 비중", costShare.toFixed(1) + "%", "서비스차지, 관리, 유지"));
    }
    $("quickRows").innerHTML = qr.join("");

    // golden visa
    var card = $("gvCard");
    card.classList.toggle("miss", !d.gvOk);
    $("gvStatus").textContent = d.gvOk ? "골든비자 기준 충족" : "기준 미달";
    $("gvValue").textContent = aed(d.gvValue);
    var barPct = Math.min(100, d.gvValue / GOLDEN * 100);
    $("gvBar").style.width = barPct + "%";
    if (d.gvOk) {
      $("gvHeadline").textContent = "자격 충족 — 부동산 가액 " + aed(d.gvValue) + " of property value";
      $("gvBody").textContent = d.needsPaid
        ? "납입 자기자본 " + aed(d.gvEquity) + "도 AED 200만 납입 판정을 통과합니다. 등기부, 감정서, 은행 확인서, 의료보험은 여전히 필요합니다."
        : "대출이 없어 가액 그대로 인정됩니다. 등기부와 감정서가 핵심 서류이고, 본인과 가족의 의료보험이 필요합니다.";
    } else {
      $("gvHeadline").textContent = "아직 자격 미달 — " + aed(d.gapValue > 0 ? d.gapValue : d.gapPaid) + " short";
      $("gvBody").textContent = d.gapValue > 0
        ? "인정 지분은 " + aed(d.gvValue) + "입니다. " + aed(d.gapValue) + " 부동산 가액이 더 필요합니다. 두 번째 유닛도 인정되지만 등기된 본인 지분만 셉니다."
        : "가액은 AED 200만을 넘지만 납입 자기자본이 " + aed(d.gvEquity) + "입니다. 두바이 DLD는 AED 200만 납입 은행 확인서를, 아부다비는 자기자본 AED 200만을 요구하므로 " + aed(d.gapPaid) + " 자기자본이 더 필요합니다. 대출을 갚거나 계약금을 늘리세요.";
    }
    $("gvFine").textContent = d.needsPaid
      ? "참고: DLD/ADDED가 접수 시 등기부·감정서·은행 확인서를 확인합니다."
      : "참고: 접수 당국이 등기부와 감정서를 확인합니다.";

    // chart + stats
    drawChart(d.rows);
    var r5 = d.rows[4], r10 = d.rows[9];
    $("cum5").textContent = aed(r5.cum);
    $("cum10").textContent = aed(r10.cum);
    $("cum5").className = "v " + (r5.cum < 0 ? "bad" : "");
    $("cum10").className = "v " + (r10.cum < 0 ? "bad" : "");
    var profit10 = r10.cum + (r10.value - d.P);
    $("total10").textContent = aed(profit10);
    $("total10").className = "v " + (profit10 < 0 ? "bad" : "");
    $("total10m").textContent = "현금흐름 " + shortAed(r10.cum) + " + 가치 " + shortAed(r10.value - d.P);
    $("roic").textContent = d.cashInvested > 0 ? (profit10 / d.cashInvested * 100).toFixed(1) + "%" : "—";
    $("roic").className = "v " + (profit10 < 0 ? "bad" : "");

    // year table
    var tb = $("yearTable").getElementsByTagName("tbody")[0];
    tb.innerHTML = d.rows.map(function(r){
      return "<tr><td>Year " + r.y + "</td><td class='n'>" + aed(r.noi) + "</td><td class='n'>" + aed(r.debt) +
        "</td><td class='n " + (r.cf < 0 ? "bad" : "") + "'>" + aed(r.cf) + "</td><td class='n'>" + aed(r.cum) +
        "</td><td class='n'>" + aed(r.value) + "</td></tr>";
    }).join("");

    syncURL(d);
  }

  function row(k, v, sub, total){
    return "<tr" + (total ? " class='total'" : "") + "><td>" + k + (sub ? "<span class='sub'>" + sub + "</span>" : "") + "</td><td>" + v + "</td></tr>";
  }

  function drawChart(rows){
    var box = $("chartBox");
    var W = Math.max(300, Math.round(box.getBoundingClientRect().width || 760));
    var narrow = W < 520;
    var H = narrow ? 292 : 348, padL = narrow ? 48 : 62, padR = narrow ? 10 : 16;
    var top = { y0: narrow ? 28 : 34, y1: narrow ? 138 : 168 }, bot = { y0: narrow ? 178 : 214, y1: narrow ? 258 : 310 };
    var n = rows.length;
    var cfs = rows.map(function(r){ return r.cf; });
    var cums = rows.map(function(r){ return r.cum; });
    var cumMax = Math.max.apply(null, [0].concat(cums)), cumMin = Math.min.apply(null, [0].concat(cums));
    var cfMax = Math.max.apply(null, [0].concat(cfs)), cfMin = Math.min.apply(null, [0].concat(cfs));
    if (cumMax === cumMin) { cumMax += 1000; cumMin -= 1000; }
    if (cfMax === 0 && cfMin === 0) { cfMax = 1000; }
    var xOf = function(i){ return padL + (i + 0.5) * (W - padL - padR) / n; };
    var yT = function(v){ return top.y1 - (v - cumMin) / (cumMax - cumMin) * (top.y1 - top.y0); };
    var yB = function(v){ return bot.y1 - (v - cfMin) / (cfMax - cfMin) * (bot.y1 - bot.y0); };
    var s = [];
    s.push('<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="10년 누적 순현금흐름 선과, 대출 상환 후 연 현금흐름 막대">');
    s.push('<defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f5c26b" stop-opacity=".28"/><stop offset="1" stop-color="#f5c26b" stop-opacity="0"/></linearGradient></defs>');

    /* ---- top pane: cumulative ---- */
    s.push('<text x="' + padL + '" y="18" fill="#71879a" font-size="10.5" font-weight="700" letter-spacing="1.2" font-family="ui-monospace,monospace">누적 순현금흐름</text>');
    [cumMax, (cumMax + cumMin) / 2, cumMin].forEach(function(val, idx){
      var y = yT(val);
      s.push('<line x1="' + padL + '" y1="' + y.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + y.toFixed(1) + '" stroke="#1c2a36" stroke-width="1"/>');
      s.push('<text x="' + (padL - 8) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="end" fill="#71879a" font-size="10.5" font-family="ui-monospace,monospace">' + shortAed(val) + '</text>');
    });
    var zeroT = yT(0);
    var area = 'M ' + xOf(0).toFixed(1) + ' ' + zeroT.toFixed(1);
    rows.forEach(function(r, i){ area += ' L ' + xOf(i).toFixed(1) + ' ' + yT(r.cum).toFixed(1); });
    area += ' L ' + xOf(n - 1).toFixed(1) + ' ' + zeroT.toFixed(1) + ' Z';
    s.push('<path d="' + area + '" fill="url(#cg)"/>');
    s.push('<line x1="' + padL + '" y1="' + zeroT.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + zeroT.toFixed(1) + '" stroke="#33475a" stroke-width="1"/>');
    var pts = rows.map(function(r, i){ return xOf(i).toFixed(1) + ',' + yT(r.cum).toFixed(1); }).join(' ');
    s.push('<polyline points="' + pts + '" fill="none" stroke="#f5c26b" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>');
    rows.forEach(function(r, i){
      s.push('<circle cx="' + xOf(i).toFixed(1) + '" cy="' + yT(r.cum).toFixed(1) + '" r="3" fill="#080d12" stroke="#f5c26b" stroke-width="1.8"><title>연도 ' + r.y + ' cumulative: ' + aed(r.cum) + '</title></circle>');
    });
    s.push('<text x="' + (xOf(n - 1) - 4).toFixed(1) + '" y="' + (yT(rows[n - 1].cum) - 10).toFixed(1) + '" text-anchor="end" fill="#f5c26b" font-size="11.5" font-family="ui-monospace,monospace"></text>');

    /* ---- bottom pane: annual bars ---- */
    s.push('" fill="#71879a" font-size="10.5" font-weight="700" letter-spacing="1.2" font-family="ui-monospace,monospace">대출 상환 후 연 현금흐름</text>' + padL + '" y="' + (bot.y0 - 10) + '" fill="#71879a" font-size="10.5" font-weight="700" letter-spacing="1.2" font-family="ui-monospace,monospace">ANNUAL CASH FLOW AFTER MORTGAGE</text>');
    [cfMax, 0, cfMin].forEach(function(val){
      var y = yB(val);
      s.push('<text x="' + (padL - 8) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="end" fill="#71879a" font-size="10.5" font-family="ui-monospace,monospace">' + shortAed(val) + '</text>');
    });
    var zeroB = yB(0);
    s.push('<line x1="' + padL + '" y1="' + zeroB.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + zeroB.toFixed(1) + '" stroke="#33475a" stroke-width="1"/>');
    var bw = Math.min(26, (W - padL - padR) / n * 0.5);
    rows.forEach(function(r, i){
      var x = xOf(i) - bw / 2;
      var yTop = yB(Math.max(0, r.cf));
      var hBar = Math.max(1.5, Math.abs(yB(r.cf) - zeroB));
      var col = r.cf >= 0 ? "#2dd4bf" : "#f87171";
      s.push('<rect x="' + x.toFixed(1) + '" y="' + yTop.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + hBar.toFixed(1) + '" rx="2" fill="' + col + '" opacity="0.5"><title>연도 ' + r.y + ': ' + aed(r.cf) + '</title></rect>');
      s.push('<text x="' + xOf(i).toFixed(1) + '" y="' + (H - 10) + '" text-anchor="middle" fill="#71879a" font-size="10.5" font-family="ui-monospace,monospace">' + r.y + '</text>');
    });
    s.push('</svg>');
    $("chartBox").innerHTML = s.join("");
  }

  function syncURL(d){
    if (!window.history || !history.replaceState) return;
    var q = new URLSearchParams();
    q.set("e", d.E === "dubai" ? "dxb" : "auh");
    q.set("p", Math.round(d.P)); q.set("s", Math.round(d.S)); q.set("r", Math.round(d.R));
    q.set("c", d.c); q.set("v", d.vac); q.set("m", d.m * 100); q.set("k", d.k * 100);
    q.set("fs", d.feeShare * 100); q.set("a", d.agencyPct * 100); q.set("own", d.own * 100);
    q.set("ltv", d.ltv * 100); q.set("i", d.rate); q.set("n", d.term); q.set("arr", d.arrPct * 100); q.set("vf", d.valFee);
    q.set("rg", num("rentg")); q.set("pg", num("priceg")); q.set("oc", d.other);
    if (d.loan > 0) q.set("mort", "1");
    try { history.replaceState(null, "", location.pathname + "?" + q.toString()); } catch(e){}
  }

  function loadURL(){
    var q = new URLSearchParams(location.search);
    if (!q.toString()) return;
    if (q.get("e") === "auh") setEmirate("abudhabi");
    var map = { p:"price", s:"size", r:"rent", c:"sc", v:"vac", m:"mgmt", k:"maint", fs:"feeShare", a:"agency", own:"own", ltv:"ltv", i:"rate", n:"term", arr:"arr", vf:"valfee", rg:"rentg", pg:"priceg", oc:"other" };
    Object.keys(map).forEach(function(key){
      if (q.has(key)) setVal(map[key], q.get(key));
    });
    if (q.get("mort") === "1") { state.mortgage = true; $("mortTog").setAttribute("aria-checked","true"); $("mortFields").classList.add("on"); }
  }

  function setEmirate(e){
    state.emirate = e;
    Array.prototype.forEach.call(document.querySelectorAll("[data-emirate]"), function(b){
      b.setAttribute("aria-pressed", String(b.getAttribute("data-emirate") === e));
    });
    // sensible service-charge default when the user has not touched it
    if (!setEmirate.touched) setVal("sc", e === "dubai" ? 16 : 14);
  }

  var PRESETS = {
    marina:   { e:"dubai", p:1150000, s:750,  r:92000,  c:16.3 },
    jvc:      { e:"dubai", p:650000,  s:430,  r:42000,  c:17.1 },
    yas:      { e:"abudhabi", p:1050000, s:850, r:74000, c:18 },
    saadiyat: { e:"abudhabi", p:2400000, s:1300, r:145000, c:25 }
  };

  function bind(){
    window.addEventListener("resize", function(){ if (lastRows.length) drawChart(lastRows); });
    Array.prototype.forEach.call(document.querySelectorAll("[data-emirate]"), function(b){
      b.addEventListener("click", function(){ setEmirate(b.getAttribute("data-emirate")); render(); });
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-ltv]"), function(b){
      b.addEventListener("click", function(){
        setVal("ltv", b.getAttribute("data-ltv"));
        Array.prototype.forEach.call(document.querySelectorAll("[data-ltv]"), function(o){ o.setAttribute("aria-pressed", String(o === b)); });
        render();
      });
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-preset]"), function(b){
      b.addEventListener("click", function(){
        var p = PRESETS[b.getAttribute("data-preset")];
        setEmirate(p.e); setEmirate.touched = true;
        setVal("price", p.p); setVal("size", p.s); setVal("rent", p.r); setVal("sc", p.c);
        setVal("vac", 21); setVal("mgmt", 5); setVal("maint", 3); setVal("other", 0);
        Array.prototype.forEach.call(document.querySelectorAll("[data-preset]"), function(o){ o.setAttribute("aria-pressed", String(o === b)); });
        render();
      });
    });
    $("sc").addEventListener("input", function(){ setEmirate.touched = true; });
    $("mortTog").addEventListener("click", function(){
      state.mortgage = !state.mortgage;
      $("mortTog").setAttribute("aria-checked", String(state.mortgage));
      $("mortFields").classList.toggle("on", state.mortgage);
      render();
    });
    var ids = ["price","size","rent","sc","vac","mgmt","maint","other","ltv","rate","term","arr","valfee","feeShare","agency","own","rentg","priceg"];
    ids.forEach(function(id){
      var el = $(id); if (!el) return;
      el.addEventListener("input", render);
      el.addEventListener("change", render);
    });
  }

  /* share */
  function toast(msg){
    var t = $("toast"); t.textContent = msg; t.classList.add("on");
    clearTimeout(toast._t); toast._t = setTimeout(function(){ t.classList.remove("on"); }, 2200);
  }
  function share(){
    var d = compute();
    var text = "AED " + fmt(d.P) + " in " + (d.E === "dubai" ? "Dubai" : "Abu Dhabi") +
      ": " + d.netYield.toFixed(2) + "% 순수익률, " + aed(d.cashFlow / 12) + "/month cash flow" +
      (d.gvOk ? ", 골든비자 가액 판정 충족." : ", AED 200만 골든비자 기준 미달.");
    var url = location.href;
    if (navigator.share) {
      navigator.share({ title: "UAE 부동산 순수익률", text: text, url: url }).catch(function(){});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(text + " " + url).then(function(){ toast("링크 복사됨"); }).catch(function(){ toast("주소창에서 복사하세요"); });
    } else {
      toast("주소창에서 복사하세요");
    }
  }
  function copyLink(){
    if (navigator.clipboard) {
      navigator.clipboard.writeText(location.href).then(function(){ toast("링크 복사됨"); }).catch(function(){ toast("주소창에서 복사하세요"); });
    } else { toast("주소창에서 복사하세요"); }
  }

  /* lead form */
  function lead(){
    var form = $("leadForm"); if (!form) return;
    var ENDPOINT = "https://flowform.to/e/WwWLJA27862rVqa2";
    form.addEventListener("submit", function(ev){
      ev.preventDefault();
      var msg = $("leadMsg"), btn = $("leadBtn");
      var email = ($("ldEmail").value || "").trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
        msg.className = "form-msg err"; msg.textContent = "이메일 형식이 올바르지 않습니다."; $("ldEmail").focus(); return;
      }
      var data = {};
      new FormData(form).forEach(function(v, k){ data[k] = v; });
      data.email = email;
      data._subject = "[ROI 계산기] 매물 리스트 · " + email;
      data.source = "roi-shortlist";
      data.calc = location.href;
      btn.disabled = true; btn.textContent = "보내는 중…";
      msg.className = "form-msg"; msg.textContent = "";
      fetch(ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json", "Accept": "application/json" }, body: JSON.stringify(data) })
        .then(function(r){ if (!r.ok) throw new Error("HTTP " + r.status); msg.className = "form-msg ok"; msg.textContent = "접수했습니다. 곧 매물 리스트 답변이 갑니다 — 메일함을 확인하세요."; form.reset(); })
        .catch(function(){ msg.className = "form-msg err"; msg.textContent = "Could not send that. Try again in a moment."; })
        .finally(function(){ btn.disabled = false; btn.textContent = "Send me the shortlist"; });
    });
  }

  /* checkout for the $19 pack — the one line to change if the checkout link ever moves */
  var CHECKOUT_URL = "https://uaedesk.gumroad.com/l/property-roi-pack";   /* Gumroad product link */

  function pack(){
    var btn = $("buyBtn"); if (!btn) return;
    btn.addEventListener("click", function(){
      if (/^https:\/\//.test(CHECKOUT_URL)) { window.location.href = CHECKOUT_URL; return; }
      $("buyNotice").classList.add("on");
    });
  }

  function init(){
    if ($("year")) $("year").textContent = new Date().getFullYear();
    bind();
    loadURL();
    lead();
    pack();
    $("shareBtn").addEventListener("click", share);
    $("copyBtn").addEventListener("click", copyLink);
    render();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
