/* ------------------------------------------------------------------
   PawAura — UI: form, photo handling, result rendering, card export.
   ------------------------------------------------------------------ */
(function () {
  "use strict";

  var cfg = window.PAWAURA_CONFIG || {};
  var $ = function (s, root) { return (root || document).querySelector(s); };
  function rgba(hex, a) {
    var h = String(hex).replace("#", "");
    return "rgba(" + parseInt(h.slice(0, 2), 16) + "," + parseInt(h.slice(2, 4), 16) + "," + parseInt(h.slice(4, 6), 16) + "," + a + ")";
  }
  var $$ = function (s, root) { return Array.prototype.slice.call((root || document).querySelectorAll(s)); };

  var state = {
    photo: null,       // ImageBitmap or HTMLImageElement
    photoName: "",
    reading: null,
    traits: [],
    ageKnown: true
  };

  var els = {
    form: $("#petForm"),
    name: $("#fName"),
    species: $$("input[name=species]"),
    birthday: $("#fBirthday"),
    ageBand: $("#fAgeBand"),
    ageRow: $("#ageRow"),
    dateRow: $("#dateRow"),
    unknownToggle: $("#fUnknownDate"),
    ownerBirthday: $("#fOwnerBirthday"),
    traitBox: $("#traitBox"),
    traitCount: $("#traitCount"),
    photoInput: $("#fPhoto"),
    drop: $("#drop"),
    photoPreview: $("#photoPreview"),
    photoClear: $("#photoClear"),
    submit: $("#submitBtn"),
    error: $("#formError"),
    result: $("#result"),
    formCol: $("#formCol"),
    summary: $("#petSummary"),
    summaryText: $("#petSummaryText"),
    editBtn: $("#editBtn"),
  };

  /* ---------------- traits ---------------- */
  var traitMeta = {};
  window.PawAura.TRAITS.forEach(function (t) { traitMeta[t.key] = t; });

  window.PawAura.TRAITS.forEach(function (t) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "chip";
    b.dataset.key = t.key;
    b.setAttribute("aria-pressed", "false");
    b.innerHTML = "<span>" + t.label + "</span>";
    b.addEventListener("click", function () { toggleTrait(t.key); });
    els.traitBox.appendChild(b);
  });

  function toggleTrait(key) {
    var i = state.traits.indexOf(key);
    if (i >= 0) state.traits.splice(i, 1);
    else if (state.traits.length < 3) state.traits.push(key);
    else {
      state.traits.shift();
      state.traits.push(key);
    }
    paintTraits();
  }
  function paintTraits() {
    $$(".chip", els.traitBox).forEach(function (b) {
      var on = state.traits.indexOf(b.dataset.key);
      b.classList.toggle("on", on >= 0);
      b.setAttribute("aria-pressed", on >= 0 ? "true" : "false");
      var n = b.querySelector(".num");
      if (on >= 0) {
        if (!n) { n = document.createElement("i"); n.className = "num"; b.appendChild(n); }
        n.textContent = on + 1;
        b.classList.add("ranked");
      } else if (n) { n.remove(); b.classList.remove("ranked"); }
    });
    els.traitCount.textContent = state.traits.length + "/3";
    els.error.textContent = "";
  }

  /* ---------------- photo ---------------- */
  function loadImage(file, cb) {
    if (window.createImageBitmap) {
      createImageBitmap(file, { imageOrientation: "from-image" }).then(function (bm) {
        cb(bm);
      }).catch(function () {
        var img = new Image();
        img.onload = function () { cb(img); };
        img.src = URL.createObjectURL(file);
      });
    } else {
      var img = new Image();
      img.onload = function () { cb(img); };
      img.src = URL.createObjectURL(file);
    }
  }

  function setPhoto(file) {
    if (!file) return;
    if (!/^image\//.test(file.type)) { toast("That file isn't an image — JPG, PNG or WebP works."); return; }
    loadImage(file, function (img) {
      state.photo = img;
      state.photoName = file.name || "photo";
      els.drop.classList.add("has-photo");
      var url = (img.src && img.src.slice(0, 4) === "blob") ? img.src : null;
      if (!url) {
        var c = document.createElement("canvas");
        var s = Math.min(img.width, img.height);
        c.width = 320; c.height = 320;
        c.getContext("2d").drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 320, 320);
        url = c.toDataURL("image/jpeg", 0.9);
      }
      els.photoPreview.src = url;
      els.photoPreview.hidden = false;
      els.photoClear.hidden = false;
      if (state.reading) render(true);
    });
  }

  els.photoInput.addEventListener("change", function (e) {
    if (e.target.files && e.target.files[0]) setPhoto(e.target.files[0]);
  });
  els.photoClear.addEventListener("click", function (e) {
    e.preventDefault();
    state.photo = null;
    els.photoInput.value = "";
    els.photoPreview.hidden = true;
    els.photoPreview.removeAttribute("src");
    els.photoClear.hidden = true;
    els.drop.classList.remove("has-photo");
    if (state.reading) render(true);
  });

  ["dragenter", "dragover"].forEach(function (ev) {
    els.drop.addEventListener(ev, function (e) { e.preventDefault(); els.drop.classList.add("drag"); });
  });
  ["dragleave", "drop"].forEach(function (ev) {
    els.drop.addEventListener(ev, function (e) { e.preventDefault(); els.drop.classList.remove("drag"); });
  });
  els.drop.addEventListener("drop", function (e) {
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) setPhoto(e.dataTransfer.files[0]);
  });

  /* ---------------- date unknown toggle ---------------- */
  els.unknownToggle.addEventListener("change", function () {
    state.ageKnown = !els.unknownToggle.checked;
    els.dateRow.hidden = !state.ageKnown;
    els.ageRow.hidden = state.ageKnown;
  });

  /* ---------------- submit ---------------- */
  els.form.addEventListener("submit", function (e) {
    e.preventDefault();
    var name = els.name.value.trim();
    if (!name) {
      els.error.textContent = "Give them a name — even a nickname counts.";
      els.name.focus();
      return;
    }
    if (!state.traits.length) {
      els.error.textContent = "Pick at least one trait — that's the strongest signal in the reading.";
      return;
    }
    var birthday = state.ageKnown ? els.birthday.value : "";
    if (state.ageKnown && !birthday) {
      els.error.textContent = "Add their birthday, or tick \u201cI don't know the exact date\u201d.";
      return;
    }
    var input = {
      name: name,
      species: ($$("input[name=species]").filter(function (r) { return r.checked; })[0] || {}).value || "dog",
      birthday: birthday,
      ageBand: els.ageBand.value,
      traits: state.traits.slice(),
      ownerBirthday: els.ownerBirthday.value || ""
    };
    state.reading = window.PawAura.reading(input);
    render(false);
  });

  function backToForm() {
    els.formCol.classList.remove("collapsed");
    els.summary.hidden = true;
    els.result.hidden = true;
    els.name.focus();
    document.getElementById("reader").scrollIntoView({ behavior: "smooth", block: "start" });
  }
  els.editBtn.addEventListener("click", backToForm);
  var editBtn2 = $("#editBtn2");
  if (editBtn2) editBtn2.addEventListener("click", backToForm);

  /* ---------------- render ---------------- */
  function setText(id, text) {
    var el = document.getElementById(id);
    if (el) el.textContent = text;
  }

  function render(onlyCard) {
    var r = state.reading;
    if (!r) return;

    if (!onlyCard) {
      document.documentElement.style.setProperty("--a1", r.aura.hex);
      document.documentElement.style.setProperty("--a2", r.aura.hex2);

      setText("resName", r.name);
      setText("resArchetype", r.archetype);
      setText("resSign", r.sign ? r.sign.name + " · " + r.sign.element + " · born " + r.sign.dates : "No birth date · aura read from habit");
      setText("resAge", r.age.label + (r.age.note ? " (" + r.age.note + ")" : ""));
      setText("resSpecies", r.speciesLabel);
      setText("dateLabel", r.dateLabel);
      setText("auraName", r.aura.name);
      setText("auraKey", r.aura.hex.toUpperCase());
      setText("auraMeaning", r.aura.meaning);
      setText("auraNote", r.aura.note);
      setText("pSign", r.signLine + " " + r.signBody);
      setText("pBehavior", r.behavior);
      setText("pSecond", r.secondLine);
      setText("pThird", r.thirdLine);
      ["pSecond", "pThird"].forEach(function (id) {
        var el = document.getElementById(id);
        if (el) el.hidden = !el.textContent.trim();
      });
      setText("pSoft", "\u201C" + r.signSoft + "\u201D");
      setText("secret", "\u201C" + r.secret + "\u201D");
      setText("pairTitle", r.pairTitle);
      setText("pairText", r.pairText);
      setText("sayThis", r.sayThis);
      setText("pastLife", "In another life, " + r.name + " was " + r.pastLife + ". Some of that never left.");
      setText("todayLabel", new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }));
      setText("luckTreat", r.luck.treat);
      setText("luckTogether", r.luck.together);
      setText("luckHour", r.luck.hour);
      setText("luckRitual", r.luck.ritual);
      setText("luckWord", r.luck.word);
      setText("luckColor", r.luck.color);
      setText("luckBehavior", r.luck.behavior);
      setText("stageLine", r.stageLine);
      setText("priceLabel", cfg.PRICE || "$9.99");
      setText("priceLabel2", cfg.PRICE || "$9.99");

      var topCard = $(".reading-top");
      if (topCard) {
        topCard.style.background = "radial-gradient(620px 360px at 50% -16%," + rgba(r.aura.hex, 0.52) +
          ",transparent 74%), radial-gradient(420px 240px at 50% 108%," + rgba(r.aura.hex2, 0.10) + ",transparent 70%), linear-gradient(170deg,rgba(255,250,240,.07),rgba(255,250,240,.015))";
        topCard.style.borderColor = rgba(r.aura.hex2, 0.28);
      }
      var sw = $("#auraSwatch");
      if (sw) sw.style.background = "linear-gradient(135deg," + r.aura.hex2 + "," + r.aura.hex + ")";

      // bond ring
      var ring = $("#bondRing circle.bond-val");
      if (ring) {
        var C = 2 * Math.PI * 52;
        ring.style.strokeDasharray = C;
        ring.style.strokeDashoffset = C * (1 - r.score / 100);
      }
      setText("bondScore", String(r.score));
      setText("bondCaption", r.ownerSign
        ? "You (" + r.ownerSign.name + ", " + r.ownerSign.element + ") × " + r.name + " (" + r.sign.name + ", " + r.sign.element + ")"
        : r.name + " × you");

      // traits in the result header
      var tr = $("#resTraits");
      if (tr) {
        tr.innerHTML = "";
        r.traits.forEach(function (t) {
          var sp = document.createElement("span");
          sp.textContent = t.label;
          tr.appendChild(sp);
        });
      }

      // summary bar
      els.summaryText.textContent = [r.name, r.speciesLabel, r.sign ? r.sign.name : "no birth date"].concat(r.traits.map(function (t) { return t.label; })).join(" · ");
      els.formCol.classList.add("collapsed");
      els.summary.hidden = false;
      els.result.hidden = false;
      els.result.classList.remove("reveal");
      void els.result.offsetWidth;
      els.result.classList.add("reveal");
      els.result.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    // share card
    var canvas = $("#shareCard");
    if (canvas) {
      window.PawAuraCard.draw(canvas, r, state.photo);
      var stale = $("#cardStale");
      if (stale) stale.textContent = state.photo ? "" : "No photo yet — the card uses the aura paw. Add a photo for the full portrait.";
    }
  }

  /* ---------------- card export ---------------- */
  function fileSlug(name) {
    return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "pet";
  }

  function downloadCard() {
    var canvas = $("#shareCard");
    if (!canvas || !state.reading) return;
    canvas.toBlob(function (blob) {
      if (!blob) { toast("Couldn't build the image — try a JPG or PNG photo."); return; }
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "pawaura-" + fileSlug(state.reading.name) + ".png";
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
      toast("Saved " + a.download + " (1080 × 1350)");
    }, "image/png");
  }

  function shareCard() {
    var canvas = $("#shareCard");
    if (!canvas || !state.reading) return;
    canvas.toBlob(function (blob) {
      if (!blob) { downloadCard(); return; }
      var file = new File([blob], "pawaura-" + fileSlug(state.reading.name) + ".png", { type: "image/png" });
      var text = state.reading.name + " is " + state.reading.archetype + " — " + state.reading.aura.name + " aura, " + state.reading.score + "/100 soul bond.";
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: "PawAura", text: text }).catch(function () {});
      } else {
        downloadCard();
        copyText(text + " Read yours: " + location.href.split("?")[0]);
      }
    }, "image/png");
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast("Card saved + caption copied. Post it."); }, function () { toast("Card saved."); });
    } else {
      toast("Card saved.");
    }
  }

  /* ---------------- upsell ---------------- */
  function checkoutUrl() {
    var u = (cfg.POLAR_CHECKOUT_URL || "").trim();
    return /^https?:\/\//i.test(u) && !/REPLACE_WITH/i.test(u) ? u : "";
  }

  function openModal(html) {
    var m = $("#modal");
    $("#modalBody").innerHTML = html;
    m.classList.add("open");
    m.setAttribute("aria-hidden", "false");
    var close = $("#modalClose");
    if (close) close.focus();
  }
  function closeModal() {
    var m = $("#modal");
    m.classList.remove("open");
    m.setAttribute("aria-hidden", "true");
  }

  $$("[data-upsell]").forEach(function (btn) {
    btn.addEventListener("click", function (e) {
      e.preventDefault();
      var url = checkoutUrl();
      var r = state.reading;
      if (url) {
        var full = url + (url.indexOf("?") >= 0 ? "&" : "?") +
          "reference_id=pawaura_" + Date.now() +
          (r ? "&metadata[name]=" + encodeURIComponent(r.name) + "&metadata[archetype]=" + encodeURIComponent(r.archetype) : "");
        window.location.href = full;
        return;
      }
      openModal(
        "<h3>Checkout isn't connected yet</h3>" +
        "<p>The full report is <strong>" + (cfg.PRICE || "$9.99") + "</strong> and nothing is on sale today — the payment link is still being set up, so no card is charged and no order is taken.</p>" +
        "<p style=\"margin-top:10px\">What it will contain, once it's live:</p>" +
        "<ul><li>A 14-page PDF: the full aura reading, the shadow sections, and a 90-day luck calendar.</li>" +
        "<li>Three 4K portrait frames of " + (r ? r.name : "your pet") + " in the aura colour — printable, watermark-free.</li>" +
        "<li>An email copy of everything, yours to keep.</li></ul>" +
        "<p style=\"margin-top:12px;font-size:.9rem\">The free reading above is complete and yours now — save the card and keep it.</p>"
      );
    });
  });

  $$("[data-share-x]").forEach(function (btn) {
    btn.addEventListener("click", function (e) {
      e.preventDefault();
      var r = state.reading;
      var text = r ? (r.name + " is " + r.archetype + " — " + r.aura.name + " aura, " + r.score + "/100 soul bond.") : "Pet aura reading";
      window.open("https://twitter.com/intent/tweet?text=" + encodeURIComponent(text) + "&url=" + encodeURIComponent(location.href.split("?")[0]), "_blank", "noopener");
    });
  });

  /* ---------------- toast ---------------- */
  var toastTimer = null;
  function toast(msg) {
    var t = $("#toast");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove("show"); }, 3600);
  }

  /* ---------------- sample ---------------- */
  function fillSample() {
    els.name.value = "Miso";
    $$("input[name=species]").forEach(function (r) { r.checked = r.value === "cat"; });
    els.birthday.value = "2021-03-04";
    state.traits = ["mischief", "velcro"];
    paintTraits();
    els.ownerBirthday.value = "1992-10-02";
    state.reading = window.PawAura.reading({
      name: "Miso", species: "cat", birthday: "2021-03-04",
      traits: state.traits.slice(), ownerBirthday: "1992-10-02"
    });
    render(false);
  }

  $$("[data-sample]").forEach(function (b) {
    b.addEventListener("click", function (e) { e.preventDefault(); fillSample(); });
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") closeModal();
  });
  var modal = $("#modal");
  if (modal) {
    modal.addEventListener("click", function (e) {
      if (e.target === modal || e.target.hasAttribute("data-close")) closeModal();
    });
  }

  $$("[data-download]").forEach(function (b) { b.addEventListener("click", function (e) { e.preventDefault(); downloadCard(); }); });
  $$("[data-share]").forEach(function (b) { b.addEventListener("click", function (e) { e.preventDefault(); shareCard(); }); });
  $$("[data-copy]").forEach(function (b) {
    b.addEventListener("click", function (e) {
      e.preventDefault();
      copyText((state.reading ? state.reading.name + " is " + state.reading.archetype + ". " : "") + location.href.split("?")[0]);
    });
  });

  // date sanity
  var today = new Date().toISOString().slice(0, 10);
  els.birthday.max = today;
  els.ownerBirthday.max = today;
  els.birthday.value = els.birthday.value || "";

  if (/[?&]sample=1/.test(location.search)) fillSample();

  // fonts ready → redraw card so text uses the loaded faces
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () {
      if (state.reading) {
        var c = $("#shareCard");
        if (c) window.PawAuraCard.draw(c, state.reading, state.photo);
      }
    });
  }

  window.PawAuraUI = { render: render, fillSample: fillSample, state: state };
})();
