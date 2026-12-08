// Broadway Hotel concept preview — menu, availability bar, booking form -> mailto.

(function () {
  var EMAIL = "brodway@emirates.net.ae";

  var toggle = document.querySelector(".nav-toggle");
  if (toggle) {
    toggle.addEventListener("click", function () {
      var open = document.body.classList.toggle("menu-open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    document.querySelectorAll(".nav a").forEach(function (a) {
      a.addEventListener("click", function () {
        document.body.classList.remove("menu-open");
        toggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  function mailto(subject, lines) {
    window.location.href = "mailto:" + EMAIL +
      "?subject=" + encodeURIComponent(subject) +
      "&body=" + encodeURIComponent(lines.join("\n"));
  }

  function val(id) { var e = document.getElementById(id); return e ? e.value : ""; }

  /* hero availability bar -> booking form, pre-filled */
  var quick = document.getElementById("quickbook");
  if (quick) {
    quick.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var set = function (id, v) { var e = document.getElementById(id); if (e && v) e.value = v; };
      set("ci2", val("ci")); set("co2", val("co"));
      var g = document.getElementById("guests2"), gs = document.getElementById("guests");
      if (g && gs) g.selectedIndex = gs.selectedIndex;
      var r = document.getElementById("room2"), rs = document.getElementById("room");
      if (r && rs) r.selectedIndex = rs.selectedIndex;

      var book = document.getElementById("book");
      if (book) book.scrollIntoView({ behavior: "smooth", block: "center" });

      var name = document.getElementById("name");
      if (name) setTimeout(function () { name.focus({ preventScroll: true }); }, 500);
    });
  }

  /* room "Enquire" buttons preselect the room type */
  document.querySelectorAll("[data-room]").forEach(function (a) {
    a.addEventListener("click", function () {
      var sel = document.getElementById("room2");
      var want = a.getAttribute("data-room");
      if (!sel) return;
      Array.prototype.forEach.call(sel.options, function (o) {
        if (o.text === want) sel.value = o.value || o.text;
      });
    });
  });

  /* booking form */
  var form = document.getElementById("booking");
  if (form) {
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var ok = true;
      ["name", "phone"].forEach(function (id) {
        var el = document.getElementById(id);
        var field = el.closest(".field");
        if (!el.value.trim()) { field.classList.add("invalid"); ok = false; }
        else { field.classList.remove("invalid"); }
      });
      if (!ok) return;

      mailto("Booking request — " + (val("room2") || "any room"), [
        "Name: " + val("name"),
        "Phone / WhatsApp: " + val("phone"),
        "Email: " + (val("email") || "-"),
        "Check in: " + (val("ci2") || "flexible"),
        "Check out: " + (val("co2") || "flexible"),
        "Guests: " + val("guests2"),
        "Room: " + val("room2"),
        "",
        "Notes: " + (val("notes") || "-"),
        "",
        "Sent from the Broadway Hotel website preview."
      ]);
    });
  }

  var y = document.getElementById("year");
  if (y) y.textContent = new Date().getFullYear();
})();
