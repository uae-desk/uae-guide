
(function(){
  "use strict";
  /* ---------- published rates, read 9 December 2026 ---------- */
  var RATES = {
    dewa: {
      elec: [[2000,0.23],[4000,0.28],[6000,0.32],[Infinity,0.38]],
      water: [[27,7.70],[54,8.80],[Infinity,10.12]],
      fuelElec: 0.06, fuelWater: 1.10, meterE: 5, meterW: 5, vat: 0.05,
      sewerPerM3: 0.002 * 219.9692
    },
    addc: {
      elecGreen: 0.268, elecRed: 0.305, waterGreen: 7.84, waterRed: 10.41,
      allowKwhFlat: 20, allowKwhVilla: 200, allowM3Flat: 0.7, allowM3Villa: 5
    },
    chiller: {
      dubai: { cap: 62.50, cons: 0.568, meter: 30 },
      abudhabi: { cap: 81.435, cons: 0.299, meter: 53.38 },
      vat: 0.05
    },
    housing: { rate: 0.05, abuMin: 450 },
    reg: { dubai: 178, abudhabi: 50 },
    internet: 389 * 1.05,
    mobile: 125 * 1.05,
    fuelPrice: 4.04
  };
  var HOMES = {
    studio:  { label:"studio",       kwhW:500,  kwhS:1100, m3W:5,  m3S:9,  rt:4,  rthW:150, rthS:550 },
    "1br":   { label:"1-bedroom",    kwhW:700,  kwhS:1500, m3W:7,  m3S:12, rt:5,  rthW:200, rthS:700 },
    "2br":   { label:"2-bedroom",    kwhW:1000, kwhS:2100, m3W:10, m3S:17, rt:7,  rthW:280, rthS:950 },
    "3br":   { label:"3-bedroom",    kwhW:1400, kwhS:2800, m3W:14, m3S:24, rt:9,  rthW:350, rthS:1200 },
    "villa3":{ label:"3베드 빌라",  kwhW:2400, kwhS:4800, m3W:25, m3S:45, rt:12, rthW:500, rthS:1700 },
    "villa4":{ label:"4베드 빌라",  kwhW:3000, kwhS:6000, m3W:32, m3S:58, rt:14, rthW:600, rthS:2100 }
  };
  var RENTS = {
    dubai:    { studio:40000, "1br":58000, "2br":76000, "3br":118000, villa3:150000, villa4:205000 },
    abudhabi: { studio:50000, "1br":68000, "2br":98000, "3br":139000, villa3:160000, villa4:200000 }
  };
  var SCHOOL = {
    dubai:    { budget:17500, mid:44000, premium:72000 },
    abudhabi: { budget:11500, mid:33000, premium:58500 }
  };
  var SCHOOL_LABEL = { budget:"저렴한 편 학교", mid:"중간 수준 학교", premium:"프리미엄 학교" };
  var BUS_FEE = 5000, EXTRAS = 3000;
  var GROUP_LABEL = { housing:"Housing", utilities:"Utilities", school:"Education", transport:"Transport", living:"식비·생활" };
  var GROUP_COLOR = { housing:"#f5c26b", utilities:"#5eead4", school:"#a78bfa", transport:"#60a5fa", living:"#8fa3b5" };

  var $ = function(id){ return document.getElementById(id); };
  var nf = new Intl.NumberFormat("en-US", { maximumFractionDigits:0 });
  function money(n){ var r = Math.round(n); return (r < 0 ? "−AED " : "AED ") + nf.format(Math.abs(r)); }
  function signed(n){ var r = Math.round(n); return (r < 0 ? "−AED " : "+AED ") + nf.format(Math.abs(r)); }
  function pct(v){ return (Math.round(v*1000)/10) + "%"; }
  function num(v, d){ var n = typeof v === "number" ? v : parseFloat(v); return isFinite(n) ? n : d; }
  function clamp(v, lo, hi){ return Math.min(hi, Math.max(lo, v)); }
  function val(id, dflt){ var el = $(id); if (!el) return dflt; var raw = el.value; if (raw === "" || raw === null) return dflt; var v = parseFloat(raw); return isFinite(v) ? v : dflt; }

  /* ---------- the model ---------- */
  function slab(units, table){
    var left = units, out = 0, prev = 0;
    for (var i = 0; i < table.length; i++){
      var cap = table[i][0], rate = table[i][1];
      var take = Math.min(left, cap - prev);
      if (take > 0){ out += take * rate; left -= take; }
      prev = cap;
      if (left <= 0) break;
    }
    return out;
  }
  function dewaMonth(kwh, m3){
    var e = slab(kwh, RATES.dewa.elec) + kwh * RATES.dewa.fuelElec;
    var w = slab(m3, RATES.dewa.water) + m3 * RATES.dewa.fuelWater;
    var fixed = RATES.dewa.meterE + RATES.dewa.meterW;
    var vat = (e + w + fixed) * RATES.dewa.vat;
    var sewer = m3 * RATES.dewa.sewerPerM3;
    return { elec:e, water:w, vat:vat, sewer:sewer, total:e + w + fixed + vat + sewer };
  }
  function addcMonth(kwh, m3, villa){
    var a = RATES.addc, days = 30;
    var allowKwh = (villa ? a.allowKwhVilla : a.allowKwhFlat) * days;
    var allowM3 = (villa ? a.allowM3Villa : a.allowM3Flat) * days;
    var e = Math.min(kwh, allowKwh) * a.elecGreen + Math.max(0, kwh - allowKwh) * a.elecRed;
    var w = Math.min(m3, allowM3) * a.waterGreen + Math.max(0, m3 - allowM3) * a.waterRed;
    return { elec:e, water:w, vat:0, sewer:0, total:e + w };
  }
  function chiller(em, home, free){
    if (free) return 0;
    var t = RATES.chiller[em], h = HOMES[home];
    var w = (h.rt * t.cap + h.rthW * t.cons + t.meter) * (1 + RATES.chiller.vat);
    var s = (h.rt * t.cap + h.rthS * t.cons + t.meter) * (1 + RATES.chiller.vat);
    return (w + s) / 2;
  }

  function compute(s){
    var em = s.em === "abudhabi" ? "abudhabi" : "dubai";
    var home = HOMES[s.home] ? s.home : "2br";
    var h = HOMES[home];
    var villa = home.indexOf("villa") === 0;
    var rent = Math.max(0, num(s.rent, 0));
    var adults = clamp(Math.round(num(s.adults, 2)), 1, 6);
    var kids = clamp(Math.round(num(s.kids, 0)), 0, 8);
    var feePerKid = (s.schoolFee !== null && s.schoolFee !== undefined && s.schoolFee !== "")
      ? Math.max(0, num(s.schoolFee, 0)) : (SCHOOL[em][s.tier] || SCHOOL[em].mid);

    var lines = [], g = { housing:0, utilities:0, school:0, transport:0, living:0 };
    function add(group, label, v, ind){
      v = isFinite(v) ? v : 0;
      lines.push({ g:group, l:label, v:v, ind:!!ind });
      g[group] += v;
    }

    /* Housing */
    var feeYear = RATES.housing.rate * rent;
    if (em === "abudhabi") feeYear = Math.max(feeYear, RATES.housing.abuMin);
    add("housing", "Rent", rent / 12);
    add("housing", (em === "dubai" ? "주거세 5%" : "시 수수료 5%"), feeYear / 12, true);
    add("housing", (em === "dubai" ? "Ejari" : "Tawtheeq"), RATES.reg[em] / 12, true);

    /* Utilities */
    var uW = em === "dubai" ? dewaMonth(h.kwhW, h.m3W) : addcMonth(h.kwhW, h.m3W, villa);
    var uS = em === "dubai" ? dewaMonth(h.kwhS, h.m3S) : addcMonth(h.kwhS, h.m3S, villa);
    var utilAvg = (uW.total + uS.total) / 2;
    var chillAvg = chiller(em, home, !!s.chillerFree);
    var gas = Math.max(0, num(s.gas, villa ? 120 : 60));
    add("utilities", "Electricity, water" + (em === "dubai" ? ", 부가세 & 하수" : ""), utilAvg);
    add("utilities", "지역냉방" + (s.chillerFree ? " (in rent)" : ""), chillAvg, true);
    add("utilities", "가정용 인터넷 250Mbps", RATES.internet, true);
    add("utilities", "Mobile, " + adults + (adults > 1 ? " lines" : " line"), RATES.mobile * adults, true);
    add("utilities", "Gas", gas, true);

    /* Education */
    var busAdd = s.bus ? BUS_FEE : 0;
    add("school", "Tuition, " + kids + (kids === 1 ? " child" : " children"), kids * feePerKid / 12);
    add("school", "버스 및 부대비용", kids * (busAdd + EXTRAS) / 12, true);

    /* Transport */
    var km = Math.max(0, num(s.km, 1200));
    var fuel = km * clamp(num(s.litersPer100, 9), 1, 40) / 100 * RATES.fuelPrice;
    var cars = clamp(Math.round(num(s.cars, 1)), 0, 6);
    var tolls = Math.max(0, num(s.tolls, em === "dubai" ? 200 : 100));
    var parking = Math.max(0, num(s.parking, em === "dubai" ? 120 : 0));
    var mode = s.carMode || "own";
    if (mode === "transit"){
      add("transport", "지하철·버스 정기권", Math.max(0, num(s.transit, em === "dubai" ? 350 : 200)));
      cars = 0;
    } else if (mode === "rent"){
      add("transport", "장기 렌트, " + cars + (cars === 1 ? " car" : " cars"), cars * 1900);
      add("transport", "Fuel", cars * fuel, true);
      add("transport", "통행료·주차", cars * tolls + parking, true);
    } else {
      add("transport", "Fuel", cars * fuel);
      add("transport", "Insurance, registration, servicing", cars * (2700 + 400 + 2400 + 800) / 12, true);
      add("transport", "통행료·주차", cars * tolls + parking, true);
    }

    /* Food and living */
    var groceries = Math.max(0, num(s.groceries, adults * 1000 + kids * 600));
    var dining = Math.max(0, num(s.dining, adults * 350 + kids * 150));
    var help = Math.max(0, num(s.help, 0));
    var misc = Math.max(0, num(s.misc, adults * 300 + kids * 200));
    add("living", "Groceries", groceries);
    add("living", "외식", dining, true);
    add("living", "가사도우미", help, true);
    add("living", "Clothes, health, hobbies", misc, true);

    var total = g.housing + g.utilities + g.school + g.transport + g.living;
    var salary = Math.max(0, num(s.salary, 0));
    var save = salary - total;

    return {
      em:em, home:home, rent:rent, adults:adults, kids:kids, feePerKid:feePerKid,
      bus:!!s.bus, total:total, year:total * 12, salary:salary, save:save,
      saveYear:save * 12, rate: salary > 0 ? save / salary : 0,
      salaryFor20: total / 0.8, groups:g, lines:lines, cars:cars
    };
  }

  /* ---------- rendering ---------- */
  var state = { em:"abudhabi", tier:"mid", carMode:"own", chillerFree:false, bus:true, preset:"family" };

  function isNum(el){ return el && String(el.value).trim() !== "" && isFinite(parseFloat(el.value)); }

  function readInputs(){
    var homeSel = $("home");
    return {
      em: state.em,
      home: homeSel ? homeSel.value : "villa4",
      rent: isNum($("rent")) ? parseFloat($("rent").value) : 0,
      adults: isNum($("adults")) ? parseFloat($("adults").value) : 2,
      kids: isNum($("kids")) ? parseFloat($("kids").value) : 0,
      carMode: state.carMode,
      cars: isNum($("cars")) ? parseFloat($("cars").value) : 1,
      km: isNum($("km")) ? parseFloat($("km").value) : 1200,
      tolls: isNum($("tolls")) ? parseFloat($("tolls").value) : 0,
      parking: isNum($("parking")) ? parseFloat($("parking").value) : 0,
      transit: isNum($("transit")) ? parseFloat($("transit").value) : 200,
      tier: state.tier,
      schoolFee: isNum($("schoolFee")) ? parseFloat($("schoolFee").value) : null,
      bus: state.bus,
      groceries: isNum($("groceries")) ? parseFloat($("groceries").value) : 0,
      dining: isNum($("dining")) ? parseFloat($("dining").value) : 0,
      help: isNum($("help")) ? parseFloat($("help").value) : 0,
      misc: isNum($("misc")) ? parseFloat($("misc").value) : 0,
      gas: isNum($("gas")) ? parseFloat($("gas").value) : 0,
      litersPer100: isNum($("liters")) ? parseFloat($("liters").value) : 9,
      salary: isNum($("salary")) ? parseFloat($("salary").value) : 0,
      chillerFree: state.chillerFree
    };
  }

  function drawDonut(r){
    var svg = $("donut");
    if (!svg) return;
    var cx = 100, cy = 100, rad = 66, sw = 26, C = 2 * Math.PI * rad;
    var order = ["housing","utilities","school","transport","living"];
    var out = ['<circle cx="100" cy="100" r="'+rad+'" fill="none" stroke="#141f2a" stroke-width="'+sw+'"/>'];
    var total = r.total > 0 ? r.total : 1;
    var off = 0;
    order.forEach(function(k){
      var v = r.groups[k];
      if (v <= 0) return;
      var len = C * v / total;
      var gap = Math.min(len * 0.12, 5);
      out.push('<circle cx="100" cy="100" r="'+rad+'" fill="none" stroke="'+GROUP_COLOR[k]+'" stroke-width="'+sw+
        '" stroke-dasharray="'+Math.max(0.1, len - gap).toFixed(2)+' '+(C - Math.max(0.1, len - gap)).toFixed(2)+
        '" stroke-dashoffset="'+(-off).toFixed(2)+'" transform="rotate(-90 100 100)" stroke-linecap="butt"/>');
      off += len;
    });
    out.push('<text x="100" y="94" text-anchor="middle" fill="#e9f0f6" font-family="ui-monospace,Menlo,monospace" font-size="19" font-weight="700">'+nf.format(Math.round(r.total))+'</text>');
    out.push('AED / 월');
    svg.innerHTML = out.join("");
    svg.setAttribute("aria-label", "월 지출 " + money(r.total) + ": 주거 " + money(r.groups.housing) +
      ", 공과금 " + money(r.groups.utilities) + ", 교육 " + money(r.groups.school) +
      ", 교통 " + money(r.groups.transport) + ", 식비·생활 " + money(r.groups.living));
    var lg = $("legend");
    if (lg){
      lg.innerHTML = '<span style="width:100%;font-size:10px;letter-spacing:.11em;text-transform:uppercase;color:#6f8598;font-weight:750">지출 비중</span>' + order.map(function(k){
        return '<span><i style="background:'+GROUP_COLOR[k]+'"></i>'+GROUP_LABEL[k]+' '+Math.round(r.groups[k] / total * 100)+'%</span>';
      }).join("");
    }
  }

  function drawBar(r){
    var stack = $("stack"), cap = $("stackCap");
    if (!stack) return;
    var wrap = $("stackWrap");
    var order = ["housing","utilities","school","transport","living"];
    var scale = Math.max(r.total, r.salary, 1);
    var html = "";
    order.forEach(function(k){
      var v = r.groups[k];
      if (v <= 0) return;
      var w = v / scale * 100;
      html += '<div class="sg" style="flex:0 0 '+w.toFixed(3)+'%;background:'+GROUP_COLOR[k]+'" title="'+GROUP_LABEL[k]+' '+money(v)+'">' +
        (w > 9 ? '<span>'+Math.round(w)+'%</span>' : '') + '</div>';
    });
    if (r.save > 0){
      var ws = r.save / scale * 100;
      html += '<div class="sg save" style="flex:0 0 '+ws.toFixed(3)+'%" title="Saved '+money(r.save)+'">' + (ws > 9 ? '<span>저축</span>' : '') + '</div>';
    } else if (r.save < 0){
      var wo = Math.min(100, -r.save / scale * 100);
      html += '<div class="sg over" style="flex:0 0 '+wo.toFixed(3)+'%" title="Short '+money(-r.save)+'">' + (wo > 9 ? '<span>부족</span>' : '') + '</div>';
    }
    var mark = "";
    if (r.salary > 0){
      var p = Math.min(100, r.salary / scale * 100);
      var right = p > 70;
      mark = '<div class="mark" style="left:calc('+p.toFixed(2)+'% - 1px)"><b style="'+(right?'right:0':'left:0')+'">월급</b></div>';
    }
    wrap.innerHTML = '<div class="stack" id="stack">'+html+'</div>' + mark;
    cap.innerHTML = '<span>지출 <b>'+money(r.total)+'</b></span><span>'+(r.save >= 0 ? '저축 <b>'+money(r.save)+'</b>' : '부족 <b>'+money(-r.save)+'</b>')+'</span><span>월급 <b>'+money(r.salary)+'</b></span>';
    if (wrap) wrap.setAttribute("aria-label", "월 지출 " + money(r.total) + " / 월급 " + money(r.salary) +
      " → 남는 돈 " + (r.save >= 0 ? money(r.save) : money(-r.save) + " short"));
  }

  function render(){
    var s = readInputs();
    var r = compute(s);
    var other = s.em === "dubai" ? "abudhabi" : "dubai";
    var o = compute(Object.assign({}, s, { em:other, schoolFee:r.feePerKid, bus:s.bus }));

    $("heroV").textContent = money(r.total);
    $("heroNote").innerHTML = money(r.year) + " 연 · " +
      (r.salary > 0 ? "<b>" + pct(r.total / r.salary) + "</b> / 월급 <b>" + money(r.salary) + "</b> salary" : "월급이 입력되지 않음");
    $("saveV").textContent = money(r.save);
    $("saveNote").textContent = money(r.saveYear) + " a year";
    $("rateV").textContent = pct(r.rate);
    $("needV").textContent = money(r.salaryFor20);
    $("tileSave").className = "tile " + (r.save >= 0 ? "pos" : "neg");
    $("tileRate").className = "tile " + (r.rate >= 0 ? "pos" : "neg");
    $("modeNote").textContent = (r.em === "dubai" ? "Dubai" : "Abu Dhabi") + " · " + HOMES[r.home].label +
      (r.kids > 0 ? " · " + r.kids + (r.kids === 1 ? " child" : " children") : "");

    var diff = Math.round(o.total) - Math.round(r.total);
    $("badgeK").textContent = "같은 집을 다음 지역에서: " + (other === "dubai" ? "Dubai" : "Abu Dhabi");
    $("badgeV").textContent = money(o.total) + " · " + (diff >= 0 ? "+" : "−") + nf.format(Math.abs(diff)) + " a month";
    $("badgeSide").innerHTML = (diff >= 0 ? "+" : "−") + money(Math.abs(diff * 12)) + "<br>a year";
    $("badgeD").textContent = "같은 월세, 같은 가구, 같은 학비 — 요율·수수료·등록비만 달라집니다.";

    var pctHousing = r.total > 0 ? r.groups.housing / r.total : 0;
    var v = $("verdict");
    var share = r.salary > 0 ? r.save / r.salary : 0;
    if (r.save < 0){
      v.innerHTML = "이 가구는 매달 <b>" + money(-r.save) + " 부족</b>합니다. 주거비가 지출의 <b>" + pct(pctHousing) +
        "</b>입니다. 이 정도 차이는 월세를 건드리기 전에 학교 등급 하나나 차 한 대를 줄이면 대개 메워집니다.";
    } else if (share < 0.10){
      v.innerHTML = "월급 <b>" + pct(share) + "</b>이면 한 달이 맞습니다. 다만 월세 인상이나 학비 인상 한 번이면 흔들립니다. 주거비가 지출의 <b>" +
        pct(pctHousing) + "</b>이고, 연 임대료 AED 10,000마다 5% 주거세를 더해 연 AED 10,500이 늘어납니다.";
    } else if (share < 0.25){
      v.innerHTML = "매달 <b>" + pct(share) + "</b> — <b>" + money(r.save) + " 저축</b>, 연 " + money(r.saveYear) +
        ". 주거비가 지출의 <b>" + pct(pctHousing) + "</b>입니다. 저축률 20%가 되려면 이 지출 기준 월급 <b>" + money(r.salaryFor20) + "</b>이 필요합니다.";
    } else {
      v.innerHTML = "월급의 <b>" + pct(share) + "</b>를 저축합니다 — 매달 <b>" + money(r.save) + "</b>. 이곳 가구 대부분이 남기는 것보다 많은 금액입니다. 입력한 월세와 학비가 실제로 계약할 금액인지 확인하세요.";
    }

    var rows = [];
    var order = ["housing","utilities","school","transport","living"];
    order.forEach(function(k){
      if (r.groups[k] <= 0 && k === "school"){ return; }
      rows.push('<tr class="grp"><td>'+GROUP_LABEL[k]+'</td><td class="num">'+money(r.groups[k])+'</td><td class="num">'+money(r.groups[k]*12)+'</td><td class="pct">'+(r.total>0?Math.round(r.groups[k]/r.total*100):0)+'%</td></tr>');
      r.lines.filter(function(l){ return l.g === k; }).forEach(function(l){
        rows.push('<tr><td class="ind">'+l.l+'</td><td class="num">'+money(l.v)+'</td><td class="num">'+money(l.v*12)+'</td><td class="pct">'+(r.total>0?Math.round(l.v/r.total*100):0)+'%</td></tr>');
      });
    });
    rows.push('<tr class="total"><td>총지출</td><td class="num">'+money(r.total)+'</td><td class="num">'+money(r.year)+'</td><td class="pct">100%</td></tr>');
    rows.push('<tr class="save'+(r.save<0?' neg':'')+'"><td>'+(r.save>=0?'Saved':'Short')+'</td><td class="num">'+money(r.save)+'</td><td class="num">'+money(r.saveYear)+'</td><td class="pct">'+pct(r.rate)+'</td></tr>');
    $("rows").innerHTML = rows.join("");

    drawDonut(r);
    drawBar(r);
    syncSegs();
    writeHash(s);
    window.LC_LAST = { s:s, r:r, other:o };
  }

  function setPressed(sel, attr, value){
    var nodes = document.querySelectorAll(sel);
    for (var i=0;i<nodes.length;i++){
      nodes[i].setAttribute("aria-pressed", String(nodes[i].getAttribute(attr) === String(value)));
    }
  }
  function syncSegs(){
    setPressed("[data-em]", "data-em", state.em);
    setPressed("[data-tier]", "data-tier", state.tier);
    setPressed("[data-car]", "data-car", state.carMode);
    setPressed("[data-preset]", "data-preset", state.preset);
    var ct = $("chillerTog"), bt = $("busTog");
    if (ct) ct.setAttribute("aria-checked", String(state.chillerFree));
    if (bt) bt.setAttribute("aria-checked", String(state.bus));
    var kids = isNum($("kids")) ? parseFloat($("kids").value) : 0;
    var tierSeg = document.querySelector("[data-tier]");
    if (tierSeg){ tierSeg.parentNode.style.opacity = kids > 0 ? "1" : ".45"; }
    var carFields = $("carFields"), tollFields = $("tollFields");
    if (carFields) carFields.style.display = state.carMode === "transit" ? "none" : "grid";
    if (tollFields) tollFields.style.display = state.carMode === "transit" ? "none" : "grid";
  }

  /* ---------- presets ---------- */
  var PRESETS = {
    family: { em:"abudhabi", home:"villa4", rent:250000, adults:2, kids:3, carMode:"own", cars:2, km:1200,
      tolls:100, parking:0, tier:"mid", bus:true, help:2250, groceries:3800, dining:1150, misc:1200,
      gas:120, salary:55000, transit:200, schoolFee:"", liters:9, chillerFree:false },
    couple: { em:"dubai", home:"2br", rent:120000, adults:2, kids:0, carMode:"own", cars:1, km:1200,
      tolls:200, parking:120, tier:"mid", bus:false, help:960, groceries:2000, dining:800, misc:600,
      gas:60, salary:42000, transit:350, schoolFee:"", liters:9, chillerFree:false },
    single: { em:"dubai", home:"1br", rent:88000, adults:1, kids:0, carMode:"transit", cars:0, km:0,
      tolls:0, parking:0, tier:"mid", bus:false, help:0, groceries:1000, dining:600, misc:900,
      gas:60, salary:18000, transit:350, schoolFee:"", liters:9, chillerFree:false },
    nomad:  { em:"abudhabi", home:"studio", rent:58000, adults:1, kids:0, carMode:"transit", cars:0, km:0,
      tolls:0, parking:0, tier:"mid", bus:false, help:0, groceries:1100, dining:700, misc:1200,
      gas:60, salary:14000, transit:200, schoolFee:"", liters:9, chillerFree:false }
  };
  function applyPreset(name){
    var p = PRESETS[name];
    if (!p) return;
    state.em = p.em; state.tier = p.tier; state.carMode = p.carMode; state.bus = p.bus;
    state.chillerFree = p.chillerFree; state.preset = name;
    $("home").value = p.home; $("rent").value = p.rent; $("adults").value = p.adults; $("kids").value = p.kids;
    $("cars").value = p.cars; $("km").value = p.km; $("tolls").value = p.tolls; $("parking").value = p.parking;
    $("transit").value = p.transit; $("groceries").value = p.groceries; $("dining").value = p.dining;
    $("help").value = p.help; $("misc").value = p.misc; $("gas").value = p.gas; $("salary").value = p.salary;
    $("schoolFee").value = p.schoolFee; $("liters").value = p.liters;
    render();
  }
  function clearPreset(){ state.preset = ""; }

  /* ---------- sharing ---------- */
  function writeHash(s){
    var parts = ["em="+s.em.substr(0,2), "ho="+s.home, "r="+Math.round(s.rent), "ad="+s.adults, "kd="+s.kids,
      "cm="+s.carMode, "cs="+s.cars, "km="+Math.round(s.km), "tl="+Math.round(s.tolls), "pk="+Math.round(s.parking),
      "tr="+Math.round(s.transit), "ti="+s.tier, "sf="+Math.round(s.schoolFee||0), "bu="+(s.bus?1:0),
      "gr="+Math.round(s.groceries), "dn="+Math.round(s.dining), "hp="+Math.round(s.help), "ms="+Math.round(s.misc),
      "gs="+Math.round(s.gas), "li="+s.litersPer100, "sa="+Math.round(s.salary), "cf="+(s.chillerFree?1:0)];
    try { history.replaceState(null, "", "#" + parts.join("&")); } catch(e){}
  }
  function readHash(){
    if (!location.hash || location.hash.length < 4) return;
    var q = {};
    location.hash.slice(1).split("&").forEach(function(kv){
      var p = kv.split("=");
      if (p.length === 2) q[p[0]] = decodeURIComponent(p[1]);
    });
    state.preset = "";
    if (q.em === "ab" || q.em === "du") state.em = q.em === "du" ? "dubai" : "abudhabi";
    if (q.ho && HOMES[q.ho]) $("home").value = q.ho;
    if (q.r !== undefined) $("rent").value = q.r;
    if (q.ad !== undefined) $("adults").value = q.ad;
    if (q.kd !== undefined) $("kids").value = q.kd;
    if (q.cm === "own" || q.cm === "rent" || q.cm === "transit") state.carMode = q.cm;
    if (q.cs !== undefined) $("cars").value = q.cs;
    if (q.km !== undefined) $("km").value = q.km;
    if (q.tl !== undefined) $("tolls").value = q.tl;
    if (q.pk !== undefined) $("parking").value = q.pk;
    if (q.tr !== undefined) $("transit").value = q.tr;
    if (q.ti && SCHOOL.abudhabi[q.ti]) state.tier = q.ti;
    if (q.sf !== undefined) $("schoolFee").value = (+q.sf > 0 ? q.sf : "");
    if (q.bu !== undefined) state.bus = q.bu === "1";
    if (q.gr !== undefined) $("groceries").value = q.gr;
    if (q.dn !== undefined) $("dining").value = q.dn;
    if (q.hp !== undefined) $("help").value = q.hp;
    if (q.ms !== undefined) $("misc").value = q.ms;
    if (q.gs !== undefined) $("gas").value = q.gs;
    if (q.li !== undefined) $("liters").value = q.li;
    if (q.sa !== undefined) $("salary").value = q.sa;
    if (q.cf !== undefined) state.chillerFree = q.cf === "1";
  }

  function toast(msg){
    var t = $("toast"); t.textContent = msg; t.classList.add("on");
    setTimeout(function(){ t.classList.remove("on"); }, 2200);
  }

  document.addEventListener("click", function(e){
    var b = e.target.closest ? e.target.closest("button") : null;
    if (!b) return;
    if (b.hasAttribute("data-preset")){ applyPreset(b.getAttribute("data-preset")); return; }
    if (b.hasAttribute("data-em")){ state.em = b.getAttribute("data-em"); clearPreset(); render(); return; }
    if (b.hasAttribute("data-tier")){ state.tier = b.getAttribute("data-tier"); clearPreset(); render(); return; }
    if (b.hasAttribute("data-car")){ state.carMode = b.getAttribute("data-car"); clearPreset(); render(); return; }
    if (b.hasAttribute("data-rent")){
      var kind = b.getAttribute("data-rent");
      var home = $("home").value;
      var med = (RENTS[state.em] || RENTS.abudhabi)[home] || 100000;
      var cur = parseFloat($("rent").value) || 0;
      if (kind === "median") $("rent").value = med;
      if (kind === "minus") $("rent").value = Math.max(0, cur - 10000);
      if (kind === "plus") $("rent").value = cur + 10000;
      clearPreset(); render(); return;
    }
    if (b.id === "chillerTog"){ state.chillerFree = !state.chillerFree; clearPreset(); render(); return; }
    if (b.id === "busTog"){ state.bus = !state.bus; clearPreset(); render(); return; }
    if (b.id === "shareBtn"){
      var url = location.href.split("#")[0] + location.hash;
      if (navigator.share){ navigator.share({ title:"UAE 생활비", url:url }).catch(function(){}); }
      else if (navigator.clipboard){ navigator.clipboard.writeText(url).then(function(){ toast("링크 복사됨"); }, function(){ toast(url); }); }
      else toast(url);
      return;
    }
    if (b.id === "copyBtn"){
      var u2 = location.href.split("#")[0] + location.hash;
      if (navigator.clipboard){ navigator.clipboard.writeText(u2).then(function(){ toast("링크 복사됨"); }, function(){ toast(u2); }); }
      else toast(u2);
      return;
    }
    if (b.id === "resetBtn"){ location.hash = ""; location.reload(); }
  });

  ["home","rent","adults","kids","cars","km","tolls","parking","transit","groceries","dining","help",
   "misc","gas","schoolFee","liters","salary"].forEach(function(id){
    var el = $(id);
    if (el){ el.addEventListener("input", function(){ clearPreset(); render(); }); el.addEventListener("change", function(){ clearPreset(); render(); }); }
  });

  window.LC = { compute: compute, state: state, RATES: RATES, HOMES: HOMES, RENTS: RENTS, SCHOOL: SCHOOL, PRESETS: PRESETS };
  readHash();
  syncSegs();
  render();
  $("year").textContent = String(new Date().getFullYear());
})();
