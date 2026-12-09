/* ------------------------------------------------------------------
   PawAura — 2160 × 2700 "Royal Aura Portrait".
   Photo + velvet mat + gold frame + constellation + engraved name,
   drawn on a canvas in the browser. Nothing is uploaded.

   window.PawAuraRoyal.build(reading, image) → HTMLCanvasElement
   window.PawAuraRoyal.blob(reading, image)  → Promise<Blob>
   ------------------------------------------------------------------ */
(function () {
  "use strict";

  var W = 2160, H = 2700;
  var SERIF = "'Cormorant Garamond', Georgia, 'DejaVu Serif', serif";
  var SANS = "'InterVar', 'Helvetica Neue', Arial, sans-serif";

  var CONSTELLATIONS = [
    { name: "Canis Major", latin: "The Great Dog", stars: [[0.12, 0.30], [0.30, 0.16], [0.52, 0.24], [0.72, 0.42], [0.86, 0.66], [0.60, 0.74], [0.34, 0.62]] },
    { name: "Felis", latin: "The Cat", stars: [[0.10, 0.52], [0.28, 0.30], [0.48, 0.14], [0.70, 0.26], [0.88, 0.48], [0.66, 0.70], [0.38, 0.72]] },
    { name: "Lepus Minor", latin: "The Small Hare", stars: [[0.18, 0.24], [0.40, 0.18], [0.62, 0.30], [0.80, 0.52], [0.58, 0.66], [0.30, 0.58]] },
    { name: "Avis Noctis", latin: "The Night Bird", stars: [[0.14, 0.66], [0.26, 0.40], [0.46, 0.20], [0.66, 0.22], [0.84, 0.40], [0.74, 0.62], [0.48, 0.74]] }
  ];

  var ROMAN = ["MMXXVI", "MMXXVII", "MMXXVIII"];

  function hash(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hexA(hex, a) {
    var h = String(hex).replace("#", "");
    return "rgba(" + parseInt(h.slice(0, 2), 16) + "," + parseInt(h.slice(2, 4), 16) + "," + parseInt(h.slice(4, 6), 16) + "," + a + ")";
  }
  function mix(hexA1, hexB1, t) {
    function p(h) { h = String(h).replace("#", ""); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
    var a = p(hexA1), b = p(hexB1);
    return "rgb(" + Math.round(a[0] + (b[0] - a[0]) * t) + "," + Math.round(a[1] + (b[1] - a[1]) * t) + "," + Math.round(a[2] + (b[2] - a[2]) * t) + ")";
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
    if ("letterSpacing" in ctx) {
      var prev = ctx.letterSpacing;
      ctx.letterSpacing = spacing + "px";
      ctx.fillText(text, x, y);
      ctx.letterSpacing = prev || "0px";
      return;
    }
    var chars = String(text).split(""), i, total = 0;
    for (i = 0; i < chars.length; i++) total += ctx.measureText(chars[i]).width + spacing;
    total -= spacing;
    var cx = x - total / 2, align = ctx.textAlign;
    ctx.textAlign = "left";
    for (i = 0; i < chars.length; i++) { ctx.fillText(chars[i], cx, y); cx += ctx.measureText(chars[i]).width + spacing; }
    ctx.textAlign = align;
  }
  function archPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y + r);
    ctx.arc(x + w / 2, y + r, r, Math.PI, 0, false);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
  }
  function coveredArc(ctx, img, x, y, w, h) {
    var iw = img.width || img.naturalWidth, ih = img.height || img.naturalHeight;
    var target = w / h, source = iw / ih;
    var sw, sh, sx, sy;
    if (source > target) { sh = ih; sw = ih * target; sx = (iw - sw) / 2; sy = 0; }
    else { sw = iw; sh = iw / target; sx = 0; sy = (ih - sh) * 0.38; }
    ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  }
  function paw(ctx, cx, cy, s, color) {
    ctx.save(); ctx.fillStyle = color;
    ctx.beginPath(); ctx.ellipse(cx, cy + s * 0.30, s * 0.46, s * 0.38, 0, 0, Math.PI * 2); ctx.fill();
    [[-0.52, -0.18, 0.20], [-0.19, -0.44, 0.21], [0.19, -0.44, 0.21], [0.52, -0.18, 0.20]].forEach(function (t) {
      ctx.beginPath(); ctx.ellipse(cx + t[0] * s, cy + t[1] * s, t[2] * s, t[2] * s * 1.15, 0, 0, Math.PI * 2); ctx.fill();
    });
    ctx.restore();
  }
  function star(ctx, x, y, r, color) {
    ctx.save(); ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x + r * 0.16, y - r * 0.16, x + r, y);
    ctx.quadraticCurveTo(x + r * 0.16, y + r * 0.16, x, y + r);
    ctx.quadraticCurveTo(x - r * 0.16, y + r * 0.16, x - r, y);
    ctx.quadraticCurveTo(x - r * 0.16, y - r * 0.16, x, y - r);
    ctx.fill(); ctx.restore();
  }

  function drawConstellation(ctx, points, cx, cy, size, color, alpha) {
    var pts = points.map(function (p) { return [cx + (p[0] - 0.5) * size, cy + (p[1] - 0.5) * size]; });
    ctx.save();
    ctx.strokeStyle = hexA("#e9d3a0", alpha * 0.55);
    ctx.lineWidth = 2;
    ctx.beginPath();
    pts.forEach(function (p, i) { i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); });
    ctx.stroke();
    pts.forEach(function (p, i) {
      ctx.beginPath(); ctx.arc(p[0], p[1], i === 0 ? 7 : 5, 0, Math.PI * 2);
      ctx.fillStyle = hexA("#fff6e2", alpha); ctx.fill();
      ctx.beginPath(); ctx.arc(p[0], p[1], i === 0 ? 16 : 12, 0, Math.PI * 2);
      ctx.fillStyle = hexA("#fff6e2", alpha * 0.14); ctx.fill();
    });
    ctx.restore();
  }

  function build(r, img) {
    var canvas = document.createElement("canvas");
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext("2d");
    var aura = r.aura;
    var seed = (r.seed || 7) >>> 0;
    var rand = rng(seed);
    var con = CONSTELLATIONS[seed % CONSTELLATIONS.length];

    /* ---------- velvet ground ---------- */
    var base = ctx.createLinearGradient(0, 0, W * 0.35, H);
    base.addColorStop(0, "#170a16");
    base.addColorStop(0.42, "#23101f");
    base.addColorStop(1, "#0c0610");
    ctx.fillStyle = base; ctx.fillRect(0, 0, W, H);

    /* velvet folds — soft vertical bands */
    for (var f = 0; f < 26; f++) {
      var fx = (f / 26) * W + rand() * 40 - 20;
      var fw = 60 + rand() * 130;
      var g = ctx.createLinearGradient(fx, 0, fx + fw, 0);
      var hi = rand() > 0.5;
      g.addColorStop(0, "rgba(255,240,225,0)");
      g.addColorStop(0.5, "rgba(" + (hi ? "255,240,225" : "0,0,0") + "," + (0.012 + rand() * 0.022).toFixed(3) + ")");
      g.addColorStop(1, "rgba(255,240,225,0)");
      ctx.fillStyle = g; ctx.fillRect(fx, 0, fw, H);
    }
    /* velvet grain */
    for (var n = 0; n < 22000; n++) {
      var nx = rand() * W, ny = rand() * H;
      ctx.fillStyle = rand() > 0.5 ? "rgba(255,240,225,.022)" : "rgba(0,0,0,.05)";
      ctx.fillRect(nx, ny, 2, 2);
    }
    /* aura bloom from behind the portrait */
    var bloom = ctx.createRadialGradient(W / 2, 1180, 120, W / 2, 1180, 1250);
    bloom.addColorStop(0, hexA(aura.hex, 0.20));
    bloom.addColorStop(0.45, hexA(aura.hex, 0.06));
    bloom.addColorStop(1, hexA(aura.hex, 0));
    ctx.fillStyle = bloom; ctx.fillRect(0, 0, W, H);

    /* faint stars behind everything */
    for (var s2 = 0; s2 < 420; s2++) {
      var sx = rand() * W, sy = rand() * H, sr = rand() * 1.8 + 0.4;
      ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,246,232," + (rand() * 0.4 + 0.04).toFixed(3) + ")";
      ctx.fill();
    }
    drawConstellation(ctx, con.stars, W / 2, 300, 520, "#e9d3a0", 0.32);

    /* vignette */
    var vig = ctx.createRadialGradient(W / 2, H / 2, H * 0.22, W / 2, H / 2, H * 0.78);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(0,0,0,.55)");
    ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H);

    /* ---------- gold frame ---------- */
    function goldLine(inset, width, alpha) {
      ctx.strokeStyle = "rgba(226,192,126," + alpha + ")";
      ctx.lineWidth = width;
      ctx.strokeRect(inset, inset, W - inset * 2, H - inset * 2);
    }
    goldLine(58, 6, 0.85);
    goldLine(78, 2, 0.45);
    goldLine(104, 1.4, 0.30);

    /* ornamental corners: a small arc + dot, drawn eight times */
    [[104, 104, 1, 1], [W - 104, 104, -1, 1], [104, H - 104, 1, -1], [W - 104, H - 104, -1, -1]].forEach(function (c) {
      ctx.save();
      ctx.strokeStyle = "rgba(232,201,138,.9)"; ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(c[0], c[1] + 120 * c[3]); ctx.lineTo(c[0], c[1]); ctx.lineTo(c[0] + 120 * c[2], c[1]);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(c[0] + 26 * c[2], c[1] + 26 * c[3], 46, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(232,201,138,.42)"; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.beginPath();
      ctx.arc(c[0] + 26 * c[2], c[1] + 26 * c[3], 10, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(240,212,152,.95)"; ctx.fill();
      ctx.restore();
    });

    /* ---------- header ---------- */
    ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#f7ecd8";
    ctx.font = "600 46px " + SANS;
    tracked(ctx, "PAWAURA", W / 2, 178, 22);
    ctx.fillStyle = "rgba(236,214,180,.62)";
    ctx.font = "500 22px " + SANS;
    tracked(ctx, "ROYAL AURA PORTRAIT", W / 2, 226, 12);

    /* ---------- portrait: arched frame ---------- */
    var pw = 1240, ph = 1268, px = (W - pw) / 2, py = 414, pr = pw / 2;

    /* halo behind the arch */
    var halo = ctx.createRadialGradient(W / 2, py + pr * 0.9, pw * 0.18, W / 2, py + pr * 0.9, pw * 0.95);
    halo.addColorStop(0, hexA(aura.hex, 0.34));
    halo.addColorStop(0.6, hexA(aura.hex2, 0.10));
    halo.addColorStop(1, hexA(aura.hex, 0));
    ctx.fillStyle = halo;
    archPath(ctx, px - 60, py - 60, pw + 120, ph + 110, pr + 55);
    ctx.fill();

    /* velvet mat inside the frame */
    archPath(ctx, px - 26, py - 26, pw + 52, ph + 52, pr + 26);
    var matG = ctx.createLinearGradient(px, py, px + pw, py + ph);
    matG.addColorStop(0, mix(aura.hex, "#1a0d16", 0.82));
    matG.addColorStop(0.5, "#2a1220");
    matG.addColorStop(1, mix(aura.hex2, "#150a12", 0.86));
    ctx.fillStyle = matG; ctx.fill();

    /* photo */
    ctx.save();
    archPath(ctx, px, py, pw, ph, pr);
    ctx.clip();
    if (img) {
      coveredArc(ctx, img, px, py, pw, ph);
      var warm = ctx.createLinearGradient(0, py, 0, py + ph);
      warm.addColorStop(0, hexA(aura.hex, 0.14));
      warm.addColorStop(0.55, "rgba(20,8,18,.05)");
      warm.addColorStop(1, "rgba(14,6,14,.55)");
      ctx.fillStyle = warm; ctx.fillRect(px, py, pw, ph);
    } else {
      var g2 = ctx.createLinearGradient(px, py, px + pw, py + ph);
      g2.addColorStop(0, hexA(aura.hex, 0.55));
      g2.addColorStop(1, hexA(aura.hex2, 0.22));
      ctx.fillStyle = "#1b1020"; ctx.fillRect(px, py, pw, ph);
      ctx.fillStyle = g2; ctx.fillRect(px, py, pw, ph);
      paw(ctx, W / 2, py + ph * 0.55, 260, "rgba(255,250,240,.86)");
    }
    ctx.restore();

    /* gold stroke around the arch (double) */
    archPath(ctx, px, py, pw, ph, pr);
    ctx.strokeStyle = "rgba(240,212,152,.95)"; ctx.lineWidth = 9; ctx.stroke();
    archPath(ctx, px - 18, py - 18, pw + 36, ph + 36, pr + 18);
    ctx.strokeStyle = "rgba(226,192,126,.42)"; ctx.lineWidth = 2.4; ctx.stroke();
    archPath(ctx, px + 14, py + 14, pw - 28, ph - 28, pr - 14);
    ctx.strokeStyle = "rgba(255,240,210,.28)"; ctx.lineWidth = 1.6; ctx.stroke();

    /* sparkles on the arch */
    [[0.06, 0.30], [0.94, 0.30], [0.5, 0.035], [0.16, 0.86], [0.84, 0.86]].forEach(function (p) {
      star(ctx, px + pw * p[0], py + ph * p[1], 13, "rgba(255,248,232,.92)");
    });

    /* ---------- constellation medallion ---------- */
    var my = 1786;
    ctx.save();
    ctx.strokeStyle = "rgba(232,201,138,.55)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(W / 2, my, 74, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(W / 2, my, 64, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(232,201,138,.26)"; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.restore();
    drawConstellation(ctx, con.stars, W / 2, my + 2, 108, "#f4e2b8", 0.95);
    /* flanking rules */
    [-1, 1].forEach(function (dir) {
      var x0 = W / 2 + dir * 122, len = 360;
      var g3 = ctx.createLinearGradient(x0, 0, x0 + dir * len, 0);
      g3.addColorStop(0, "rgba(232,201,138,.7)");
      g3.addColorStop(1, "rgba(232,201,138,0)");
      ctx.fillStyle = g3;
      ctx.fillRect(dir < 0 ? x0 - len : x0, my - 1, len, 2);
    });
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(232,201,138,.72)";
    ctx.font = "500 17px " + SANS;
    tracked(ctx, con.name.toUpperCase(), W / 2, my + 118, 8);

    /* ---------- engraved name ---------- */
    var nameY = 2028;
    var nameSize = fitFont(ctx, r.name, 1560, 132, "500", SERIF, 58);
    ctx.font = "500 " + nameSize + "px " + SERIF;
    ctx.textAlign = "center";
    /* the engraving: a dark cut below, a warm bevel above, then the gold face */
    ctx.fillStyle = "rgba(0,0,0,.55)";
    ctx.fillText(r.name, W / 2 + 2, nameY + 3);
    ctx.fillStyle = "rgba(255,246,232,.22)";
    ctx.fillText(r.name, W / 2 - 1.5, nameY - 2);
    var nameGrad = ctx.createLinearGradient(0, nameY - nameSize * 0.72, 0, nameY + 6);
    nameGrad.addColorStop(0, "#fff8ea");
    nameGrad.addColorStop(0.55, "#f0dab0");
    nameGrad.addColorStop(1, "#cbab6d");
    ctx.fillStyle = nameGrad;
    ctx.fillText(r.name, W / 2, nameY);

    /* rule under the name */
    var rg = ctx.createLinearGradient(W / 2 - 330, 0, W / 2 + 330, 0);
    rg.addColorStop(0, "rgba(232,201,138,0)");
    rg.addColorStop(0.5, "rgba(232,201,138,.75)");
    rg.addColorStop(1, "rgba(232,201,138,0)");
    ctx.fillStyle = rg; ctx.fillRect(W / 2 - 330, nameY + 34, 660, 2);

    /* archetype + aura */
    ctx.fillStyle = hexA(aura.hex2, 0.95);
    var arcSize = fitFont(ctx, r.archetype.toUpperCase(), 1400, 34, "600", SANS, 20);
    ctx.font = "600 " + arcSize + "px " + SANS;
    tracked(ctx, r.archetype.toUpperCase(), W / 2, nameY + 96, 7);

    ctx.fillStyle = "rgba(247,238,226,.86)";
    ctx.font = "400 32px " + SERIF;
    var line = r.aura.name + " aura" + (r.sign ? "   ·   " + r.sign.name + ", " + r.sign.element : "   ·   read from habit") + "   ·   soul bond " + r.score;
    ctx.fillText(line, W / 2, nameY + 152);

    /* short quote */
    var quotes = [
      r.sign ? r.sign.love : "Some bonds are not measured; they are simply entered into.",
      r.signSoft,
      "The house is smaller and warmer because of one animal who decided to stay.",
      "Nothing in this house is really mine. It's ours, and you were here first."
    ];
    var quote = quotes[seed % quotes.length];
    ctx.fillStyle = "rgba(236,222,200,.72)";
    var qSize = fitFont(ctx, "\u201C" + quote + "\u201D", 1500, 34, "italic 400", SERIF, 20);
    ctx.font = "italic 400 " + qSize + "px " + SERIF;
    var lines = wrap(ctx, "\u201C" + quote + "\u201D", 1500);
    lines.slice(0, 2).forEach(function (ln, i) {
      ctx.fillText(ln, W / 2, nameY + 232 + i * 46);
    });

    /* ---------- footer ---------- */
    var fy = 2400;
    var fg = ctx.createLinearGradient(W / 2 - 380, 0, W / 2 + 380, 0);
    fg.addColorStop(0, "rgba(232,201,138,0)");
    fg.addColorStop(0.5, "rgba(232,201,138,.5)");
    fg.addColorStop(1, "rgba(232,201,138,0)");
    ctx.fillStyle = fg; ctx.fillRect(W / 2 - 380, fy, 760, 1.6);

    ctx.fillStyle = "rgba(232,201,138,.80)";
    ctx.font = "600 19px " + SANS;
    tracked(ctx, "ROYAL AURA PORTRAIT \u00B7 " + ROMAN[0], W / 2, fy + 44, 7);
    ctx.fillStyle = "rgba(236,222,200,.45)";
    ctx.font = "400 20px " + SERIF;
    ctx.fillText("painted from " + r.dateLabel + " \u00B7 " + r.speciesLabel + " \u00B7 " + (r.age ? r.age.label : ""), W / 2, fy + 88);
    ctx.fillStyle = "rgba(236,222,200,.32)";
    ctx.font = "400 17px " + SANS;
    tracked(ctx, "PAWAURA \u00B7 PET AURA READING", W / 2, fy + 128, 5);
    ctx.fillStyle = "rgba(236,222,200,.26)";
    ctx.font = "400 16px " + SANS;
    ctx.fillText("kept in your browser only \u00B7 nothing was uploaded", W / 2, fy + 162);

    return canvas;
  }

  function wrap(ctx, text, maxW) {
    var words = text.split(" "), lines = [], cur = "";
    words.forEach(function (w) {
      var test = cur ? cur + " " + w : w;
      if (ctx.measureText(test).width > maxW && cur) { lines.push(cur); cur = w; }
      else cur = test;
    });
    if (cur) lines.push(cur);
    return lines;
  }

  function blob(r, img) {
    var canvas = build(r, img);
    return new Promise(function (res) { canvas.toBlob(res, "image/png"); });
  }

  window.PawAuraRoyal = { build: build, blob: blob, W: W, H: H };
})();
