/* ------------------------------------------------------------------
   Moonwake — 2160 × 2700 print poster ("Natal Chart").
   Everything is drawn on a canvas: no network, no server, no fonts
   fetched from anywhere but the ones the page already loaded.

   window.MoonwakePoster.build(profile, chart, report) → HTMLCanvasElement
   window.MoonwakePoster.blob(profile, chart, report)  → Promise<Blob>
   ------------------------------------------------------------------ */
(function () {
  "use strict";

  var W = 2160, H = 2700;

  var SERIF = "'Cormorant Garamond', 'Georgia', 'DejaVu Serif', serif";
  var SANS = "'InterVar', 'Helvetica Neue', Arial, sans-serif";
  var SIGNS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];
  var SIGN_GLYPH = ["\u2648", "\u2649", "\u264A", "\u264B", "\u264C", "\u264D", "\u264E", "\u264F", "\u2650", "\u2651", "\u2652", "\u2653"];
  var PLANETS = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto"];
  var EL_COLOR = { fire: "#e2653c", earth: "#8fa06a", air: "#9fb8e0", water: "#6fa3b8" };
  var ELEMENT_OF_SIGN = ["fire", "earth", "air", "water", "fire", "earth", "air", "water", "fire", "earth", "air", "water"];
  var ASPECT_STROKE = {
    conjunction: "rgba(230,196,124,.55)",
    opposition: "rgba(217,83,79,.55)",
    square: "rgba(217,83,79,.45)",
    trine: "rgba(111,179,217,.50)",
    sextile: "rgba(143,160,106,.45)",
    quincunx: "rgba(180,160,200,.30)"
  };

  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function hexA(hex, a) {
    var h = String(hex).replace("#", "");
    return "rgba(" + parseInt(h.slice(0, 2), 16) + "," + parseInt(h.slice(2, 4), 16) + "," + parseInt(h.slice(4, 6), 16) + "," + a + ")";
  }
  function fitFont(ctx, text, maxW, size, weight, family, minSize) {
    var s = size;
    do {
      ctx.font = weight + " " + s + "px " + family;
      if (ctx.measureText(text).width <= maxW) break;
      s -= 2;
    } while (s > (minSize || 20));
    return s;
  }
  function tracked(ctx, text, x, y, spacing) {
    /* canvas letterSpacing is not universal — draw per character as a fallback */
    if ("letterSpacing" in ctx) {
      var prev = ctx.letterSpacing;
      ctx.letterSpacing = spacing + "px";
      ctx.fillText(text, x, y);
      ctx.letterSpacing = prev || "0px";
      return;
    }
    var chars = String(text).split("");
    var total = 0, i;
    for (i = 0; i < chars.length; i++) total += ctx.measureText(chars[i]).width + spacing;
    total -= spacing;
    var cx = x - total / 2;
    var align = ctx.textAlign;
    ctx.textAlign = "left";
    for (i = 0; i < chars.length; i++) {
      ctx.fillText(chars[i], cx, y);
      cx += ctx.measureText(chars[i]).width + spacing;
    }
    ctx.textAlign = align;
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /* ---------------- chart wheel, drawn natively at poster scale ---------------- */
  function drawWheel(ctx, chart, cx, cy, R) {
    var k = R / 196;                       /* the page wheel is drawn in a 420 box, R=196 */
    var asc = chart.points.asc.lon;
    var bandOut = R - 4 * k, bandIn = R * 0.80, glyphR = R * 0.905, planetR = R * 0.575;
    var theta = function (lon) { return (180 + (lon - asc)) * Math.PI / 180; };
    var pt = function (lon, r) { return [cx + r * Math.cos(theta(lon)), cy - r * Math.sin(theta(lon))]; };

    /* disc */
    var disc = ctx.createRadialGradient(cx, cy - R * 0.2, R * 0.1, cx, cy, R);
    disc.addColorStop(0, "#1b1130");
    disc.addColorStop(0.65, "#0e0820");
    disc.addColorStop(1, "#08040f");
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fillStyle = disc; ctx.fill();

    /* halo rings */
    var rings = [[1.0, .85, 3 * k, "#e6c47c"], [0.80, .28, 2 * k, "#e6c47c"], [0.36, .14, 1.6 * k, "#e6c47c"]];
    rings.forEach(function (r) {
      var g = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
      g.addColorStop(0, hexA(r[3], r[1]));
      g.addColorStop(0.5, hexA("#a78bfa", r[1] * 0.8));
      g.addColorStop(1, hexA(r[3], r[1]));
      ctx.beginPath(); ctx.arc(cx, cy, R * r[0], 0, Math.PI * 2);
      ctx.strokeStyle = g; ctx.lineWidth = r[2]; ctx.stroke();
    });

    /* alternating sector wash + sign dividers */
    for (var s = 0; s < 12; s++) {
      var a0 = s * 30, a1 = a0 + 30;
      if (s % 2 === 0) {
        ctx.beginPath();
        var p1 = pt(a0, bandIn), p2 = pt(a1, bandIn), p3 = pt(a1, bandOut), p4 = pt(a0, bandOut);
        ctx.moveTo(p1[0], p1[1]);
        ctx.arc(cx, cy, bandIn, -theta(a0), -theta(a1), true);
        ctx.lineTo(p3[0], p3[1]);
        ctx.arc(cx, cy, bandOut, -theta(a1), -theta(a0), false);
        ctx.closePath();
        ctx.fillStyle = "rgba(167,139,250,.045)";
        ctx.fill();
      }
      var d1 = pt(a0, bandIn), d2 = pt(a0, bandOut);
      ctx.beginPath(); ctx.moveTo(d1[0], d1[1]); ctx.lineTo(d2[0], d2[1]);
      ctx.strokeStyle = "rgba(230,196,124,.28)"; ctx.lineWidth = 1.4 * k; ctx.stroke();
    }

    /* degree ticks */
    for (var deg = 0; deg < 360; deg += 5) {
      var big = deg % 30 === 0;
      var t1 = pt(deg, bandIn), t2 = pt(deg, bandIn - (big ? 14 : 7) * k);
      ctx.beginPath(); ctx.moveTo(t1[0], t1[1]); ctx.lineTo(t2[0], t2[1]);
      ctx.strokeStyle = "rgba(230,196,124," + (big ? .50 : .18) + ")";
      ctx.lineWidth = (big ? 1.6 : 1.0) * k;
      ctx.stroke();
    }

    /* sign glyphs */
    for (var g2 = 0; g2 < 12; g2++) {
      var mid = g2 * 30 + 15;
      var gp = pt(mid, glyphR);
      var signIndex = (chart.ascSign + g2) % 12;
      ctx.font = "400 " + Math.round(24 * k) + "px " + SERIF;
      ctx.fillStyle = hexA(EL_COLOR[ELEMENT_OF_SIGN[signIndex]], 0.95);
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(SIGN_GLYPH[signIndex], gp[0], gp[1]);
    }

    /* aspect lines */
    chart.aspects.filter(function (a) {
      return ASPECT_STROKE[a.aspect.key] && PLANETS.indexOf(a.a) >= 0 && PLANETS.indexOf(a.b) >= 0;
    }).forEach(function (a) {
      var p1 = pt(chart.points[a.a].lon, R * 0.335), p2 = pt(chart.points[a.b].lon, R * 0.335);
      ctx.beginPath(); ctx.moveTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]);
      ctx.strokeStyle = ASPECT_STROKE[a.aspect.key];
      ctx.lineWidth = 1.1 * k;
      ctx.stroke();
    });

    /* centre mark */
    ctx.beginPath(); ctx.arc(cx, cy, 4 * k, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(230,196,124,.75)"; ctx.fill();

    /* planets with a simple collision spread */
    var list = PLANETS.map(function (key) { return chart.points[key]; }).sort(function (a, b) { return a.lon - b.lon; });
    var placed = [];
    list.forEach(function (p) {
      var r = planetR, tries = 0;
      while (placed.some(function (q) { return Math.abs(((q.lon - p.lon + 540) % 360) - 180) > 169 && Math.abs(q.r - r) < 1; }) && tries < 5) {
        r -= 15 * k; tries++;
      }
      placed.push({ lon: p.lon, r: r });
      var pos = pt(p.lon, r), edge = pt(p.lon, bandIn - 2 * k), tick = pt(p.lon, r + 13 * k);
      ctx.beginPath(); ctx.moveTo(tick[0], tick[1]); ctx.lineTo(edge[0], edge[1]);
      ctx.strokeStyle = "rgba(230,196,124,.30)"; ctx.lineWidth = 1.1 * k; ctx.stroke();

      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.font = "400 " + Math.round(25 * k) + "px " + SERIF;
      ctx.fillStyle = "#f6e7bd";
      ctx.fillText(p.glyph, pos[0], pos[1] - 4 * k);

      ctx.font = "500 " + Math.round(11 * k) + "px " + SANS;
      ctx.fillStyle = "rgba(185,174,224,.92)";
      var degLabel = Math.floor(p.degInSign) + "\u00B0";
      ctx.fillText(degLabel, pos[0], pos[1] + 16 * k);

      if (p.retro) {
        ctx.font = "600 " + Math.round(10 * k) + "px " + SANS;
        ctx.fillStyle = "rgba(255,156,156,.9)";
        ctx.fillText("R", pos[0] + 17 * k, pos[1] - 10 * k);
      }
    });

    /* axes */
    var angles = [["asc", "AC", "#e6c47c"], ["mc", "MC", "#c9bcff"]];
    angles.forEach(function (ax) {
      var p = chart.points[ax[0]];
      var end = pt(p.lon, R + 16 * k);
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(end[0], end[1]);
      ctx.strokeStyle = hexA(ax[2], .55);
      ctx.lineWidth = 2 * k;
      ctx.setLineDash([9 * k, 7 * k]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = "600 " + Math.round(12 * k) + "px " + SANS;
      ctx.fillStyle = ax[2];
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(ax[1], end[0], end[1]);
    });
    [["dsc", "DC"], ["ic", "IC"]].forEach(function (ax) {
      var p = chart.points[ax[0]];
      var end = pt(p.lon, R + 16 * k);
      ctx.font = "500 " + Math.round(11 * k) + "px " + SANS;
      ctx.fillStyle = "rgba(200,189,160,.75)";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(ax[1], end[0], end[1]);
    });
  }

  /* ---------------- poster ---------------- */
  function build(profile, chart, report) {
    var canvas = document.createElement("canvas");
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext("2d");
    var seed = hash([(profile && profile.name) || "", report.meta.birth, report.meta.place].join("|"));
    var rand = rng(seed);
    var gold = "#e6c47c";

    /* background */
    var bg = ctx.createLinearGradient(0, 0, W * 0.6, H);
    bg.addColorStop(0, "#0a0616");
    bg.addColorStop(0.45, "#0d0820");
    bg.addColorStop(1, "#070310");
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

    var neb = ctx.createRadialGradient(W * 0.5, H * 0.18, 80, W * 0.5, H * 0.30, W * 0.95);
    neb.addColorStop(0, "rgba(120,84,190,.30)");
    neb.addColorStop(0.45, "rgba(70,48,130,.14)");
    neb.addColorStop(1, "rgba(10,6,22,0)");
    ctx.fillStyle = neb; ctx.fillRect(0, 0, W, H);

    var neb2 = ctx.createRadialGradient(W * 0.86, H * 0.88, 60, W * 0.86, H * 0.88, W * 0.7);
    neb2.addColorStop(0, "rgba(90,60,150,.20)");
    neb2.addColorStop(1, "rgba(10,6,22,0)");
    ctx.fillStyle = neb2; ctx.fillRect(0, 0, W, H);

    /* stars */
    for (var i = 0; i < 900; i++) {
      var x = rand() * W, y = rand() * H, r = rand() * 2.6 + 0.5;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,250,240," + (rand() * 0.55 + 0.05).toFixed(3) + ")";
      ctx.fill();
    }
    /* a few brighter stars with crosses */
    for (var b = 0; b < 26; b++) {
      var sx = rand() * W, sy = rand() * H, sr = rand() * 5 + 3;
      ctx.beginPath(); ctx.arc(sx, sy, sr * .45, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,248,236,.85)"; ctx.fill();
      ctx.strokeStyle = "rgba(255,248,236,.30)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(sx - sr, sy); ctx.lineTo(sx + sr, sy); ctx.moveTo(sx, sy - sr); ctx.lineTo(sx, sy + sr); ctx.stroke();
    }

    /* frame */
    function frame(inset, width, color) {
      ctx.strokeStyle = color; ctx.lineWidth = width;
      ctx.strokeRect(inset, inset, W - inset * 2, H - inset * 2);
    }
    frame(64, 3, "rgba(230,196,124,.55)");
    frame(84, 1.4, "rgba(167,139,250,.35)");
    frame(112, 1, "rgba(230,196,124,.18)");

    /* corner ornaments */
    [[112, 112, 1, 1], [W - 112, 112, -1, 1], [112, H - 112, 1, -1], [W - 112, H - 112, -1, -1]].forEach(function (c) {
      var len = 86;
      ctx.strokeStyle = "rgba(230,196,124,.85)"; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(c[0], c[1] + len * c[3]);
      ctx.lineTo(c[0], c[1]);
      ctx.lineTo(c[0] + len * c[2], c[1]);
      ctx.stroke();
      ctx.beginPath(); ctx.arc(c[0] + 22 * c[2], c[1] + 22 * c[3], 6, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(230,196,124,.9)"; ctx.fill();
      ctx.beginPath(); ctx.arc(c[0] + 22 * c[2], c[1] + 22 * c[3], 14, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(230,196,124,.45)"; ctx.lineWidth = 1.2; ctx.stroke();
    });

    /* header */
    ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#f3e6c8";
    ctx.font = "600 62px " + SANS;
    tracked(ctx, "MOONWAKE", W / 2, 210, 26);

    ctx.fillStyle = "rgba(236,227,246,.60)";
    ctx.font = "500 27px " + SANS;
    tracked(ctx, "NATAL CHART \u00B7 DEEP REPORT", W / 2, 262, 12);

    /* rule */
    function rule(y, w) {
      var g = ctx.createLinearGradient(W / 2 - w / 2, 0, W / 2 + w / 2, 0);
      g.addColorStop(0, "rgba(230,196,124,0)");
      g.addColorStop(0.5, "rgba(230,196,124,.65)");
      g.addColorStop(1, "rgba(230,196,124,0)");
      ctx.fillStyle = g; ctx.fillRect(W / 2 - w / 2, y, w, 2);
    }
    rule(300, 620);

    /* name + birth line */
    var nm = (report.meta.name || "").trim();
    ctx.fillStyle = "#fdf6e8";
    if (nm) {
      var ns = fitFont(ctx, nm, 1560, 128, "500", SERIF, 60);
      ctx.font = "500 " + ns + "px " + SERIF;
      ctx.fillText(nm, W / 2, 425);
    }
    ctx.fillStyle = "rgba(232,223,240,.78)";
    var birthLine = report.meta.birth + "  \u00B7  " + report.meta.when;
    var bs = fitFont(ctx, birthLine, 1560, 38, "400", SANS, 22);
    ctx.font = "400 " + bs + "px " + SANS;
    ctx.fillText(birthLine, W / 2, nm ? 490 : 420);
    ctx.fillStyle = "rgba(200,189,160,.62)";
    ctx.font = "400 30px " + SERIF;
    ctx.fillText(report.meta.place, W / 2, nm ? 538 : 468);

    /* wheel */
    var cx = W / 2, cy = 1335, R = 618;
    drawWheel(ctx, chart, cx, cy, R);

    /* core trio */
    var bt = report.preview.bigThree;
    var colW = 520, startX = W / 2 - colW;
    bt.forEach(function (item, idx) {
      var x = startX + idx * colW;
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(230,196,124,.85)";
      ctx.font = "600 22px " + SANS;
      tracked(ctx, item.role.toUpperCase(), x, 2085, 9);

      ctx.fillStyle = "#f6ead0";
      var sz = fitFont(ctx, item.sign, colW - 60, 74, "500", SERIF, 40);
      ctx.font = "500 " + sz + "px " + SERIF;
      ctx.fillText(item.sign, x, 2172);

      ctx.fillStyle = "rgba(200,189,160,.85)";
      ctx.font = "500 25px " + SANS;
      ctx.fillText(item.deg, x, 2212);
    });

    /* element balance */
    var elemY = 2300;
    var bars = ["fire", "earth", "air", "water"].map(function (k) {
      return { key: k, value: Math.round((chart.elements[k] / 11) * 100), count: chart.elements[k] };
    });
    var barW = 300, gap = 60, totalW = barW * 4 + gap * 3, bx = W / 2 - totalW / 2;
    ctx.fillStyle = "rgba(236,227,246,.45)";
    ctx.font = "600 20px " + SANS;
    tracked(ctx, "ELEMENT BALANCE", W / 2, 2262, 8);
    bars.forEach(function (bar, i2) {
      var x2 = bx + i2 * (barW + gap);
      ctx.fillStyle = "rgba(255,255,255,.10)";
      roundRect(ctx, x2, elemY, barW, 12, 6); ctx.fill();
      ctx.fillStyle = hexA(EL_COLOR[bar.key], .95);
      roundRect(ctx, x2, elemY, Math.max(10, barW * bar.value / 100), 12, 6); ctx.fill();
      ctx.fillStyle = "rgba(236,227,246,.62)";
      ctx.font = "500 20px " + SANS;
      ctx.textAlign = "center";
      ctx.fillText(bar.key.toUpperCase() + " " + bar.value + "%", x2 + barW / 2, elemY + 42);
    });

    /* footer */
    rule(2400, 760);
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(236,227,246,.60)";
    ctx.font = "400 30px " + SERIF;
    ctx.fillText("Calculated from a real ephemeris \u2014 whole-sign houses, measured aspects.", W / 2, 2452);
    ctx.fillStyle = "rgba(230,196,124,.80)";
    ctx.font = "600 20px " + SANS;
    tracked(ctx, "MOONWAKE \u00B7 BIRTH CHART & SOULMATE READINGS", W / 2, 2502, 6);
    ctx.fillStyle = "rgba(200,189,160,.45)";
    ctx.font = "400 19px " + SANS;
    tracked(ctx, report.meta.utc ? "UT " + report.meta.utc.replace("T", " ").replace("Z", "") : "", W / 2, 2540, 3);

    return canvas;
  }

  function blob(profile, chart, report) {
    var canvas = build(profile, chart, report);
    return new Promise(function (res) { canvas.toBlob(res, "image/png"); });
  }

  window.MoonwakePoster = { build: build, blob: blob, W: W, H: H };
})();
