/* UAE Desk Store — checkout config and waitlist.
 *
 * ══ CHECKOUT CONFIG ══════════════════════════════════════════════════
 * Paste each product's checkout URL between the quotes (live links are
 * Gumroad, uaedesk.gumroad.com/l/<slug>). While a value is empty, that
 * product's button opens the waitlist form instead of a dead payment page.
 *
 *   toolkit  https://uaedesk.gumroad.com/l/uae-expat-toolkit      (UAE Expat Master Toolkit, $19)
 *   obsidian https://uaedesk.gumroad.com/l/obsidian-ai-vault        (Obsidian AI & Productivity Vault, $15)
 *   aicost   https://uaedesk.gumroad.com/l/ai-cost-playbook         (AI API Cost-Cutting Playbook, $9)
 *   geo      https://uaedesk.gumroad.com/l/geo-llms-setup-pack      (GEO & llms.txt Setup Pack, $29)
 *   roi      https://uaedesk.gumroad.com/l/property-roi-pack        (UAE Property Due-Diligence Pack, $19)
 *   einvoice https://uaedesk.gumroad.com/l/pint-ae-compliance-pack  (UAE PINT-AE e-Invoicing Compliance Pack, $49)
 *
 * Nothing else needs editing: buttons, labels and the top notice switch over
 * automatically when a URL is present.
 */
var CHECKOUT_URLS = {
  toolkit:  "https://uaedesk.gumroad.com/l/uae-expat-toolkit",
  obsidian: "https://uaedesk.gumroad.com/l/obsidian-ai-vault",
  aicost:   "https://uaedesk.gumroad.com/l/ai-cost-playbook",
  geo:      "https://uaedesk.gumroad.com/l/geo-llms-setup-pack",
  roi:      "https://uaedesk.gumroad.com/l/property-roi-pack",
  einvoice: "https://uaedesk.gumroad.com/l/pint-ae-compliance-pack"
};

(function () {
  "use strict";

  var FLOWFORM = "https://flowform.to/e/WwWLJA27862rVqa2";
  var PRODUCT_NAMES = {
    toolkit:  "UAE Expat Master Toolkit ($19)",
    obsidian: "Obsidian AI & Productivity Vault ($15)",
    aicost:   "AI API Cost-Cutting Playbook ($9)",
    geo:      "GEO & llms.txt Pack ($29)",
    roi:      "UAE Property Due-Diligence Pack ($19)",
    einvoice: "UAE PINT-AE e-Invoicing Compliance Pack ($49)"
  };

  function ready(fn) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fn);
    else fn();
  }

  ready(function () {
    var modal = document.getElementById("waitlist");
    var form = document.getElementById("wl-form");
    var select = document.getElementById("wl-interest");
    var email = document.getElementById("wl-email");
    var name = document.getElementById("wl-name");
    var submit = document.getElementById("wl-submit");
    var errBox = document.getElementById("wl-err");
    var okBox = document.getElementById("wl-ok");
    var productLabel = document.getElementById("wl-product");
    var title = document.getElementById("wl-title");
    var lastFocus = null;

    /* ---------- checkout / waitlist buttons ---------- */
    var buttons = document.querySelectorAll(".js-buy");
    var liveCount = 0;

    function wireBuy(btn) {
      var key = btn.getAttribute("data-product");
      var price = btn.getAttribute("data-price");
      var url = (CHECKOUT_URLS[key] || "").trim();

      if (url) {
        liveCount++;
        var a = document.createElement("a");
        a.className = btn.className.replace("btn-primary", "btn-teal");
        a.href = url;
        a.target = "_blank";
        a.rel = "noopener";
        a.textContent = "Buy — $" + price;
        btn.parentNode.replaceChild(a, btn);
        return;
      }

      btn.classList.add("is-wait");
      btn.textContent = "Get it — $" + price;
      btn.addEventListener("click", function () { openModal(key, btn); });
    }

    for (var i = 0; i < buttons.length; i++) wireBuy(buttons[i]);

    if (liveCount > 0) {
      var notice = document.getElementById("checkout-notice");
      if (notice) notice.style.display = liveCount === buttons.length ? "none" : "";
    }

    /* ---------- modal ---------- */
    function openModal(key, opener) {
      if (!modal) return;
      lastFocus = opener || document.activeElement;
      var label = PRODUCT_NAMES[key] || "a product";
      if (title) title.innerHTML = 'Get the <span style="color:#0f6e66">' + escapeHtml(shortName(key)) + "</span> when checkout opens";
      if (productLabel) productLabel.textContent = "";
      if (select) {
        for (var j = 0; j < select.options.length; j++) {
          if (select.options[j].value.indexOf(shortName(key)) === 0) { select.selectedIndex = j; break; }
        }
      }
      if (okBox) okBox.classList.remove("show");
      if (errBox) { errBox.style.display = "none"; errBox.textContent = ""; }
      if (submit) { submit.disabled = false; submit.textContent = "Email me the link"; }
      modal.classList.add("open");
      modal.setAttribute("aria-hidden", "false");
      document.body.style.overflow = "hidden";
      setTimeout(function () { if (email) email.focus(); }, 40);
      modal.setAttribute("data-product", key);
    }

    function closeModal() {
      if (!modal) return;
      modal.classList.remove("open");
      modal.setAttribute("aria-hidden", "true");
      document.body.style.overflow = "";
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    }

    function shortName(key) {
      return {
        toolkit: "UAE Expat Master Toolkit",
        obsidian: "Obsidian AI & Productivity Vault",
        aicost: "AI API Cost-Cutting Playbook",
        geo: "GEO & llms.txt Pack",
        roi: "UAE Property Due-Diligence Pack",
        einvoice: "UAE PINT-AE e-Invoicing Compliance Pack"
      }[key] || "product";
    }

    function escapeHtml(s) {
      return String(s).replace(/[&<>"']/g, function (c) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
      });
    }

    if (modal) {
      modal.addEventListener("click", function (e) { if (e.target === modal) closeModal(); });
      var closeBtn = document.getElementById("wl-close");
      if (closeBtn) closeBtn.addEventListener("click", closeModal);
      document.addEventListener("keydown", function (e) {
        if (e.key === "Escape" && modal.classList.contains("open")) closeModal();
      });
    }

    /* ---------- waitlist submit ---------- */
    if (form) {
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var addr = (email && email.value || "").trim();
        var valid = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(addr);
        if (email) email.style.borderColor = valid ? "" : "#c05a52";
        if (errBox) errBox.style.display = "none";
        if (!valid) {
          if (errBox) { errBox.textContent = "Please enter a valid email address."; errBox.style.display = "block"; }
          if (email) email.focus();
          return;
        }

        var key = modal ? modal.getAttribute("data-product") : "obsidian";
        var payload = {
          email: addr,
          name: (name && name.value || "").trim(),
          product: (select && select.value) || PRODUCT_NAMES[key] || "",
          source: "store-waitlist",
          page: location.href,
          _subject: "[UAE Desk Store] Waitlist: " + ((select && select.value) || PRODUCT_NAMES[key] || "product")
        };

        if (submit) { submit.disabled = true; submit.textContent = "Sending…"; }

        fetch(FLOWFORM, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify(payload)
        })
          .then(function (r) { return r.json().catch(function () { return { status: "error" }; }); })
          .then(function (res) {
            var ok = res && (res.success === true || res.status === "success" || res.ok === true);
            if (!ok) throw new Error((res && res.message) || "send failed");
            if (okBox) okBox.classList.add("show");
            if (select) select.disabled = true;
            if (email) email.disabled = true;
            if (name) name.disabled = true;
            if (submit) { submit.disabled = true; submit.textContent = "You're on the list"; }
          })
          .catch(function (ex) {
            if (submit) { submit.disabled = false; submit.textContent = "Email me the link"; }
            if (errBox) {
              errBox.textContent = "Could not send (" + (ex && ex.message ? ex.message : "network") + "). Try again, or use the contact form on the main site.";
              errBox.style.display = "block";
            }
          });
      });
    }

    /* ---------- copy the embed snippet ---------- */
    var SNIPPET = '<div data-uae-widget></div>\n<script src="https://uae-desk.github.io/uae-guide/store/embed-widget.js" async><\/script>';

    function copy(text, btn) {
      var done = function () {
        if (!btn) return;
        var old = btn.textContent;
        btn.textContent = "Copied";
        setTimeout(function () { btn.textContent = old; }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(function () { fallback(text, done); });
      } else {
        fallback(text, done);
      }
    }

    function fallback(text, done) {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); } catch (e) {}
      document.body.removeChild(ta);
      done();
    }

    ["copy-widget", "copy-widget-2"].forEach(function (id) {
      var b = document.getElementById(id);
      if (b) b.addEventListener("click", function () { copy(SNIPPET, b); });
    });
  });
})();
