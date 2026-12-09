// Dental Care Clinic concept preview — menu, appointment form -> mailto.

(function () {
  var EMAIL = "info@dentalcareclinic.ae";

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

      var get = function (id) { var e = document.getElementById(id); return e ? e.value.trim() : ""; };
      var body = [
        "Patient name: " + get("name"),
        "Phone / WhatsApp: " + get("phone"),
        "Appointment for: " + get("patient"),
        "Treatment: " + get("treatment"),
        "Preferred day: " + (get("date") || "any"),
        "",
        "Notes: " + (get("notes") || "-"),
        "",
        "Sent from the Dental Care Clinic website preview."
      ];
      window.location.href = "mailto:" + EMAIL +
        "?subject=" + encodeURIComponent("Appointment request — " + get("treatment")) +
        "&body=" + encodeURIComponent(body.join("\n"));
    });
  }

  var y = document.getElementById("year");
  if (y) y.textContent = new Date().getFullYear();
})();
