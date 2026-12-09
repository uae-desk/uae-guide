/* UAE e-Invoicing (PINT-AE) readiness checker & sample XML builder.
   No dependencies, nothing leaves the page. */
(function () {
  "use strict";

  /* ------------------------------------------------------------------ */
  /* Shared helpers                                                      */
  /* ------------------------------------------------------------------ */
  var $ = function (id) { return document.getElementById(id); };
  var DAY = 86400000;

  function atMidnight(d) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }
  function parseDate(iso) {
    if (!iso) return null;
    var p = iso.split("-");
    if (p.length !== 3) return null;
    var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    return isNaN(d.getTime()) ? null : d;
  }
  function fmtDate(d) {
    if (!d) return "—";
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  }
  function fmtDateShort(d) {
    if (!d) return "—";
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  }
  function daysBetween(from, to) {
    return Math.round((to - from) / DAY);
  }
  function money(n) {
    return "AED " + Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function num2(n) {
    return (Math.round((Number(n) + Number.EPSILON) * 100) / 100).toFixed(2);
  }

  var TODAY = atMidnight(new Date());

  /* ------------------------------------------------------------------ */
  /* Readiness checker                                                   */
  /* ------------------------------------------------------------------ */
  var PHASES = {
    p1: {
      name: "Phase 1 — revenue of AED 50 million or more",
      asp: new Date(2026, 9, 30),
      live: new Date(2027, 0, 1)
    },
    p2: {
      name: "Phase 2 — revenue below AED 50 million",
      asp: new Date(2027, 2, 31),
      live: new Date(2027, 6, 1)
    },
    p3: {
      name: "Government entity — no revenue threshold",
      asp: new Date(2027, 2, 31),
      live: new Date(2027, 9, 1)
    }
  };

  var WEIGHTS = {
    vat: { yes: 10, progress: 5, no: 2 },
    peppol: { yes: 14, soon: 7, no: 0 },
    asp: { onboarded: 25, contracted: 17, shortlisted: 8, none: 0 },
    link: { api: 8, file: 6, portal: 3, undecided: 0 },
    system: { erp: 12, "erp-basic": 8, custom: 6, pos: 4, manual: 1 },
    fields: { yes: 11, partly: 6, no: 0 },
    master: { yes: 10, some: 5, no: 0 },
    test: { yes: 6, scheduled: 3, no: 0 },
    owner: { yes: 4, parttime: 2, no: 0 }
  };
  var GROUP_MAX = { ids: 24, asp: 33, sys: 33, ops: 10 };

  function readState() {
    var form = $("checkForm");
    var fd = new FormData(form);
    var scenarios = [];
    form.querySelectorAll('input[name="scenario"]:checked').forEach(function (c) { scenarios.push(c.value); });
    return {
      entity: fd.get("entity") || "business",
      revenue: Math.max(0, Number(fd.get("revenue")) || 0),
      volume: Number(fd.get("volume")) || 0,
      vat: fd.get("vat") || "no",
      b2b: fd.get("b2b") || "most",
      system: fd.get("system") || "manual",
      fields: fd.get("fields") || "no",
      master: fd.get("master") || "no",
      asp: fd.get("asp") || "none",
      link: fd.get("link") || "undecided",
      peppol: fd.get("peppol") || "no",
      test: fd.get("test") || "no",
      owner: fd.get("owner") || "no",
      scenarios: scenarios
    };
  }

  function phaseFor(s) {
    if (s.entity === "government") return { key: "p3", def: PHASES.p3 };
    if (s.b2b === "none") return { key: "out", def: null };
    if (s.revenue >= 50000000) return { key: "p1", def: PHASES.p1 };
    return { key: "p2", def: PHASES.p2 };
  }

  function scoreOf(s) {
    var g = {
      ids: WEIGHTS.vat[s.vat] + WEIGHTS.peppol[s.peppol],
      asp: WEIGHTS.asp[s.asp] + WEIGHTS.link[s.link],
      sys: WEIGHTS.system[s.system] + WEIGHTS.fields[s.fields] + WEIGHTS.master[s.master],
      ops: WEIGHTS.test[s.test] + WEIGHTS.owner[s.owner]
    };
    var total = 0;
    Object.keys(g).forEach(function (k) { total += Math.min(g[k], GROUP_MAX[k]); });
    return { total: Math.round(total), groups: g };
  }

  function bandFor(score) {
    if (score >= 85) return { name: "Go-live ready", sub: "The plumbing is in place. Keep the test evidence and the master data current — nothing here needs to wait for a budget cycle.", colour: "#5bd7c1" };
    if (score >= 65) return { name: "Nearly there", sub: "The main pieces exist. The points left are usually the boring ones: buyer data, field mapping and a test that includes the FTA reporting step.", colour: "#5bd7c1" };
    if (score >= 40) return { name: "Behind but moving", sub: "Enough is underway to make the date, if the ASP contract and the systems work start in the next few weeks rather than next quarter.", colour: "#ffc98a" };
    return { name: "Not ready", sub: "Nothing on this page is irreversible, but the calendar is: an ASP selection, an ERP change and a test cycle do not fit into the last month.", colour: "#ff9b8a" };
  }

  function setBar(id, value, max) {
    var pct = max ? Math.round((value / max) * 100) : 0;
    var el = $(id);
    el.style.width = pct + "%";
    el.className = "bar-fill" + (pct < 34 ? " vlow" : pct < 67 ? " low" : "");
  }

  function renderChecker() {
    var s = readState();
    var ph = phaseFor(s);
    var score = scoreOf(s);
    var band = bandFor(score.total);

    /* gauge */
    var C = 2 * Math.PI * 45;
    var bar = $("gaugeBar");
    bar.setAttribute("stroke-dasharray", C.toFixed(1));
    bar.setAttribute("stroke-dashoffset", (C * (1 - score.total / 100)).toFixed(1));
    bar.setAttribute("stroke", band.colour);
    $("resScore").textContent = String(score.total);
    $("resBand").textContent = band.name;
    $("resBandSub").textContent = band.sub;

    /* phase */
    if (ph.key === "out") {
      $("resPhase").textContent = "Outside the system for now";
      $("resGoLive").textContent = "Consumer sales are excluded until the Minister decides otherwise. A single B2B or B2G sale pulls you back in — at the phase your revenue puts you in.";
      $("resDays").textContent = "No mandatory date yet";
    } else {
      var d = ph.def;
      $("resPhase").textContent = ph.def.name;
      $("resGoLive").textContent = "Appoint an ASP by " + fmtDateShort(d.asp) + " · go live by " + fmtDateShort(d.live);
      var left = daysBetween(TODAY, d.live);
      if (left > 30) {
        $("resDays").textContent = left + " days to go-live";
      } else if (left > 0) {
        $("resDays").textContent = left + (left === 1 ? " day" : " days") + " to go-live — this is the last month";
      } else if (left === 0) {
        $("resDays").textContent = "Go-live is today";
      } else {
        $("resDays").textContent = "In force since " + fmtDateShort(d.live) + " — " + Math.abs(left) + " days ago";
      }
      var aspLeft = daysBetween(TODAY, d.asp);
      if (aspLeft < 0) {
        $("resGoLive").textContent += " · ASP deadline passed " + Math.abs(aspLeft) + " days ago";
      }
    }

    /* bars */
    $("barIdVal").textContent = Math.min(score.groups.ids, GROUP_MAX.ids) + " / " + GROUP_MAX.ids;
    $("barAspVal").textContent = Math.min(score.groups.asp, GROUP_MAX.asp) + " / " + GROUP_MAX.asp;
    $("barSysVal").textContent = Math.min(score.groups.sys, GROUP_MAX.sys) + " / " + GROUP_MAX.sys;
    $("barOpsVal").textContent = Math.min(score.groups.ops, GROUP_MAX.ops) + " / " + GROUP_MAX.ops;
    setBar("barId", score.groups.ids, GROUP_MAX.ids);
    setBar("barAsp", score.groups.asp, GROUP_MAX.asp);
    setBar("barSys", score.groups.sys, GROUP_MAX.sys);
    setBar("barOps", score.groups.ops, GROUP_MAX.ops);

    /* penalty lead */
    if (ph.key === "out") {
      $("penaltyLead").textContent = "No e-invoicing penalty applies while you sell only to consumers. VAT invoicing rules still do.";
    } else if (s.asp === "onboarded" && s.test === "yes") {
      $("penaltyLead").textContent = "You look live-ready, so the exposure below is what a slipped go-live would cost from " + fmtDateShort(ph.def.live) + ".";
    } else {
      $("penaltyLead").textContent = "Nothing is payable before " + fmtDateShort(ph.def.live) + ". From that date the clock below starts on the first month you are not live.";
    }

    /* checklist */
    var items = checklistFor(s, ph);
    var ol = $("resChecklist");
    ol.innerHTML = "";
    items.forEach(function (it) {
      var li = document.createElement("li");
      li.className = it.status;
      var mark = it.status === "ok" ? "✓" : it.status === "warn" ? "!" : "→";
      li.innerHTML = '<span class="dot" aria-hidden="true">' + mark + '</span>' +
        '<div><div class="ck-title">' + it.title + '</div>' +
        '<div class="ck-why">' + it.why + '</div>' +
        (it.do ? '<div class="ck-do">' + it.do + '</div>' : '') + '</div>';
      ol.appendChild(li);
    });
  }

  var SCENARIO_NOTES = {
    ftz: "Free trade zone — the first flag needs a beneficiary ID (the TRN or TIN of the party the supply is for).",
    deemed: "Deemed supply — where no invoice goes to a recipient, the buyer endpoint is the FTA placeholder 0235:9900000097.",
    margin: "Margin scheme — VAT on the document is 0 while the margin VAT is accounted for internally.",
    summary: "Summary invoice — an invoicing period (start and end date) becomes mandatory.",
    continuous: "Continuous supply — add the billing frequency and period.",
    agent: "Disclosed agent billing — the principal's TRN goes in the seller-side party block.",
    ecommerce: "E-commerce supply — the delivery address block becomes mandatory.",
    exports: "Exports — delivery address, zero-rated lines, optional customs reference and Incoterms.",
    group: "VAT group — every member has its own TIN and Peppol ID, and intra-group transactions get a 24-month grace period from 1 January 2027.",
    rcm: "Domestic reverse charge — only for the listed goods (electronic devices, precious metals, oil, gas, hydrocarbons, metal scrap); imports of concerned goods and services are outside e-invoicing."
  };

  function checklistFor(s, ph) {
    var out = [];
    var dateLine = ph.key === "out"
      ? "You are outside the system while you sell only to consumers, but the rules still apply the moment you invoice a business."
      : "Appoint an ASP by " + fmtDateShort(ph.def.asp) + ", go live by " + fmtDateShort(ph.def.live) + ".";

    out.push({ status: "ok", title: "1. Know your date and the penalty clock", why: dateLine, do: "Put both dates in the finance calendar — and note that the implementation fine starts at AED 5,000 for the first month." });

    out.push(s.vat === "yes"
      ? { status: "ok", title: "2. TIN in hand", why: "Your TIN is the first ten digits of your 15-digit Corporate Tax TRN, so your Peppol identifier is 0235 plus those ten digits.", do: "" }
      : s.vat === "progress"
        ? { status: "warn", title: "2. TIN in hand", why: "A VAT application in progress does not remove the e-invoicing obligation — scope does not depend on VAT registration.", do: "Confirm the Corporate Tax registration and extract the TIN, or ask the FTA for one through EmaraTax." }
        : { status: "todo", title: "2. TIN in hand", why: "You are in scope without a VAT TRN, but you still need a Tax Identification Number to be reachable on Peppol.", do: "Register with the FTA for a TIN, or confirm that your Corporate Tax registration already issued one." });

    out.push(s.asp === "onboarded" || s.asp === "contracted"
      ? { status: "ok", title: "3. ASP selected and contracted", why: "One ASP covers both sending and receiving. Make sure the contract covers credit notes, receiving supplier invoices and the confirmation messages.", do: s.asp === "contracted" ? "Finish onboarding — the contract alone does not put you on the network." : "" }
      : s.asp === "shortlisted"
        ? { status: "warn", title: "3. ASP selected and contracted", why: "You are comparing proposals. Pricing models differ sharply — per invoice, per connection, per entity — and switching later is expensive.", do: "Score the shortlist on Peppol certification, e-invoice receiving, Arabic support, ERP connectors and exit terms, then sign before " + (ph.key === "out" ? "your phase deadline" : fmtDateShort(ph.def.asp)) + "." }
        : { status: "todo", title: "3. ASP selected and contracted", why: "No provider chosen. This is the longest lead item after the ERP change.", do: "Start from the Ministry's accredited provider list, shortlist three and ask each for a fixed onboarding price." });

    out.push(s.peppol === "yes"
      ? { status: "ok", title: "4. Onboarded in EmaraTax with a Peppol identifier", why: "Onboarding is started by you, not the ASP, from the e-invoicing tile in EmaraTax; the participant identifier is issued through the ASP.", do: "" }
      : s.peppol === "soon"
        ? { status: "warn", title: "4. Onboarded in EmaraTax with a Peppol identifier", why: "The TIN is sorted; the 0235 identifier is not issued yet, so you cannot exchange documents.", do: "Complete the ASP onboarding in EmaraTax and confirm the participant identifier in writing." }
        : { status: "todo", title: "4. Onboarded in EmaraTax with a Peppol identifier", why: "Without a participant identifier no invoice can be routed to you or from you.", do: "Onboard with the chosen ASP from the EmaraTax e-invoicing tile and get the identifier confirmed." });

    out.push(s.link === "api" || s.link === "file"
      ? { status: "ok", title: "5. Data flow and confirmation messages agreed", why: "Structured data out, and a defined way back for success, failure and the FTA reporting confirmation.", do: "" }
      : s.link === "portal"
        ? { status: "warn", title: "5. Data flow and confirmation messages agreed", why: "Manual entry works for a handful of invoices, not for " + (s.volume >= 5000 ? "your volume" : "growth") + "; it also removes the audit trail between your ledger and the invoice.", do: "Move to a file or API feed before go-live, and agree who watches the failure messages." }
        : { status: "todo", title: "5. Data flow and confirmation messages agreed", why: "The transport is undecided, which blocks the developer work and the test plan.", do: "Agree with the ASP whether you send API calls, files or portal entries, and how you receive confirmations." });

    out.push(s.fields === "yes"
      ? { status: "ok", title: "6. The mandatory fields are mapped and produced", why: "Fifty-one fields on a tax invoice, including per-line VAT in AED and the emirate as country subdivision.", do: "" }
      : s.fields === "partly"
        ? { status: "warn", title: "6. The mandatory fields are mapped and produced", why: "Some data points are missing — typically buyer TRN, legal registration ID, emirate, unit codes and per-line VAT.", do: "Work through the Ministry's mandatory field list against one real invoice and list every field your system cannot produce today." }
        : { status: "todo", title: "6. The mandatory fields are mapped and produced", why: "The mapping has not started, so nobody knows yet whether the ERP can output the document at all.", do: "Take the 51-field list, mark one real invoice field by field, and turn the gaps into an ERP ticket." });

    out.push(s.master === "yes"
      ? { status: "ok", title: "7. Clean buyer and seller master data", why: "TRN, legal registration ID and emirate address for every B2B buyer — the field most projects underestimate.", do: "" }
      : s.master === "some"
        ? { status: "warn", title: "7. Clean buyer and seller master data", why: "Part of the customer base has no TRN, licence number or emirate. Those invoices will fail validation or go out incomplete.", do: "Run a report of active B2B customers missing a 15-digit TRN or an emirate, and fix it before the test cycle." }
        : { status: "todo", title: "7. Clean buyer and seller master data", why: "Buyer records are not maintained, which makes every downstream step guesswork.", do: "Add TRN, trade licence number and emirate to the customer master, and make them mandatory at order entry." });

    out.push(s.test === "yes"
      ? { status: "ok", title: "8. End-to-end test, including FTA reporting", why: "Tested through the ASP, with the confirmation messages and the tax data reporting step.", do: "" }
      : s.test === "scheduled"
        ? { status: "warn", title: "8. End-to-end test, including FTA reporting", why: "A test is planned. The failure path matters as much as the success path: rejected invoices, duplicate numbers, missing TRNs.", do: "Book the test window with the ASP and include one deliberately broken invoice." }
        : { status: "todo", title: "8. End-to-end test, including FTA reporting", why: "No test planned, and testing is where the ERP assumptions surface.", do: "Agree a test plan with the ASP: send, receive, rejection, correction and the FTA reporting confirmation." });

    out.push(s.owner === "yes"
      ? { status: "ok", title: "9. Owner, error handling and the archive", why: "One named owner plus an escalation path with the ASP, and records kept for five years (seven for real estate) and producible to the FTA.", do: "" }
      : s.owner === "parttime"
        ? { status: "warn", title: "9. Owner, error handling and the archive", why: "A part-time owner is workable until the first rejected batch, when someone has to be accountable within the day.", do: "Name an owner, agree response times with the ASP, and confirm where the XML and its audit trail are archived." }
        : { status: "todo", title: "9. Owner, error handling and the archive", why: "Without an owner, rejection messages go to a shared mailbox and the five-year archive never gets designed.", do: "Assign the owner and agree the error-resolution model with the ASP before go-live." });

    if (!s.scenarios.length) {
      out.push({ status: "ok", title: "10. Special scenarios mapped", why: "Nothing flagged, so a plain domestic supply with code 00000000 covers your invoices.", do: "" });
    } else {
      out.push({
        status: "warn",
        title: "10. Special scenarios mapped",
        why: s.scenarios.map(function (k) { return SCENARIO_NOTES[k]; }).join(" "),
        do: "Each flag adds mandatory data — make sure the invoice template carries it before the test cycle."
      });
    }
    return out;
  }

  /* ------------------------------------------------------------------ */
  /* XML builder                                                         */
  /* ------------------------------------------------------------------ */
  var EMIRATES = { AUH: "Abu Dhabi", DXB: "Dubai", SHJ: "Sharjah", UAQ: "Umm Al Quwain", FUJ: "Fujairah", AJM: "Ajman", RAK: "Ras Al Khaimah" };
  var UNITS = [["H87", "H87 — piece"], ["EA", "EA — each"], ["HUR", "HUR — hour"], ["DAY", "DAY — day"], ["KGM", "KGM — kilogram"], ["LTR", "LTR — litre"], ["MTR", "MTR — metre"], ["SET", "SET — set"], ["MON", "MON — month"], ["WEE", "WEE — week"], ["ANN", "ANN — year"], ["TNE", "TNE — tonne"]];
  var CATS = [["S", "S · 5%"], ["Z", "Z · 0%"], ["E", "E · exempt"], ["O", "O · out of scope"], ["AE", "AE · reverse charge"], ["N", "N · additional VAT base"]];
  var RATE = { S: 5, Z: 0, E: 0, O: 0, AE: 5, N: 5 };
  /* VAT actually charged on the document (reverse charge: rate stated, tax 0). */
  var CHARGES_VAT = { S: true, Z: false, E: false, O: false, AE: false, N: false };
  /* Categories that must carry no rate at all (ibrp-o-05, ibrp-e-05, ibr-121). */
  var HAS_RATE = { S: true, Z: true, E: false, O: false, AE: true, N: true };
  var REASONS = [
    ["DL8.46.1", "Financial services (exempt)"],
    ["DL8.46.2", "Residential unit, lease or sale (exempt)"],
    ["DL8.46.3", "Bare land (exempt)"],
    ["DL8.46.4", "Local passenger transport (exempt)"],
    ["DL8.48.8.1", "Gold and diamonds (reverse charge)"],
    ["DL8.48.8.2", "Electronic devices (reverse charge)"],
    ["DL8.48.8.3", "Metal scrap trading (reverse charge)"],
    ["DL8.48.3.1", "Crude or refined oil (reverse charge)"],
    ["DL8.48.3.2", "Natural gas (reverse charge)"],
    ["DL8.48.3.3", "Pure hydrocarbons (reverse charge)"]
  ];
  var SCENARIO_WARN = {
    "10000000": "Free trade zone: the beneficiary identifier (BTAE-01) is written from the beneficiary field. Leave it empty and the document is held back, because the rule requires it.",
    "01000000": "Deemed supply: there may be no buyer to deliver to. Confirm the recipient endpoint with your ASP before you send it.",
    "00100000": "Margin scheme: every line must be category N and the VAT amount on the document is 0; the margin and its VAT are reported outside the invoice.",
    "00010000": "Summary invoice: the invoicing period is written from the issue date to the due date - widen it to the real period you are summarising.",
    "00001000": "Continuous supply: add the billing frequency and period with your ASP.",
    "00000100": "Disclosed agent billing: the principal identifier is written from the principal field, and it must differ from the seller VAT TRN.",
    "00000010": "E-commerce supply: the delivery address block is written from the buyer address; change it if the goods ship elsewhere.",
    "00000001": "Exports: the delivery address block (ibr-152) is written from the buyer address; mark the lines zero-rated (Z) and carry the customs reference if you have one."
  };

  var currentUuid = makeUuid();

  function makeUuid() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
    var b = new Uint8Array(16);
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(b);
    else for (var i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    var h = Array.prototype.map.call(b, function (x) { return ("0" + x.toString(16)).slice(-2); });
    return h.slice(0, 4).join("") + "-" + h.slice(4, 6).join("") + "-" + h.slice(6, 8).join("") + "-" + h.slice(8, 10).join("") + "-" + h.slice(10, 16).join("");
  }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&apos;");
  }

  var LINE_DEFAULT = [
    { name: "ERP integration — consulting", qty: "40", unit: "HUR", price: "350.00", cat: "S", reason: "", gtin: "" },
    { name: "Software licence — annual", qty: "1", unit: "EA", price: "2400.00", cat: "S", reason: "", gtin: "" }
  ];

  function addLineRow(data) {
    var card = document.createElement("div");
    card.className = "line-card";
    var cats = CATS.map(function (c) {
      return '<option value="' + c[0] + '"' + (data.cat === c[0] ? " selected" : "") + ">" + c[1] + "</option>";
    }).join("");
    var units = UNITS.map(function (u) {
      return '<option value="' + u[0] + '"' + (data.unit === u[0] ? " selected" : "") + ">" + u[0] + "</option>";
    }).join("");
    var reasons = '<option value="">— none —</option>' + REASONS.map(function (r) {
      return '<option value="' + r[0] + '"' + (data.reason === r[0] ? " selected" : "") + ">" + r[0] + " · " + r[1] + "</option>";
    }).join("");
    card.innerHTML =
      '<div class="line-top"><input type="text" class="li-name" value="' + esc(data.name) + '" aria-label="Item name" placeholder="Goods or service">' +
      '<button type="button" class="rm" aria-label="Remove line">×</button></div>' +
      '<div class="line-fields">' +
      '<label class="lf"><span>Qty</span><input type="number" class="li-qty" value="' + esc(data.qty) + '" min="0" step="0.01" inputmode="decimal"></label>' +
      '<label class="lf"><span>Unit</span><select class="li-unit">' + units + "</select></label>" +
      '<label class="lf"><span>Unit price (AED)</span><input type="number" class="li-price" value="' + esc(data.price) + '" min="0" step="0.01" inputmode="decimal"></label>' +
      '<label class="lf"><span>VAT</span><select class="li-cat">' + cats + "</select></label>" +
      '<label class="lf wide2"><span>Reason (E) / RCM type (AE)</span><select class="li-reason">' + reasons + "</select></label>" +
      '<label class="lf"><span>Item GTIN (AE)</span><input type="text" class="li-gtin" value="' + esc(data.gtin || "") + '" placeholder="GTIN" spellcheck="false"></label>' +
      "</div>";
    card.querySelector(".rm").addEventListener("click", function () {
      if ($("lineBody").children.length > 1) { card.remove(); updateXml(); }
    });
    $("lineBody").appendChild(card);
    return card;
  }

  function readLines() {
    var cards = $("lineBody").querySelectorAll(".line-card");
    var out = [];
    cards.forEach(function (card) {
      out.push({
        name: card.querySelector(".li-name").value.trim(),
        qty: Number(card.querySelector(".li-qty").value) || 0,
        unit: card.querySelector(".li-unit").value,
        price: Number(card.querySelector(".li-price").value) || 0,
        cat: card.querySelector(".li-cat").value,
        reason: card.querySelector(".li-reason") ? card.querySelector(".li-reason").value : "",
        gtin: card.querySelector(".li-gtin") ? card.querySelector(".li-gtin").value.trim() : ""
      });
    });
    return out;
  }

  function readInvoice() {
    return {
      sName: $("sName").value.trim(),
      sTrn: $("sTrn").value.replace(/\s/g, ""),
      sTin: $("sTin").value.replace(/\s/g, ""),
      sLic: $("sLic").value.trim(),
      sEmirate: $("sEmirate").value,
      sStreet: $("sStreet").value.trim(),
      sCity: $("sCity").value.trim(),
      bName: $("bName").value.trim(),
      bTrn: $("bTrn").value.replace(/\s/g, ""),
      bTin: $("bTin").value.replace(/\s/g, ""),
      bLic: $("bLic").value.trim(),
      bEmirate: $("bEmirate").value,
      bStreet: $("bStreet").value.trim(),
      bCity: $("bCity").value.trim(),
      invNo: $("invNo").value.trim(),
      invDate: $("invDate").value,
      dueDate: $("dueDate").value,
      payMeans: $("payMeans").value,
      iban: ($("sIban") ? $("sIban").value.replace(/\s/g, "").toUpperCase() : ""),
      buyerRef: $("buyerRef").value.trim(),
      principal: ($("principalTrn") ? $("principalTrn").value.replace(/\s/g, "") : ""),
      beneficiary: ($("beneficiaryTrn") ? $("beneficiaryTrn").value.replace(/\s/g, "") : ""),
      flag: $("scenario").value,
      lines: readLines()
    };
  }

  function totals(lines) {
    var byCat = {};
    var net = 0, vat = 0;
    lines.forEach(function (l) {
      var rate = RATE[l.cat] || 0;
      var ln = Math.round(l.qty * l.price * 100) / 100;
      var lt = CHARGES_VAT[l.cat] ? Math.round(ln * rate) / 100 : 0;
      l.net = ln; l.rate = rate; l.vat = lt;
      net += ln; vat += lt;
      var key = l.cat + "|" + rate;
      if (!byCat[key]) byCat[key] = { cat: l.cat, rate: rate, taxable: 0, tax: 0 };
      byCat[key].taxable += ln; byCat[key].tax += lt;
    });
    return { net: Math.round(net * 100) / 100, vat: Math.round(vat * 100) / 100, gross: Math.round((net + vat) * 100) / 100, byCat: byCat };
  }

  function validate(inv) {
    var errors = [], warnings = [];
    if (!inv.sName) errors.push("Seller registered name is missing.");
    if (!/^\d{15}$/.test(inv.sTrn)) errors.push("Seller VAT TRN must be 15 digits.");
    if (!/^\d{10}$/.test(inv.sTin)) errors.push("Seller TIN must be 10 digits.");
    else if (/^\d{15}$/.test(inv.sTrn) && inv.sTrn.slice(0, 10) !== inv.sTin) warnings.push("Seller TIN is not the first ten digits of the TRN — the Peppol identifier is built from the TIN.");
    if (!inv.sLic) errors.push("Seller trade licence number is missing.");
    if (!inv.sStreet || !inv.sCity) errors.push("Seller address needs a street and a city.");
    if (!inv.bName) errors.push("Buyer registered name is missing.");
    if (inv.bTrn && !/^\d{15}$/.test(inv.bTrn)) errors.push("Buyer VAT TRN must be 15 digits, or left empty.");
    if (!inv.bTrn) warnings.push("No buyer TRN. A tax invoice (380) needs the buyer's VAT TRN; a commercial invoice (480) for exempt or out-of-scope supply does not.");
    if (inv.bTin && !/^\d{10}$/.test(inv.bTin)) errors.push("Buyer TIN must be 10 digits, or left empty.");
    if (inv.bTin && inv.bTrn && inv.bTrn.slice(0, 10) !== inv.bTin) warnings.push("Buyer TIN is not the first ten digits of the buyer's TRN.");
    if (!inv.bStreet || !inv.bCity) errors.push("Buyer address needs a street and a city.");
    if (!inv.invNo) errors.push("Invoice number is missing.");
    if (!parseDate(inv.invDate)) errors.push("Issue date is missing or invalid.");
    var issue = parseDate(inv.invDate), due = parseDate(inv.dueDate);
    if (due && issue && due < issue) errors.push("Payment due date is before the issue date.");
    var creditTransfer = inv.payMeans === "30" || inv.payMeans === "31";
    if (creditTransfer && !inv.iban) errors.push("Payment means " + inv.payMeans + " is a credit transfer: enter the seller IBAN, or switch to 1 - not defined.");
    if (inv.iban && !/^AE\d{21}$/.test(inv.iban)) errors.push("IBAN is not a UAE IBAN: AE + 2 check digits + 19 digits (23 characters).");
    if (inv.flag.charAt(0) === "1" && !inv.beneficiary) errors.push("Free trade zone (flag 1) needs the beneficiary TRN or TIN in the header.");
    if (inv.flag.charAt(5) === "1" && !inv.principal) errors.push("Disclosed agent billing (flag 6) needs the principal TRN in the header.");
    if (inv.flag.charAt(5) === "1" && inv.principal && inv.principal === inv.sTrn) errors.push("The principal TRN must differ from the seller VAT TRN.");
    if (inv.flag === "00100000" && inv.lines.some(function (l) { return l.cat !== "N"; })) errors.push("Profit margin scheme needs every line on category N (standard rate additional VAT).");
    if (!inv.lines.length) errors.push("Add at least one invoice line.");
    inv.lines.forEach(function (l, i) {
      if (!l.name) errors.push("Line " + (i + 1) + " has no item name.");
      if (!(l.qty > 0)) errors.push("Line " + (i + 1) + " has a quantity of zero.");
      if (!(l.price >= 0)) errors.push("Line " + (i + 1) + " has no unit price.");
      if (l.cat === "E" && !l.reason) errors.push("Line " + (i + 1) + " is exempt: pick the exemption reason code (IBT-186).");
      if (l.cat === "AE" && !l.reason) errors.push("Line " + (i + 1) + " is reverse charge: pick the goods or services type (BTAE-09).");
      if (l.cat === "AE" && !l.gtin) errors.push("Line " + (i + 1) + " is reverse charge: the standard item identifier (IBT-157, scheme 0160) is required.");
    });
    if (SCENARIO_WARN[inv.flag]) warnings.push(SCENARIO_WARN[inv.flag]);
    if (inv.flag === "00000001" && inv.lines.some(function (l) { return l.cat === "S"; })) {
      warnings.push("An export with a standard-rated line: exports are normally zero-rated (Z).");
    }
    return { errors: errors, warnings: warnings };
  }

  function buildXml(inv) {
    var t = totals(inv.lines);
    var creditTransfer = inv.payMeans === "30" || inv.payMeans === "31";
    var L = [];
    var pad = "  ";
    function el(indent, tag, text, attrs) {
      var a = attrs ? " " + attrs : "";
      return indent + "<" + tag + a + ">" + esc(text) + "</" + tag + ">";
    }
    function empty(indent, tag, attrs) {
      return indent + "<" + tag + (attrs ? " " + attrs : "") + "/>";
    }
    L.push('<?xml version="1.0" encoding="UTF-8"?>');
    L.push('<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"');
    L.push('         xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"');
    L.push('         xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">');
    L.push(el(pad, "cbc:CustomizationID", "urn:peppol:pint:billing-1@ae-1"));
    L.push(el(pad, "cbc:ProfileID", "urn:peppol:bis:billing"));
    L.push(el(pad, "cbc:ProfileExecutionID", inv.flag || "00000000"));
    L.push(el(pad, "cbc:ID", inv.invNo));
    L.push(el(pad, "cbc:UUID", currentUuid));
    L.push(el(pad, "cbc:IssueDate", inv.invDate));
    L.push(el(pad, "cbc:DueDate", inv.dueDate));
    var exemptOnly = inv.lines.length > 0 && inv.lines.every(function (l) { return l.cat === "E" || l.cat === "O"; });
    var typeCode = exemptOnly ? "480" : "380";
    L.push(el(pad, "cbc:InvoiceTypeCode", typeCode));
    L.push(el(pad, "cbc:Note", "Tax invoice"));
    L.push(el(pad, "cbc:DocumentCurrencyCode", "AED"));
    if (inv.buyerRef) L.push(el(pad, "cbc:BuyerReference", inv.buyerRef));
    if (inv.flag.charAt(3) === "1") {
      /* Summary invoice (BTAE-02 position 4) needs an invoicing period (ibr-138). Default: issue date to due date. */
      L.push(pad + "<cac:InvoicePeriod>");
      L.push(el(pad + pad, "cbc:StartDate", inv.invDate));
      L.push(el(pad + pad, "cbc:EndDate", inv.dueDate || inv.invDate));
      L.push(pad + "</cac:InvoicePeriod>");
    }

    L.push(pad + "<cac:AccountingSupplierParty>");
    L.push(pad + pad + "<cac:Party>");
    L.push(el(pad + pad + pad, "cbc:EndpointID", inv.sTin, 'schemeID="0235"'));
    L.push(pad + pad + pad + "<cac:PartyName>");
    L.push(el(pad + pad + pad + pad, "cbc:Name", inv.sName));
    L.push(pad + pad + pad + "</cac:PartyName>");
    L.push(pad + pad + pad + "<cac:PostalAddress>");
    L.push(el(pad + pad + pad + pad, "cbc:StreetName", inv.sStreet));
    L.push(el(pad + pad + pad + pad, "cbc:CityName", inv.sCity));
    L.push(el(pad + pad + pad + pad, "cbc:CountrySubentity", inv.sEmirate));
    L.push(pad + pad + pad + pad + "<cac:Country>");
    L.push(el(pad + pad + pad + pad + pad, "cbc:IdentificationCode", "AE"));
    L.push(pad + pad + pad + pad + "</cac:Country>");
    L.push(pad + pad + pad + "</cac:PostalAddress>");
    L.push(pad + pad + pad + "<cac:PartyTaxScheme>");
    L.push(el(pad + pad + pad + pad, "cbc:CompanyID", inv.sTrn));
    L.push(pad + pad + pad + pad + "<cac:TaxScheme>");
    L.push(el(pad + pad + pad + pad + pad, "cbc:ID", "VAT"));
    L.push(pad + pad + pad + pad + "</cac:TaxScheme>");
    L.push(pad + pad + pad + "</cac:PartyTaxScheme>");
    L.push(pad + pad + pad + "<cac:PartyLegalEntity>");
    L.push(el(pad + pad + pad + pad, "cbc:RegistrationName", inv.sName));
    L.push(el(pad + pad + pad + pad, "cbc:CompanyID", inv.sLic, 'schemeAgencyID="TL" schemeAgencyName="Trade Licence issuing Authority"'));
    L.push(pad + pad + pad + "</cac:PartyLegalEntity>");
    L.push(pad + pad + "</cac:Party>");
    L.push(pad + "</cac:AccountingSupplierParty>");

    L.push(pad + "<cac:AccountingCustomerParty>");
    L.push(pad + pad + "<cac:Party>");
    if (inv.bTin) L.push(el(pad + pad + pad, "cbc:EndpointID", inv.bTin, 'schemeID="0235"'));
    L.push(pad + pad + pad + "<cac:PartyName>");
    L.push(el(pad + pad + pad + pad, "cbc:Name", inv.bName));
    L.push(pad + pad + pad + "</cac:PartyName>");
    L.push(pad + pad + pad + "<cac:PostalAddress>");
    L.push(el(pad + pad + pad + pad, "cbc:StreetName", inv.bStreet));
    L.push(el(pad + pad + pad + pad, "cbc:CityName", inv.bCity));
    L.push(el(pad + pad + pad + pad, "cbc:CountrySubentity", inv.bEmirate));
    L.push(pad + pad + pad + pad + "<cac:Country>");
    L.push(el(pad + pad + pad + pad + pad, "cbc:IdentificationCode", "AE"));
    L.push(pad + pad + pad + pad + "</cac:Country>");
    L.push(pad + pad + pad + "</cac:PostalAddress>");
    if (inv.bTrn) {
      L.push(pad + pad + pad + "<cac:PartyTaxScheme>");
      L.push(el(pad + pad + pad + pad, "cbc:CompanyID", inv.bTrn));
      L.push(pad + pad + pad + pad + "<cac:TaxScheme>");
      L.push(el(pad + pad + pad + pad + pad, "cbc:ID", "VAT"));
      L.push(pad + pad + pad + pad + "</cac:TaxScheme>");
      L.push(pad + pad + pad + "</cac:PartyTaxScheme>");
    }
    L.push(pad + pad + pad + "<cac:PartyLegalEntity>");
    L.push(el(pad + pad + pad + pad, "cbc:RegistrationName", inv.bName));
    if (inv.bLic) L.push(el(pad + pad + pad + pad, "cbc:CompanyID", inv.bLic, 'schemeAgencyID="TL" schemeAgencyName="Trade Licence issuing Authority"'));
    L.push(pad + pad + pad + "</cac:PartyLegalEntity>");
    L.push(pad + pad + "</cac:Party>");
    L.push(pad + "</cac:AccountingCustomerParty>");
    if (inv.flag.charAt(0) === "1" && inv.beneficiary) {
      /* Free trade zone: beneficiary identifier (BTAE-01) on the buyer side. */
      L.push(pad + "<cac:BuyerCustomerParty>");
      L.push(pad + pad + "<cac:Party>");
      L.push(pad + pad + pad + "<cac:PartyIdentification>");
      L.push(el(pad + pad + pad + pad, "cbc:ID", inv.beneficiary));
      L.push(pad + pad + pad + "</cac:PartyIdentification>");
      L.push(pad + pad + "</cac:Party>");
      L.push(pad + "</cac:BuyerCustomerParty>");
    }
    if (inv.flag.charAt(5) === "1" && inv.principal) {
      /* Disclosed agent billing: principal identifier (BTAE-14) on the seller side. */
      L.push(pad + "<cac:SellerSupplierParty>");
      L.push(pad + pad + "<cac:Party>");
      L.push(pad + pad + pad + "<cac:PartyIdentification>");
      L.push(el(pad + pad + pad + pad, "cbc:ID", inv.principal));
      L.push(pad + pad + pad + "</cac:PartyIdentification>");
      L.push(pad + pad + "</cac:Party>");
      L.push(pad + "</cac:SellerSupplierParty>");
    }

    if (inv.flag && (inv.flag.charAt(7) === "1" || inv.flag.charAt(6) === "1")) {
      /* Exports (position 8) and e-commerce (position 7) need a delivery address (ibr-152, ibr-142). Default: the buyer address. */
      L.push(pad + "<cac:Delivery>");
      L.push(pad + pad + "<cac:DeliveryLocation>");
      L.push(pad + pad + pad + "<cac:Address>");
      L.push(el(pad + pad + pad + pad, "cbc:StreetName", inv.bStreet));
      L.push(el(pad + pad + pad + pad, "cbc:CityName", inv.bCity));
      L.push(el(pad + pad + pad + pad, "cbc:CountrySubentity", inv.bEmirate));
      L.push(pad + pad + pad + pad + "<cac:Country>");
      L.push(el(pad + pad + pad + pad + pad, "cbc:IdentificationCode", "AE"));
      L.push(pad + pad + pad + pad + "</cac:Country>");
      L.push(pad + pad + pad + "</cac:Address>");
      L.push(pad + pad + "</cac:DeliveryLocation>");
      L.push(pad + "</cac:Delivery>");
    }
    L.push(pad + "<cac:PaymentMeans>");
    L.push(el(pad + pad, "cbc:PaymentMeansCode", inv.payMeans));
    if (creditTransfer && inv.iban) {
      L.push(pad + pad + "<cac:PayeeFinancialAccount>");
      L.push(el(pad + pad + pad, "cbc:ID", inv.iban));
      L.push(pad + pad + "</cac:PayeeFinancialAccount>");
    }
    L.push(pad + "</cac:PaymentMeans>");

    L.push(pad + "<cac:TaxTotal>");
    L.push(el(pad + pad, "cbc:TaxAmount", num2(t.vat), 'currencyID="AED"'));
    Object.keys(t.byCat).forEach(function (k) {
      var c = t.byCat[k];
      L.push(pad + pad + "<cac:TaxSubtotal>");
      L.push(el(pad + pad + pad, "cbc:TaxableAmount", num2(c.taxable), 'currencyID="AED"'));
      L.push(el(pad + pad + pad, "cbc:TaxAmount", num2(c.tax), 'currencyID="AED"'));
      L.push(pad + pad + pad + "<cac:TaxCategory>");
      L.push(el(pad + pad + pad + pad, "cbc:ID", c.cat));
      if (HAS_RATE[c.cat]) L.push(el(pad + pad + pad + pad, "cbc:Percent", String(c.rate)));
      L.push(pad + pad + pad + pad + "<cac:TaxScheme>");
      L.push(el(pad + pad + pad + pad + pad, "cbc:ID", "VAT"));
      L.push(pad + pad + pad + pad + "</cac:TaxScheme>");
      L.push(pad + pad + pad + "</cac:TaxCategory>");
      L.push(pad + pad + "</cac:TaxSubtotal>");
    });
    L.push(pad + "</cac:TaxTotal>");

    L.push(pad + "<cac:LegalMonetaryTotal>");
    L.push(el(pad + pad, "cbc:LineExtensionAmount", num2(t.net), 'currencyID="AED"'));
    L.push(el(pad + pad, "cbc:TaxExclusiveAmount", num2(t.net), 'currencyID="AED"'));
    L.push(el(pad + pad, "cbc:TaxInclusiveAmount", num2(t.gross), 'currencyID="AED"'));
    L.push(el(pad + pad, "cbc:PayableAmount", num2(t.gross), 'currencyID="AED"'));
    L.push(pad + "</cac:LegalMonetaryTotal>");

    inv.lines.forEach(function (l, i) {
      L.push(pad + "<cac:InvoiceLine>");
      L.push(el(pad + pad, "cbc:ID", String(i + 1)));
      L.push(el(pad + pad, "cbc:InvoicedQuantity", String(l.qty), 'unitCode="' + l.unit + '"'));
      L.push(el(pad + pad, "cbc:LineExtensionAmount", num2(l.net), 'currencyID="AED"'));
      L.push(pad + pad + "<cac:Item>");
      L.push(el(pad + pad + pad, "cbc:Description", l.name));
      L.push(el(pad + pad + pad, "cbc:Name", l.name));
      if (l.cat === "AE" && l.gtin) {
        L.push(pad + pad + pad + "<cac:StandardItemIdentification>");
        L.push(el(pad + pad + pad + pad, "cbc:ID", l.gtin, 'schemeID="0160"'));
        L.push(pad + pad + pad + "</cac:StandardItemIdentification>");
      }
      if (l.cat === "AE" && l.reason) {
        L.push(pad + pad + pad + "<cac:CommodityClassification>");
        L.push(el(pad + pad + pad + pad, "cbc:NatureCode", l.reason));
        L.push(pad + pad + pad + "</cac:CommodityClassification>");
      }
      L.push(pad + pad + pad + "<cac:ClassifiedTaxCategory>");
      L.push(el(pad + pad + pad + pad, "cbc:ID", l.cat));
      if (HAS_RATE[l.cat]) L.push(el(pad + pad + pad + pad, "cbc:Percent", String(l.rate)));
      if (l.cat === "E" && l.reason) L.push(el(pad + pad + pad + pad, "cbc:TaxExemptionReasonCode", l.reason));
      L.push(pad + pad + pad + pad + "<cac:TaxScheme>");
      L.push(el(pad + pad + pad + pad + pad, "cbc:ID", "VAT"));
      L.push(pad + pad + pad + pad + "</cac:TaxScheme>");
      L.push(pad + pad + pad + "</cac:ClassifiedTaxCategory>");
      L.push(pad + pad + "</cac:Item>");
      L.push(pad + pad + "<cac:Price>");
      L.push(el(pad + pad + pad, "cbc:PriceAmount", num2(l.price), 'currencyID="AED"'));
      L.push(el(pad + pad + pad, "cbc:BaseQuantity", "1", 'unitCode="' + l.unit + '"'));
      L.push(pad + pad + pad + "<cac:AllowanceCharge>");
      L.push(el(pad + pad + pad + pad, "cbc:ChargeIndicator", "false"));
      L.push(el(pad + pad + pad + pad, "cbc:Amount", "0.00", 'currencyID="AED"'));
      L.push(el(pad + pad + pad + pad, "cbc:BaseAmount", num2(l.price), 'currencyID="AED"'));
      L.push(pad + pad + pad + "</cac:AllowanceCharge>");
      L.push(pad + pad + "</cac:Price>");
      L.push(pad + pad + "<cac:ItemPriceExtension>");
      L.push(el(pad + pad + pad, "cbc:Amount", num2(l.net), 'currencyID="AED"'));
      if (l.cat !== "E") {
        L.push(pad + pad + pad + "<cac:TaxTotal>");
        L.push(el(pad + pad + pad + pad, "cbc:TaxAmount", num2(l.vat), 'currencyID="AED"'));
        L.push(pad + pad + pad + "</cac:TaxTotal>");
      }
      L.push(pad + pad + "</cac:ItemPriceExtension>");
      L.push(pad + "</cac:InvoiceLine>");
    });

    L.push("</Invoice>");
    return L.join("\n") + "\n";
  }

  function highlight(xml) {
    return xml.split("\n").map(function (line) {
      var m = line.match(/^(\s*)(<\/?)([A-Za-z][\w:.-]*)((?:\s+[\w:.-]+="[^"]*")*)(\s*\/?>)(.*)$/);
      if (!m) return esc(line);
      var attrs = m[4].replace(/^\s+/, "").replace(/([\w:.-]+)="([^"]*)"/g, ' <span class="a">$1</span>=<span class="v">&quot;$2&quot;</span>');
      return esc(m[1]) + '<span class="p">' + esc(m[2]) + '</span><span class="t">' + m[3] + "</span>" + attrs +
        '<span class="p">' + esc(m[5]) + "</span>" + esc(m[6]);
    }).join("\n");
  }

  function updateXml() {
    var inv = readInvoice();
    var v = validate(inv);
    var t = totals(inv.lines);
    var xml = buildXml(inv);

    /* totals line */
    $("totNet").textContent = money(t.net);
    $("totVat").textContent = money(t.vat);
    $("totGross").textContent = money(t.gross);

    /* preview */
    if ($("typePill")) {
      var exemptOnly = inv.lines.length > 0 && inv.lines.every(function (l) { return l.cat === "E" || l.cat === "O"; });
      $("typePill").textContent = exemptOnly ? "480" : "380";
    }
    $("xmlOut").innerHTML = highlight(xml);
    $("xmlFile").textContent = "PINT-AE-" + (inv.invNo || "invoice").replace(/[^\w.-]+/g, "-") + ".xml";
    $("xmlSize").textContent = (new Blob([xml]).size / 1024).toFixed(1) + " KB";

    /* validation box */
    var box = $("validationBox");
    if (v.errors.length) {
      box.className = "validation bad";
      box.innerHTML = "<strong>" + v.errors.length + (v.errors.length === 1 ? " field needs" : " fields need") + " attention</strong><ul>" +
        v.errors.map(function (e) { return "<li>" + esc(e) + "</li>"; }).join("") + "</ul>";
    } else if (v.warnings.length) {
      box.className = "validation ok";
      box.innerHTML = "<strong>Structurally complete</strong> — read these before you send anything:<div class=\"warnlist\"><ul>" +
        v.warnings.map(function (w) { return "<li>" + esc(w) + "</li>"; }).join("") + "</ul></div>";
    } else {
      box.className = "validation ok";
      box.innerHTML = "<strong>Ready</strong> — every required field is filled and the totals reconcile against the lines.";
    }

    var disabled = v.errors.length > 0;
    $("btnCopy").disabled = disabled;
    $("btnDownload").disabled = disabled;

    return { xml: xml, inv: inv, errors: v.errors };
  }

  function copyXml() {
    var xml = buildXml(readInvoice());
    var done = function () {
      var b = $("btnCopy");
      var old = b.textContent;
      b.textContent = "Copied";
      setTimeout(function () { b.textContent = old; }, 1600);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(xml).then(done, fallback);
    } else {
      fallback();
    }
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = xml;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); done(); } catch (e) { /* leave it to the user */ }
      document.body.removeChild(ta);
    }
  }

  function downloadXml() {
    var xml = buildXml(readInvoice());
    var name = "PINT-AE-" + ($("invNo").value.trim() || "invoice").replace(/[^\w.-]+/g, "-") + ".xml";
    var blob = new Blob([xml], { type: "application/xml;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }

  function loadSample() {
    $("sName").value = "Gulf Falcon Trading LLC";
    $("sTrn").value = "100234567800003";
    $("sTin").value = "1002345678";
    $("sLic").value = "CN-1234567";
    $("sEmirate").value = "AUH";
    $("sStreet").value = "Office 604, Addax Tower, Al Reem Island";
    $("sCity").value = "Abu Dhabi";
    $("bName").value = "Arabian Skyline Contracting LLC";
    $("bTrn").value = "100987654300003";
    $("bTin").value = "1009876543";
    $("bLic").value = "CN-7654321";
    $("bEmirate").value = "DXB";
    $("bStreet").value = "Warehouse 12, Al Quoz Industrial Area 3";
    $("bCity").value = "Dubai";
    $("invNo").value = "INV-2026-0042";
    $("invDate").value = "2026-12-09";
    $("dueDate").value = "2027-01-08";
    $("payMeans").value = "30";
    if ($("sIban")) $("sIban").value = "AE070331234567890123456";
    $("buyerRef").value = "PO-88421";
    $("scenario").value = "00000000";
    $("lineBody").innerHTML = "";
    LINE_DEFAULT.forEach(addLineRow);
    currentUuid = makeUuid();
    updateXml();
  }

  /* ------------------------------------------------------------------ */
  /* Page chrome                                                         */
  /* ------------------------------------------------------------------ */
  function heroCountdown() {
    var live = PHASES.p1.live;
    var left = daysBetween(TODAY, live);
    var n = $("heroDays"), sub = $("heroDaysSub");
    if (left > 0) {
      n.textContent = String(left);
      sub.textContent = left === 1 ? "day until mandatory go-live" : "days until mandatory go-live";
    } else if (left === 0) {
      n.textContent = "Today";
      sub.textContent = "is the Phase 1 go-live date";
    } else {
      n.textContent = String(Math.abs(left));
      sub.textContent = "days since Phase 1 went live";
    }
    var next = $("phaseNext");
    if (next) {
      var tag = next.querySelector(".tag");
      if (tag) tag.textContent = TODAY < PHASES.p2.asp ? "Next" : "Current";
    }
  }

  function wireCheckout() {
    var POLAR_CHECKOUT_URL = "https://uaedesk.gumroad.com/l/pint-ae-compliance-pack";   /* e.g. https://buy.polar.sh/polar_cl_xxx */
    var live = /^https:\/\//.test(POLAR_CHECKOUT_URL);
    var btn = $("buyBtn");
    if (!btn) return;
    if (live) {
      btn.setAttribute("href", POLAR_CHECKOUT_URL);
      btn.setAttribute("target", "_blank");
      btn.setAttribute("rel", "noopener");
      btn.removeAttribute("aria-disabled");
      btn.textContent = "Get the pack — $49";
      $("packNote").textContent = "One-off payment through Gumroad, our payment provider. The download appears on the receipt and is emailed to you as a copy.";
    } else {
      btn.setAttribute("aria-disabled", "true");
      btn.textContent = "Checkout opens shortly";
      $("packNote").textContent = "The pack is being finalised. The button is already wired to our checkout — until that link is live it opens the contact form.";
    }
  }

  /* ------------------------------------------------------------------ */
  /* Boot                                                                */
  /* ------------------------------------------------------------------ */
  function boot() {
    heroCountdown();
    wireCheckout();

    var form = $("checkForm");
    if (form) {
      form.addEventListener("input", renderChecker);
      form.addEventListener("change", renderChecker);
      renderChecker();
    }

    if ($("lineBody")) {
      LINE_DEFAULT.forEach(addLineRow);
      $("addLine").addEventListener("click", function () {
        var tr = addLineRow({ name: "", qty: "1", unit: "EA", price: "0.00", cat: "S" });
        tr.querySelector(".li-name").focus();
        updateXml();
      });
      var xmlForm = $("xmlForm");
      xmlForm.addEventListener("input", updateXml);
      xmlForm.addEventListener("change", updateXml);
      $("btnCopy").addEventListener("click", copyXml);
      $("btnDownload").addEventListener("click", downloadXml);
      $("btnSample").addEventListener("click", loadSample);
      updateXml();
    }

    var year = $("year");
    if (year) year.textContent = String(new Date().getFullYear());
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
