/* World Pay Desk — take-home pay engine
 * Tax year: 2026 (calendar 2026; Australia FY 2026-27; UK 2026-27)
 * Every rate below is taken from the statute or the revenue authority's own published table.
 * Sources are repeated on each page and in SOURCES at the bottom of this file.
 *
 * Pure functions, no DOM. Runs in the browser as window.WPTax and in Node/QuickJS as a module.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) { module.exports = api; }
  else { root.WPTax = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var FX_DATE = '2026-12-08';
  /* Reference rates, USD base, Exchangerate-API (exchangerate-api.com) daily update of 2026-12-08. */
  var FX = { USD: 1, GBP: 0.76957, CAD: 1.423664, AUD: 1.518667, SGD: 1.292936, EUR: 0.920296, AED: 3.6725 };

  var SYMBOL = { USD: '$', GBP: '£', CAD: 'C$', AUD: 'A$', SGD: 'S$', EUR: '€', AED: 'AED ' };

  /* ---------- helpers ---------- */

  // brackets: [[upperBound, rate], ...] with the last upperBound = Infinity
  function taxFromBrackets(amount, brackets) {
    var tax = 0, prev = 0;
    for (var i = 0; i < brackets.length; i++) {
      var upper = brackets[i][0], rate = brackets[i][1];
      var slice = Math.min(amount, upper) - prev;
      if (slice > 0) { tax += slice * rate; }
      prev = upper;
      if (amount <= upper) { break; }
    }
    return tax;
  }

  function marginalFromBrackets(amount, brackets) {
    var prev = 0;
    for (var i = 0; i < brackets.length; i++) {
      if (amount <= brackets[i][0]) { return brackets[i][1]; }
      prev = brackets[i][0];
    }
    return brackets[brackets.length - 1][1];
  }

  function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }
  function round2(x) { return Math.round(x * 100) / 100; }

  /* ---------- United States ---------- */
  /* IRS Rev. Proc. 2025-32 (tax year 2026); FICA per IRS Pub. 15 (2026):
     Social Security 6.2% to $184,500, Medicare 1.45%, Additional Medicare 0.9% above $200,000 ($250,000 MFJ). */
  var US_BRACKETS = {
    single: [[12400, 0.10], [50400, 0.12], [105700, 0.22], [201775, 0.24], [256225, 0.32], [640600, 0.35], [Infinity, 0.37]],
    mfj: [[24800, 0.10], [100800, 0.12], [211400, 0.22], [403550, 0.24], [512450, 0.32], [768700, 0.35], [Infinity, 0.37]]
  };
  var US_STD = { single: 16100, mfj: 32200 };

  function computeUS(gross, opt) {
    var status = opt.usStatus === 'mfj' ? 'mfj' : 'single';
    var std = US_STD[status];
    var k401 = clamp(gross * (opt.us401k || 0) / 100, 0, gross);
    var taxable = Math.max(0, gross - k401 - std);
    var fed = taxFromBrackets(taxable, US_BRACKETS[status]);
    var ss = 0.062 * Math.min(gross, 184500);
    var medicare = 0.0145 * gross;
    var addlThr = status === 'mfj' ? 250000 : 200000;
    var addl = 0.009 * Math.max(0, gross - addlThr);
    var social = ss + medicare + addl;
    var employer = 0.062 * Math.min(gross, 184500) + 0.0145 * gross;
    var marginal = marginalFromBrackets(taxable, US_BRACKETS[status]) + 0.0145 +
      (gross > addlThr ? 0.009 : 0) + (gross < 184500 ? 0.062 : 0);
    return {
      incomeTax: fed,
      social: social,
      retirement: k401,
      employer: employer,
      employerLabel: 'Employer Social Security + Medicare',
      marginal: marginal,
      parts: [
        { key: 'fed', label: 'Federal income tax', amount: fed },
        { key: 'fica', label: 'Social Security + Medicare', amount: social },
        { key: 'k401', label: 'Your 401(k) contribution', amount: k401, soft: true }
      ],
      notes: [
        'Federal tax only. State income tax is not included: it ranges from 0% (Texas, Florida, Nevada, Washington…) to about 13.3% (California).',
        'Standard deduction of ' + money(std, 'USD') + (status === 'mfj' ? ' for a married couple filing jointly' : ' for a single filer') + ' is applied. No itemised deductions, credits or local taxes.',
        k401 > 0 ? 'The 401(k) contribution is pre-tax: it lowers federal income tax but not FICA. It is still your money, so it is shown apart from take-home pay.' : 'A pre-tax 401(k) contribution can be added above; it lowers federal income tax but not FICA.'
      ]
    };
  }

  /* ---------- United Kingdom ---------- */
  /* GOV.UK "Rates and thresholds for employers 2026 to 2027"; personal allowance £12,570 frozen to 2027/28,
     withdrawn £1 per £2 above £100,000 (gone at £125,140). Class 1 employee NI: 8% £12,570-£50,270, 2% above. */
  var UK_BANDS = { basic: 37700, higherTop: 125140 };

  function computeUK(gross, opt) {
    var scot = opt.ukRegion === 'scotland';
    var pa = Math.max(0, 12570 - Math.max(0, (gross - 100000) / 2));
    var taxable = Math.max(0, gross - pa);
    var tax;
    if (!scot) {
      var higherWidth = Math.max(0, 125140 - pa - 37700);
      tax = 0.20 * Math.min(taxable, 37700) +
            0.40 * clamp(taxable - 37700, 0, higherWidth) +
            0.45 * Math.max(0, taxable - 37700 - higherWidth);
    } else {
      /* Scottish rates 2026-27: 19% to 3,967; 20% to 16,956; 21% to 31,092; 42% to 62,430; 45% to 125,140; 48% above. */
      var bands = [[3967, 0.19], [16956, 0.20], [31092, 0.21], [62430, 0.42], [Math.max(62430, 125140 - pa), 0.45], [Infinity, 0.48]];
      tax = taxFromBrackets(taxable, bands);
    }
    var niUpper = 50270;
    var ni = 0.08 * clamp(gross - 12570, 0, niUpper - 12570) + 0.02 * Math.max(0, gross - niUpper);
    /* Employer NI 2026-27: 15% above the £5,000 secondary threshold. */
    var employer = 0.15 * Math.max(0, gross - 5000);
    var marginal = (scot
      ? marginalFromBrackets(taxable, [[3967, 0.19], [16956, 0.20], [31092, 0.21], [62430, 0.42], [Math.max(62430, 125140 - pa), 0.45], [Infinity, 0.48]])
      : marginalFromBrackets(taxable, [[37700, 0.20], [37700 + Math.max(0, 125140 - pa - 37700), 0.40], [Infinity, 0.45]]))
      + (gross > niUpper ? 0.02 : 0.08);
    if (gross > 100000 && gross < 125140) { marginal += 0.20; } // personal allowance withdrawal
    return {
      incomeTax: tax,
      social: ni,
      retirement: 0,
      employer: employer,
      employerLabel: 'Employer National Insurance',
      marginal: marginal,
      parts: [
        { key: 'it', label: 'Income tax' + (scot ? ' (Scottish rates)' : ''), amount: tax },
        { key: 'ni', label: 'National Insurance (Class 1)', amount: ni }
      ],
      notes: [
        'Personal allowance £12,570 is withdrawn by £1 for every £2 earned above £100,000, which is why the effective rate is 60% between £100,000 and £125,140.',
        'Employee National Insurance is 8% between £12,570 and £50,270, then 2% on everything above.',
        'Pension contributions, student loan repayments and the marriage allowance are not modelled.',
        scot ? 'Scottish income tax bands applied; National Insurance is UK-wide.' : 'English/Welsh/Northern Irish bands. Scotland has its own five-band scale — switch region above to compare.'
      ]
    };
  }

  /* ---------- Canada (Ontario) ---------- */
  /* CRA 2026 federal rates and Ontario 2026 rates; CPP 5.95% on $3,500-$74,600 plus CPP2 4% to $85,000;
     EI 1.63% to $68,900. Credits at the lowest rate (14% federal, 5.05% Ontario) on the basic personal amount. */
  var CA_FED = [[58523, 0.14], [117045, 0.205], [181440, 0.26], [258482, 0.29], [Infinity, 0.33]];
  var CA_ON = [[53891, 0.0505], [107785, 0.0915], [150000, 0.1116], [220000, 0.1216], [Infinity, 0.1316]];

  function ontarioHealthPremium(t) {
    if (t <= 20000) { return 0; }
    if (t <= 36000) { return Math.min(300, 0.06 * (t - 20000)); }
    if (t <= 48000) { return Math.min(450, 300 + 0.06 * (t - 36000)); }
    if (t <= 72000) { return Math.min(600, 450 + 0.25 * (t - 48000)); }
    if (t <= 200000) { return Math.min(750, 600 + 0.25 * (t - 72000)); }
    return Math.min(900, 750 + 0.25 * (t - 200000));
  }

  function computeCA(gross, opt) {
    var cpp = 0.0595 * clamp(gross - 3500, 0, 74600 - 3500) + 0.04 * clamp(gross - 74600, 0, 85000 - 74600);
    var ei = 0.0163 * Math.min(gross, 68900);
    var bpa = 16452 - clamp((gross - 181440) / (258482 - 181440), 0, 1) * (16452 - 14829);
    var fedBefore = taxFromBrackets(gross, CA_FED);
    var fedCredits = 0.14 * (bpa + cpp + ei);
    var fed = Math.max(0, fedBefore - fedCredits);
    var onBefore = taxFromBrackets(gross, CA_ON);
    var onCredit = 0.0505 * 12989;
    var on = Math.max(0, onBefore - onCredit);
    var surtax = 0.20 * Math.max(0, on - 5818) + 0.36 * Math.max(0, on - 7446);
    var health = ontarioHealthPremium(gross);
    var provincial = on + surtax + health;
    var employer = 0.0595 * clamp(gross - 3500, 0, 74600 - 3500) + 0.04 * clamp(gross - 74600, 0, 85000 - 74600) + 0.02282 * Math.min(gross, 68900);
    return {
      incomeTax: fed + provincial,
      social: cpp + ei,
      retirement: 0,
      employer: employer,
      employerLabel: 'Employer CPP + EI share',
      marginal: marginalFromBrackets(gross, CA_FED) + marginalFromBrackets(gross, CA_ON) + (gross > 7446 ? 0 : 0) + 0.0595 + 0.0163,
      parts: [
        { key: 'fed', label: 'Federal income tax', amount: fed },
        { key: 'on', label: 'Ontario income tax', amount: on },
        { key: 'surtax', label: 'Ontario surtax', amount: surtax },
        { key: 'health', label: 'Ontario Health Premium', amount: health },
        { key: 'cpp', label: 'CPP + CPP2 contributions', amount: cpp },
        { key: 'ei', label: 'Employment Insurance', amount: ei }
      ],
      notes: [
        'Ontario resident, employment income only. Other provinces differ: Alberta has no sales-tax-funded health premium but a different rate scale, Quebec adds QPP and QPIP.',
        'CPP is 5.95% of earnings between $3,500 and $74,600, plus CPP2 at 4% between $74,600 and $85,000. EI is 1.63% up to $68,900.',
        'Tax credits for the basic personal amount, CPP and EI are applied at the lowest rate. The Ontario low-income tax reduction is not modelled, so estimates under roughly $25,000 are a little high.'
      ]
    };
  }

  /* ---------- Australia ---------- */
  /* ATO resident rates 2026-27; Medicare levy 2% with low-income reduction; LITO unchanged. */
  var AU_BRACKETS = [[18200, 0], [45000, 0.15], [135000, 0.30], [190000, 0.37], [Infinity, 0.45]];

  function lito(income) {
    if (income <= 37500) { return 700; }
    if (income <= 45000) { return 700 - 0.05 * (income - 37500); }
    if (income <= 66667) { return 325 - 0.015 * (income - 45000); }
    return 0;
  }

  function medicareLevy(income) {
    if (income <= 28011) { return 0; }
    if (income < 35013) { return 0.10 * (income - 28011); }
    return 0.02 * income;
  }

  function computeAU(gross, opt) {
    var tax = taxFromBrackets(gross, AU_BRACKETS);
    var offset = Math.min(lito(gross), tax);
    var incomeTax = Math.max(0, tax - offset);
    var levy = medicareLevy(gross);
    var superRate = 0.12;
    return {
      incomeTax: incomeTax,
      social: levy,
      socialLabel: 'Medicare levy',
      retirement: 0,
      employer: gross * superRate,
      employerLabel: 'Employer superannuation (12%)',
      marginal: marginalFromBrackets(gross, AU_BRACKETS) + 0.02,
      parts: [
        { key: 'tax', label: 'Income tax (after LITO)', amount: incomeTax },
        { key: 'medicare', label: 'Medicare levy (2%)', amount: levy }
      ],
      notes: [
        'Superannuation is paid by the employer on top and is not part of take-home pay: 12% of ordinary time earnings from 1 July 2025, shown here as a separate employer cost.',
        'The low income tax offset (up to $700) is applied. The Medicare levy is reduced or nil below $35,013 of income.',
        'No HELP/HECS student loan repayment, private health insurance rebate or Medicare levy surcharge is included.'
      ]
    };
  }

  /* ---------- Singapore ---------- */
  /* IRAS resident rates from YA 2024 (unchanged for YA 2026); CPF 20% employee share (55 and below),
     ordinary wage ceiling $8,000/month from 1 Jan 2026, annual wage ceiling $102,000. */
  var SG_BRACKETS = [[20000, 0], [30000, 0.02], [40000, 0.035], [80000, 0.07], [120000, 0.115], [160000, 0.15],
    [200000, 0.18], [240000, 0.19], [280000, 0.195], [320000, 0.20], [500000, 0.22], [1000000, 0.23], [Infinity, 0.24]];

  function computeSG(gross, opt) {
    var foreigner = opt.sgStatus === 'foreigner';
    var cpf = foreigner ? 0 : 0.20 * Math.min(gross, 96000);
    var employerCpf = foreigner ? 0 : 0.17 * Math.min(gross, 96000);
    var tax = taxFromBrackets(gross, SG_BRACKETS);
    return {
      incomeTax: tax,
      social: cpf,
      socialLabel: 'CPF (employee 20%)',
      retirement: 0,
      employer: employerCpf,
      employerLabel: 'Employer CPF (17%)',
      marginal: marginalFromBrackets(gross, SG_BRACKETS),
      parts: [
        { key: 'tax', label: 'Income tax', amount: tax },
        { key: 'cpf', label: foreigner ? 'CPF (not applicable)' : 'CPF employee contribution (20%)', amount: cpf }
      ],
      notes: [
        foreigner ? 'Foreign employees on an Employment Pass pay no CPF; the take-home figure is salary minus income tax only.' : 'CPF applies to Singapore citizens and PRs: 20% of ordinary wages up to $8,000 a month (a $96,000 annual wage ceiling for salary), which goes into your own CPF accounts, not to the government.',
        'Singapore taxes the calendar year before the year of assessment: this uses YA 2026 resident rates, which are also the rates applied to 2026 income.',
        'Personal reliefs are not modelled (earned income relief, spouse and child relief can reduce the tax further).'
      ]
    };
  }

  /* ---------- Germany ---------- */
  /* §32a EStG tariff 2026; social insurance 2026: pension 18.6%, unemployment 2.6%,
     health 14.6% + average additional contribution 2.9%, care 3.6% (+0.6 childless).
     Ceilings: health/care €69,750, pension/unemployment €101,400. */
  function germanTariff(zve) {
    var x = Math.floor(zve);
    if (x <= 12348) { return 0; }
    if (x <= 17799) {
      var y = (x - 12348) / 10000;
      return Math.floor((914.51 * y + 1400) * y);
    }
    if (x <= 69878) {
      var z = (x - 17799) / 10000;
      return Math.floor((173.10 * z + 2397) * z + 1034.87);
    }
    if (x <= 277825) { return Math.floor(0.42 * x - 11135.63); }
    return Math.floor(0.45 * x - 19470.38);
  }

  function computeDE(gross, opt) {
    var childless = opt.deChildren !== 'yes';
    var healthCeil = 69750, pensionCeil = 101400;
    var pension = 0.093 * Math.min(gross, pensionCeil);
    var unemp = 0.013 * Math.min(gross, pensionCeil);
    var health = (0.073 + 0.0145) * Math.min(gross, healthCeil);
    var care = (0.018 + (childless ? 0.006 : 0)) * Math.min(gross, healthCeil);
    var social = pension + unemp + health + care;
    /* Taxable income: employee lump sums (Werbungskosten €1,230, Sonderausgaben €36) and deductible social contributions. */
    var zve = Math.max(0, gross - social - 1230 - 36);
    var tax = germanTariff(zve);
    var soli = Math.min(0.055 * tax, 0.119 * Math.max(0, tax - 20350));
    var employer = 0.093 * Math.min(gross, pensionCeil) + 0.013 * Math.min(gross, pensionCeil) +
      (0.073 + 0.0145) * Math.min(gross, healthCeil) + 0.018 * Math.min(gross, healthCeil);
    return {
      incomeTax: tax + soli,
      social: social,
      retirement: 0,
      employer: employer,
      employerLabel: 'Employer social insurance share',
      marginal: (germanTariff(zve + 100) - germanTariff(zve)) / 100 + (gross < healthCeil ? 0.185 : 0) + (gross < pensionCeil ? 0.106 : 0),
      parts: [
        { key: 'est', label: 'Income tax (§32a tariff)', amount: tax },
        { key: 'soli', label: 'Solidarity surcharge', amount: soli },
        { key: 'rv', label: 'Pension insurance (9.3%)', amount: pension },
        { key: 'av', label: 'Unemployment insurance (1.3%)', amount: unemp },
        { key: 'kv', label: 'Health insurance (8.75% incl. average top-up)', amount: health },
        { key: 'pv', label: 'Long-term care insurance (2.4%)', amount: care }
      ],
      notes: [
        'Income tax follows the 2026 §32a tariff on taxable income after deductible social contributions and the employee lump sums (€1,230 + €36).',
        'Health insurance uses the average additional contribution of 2.9%; your actual fund sets its own rate, and the employee/employer split is 7.3% + half of the top-up.',
        'Care insurance is 2.4% for a childless employee aged 23 or over; with children it is 1.8% and lower for larger families. Church tax (8-9%) is not included.',
        'The solidarity surcharge only bites above about €20,350 of income tax and is phased in.'
      ]
    };
  }

  /* ---------- United Arab Emirates ---------- */
  function computeAE(gross, opt) {
    /* No personal income tax. Expatriate employees have no social insurance; UAE nationals pay 5% GPSSA (employee share). */
    var national = opt.aeStatus === 'national';
    var gpssa = national ? 0.05 * Math.min(gross, 600000) : 0;
    var gratuity = gross * 21 / 365; /* one month's accrual at 21 days per year of service */
    return {
      incomeTax: 0,
      social: gpssa,
      socialLabel: 'GPSSA (UAE nationals)',
      retirement: 0,
      employer: gratuity + (national ? 0.125 * Math.min(gross, 600000) : 0),
      employerLabel: national ? 'Gratuity accrual + employer GPSSA' : 'Annual end-of-service gratuity accrual',
      marginal: 0,
      parts: [
        { key: 'tax', label: 'Income tax', amount: 0 },
        { key: 'gpssa', label: 'GPSSA contribution (5%)', amount: gpssa }
      ],
      notes: [
        'There is no personal income tax in the UAE. What an expatriate keeps is the salary, less any GPSSA contribution (UAE nationals only, 5% of the first AED 600,000).',
        'Employers must accrue end-of-service gratuity: 21 days of basic pay for each of the first five years and 30 days after that. The figure shown is 21 days of full salary for one year and is deferred money, not cash in hand.',
        'The 9% corporate tax applies to business profits, not salaries. Free-zone and DIFC/ADGM arrangements can differ.'
      ]
    };
  }

  /* ---------- registry ---------- */
  var COUNTRIES = [
    { code: 'US', name: 'United States', flag: '🇺🇸', currency: 'USD', geo: 'Federal', calc: computeUS,
      source: 'IRS Rev. Proc. 2025-32; IRS Publication 15 (2026)',
      sourceUrl: 'https://www.irs.gov/newsroom/working-families-tax-cuts-individuals-and-workers' },
    { code: 'GB', name: 'United Kingdom', flag: '🇬🇧', currency: 'GBP', geo: 'England, Wales & NI', calc: computeUK,
      source: 'GOV.UK rates and thresholds 2026 to 2027',
      sourceUrl: 'https://www.gov.uk/guidance/rates-and-thresholds-for-employers-2026-to-2027' },
    { code: 'CA', name: 'Canada', flag: '🇨🇦', currency: 'CAD', geo: 'Ontario', calc: computeCA,
      source: 'CRA 2026 rates; Ontario 2026 rates (T4032-ON)',
      sourceUrl: 'https://www.canada.ca/en/revenue-agency/services/tax/individuals/tax-rates-brackets/current-year.html' },
    { code: 'AU', name: 'Australia', flag: '🇦🇺', currency: 'AUD', geo: 'Resident', calc: computeAU,
      source: 'ATO resident tax rates 2026-27; Medicare levy',
      sourceUrl: 'https://www.ato.gov.au/tax-rates-and-codes/tax-rates-australian-residents' },
    { code: 'SG', name: 'Singapore', flag: '🇸🇬', currency: 'SGD', geo: 'Resident', calc: computeSG,
      source: 'IRAS resident rates YA 2026; CPF Board rates from 1 Jan 2026',
      sourceUrl: 'https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-residency-and-tax-rates/individual-income-tax-rates' },
    { code: 'DE', name: 'Germany', flag: '🇩🇪', currency: 'EUR', geo: 'Single, no children', calc: computeDE,
      source: '§32a EStG 2026; SVBezGrV 2026',
      sourceUrl: 'https://www.gesetze-im-internet.de/svbezgrv_2026/BJNR1160A0025.html' },
    { code: 'AE', name: 'United Arab Emirates', flag: '🇦🇪', currency: 'AED', geo: 'Expatriate employee', calc: computeAE,
      source: 'UAE Ministry of Human Resources; Federal Decree-Law No. 33 of 2021',
      sourceUrl: 'https://www.mohre.gov.ae/' }
  ];

  var BY_CODE = {};
  COUNTRIES.forEach(function (c) { BY_CODE[c.code] = c; });

  function compute(code, gross, opt) {
    var def = BY_CODE[code];
    if (!def) { throw new Error('Unknown country: ' + code); }
    return def.calc(Math.max(0, gross), opt || {});
  }

  /* full result with net, effective rate and a numeric marginal rate */
  function result(code, gross, opt) {
    var def = BY_CODE[code];
    var r = def.calc(Math.max(0, gross), opt || {});
    var retirement = r.retirement || 0;
    var net = gross - r.incomeTax - r.social - retirement;
    var step = gross * 0.01 > 100 ? gross * 0.01 : 100;
    var a = def.calc(Math.max(0, gross), opt || {});
    var b = def.calc(gross + step, opt || {});
    var burdenA = a.incomeTax + a.social + (a.retirement || 0);
    var burdenB = b.incomeTax + b.social + (b.retirement || 0);
    var marginal = (burdenB - burdenA) / step;
    return {
      code: code,
      name: def.name,
      flag: def.flag,
      currency: def.currency,
      geo: def.geo,
      gross: gross,
      incomeTax: r.incomeTax,
      social: r.social,
      socialLabel: r.socialLabel || 'Social contributions',
      retirement: retirement,
      net: net,
      totalTax: r.incomeTax + r.social,
      effectiveRate: gross > 0 ? (r.incomeTax + r.social) / gross : 0,
      takeHomeRate: gross > 0 ? net / gross : 0,
      marginalRate: marginal,
      employer: r.employer || 0,
      employerLabel: r.employerLabel || 'Employer contributions',
      employerCost: gross + (r.employer || 0),
      parts: r.parts || [],
      notes: r.notes || [],
      source: def.source,
      sourceUrl: def.sourceUrl
    };
  }

  function money(amount, currency, decimals) {
    var d = decimals === undefined ? 0 : decimals;
    var symbol = SYMBOL[currency] || '';
    var n = Number(amount || 0).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
    return symbol + n;
  }

  /* Convert between currencies through USD reference rates. */
  function convert(amount, from, to) {
    if (!FX[from] || !FX[to]) { throw new Error('Unknown currency'); }
    return amount / FX[from] * FX[to];
  }

  return {
    FX: FX,
    FX_DATE: FX_DATE,
    SYMBOL: SYMBOL,
    COUNTRIES: COUNTRIES,
    compute: compute,
    result: result,
    convert: convert,
    money: money,
    taxFromBrackets: taxFromBrackets,
    germanTariff: germanTariff,
    ontarioHealthPremium: ontarioHealthPremium,
    lito: lito,
    medicareLevy: medicareLevy,
    round2: round2
  };
});
