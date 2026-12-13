
(function(){
  "use strict";

  /* ---------- CHECKOUT LINK ---------- */
  var CHECKOUT_URL = "https://uaedesk.gumroad.com/l/ai-cost-playbook"; // Gumroad product link

  var MODELS = JSON.parse(document.getElementById("modelData").textContent);
  var byId = {};
  MODELS.forEach(function(m){ byId[m.id] = m; m.monthly = 0; });

  var SRC = {
    "OpenAI": "https://platform.openai.com/docs/pricing",
    "Anthropic": "https://docs.claude.com/en/docs/about-claude/pricing",
    "Google": "https://ai.google.dev/gemini-api/docs/pricing",
    "DeepSeek": "https://api.deepseek.com/quick_start/pricing",
    "xAI": "https://docs.x.ai/docs/models"
  };
  SRC["DeepSeek"] = "https://api-docs.deepseek.com/quick_start/pricing";

  var state = { inM:50, outM:10, cache:30, req:1000000, cur:"claude-sonnet-5-5",
                cheap:"gpt-6-luna", flag:"gpt-6-2-astra", share:80, offpeak:false,
                period:"month", custom:{in:null, cached:null, out:null} };

  var $ = function(id){ return document.getElementById(id); };
  var num = function(v){ return (typeof v === "number" && isFinite(v)) ? v : 0; };

  function priceOf(m){
    var f = (state.offpeak && m.vendor === "DeepSeek") ? 0.5 : 1;
    return { in: m.in*f, cached: m.cached*f, out: m.out*f };
  }

  function monthly(m){
    var p = priceOf(m), c = Math.min(Math.max(state.cache,0),100)/100;
    return state.inM*((1-c)*p.in + c*p.cached) + state.outM*p.out;
  }

  function fmt(v){
    if (!isFinite(v)) return "$0.00";
    var a = Math.abs(v), s;
    if (a >= 1) {
      s = a.toLocaleString("en-US", {minimumFractionDigits:2, maximumFractionDigits:2});
    } else if (a >= 0.01) {
      s = a.toFixed(3);
      if (s.charAt(s.length-1) === "0") s = s.slice(0, -1);
    } else if (a > 0) {
      s = a.toFixed(4);
      if (s.charAt(s.length-1) === "0") s = s.slice(0, -1);
    } else {
      return "$0.00";
    }
    return "$" + s;
  }
  function fmtReq(v){
    if (!isFinite(v) || v <= 0) return "$0";
    if (v >= 1) return "$" + v.toFixed(2);
    if (v >= 0.01) return "$" + v.toFixed(3);
    return "$" + v.toFixed(4);
  }
  function pct(v){ return (v*100).toFixed(0) + "%"; }

  function currentModel(){
    if (state.cur === "custom") {
      var ci = num(state.custom.in);
      return { name:"내 커스텀 스택", vendor:"Custom", tier:"mid",
               in:ci, cached:(state.custom.cached != null ? num(state.custom.cached) : ci),
               out:num(state.custom.out), note:"", id:"custom" };
    }
    return byId[state.cur] || MODELS[11];
  }

  /* ---------- URL state ---------- */
  function readURL(){
    var q = new URLSearchParams(location.search);
    var g = function(k, f){ return q.has(k) ? q.get(k) : f; };
    state.inM = Math.max(0, parseFloat(g("in", state.inM)) || 0);
    state.outM = Math.max(0, parseFloat(g("out", state.outM)) || 0);
    state.cache = Math.min(100, Math.max(0, parseFloat(g("cache", state.cache)) || 0));
    state.req = Math.max(1, parseInt(g("req", state.req),10) || 1000000);
    if (q.has("cur") && (byId[q.get("cur")] || q.get("cur") === "custom")) state.cur = q.get("cur");
    if (q.has("cheap") && byId[q.get("cheap")]) state.cheap = q.get("cheap");
    if (q.has("flag") && byId[q.get("flag")]) state.flag = q.get("flag");
    if (q.has("share")) state.share = Math.min(100, Math.max(0, parseInt(q.get("share"),10) || 0));
    state.offpeak = q.get("offpeak") === "1";
    var ci = parseFloat(q.get("ci")), co = parseFloat(q.get("co"));
    if (isFinite(ci) && ci >= 0) state.custom.in = ci;
    if (isFinite(co) && co >= 0) state.custom.out = co;
    if (q.has("p") && ["day","week","month","year"].indexOf(q.get("p")) >= 0) state.period = q.get("p");
  }
  function writeURL(){
    var p = new URLSearchParams();
    p.set("in", state.inM); p.set("out", state.outM); p.set("cache", state.cache);
    p.set("req", state.req); p.set("cur", state.cur);
    p.set("cheap", state.cheap); p.set("flag", state.flag); p.set("share", state.share);
    if (state.offpeak) p.set("offpeak","1");
    if (state.cur === "custom") { if (state.custom.in != null) p.set("ci", state.custom.in); if (state.custom.out != null) p.set("co", state.custom.out); }
    p.set("p", state.period);
    try { history.replaceState(null, "", location.pathname + "?" + p.toString()); } catch(e){}
    return location.origin + location.pathname + "?" + p.toString();
  }

  /* ---------- selects ---------- */
  function optLabel(m){ return m.name + " · " + m.vendor + " · " + (m.tier === "frontier" ? "frontier" : m.tier); }

  function buildSelects(){
    var cur = $("cur");
    cur.innerHTML = "";
    MODELS.forEach(function(m){
      var o = document.createElement("option");
      o.value = m.id; o.textContent = optLabel(m);
      cur.appendChild(o);
    });
    var oc = document.createElement("option");
    oc.value = "custom"; oc.textContent = "커스텀 / 다른 제공사 (가격 직접 입력)";
    cur.appendChild(oc);

    ["cheapSel","flagSel"].forEach(function(id, i){
      var s = $(id); s.innerHTML = "";
      MODELS.forEach(function(m){
        var o = document.createElement("option");
        o.value = m.id; o.textContent = optLabel(m);
        s.appendChild(o);
      });
    });
    var vf = $("venFilter");
    MODELS.map(function(m){ return m.vendor; })
      .filter(function(v, i, a){ return a.indexOf(v) === i; })
      .forEach(function(v){ var o = document.createElement("option"); o.value = v; o.textContent = v; vf.appendChild(o); });
  }

  function syncInputs(){
    $("inM").value = state.inM;
    $("outM").value = state.outM;
    $("cache").value = state.cache;
    $("req").value = state.req;
    $("cur").value = state.cur;
    $("cheapSel").value = state.cheap;
    $("flagSel").value = state.flag;
    $("share").value = state.share;
    $("offpeak").checked = state.offpeak;
    $("curIn").value = state.custom.in != null ? state.custom.in : "";
    $("curOut").value = state.custom.out != null ? state.custom.out : "";
  }

  /* ---------- render ---------- */
  function render(){
    var cur = currentModel();
    var curMo = monthly(cur);
    MODELS.forEach(function(m){ m.monthly = monthly(m); });

    var ranked = MODELS.slice().sort(function(a,b){ return a.monthly - b.monthly; });
    var cheapest = ranked[0];
    var saveMo = curMo - cheapest.monthly;
    var savePct = curMo > 0 ? saveMo / curMo : (cheapest.monthly > 0 ? -1 : 0);

    $("kCur").textContent = fmt(curMo);
    $("kCurM").innerHTML = esc(cur.name) + " · " + fmt(curMo/30) + "/day";
    $("kCheapModel").textContent = cheapest.name;
    $("kCheapCost").innerHTML = fmt(cheapest.monthly) + "/mo · " + esc(cheapest.vendor);
    $("kSaveMo").textContent = (saveMo >= 0 ? "" : "−") + fmt(Math.abs(saveMo));
    $("kSavePct").innerHTML = saveMo >= 0
      ? (curMo > 0 ? "<b>" + pct(Math.max(0, savePct)) + "</b> lower than today" : "<b>0</b> spend on this workload")
      : "<b>" + pct(Math.max(0, -savePct)) + "</b> more than the cheapest";
    $("kSaveYr").textContent = (saveMo >= 0 ? "" : "−") + fmt(Math.abs(saveMo*12));
    var perK = state.req > 0 ? curMo / (state.req/1000) : 0;
    $("kPerReq").innerHTML = "1,000 요청당 비용 · <b>" + fmtReq(perK) + "</b>";

    renderRank(ranked, cur, curMo);
    renderHybrid(cur, curMo);
    renderSim(cur, curMo, cheapest);
    renderMatrix(cur);
    writeURL();
    var share = "On " + state.inM + "M in / " + state.outM + "M 출력 토큰/월, " + cur.name + " 비용 " + fmt(curMo) + "/mo. Cheapest: " + cheapest.name + " at " + fmt(cheapest.monthly) + "/mo. Check your own stack:";
    $("shareX").href = "https://x.com/intent/post?text=" + encodeURIComponent(share) + "&url=" + encodeURIComponent(location.origin + location.pathname);
  }

  function esc(s){ return String(s).replace(/[&<>"]/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;"}[c]; }); }

  function renderRank(ranked, cur, curMo){
    var max = Math.sqrt(Math.max.apply(null, ranked.map(function(m){ return Math.max(m.monthly, 0.000001); })));
    var html = "";
    ranked.forEach(function(m, i){
      var isCur = m.id === cur.id;
      var d = m.monthly - curMo;
      var dTxt, dCls, base = curMo > 0 ? curMo : 1;
      if (Math.abs(d) < 0.005) { dTxt = "same"; dCls = "zero"; }
      else if (d < 0) { dTxt = "−" + fmt(Math.abs(d)) + '<span class="pp">−' + pct(Math.abs(d)/base) + "</span>"; dCls = "save"; }
      else { dTxt = "+" + fmt(d) + '<span class="pp">+' + pct(d/base) + "</span>"; dCls = "cost"; }
      var rk = i < 3 ? "g" + (i+1) : "";
      var tier = m.tier === "frontier" ? '<span class="tag fr">frontier</span>'
               : m.tier === "mid" ? '<span class="tag mid">mid</span>'
               : '<span class="tag bud">budget</span>';
      var extra = i === 0 ? ' <span class="tag best">최저가</span>' : "";
      var you = isCur ? ' <span class="tag you">내 모델</span>' : "";
      var w = Math.max(2, Math.sqrt(Math.max(m.monthly,0)) / max * 100);
      html += '<tr class="' + (isCur ? "cur" : "") + '">'
        + '<td class="l"><span class="rk ' + rk + '">' + (i+1) + '</span></td>'
        + '<td class="l"><div class="mdl">' + esc(m.name) + extra + you + '</div>'
        +   '<div class="ven">' + esc(m.vendor) + (m.note ? ' · ' + esc(m.note) : '') + '</div>'
        +   '<div class="bar"><i style="width:' + w.toFixed(1) + '%"></i></div></td>'
        + '<td class="c-tier">' + tier + '</td>'
        + '<td class="c-in">' + money2(m.in) + '</td>'
        + '<td class="c-out">' + money2(m.out) + '</td>'
        + '<td><b>' + fmt(m.monthly) + '</b></td>'
        + '<td class="vs ' + dCls + '">' + dTxt + '</td>'
        + '<td class="c-yr">' + fmt(m.monthly*12) + '</td>'
        + '</tr>';
    });
    $("rankBody").innerHTML = html;
  }
  function money2(v){
    if (!isFinite(v)) return "—";
    var s;
    if (v >= 1) {
      s = v.toFixed(2);
    } else if (v >= 0.01) {
      s = v.toFixed(3);
      if (s.charAt(s.length-1) === "0") s = s.slice(0, -1);
    } else {
      s = v.toFixed(4);
      if (s.charAt(s.length-1) === "0") s = s.slice(0, -1);
    }
    return "$" + s;
  }

  function renderHybrid(cur, curMo){
    var c = byId[state.cheap], f = byId[state.flag];
    var mc = monthly(c), mf = monthly(f), s = s2(state.share/100);
    var blend = mc*s + mf*(1-s);
    $("shareVal").textContent = state.share + "%";
    $("shareLbl").textContent = state.share + "% of calls";
    $("sbCheap").style.width = state.share + "%";
    $("sbFlag").style.width = (100-state.share) + "%";
    $("lblCheap").textContent = c.name + " " + fmt(mc) + "/mo";
    $("lblFlag").textContent = f.name + " " + fmt(mf) + "/mo";
    $("hybCost").textContent = fmt(blend) + "/mo";
    var d = blend - curMo;
    var baseH = curMo > 0 ? curMo : 1;
    $("hybCmp").innerHTML = d <= 0
      ? (curMo > 0
          ? '절감 <b style="color:var(--acc)">' + fmt(Math.abs(d)) + '/mo</b> (' + pct(Math.abs(d)/baseH) + ') vs ' + esc(cur.name)
          : '아직 지출이 없습니다: ' + esc(cur.name) + ' — 위에 토큰이나 가격을 넣으세요.')
      : '비용 <b style="color:var(--red)">' + fmt(d) + '/mo</b> more than ' + esc(cur.name);
    $("hybYear").innerHTML = '연간: <b>' + fmt(blend*12) + '</b> · per 1,000 requests ' + fmtReq(state.req > 0 ? blend/(state.req/1000) : 0);
    $("hybHint").innerHTML = '팁: 품질 점검이 허용하는 만큼 플래그십 비중을 낮게 유지하세요. ' + state.share + '% 저가 / ' + (100-state.share) + "% 플래그십이면 혼합 비용은 " + fmt(blend) + "/mo, and the cheap leg alone is " + fmt(mc) + "/mo.";
    window.__hybrid = blend;
  }
  function s2(v){ return Math.round(v*100)/100; }
  function r4(v){ return Math.round(v*10000)/10000; }

  function renderSim(cur, curMo, cheapest){
    var mult = {"day":1/30, "week":7/30, "month":1, "year":12}[state.period];
    var hyb = window.__hybrid || curMo;
    var label = {"day":" /일","week":" /7일","month":" /30일","year":" /년"}[state.period];
    $("sCur").textContent = fmt(curMo*mult); $("sCurM").textContent = esc(cur.name);
    $("sCheap").textContent = fmt(cheapest.monthly*mult); $("sCheapM").textContent = esc(cheapest.name);
    $("sHyb").textContent = fmt(hyb*mult); $("sHybM").textContent = "혼합 " + state.share + "/" + (100-state.share);
    var sd = curMo - hyb;
    $("sSave").textContent = (sd >= 0 ? "" : "−") + fmt(Math.abs(sd*mult));
    $("sSaveM").textContent = (sd >= 0 && curMo > 0 ? pct(sd/curMo) + " cut " : "") + label;
    Array.prototype.forEach.call(document.querySelectorAll("#simBtns .simbtn"), function(b){
      b.classList.toggle("on", b.getAttribute("data-period") === state.period);
    });
  }

  function renderMatrix(cur){
    var q = ($("q").value || "").toLowerCase().trim();
    var vf = $("venFilter").value;
    var html = "";
    MODELS.slice().sort(function(a,b){
      if (a.vendor !== b.vendor) return a.vendor.localeCompare(b.vendor);
      return a.in - b.in;
    }).forEach(function(m){
      var hay = (m.name + " " + m.vendor + " " + m.tier + " " + m.note).toLowerCase();
      if (q && hay.indexOf(q) < 0) return;
      if (vf && m.vendor !== vf) return;
      var isCur = m.id === cur.id;
      html += '<tr class="' + (isCur ? "cur" : "") + '">'
        + '<td class="l"><div class="mdl">' + esc(m.name) + (isCur ? ' <span class="tag you">내 모델</span>' : '') + '</div>'
        + (m.note ? '<div class="ven">' + esc(m.note) + '</div>' : '') + '</td>'
        + '<td class="l" style="font-family:var(--sans)">' + esc(m.vendor) + '</td>'
        + '<td>' + (m.tier === "frontier" ? '<span class="tag fr">frontier</span>' : m.tier === "mid" ? '<span class="tag mid">mid</span>' : '<span class="tag bud">budget</span>') + '</td>'
        + '<td>' + money2(m.in) + '</td>'
        + '<td>' + money2(m.cached) + '</td>'
        + '<td>' + money2(m.out) + '</td>'
        + '<td><b>' + fmt(m.monthly) + '</b></td>'
        + '<td class="l" style="font-family:var(--sans)"><a href="' + SRC[m.vendor] + '" rel="nofollow noopener" target="_blank">공식 페이지</a></td>'
        + '</tr>';
    });
    $("matrixBody").innerHTML = html || '<tr><td colspan="8" class="l" style="padding:18px;color:var(--tx3);font-family:var(--sans)">No model matches that filter.</td></tr>';
  }

  /* ---------- share / copy ---------- */
  function copyText(txt, okMsg){
    var done = function(){ toast(okMsg); };
    var fb = function(){
      var ta = document.createElement("textarea");
      ta.value = txt; ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;top:-1000px;left:0;opacity:0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); done(); } catch(e){ toast("Ctrl/Cmd+C로 복사하세요"); }
      document.body.removeChild(ta);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(done, fb);
    } else { fb(); }
  }

  function summaryText(){
    var cur = currentModel(), curMo = monthly(cur);
    var ranked = MODELS.map(function(m){ return {m:m, c:monthly(m)}; }).sort(function(a,b){ return a.c - b.c; });
    var best = ranked[0];
    var hyb = window.__hybrid || curMo;
    return [
      "AI API 비용 견적 — " + state.inM + "M 입력 / " + state.outM + "M 출력 토큰/월, " + state.cache + "% 캐시 적중률, " + Number(state.req).toLocaleString("en-US") + " requests.",
      "Today: " + cur.name + " → " + fmt(curMo) + "/mo (" + fmt(curMo*12) + "/yr)",
      "Cheapest: " + best.m.name + " → " + fmt(best.c) + "/mo, saving " + fmt(Math.max(0, curMo - best.c)*12) + "/yr",
      "하이브리드 " + state.share + "/" + (100-state.share) + " (" + byId[state.cheap].name + " + " + byId[state.flag].name + ") → " + fmt(hyb) + "/mo",
      "공식 가격 확인 2026년 12월 9일 · " + writeURL()
    ].join("\n");
  }

  /* ---------- events ---------- */
  function bind(){
    var map = { inM:"inM", outM:"outM", cache:"cache", req:"req" };
    Object.keys(map).forEach(function(k){
      $(map[k]).addEventListener("input", function(e){
        var v = parseFloat(e.target.value);
        state[k] = isFinite(v) ? Math.max(0, v) : 0;
        if (k === "cache") state.cache = Math.min(100, state.cache);
        render();
      });
    });
    $("cur").addEventListener("change", function(e){ state.cur = e.target.value; render(); });
    $("curIn").addEventListener("input", function(e){
      state.custom.in = e.target.value === "" ? null : Math.max(0, parseFloat(e.target.value) || 0);
      state.custom.cached = state.custom.in;
      render();
    });
    $("curOut").addEventListener("input", function(e){
      state.custom.out = e.target.value === "" ? null : Math.max(0, parseFloat(e.target.value) || 0);
      render();
    });
    $("cheapSel").addEventListener("change", function(e){ state.cheap = e.target.value; render(); });
    $("flagSel").addEventListener("change", function(e){ state.flag = e.target.value; render(); });
    $("share").addEventListener("input", function(e){ state.share = parseInt(e.target.value,10) || 0; render(); });
    $("offpeak").addEventListener("change", function(e){ state.offpeak = e.target.checked; render(); });
    $("q").addEventListener("input", function(){ renderMatrix(currentModel()); });
    $("venFilter").addEventListener("change", function(){ renderMatrix(currentModel()); });
    $("copyLink").addEventListener("click", function(){ copyText(writeURL(), "공유 링크를 복사했습니다"); });
    $("copySum").addEventListener("click", function(){ copyText(summaryText(), "요약을 클립보드에 복사했습니다"); });

    Array.prototype.forEach.call(document.querySelectorAll("[data-preset]"), function(b){
      b.addEventListener("click", function(){
        var p = b.getAttribute("data-preset").split(",");
        state.inM = parseFloat(p[0]); state.outM = parseFloat(p[1]);
        state.cache = parseFloat(p[2]); state.req = parseInt(p[3],10);
        syncInputs(); render();
      });
    });
    Array.prototype.forEach.call(document.querySelectorAll("#simBtns .simbtn"), function(b){
      b.addEventListener("click", function(){ state.period = b.getAttribute("data-period"); render(); });
    });
    $("applyHybrid").addEventListener("click", function(){
      state.cur = "custom";
      var c = byId[state.cheap], f = byId[state.flag];
      var s = s2(state.share/100);
      state.custom.in = r4(c.in*s + f.in*(1-s));
      state.custom.cached = r4(c.cached*s + f.cached*(1-s));
      state.custom.out = r4(c.out*s + f.out*(1-s));
      syncInputs(); render();
      toast("기준값을 다음으로 설정: " + state.share + "/" + (100-state.share) + " blend");
    });

    $("buyBtn").addEventListener("click", function(){
      if (/^https?:\/\//i.test(CHECKOUT_URL)) { location.href = CHECKOUT_URL; return; }
      $("buyNotice").classList.add("on");
      $("buyNotice").scrollIntoView({block:"nearest", behavior:"smooth"});
    });
  }

  var toastT;
  function toast(msg){
    var t = $("toast"); t.textContent = msg; t.classList.add("on");
    clearTimeout(toastT); toastT = setTimeout(function(){ t.classList.remove("on"); }, 2200);
  }

  /* ---------- boot ---------- */
  readURL();
  buildSelects();
  syncInputs();
  bind();
  render();

  // expose for tests
  window.AICOST = { state: state, monthly: monthly, models: MODELS, render: render, fmt: fmt, currentModel: currentModel };
})();
