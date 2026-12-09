// Luxury Touch concept preview — mobile menu, scroll reveal, appointment form.

(function () {
  var EMAIL = "info@luxurytouchmc.com";

  /* mobile menu */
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

  /* department links preselect the booking form */
  document.querySelectorAll("[data-dept]").forEach(function (link) {
    link.addEventListener("click", function () {
      var sel = document.getElementById("dept");
      var want = link.getAttribute("data-dept");
      if (!sel) return;
      Array.prototype.forEach.call(sel.options, function (o) {
        if (o.text.toLowerCase() === want.toLowerCase()) sel.value = o.value || o.text;
      });
    });
  });

  /* form -> mailto (no backend in this preview) */
  var form = document.getElementById("booking");
  if (form) {
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var ok = true;
      ["name", "phone"].forEach(function (id) {
        var el = document.getElementById(id);
        var field = el.closest(".field");
        if (!el.value.trim()) {
          field.classList.add("invalid");
          ok = false;
        } else {
          field.classList.remove("invalid");
        }
      });
      if (!ok) return;

      var get = function (id) { var e = document.getElementById(id); return e ? e.value.trim() : ""; };
      var lines = [
        "Name: " + get("name"),
        "Phone / WhatsApp: " + get("phone"),
        "Department: " + get("dept"),
        "Preferred day: " + (get("date") || "any"),
        "Time of day: " + get("time"),
        "",
        "Notes: " + (get("notes") || "-"),
        "",
        "Sent from the Luxury Touch website preview."
      ];
      var href = "mailto:" + EMAIL +
        "?subject=" + encodeURIComponent("Appointment request — " + get("dept")) +
        "&body=" + encodeURIComponent(lines.join("\n"));
      window.location.href = href;
    });
  }

  var y = document.getElementById("year");
  if (y) y.textContent = new Date().getFullYear();
})();
