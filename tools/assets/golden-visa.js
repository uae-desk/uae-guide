/* UAE Tools Desk — Golden Visa eligibility and fee checker
   Conditions: ICP Golden Residency guidance; GDRFA Dubai and Dubai Land Department service pages.
   Fees: GDRFA Dubai golden residence schedule (skills route) and DLD Golden Visa investor service. */
(function () {
  'use strict';

  var form = document.getElementById('gv-form');
  if (!form) { return; }

  var $ = function (id) { return document.getElementById(id); };
  var money = new Intl.NumberFormat('en-AE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  var whole = new Intl.NumberFormat('en-AE', { maximumFractionDigits: 0 });
  function aed(n) { return 'AED ' + money.format(n); }

  var SALARY_FLOOR = 30000;
  var PROPERTY_FLOOR = 2000000;

  // Published fee lines
  var FEE_SKILLS = [
    ['Residence permit and administration (GDRFA)', 2440],
    ['Medical fitness test', 700],
    ['Emirates ID, 10-year validity', 1153]
  ];
  var FEE_PROPERTY = [
    ['Residence permit confirmation, 10 years', 2856.75],
    ['Medical fitness test', 700],
    ['Emirates ID, 10-year validity', 1153],
    ['Dubai Land Department service fee', 4020],
    ['Administrative fees', 1155]
  ];
  var DEPENDANT_FEE = 5774.50;   // DLD: family residence permit, 10 years
  var FAMILY_FILE_FEE = 318.75;  // DLD: family sponsorship file opening
  var PER_HEAD_EXTRA = 100;      // DLD: added per sponsored person

  function sum(rows) { return rows.reduce(function (t, r) { return t + r[1]; }, 0); }

  function row(ul, ok, text) {
    var li = document.createElement('li');
    var mark = document.createElement('span');
    mark.className = 'mark ' + (ok === true ? 'ok' : ok === false ? 'no' : 'na');
    mark.textContent = ok === true ? '✓' : ok === false ? '!' : '?';
    var body = document.createElement('span');
    body.innerHTML = text;
    li.appendChild(mark); li.appendChild(body);
    ul.appendChild(li);
  }

  function verdict(el, kind, text) {
    el.className = 'verdict ' + kind;
    el.innerHTML = text;
  }

  function readForm() {
    return {
      salary: parseFloat($('salary').value) || 0,
      allowances: parseFloat($('allowances').value) || 0,
      contract: (form.querySelector('input[name="contract"]:checked') || {}).value || 'no',
      degree: $('degree').value,
      level: $('level').value,
      licence: $('licence').value,
      tenure: $('tenure').value,
      property: parseFloat($('property').value) || 0,
      dependants: parseInt($('dependants').value, 10) || 0
    };
  }

  function render() {
    var d = readForm();
    var cs = $('c-skill'), cp = $('c-prop');
    cs.innerHTML = ''; cp.innerHTML = '';

    /* ---------- skills route ---------- */
    var hardFails = 0, soft = 0;

    var contractOk = d.contract === 'yes';
    if (!contractOk) { hardFails++; }
    row(cs, contractOk, '<strong>Valid UAE employment contract and work permit.</strong> ' +
      (contractOk ? 'Confirmed.' : 'Required. Without a valid contract this route is not available — an investor route may fit instead.'));

    var levelText = d.level === '12' ? 'Level 1 or 2 as required.'
      : d.level === '3' ? 'Your occupation is at level 3 or below, which does not meet the condition regardless of salary.'
      : 'Not sure — check the occupation printed on your MOHRE work permit; it must be level 1 or 2.';
    if (d.level === '3') { hardFails++; }
    if (d.level === 'unsure') { soft++; }
    row(cs, d.level === '12' ? true : d.level === '3' ? false : null, '<strong>MOHRE occupation level 1 or 2.</strong> ' + levelText);

    var degreeOk = d.degree === 'bachelor';
    if (!degreeOk) { hardFails++; }
    row(cs, degreeOk, '<strong>Bachelor\'s degree or equivalent, attested.</strong> ' +
      (degreeOk ? 'Confirmed — a foreign degree also needs a recognition report from the UAE Ministry of Education.'
        : 'A diploma or school certificate does not meet this route; a bachelor\'s degree or higher is required.'));

    var salaryOk = d.salary >= SALARY_FLOOR;
    if (!salaryOk) { hardFails++; }
    row(cs, salaryOk, '<strong>Basic salary of at least AED 30,000 a month.</strong> ' +
      (salaryOk ? 'Your basic is ' + aed(d.salary) + '.'
        : 'Your basic is ' + aed(d.salary) + ', which is ' + aed(SALARY_FLOOR - d.salary) + ' short. Allowances of ' + aed(d.allowances) + ' generally do not close the gap: since January 2025 the file is assessed on basic pay.'));

    var licenceOk = d.licence !== 'missing';
    if (!licenceOk) { hardFails++; }
    row(cs, licenceOk, '<strong>Practising licence where the profession requires one.</strong> ' +
      (d.licence === 'none' ? 'Not applicable to your role.' : d.licence === 'have' ? 'Valid licence held.' : 'Obtain the licence from the relevant UAE authority before filing.'));

    row(cs, d.tenure === '2' ? true : null, '<strong>Documents.</strong> Six months of bank statements showing the AED 30,000 credits, plus a salary certificate and, where asked, a no-objection letter from the employer.');

    var skillsEligible = hardFails === 0;
    if (skillsEligible && soft === 0) {
      verdict($('v-skill'), 'ok', 'You appear to meet every published condition for the 10-year skilled-professional route.');
    } else if (skillsEligible) {
      verdict($('v-skill'), 'warn', 'Your salary, degree and contract line up. Confirm your MOHRE occupation level before filing.');
    } else {
      verdict($('v-skill'), 'no', hardFails + ' condition' + (hardFails > 1 ? 's' : '') + ' not met on the skilled-professional route — see the points marked in red.');
    }

    /* ---------- property route ---------- */
    var propOk = d.property >= PROPERTY_FLOOR;
    row(cp, propOk, '<strong>UAE property worth AED 2,000,000 or more.</strong> ' +
      (propOk ? 'Your holding is ' + aed(d.property) + '.'
        : d.property > 0
          ? 'Your holding is ' + aed(d.property) + ', ' + aed(PROPERTY_FLOOR - d.property) + ' below the threshold. Several properties can be combined.'
          : 'No property entered. The route needs AED 2 million or more in UAE real estate.'));
    row(cp, propOk ? null : (d.property > 0 ? false : null), '<strong>Ownership in your own name.</strong> In Dubai a jointly owned share must itself be worth AED 2 million; a mortgage is accepted when the loan is from a local bank and at least AED 2 million has been paid.');
    row(cp, null, '<strong>Off-plan and mortgaged property.</strong> Off-plan units from an approved local developer count. A lien is registered on mortgaged property for the ten years, and you apply from inside the UAE.');
    row(cp, null, '<strong>Health insurance.</strong> Required for you and each family member throughout the ten years.');

    if (propOk) {
      verdict($('v-prop'), 'ok', 'Your property meets the AED 2 million threshold for the 10-year investor route.');
    } else {
      verdict($('v-prop'), 'no', d.property > 0
        ? 'Below the AED 2 million threshold by ' + aed(PROPERTY_FLOOR - d.property) + '.'
        : 'No qualifying property recorded.');
    }

    /* ---------- fees ---------- */
    var body = $('fee-body'), foot = $('fee-foot');
    body.innerHTML = ''; foot.innerHTML = '';

    function addRow(label, a, b) {
      var tr = document.createElement('tr');
      var td1 = document.createElement('td'); td1.textContent = label;
      var td2 = document.createElement('td'); td2.className = 'num'; td2.textContent = a;
      var td3 = document.createElement('td'); td3.className = 'num'; td3.textContent = b;
      tr.appendChild(td1); tr.appendChild(td2); tr.appendChild(td3);
      body.appendChild(tr);
    }

    // interleave the two schedules
    var maxLen = Math.max(FEE_SKILLS.length, FEE_PROPERTY.length);
    for (var i = 0; i < maxLen; i++) {
      addRow(
        (FEE_SKILLS[i] ? FEE_SKILLS[i][0] : FEE_PROPERTY[i][0]),
        FEE_SKILLS[i] ? aed(FEE_SKILLS[i][1]) : '—',
        FEE_PROPERTY[i] ? aed(FEE_PROPERTY[i][1]) : '—'
      );
    }

    var baseS = sum(FEE_SKILLS), baseP = sum(FEE_PROPERTY);
    var dep = d.dependants;
    var depCost = dep * (DEPENDANT_FEE + PER_HEAD_EXTRA);
    var fileCost = dep > 0 ? FAMILY_FILE_FEE : 0;

    if (dep > 0) {
      addRow(dep + ' dependent' + (dep > 1 ? 's' : '') + ' (10-year permits)', aed(depCost), aed(depCost));
      addRow('Family sponsorship file opening', aed(fileCost), aed(fileCost));
    }

    var totalS = baseS + depCost + fileCost;
    var totalP = baseP + depCost + fileCost;

    var trF = document.createElement('tr');
    trF.innerHTML = '<td><strong>Total, main applicant' + (dep > 0 ? ' and family' : '') + '</strong></td>' +
      '<td class="num"><strong>' + aed(totalS) + '</strong></td>' +
      '<td class="num"><strong>' + aed(totalP) + '</strong></td>';
    foot.appendChild(trF);

    var note;
    if (skillsEligible && !propOk) {
      note = 'On the skills route your estimated government fees are <strong>' + aed(totalS) + '</strong>' +
        (dep > 0 ? ' including ' + dep + ' dependent' + (dep > 1 ? 's' : '') : '') +
        '. Health insurance and degree attestation are extra.';
    } else if (!skillsEligible && propOk) {
      note = 'On the property route your estimated government fees are <strong>' + aed(totalP) + '</strong>' +
        (dep > 0 ? ' including ' + dep + ' dependent' + (dep > 1 ? 's' : '') : '') +
        '. The AED 2 million property itself is not a fee, and the DLD fee of AED 4,020 is what makes this route dearer than the salary route.';
    } else if (skillsEligible && propOk) {
      note = 'You meet both routes. The skills route is cheaper by <strong>' + aed(totalP - totalS) +
        '</strong> in government fees; the property route does not depend on keeping an AED 30,000 salary.';
    } else {
      note = 'You do not currently meet either route, so these fees are for reference. Investor routes (AED 2 million fixed deposit or company ownership), entrepreneurs, outstanding students and specialised talent are alternatives worth checking with ICP.';
    }
    var nEl = $('fee-note');
    nEl.className = 'verdict ' + (skillsEligible || propOk ? 'ok' : 'warn');
    nEl.innerHTML = note;
  }

  form.addEventListener('input', render);
  form.addEventListener('change', render);
  render();
})();
