
(function(){
  "use strict";
  var $ = function(id){ return document.getElementById(id); };
  var GRADES = ["FS1","FS2","Y1","Y2","Y3","Y4","Y5","Y6","Y7","Y8","Y9","Y10","Y11","Y12","Y13"];
  var GLABEL = ["FS1 / KG1","FS2 / KG2","Year 1","Year 2","Year 3","Year 4","Year 5","Year 6","Year 7","Year 8","Year 9","Year 10","Year 11","Year 12","Year 13"];
  var SHAPE = [0,.10,.35,.36,.38,.40,.42,.48,.55,.58,.64,.75,.80,.92,1];
  var TIERS = {
    dubai:    { budget:{e:11000,t:24000}, mid:{e:32000,t:56000}, premium:{e:52000,t:92000} },
    abudhabi: { budget:{e:8500,t:14500},  mid:{e:25000,t:40500}, premium:{e:45000,t:72000} }
  };
  var TIERLABEL = { budget:"저렴한 편 (인도계 · MOE)", mid:"중간 (영국계 · 미국계)", premium:"프리미엄 (IB · 상위 영국계)" };
  var ENAME = { dubai:"Dubai", abudhabi:"Abu Dhabi" };
  var AY = ["2026-27","2027-28","2028-29","2029-30","2030-31"];
  var YEARS = 5;
  var COL = { tuition:"#5eead4", bus:"#f5c26b", extras:"#a78bfa", oneoff:"#f472b6", disc:"#4ade80", allow:"#60a5fa" };

  var state = {
    emirate:"dubai", tier:"mid", count:3, amode:"perchild",
    kids:[ {grade:"Y2",bus:"return",fee:null}, {grade:"Y2",bus:"return",fee:null}, {grade:"FS2",bus:"return",fee:null}, {grade:"Y1",bus:"return",fee:null} ]
  };

  function feeBase(emirate, tier, gi){
    var b = TIERS[emirate][tier];
    var v = b.e + (b.t - b.e) * SHAPE[Math.max(0, Math.min(14, gi))];
    return Math.round(v/10)*10;
  }
  function num(id, dflt){
    var el = $(id); if(!el) return dflt;
    var v = parseFloat(el.value);
    return isFinite(v) ? v : dflt;
  }
  function compute(){
    var em = state.emirate, tier = state.tier;
    var per = num("allowPer",30000), famCap = num("allowCap",90000);
    var covPct = Math.max(0, Math.min(100, num("allowCov",100)))/100;
    var covered = parseInt(($("allowKids")||{}).value || "4",10);
    var scope = ($("allowScope")||{}).value || "tuition";
    var sib = [0, num("sib2",5)/100, num("sib3",10)/100, num("sib4",15)/100];
    var busFee = num("busFee",5000), extras = num("extras",1500);
    var esc = Math.max(0, Math.min(10, num("esc",2)))/100;
    var one = num("oApp",0)+num("oUniform",0)+num("oBooks",0)+num("oDevice",0)+num("oOther",0);
    var salary = Math.max(0, num("salary",35000));
    var kids = state.kids.slice(0, state.count);

    // enrolment rank: eldest first
    var order = kids.map(function(k,i){ return i; }).sort(function(a,b){
      return GRADES.indexOf(kids[b].grade) - GRADES.indexOf(kids[a].grade);
    });
    var rank = {}; order.forEach(function(ci, r){ rank[ci] = r; });

    var years = [];
    for(var y=0; y<YEARS; y++){
      var g = {tuition:0, disc:0, bus:0, extras:0, oneoff:0, allow:0};
      var perKid = [];
      kids.forEach(function(k, ci){
        var gi = GRADES.indexOf(k.grade) + y;
        if(gi > 14){ perKid.push({tuition:0,disc:0,bus:0,extras:0,oneoff:0,allow:0,gi:gi}); return; }
        var base = (k.fee && k.fee > 0) ? k.fee : feeBase(em, tier, gi);
        var t = base * Math.pow(1+esc, y);
        var rate = rank[ci] >= 1 ? sib[Math.min(3, rank[ci])] : 0;
        var disc = t * rate;
        var b = k.bus === "none" ? 0 : (k.bus === "oneway" ? Math.round(busFee*0.7) : busFee);
        b = b * Math.pow(1+esc, y);
        var e = extras * Math.pow(1+esc, y);
        var o = y === 0 ? one : 0;
        var elig = (t - disc) + (scope === "tuition_bus" || scope === "all" ? b : 0) + (scope === "all" ? e : 0);
        var cap = state.amode === "family" ? Infinity : per;
        var al = rank[ci] < covered ? Math.min(cap, elig * covPct) : 0;
        var pc = {tuition:t, disc:disc, bus:b, extras:e, oneoff:o, allow:al, gi:gi};
        perKid.push(pc);
        g.tuition += t; g.disc += disc; g.bus += b; g.extras += e; g.oneoff += o;
      });
      if(state.amode === "family"){
        var run = 0;
        perKid.forEach(function(pc){ var take = Math.min(pc.allow, Math.max(0, famCap - run)); run += take; pc.allow = take; });
      }
      g.allow = perKid.reduce(function(s,pc){ return s+pc.allow; }, 0);
      var gross = g.tuition - g.disc + g.bus + g.extras + g.oneoff;
      years.push({y:y, gross:gross, allow:g.allow, net:Math.max(0, gross - g.allow), parts:g, kids:perKid});
    }
    var total = years.reduce(function(a,r){ return {gross:a.gross+r.gross, allow:a.allow+r.allow, net:a.net+r.net, tuition:a.tuition+r.parts.tuition, disc:a.disc+r.parts.disc, bus:a.bus+r.parts.bus, extras:a.extras+r.parts.extras, oneoff:a.oneoff+r.parts.oneoff}; }, {gross:0,allow:0,net:0,tuition:0,disc:0,bus:0,extras:0,oneoff:0});
    var peak = years[0];
    years.forEach(function(r){ if(r.gross > peak.gross) peak = r; });
    return {years:years, total:total, peak:peak, salary:salary, kids:kids, one:one, esc:esc};
  }

  function kc(v){
    if(v >= 1000000) return (v/1000000).toFixed(1).replace(/\.0$/,"") + "m";
    if(v >= 1000) return Math.round(v/1000) + "k";
    return String(Math.round(v));
  }
  function aed(v){ return "AED " + Math.round(v).toLocaleString("en-US"); }
  function k(v){ return Math.round(v).toLocaleString("en-US"); }

  /* ---------- inputs ---------- */
  function buildKids(){
    var box = $("kids");
    var html = "";
    for(var i=0;i<state.count;i++){
      var kid = state.kids[i] || {grade:"FS1",bus:"return",fee:null};
      state.kids[i] = kid;
      html += '<div class="kid" data-kid="'+i+'">'+
        '<div class="kid-h"><b>Child '+(i+1)+'</b><span class="auto" data-auto="'+i+'">—</span></div>'+
        '<div class="two">'+
          '<label class="field"><span>Year group in 2026-27</span><span class="inp"><select data-k="grade" data-i="'+i+'">'+
            GRADES.map(function(g,gi){ return '<option value="'+g+'"'+(kid.grade===g?' selected':'')+'>'+GLABEL[gi]+'</option>'; }).join("")+
          '</select></span></label>'+
          '<label class="field"><span>School bus</span><span class="inp"><select data-k="bus" data-i="'+i+'">'+
            '<option value="return"'+(kid.bus==="return"?' selected':'')+'>왕복</option>'+
            '<option value="oneway"'+(kid.bus==="oneway"?' selected':'')+'>편도</option>'+
            '<option value="none"'+(kid.bus==="none"?' selected':'')+'>버스 없음</option>'+
          '</select></span></label>'+
        '</div>'+
        '<label class="field"><span>Tuition if you have the sheet <em>blank = tier figure</em></span><span class="inp"><i>AED</i><input data-k="fee" data-i="'+i+'" type="number" inputmode="numeric" min="0" step="100" value="'+(kid.fee?kid.fee:'')+'" placeholder="자동"></span></label>'+
      '</div>';
    }
    box.innerHTML = html;
  }

  function syncSegs(){
    var map = [
      ["[data-emirate]", "emirate", state.emirate],
      ["[data-tier]", "tier", state.tier],
      ["[data-count]", "count", String(state.count)],
      ["[data-amode]", "amode", state.amode]
    ];
    map.forEach(function(m){
      Array.prototype.forEach.call(document.querySelectorAll(m[0]), function(b){
        var v = b.getAttribute("data-"+m[1]);
        b.setAttribute("aria-pressed", v === m[2] ? "true" : "false");
      });
    });
    var hint = $("allowHint");
    if(hint) hint.textContent = state.amode === "family" ? "가족 모드에서는 사용 안 함" : "a year";
    var tn = $("tierNote");
    if(tn){
      var b = TIERS[state.emirate][state.tier];
      tn.textContent = "FS1 " + aed(b.e) + " → Year 13 " + aed(b.t) + " in " + ENAME[state.emirate] + ". 아래에서 학교 실제 금액으로 바꾸세요.";
    }
  }

  /* ---------- render ---------- */
  function render(){
    var r = compute();
    syncSegs();

    $("fiveNet").textContent = aed(r.total.net);
    $("fiveSub").textContent = "Bill " + aed(r.total.gross) + " · 수당 지급 " + aed(r.total.allow)
      + " (" + Math.round(r.total.allow / Math.max(1,r.total.gross) * 100) + "%)";
    $("y1Gross").textContent = aed(r.years[0].gross);
    $("y1Net").textContent = "내 부담 " + aed(r.years[0].net) + " (수당 반영 후)";
    var pk = r.peak;
    $("peakV").textContent = AY[pk.y];
    $("peakM").textContent = aed(pk.gross) + " 청구서 · " + aed(pk.net) + " net";
    $("modeNote").textContent = ENAME[state.emirate] + " · " + state.tier + " · " + state.count + (state.count>1?" children":" child");

    // warning
    var w = $("warnText");
    var pkShare = r.salary > 0 ? pk.net / r.salary : 0;
    var pkMonths = r.salary > 0 ? (pk.net / r.salary).toFixed(1) : "—";
    var grow = r.years[YEARS-1].gross / r.years[0].gross - 1;
    var txt = "<b>" + AY[pk.y] + "이 가장 비쌉니다: " + aed(pk.gross) + "</b> — " +
      Math.round(grow*100) + "% (첫해 대비), 학년이 올라가서입니다. 수당을 받고도 " +
      "<span class='num'>" + aed(pk.net) + "</span>" + (r.salary>0 ? " 를 내야 하고, 이는 <b>" + pkMonths + " 개월치 월급</b>입니다 (연봉의 " + Math.round(pk.net/(r.salary*12)*100) + "%)." : ".");
    w.innerHTML = txt;

    // table
    var rows = "";
    r.years.forEach(function(y){
      rows += "<tr><td>" + AY[y.y] + "</td><td class='tl'>" + k(y.net) + "</td><td>" + k(y.parts.tuition) + "</td><td>" + k(y.parts.bus + y.parts.extras + y.parts.oneoff) + "</td><td class='neg'>−" + k(y.parts.disc) + "</td><td class='neg'>−" + k(y.parts.allow) + "</td></tr>";
    });
    rows += "<tr class='total'><td>Five years</td><td class='tl'>" + k(r.total.net) + "</td><td>" + k(r.total.tuition) + "</td><td>" + k(r.total.bus + r.total.extras + r.total.oneoff) + "</td><td class='neg'>−" + k(r.total.disc) + "</td><td class='neg'>−" + k(r.total.allow) + "</td></tr>";
    $("yearRows").innerHTML = rows;

    // deposit note (cash timing, not cost)
    var depPct = Math.max(0, Math.min(15, num("depPct",5)))/100;
    var depCash = depPct * r.years[0].parts.tuition;
    var escNow = num("esc", 2);
    Array.prototype.forEach.call(document.querySelectorAll("[data-esc]"), function(b){
      b.setAttribute("aria-pressed", Math.abs(parseFloat(b.getAttribute("data-esc")) - escNow) < 0.005 ? "true" : "false");
    });
    var dn = $("depNote");
    if(dn){
      dn.textContent = (state.emirate === "dubai"
        ? "두바이는 신입 등록금을 학비의 10%, 재등록을 5%로 제한하고 "
        : "아부다비는 등록·재등록을 학비의 5%로 제한하며, ") +
        "둘 다 학비 청구서에서 차감됩니다. " + Math.round(depPct*100) + "%면 학기 전에 약 " + aed(depCash) +
        " 을 내야 합니다. 현금흐름 문제이고 추가 비용이 아니라 아래 합계에는 없습니다.";
    }

    // verdict
    var v = $("verdict");
    var cov = Math.round(r.total.allow / Math.max(1,r.total.gross) * 100);
    var tuiCov = Math.round(r.total.allow / Math.max(1, r.total.tuition - r.total.disc) * 100);
    v.innerHTML = "Over five years the family bill is <span class='num'>" + aed(r.total.gross) + "</span>. The allowance pays " +
      "<span class='num'>" + aed(r.total.allow) + "</span> — <b>" + tuiCov + "% of tuition but only " + cov + "% of the bill</b> — and you find " +
      "<span class='num'>" + aed(r.total.net) + "</span> yourself. Sibling discounts save " + aed(r.total.disc) + " over the five years; one-off joining costs add " + aed(r.total.oneoff) + " in the first.";

    drawFamily(r);
    drawKids(r);

    // per-child auto fee labels
    Array.prototype.forEach.call(document.querySelectorAll("[data-auto]"), function(el){
      var i = parseInt(el.getAttribute("data-auto"),10);
      var kid = state.kids[i];
      el.textContent = (kid.fee ? "your figure " : "auto ") + aed(kid.fee || feeBase(state.emirate, state.tier, GRADES.indexOf(kid.grade)));
    });
    Array.prototype.forEach.call(document.querySelectorAll("input[data-k='fee']"), function(inp){
      var i = parseInt(inp.getAttribute("data-i"),10);
      inp.placeholder = k(feeBase(state.emirate, state.tier, GRADES.indexOf(state.kids[i].grade)));
    });
  }

  /* ---------- chart ---------- */
  function segsFor(parts){
    return [
      {v:parts.tuition, c:COL.tuition, n:"Tuition"},
      {v:parts.bus, c:COL.bus, n:"Bus"},
      {v:parts.extras, c:COL.extras, n:"Extras"},
      {v:parts.oneoff, c:COL.oneoff, n:"Joining"}
    ];
  }
  function negsFor(parts){
    return [
      {v:parts.disc, c:COL.disc, n:"Sibling"},
      {v:parts.allow, c:COL.allow, n:"Allowance"}
    ];
  }
  function drawChart(svg, cols, opts){
    opts = opts || {};
    var W = 760, H = opts.h || 300, padL = 48, padR = 10, padT = 24, padB = 40;
    var plotW = W - padL - padR, plotH = H - padT - padB;
    var maxPos = 0, maxNeg = 0;
    cols.forEach(function(c){
      var p = 0, n = 0;
      c.pos.forEach(function(s){ p += s.v; });
      c.neg.forEach(function(s){ n += s.v; });
      maxPos = Math.max(maxPos, p); maxNeg = Math.max(maxNeg, n);
    });
    maxPos = maxPos || 1; maxNeg = maxNeg || 1;
    var upH = plotH * 0.58, dnH = plotH - upH;
    var scale = Math.max(maxPos / upH, maxNeg / dnH);
    var zeroY = padT + upH;
    var colW = plotW / cols.length;
    var barW = Math.max(10, Math.min(84, colW * 0.56));
    var s = '<title id="'+svg.id+'Title">'+(opts.title||'Bill by year')+'</title>';
    [0.5, 1].forEach(function(f){
      var val = maxPos * f, yy = zeroY - val / scale;
      s += '<line class="grid" x1="'+padL+'" x2="'+(W-padR)+'" y1="'+yy.toFixed(1)+'" y2="'+yy.toFixed(1)+'"/>';
      s += '<text class="yl" x="'+(padL-5)+'" y="'+(yy+3).toFixed(1)+'" text-anchor="end">'+kc(val)+'</text>';
    });
    s += '<line x1="'+padL+'" x2="'+(W-padR)+'" y1="'+zeroY.toFixed(1)+'" y2="'+zeroY.toFixed(1)+'" stroke="#33475a" stroke-width="1"/>';
    s += '<text class="yl" x="'+(padL-5)+'" y="'+(zeroY+3).toFixed(1)+'" text-anchor="end">0</text>';
    cols.forEach(function(c, i){
      var cx = padL + colW*(i+0.5);
      var yUp = zeroY;
      c.pos.forEach(function(seg){
        var h = seg.v / scale;
        if(h > 0.3){
          s += '<rect x="'+(cx-barW/2).toFixed(1)+'" y="'+(yUp-h).toFixed(1)+'" width="'+barW.toFixed(1)+'" height="'+h.toFixed(1)+'" fill="'+seg.c+'" rx="2"><title>'+seg.n+' '+aed(seg.v)+'</title></rect>';
          yUp -= h;
        }
      });
      var yDn = zeroY;
      c.neg.forEach(function(seg){
        var h = seg.v / scale;
        if(h > 0.3){
          s += '<rect x="'+(cx-barW/2).toFixed(1)+'" y="'+yDn.toFixed(1)+'" width="'+barW.toFixed(1)+'" height="'+h.toFixed(1)+'" fill="'+seg.c+'" opacity=".55" rx="2"><title>'+seg.n+' minus '+aed(seg.v)+'</title></rect>';
          yDn += h;
        }
      });
      var labY = zeroY + dnH + 14;
      s += '<text class="cl" x="'+cx.toFixed(1)+'" y="'+labY.toFixed(1)+'" text-anchor="middle">'+c.label+'</text>';
      s += '<text class="cl" x="'+cx.toFixed(1)+'" y="'+(labY+13).toFixed(1)+'" text-anchor="middle" style="font-family:var(--mono);font-size:9px;fill:#6f8598">'+c.sub+'</text>';
      s += '<text class="val" x="'+cx.toFixed(1)+'" y="'+(zeroY-(c.posTotal||0)/scale-5).toFixed(1)+'" text-anchor="middle">'+k(c.posTotal)+'</text>';
    });
    svg.setAttribute("viewBox", "0 0 "+W+" "+H);
    svg.innerHTML = s;
  }
  function drawFamily(r){
    var cols = r.years.map(function(y){
      var parts = y.parts;
      return {
        label: "Year " + (y.y+1), sub: AY[y.y],
        pos: segsFor(parts), neg: [{v:parts.disc,c:COL.disc,n:"Sibling discount"},{v:parts.allow,c:COL.allow,n:"Allowance"}],
        posTotal: parts.tuition + parts.bus + parts.extras + parts.oneoff,
        negTotal: parts.disc + parts.allow
      };
    });
    drawChart($("chartFamily"), cols, {title:"Family school bill, five years", h:300});
    $("legendFamily").innerHTML =
      '<span><i style="background:'+COL.tuition+'"></i>Tuition</span>'+
      '<span><i style="background:'+COL.bus+'"></i>Bus</span>'+
      '<span><i style="background:'+COL.extras+'"></i>Extras</span>'+
      '<span><i style="background:'+COL.oneoff+'"></i>Joining, year 1</span>'+
      '<span><i style="background:'+COL.disc+';opacity:.6"></i>Sibling discount</span>'+
      '<span><i style="background:'+COL.allow+';opacity:.6"></i>Allowance</span>';
  }
  function drawKids(r){
    var box = $("kidsCharts");
    var html = "";
    r.kids.forEach(function(kid, i){
      var cols = r.years.map(function(y){
        var pc = y.kids[i];
        return {
          label: "Y" + (y.y+1), sub: AY[y.y],
          pos: segsFor(pc), neg: [{v:pc.disc,c:COL.disc,n:"Sibling discount"},{v:pc.allow,c:COL.allow,n:"Allowance"}],
          posTotal: pc.tuition + pc.bus + pc.extras + pc.oneoff, negTotal: pc.disc + pc.allow
        };
      });
      var net5 = r.years.reduce(function(s,y){ return s + Math.max(0, y.kids[i].tuition - y.kids[i].disc + y.kids[i].bus + y.kids[i].extras + y.kids[i].oneoff - y.kids[i].allow); }, 0);
      html += '<div class="kc"><h4>Child ' + (i+1) + ' · ' + GLABEL[GRADES.indexOf(kid.grade)] + ' in 2026-27 <span>5 years: ' + aed(net5) + ' to pay</span></h4>'+
              '<svg class="chart" id="chartKid'+i+'" viewBox="0 0 760 210" role="img" aria-label="Child '+(i+1)+' bill by year"></svg></div>';
    });
    box.innerHTML = html;
    r.kids.forEach(function(kid, i){
      var cols = r.years.map(function(y){
        var pc = y.kids[i];
        return {
          label: "Y" + (y.y+1), sub: AY[y.y],
          pos: segsFor(pc), neg: [{v:pc.disc,c:COL.disc,n:"Sibling discount"},{v:pc.allow,c:COL.allow,n:"Allowance"}],
          posTotal: pc.tuition + pc.bus + pc.extras + pc.oneoff, negTotal: pc.disc + pc.allow
        };
      });
      drawChart($("chartKid"+i), cols, {title:"Child "+(i+1)+" bill by year", h:210});
    });
  }

  /* ---------- share ---------- */
  function encode(){
    var q = new URLSearchParams();
    q.set("e", state.emirate); q.set("t", state.tier); q.set("am", state.amode);
    q.set("k", state.kids.slice(0,state.count).map(function(k){ return k.grade + (k.bus==="return"?"r":k.bus==="oneway"?"o":"n") + (k.fee?":"+k.fee:""); }).join(","));
    ["allowPer","allowCap","allowCov","allowKids","allowScope","sib2","sib3","sib4","busFee","extras","esc","salary","oApp","oUniform","oBooks","oDevice","oOther"].forEach(function(id){
      if($(id)) q.set(id, $(id).value);
    });
    return q.toString();
  }
  function decode(){
    var q = new URLSearchParams(location.search);
    if(!q.get("e")) return;
    state.emirate = q.get("e") === "abudhabi" ? "abudhabi" : "dubai";
    state.tier = ["budget","mid","premium"].indexOf(q.get("t")) >= 0 ? q.get("t") : "mid";
    var ks = (q.get("k")||"").split(",").filter(Boolean);
    if(ks.length){
      state.kids = ks.slice(0,4).map(function(s){
        var m = s.match(/^([A-Z0-9]+)([ron])(?::(\d+))?$/);
        if(!m) return {grade:"FS1",bus:"return",fee:null};
        return {grade: m[1], bus: m[2]==="r"?"return":m[2]==="o"?"oneway":"none", fee: m[3]?parseInt(m[3],10):null};
      });
      while(state.kids.length < 4) state.kids.push({grade:"FS1",bus:"return",fee:null});
      state.count = Math.min(4, ks.length);
    }
    ["allowPer","allowCap","allowCov","allowKids","allowScope","sib2","sib3","sib4","busFee","extras","esc","salary","oApp","oUniform","oBooks","oDevice","oOther"].forEach(function(id){
      if($(id) && q.get(id) !== null) $(id).value = q.get(id);
    });
    if(q.get("am")) state.amode = q.get("am");
  }
  function toast(msg){
    var t = $("toast"); t.textContent = msg; t.classList.add("on");
    setTimeout(function(){ t.classList.remove("on"); }, 2200);
  }

  /* ---------- events ---------- */
  document.addEventListener("click", function(ev){
    var b = ev.target.closest ? ev.target.closest("button") : null;
    if(!b) return;
    if(b.hasAttribute("data-emirate")){ state.emirate = b.getAttribute("data-emirate"); render(); }
    else if(b.hasAttribute("data-tier")){ state.tier = b.getAttribute("data-tier"); render(); }
    else if(b.hasAttribute("data-count")){ state.count = parseInt(b.getAttribute("data-count"),10); buildKids(); render(); }
    else if(b.hasAttribute("data-amode")){ state.amode = b.getAttribute("data-amode"); render(); }
    else if(b.hasAttribute("data-esc")){ var e = $("esc"); if(e){ e.value = b.getAttribute("data-esc"); render(); } }
    else if(b.id === "shareBtn"){ var url = location.origin + location.pathname + "?" + encode();
      if(navigator.share){ navigator.share({title:document.title,url:url}).catch(function(){}); } else { copy(url); } }
    else if(b.id === "copyBtn"){ copy(location.origin + location.pathname + "?" + encode()); }
  });
  function copy(txt){
    if(navigator.clipboard && navigator.clipboard.writeText){ navigator.clipboard.writeText(txt).then(function(){ toast("Link copied"); }, function(){ toast("Copy failed"); }); }
    else { toast("Copy this: " + txt); }
  }
  document.addEventListener("input", function(ev){
    var t = ev.target;
    if(t.matches && t.matches("[data-k='fee']")){
      var i = parseInt(t.getAttribute("data-i"),10);
      var v = parseFloat(t.value);
      state.kids[i].fee = isFinite(v) && v > 0 ? v : null;
      render(); return;
    }
    if(t.matches && (t.matches("select[data-k]") || t.matches("#allowScope") || t.matches("#allowKids"))){
      if(t.matches("select[data-k]")){
        var j = parseInt(t.getAttribute("data-i"),10);
        state.kids[j][t.getAttribute("data-k")] = t.value;
      }
      render(); return;
    }
    if(t.matches && t.matches("input[type=number]")) render();
  });
  document.addEventListener("change", function(ev){
    var t = ev.target;
    if(t.matches && t.matches("select")) render();
  });

  /* ---------- init ---------- */
  decode();
  buildKids();
  render();
  $("year").textContent = new Date().getFullYear();
})();
