/* ------------------------------------------------------------------
   PawAura — 1080 × 1350 share card, drawn entirely on a canvas.
   draw(canvas, reading, image)  →  image may be null (paw monogram).
   ------------------------------------------------------------------ */
(function () {
  "use strict";

  var W = 1080, H = 1350;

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
    var h = hex.replace("#", "");
    var r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    return "rgba(" + r + "," + g + "," + b + "," + a + ")";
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

  function fitFont(ctx, text, maxW, size, weight, family) {
    var s = size;
    do {
      ctx.font = weight + " " + s + "px " + family;
      if (ctx.measureText(text).width <= maxW) break;
      s -= 2;
    } while (s > 24);
    return s;
  }

  function coveredSquare(ctx, img, cx, cy, r) {
    var iw = img.width, ih = img.height;
    var side = Math.min(iw, ih);
    var sx = (iw - side) / 2, sy = (ih - side) / 2;
    ctx.drawImage(img, sx, sy, side, side, cx - r, cy - r, r * 2, r * 2);
  }

  function paw(ctx, cx, cy, s, color) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(cx, cy + s * 0.30, s * 0.46, s * 0.38, 0, 0, Math.PI * 2); // pad
    ctx.fill();
    var toes = [[-0.52, -0.18, 0.20], [-0.19, -0.44, 0.21], [0.19, -0.44, 0.21], [0.52, -0.18, 0.20]];
    toes.forEach(function (t) {
      ctx.beginPath();
      ctx.ellipse(cx + t[0] * s, cy + t[1] * s, t[2] * s, t[2] * s * 1.15, 0, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  function sparkle(ctx, x, y, r, color) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x + r * 0.18, y - r * 0.18, x + r, y);
    ctx.quadraticCurveTo(x + r * 0.18, y + r * 0.18, x, y + r);
    ctx.quadraticCurveTo(x - r * 0.18, y + r * 0.18, x - r, y);
    ctx.quadraticCurveTo(x - r * 0.18, y - r * 0.18, x, y - r);
    ctx.fill();
    ctx.restore();
  }

  function draw(canvas, r, img) {
    canvas.width = W;
    canvas.height = H;
    var ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, W, H);

    var aura = r.aura;
    var rand = rng(r.seed || 7);

    /* ---- background ---- */
    var bg = ctx.createLinearGradient(0, 0, W * 0.4, H);
    bg.addColorStop(0, "#0d0918");
    bg.addColorStop(0.5, "#120d21");
    bg.addColorStop(1, "#0a0714");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    /* aura glow behind the portrait */
    var glow = ctx.createRadialGradient(540, 500, 40, 540, 500, 620);
    glow.addColorStop(0, hexA(aura.hex, 0.42));
    glow.addColorStop(0.45, hexA(aura.hex, 0.14));
    glow.addColorStop(1, hexA(aura.hex, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    /* second, cooler aura from the bottom */
    var glow2 = ctx.createRadialGradient(880, 1280, 20, 880, 1280, 520);
    glow2.addColorStop(0, hexA(aura.hex2, 0.12));
    glow2.addColorStop(1, hexA(aura.hex2, 0));
    ctx.fillStyle = glow2;
    ctx.fillRect(0, 0, W, H);

    /* dust / stars */
    for (var i = 0; i < 150; i++) {
      var x = rand() * W, y = rand() * H, s = rand() * 1.9 + 0.4;
      ctx.fillStyle = "rgba(255,248,235," + (rand() * 0.35 + 0.06).toFixed(3) + ")";
      ctx.beginPath();
      ctx.arc(x, y, s, 0, Math.PI * 2);
      ctx.fill();
    }

    /* frame */
    ctx.strokeStyle = "rgba(255,246,232,.13)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(34, 34, W - 68, H - 68);
    ctx.strokeStyle = hexA(aura.hex2, 0.28);
    ctx.lineWidth = 1;
    ctx.strokeRect(44, 44, W - 88, H - 88);
    /* corner ticks */
    [[44, 44, 1, 1], [W - 44, 44, -1, 1], [44, H - 44, 1, -1], [W - 44, H - 44, -1, -1]].forEach(function (c) {
      ctx.strokeStyle = hexA(aura.hex2, 0.75);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(c[0], c[1] + 20 * c[3]);
      ctx.lineTo(c[0], c[1]);
      ctx.lineTo(c[0] + 20 * c[2], c[1]);
      ctx.stroke();
    });

    /* ---- header ---- */
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#f7efe2";
    ctx.font = "600 30px 'InterVar', sans-serif";
    if ("letterSpacing" in ctx) ctx.letterSpacing = "10px";
    ctx.fillText("PAWAURA", 545, 122);
    if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
    ctx.fillStyle = "rgba(240,230,214,.55)";
    ctx.font = "500 15px 'InterVar', sans-serif";
    if ("letterSpacing" in ctx) ctx.letterSpacing = "6px";
    ctx.fillText("PET AURA · SOUL READING", 542, 158);
    if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";

    /* ---- portrait ---- */
    var cx = 540, cy = 512, R = 236;
    /* halo */
    var halo = ctx.createRadialGradient(cx, cy, R * 0.7, cx, cy, R * 1.55);
    halo.addColorStop(0, hexA(aura.hex, 0.30));
    halo.addColorStop(1, hexA(aura.hex, 0));
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.55, 0, Math.PI * 2);
    ctx.fill();

    /* photo / fallback */
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.clip();
    if (img) {
      coveredSquare(ctx, img, cx, cy, R);
      /* warm the photo very slightly into the aura */
      var warm = ctx.createLinearGradient(0, cy - R, 0, cy + R);
      warm.addColorStop(0, hexA(aura.hex, 0.10));
      warm.addColorStop(1, "rgba(10,6,20,.30)");
      ctx.fillStyle = warm;
      ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
    } else {
      var fill = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
      fill.addColorStop(0, hexA(aura.hex, 0.55));
      fill.addColorStop(1, hexA(aura.hex2, 0.20));
      ctx.fillStyle = "#171027";
      ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
      ctx.fillStyle = fill;
      ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
      paw(ctx, cx, cy + 6, 132, "rgba(255,250,240,.88)");
    }
    ctx.restore();

    /* ring */
    var ring = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    ring.addColorStop(0, aura.hex2);
    ring.addColorStop(0.55, aura.hex);
    ring.addColorStop(1, aura.hex2);
    ctx.strokeStyle = ring;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(cx, cy, R + 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,246,232,.30)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, R + 28, 0, Math.PI * 2);
    ctx.stroke();

    /* sparkles on the ring */
    [[-0.72, -0.70, 13], [0.80, -0.52, 9], [0.66, 0.76, 11], [-0.86, 0.44, 7]].forEach(function (p) {
      sparkle(ctx, cx + p[0] * (R + 22), cy + p[1] * (R + 22), p[2], hexA("#fff8ea", 0.85));
    });

    /* ---- name ---- */
    var nameSize = fitFont(ctx, r.name, 880, 104, "500", "'Cormorant Garamond', serif");
    /* long names shrink; lift them a little so descenders clear the archetype line */
    var nameY = 866 - Math.max(0, 104 - nameSize) * 0.30;
    ctx.fillStyle = "#fbf4e7";
    ctx.font = "500 " + nameSize + "px 'Cormorant Garamond', serif";
    ctx.fillText(r.name, 540, nameY);

    /* ---- archetype ---- */
    ctx.fillStyle = hexA(aura.hex2, 0.95);
    var arcSize = fitFont(ctx, r.archetype.toUpperCase(), 860, 29, "600", "'InterVar', sans-serif");
    ctx.font = "600 " + arcSize + "px 'InterVar', sans-serif";
    if ("letterSpacing" in ctx) ctx.letterSpacing = "5px";
    ctx.fillText(r.archetype.toUpperCase(), 542, 922);
    if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";

    /* ---- divider ---- */
    var dg = ctx.createLinearGradient(340, 0, 740, 0);
    dg.addColorStop(0, hexA(aura.hex2, 0));
    dg.addColorStop(0.5, hexA(aura.hex2, 0.55));
    dg.addColorStop(1, hexA(aura.hex2, 0));
    ctx.fillStyle = dg;
    ctx.fillRect(340, 946, 400, 1.5);

    /* ---- aura + sign ---- */
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(247,239,226,.92)";
    ctx.font = "400 27px 'InterVar', sans-serif";
    var line = aura.name + " aura" + (r.sign ? "   ·   " + r.sign.name + ", " + r.sign.element : "   ·   read from habit");
    ctx.fillText(line, 540, 988);

    /* ---- three words ---- */
    var kw = (r.keywords || []).join("   ·   ").toUpperCase();
    ctx.fillStyle = "rgba(240,230,214,.52)";
    var kwSize = fitFont(ctx, kw, 800, 17, "600", "'InterVar', sans-serif");
    ctx.font = "600 " + kwSize + "px 'InterVar', sans-serif";
    if ("letterSpacing" in ctx) ctx.letterSpacing = "4px";
    ctx.fillText(kw, 542, 1024);
    if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";

    /* ---- bond pill ---- */
    var pillW = 372, pillH = 84, pillX = 540 - pillW / 2, pillY = 1048;
    roundRect(ctx, pillX, pillY, pillW, pillH, 42);
    ctx.fillStyle = "rgba(255,248,235,.06)";
    ctx.fill();
    ctx.strokeStyle = hexA(aura.hex2, 0.58);
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = "#fbf4e7";
    ctx.font = "500 44px 'Cormorant Garamond', serif";
    ctx.textAlign = "left";
    ctx.fillText(String(r.score), pillX + 40, pillY + 58);
    ctx.fillStyle = "rgba(240,230,214,.62)";
    ctx.font = "600 14px 'InterVar', sans-serif";
    if ("letterSpacing" in ctx) ctx.letterSpacing = "3.5px";
    ctx.fillText("SOUL BOND", pillX + 118, pillY + 40);
    ctx.fillStyle = "rgba(240,230,214,.42)";
    ctx.font = "400 14px 'InterVar', sans-serif";
    if ("letterSpacing" in ctx) ctx.letterSpacing = "1px";
    ctx.fillText("out of 100 · " + r.speciesLabel.toLowerCase(), pillX + 118, pillY + 62);
    if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";

    /* ---- today's line ---- */
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(247,239,226,.80)";
    var today = "Today: " + r.luck.treat + ", " + r.luck.hour + ".";
    var ts = fitFont(ctx, today, 860, 25, "400", "'Cormorant Garamond', serif");
    ctx.font = "italic 400 " + ts + "px 'Cormorant Garamond', serif";
    ctx.fillText(today, 540, 1196);

    /* ---- footer ---- */
    ctx.fillStyle = "rgba(240,230,214,.42)";
    ctx.font = "500 15px 'InterVar', sans-serif";
    if ("letterSpacing" in ctx) ctx.letterSpacing = "3px";
    ctx.fillText("PAWAURA · FREE PET AURA READING", 542, 1258);
    if ("letterSpacing" in ctx) ctx.letterSpacing = "0.5px";
    ctx.fillStyle = "rgba(240,230,214,.30)";
    ctx.font = "400 15px 'InterVar', sans-serif";
    ctx.fillText("uae-desk.github.io/uae-guide/pet-aura", 540, 1286);
    if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";

    return canvas;
  }

  window.PawAuraCard = { draw: draw, W: W, H: H };
})();
