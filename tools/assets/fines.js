/* UAE Tools Desk — overstay and Emirates ID late-renewal fine calculator
   Overstay: AED 50 per day for staying after the permitted period (Cabinet Resolution No. 89 of 2022,
   Annex item 1), counted from the day after the grace period that applies to the permit (Cabinet
   Resolution No. 65 of 2022, Article 64).
   Emirates ID: AED 20 per day of delay after the 30-day grace, capped at AED 1,000 (Cabinet Resolution
   No. 89 of 2022, Annex item 2; ICP FAQ).
   Exposes window.UAEFines for testing without a browser. */
(function (root) {
  'use strict';

  var OVERSTAY_RATE = 50;
  var EID_RATE = 20;
  var EID_GRACE = 30;
  var EID_CAP = 1000;

  function parseDate(v) {
    if (!v) { return null; }
    var p = String(v).split('-');
    if (p.length !== 3) { return null; }
    var d = Date.UTC(+p[0], +p[1] - 1, +p[2]);
    return isNaN(d) ? null : d;
  }

  function daysBetween(a, b) {
    return Math.round((b - a) / 86400000);
  }

  function wholeDays(v) {
    var n = parseFloat(v);
    return isFinite(n) && n > 0 ? Math.round(n) : 0;
  }

  // graceDays: the authorised stay after expiry or cancellation for this permit type.
  function overstay(o) {
    o = o || {};
    var exp = parseDate(o.expiryDate);
    var asof = parseDate(o.asOfDate);
    if (exp === null || asof === null) {
      return { valid: false, rate: OVERSTAY_RATE };
    }
    var grace = wholeDays(o.graceDays);
    var elapsed = daysBetween(exp, asof);
    var chargeable = Math.max(0, elapsed - grace);
    return {
      valid: true,
      rate: OVERSTAY_RATE,
      grace: grace,
      elapsed: elapsed,
      chargeable: chargeable,
      fine: chargeable * OVERSTAY_RATE,
      inGrace: elapsed >= 0 && chargeable === 0,
      notStarted: elapsed < 0
    };
  }

  function eid(o) {
    o = o || {};
    var exp = parseDate(o.expiryDate);
    var ren = parseDate(o.renewalDate);
    if (exp === null || ren === null) {
      return { valid: false, rate: EID_RATE, grace: EID_GRACE, cap: EID_CAP };
    }
    var elapsed = daysBetween(exp, ren);
    var chargeable = Math.max(0, elapsed - EID_GRACE);
    var raw = chargeable * EID_RATE;
    return {
      valid: true,
      rate: EID_RATE,
      grace: EID_GRACE,
      cap: EID_CAP,
      elapsed: elapsed,
      chargeable: chargeable,
      raw: raw,
      fine: Math.min(raw, EID_CAP),
      capped: raw >= EID_CAP,
      inGrace: elapsed >= 0 && chargeable === 0,
      notStarted: elapsed < 0
    };
  }

  root.UAEFines = {
    overstay: overstay,
    eid: eid,
    OVERSTAY_RATE: OVERSTAY_RATE,
    EID_RATE: EID_RATE,
    EID_GRACE: EID_GRACE,
    EID_CAP: EID_CAP
  };
})(typeof window !== 'undefined' ? window : this);
