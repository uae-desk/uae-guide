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
    ['거주허가 및 행정 (GDRFA)', 2440],
    ['건강검진', 700],
    ['에미리트 ID (10년 유효)', 1153]
  ];
  var FEE_PROPERTY = [
    ['거주허가 확인 (10년)', 2856.75],
    ['건강검진', 700],
    ['에미리트 ID (10년 유효)', 1153],
    ['두바이 토지국 서비스 수수료', 4020],
    ['행정 수수료', 1155]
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
    row(cs, contractOk, '<strong>유효한 UAE 근로계약과 취업허가.</strong> ' +
      (contractOk ? 'Confirmed.' : '필수입니다. 유효한 계약이 없으면 이 경로를 쓸 수 없고, 투자자 경로가 맞을 수 있습니다.'));

    var levelText = d.level === '12' ? '요건인 1·2수준에 해당합니다.'
      : d.level === '3' ? '직종이 3수준 이하라 월급과 관계없이 이 요건을 채우지 못합니다.'
      : '잘 모르겠다면 MOHRE 취업허가에 적힌 직종을 확인하세요. 1·2수준이어야 합니다.';
    if (d.level === '3') { hardFails++; }
    if (d.level === 'unsure') { soft++; }
    row(cs, d.level === '12' ? true : d.level === '3' ? false : null, '<strong>MOHRE 직종 1·2수준.</strong> ' + levelText);

    var degreeOk = d.degree === 'bachelor';
    if (!degreeOk) { hardFails++; }
    row(cs, degreeOk, '<strong>학사 이상, 인증 완료.</strong> ' +
      (degreeOk ? '확인됨 — 해외 학위는 UAE 교육부의 학위 인정 확인서도 필요합니다.'
        : '디플로마나 고등학교 졸업증으로는 이 경로를 쓸 수 없습니다. 학사 이상이 필요합니다.'));

    var salaryOk = d.salary >= SALARY_FLOOR;
    if (!salaryOk) { hardFails++; }
    row(cs, salaryOk, '<strong>월 기본급 AED 30,000 이상.</strong> ' +
      (salaryOk ? '기본급이 ' + aed(d.salary) + '.'
        : '기본급이 ' + aed(d.salary) + '으로 ' + aed(SALARY_FLOOR - d.salary) + ' 모자랍니다. 수당 ' + aed(d.allowances) + '으로는 보통 메울 수 없습니다. 2025년 1월 이후 심사는 기본급 기준입니다.'));

    var licenceOk = d.licence !== 'missing';
    if (!licenceOk) { hardFails++; }
    row(cs, licenceOk, '<strong>직업상 필요한 자격면허.</strong> ' +
      (d.licence === 'none' ? '해당 직무는 면허가 필요 없습니다.' : d.licence === 'have' ? '유효한 면허를 보유했습니다.' : '신청 전에 해당 UAE 당국에서 면허를 취득하세요.'));

    row(cs, d.tenure === '2' ? true : null, '<strong>서류.</strong> AED 30,000 급여 입금이 보이는 6개월치 은행 거래내역, 급여증명서, 요구 시 사용자의 재직 확인서.');

    var skillsEligible = hardFails === 0;
    if (skillsEligible && soft === 0) {
      verdict($('v-skill'), 'ok', '공표된 10년 숙련 전문직 경로의 모든 요건을 충족하는 것으로 보입니다.');
    } else if (skillsEligible) {
      verdict($('v-skill'), 'warn', '월급·학위·계약이 요건에 맞습니다. 신청 전에 MOHRE 직종 수준을 확인하세요.');
    } else {
      verdict($('v-skill'), 'no', hardFails + ' condition' + (hardFails > 1 ? 's' : '') + ' 숙련 전문직 경로 요건 미충족 — 빨갛게 표시된 항목을 보세요.');
    }

    /* ---------- property route ---------- */
    var propOk = d.property >= PROPERTY_FLOOR;
    row(cp, propOk, '<strong>UAE 부동산 AED 2,000,000 이상.</strong> ' +
      (propOk ? '보유 가액이 ' + aed(d.property) + '.'
        : d.property > 0
          ? '보유 가액이 ' + aed(d.property) + ', ' + aed(PROPERTY_FLOOR - d.property) + ' 기준에 미달합니다. 여러 채를 합산할 수 있습니다.'
          : '부동산이 입력되지 않았습니다. 이 경로는 UAE 부동산 AED 200만 이상이 필요합니다.'));
    row(cp, propOk ? null : (d.property > 0 ? false : null), '<strong>본인 명의 소유.</strong> 두바이에서 공동 소유 지분은 그 자체로 AED 200만이어야 하고, 현지 은행 대출이면 AED 200만 이상을 납부했을 때 주택담보도 인정됩니다.');
    row(cp, null, '<strong>분양권·담보 부동산.</strong> 승인된 현지 개발사의 분양권도 인정됩니다. 담보 부동산에는 10년간 저당권이 설정되고, 신청은 UAE 안에서 합니다.');
    row(cp, null, '<strong>의료보험.</strong> 10년 내내 본인과 가족 각각에게 필요합니다.');

    if (propOk) {
      verdict($('v-prop'), 'ok', '보유 부동산이 10년 투자자 경로의 AED 200만 기준을 충족합니다.');
    } else {
      verdict($('v-prop'), 'no', d.property > 0
        ? 'AED 200만 기준에 ' + aed(PROPERTY_FLOOR - d.property) + '.'
        : '자격을 갖춘 부동산이 없습니다.');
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
      addRow(dep + ' dependent' + (dep > 1 ? 's' : '') + ' (10년 허가)', aed(depCost), aed(depCost));
      addRow('가족 초청 파일 개설', aed(fileCost), aed(fileCost));
    }

    var totalS = baseS + depCost + fileCost;
    var totalP = baseP + depCost + fileCost;

    var trF = document.createElement('tr');
    trF.innerHTML = '<td><strong>합계, 주신청자' + (dep > 0 ? ' 및 가족' : '') + '</strong></td>' +
      '<td class="num"><strong>' + aed(totalS) + '</strong></td>' +
      '<td class="num"><strong>' + aed(totalP) + '</strong></td>';
    foot.appendChild(trF);

    var note;
    if (skillsEligible && !propOk) {
      note = '숙련 전문직 경로의 예상 정부 수수료는 <strong>' + aed(totalS) + '</strong>' +
        (dep > 0 ? ' 포함 ' + dep + ' dependent' + (dep > 1 ? 's' : '') : '') +
        '입니다. 의료보험과 학위 인증은 별도입니다.';
    } else if (!skillsEligible && propOk) {
      note = '부동산 경로의 예상 정부 수수료는 <strong>' + aed(totalP) + '</strong>' +
        (dep > 0 ? ' 포함 ' + dep + ' dependent' + (dep > 1 ? 's' : '') : '') +
        '입니다. AED 200만 부동산 자체는 수수료가 아니며, DLD 수수료 AED 4,020 때문에 이 경로가 급여 경로보다 비쌉니다.';
    } else if (skillsEligible && propOk) {
      note = '두 경로를 모두 충족합니다. 정부 수수료는 숙련 전문직 경로가 <strong>' + aed(totalP - totalS) +
        '</strong> 더 쌉니다. 부동산 경로는 AED 30,000 월급을 유지해야 하는 부담이 없습니다.';
    } else {
      note = '현재로는 두 경로 모두 해당하지 않아 수수료는 참고값입니다. 투자자 경로(AED 200만 정기예금 또는 회사 지분), 창업자, 우수 학생, 특수 인재 경로도 ICP와 확인해 볼 만합니다.';
    }
    var nEl = $('fee-note');
    nEl.className = 'verdict ' + (skillsEligible || propOk ? 'ok' : 'warn');
    nEl.innerHTML = note;
  }

  form.addEventListener('input', render);
  form.addEventListener('change', render);
  render();
})();
