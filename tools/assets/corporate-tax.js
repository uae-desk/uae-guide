/* UAE Tools Desk — corporate tax calculator
   Rules: Federal Decree-Law No. 47 of 2022, Article 3 (rates) read with Cabinet Decision No. 116 of 2022
   (AED 375,000 threshold); Ministerial Decision No. 73 of 2023 as amended by Ministerial Decision
   No. 131 of 2026 (Small Business Relief to tax periods ending on or before 31 December 2029);
   Article 18 of the law and the FTA's Free Zone Person bulletin (Qualifying Free Zone Person).
   Exposes window.UAECT.result() so the engine can be tested without a browser. */
(function (root) {
  'use strict';

  var RATE = 0.09;                 // standard corporate tax rate above the threshold
  var THRESHOLD = 375000;          // Cabinet Decision No. 116 of 2022
  var SBR_LIMIT = 3000000;         // Small Business Relief revenue threshold
  var SBR_LAST = '2029-12-31';     // tax periods ending on or before this date (MD 131/2026)
  var DE_MINIMIS_ABS = 5000000;    // lower of AED 5m ...
  var DE_MINIMIS_PCT = 0.05;       // ... or 5% of total revenue

  function num(v) {
    var n = parseFloat(v);
    return isFinite(n) && n > 0 ? n : 0;
  }

  function result(o) {
    o = o || {};
    var entity = o.entity === 'qfzp' ? 'qfzp' : 'standard';
    var revenue = num(o.revenue);
    var taxable = num(o.taxable);
    var periodEnd = o.periodEnd || '';
    var claimSBR = o.claimSBR !== false;

    var out = {
      entity: entity,
      revenue: revenue,
      taxable: taxable,
      sbrEligible: false,
      sbrClaimed: false,
      sbrExpired: false,
      bandAtZero: 0,
      amountAtNine: 0,
      tax: 0,
      qualifying: 0,
      nonQualifying: 0,
      qualifyingTax: 0,
      nonQualifyingTax: 0,
      deMinimisLimit: 0,
      deMinimisOk: true,
      qfzpLost: false,
      effectiveRate: 0
    };

    if (entity === 'standard') {
      out.sbrExpired = periodEnd !== '' && periodEnd > SBR_LAST;
      out.sbrEligible = revenue <= SBR_LIMIT && !out.sbrExpired;
      out.sbrClaimed = out.sbrEligible && claimSBR;

      if (out.sbrClaimed) {
        out.tax = 0;
        out.bandAtZero = 0;
        out.amountAtNine = 0;
      } else {
        out.bandAtZero = Math.min(taxable, THRESHOLD);
        out.amountAtNine = Math.max(0, taxable - THRESHOLD);
        out.tax = out.amountAtNine * RATE;
      }
    } else {
      var q = num(o.qualifying);
      var nq = num(o.nonQualifying);
      var nqRevenue = (o.nonQualifyingRevenue === '' || o.nonQualifyingRevenue === null ||
                       typeof o.nonQualifyingRevenue === 'undefined') ? nq : num(o.nonQualifyingRevenue);

      out.qualifying = q;
      out.nonQualifying = nq;
      out.deMinimisLimit = revenue > 0
        ? Math.min(DE_MINIMIS_ABS, DE_MINIMIS_PCT * revenue)
        : DE_MINIMIS_ABS;
      out.deMinimisOk = nqRevenue <= out.deMinimisLimit;

      if (out.deMinimisOk) {
        out.qualifyingTax = 0;                       // 0% on Qualifying Income
        out.nonQualifyingTax = nq * RATE;            // 9%, no AED 375,000 band
        out.tax = out.nonQualifyingTax;
      } else {
        // De minimis breached: the company ceases to be a QFZP from the start of the period
        // (and the four following), so the standard bands apply.
        out.qfzpLost = true;
        out.bandAtZero = Math.min(taxable, THRESHOLD);
        out.amountAtNine = Math.max(0, taxable - THRESHOLD);
        out.tax = out.amountAtNine * RATE;
      }
    }

    out.effectiveRate = taxable > 0 ? out.tax / taxable : 0;
    return out;
  }

  root.UAECT = {
    result: result,
    RATE: RATE,
    THRESHOLD: THRESHOLD,
    SBR_LIMIT: SBR_LIMIT,
    SBR_LAST: SBR_LAST,
    DE_MINIMIS_ABS: DE_MINIMIS_ABS,
    DE_MINIMIS_PCT: DE_MINIMIS_PCT
  };
})(typeof window !== 'undefined' ? window : this);
