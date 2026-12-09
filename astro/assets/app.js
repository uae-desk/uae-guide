/* Moonwake UI: landing decoration + the reading flow (form → preview → paywall → report). */
(function () {
  "use strict";
  const cfg = window.MOONWAKE_CONFIG || {};
  const $ = id => document.getElementById(id);
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  const PRICE = cfg.PRICE || "$4.99";
  const isPlaceholder = u => !u || /REPLACE|YOUR_|example\.com/i.test(u);

  /* A buyer can land on /astro/?unlock=1 or ?checkout_id=… (any page).
     The report lives on reading.html, so send them there with the query intact. */
  (function routePaidReturn() {
    const qp = new URLSearchParams(location.search);
    const paid = qp.has("checkout_id") || qp.get("checkout") === "success" || qp.get("paid") === "1" || qp.get("unlock") === "1";
    if (paid && !document.getElementById("birthForm")) location.replace("reading.html" + location.search);
  })();

  /* ---------------- shared chrome ---------------- */
  const yr = $("yr"); if (yr) yr.textContent = new Date().getFullYear();
  const toggle = document.querySelector(".nav-toggle");
  const nav = document.querySelector(".nav");
  if (toggle && nav) {
    toggle.addEventListener("click", () => {
      const open = nav.classList.toggle("open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    nav.addEventListener("click", e => { if (e.target.tagName === "A") nav.classList.remove("open"); });
  }
  const io = "IntersectionObserver" in window ? new IntersectionObserver(entries => {
    entries.forEach(en => { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } });
  }, { threshold: .15 }) : null;
  document.querySelectorAll(".reveal").forEach(el => io ? io.observe(el) : el.classList.add("in"));

  function toast(msg) {
    const t = $("toast");
    if (!t) return;
    t.textContent = msg; t.classList.add("show");
    clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove("show"), 3200);
  }
  function modal(title, html) {
    const m = $("modal");
    if (!m) return;
    $("modalTitle").textContent = title;
    $("modalBody").innerHTML = html;
    m.classList.add("open");
    document.body.style.overflow = "hidden";
  }
  function closeModal() {
    const m = $("modal");
    if (!m) return;
    m.classList.remove("open");
    document.body.style.overflow = "";
  }

  /* ---------------- landing wheel ---------------- */
  const spokes = $("spokes");
  if (spokes) {
    let s = "", g = "", d = "";
    for (let i = 0; i < 12; i++) {
      const a = (i * 30 - 90) * Math.PI / 180;
      s += `<line x1="${200 + 96 * Math.cos(a)}" y1="${200 + 96 * Math.sin(a)}" x2="${200 + 186 * Math.cos(a)}" y2="${200 + 186 * Math.sin(a)}"/>`;
      const ar = (i * 30 - 75) * Math.PI / 180;
      g += `<text x="${200 + 168 * Math.cos(ar)}" y="${200 + 168 * Math.sin(ar) + 6}">${["♈", "♉", "♊", "♋", "♌", "♍", "♎", "♏", "♐", "♑", "♒", "♓"][i]}</text>`;
    }
    [[0.16, 0.92, 1.8], [0.93, 0.35, 1.3], [0.62, 0.72, 2], [0.28, 0.45, 1.2], [0.79, 0.16, 1.6], [0.44, 0.84, 1.4], [0.68, 0.31, 1.1], [0.35, 0.62, 1.7]].forEach(([px, py, r]) => {
      d += `<circle cx="${px * 400}" cy="${py * 400}" r="${r}" opacity=".7"/>`;
    });
    spokes.innerHTML = s; $("signs").innerHTML = g; $("dots").innerHTML = d;
  }
  const modalEl = $("modal");
  if (modalEl) {
    $("modalClose").addEventListener("click", closeModal);
    $("modalOk").addEventListener("click", closeModal);
    modalEl.addEventListener("click", e => { if (e.target === modalEl) closeModal(); });
    document.addEventListener("keydown", e => { if (e.key === "Escape") closeModal(); });
  }

  /* ---------------- reading page ---------------- */
  const form = $("birthForm");
  if (!form) return;

  const sign = ["♈", "♉", "♊", "♋", "♌", "♍", "♎", "♏", "♐", "♑", "♒", "♓"];
  const state = { chart: null, report: null, profile: null, sample: false, preview: false };

  const placeSel = $("fPlace");
  const cities = window.MOONWAKE_CITIES || [];
  placeSel.innerHTML = '<option value="">Choose your birth city…</option>' +
    cities.map((c, i) => `<option value="${i}">${c[0]}, ${c[1]}</option>`).join("") +
    '<option value="custom">Other — I\'ll enter coordinates</option>';

  const tzSel = $("fTz");
  if (tzSel) {
    const zones = (typeof Intl.supportedValuesOf === "function" && Intl.supportedValuesOf("timeZone")) ||
      ["UTC", "Europe/London", "Europe/Paris", "Europe/Berlin", "America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "Asia/Kolkata", "Asia/Seoul", "Asia/Tokyo", "Australia/Sydney", "Asia/Dubai"];
    tzSel.innerHTML = zones.map(z => `<option value="${z}">${z}</option>`).join("");
  }

  placeSel.addEventListener("change", () => {
    const custom = placeSel.value === "custom";
    $("customPlace").classList.toggle("hidden", !custom);
  });

  const noTime = $("fNoTime");
  noTime.addEventListener("change", () => {
    $("fTime").disabled = noTime.checked;
    if (noTime.checked) $("fTime").value = "";
  });

  function readForm() {
    const err = $("formErr");
    err.classList.remove("show");
    const fail = m => { err.textContent = m; err.classList.add("show"); err.scrollIntoView({ block: "center", behavior: "smooth" }); return null; };
    const date = $("fDate").value;
    if (!date) return fail("Please enter your birth date.");
    const [y, mo, d] = date.split("-").map(Number);
    if (y < 1900) return fail("Please use a birth year after 1900.");
    let hh = 12, mi = 0, timeKnown = false;
    if (!noTime.checked) {
      const t = $("fTime").value;
      if (!t) return fail("Please enter your birth time, or tick “I don't know my birth time”.");
      const parts = t.split(":"); hh = +parts[0]; mi = +parts[1]; timeKnown = true;
    }
    let lat, lon, tz, cityLabel;
    if (placeSel.value === "custom") {
      lat = parseFloat($("fLat").value); lon = parseFloat($("fLon").value);
      if (isNaN(lat) || isNaN(lon)) return fail("Please enter the latitude and longitude of your birth city.");
      tz = tzSel.value; cityLabel = `${lat.toFixed(2)}, ${lon.toFixed(2)}`;
    } else {
      const c = cities[+placeSel.value];
      if (!c) return fail("Please choose your birth city.");
      lat = c[2]; lon = c[3]; tz = c[4]; cityLabel = `${c[0]}, ${c[1]}`;
    }
    return {
      name: ($("fName").value || "").trim().slice(0, 40),
      y, mo, d, hh, mi, timeKnown, lat, lon, tz, cityLabel
    };
  }

  function fillForm(p) {
    $("fName").value = p.name || "";
    $("fDate").value = `${p.y}-${String(p.mo).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
    if (p.timeKnown) { $("fTime").value = `${String(p.hh).padStart(2, "0")}:${String(p.mi).padStart(2, "0")}`; noTime.checked = false; $("fTime").disabled = false; }
    else { noTime.checked = true; $("fTime").disabled = true; }
    let idx = cities.findIndex(c => c[0] + ", " + c[1] === p.cityLabel);
    if (idx >= 0) { placeSel.value = String(idx); $("customPlace").classList.add("hidden"); }
    else {
      placeSel.value = "custom"; $("customPlace").classList.remove("hidden");
      $("fLat").value = p.lat; $("fLon").value = p.lon; if (tzSel) tzSel.value = p.tz;
    }
  }

  /* ---------- chart wheel ---------- */
  function wheelSvg(chart) {
    const S = 420, cx = S / 2, cy = S / 2, R = 196, bandOut = R - 4, bandIn = R * 0.8, glyphR = R * 0.9, planetR = R * 0.58;
    const asc = chart.points.asc.lon;
    const theta = lon => (180 + (lon - asc)) * Math.PI / 180;
    const pt = (lon, r) => [cx + r * Math.cos(theta(lon)), cy - r * Math.sin(theta(lon))];
    const f = n => Math.round(n * 100) / 100;
    const elColor = ["#e2653c", "#8fa06a", "#9fb8e0", "#6fa3b8", "#e2653c", "#8fa06a", "#9fb8e0", "#6fa3b8", "#e2653c", "#8fa06a", "#9fb8e0", "#6fa3b8"];
    let g = `<svg viewBox="-10 -10 440 440" role="img" aria-label="Natal chart wheel: ${chart.points.sun.signName} Sun, ${chart.points.asc.signName} rising">
      <defs>
        <radialGradient id="wg" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#191029"/><stop offset="1" stop-color="#0a0614"/></radialGradient>
        <linearGradient id="wr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e6c47c" stop-opacity=".85"/><stop offset="1" stop-color="#a78bfa" stop-opacity=".7"/></linearGradient>
      </defs>
      <circle cx="${cx}" cy="${cy}" r="${R}" fill="url(#wg)" stroke="url(#wr)" stroke-width="1.2"/>
      <circle cx="${cx}" cy="${cy}" r="${bandIn}" fill="none" stroke="#e6c47c" stroke-opacity=".25"/>
      <circle cx="${cx}" cy="${cy}" r="${R * 0.36}" fill="none" stroke="#e6c47c" stroke-opacity=".12"/>`;

    for (let s = 0; s < 12; s++) {
      const a0 = s * 30, a1 = a0 + 30;
      const [x1, y1] = pt(a0, bandIn), [x2, y2] = pt(a0, bandOut);
      g += `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="#e6c47c" stroke-opacity=".22"/>`;
      const mid = (a0 + a1) / 2;
      const [gx, gy] = pt(mid, glyphR);
      g += `<text x="${f(gx)}" y="${f(gy + 5)}" text-anchor="middle" font-size="17" fill="${elColor[s]}" opacity=".95">${sign[s]}</text>`;
      // sector fill alternating
      const [ix1, iy1] = pt(a0, bandIn), [ix2, iy2] = pt(a1, bandIn), [ox1, oy1] = pt(a1, bandOut), [ox2, oy2] = pt(a0, bandOut);
      if (s % 2 === 0) g += `<path d="M${f(ix1)} ${f(iy1)} A${bandIn} ${bandIn} 0 0 1 ${f(ix2)} ${f(iy2)} L${f(ox1)} ${f(oy1)} A${bandOut} ${bandOut} 0 0 0 ${f(ox2)} ${f(oy2)} Z" fill="#ffffff" opacity=".025"/>`;
    }
    for (let deg = 0; deg < 360; deg += 5) {
      const [x1, y1] = pt(deg, bandIn), [x2, y2] = pt(deg, bandIn - (deg % 30 === 0 ? 14 : 7));
      g += `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="#e6c47c" stroke-opacity="${deg % 30 === 0 ? .45 : .16}" stroke-width="${deg % 30 === 0 ? 1.2 : .7}"/>`;
    }

    // aspect lines
    const ASPC = { conjunction: "#e6c47c", opposition: "#d9534f", trine: "#6fb3d9", square: "#d9534f", sextile: "#8fa06a" };
    chart.aspects.filter(a => ASPC[a.aspect.key] && ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto"].includes(a.a) && ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto"].includes(a.b)).forEach(a => {
      const [x1, y1] = pt(chart.points[a.a].lon, R * 0.34), [x2, y2] = pt(chart.points[a.b].lon, R * 0.34);
      const w = a.aspect.key === "conjunction" ? .0 : .8;
      if (w) g += `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="${ASPC[a.aspect.key]}" stroke-opacity="${a.aspect.key === 'trine' || a.aspect.key === 'sextile' ? '.35' : '.5'}" stroke-width="1"/>`;
    });

    // planets with collision spread
    const bodies = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto"];
    const list = bodies.map((k, i) => ({ ...chart.points[k], i })).sort((a, b) => a.lon - b.lon);
    const placed = [];
    list.forEach(p => {
      let r = planetR, tries = 0;
      while (placed.some(q => Math.abs(((q.lon - p.lon + 540) % 360) - 180) > 180 - 9 && Math.abs(q.r - r) < 1) && tries < 4) { r -= 15; tries++; }
      placed.push({ lon: p.lon, r });
      const [px, py] = pt(p.lon, r);
      const [tx, ty] = pt(p.lon, bandIn - 2);
      const [lx, ly] = pt(p.lon, r + 13);
      g += `<line x1="${f(lx)}" y1="${f(ly)}" x2="${f(tx)}" y2="${f(ty)}" stroke="#e6c47c" stroke-opacity=".3" stroke-width=".8"/>`;
      g += `<text x="${f(px)}" y="${f(py + 6)}" text-anchor="middle" font-size="17" fill="#f1dda9">${p.glyph}</text>`;
      g += `<text x="${f(px)}" y="${f(py + 20)}" text-anchor="middle" font-size="8" fill="#b9aee0" letter-spacing="1">${Math.floor(p.degInSign)}°</text>`;
      if (p.retro) g += `<text x="${f(px + 11)}" y="${f(py - 2)}" font-size="7" fill="#ff9c9c">R</text>`;
    });

    // axes
    const [ax, ay] = pt(chart.points.asc.lon, R + 14), [bx, by] = pt(chart.points.asc.lon, -1 * 0);
    const [mx, my] = pt(chart.points.mc.lon, R + 14);
    g += `<line x1="${cx}" y1="${cy}" x2="${f(ax)}" y2="${f(ay)}" stroke="#e6c47c" stroke-opacity=".55" stroke-width="1.4" stroke-dasharray="5 4"/>`;
    g += `<line x1="${cx}" y1="${cy}" x2="${f(mx)}" y2="${f(my)}" stroke="#a78bfa" stroke-opacity=".55" stroke-width="1.4" stroke-dasharray="5 4"/>`;
    const [dlx, dly] = pt(chart.points.dsc.lon, R + 14), [icx, icy] = pt(chart.points.ic.lon, R + 14);
    g += `<text x="${f(ax)}" y="${f(ay + 4)}" text-anchor="middle" font-size="9" fill="#e6c47c" font-weight="600">AC</text>`;
    g += `<text x="${f(dlx)}" y="${f(dly + 4)}" text-anchor="middle" font-size="9" fill="#c8bda0">DC</text>`;
    g += `<text x="${f(mx)}" y="${f(my + 4)}" text-anchor="middle" font-size="9" fill="#c9bcff" font-weight="600">MC</text>`;
    g += `<text x="${f(icx)}" y="${f(icy + 4)}" text-anchor="middle" font-size="9" fill="#c8bda0">IC</text>`;
    g += `<circle cx="${cx}" cy="${cy}" r="2.5" fill="#e6c47c" opacity=".7"/></svg>`;
    return g;
  }

  /* ---------- render ---------- */
  function render(profile, opts) {
    opts = opts || {};
    const chart = window.Moonwake.computeChart(profile);
    const report = window.MoonwakeReport.buildReport(chart, {});
    state.chart = chart; state.report = report; state.profile = profile; state.sample = !!opts.sample; state.preview = !!opts.preview;

    const pv = report.preview;
    $("resKicker").textContent = opts.sample ? "Sample chart" : "Chart calculated";
    $("resTitle").textContent = pv.bigThree[0].sign + " Sun · " + pv.bigThree[1].sign + " Moon";
    const nameBit = profile.name ? profile.name + " · " : "";
    $("resMeta").innerHTML = `<b>${nameBit}</b>${report.meta.birth} · ${report.meta.when} · ${report.meta.place}`;

    $("big3").innerHTML = pv.bigThree.map(b => `
      <div class="big3-card">
        <div class="role">${b.role}</div>
        <div class="glyph" aria-hidden="true">${b.glyph}</div>
        <div class="sign">${sign[window.Moonwake.SIGNS.indexOf(b.sign)]} ${b.sign}</div>
        <div class="deg">${b.deg}</div>
        <div class="note">${b.note}</div>
      </div>`).join("");

    $("chips").innerHTML = pv.keywordChips.map((k, i) => `<span class="chip${i === 1 ? " alt" : ""}">${k}</span>`).join("") +
      `<span class="chip alt">${chart.moonPhase.name}</span>`;

    $("summary").innerHTML = pv.summary;

    $("wheelBox").innerHTML = wheelSvg(chart);
    $("legend").innerHTML = `<span style="color:#6fb3d9">— trine</span><span style="color:#8fa06a">— sextile</span><span style="color:#d9534f">— square / opposition</span><span style="color:#f1dda9">☉ planet</span><span style="color:#ff9c9c">R retrograde</span>`;
    $("bars").innerHTML = pv.elementBars.map(b => `<div class="bar-row"><span>${b.label}</span><span class="bar"><i data-w="${b.value}"></i></span><span>${b.count}</span></div>`).join("");
    requestAnimationFrame(() => { setTimeout(() => document.querySelectorAll("#bars .bar i").forEach(i => i.style.width = i.dataset.w + "%"), 120); });

    // teasers: three locked sections shown as real excerpts behind blur
    const stripHtml = html => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const teaserSections = report.sections.filter(s => ["patterns", "love", "timeline"].includes(s.id));
    $("teasers").innerHTML = teaserSections.map(s => {
      let blurb = stripHtml(s.html);
      if (blurb.length > 300) blurb = blurb.slice(0, 300).replace(/\s+\S*$/, "") + " …";
      return `
      <div class="locked card" style="margin-bottom:1rem">
        <p class="kicker" style="margin-bottom:.3rem">Section ${s.num}</p>
        <h3 style="font-size:1.18rem;margin-bottom:.4rem">${s.title}</h3>
        <p class="blurred">${blurb}</p>
        <span class="lock-badge">🔒 Unlock to read</span>
      </div>`;
    }).join("");

    $("priceLabel").textContent = PRICE;
    $("priceLabel2").textContent = PRICE;

    $("intake").classList.add("hidden");
    $("result").classList.remove("hidden");
    $("result").classList.add("fade-in");
    if (!opts.noScroll) $("result").scrollIntoView({ behavior: "smooth", block: "start" });

    const unlocked = isUnlocked() || state.preview;
    if (unlocked) showFull();
    else { $("fullSection").classList.add("hidden"); $("paywall").classList.remove("hidden"); $("lockedZone").classList.remove("hidden"); }
  }

  function isUnlocked() {
    const u = store.get("moonwake.unlocked", null);
    return !!(u && u.at);
  }

  function showFull() {
    const rep = state.report;
    $("paywall").classList.add("hidden");
    $("lockedZone").classList.add("hidden");
    $("fullSection").classList.remove("hidden");
    const banner = $("unlockedBanner");
    banner.innerHTML = state.preview
      ? "<b>Sample full report.</b> This is a demo chart, unlocked exactly as a buyer's report appears after payment — nine sections, print/PDF and the 2160 × 2700 poster. <a href=\"reading.html#intake\">Enter your own birth details</a> to get yours."
      : "<b>Unlocked.</b> Your full reading is below. Print it as a PDF (nine sections, eight pages or so), or download the 2160 × 2700 poster of your chart.";

    /* a print-only cover line so a saved PDF carries who/what it is */
    const ph = $("printHead");
    if (ph) {
      const n = state.profile && state.profile.name ? state.profile.name + " · " : "";
      ph.innerHTML = `<div class="ph-brand">Moonwake · Natal Chart Report${state.preview ? " · SAMPLE" : ""}</div><div class="ph-title">${n}${state.chart.points.sun.signName} Sun · ${state.chart.points.moon.signName} Moon · ${state.chart.points.asc.signName} Rising</div><div class="ph-meta">${rep.meta.birth} · ${rep.meta.when} · ${rep.meta.place}</div>`;
    }
    if (state.profile && state.profile.name) document.title = state.profile.name + " — Natal Chart Report · Moonwake";
    document.body.classList.add("report-open");

    $("reportBody").innerHTML = rep.sections.map(s => `
      <section class="report-section" id="sec-${s.id}">
        <span class="snum">Section ${s.num}</span>
        <h2>${s.title}</h2>
        ${s.html}
      </section>`).join("");

    const shareText = `${state.chart.points.sun.signName} Sun · ${state.chart.points.moon.signName} Moon · ${state.chart.points.asc.signName} Rising`;
    $("shareRow").innerHTML = `
      <button class="share-btn primary" id="downloadPoster" type="button">⬇ Natal chart poster (2160 × 2700)</button>
      <button class="share-btn" id="downloadCard" type="button">⬇ Download result card</button>
      <button class="share-btn" id="nativeShare" type="button">↗ Share</button>
      <a class="share-btn" id="xShare" target="_blank" rel="noopener" href="https://twitter.com/intent/tweet?text=${encodeURIComponent("My chart: " + shareText + " — calculated properly at Moonwake")}&url=${encodeURIComponent(location.origin + location.pathname)}">𝕏 Post</a>
      <a class="share-btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent("My chart: " + shareText + " — " + location.origin + location.pathname)}">WhatsApp</a>
      <button class="share-btn" id="printBtn" type="button">🖨 Save as PDF</button>
      <button class="share-btn" id="copyLink" type="button">🔗 Copy link</button>`;

    $("printBtn").addEventListener("click", () => window.print());
    const posterBtn = $("downloadPoster");
    if (posterBtn) posterBtn.addEventListener("click", downloadPoster);
    $("copyLink").addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(location.href); toast("Link copied"); } catch (e) { toast("Copy it from the address bar"); }
    });
    $("downloadCard").addEventListener("click", () => shareCard());
    const ns = $("nativeShare");
    if (navigator.share) {
      ns.addEventListener("click", async () => {
        try {
          const blob = await cardBlob();
          if (blob && navigator.canShare && navigator.canShare({ files: [new File([blob], "moonwake.png", { type: "image/png" })] })) {
            await navigator.share({ files: [new File([blob], "moonwake.png", { type: "image/png" })], text: "My chart: " + shareText });
          } else {
            await navigator.share({ title: "Moonwake", text: "My chart: " + shareText, url: location.href });
          }
        } catch (e) {}
      });
    } else ns.style.display = "none";

    $("fullSection").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  /* ---------- share card ---------- */
  async function cardBlob() {
    const c = document.createElement("canvas");
    c.width = 1080; c.height = 1350;
    const x = c.getContext("2d");
    const ch = state.chart;
    const g = x.createLinearGradient(0, 0, 1080, 1350);
    g.addColorStop(0, "#12092a"); g.addColorStop(.55, "#0a0616"); g.addColorStop(1, "#1a0f33");
    x.fillStyle = g; x.fillRect(0, 0, 1080, 1350);
    const rg = x.createRadialGradient(540, 240, 40, 540, 300, 700);
    rg.addColorStop(0, "rgba(167,139,250,.35)"); rg.addColorStop(1, "rgba(167,139,250,0)");
    x.fillStyle = rg; x.fillRect(0, 0, 1080, 800);
    for (let i = 0; i < 220; i++) {
      const rx = Math.random() * 1080, ry = Math.random() * 1350, r = Math.random() * 1.7;
      x.globalAlpha = .15 + Math.random() * .6; x.fillStyle = "#fff";
      x.beginPath(); x.arc(rx, ry, r, 0, Math.PI * 2); x.fill();
    }
    x.globalAlpha = 1;
    x.strokeStyle = "rgba(230,196,124,.5)"; x.lineWidth = 2;
    x.strokeRect(46, 46, 1088 - 92, 1350 - 92);
    x.textAlign = "center";
    x.fillStyle = "#e6c47c"; x.font = "600 26px Georgia, serif";
    x.fillText("M O O N W A K E", 540, 140);
    x.fillStyle = "rgba(236,231,245,.7)"; x.font = "20px Helvetica, Arial";
    x.fillText("BIRTH CHART", 540, 178);

    const bt = state.report.preview.bigThree;
    const rows = [["SUN", bt[0].sign, "☉"], ["MOON", bt[1].sign, "☽"], ["RISING", bt[2].sign, "AC"]];
    rows.forEach((r, i) => {
      const y = 330 + i * 190;
      x.fillStyle = "rgba(230,196,124,.9)"; x.font = "20px Helvetica, Arial";
      x.fillText(r[0], 540, y);
      x.fillStyle = "#f6ead0"; x.font = "600 72px Georgia, serif";
      x.fillText(r[1], 540, y + 80);
    });
    x.fillStyle = "rgba(236,231,245,.82)"; x.font = "italic 30px Georgia, serif";
    x.fillText(state.report.preview.keywordChips.join("  ·  "), 540, 990);
    if (state.profile.name) {
      x.fillStyle = "rgba(167,139,250,.95)"; x.font = "24px Helvetica, Arial";
      x.fillText(state.profile.name.toUpperCase(), 540, 1060);
    }
    x.fillStyle = "rgba(236,231,245,.55)"; x.font = "20px Helvetica, Arial";
    x.fillText("calculated from a real ephemeris", 540, 1215);
    x.fillStyle = "rgba(230,196,124,.75)"; x.font = "20px Helvetica, Arial";
    x.fillText("moonwake · " + location.host + location.pathname, 540, 1250);
    return new Promise(res => c.toBlob(res, "image/png"));
  }
  async function shareCard() {
    const blob = await cardBlob();
    if (!blob) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "moonwake-chart.png";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast("Result card saved");
  }

  /* ---------- 2160 × 2700 poster ---------- */
  async function downloadPoster() {
    const btn = $("downloadPoster");
    if (!btn || !state.chart || !state.report) return;
    const label = btn.textContent;
    btn.disabled = true;
    btn.textContent = "Drawing your poster…";
    try {
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      if (!window.MoonwakePoster) throw new Error("poster module missing");
      const blob = await window.MoonwakePoster.blob(state.profile, state.chart, state.report);
      if (!blob) throw new Error("could not render");
      const slug = (state.profile && state.profile.name ? state.profile.name : "moonwake")
        .toLowerCase().replace(/[^a-z0-9\u3131-\uD79D]+/g, "-").replace(/^-|-$/g, "") || "moonwake";
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = slug + "-natal-chart-poster.png";
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
      toast("Poster saved — 2160 × 2700 PNG");
    } catch (e) {
      toast("Couldn't draw the poster — try the print button instead");
    } finally {
      btn.disabled = false;
      btn.textContent = label;
    }
  }

  /* ---------- checkout ---------- */
  function checkout() {
    const url = cfg.POLAR_CHECKOUT_URL;
    if (isPlaceholder(url)) {
      modal("Checkout opens shortly", `<p>The report engine is live and your chart is already calculated — the payment link is being connected right now.</p>
        <p style="font-size:.86rem;color:#9a90b3">Your details stay saved in this browser, so when the link goes live you can unlock this exact reading with one tap.</p>`);
      return;
    }
    store.set("moonwake.pending", { at: Date.now(), profile: state.profile });
    if (state.profile) store.set("moonwake.profile", state.profile);
    window.location.href = url;
  }

  $("unlockBtn").addEventListener("click", checkout);
  $("alreadyLink").addEventListener("click", e => {
    e.preventDefault();
    const portal = cfg.POLAR_PORTAL_URL;
    if (isPlaceholder(portal)) {
      modal("Restore a purchase", `<p>Your report restores automatically when you come back from checkout on this device. If you've lost that link, use the receipt in your email — every order can be reopened from the customer portal.</p>
        <p style="font-size:.86rem;color:#9a90b3">Already unlocked on this device? Reload this page with your birth details and the full reading will appear.</p>`);
    } else window.open(portal, "_blank", "noopener");
  });

  form.addEventListener("submit", e => {
    e.preventDefault();
    var profile = readForm();
    if (!profile) return;
    /* the sample preview ends here — this is the visitor's own chart */
    state.preview = false;
    const btn = $("calcBtn");
    const label = btn.textContent;
    btn.disabled = true;
    btn.textContent = "Reading the sky at your birth minute…";
    store.set("moonwake.profile", profile);
    setTimeout(() => {
      try { render(profile, {}); }
      finally { btn.disabled = false; btn.textContent = label; }
    }, 40);
  });

  $("editBtn").addEventListener("click", () => {
    $("result").classList.add("hidden");
    $("fullSection").classList.add("hidden");
    $("intake").classList.remove("hidden");
    $("intake").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  /* ---------- boot ---------- */
  const params = new URLSearchParams(location.search);
  const isSample = params.get("sample") === "1";
  const paidReturn = !isSample && (params.has("checkout_id") || params.get("checkout") === "success" || params.get("paid") === "1" || params.get("unlock") === "1" || location.hash === "#unlocked");
  if (paidReturn) {
    store.set("moonwake.unlocked", { at: Date.now(), ref: params.get("checkout_id") || "return" });
    history.replaceState({}, "", location.pathname);
  }

  if (isSample) {
    const demo = { name: "Ava", y: 1997, mo: 9, d: 23, hh: 7, mi: 42, timeKnown: true, lat: 51.51, lon: -0.13, tz: "Europe/London", cityLabel: "London, UK" };
    fillForm(demo);
    $("sampleBanner").classList.remove("hidden");
    render(demo, { sample: true, noScroll: true, preview: params.get("full") === "1" });
    return;
  }

  const saved = store.get("moonwake.profile", null);
  const fromUrl = params.get("d") && params.get("mo") && params.get("y");
  if (fromUrl) {
    const p = {
      name: params.get("name") || "", y: +params.get("y"), mo: +params.get("mo"), d: +params.get("d"),
      hh: +(params.get("hh") || 12), mi: +(params.get("mi") || 0), timeKnown: params.get("t") === "1",
      lat: +params.get("lat"), lon: +params.get("lon"), tz: params.get("tz") || "UTC", cityLabel: params.get("city") || ""
    };
    if (!isNaN(p.lat) && !isNaN(p.lon)) {
      store.set("moonwake.profile", p);
      fillForm(p);
      render(p, {});
      return;
    }
  }
  if (saved && saved.y && paidReturn) {
    fillForm(saved);
    render(saved, {});
  } else if (saved && saved.y) {
    fillForm(saved);
  }
  if (paidReturn && !store.get("moonwake.profile", null)) {
    const pn = $("paidNote");
    if (pn) pn.classList.remove("hidden");
    toast("Payment received — enter your birth details to open the report");
  }
})();
