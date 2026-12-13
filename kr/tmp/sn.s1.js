
(function(){
  "use strict";

  /* ---- the two lines to change when card checkout is live ---- */
  var CHECKOUT_URL = "";           // $19/month Pro — Gumroad product link, e.g. https://uaedesk.gumroad.com/l/gulf-deal-sniper
  var CHECKOUT_URL_QUARTER = "";   // $49 / 3 months — its own product link
  var CHECKOUT_LIVE = /^https:\/\//.test(CHECKOUT_URL);
  var checkoutFor = function(a){
    return a.getAttribute("data-plan") === "Quarter" ? CHECKOUT_URL_QUARTER : CHECKOUT_URL;
  };

  var $ = function(id){ return document.getElementById(id); };
  var fmt = function(n){ return "AED " + Math.round(n).toLocaleString("en-US"); };
  var pct = function(v){ return (v>0?"+":"") + Math.round(v*100) + "%"; };

  /* ---- nav ---- */
  var toggle = document.querySelector(".nav-toggle"), nav = document.getElementById("primary-nav");
  if (toggle && nav){
    toggle.addEventListener("click", function(){
      var open = nav.classList.toggle("open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    nav.addEventListener("click", function(e){ if (e.target.tagName === "A") nav.classList.remove("open"); });
  }

  /* ---- checkout buttons ---- */
  document.querySelectorAll(".js-buy").forEach(function(a){
    var url = checkoutFor(a);
    if (/^https:\/\//.test(url)){
      a.setAttribute("href", url);
      a.setAttribute("target", "_blank");
      a.setAttribute("rel", "noopener");
    } else {
      a.addEventListener("click", function(){ /* falls through to #waitlist */ });
    }
  });
  if ($("waitTitle")){
    $("waitTitle").textContent = CHECKOUT_LIVE
      ? "먼저 써 보시겠어요? 첫 주는 무료"
      : "결제는 아직 열리지 않았습니다 — 첫 알림은 무료";
    $("waitBtn").textContent = CHECKOUT_LIVE ? "무료 1주 받기" : "스캔 요약 받기";
  }

  /* ---- today's scan from the engine ---- */
  function render(d){
    if (!d || !d.stats || !d.lots) return;
    var s = d.stats;
    $("statLots").textContent = s.lots_live.toLocaleString("en-US");
    $("statSoon").textContent = s.closing_24h.toLocaleString("en-US");
    $("statBids").textContent = s.no_bids.toLocaleString("en-US");
    if (s.median_all_in_uplift_pct != null){
      $("statUplift").textContent = "+" + s.median_all_in_uplift_pct + "%";
    }
    var label = d.scanned_at || "";
    if (d.scanned_at_iso){
      var ageH = (Date.now() - new Date(d.scanned_at_iso).getTime()) / 36e5;
      if (ageH > 48 && $("sampleNote")){
        $("sampleNote").insertAdjacentHTML("afterbegin",
          '<b style="color:#ff8f6b">This sample is ' + Math.round(ageH/24) +
          ' 일 지난 스캔 — 아래 매물은 마감되었습니다. </b>');
      }
    }
    ["scanTime","scanTime2","scanTime3"].forEach(function(id){
      if ($(id)) $(id).textContent = label + " GST";
    });
    if ($("peerCount") && s.below_peers_25 != null) $("peerCount").textContent = s.below_peers_25.toLocaleString("en-US");
    if ($("peerCountPlates") && s.below_peers_25_plates != null) $("peerCountPlates").textContent = s.below_peers_25_plates.toLocaleString("en-US");
    if ($("scanLabel")) $("scanLabel").textContent = "실시간 스캔 · " + s.lots_live.toLocaleString("en-US") + " 건 읽음";

    var body = $("lotsBody");
    if (!body || !d.lots.length) return;
    body.innerHTML = d.lots.slice(0, 8).map(function(l){
      var meta = [];
      if (l.year) meta.push(l.year);
      if (l.odometer) meta.push(l.odometer.toLocaleString("en-US") + " km");
      meta.push("Lot " + l.id);
      var hot = l.score >= 45 ? " hot" : "";
      return '<tr>' +
        '<td><a class="lot-name" href="' + l.url + '" target="_blank" rel="noopener">' + l.title + '</a>' +
        '<div class="lot-meta">' + meta.join(" · ") + '</div></td>' +
        '<td class="n"><span class="score' + hot + '">' + l.score + '</span></td>' +
        '<td class="n">' + fmt(l.price) + '</td>' +
        '<td class="n">' + fmt(l.all_in) + '</td>' +
        '<td class="n hide-sm">' + l.bids + '</td>' +
        '<td class="n">' + Math.round(l.ends_in_h) + 'h</td>' +
        '</tr>';
    }).join("");
  }

  fetch("data/latest.json", {cache:"no-store"})
    .then(function(r){ return r.ok ? r.json() : null; })
    .then(function(d){ try { render(d); } catch(e){ console.warn("scan render", e); } })
    .catch(function(){ /* baked-in sample stays */ });

  /* ---- waitlist ---- */
  var form = $("waitForm");
  if (form){
    var ENDPOINT = "https://flowform.to/e/WwWLJA27862rVqa2";
    form.addEventListener("submit", function(ev){
      ev.preventDefault();
      var msg = $("waitMsg"), btn = $("waitBtn");
      var email = ($("wlEmail").value || "").trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){
        msg.className = "form-msg err"; msg.textContent = "이메일 형식이 올바르지 않습니다.";
        $("wlEmail").focus(); return;
      }
      var data = {};
      new FormData(form).forEach(function(v,k){ data[k] = v; });
      data.email = email;
      data._subject = "[걸프 딜 스나이퍼] 출시 알림 신청 · " + email;
      data.source = "sniper-landing";
      btn.disabled = true; btn.textContent = "보내는 중…";
      msg.className = "form-msg"; msg.textContent = "";
      fetch(ENDPOINT, {method:"POST", headers:{"Content-Type":"application/json","Accept":"application/json"}, body: JSON.stringify(data)})
        .then(function(r){
          if (!r.ok) throw new Error("HTTP " + r.status);
          msg.className = "form-msg"; msg.textContent = "신청되었습니다. 첫 요약은 내일 아침에 도착합니다.";
          form.reset();
        })
        .catch(function(){
          msg.className = "form-msg err";
          msg.textContent = "전송하지 못했습니다. 잠시 후 다시 시도해 주세요.";
        })
        .finally(function(){ btn.disabled = false; btn.textContent = "스캔 요약 받기"; });
    });
  }

  if ($("year")) $("year").textContent = new Date().getFullYear();
})();
