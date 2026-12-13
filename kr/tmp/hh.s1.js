
(function(){
  "use strict";
  var $ = function(id){ return document.getElementById(id); };
  var nf = new Intl.NumberFormat("en-US", {maximumFractionDigits:0});
  var MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  var PEAK_MONTHS = [0,1,2,3,9,10,11];           // Jan-Apr, Oct-Dec
  var DAYS_PEAK = 212, DAYS_LOW = 153;

  function money(n){
    var r = Math.round(n);
    return (r < 0 ? "−AED " : "AED ") + nf.format(Math.abs(r));
  }
  function signed(n){
    var r = Math.round(n);
    return (r < 0 ? "−AED " : "+AED ") + nf.format(Math.abs(r));
  }
  function pct(v){ return (Math.round(v*10)/10) + "%"; }
  function val(id, dflt){
    var el = $(id);
    if (!el) return dflt;
    var v = parseFloat(el.value);
    return isFinite(v) ? v : dflt;
  }
  function clamp(v, lo, hi){ return Math.min(hi, Math.max(lo, v)); }

  var state = { emirate:"dubai", rooms:2, dirham:10, waiver:true, pass:true };

  function inputs(){
    return {
      emirate: state.emirate,
      rooms: state.rooms,
      dirham: state.dirham,
      waiver: state.waiver,
      pass: state.pass,
      ltRent: clamp(val("ltRent",135000), 0, 2000000),
      peakRate: clamp(val("peakRate",1100), 0, 20000),
      peakOcc: clamp(val("peakOcc",82), 0, 100)/100,
      lowRate: clamp(val("lowRate",600), 0, 20000),
      lowOcc: clamp(val("lowOcc",60), 0, 100)/100,
      mgmt: clamp(val("mgmt",18), 0, 25),
      platform: clamp(val("platform",15.5), 0, 30),
      cleaning: clamp(val("cleaning",170), 0, 3000),
      stay: Math.max(1, clamp(val("stay",5), 1, 90)),
      supplies: clamp(val("supplies",8), 0, 300),
      setup: clamp(val("setup",45000), 0, 500000),
      setupYears: Math.max(1, clamp(val("setupYears",3), 1, 15)),
      utilities: clamp(val("utilities",1400), 0, 30000),
      service: clamp(val("service",18000), 0, 300000),
      maintPct: clamp(val("maintPct",2), 0, 15),
      insurance: clamp(val("insurance",1500), 0, 50000),
      ltMgmt: clamp(val("ltMgmt",5), 0, 15)
    };
  }

  function permitFee(s, first){
    var rooms = Math.max(1, Math.round(s.rooms));
    if (s.emirate === "dubai"){
      if (s.waiver) return 0;
      var p = Math.min(300*rooms, 1200) + 20;
      if (first) p += 50 + 1500;
      return p;
    }
    return 900 + (first ? 1550 : 0);
  }

  function compute(s){
    var stay = Math.max(1, s.stay);
    var peakRev = DAYS_PEAK * s.peakRate * s.peakOcc;
    var lowRev = DAYS_LOW * s.lowRate * s.lowOcc;
    var gross = peakRev + lowRev;
    var nights = DAYS_PEAK * s.peakOcc + DAYS_LOW * s.lowOcc;
    var stays = nights / stay;
    var platform = gross * s.platform/100;
    var mgmt = (gross - platform) * s.mgmt/100;
    var cleaning = stays * s.cleaning;
    var supplies = nights * s.supplies;
    var utilities = s.utilities * 12;
    var service = s.service;
    var maint = gross * s.maintPct/100;
    var insurance = s.insurance;
    var permit = permitFee(s, true);
    var reserve = s.setup / Math.max(1, s.setupYears);

    var dirham = s.emirate === "dubai" ? Math.min(nights, stays*30) * s.dirham * Math.max(1, Math.round(s.rooms)) : 0;
    var tourism = s.emirate === "abudhabi" ? gross * 0.06 : 0;
    var vat = gross >= 375000 ? gross * 0.05 : 0;
    var guestTax = dirham + tourism + vat;
    var absorbed = s.pass ? 0 : guestTax;

    var opex = platform + mgmt + cleaning + supplies + utilities + service + maint + insurance + permit + absorbed;
    var opCash = gross - opex;
    var net = opCash - reserve;

    var ltMgmt = s.ltRent * s.ltMgmt/100;
    var ltMaint = s.ltRent * 0.005;
    var ltFee = s.emirate === "dubai" ? 220 : 50;
    var ltNet = s.ltRent - ltMgmt - s.service - ltMaint - ltFee;

    // break-even
    var fixed = utilities + service + insurance + permit + reserve;
    var varPerNight = s.cleaning/stay + s.supplies;
    var pf = s.platform/100, mg = (1-pf) * s.mgmt/100;
    var revPerOcc = DAYS_PEAK*s.peakRate + DAYS_LOW*s.lowRate;
    var netPerOcc = revPerOcc * (1 - pf - mg - s.maintPct/100) - 365*varPerNight;
    if (!s.pass){
      netPerOcc -= 365 * s.dirham * Math.max(1, Math.round(s.rooms));
      if (revPerOcc >= 375000) netPerOcc -= revPerOcc * 0.05;
    }
    var be = netPerOcc > 0 ? (ltNet + fixed)/netPerOcc : null;
    var shortfall = (be !== null && be > 1) ? netPerOcc - (ltNet + fixed) : null;

    // monthly picture and payback
    var months = [], cum = 0, payback = null;
    var fixedMonth = (utilities + service + insurance)/12;
    for (var i = 0; i < 12; i++){
      var isPeak = PEAK_MONTHS.indexOf(i) >= 0;
      var rev = isPeak ? peakRev/7 : lowRev/5;
      var nts = isPeak ? DAYS_PEAK*s.peakOcc/7 : DAYS_LOW*s.lowOcc/5;
      months.push({m:i, peak:isPeak, rev:rev, nights:nts,
        netAfter: rev*(1-pf)*(1-s.mgmt/100) - rev*s.maintPct/100});
    }
    for (var k = 0; k < 36; k++){
      var mo = k % 12, isP = PEAK_MONTHS.indexOf(mo) >= 0;
      var rv = isP ? peakRev/7 : lowRev/5;
      var nt = isP ? DAYS_PEAK*s.peakOcc/7 : DAYS_LOW*s.lowOcc/5;
      var c = rv*(1-pf)*(1-s.mgmt/100) - rv*s.maintPct/100;
      c -= (nt/stay)*s.cleaning + nt*s.supplies + fixedMonth;
      if (!s.pass){ c -= nt*s.dirham*Math.max(1,Math.round(s.rooms)) + (gross>=375000 ? rv*0.05 : 0); }
      if (k === 0) c -= permit;
      cum += c;
      if (payback === null && cum >= s.setup) payback = k+1;
    }
    return {peakRev:peakRev, lowRev:lowRev, gross:gross, nights:nights, stays:stays,
      platform:platform, mgmt:mgmt, cleaning:cleaning, supplies:supplies, utilities:utilities,
      service:service, maint:maint, insurance:insurance, permit:permit, reserve:reserve,
      dirham:dirham, tourism:tourism, vat:vat, guestTax:guestTax, absorbed:absorbed,
      opex:opex, opCash:opCash, net:net, ltMgmt:ltMgmt, ltMaint:ltMaint, ltFee:ltFee,
      ltNet:ltNet, diff:net-ltNet, be:be, shortfall:shortfall, payback:payback,
      year1:opCash - s.setup, year2:opCash - reserve, months:months};
  }

  function setPressed(sel, attr, value){
    var nodes = document.querySelectorAll(sel);
    for (var i=0; i<nodes.length; i++){
      nodes[i].setAttribute("aria-pressed", String(nodes[i].getAttribute(attr) === String(value)));
    }
  }

  function renderChart(r, s){
    var svg = $("monthChart");
    if (!svg) return;
    var W = 720, H = 250, L = 46, R = 12, T = 16, B = 34;
    var plotW = W - L - R, plotH = H - T - B;
    var maxV = Math.max.apply(null, r.months.map(function(m){ return m.rev; }));
    maxV = Math.max(maxV, s.ltRent/12, 1) * 1.08;
    var bw = plotW / 12 * 0.62;
    var out = [];
    for (var g=0; g<=3; g++){
      var vy = T + plotH - plotH*g/3;
      var lab = Math.round(maxV*g/3/1000);
      out.push('<line x1="'+L+'" y1="'+vy.toFixed(1)+'" x2="'+(W-R)+'" y2="'+vy.toFixed(1)+'" stroke="#1b2836" stroke-width="1"/>');
      out.push('<text x="'+(L-8)+'" y="'+(vy+4).toFixed(1)+'" fill="#6f8598" font-size="11" text-anchor="end" font-family="ui-monospace,monospace">'+(lab>0?lab+'k':'0')+'</text>');
    }
    r.months.forEach(function(m, i){
      var x = L + plotW*(i+0.5)/12 - bw/2;
      var h = plotH * m.rev / maxV;
      var y = T + plotH - h;
      out.push('<rect x="'+x.toFixed(1)+'" y="'+y.toFixed(1)+'" width="'+bw.toFixed(1)+'" height="'+Math.max(0,h).toFixed(1)+'" rx="3" fill="'+(m.peak ? "#f5c26b" : "#5eead4")+'" opacity="'+(m.peak?0.92:0.85)+'"/>');
      out.push('<text x="'+(x+bw/2).toFixed(1)+'" y="'+(H-12)+'" fill="#6f8598" font-size="11" text-anchor="middle">'+MONTHS[i]+'</text>');
    });
    var ly = T + plotH - plotH*(s.ltRent/12)/maxV;
    out.push('<line x1="'+L+'" y1="'+ly.toFixed(1)+'" x2="'+(W-R)+'" y2="'+ly.toFixed(1)+'" stroke="#9db0c0" stroke-width="2" stroke-dasharray="6 5"/>');

    svg.innerHTML = out.join("");
    svg.setAttribute("aria-label", "월 예약 매출: " + MONTHS.map(function(m,i){ return m + " " + Math.round(r.months[i].rev); }).join(", ") + ", 연간 임대 " + Math.round(s.ltRent/12) + " a month");
  }

  function row(label, a, b, cls, total){
    var tr = document.createElement("tr");
    if (total) tr.className = "total";
    var td0 = document.createElement("td"); td0.textContent = label;
    var td1 = document.createElement("td"); td1.className = "num " + (cls||"");
    td1.textContent = typeof a === "string" ? a : money(a);
    var td2 = document.createElement("td"); td2.className = "num rentcol";
    td2.textContent = typeof b === "string" ? b : money(b);
    tr.appendChild(td0); tr.appendChild(td1); tr.appendChild(td2);
    return tr;
  }

  function render(){
    var s = inputs();
    var r = compute(s);

    $("modeNote").textContent = (s.emirate === "dubai" ? "Dubai" : "Abu Dhabi") + " · " + (s.rooms === 0 ? "Studio" : s.rooms + " BR" + (s.rooms === 3 ? "+" : ""));
    $("peakOut").textContent = pct(s.peakOcc*100);
    $("lowOut").textContent = pct(s.lowOcc*100);
    $("mgmtOut").textContent = s.mgmt + "% (플랫폼 수수료를 뺀 매출 기준)";
    $("amortOut").textContent = money(s.setup/Math.max(1,s.setupYears)) + "/yr over " + s.setupYears + " years";
    $("utilOut").textContent = money(s.utilities*12) + "/yr";
    $("stayOut").textContent = s.stay + " nights";

    var ahead = r.diff > 0;
    $("heroV").textContent = signed(r.diff);
    $("heroV").className = "v " + (ahead ? "pos" : "neg");
    $("heroK").textContent = ahead ? "단기임대가 연간 임대보다 앞섬, 연간" : "단기임대가 연간 임대보다 뒤짐, 연간";
    $("heroNote").innerHTML = "단기임대 <b>" + money(r.net) + "</b> · lease <b>" + money(r.ltNet) + "</b>";

    $("shortNet").textContent = money(r.net);
    $("shortNote").textContent = "수수료·가구·유지비 반영 후";
    $("ltNet").textContent = money(r.ltNet);
    $("ltNote").textContent = s.ltRent > 0 ? money(s.ltRent) + " 월세 − 비용" : "월세가 입력되지 않음";
    $("tileShort").className = "tile " + (ahead ? "pos" : "");
    $("tileLt").className = "tile " + (ahead ? "" : "pos");

    if (r.be === null){
      $("beOcc").textContent = "—";
      $("beNote").textContent = "이 비용으로는 마진이 없습니다";
    } else if (r.be > 1){
      $("beOcc").textContent = "100% 초과";
      $("beNote").textContent = "만실이어도 부족 " + money(Math.abs(r.shortfall||0)) + " short";
    } else {
      $("beOcc").textContent = pct(r.be*100);
      $("beNote").textContent = "연중, 이 요금 기준";
    }

    renderChart(r, s);

    var blended = r.nights/365*100;
    var v = [];
    v.push((ahead ? "단기임대 순이익 <b>" + money(r.diff) + "</b> more than the lease" : "연간 임대 순이익 <b>" + money(-r.diff) + "</b> more than the short-let") + " at " + blended.toFixed(1) + "% 혼합 점유율.");
    if (r.be !== null && r.be <= 1) v.push("손익분기는 <b>" + pct(r.be*100) + "</b> all year, " + (r.be*100 > blended ? "약 " + (r.be*100-blended).toFixed(0) + " 포인트 높음 (현재 점유율 대비)" : "이미 모델에 들어 있는 범위") + ".");
    if (r.be !== null && r.be > 1) v.push("이 비용으로는 달력을 다 채워도 격차가 메워지지 않습니다 — 플랫폼 수수료와 풀서비스 관리가 <b>" + pct((s.platform + s.mgmt*(1-s.platform/100))) + "</b> of the bookings.");
    v.push(r.payback ? "운영 현금 <b>" + money(s.setup) + "</b> of furniture comes back in <b>" + r.payback + "개월</b>." : "가구비가 3년 운영 현금으로 회수되지 않습니다.");
    $("verdict").innerHTML = v.join(" ");

    var tb = $("rows");
    tb.innerHTML = "";
    tb.appendChild(row("Bookings", r.gross, s.ltRent));
    tb.appendChild(row("예약 플랫폼 수수료", -r.platform, "—"));
    tb.appendChild(row("Management", -r.mgmt, -r.ltMgmt));
    tb.appendChild(row("청소·린넨", -(r.cleaning + r.supplies), "—"));
    tb.appendChild(row("공과금·인터넷", -r.utilities, "세입자 부담"));
    tb.appendChild(row("서비스차지", -r.service, -r.service));
    tb.appendChild(row("수리·보험·임대 중개료", -(r.maint + r.insurance), -(r.ltMaint + (s.emirate==="dubai"?220:50))));
    tb.appendChild(row("Permit", -r.permit, "—"));
    tb.appendChild(row("가구 적립금", -r.reserve, "—"));
    if (r.absorbed > 0) tb.appendChild(row("본인이 흡수하는 게스트 세금", -r.absorbed, "—"));
    tb.appendChild(row("순이익, 연간", r.net, r.ltNet, "buycol", true));

    $("payback").textContent = r.payback ? r.payback + (r.payback === 1 ? " month" : " months") : "3년 기준";
    $("paybackNote").textContent = "영업 현금 대 " + money(s.setup) + " set-up";
    $("year1").textContent = money(r.year1);
    $("year2").textContent = money(r.year2);

    // season table
    var mr = $("monthRows");
    mr.innerHTML = "";
    r.months.forEach(function(m, i){
      var tr = document.createElement("tr");
      var occ = m.peak ? s.peakOcc : s.lowOcc;
      var cells = [MONTHS[i] + (m.peak ? " · 성수기" : " · 여름"),
        String(Math.round(m.nights)), money(m.peak ? s.peakRate : s.lowRate), pct(occ*100),
        money(m.rev), money(m.netAfter)];
      cells.forEach(function(c, j){
        var td = document.createElement("td");
        td.textContent = c;
        if (j > 0) td.className = "num " + (j === 5 ? "buycol" : "");
        tr.appendChild(td);
      });
      mr.appendChild(tr);
    });
    var trT = document.createElement("tr"); trT.className = "total";
    ["Year", "365", "—", pct(blended), money(r.gross), money(r.opCash)].forEach(function(c, j){
      var td = document.createElement("td");
      td.textContent = c;
      if (j > 0) td.className = "num " + (j === 5 ? "buycol" : "");
      trT.appendChild(td);
    });
    mr.appendChild(trT);

    // break-even table
    var sr = $("sensRows");
    sr.innerHTML = "";
    [0.5, 0.6, 0.7, 0.79, 0.85, 0.9, 1.0].forEach(function(o){
      var rr = compute(Object.assign({}, s, {peakOcc:o, lowOcc:o}));
      var tr = document.createElement("tr");
      if (r.be !== null && Math.abs(o - r.be) < 0.03) tr.className = "be-row";
      var cells = [pct(o*100), money(rr.gross), money(rr.net), money(rr.ltNet),
        Math.abs(rr.diff) < 60 ? "level" : signed(rr.diff)];
      cells.forEach(function(c, j){
        var td = document.createElement("td");
        td.textContent = c;
        if (j > 0) td.className = "num " + (j === 4 ? (rr.diff >= 0 ? "buycol" : "rentcol") : "");
        tr.appendChild(td);
      });
      sr.appendChild(tr);
    });

    if (r.be !== null && r.be <= 1){
      $("beVerdict").innerHTML = "채우면 <b>" + pct(r.be*100) + "</b> of the calendar at these rates and the short-let matches the lease. At 50% it is <b>" + money(Math.abs(compute(Object.assign({}, s, {peakOcc:0.5, lowOcc:0.5})).diff)) + "</b> behind; at 100% the short-let is <b>" + money(Math.abs(compute(Object.assign({}, s, {peakOcc:1, lowOcc:1})).diff)) + "</b> ahead. A hotel-grade building that forbids holiday-home use, or an SPA that does, resets all of this to zero.";
    } else {
      $("beVerdict").innerHTML = "이 비용으로는 <b>100% 점유율</b>에서도 연간 임대에 닿지 않습니다 — <b>" + money(Math.abs(r.shortfall||0)) + "</b> short. Cut the platform fee, drop the manager or raise the nightly rate before you list.";
    }

    updateHash(s);
  }

  function updateHash(s){
    var parts = [
      "em=" + s.emirate, "r=" + s.rooms, "lt=" + Math.round(s.ltRent), "pr=" + s.peakRate,
      "po=" + Math.round(s.peakOcc*100), "lr=" + s.lowRate, "lo=" + Math.round(s.lowOcc*100),
      "mg=" + s.mgmt, "pf=" + s.platform, "cl=" + s.cleaning, "st=" + s.stay, "su=" + s.supplies,
      "sf=" + Math.round(s.setup), "sy=" + s.setupYears, "ut=" + s.utilities, "sc=" + Math.round(s.service),
      "mp=" + s.maintPct, "ins=" + s.insurance, "lm=" + s.ltMgmt, "dm=" + s.dirham,
      "wa=" + (s.waiver?1:0), "pt=" + (s.pass?1:0)
    ];
    try { history.replaceState(null, "", "#" + parts.join("&")); } catch(e){}
  }

  function readHash(){
    if (!location.hash || location.hash.length < 4) return;
    var q = {};
    location.hash.slice(1).split("&").forEach(function(kv){
      var p = kv.split("=");
      if (p.length === 2) q[p[0]] = decodeURIComponent(p[1]);
    });
    var map = {lt:"ltRent", pr:"peakRate", po:"peakOcc", lr:"lowRate", lo:"lowOcc", mg:"mgmt",
      pf:"platform", cl:"cleaning", st:"stay", su:"supplies", sf:"setup", sy:"setupYears",
      ut:"utilities", sc:"service", mp:"maintPct", ins:"insurance", lm:"ltMgmt"};
    Object.keys(map).forEach(function(k){ if (q[k] !== undefined) $(map[k]).value = q[k]; });
    if (q.em === "abudhabi" || q.em === "dubai") state.emirate = q.em;
    if (q.r !== undefined) state.rooms = clamp(parseInt(q.r,10)||0, 0, 3);
    if (q.dm !== undefined) state.dirham = parseInt(q.dm,10) === 15 ? 15 : 10;
    if (q.wa !== undefined) state.waiver = q.wa === "1";
    if (q.pt !== undefined) state.pass = q.pt === "1";
  }

  function syncSegs(){
    setPressed("[data-em]", "data-em", state.emirate);
    setPressed("[data-rooms]", "data-rooms", state.rooms);
    setPressed("[data-dirham]", "data-dirham", state.dirham);
    $("waiverTog").setAttribute("aria-checked", String(state.waiver));
    $("passTog").setAttribute("aria-checked", String(state.pass));
    var dash = $("dirhamSeg");
    if (dash) dash.style.opacity = state.emirate === "dubai" ? "1" : ".45";
  }

  function toast(msg){
    var t = $("toast");
    t.textContent = msg;
    t.classList.add("on");
    setTimeout(function(){ t.classList.remove("on"); }, 2200);
  }

  document.addEventListener("click", function(e){
    var b = e.target.closest ? e.target.closest("button") : null;
    if (!b) return;
    if (b.hasAttribute("data-em")){ state.emirate = b.getAttribute("data-em"); syncSegs(); render(); }
    else if (b.hasAttribute("data-rooms")){ state.rooms = parseInt(b.getAttribute("data-rooms"),10)||0; syncSegs(); render(); }
    else if (b.hasAttribute("data-dirham")){ state.dirham = parseInt(b.getAttribute("data-dirham"),10)||10; syncSegs(); render(); }
    else if (b.id === "waiverTog"){ state.waiver = !state.waiver; syncSegs(); render(); }
    else if (b.id === "passTog"){ state.pass = !state.pass; syncSegs(); render(); }
    else if (b.classList.contains("chip") && b.hasAttribute("data-set")){
      var kv = b.getAttribute("data-set").split(":");
      $(kv[0]).value = kv[1];
      render();
    }
    else if (b.id === "shareBtn"){
      var url = location.href.split("#")[0] + location.hash;
      if (navigator.share){ navigator.share({title:"Holiday home vs annual lease", url:url}).catch(function(){}); }
      else if (navigator.clipboard){ navigator.clipboard.writeText(url).then(function(){ toast("Link copied"); }, function(){ toast(url); }); }
      else { toast(url); }
    }
    else if (b.id === "copyBtn"){
      var u2 = location.href.split("#")[0] + location.hash;
      if (navigator.clipboard){ navigator.clipboard.writeText(u2).then(function(){ toast("Link copied"); }, function(){ toast(u2); }); }
      else toast(u2);
    }
    else if (b.id === "resetBtn"){
      location.hash = "";
      location.reload();
    }
  });

  ["ltRent","peakRate","peakOcc","lowRate","lowOcc","mgmt","platform","cleaning","stay","supplies",
   "setup","setupYears","utilities","service","maintPct","insurance","ltMgmt"].forEach(function(id){
    var el = $(id);
    if (el){ el.addEventListener("input", render); el.addEventListener("change", render); }
  });

  readHash();
  syncSegs();
  render();
  $("year").textContent = String(new Date().getFullYear());
})();
