/*!
 * UAE Desk — free embeddable UAE salary mini-calculators
 * Gratuity (end-of-service benefit) + 0% income tax
 * v1.0.0 · 2026-12-09 · https://uae-desk.github.io/uae-guide/store/
 *
 * Usage (inline):
 *   <div data-uae-widget></div>
 *   <script src="https://uae-desk.github.io/uae-guide/store/embed-widget.js" async></script>
 *
 * Usage (iframe):
 *   <iframe src="https://uae-desk.github.io/uae-guide/store/widget.html"
 *           style="width:100%;max-width:560px;height:520px;border:0" title="UAE gratuity calculator"></iframe>
 *
 * Options on the container or the script tag:
 *   data-theme="light|dark"   data-tab="both|gratuity|tax"
 *   data-cta="1|0"            show the "Get the full toolkit" link
 *
 * Free to embed on any site. Please keep the attribution link intact.
 */
(function () {
  "use strict";

  var SITE = "https://uae-desk.github.io/uae-guide/";
  var STORE = SITE + "store/";
  var UTM = "?utm_source=embed_widget&utm_medium=referral&utm_campaign=uae_mini_calculator";
  var VERSION = "1.0.0";

  function cfg(el) {
    var d = el.dataset || {};
    var s = document.currentScript;
    var sd = (s && s.dataset) || {};
    function pick(a, b, fallback) {
      if (a != null && a !== "") return a;
      if (b != null && b !== "") return b;
      return fallback;
    }
    return {
      theme: pick(d.theme, sd.theme, "light"),
      tab: pick(d.tab, sd.tab, "both"),
      cta: pick(d.cta, sd.cta, "1") !== "0",
      standalone: d.standalone === "1" || d.standalone === "true"
    };
  }

  /* ---------- formatting ---------- */
  var fmtAED = function (n) {
    if (!isFinite(n)) return "—";
    try {
      return new Intl.NumberFormat("en-AE", {
        style: "currency", currency: "AED", maximumFractionDigits: 0
      }).format(n);
    } catch (e) {
      return "AED " + Math.round(n).toLocaleString("en-US");
    }
  };
  var fmtNum = function (n, d) {
    if (!isFinite(n)) return "—";
    return n.toLocaleString("en-US", { maximumFractionDigits: d == null ? 0 : d });
  };

  /* ---------- calculations ---------- */
  // UAE end-of-service benefit, unlimited contract.
  // 21 days of basic pay per year for the first 5 years, 30 days per year after.
  // Resignation scaling: <1y none, 1-3y 1/3, 3-5y 2/3, 5y+ full.
  function gratuity(basic, years, reason) {
    basic = Math.max(0, +basic || 0);
    years = Math.max(0, +years || 0);
    if (!basic || !years) return { total: 0, days: 0, gross: 0, factor: 0, capped: false };
    var days = Math.min(years, 5) * 21 + Math.max(0, years - 5) * 30;
    var daily = basic / 30;
    var gross = days * daily;
    var factor = 1;
    if (reason === "resign") {
      if (years < 1) factor = 0;
      else if (years < 3) factor = 1 / 3;
      else if (years < 5) factor = 2 / 3;
      else factor = 1;
    }
    var cap = basic * 24; // two years' basic remuneration, a close proxy
    var capped = gross * factor > cap;
    var total = capped ? cap : gross * factor;
    return { total: total, days: days, gross: gross, factor: factor, capped: capped };
  }

  function taxSplit(monthly, homeRate) {
    monthly = Math.max(0, +monthly || 0);
    var annual = monthly * 12;
    var home = Math.max(0, Math.min(70, +homeRate || 0)) / 100;
    var homeTax = annual * home;
    return { monthly: monthly, annual: annual, uaeTax: 0, net: annual, homeTax: homeTax, saved: homeTax };
  }

  /* ---------- styles (inside shadow root, so nothing leaks either way) ---------- */
  function css(theme) {
    var dark = theme === "dark";
    var c = dark ? {
      bg: "#0d1b24", card: "#12232e", ink: "#eef4f7", muted: "#9fb2bd",
      line: "rgba(255,255,255,.12)", field: "#0b1720", accent: "#37b3a5",
      accentInk: "#04120f", chip: "rgba(55,179,165,.14)", gold: "#d6a95c"
    } : {
      bg: "#ffffff", card: "#ffffff", ink: "#14232b", muted: "#5d6d76",
      line: "#e4e8eb", field: "#f7f8f9", accent: "#0f6e66",
      accentInk: "#ffffff", chip: "#e8f3f1", gold: "#b98b3e"
    };
    return [
      ":host{all:initial}",
      "*,*::before,*::after{box-sizing:border-box}",
      ".w{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Roboto,'Helvetica Neue',Arial,sans-serif;",
      "color:" + c.ink + ";background:" + c.bg + ";border:1px solid " + c.line + ";border-radius:14px;",
      "max-width:560px;width:100%;overflow:hidden;line-height:1.5;font-size:14px;-webkit-font-smoothing:antialiased}",
      ".w *{box-sizing:border-box}",
      ".hd{display:flex;align-items:center;gap:8px;padding:12px 14px 0}",
      ".mark{width:26px;height:26px;border-radius:8px;background:" + (dark ? c.accent : "#0d2b3e") + ";color:#fff;",
      "display:flex;align-items:center;justify-content:center;font-size:8.5px;font-weight:800;letter-spacing:.04em;flex:0 0 auto}",
      ".ttl{font-size:12.5px;font-weight:700;letter-spacing:-.01em}",
      ".ttl small{display:block;font-weight:500;color:" + c.muted + ";font-size:10.5px;letter-spacing:.02em}",
      ".badge{margin-left:auto;font-size:10px;font-weight:700;color:" + c.gold + ";border:1px solid " + c.line + ";",
      "border-radius:999px;padding:3px 8px;white-space:nowrap}",
      ".tabs{display:flex;gap:4px;padding:10px 14px 0}",
      ".tab{flex:1;appearance:none;border:1px solid " + c.line + ";background:transparent;color:" + c.muted + ";",
      "font:inherit;font-size:12px;font-weight:600;padding:7px 8px;border-radius:9px;cursor:pointer;transition:.15s}",
      ".tab[aria-selected=true]{background:" + c.chip + ";color:" + c.accent + ";border-color:transparent}",
      ".tab:focus-visible{outline:2px solid " + c.accent + ";outline-offset:1px}",
      ".bd{padding:12px 14px 14px;display:grid;gap:10px}",
      ".row{display:grid;grid-template-columns:1fr 1fr;gap:10px}",
      "@media(max-width:420px){.row{grid-template-columns:1fr}}",
      "label{display:block;font-size:11px;font-weight:600;color:" + c.muted + ";margin-bottom:4px;letter-spacing:.01em}",
      "input,select{width:100%;font:inherit;font-size:13.5px;color:" + c.ink + ";background:" + c.field + ";",
      "border:1px solid " + c.line + ";border-radius:9px;padding:9px 10px;appearance:none}",
      "input:focus,select:focus{outline:2px solid " + c.accent + ";outline-offset:-1px;border-color:transparent}",
      ".out{background:" + c.chip + ";border-radius:11px;padding:11px 12px;display:grid;gap:6px}",
      ".big{display:flex;align-items:baseline;justify-content:space-between;gap:8px}",
      ".big b{font-size:22px;letter-spacing:-.02em;font-variant-numeric:tabular-nums}",
      ".big span{font-size:10.5px;color:" + c.muted + ";text-transform:uppercase;letter-spacing:.08em;font-weight:700}",
      ".sub{font-size:11.5px;color:" + c.muted + "}",
      ".sub b{color:" + c.ink + "}",
      ".note{font-size:10.5px;color:" + c.muted + ";line-height:1.45}",
      ".cta{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:700;color:" + c.accent + ";",
      "text-decoration:none;padding:8px 12px;border:1px solid " + c.line + ";border-radius:9px;justify-self:start}",
      ".cta:hover{background:" + c.chip + "}",
      ".ft{display:flex;align-items:center;gap:6px;padding:9px 14px;border-top:1px solid " + c.line + ";",
      "font-size:10.5px;color:" + c.muted + ";flex-wrap:wrap}",
      ".ft a{color:" + c.muted + ";text-decoration:none;font-weight:600;border-bottom:1px dotted " + c.line + "}",
      ".ft a:hover{color:" + c.accent + ";border-color:" + c.accent + "}",
      ".ft .sep{opacity:.5}",
      ".sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}",
      "@media(prefers-reduced-motion:reduce){*{transition:none!important}}"
    ].join("");
  }

  var ATTR = '<div class="ft"><span>Powered by</span>' +
    '<a href="' + SITE + UTM.replace(/&/g, "&amp;") + '" target="_blank" rel="noopener">UAE Desk</a>' +
    '<span class="sep">·</span>' +
    '<a href="' + STORE + 'embed/' + '" target="_blank" rel="noopener">Add this calculator to your site — free</a></div>';

  function mount(host, options) {
    var o = Object.assign(cfg(host), options || {});
    if (host.__uaeMounted) return host.__uaeMounted;
    host.innerHTML = "";
    var shadow = host.attachShadow ? host.attachShadow({ mode: "open" }) : null;
    var root = shadow || host;
    var style = document.createElement("style");
    style.textContent = css(o.theme);
    root.appendChild(style);

    var wrap = document.createElement("div");
    wrap.className = "w";
    if (o.standalone) wrap.style.border = "0", wrap.style.borderRadius = "0";

    var showG = o.tab !== "tax";
    var showT = o.tab !== "gratuity";

    wrap.innerHTML =
      '<div class="hd"><div class="mark" aria-hidden="true">UAE</div>' +
      '<div class="ttl">UAE salary mini-calculators<small>Gratuity &amp; 0% income tax</small></div>' +
      '<div class="badge">Free</div></div>' +
      (showG && showT ?
        '<div class="tabs" role="tablist" aria-label="Calculator">' +
        '<button class="tab" role="tab" id="t-g" aria-selected="true" aria-controls="p-g" type="button">Gratuity</button>' +
        '<button class="tab" role="tab" id="t-t" aria-selected="false" aria-controls="p-t" type="button">0% tax</button>' +
        '</div>' : "") +
      (showG ?
        '<div class="bd" id="p-g" role="tabpanel" aria-labelledby="t-g">' +
        '<div class="row"><div><label for="g-basic">Monthly basic salary (AED)</label>' +
        '<input id="g-basic" type="number" inputmode="numeric" min="0" step="100" value="10000"></div>' +
        '<div><label for="g-years">Years of service</label>' +
        '<input id="g-years" type="number" inputmode="decimal" min="0" max="40" step="0.5" value="5"></div></div>' +
        '<div class="row"><div><label for="g-end">How it ends</label>' +
        '<select id="g-end"><option value="resign">I resigned</option>' +
        '<option value="terminate">Employer terminated</option></select></div>' +
        '<div><label for="g-contract">Contract</label>' +
        '<select id="g-contract"><option value="unlimited">Unlimited</option><option value="limited">Limited</option></select></div></div>' +
        '<div class="out" aria-live="polite"><div class="big"><span>End-of-service benefit</span><b id="g-out">AED 35,000</b></div>' +
        '<div class="sub" id="g-sub"></div></div>' +
        '<p class="note">21 days of basic pay per year for the first 5 years, 30 days after that, capped at two years\' pay. Estimate only — DIFC/ADGM and limited contracts differ. Confirm with MoHRE or your employer.</p>' +
        (o.cta ? '<a class="cta" href="' + STORE + UTM + '" target="_blank" rel="noopener">Full UAE relocation toolkit — $19 →</a>' : "") +
        '</div>' : "") +
      (showT ?
        '<div class="bd" id="p-t" role="tabpanel" aria-labelledby="t-t"' + (showG ? ' hidden' : "") + '>' +
        '<div class="row"><div><label for="x-month">Monthly salary (AED)</label>' +
        '<input id="x-month" type="number" inputmode="numeric" min="0" step="500" value="25000"></div>' +
        '<div><label for="x-home">Home-country tax rate (%)</label>' +
        '<input id="x-home" type="number" inputmode="numeric" min="0" max="70" step="1" value="25"></div></div>' +
        '<div class="out" aria-live="polite"><div class="big"><span>Income tax in the UAE</span><b>AED 0</b></div>' +
        '<div class="sub" id="x-sub"></div></div>' +
        '<p class="note">The UAE levies no personal income tax on salaries. Comparison is indicative: effective rates at home vary by income and deductions.</p>' +
        (o.cta ? '<a class="cta" href="' + STORE + UTM + '" target="_blank" rel="noopener">See what the move really costs — $19 →</a>' : "") +
        '</div>' : "") +
      ATTR;

    root.appendChild(wrap);

    /* ----- wire up ----- */
    var $ = function (id) { return wrap.querySelector("#" + id); };

    if (showG) {
      var basic = $("g-basic"), years = $("g-years"), end = $("g-end"),
          contract = $("g-contract"), out = $("g-out"), sub = $("g-sub");
      var runG = function () {
        var reason = contract.value === "limited" ? "terminate" : end.value;
        var r = gratuity(basic.value, years.value, reason);
        out.textContent = fmtAED(r.total);
        var parts = [];
        parts.push("<b>" + fmtNum(r.days, 1) + " days</b> of basic pay");
        if (r.factor && r.factor < 1) parts.push(Math.round(r.factor * 100) + "% of the full amount (resignation scale)");
        if (contract.value === "limited") parts.push("limited contract: full benefit assumed");
        if (r.capped) parts.push("capped at two years' pay");
        if (r.total === 0) parts.push("under one year of service (resignation) — no benefit");
        sub.innerHTML = parts.join(" · ");
      };
      ["input", "change"].forEach(function (ev) {
        basic.addEventListener(ev, runG); years.addEventListener(ev, runG);
        end.addEventListener(ev, runG); contract.addEventListener(ev, runG);
      });
      runG();
    }

    if (showT) {
      var month = $("x-month"), home = $("x-home"), subT = $("x-sub");
      var runT = function () {
        var t = taxSplit(month.value, home.value);
        subT.innerHTML = "You keep <b>" + fmtAED(t.annual) + "</b> a year · " +
          "at " + (home.value || 0) + "% at home you would pay <b>" + fmtAED(t.homeTax) + "</b> · " +
          "difference <b>" + fmtAED(t.saved) + "</b>";
      };
      ["input", "change"].forEach(function (ev) {
        month.addEventListener(ev, runT); home.addEventListener(ev, runT);
      });
      runT();
    }

    if (showG && showT) {
      var tg = $("t-g"), tt = $("t-t"), pg = $("p-g"), pt = $("p-t");
      var sel = function (which) {
        var g = which === "g";
        tg.setAttribute("aria-selected", g ? "true" : "false");
        tt.setAttribute("aria-selected", g ? "false" : "true");
        pg.hidden = !g; pt.hidden = g;
      };
      tg.addEventListener("click", function () { sel("g"); });
      tt.addEventListener("click", function () { sel("t"); });
    }

    /* ----- height reporting for iframe embeds ----- */
    var report = function () {
      var h = Math.ceil(Math.max(wrap.getBoundingClientRect().height, wrap.scrollHeight)) + 2;
      if (h > 0 && window.parent !== window) {
        window.parent.postMessage({ type: "uae-widget-height", version: VERSION, height: h }, "*");
      }
    };
    if (window.ResizeObserver) { try { new ResizeObserver(report).observe(wrap); } catch (e) {} }
    report();
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(report).catch(function () {});
    }
    window.addEventListener("load", report);
    setTimeout(report, 350);

    host.__uaeMounted = { version: VERSION, theme: o.theme };
    return host.__uaeMounted;
  }

  function auto() {
    var nodes = document.querySelectorAll("[data-uae-widget]");
    for (var i = 0; i < nodes.length; i++) {
      try { mount(nodes[i]); } catch (e) { /* one bad container must not break others */ }
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", auto);
  } else {
    auto();
  }

  window.UAEDeskWidget = {
    version: VERSION,
    mount: mount,
    gratuity: gratuity,
    taxSplit: taxSplit,
    refresh: auto
  };
})();
