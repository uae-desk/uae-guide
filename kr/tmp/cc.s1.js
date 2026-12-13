
(function(){
  "use strict";
  var $ = function(id){ return document.getElementById(id); };
  var CFG = {
    dubai:    { name:"Dubai",     reg:370, test:170, testFrom:3 },
    abudhabi: { name:"Abu Dhabi", reg:350, test:150, testFrom:3 }
  };
  var COLORS = { cash:"#5eead4", loan:"#f5c26b", rent:"#8fb4d9", lease:"#c58ff0" };
  var MIN_PREMIUM = 1300;     // CBUAE-era market floor for comprehensive cover on a saloon
  var PROC_PCT = 1.05, PROC_CAP = 2625, VAT_FEE = 1.05;
  var LEASE_FLAT = 7;         // published lease-to-own pricing formula

  var state = { emirate:"dubai", years:3, leaseOwn:true, leaseIncl:true, leaseManual:false };
  var money, pct;

  function num(id){ var el = $(id); if(!el) return 0; var v = parseFloat(String(el.value).replace(/,/g,"")); return isFinite(v)?v:0; }
  money = function(n){ return "AED " + Math.round(Math.abs(n)).toLocaleString("en-US"); };
  function aed(n){ return (n<0?"−":"") + money(n); }
  pct = function(n){ return (n*100).toFixed(1) + "%"; };
  function val(id, min, max){
    var v = num(id);
    if(!isFinite(v)) v = min;
    if(v < min) v = min;
    if(max !== undefined && v > max) v = max;
    return v;
  }

  function opts(){
    var price = Math.max(10000, num("price"));
    return {
      price: price,
      years: state.years,
      km: Math.max(1000, num("km")),
      l100: Math.max(1, num("l100")),
      fuelP: Math.max(0.5, num("fuelP")),
      insPct: Math.max(0, num("ins")),
      maint: Math.max(0, num("maint")),
      toll: Math.max(0, num("toll")),
      d1: Math.min(35, Math.max(0, num("d1"))) / 100,
      d2: Math.min(25, Math.max(0, num("d2"))) / 100,
      downPct: Math.min(80, Math.max(0, num("down"))),
      rate: Math.max(0, num("rate")),
      rateType: $("rateType").value,
      term: Math.min(60, Math.max(6, Math.round(num("term")))),
      settlePct: Math.max(0, num("settle")),
      rentM: Math.max(0, num("rentM")),
      rentKm: Math.max(0, num("rentKm")),
      rentX: Math.max(0, num("rentX")),
      leaseDownPct: Math.min(60, Math.max(0, num("leaseDown"))),
      leaseTerm: Math.min(60, Math.max(6, Math.round(num("leaseTerm")))),
      leaseM: Math.max(0, num("leaseM")),
      leaseBuy: Math.max(0, num("leaseBuy")),
      cfg: CFG[state.emirate]
    };
  }

  /* value of the car after m months, on a declining-balance curve */
  function resale(o, m){
    m = Math.max(0, m);
    if(m <= 12) return o.price * Math.pow(1 - o.d1, m/12);
    return o.price * (1 - o.d1) * Math.pow(1 - o.d2, (m - 12)/12);
  }
  function regYear(o, y){ return o.cfg.reg + (y >= o.cfg.testFrom ? o.cfg.test : 0); }

  function running(o, months){
    var yrs = months / 12, ins = 0, reg = 0;
    var fullYears = Math.floor(months / 12), rest = months - fullYears * 12;
    for(var y = 1; y <= fullYears; y++){
      ins += Math.max(MIN_PREMIUM, o.insPct/100 * resale(o, (y-1)*12));
      reg += regYear(o, y);
    }
    if(rest > 0){
      var fy = fullYears + 1;
      ins += Math.max(MIN_PREMIUM, o.insPct/100 * resale(o, fullYears*12)) * (rest/12);
    }
    return {
      ins: ins,
      reg: reg,
      maint: o.maint * yrs,
      fuel: (o.km/100) * o.l100 * o.fuelP * yrs,
      toll: o.toll * months
    };
  }

  /* loan: schedule, balance, interest paid by month m */
  function loan(o, months){
    var L = o.price * (1 - o.downPct/100);
    var term = o.term, r = o.rate/100, pay, totalInt, intPaid, bal;
    var m = Math.min(months, term);
    if(o.rateType === "flat"){
      totalInt = L * r * term/12;
      pay = (L + totalInt) / term;
      intPaid = totalInt * (m/term);
      bal = L * (1 - m/term);
    } else {
      var i = r/12;
      pay = i === 0 ? L/term : L * i / (1 - Math.pow(1+i, -term));
      bal = i === 0 ? L * (1 - m/term) : L * Math.pow(1+i, m) - pay * ((Math.pow(1+i, m) - 1)/i);
      intPaid = (pay * m) - (L - bal);
    }
    if(bal < 0.5) bal = 0;
    var feeBase = Math.min(L * PROC_PCT/100, PROC_CAP);
    var proc = feeBase * VAT_FEE;
    var settle = months < term ? bal * o.settlePct/100 : 0;
    return {
      L: L, pay: pay, totalInt: totalInt, intPaid: intPaid, bal: bal,
      proc: proc, settle: settle, paidMonths: m,
      cost: intPaid + proc + settle,
      upfront: o.price * o.downPct/100 + proc
    };
  }

  function compute(years){
    var o = opts(); o.years = years;
    var months = years * 12;
    var run = running(o, months);
    var endVal = resale(o, months);
    var ln = loan(o, months);

    var ins1 = Math.max(MIN_PREMIUM, o.insPct/100 * o.price), reg1 = regYear(o, 1);
    var cash = {
      dep: o.price - endVal, finance: 0,
      ins: run.ins, reg: run.reg, maint: run.maint, fuel: run.fuel, toll: run.toll,
      resale: endVal, upfront: o.price + ins1 + reg1
    };
    cash.total = cash.dep + cash.ins + cash.reg + cash.maint + cash.fuel + cash.toll;

    var loanOpt = {
      dep: o.price - endVal, finance: ln.cost,
      ins: run.ins, reg: run.reg, maint: run.maint, fuel: run.fuel, toll: run.toll,
      resale: endVal, upfront: ln.upfront + ins1 + reg1
    };
    loanOpt.total = loanOpt.dep + loanOpt.finance + loanOpt.ins + loanOpt.reg + loanOpt.maint + loanOpt.fuel + loanOpt.toll;

    var extraKm = Math.max(0, (o.km/12) - o.rentKm) * o.rentX * months;
    var rent = {
      payments: o.rentM * months + extraKm,
      finance: 0, ins: null, reg: null, maint: null, fuel: run.fuel, toll: run.toll,
      resale: 0, upfront: o.rentM, included: true, extraKm: extraKm
    };
    rent.total = rent.payments + rent.fuel + rent.toll;

    var leasePaidMonths = Math.min(o.leaseTerm, months);
    var leaseOwned = state.leaseOwn && o.leaseTerm <= months;
    var leaseDown = o.price * o.leaseDownPct/100;
    var lease = {
      payments: leaseDown + o.leaseM * leasePaidMonths,
      finance: 0,
      ins: state.leaseIncl ? null : run.ins,
      reg: state.leaseIncl ? null : run.reg,
      maint: state.leaseIncl ? null : run.maint,
      fuel: run.fuel, toll: run.toll,
      resale: leaseOwned ? endVal : 0,
      buyout: leaseOwned ? o.leaseBuy : 0,
      upfront: leaseDown + o.leaseM,
      owned: leaseOwned,
      remaining: Math.max(0, o.leaseTerm - months) * o.leaseM
    };
    lease.total = lease.payments + lease.buyout + (lease.ins||0) + (lease.reg||0) + (lease.maint||0) + lease.fuel + lease.toll - lease.resale;

    return { o:o, months:months, endVal:endVal, cash:cash, loan:loanOpt, rent:rent, lease:lease, ln:ln, run:run };
  }

  function render(){
    var r = compute(state.years);
    var o = r.o;
    $("modeNote").textContent = o.cfg.name + " · " + r.months + " months";
    $("yearsNote").textContent = state.years + " year" + (state.years>1?"s":"") + " = " + r.months + " months";

    var rows = [
      { key:"cash",  label:"Buy, cash",      data:r.cash,  total:r.cash.total },
      { key:"loan",  label:"구매, 은행대출", data:r.loan,  total:r.loan.total },
      { key:"rent",  label:"장기렌트", data:r.rent,  total:r.rent.total },
      { key:"lease", label:"Lease-to-own",   data:r.lease, total:r.lease.total }
    ];
    var best = rows.reduce(function(a,b){ return b.total < a.total ? b : a; }, rows[0]);
    var second = rows.filter(function(x){ return x !== best; }).reduce(function(a,b){ return b.total < a.total ? b : a; });

    $("winTotal").textContent = money(best.total);
    $("winSub").textContent = best.label + " 동안 " + r.months + "개월, 모든 비용 포함";
    $("effMonthly").textContent = money(best.total / r.months);
    $("effMonthlyNote").textContent = "만약 " + best.label.toLowerCase();

    $("perKm").textContent = "AED " + (best.total / (o.km * state.years)).toFixed(2);
    $("perKmNote").textContent = best.label + " · " + (o.km * state.years).toLocaleString("en-US") + " km driven";

    /* bars */
    var max = Math.max.apply(null, rows.map(function(x){ return x.total; }));
    var bars = rows.map(function(x){
      var w = Math.max(2, x.total / max * 100);
      var gap = x.total - best.total;
      var sub = x === best ? "cheapest" : "+" + Math.round(gap).toLocaleString("en-US");
      return '<div class="bar-row' + (x===best?' win':'') + '">'
        + '<div class="bar-l">' + x.label + '</div>'
        + '<div class="bar-t"><div class="bar-f" style="width:' + w.toFixed(2) + '%;background:' + COLORS[x.key] + ';opacity:' + (x===best?1:.62) + '"></div></div>'
        + '<div class="bar-v">' + money(x.total) + '<small>' + sub + '</small></div>'
        + '</div>';
    }).join("");
    $("bars").innerHTML = bars;

    /* cost table */
    function cell(v){ return v === null ? '<span class="inc">포함</span>' : money(v); }
    var lines = [
      ["Depreciation", "dep", function(d){ return d.dep === undefined ? null : d.dep; }],
      ["렌트/리스 납입금", "pay", function(d){ return d.payments === undefined ? null : d.payments; }],
      ["Interest, fees, settlement", "fin", function(d){ return d.finance === undefined ? null : d.finance; }],
      ["Insurance", "ins", function(d){ return d.ins === undefined ? null : d.ins; }],
      ["등록 &amp; 검사", "reg", function(d){ return d.reg === undefined ? null : d.reg; }],
      ["정비 &amp; 소모품", "maint", function(d){ return d.maint === undefined ? null : d.maint; }],
      ["Fuel", "fuel", function(d){ return d.fuel === undefined ? null : d.fuel; }],
      ["살릭 / 다르브", "toll", function(d){ return d.toll === undefined ? null : d.toll; }]
    ];
    var body = "";
    lines.forEach(function(line){
      var dashWhenZero = (line[1]==="dep" || line[1]==="pay" || line[1]==="fin");
      body += "<tr><td>" + line[0] + "</td>";
      rows.forEach(function(x){
        var v = line[2](x.data);
        if(v === null) body += "<td><span class=\"inc\">" + (dashWhenZero ? "—" : "included") + "</span></td>";
        else if(dashWhenZero && v === 0) body += "<td><span class=\\\"inc\\\">—</span></td>";
        else body += "<td>" + money(v) + "</td>";
      });
      body += "</tr>";
    });
    body += "<tr><td>기간 말 잔존가치</td>";
    rows.forEach(function(x){ body += "<td class='" + (x.data.resale ? "neg" : "inc") + "'>" + (x.data.resale ? "−" + money(x.data.resale) : "—") + "</td>"; });
    body += "</tr>";
    body += "<tr class='total'><td>순비용</td>";
    rows.forEach(function(x){ body += "<td class='" + (x===best?"best":"") + "'>" + money(x.total) + "</td>"; });
    body += "</tr>";
    body += "<tr class='sub'><td>월 환산</td>";
    rows.forEach(function(x){ body += "<td>" + money(x.total/r.months) + "</td>"; });
    body += "</tr>";
    body += "<tr class='sub'><td>km당</td>";
    rows.forEach(function(x){ body += "<td>" + "AED " + (x.total / (o.km * state.years)).toFixed(2) + "</td>"; });
    body += "</tr>";
    $("costRows").innerHTML = body;

    /* verdict */
    var gap = second.total - best.total;
    var v = "<b>" + best.label + "</b>가 " + r.months + "개월 기준 네 방식 중 가장 쌉니다: <span class='num'>" + money(best.total) + "</span>"
      + ", 월 약 <span class='num'>" + money(best.total/r.months) + "</span>. "
      + second.label + "은(는) <span class='num'>" + money(second.total) + "</span>, <b>" + money(gap) + "</b> more. ";
    if(best.key === "cash"){
      v += "It asks for <b>" + money(best.data.upfront) + "</b> on day one — the car, its first policy and the first registration — and leaves you a car worth " + money(r.endVal) + " at the end, which you have to sell yourself. ";
    } else if(best.key === "rent"){
      v += "Nothing to sell, nothing to repair, no " + money(o.price) + " tied up — and nothing left at the end either. ";
    } else if(best.key === "lease"){
      v += "You put down " + money(best.data.upfront) + " and the car transfers to you for " + money(best.data.buyout) + " at the end. ";
    } else {
      v += "You put down " + money(best.data.upfront) + " instead of " + money(o.price) + " and keep the difference working elsewhere. ";
    }
    if(r.lease.remaining > 0){
      v += "The lease quote runs longer than your holding period: " + money(r.lease.remaining) + " of payments would still be outstanding when you want out.";
    }
    $("verdict").innerHTML = v;

    /* year table */
    var yb = "";
    for(var y = 1; y <= 5; y++){
      var cy = compute(y);
      var arr = [
        {label:"cash", v:cy.cash.total}, {label:"loan", v:cy.loan.total},
        {label:"rent", v:cy.rent.total}, {label:"lease", v:cy.lease.total}
      ];
      var ybBest = arr.reduce(function(a,b){ return b.v < a.v ? b : a; }, arr[0]);
      yb += "<tr><td>Year " + y + (y===state.years?" <span style='color:var(--gold)'>(your period)</span>":"") + "</td>";
      arr.forEach(function(a){ yb += "<td class='" + (a===ybBest ? "best" : "") + "'>" + money(a.v) + "</td>"; });
      yb += "</tr>";
    }
    $("yearRows").innerHTML = yb;

    /* buying vs renting, year by year */
    function cumBuy(kind, m){
      var rn = running(o, m), rv = resale(o, m);
      if(kind === "cash") return o.price + rn.ins + rn.reg + rn.maint + rn.fuel + rn.toll - rv;
      var ln2 = loan(o, m);
      return o.price*o.downPct/100 + ln2.pay*ln2.paidMonths + ln2.proc + ln2.settle + ln2.bal
           + rn.ins + rn.reg + rn.maint + rn.fuel + rn.toll - rv;
    }
    function cumRentM(m){
      var ex = Math.max(0, (o.km/12) - o.rentKm) * o.rentX * m;
      return o.rentM * m + ex + (o.km/100)*o.l100*o.fuelP*(m/12) + o.toll*m;
    }
    function firstAhead(kind){
      var thresh = Math.max(1000, o.price * 0.01);
      for(var m = 1; m <= 60; m++){
        var ok = cumRentM(m) - cumBuy(kind, m) >= thresh;
        if(ok){
          for(var k = m + 1; k <= 60; k++){ if(cumRentM(k) - cumBuy(kind, k) < 0){ ok = false; break; } }
        }
        if(ok) return m;
      }
      return 0;
    }
    var mAheadCash = firstAhead("cash"), mAheadLoan = firstAhead("loan");
    function monthTxt(m){ return m ? "month " + m : "no month in five years"; }

    var gb = "";
    var firstCash = 0, firstLoan = 0;
    for(var gy = 1; gy <= 5; gy++){
      var cy2 = compute(gy);
      var gc = cy2.rent.total - cy2.cash.total;
      var gl = cy2.rent.total - cy2.loan.total;
      if(firstCash === 0 && gc > 0) firstCash = gy;
      if(firstLoan === 0 && gl > 0) firstLoan = gy;
      gb += "<tr><td>Year " + gy + (gy===state.years?" <span style='color:var(--gold)'>(your period)</span>":"") + "</td>"
          + "<td class='" + (gc>0?"neg":"bad") + "'>" + (gc>0?"+":"−") + money(Math.abs(gc)) + "</td>"
          + "<td class='" + (gl>0?"neg":"bad") + "'>" + (gl>0?"+":"−") + money(Math.abs(gl)) + "</td></tr>";
    }
    var sentence;
    if(firstCash === 0 && firstLoan === 0){
      sentence = "다섯 시점 모두 렌트가 계속 더 쌉니다. 내 렌트 견적이 시장가인지 먼저 확인하세요.";
    } else if(firstCash === firstLoan){
      sentence = "현금 구매와 대출 모두 " + firstCash + ".";
    } else if(firstCash === 0){
      sentence = "현금 구매는 5년 안에 앞서지 못하고, 대출은 " + firstLoan + ".";
    } else if(firstLoan === 0){
      sentence = "현금 구매는 " + firstCash + "년차에 렌트를 앞지르고, 대출은 5년 안에 앞서지 못합니다.";
    } else {
      sentence = "현금 구매는 " + firstCash + "년차에, 대출은 " + firstLoan + ".";
    }
    $("breakeven").innerHTML = "<b>연도별 격차</b> — 렌트에서 구매를 뺀 값이라, 플러스면 소유해서 남는 돈입니다:"
      + "<div class='table-wrap' style='margin-top:10px'><table class='cmp' style='min-width:420px'><thead><tr><th style='text-align:left;padding-left:11px'>처분 시점</th><th>현금 vs 렌트</th><th>대출 vs 렌트</th></tr></thead><tbody>"
      + gb + "</tbody></table></div>"
      + "<p style='margin:10px 0 0;font-size:13px;color:var(--dim)'>" + sentence + "</p>"
      + "<p style='margin:6px 0 0;font-size:13px;color:var(--dim)'>월 단위로 보면 현금은 <b>" + monthTxt(mAheadCash)
      + "</b>부터, 대출은 <b>" + monthTxt(mAheadLoan) + "</b>부터 앞서고, 구매가 처음으로 " + money(Math.max(1000, o.price*0.01)) + " (차값의 1%)을 넘어선 뒤로는 다시 뒤지지 않습니다.</p>"
      + "<p class='note' style='margin:8px 0 0'>소유가 이기려면 감가 곡선대로 팔 수 있어야 하므로 첫해는 낙관적입니다. 8개월째 개인 거래로는 모델 값이 잘 안 나옵니다. 오래 탈수록 격차는 벌어지고, 차를 비싸게 샀다면 격차는 사라집니다.</p>";

    /* auction */
    renderLanded(r);
    saveState();
  }

  function renderLanded(r){
    var o = r.o;
    var hammer = Math.max(0, num("hammer"));
    var vat = Math.max(0, num("vatPct")) / 100;
    var admin = Math.max(0, num("adminFee"));
    var insp = Math.max(0, num("inspFee"));
    var landed = hammer * (1 + vat) + admin + insp;
    var retail = o.price;
    var disc = retail > 0 ? 1 - landed/retail : 0;
    $("landedRows").innerHTML =
      "<tr><td>낙찰가</td><td>" + money(hammer) + "</td></tr>"
      + "<tr><td>부가세 " + (vat*100).toFixed(1) + "%</td><td>" + money(hammer*vat) + "</td></tr>"
      + "<tr><td>관리 수수료</td><td>" + money(admin) + "</td></tr>"
      + "<tr><td>점검비</td><td>" + money(insp) + "</td></tr>"
      + "<tr class='total'><td>최종 도착 비용</td><td>" + money(landed) + "</td></tr>"
      + "<tr><td>정가 대비 " + money(retail) + "</td><td>" + (disc>=0?"−":"+") + pct(Math.abs(disc)) + "</td></tr>";
    var stamp = $("landedStamp");
    if(disc >= 0.20){
      stamp.innerHTML = "<span class='stamp ok'>◆ " + pct(disc) + " 정가보다 낮음 — 20% 기준 통과</span>";
    } else if(disc > 0){
      stamp.innerHTML = "<span class='stamp no'>◆ " + pct(disc) + " 정가보다 낮음 — 20%에 미달</span>";
    } else {
      stamp.innerHTML = "<span class='stamp no'>◆ 정가보다 비쌈 — 할인 없음</span>";
    }
  }

  /* ---------- url state ---------- */
  var FIELDS = ["price","km","l100","fuelP","ins","maint","toll","d1","d2","down","rate","term","settle","rentM","rentKm","rentX","leaseDown","leaseTerm","leaseM","leaseBuy"];
  function saveState(){
    if(!history.replaceState) return;
    var q = [];
    FIELDS.forEach(function(f){ q.push(f + "=" + encodeURIComponent(num(f))); });
    q.push("e=" + state.emirate, "y=" + state.years, "rt=" + $("rateType").value,
           "lo=" + (state.leaseOwn?1:0), "li=" + (state.leaseIncl?1:0));
    try { history.replaceState(null, "", "?" + q.join("&") + location.hash); } catch(e){}
  }
  function loadState(){
    var p = new URLSearchParams(location.search);
    FIELDS.forEach(function(f){
      if(p.has(f)){ var el = $(f); if(el) el.value = p.get(f); }
    });
    if(p.get("leaseM")){
      var lp = parseFloat(p.get("leaseM")), bp = num("price") * (1 - num("leaseDown")/100), lt = Math.max(6, num("leaseTerm"));
      var autoM = bp > 0 && lt > 0 ? bp * (1 + LEASE_FLAT/100 * lt/12) / lt : 0;
      state.leaseManual = Math.abs(lp - autoM) > 2;
    }
    if(p.has("e") && CFG[p.get("e")]) {
      state.emirate = p.get("e");
      var btns = document.querySelectorAll("[data-emirate]");
      for(var i=0;i<btns.length;i++) btns[i].setAttribute("aria-pressed", btns[i].getAttribute("data-emirate") === state.emirate ? "true" : "false");
    }
    if(p.has("y")){ var y = parseInt(p.get("y"),10); if(y>=1 && y<=5) state.years = y; }
    if(p.has("rt")) $("rateType").value = p.get("rt") === "reducing" ? "reducing" : "flat";
    if(p.has("lo")){ state.leaseOwn = p.get("lo") === "1"; $("leaseOwn").setAttribute("aria-checked", state.leaseOwn?"true":"false"); }
    if(p.has("li")){ state.leaseIncl = p.get("li") === "1"; $("leaseIncl").setAttribute("aria-checked", state.leaseIncl?"true":"false"); }
    syncYears();
  }

  function syncYears(){
    var btns = document.querySelectorAll("#yearsSel button");
    for(var i=0;i<btns.length;i++){
      btns[i].setAttribute("aria-pressed", parseInt(btns[i].getAttribute("data-years"),10) === state.years ? "true" : "false");
    }
  }

  function autoLease(){
    if(state.leaseManual) return;
    var price = num("price"), down = num("leaseDown")/100, term = Math.max(6, num("leaseTerm"));
    var base = price * (1 - down);
    if(base > 0 && term > 0){
      var m = base * (1 + LEASE_FLAT/100 * term/12) / term;
      $("leaseM").value = Math.round(m);
    }
    var hint = $("leaseHint");
    hint.textContent = "auto: " + LEASE_FLAT + "% flat, " + term + " months";
  }

  var PRESETS = {
    sunny:   { price:55000,  rentM:1499, km:20000, l100:6.5, maint:1800, ins:2.75 },
    corolla: { price:89900,  rentM:1999, km:20000, l100:6.9, maint:2200, ins:2.75 },
    rav4:    { price:139900, rentM:2600, km:20000, l100:7.8, maint:3000, ins:2.75 },
    lc:      { price:319000, rentM:15000, km:20000, l100:13.5, maint:4500, ins:2.9 }
  };
  function applyPreset(k){
    var p = PRESETS[k]; if(!p) return;
    $("price").value = p.price; $("rentM").value = p.rentM; $("km").value = p.km;
    $("l100").value = p.l100; $("maint").value = p.maint; $("ins").value = p.ins;
    $("hammer").value = Math.round(p.price * 0.72 / 500) * 500;
    state.leaseManual = false;
    autoLease();
    var chips = document.querySelectorAll("#presets .chip");
    for(var i=0;i<chips.length;i++) chips[i].setAttribute("aria-pressed", chips[i].getAttribute("data-preset")===k ? "true" : "false");
    render();
  }

  function toast(msg){
    var t = $("toast"); t.textContent = msg; t.classList.add("on");
    clearTimeout(t._h); t._h = setTimeout(function(){ t.classList.remove("on"); }, 2200);
  }

  /* ---------- wiring ---------- */
  document.querySelectorAll("[data-emirate]").forEach(function(b){
    b.addEventListener("click", function(){
      state.emirate = b.getAttribute("data-emirate");
      document.querySelectorAll("[data-emirate]").forEach(function(x){
        x.setAttribute("aria-pressed", x === b ? "true" : "false");
      });
      render();
    });
  });
  document.querySelectorAll("#yearsSel button").forEach(function(b){
    b.addEventListener("click", function(){
      state.years = parseInt(b.getAttribute("data-years"),10);
      syncYears();
      if(!state.leaseManual && num("leaseTerm") !== state.years*12){
        $("leaseTerm").value = state.years*12; autoLease();
      }
      render();
    });
  });
  document.querySelectorAll("#presets .chip").forEach(function(b){
    b.addEventListener("click", function(){ applyPreset(b.getAttribute("data-preset")); });
  });
  ["leaseOwn","leaseIncl"].forEach(function(id){
    $(id).addEventListener("click", function(){
      state[id] = !state[id];
      this.setAttribute("aria-checked", state[id] ? "true" : "false");
      render();
    });
  });
  ["price","leaseDown","leaseTerm"].forEach(function(id){
    $(id).addEventListener("input", function(){ autoLease(); render(); });
  });
  $("leaseM").addEventListener("input", function(){ state.leaseManual = true; $("leaseHint").textContent = "입력한 납입금 사용"; });
  $("rateType").addEventListener("change", function(){
    $("rateNote").textContent = this.value === "flat"
      ? "UAE 은행은 정액금리를 광고합니다. 48개월 정액 2.5%는 잔액 기준 연 4.8% 정도입니다. 아래 대출 항목은 고른 방식으로 계산합니다."
      : "잔액기준금리를 입력하셨습니다. 실제로 잔액에 내는 금리입니다. 광고된 정액금리와 비교하려면 약 1.9배로 올려 환산하세요.";
    render();
  });
  document.querySelectorAll("input, select").forEach(function(el){
    if(el.id === "leaseM" || el.id === "price" || el.id === "leaseDown" || el.id === "leaseTerm") return;
    el.addEventListener("input", render);
    if(el.tagName === "SELECT") el.addEventListener("change", render);
  });
  document.querySelectorAll("#hammer,#vatPct,#adminFee,#inspFee").forEach(function(el){
    el.addEventListener("input", function(){ renderLanded(compute(state.years)); });
  });
  $("useLanded").addEventListener("click", function(){
    var hammer = Math.max(0, num("hammer"));
    var landed = hammer * (1 + Math.max(0,num("vatPct"))/100) + Math.max(0,num("adminFee")) + Math.max(0,num("inspFee"));
    if(landed > 0){
      $("price").value = Math.round(landed);
      toast("차 가격을 경매 최종 도착 비용으로 설정했습니다");
      render();
      window.scrollTo({ top: $("calc").offsetTop - 70, behavior: "smooth" });
    }
  });

  $("shareBtn").addEventListener("click", function(){
    var url = location.href;
    if(navigator.share){
      navigator.share({ title:"UAE 차량 비용 계산기", text:"구매 vs 렌트 vs 리스, 3년", url:url }).catch(function(){});
    } else {
      copy(url); toast("링크 복사됨 — 입력값이 모두 담겨 있습니다");
    }
  });
  $("copyBtn").addEventListener("click", function(){ copy(location.href); toast("링크 복사됨 — 입력값이 모두 담겨 있습니다"); });
  function copy(txt){
    if(navigator.clipboard && navigator.clipboard.writeText){ navigator.clipboard.writeText(txt).catch(function(){ fallbackCopy(txt); }); }
    else fallbackCopy(txt);
  }
  function fallbackCopy(txt){
    var ta = document.createElement("textarea");
    ta.value = txt; ta.style.position="fixed"; ta.style.opacity="0";
    document.body.appendChild(ta); ta.select();
    try{ document.execCommand("copy"); }catch(e){}
    document.body.removeChild(ta);
  }

  $("year").textContent = new Date().getFullYear();

  loadState();
  autoLease();
  render();
})();
