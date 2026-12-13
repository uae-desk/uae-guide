
(function(){
  "use strict";
  var $ = function(id){ return document.getElementById(id); };
  var AED = function(n){ return "AED " + Math.round(n).toLocaleString("en-US"); };
  var num = function(v, d){ var n = parseFloat(v); return isFinite(n) ? n : (d || 0); };

  // Published fee lines. Every number here is on a service card or fee schedule;
  // the market prices (typing, insurance, translation, Tadbeer package) are inputs, not constants.
  var F = {
    abudhabi: {
      label: "아부다비 · ICP", short: "Abu Dhabi",
      file: 0,
      entryOut: 200, entryIn: 200, statusIn: 500,
      resApp: 100, resYear: 100, resSmart: 100,
      med: { standard: 250, fast: 350, vip: 500 },
      parentGuar: 5000, parentCap: 15000, depositFee: 20,
      cancelPrev: 150
    },
    dubai: {
      label: "두바이 · GDRFA", short: "Dubai",
      file: 230,
      entryOut: 210, entryIn: 730, statusIn: 535,
      resBase: 200, resSmall: 40, resExtraYear: 100,
      med: { standard: 270, fast: 700, vip: 1020 },
      parentGuar: 5000, parentCap: 15000, depositFee: 0,
      cancelPrev: 120
    }
  };

  var S = {
    emirate: "abudhabi", salary: 35000, housing: "own", tenancy: "registered",
    spouse: 1, kids: 3, kids18: 0, parents: 0, worker: false,
    location: "outside", years: 2, medSpeed: "standard",
    ins: true, insYr: 650, typing: 250,
    embassy: 150, trans: 100, cancel: false, pkg: 8500,
    start: "2026-12-09", expiry: "2027-01-15"
  };

  function residencePer(F_, years){
    if (F_.resBase !== undefined){
      return F_.resBase + F_.resSmall + (years > 2 ? (years - 2) * F_.resExtraYear : 0);
    }
    return F_.resApp + F_.resYear * years + F_.resSmart;
  }
  function eidPer(F_, years){ return 100 * years + 100; }

  function compute(st){
    var f = F[st.emirate];
    var family = st.spouse + st.kids;
    var dependents = family + st.parents;
    var medCount = st.spouse + st.parents + Math.min(st.kids18, st.kids);
    var inside = st.location === "inside";
    var resPer = residencePer(f, st.years);
    var eid = eidPer(f, st.years);
    // parents are a one-year humanitarian permit, renewed yearly
    var parentResY = (f.resBase !== undefined) ? f.resBase + f.resSmall : f.resApp + f.resYear + f.resSmart;
    var parentEidY = 200;
    var items = [];
    function push(g, l, u, c, ref, tag){ if (c > 0 && u > 0) items.push({ g: g, l: l, u: u, c: c, ref: !!ref, tag: tag }); }

    push("Government", "보증 파일, 최초", f.file, 1, false, "GDRFA");
    if (dependents){
      push("Government", "입국허가", inside ? f.entryIn : f.entryOut, dependents, false, f.short);
      if (inside) push("Government", "신분 변경", f.statusIn, dependents, false, f.short);
      if (family) push("Government", "거주허가, " + st.years + " years", resPer, family, false, f.short);
      if (family) push("Government", "에미리트 ID, " + st.years + " years", eid, family, false, "ICP");
      if (st.parents) push("Government", "부모 허가, 1년 (매년 갱신)", parentResY, st.parents, false, f.short);
      if (st.parents) push("Government", "에미리트 ID, 1년", parentEidY, st.parents, false, "ICP");
      if (medCount) push("Government", "건강검진, " + st.medSpeed, f.med[st.medSpeed], medCount, false, f.short);
      if (st.cancel && f.cancelPrev) push("Government", "현재 보유한 거주허가 취소", f.cancelPrev, dependents, false, f.short);
      push("서비스·시장", "타이핑 / Amer / Tasheel 수수료", st.typing, dependents, false, "market");
      if (st.ins && st.insYr > 0){
        if (family) push("서비스·시장", "의료보험, " + st.years + " years", st.insYr * st.years, family, false, "market");
        if (st.parents) push("서비스·시장", "의료보험, 1년", st.insYr, st.parents, false, "market");
      }
    }

    // Documents
    var docs = (st.spouse ? 1 : 0) + st.kids + (st.parents > 0 ? 1 : 0);
    var docUnit = 150 + num(st.embassy) + num(st.trans);
    if (docs > 0 && docUnit > 0){
      items.push({ g: "Documents", l: "MoFA 인증, 대사관 스탬프, 번역", u: docUnit, c: docs, ref: false, tag: "MoFA" });
    }

    // Parents' guarantee
    var guar = 0;
    if (st.parents > 0){
      guar = Math.min(st.parents * f.parentGuar, f.parentCap);
      items.push({ g: "Refundable", l: "부모 보증금, 1년", u: guar / st.parents, c: st.parents, ref: true, tag: f.short });
      if (f.depositFee) items.push({ g: "Government", l: "보증금 수수료", u: f.depositFee, c: 1, ref: false, tag: "ICP" });
    }

    // Domestic worker
    var workerGov = 0, workerDep = 0;
    if (st.worker){
      workerGov = 1144 + 573 + 153 + 272 + 799 + 699 + (inside ? 744 : 0);
      items.push({ g: "Government", l: "가사근로자 허가, 정부 단계", u: workerGov, c: 1, ref: false, tag: "MOHRE" });
      if (num(st.pkg) > 0) items.push({ g: "서비스·시장", l: "Tadbeer / 대행사 패키지", u: num(st.pkg), c: 1, ref: false, tag: "market" });
      workerDep = 2000;
      items.push({ g: "Refundable", l: "가사근로자 보증금", u: workerDep, c: 1, ref: true, tag: "민간 경로" });
    }

    var gov = 0, market = 0, money = 0, refundable = 0;
    items.forEach(function(it){
      it.t = it.u * it.c;
      if (it.ref) refundable += it.t;
      else if (it.g === "Government") gov += it.t;
      else if (it.g === "서비스·시장") market += it.t;
      else money += it.t;
    });
    var spend = gov + market + money;

    // per person
    var permitPer = inside ? f.entryIn + f.statusIn : f.entryOut;
    var perAdultGov = permitPer + resPer + eid + f.med[st.medSpeed] + (st.cancel ? f.cancelPrev : 0);
    var perChildGov = permitPer + resPer + eid + (st.cancel ? f.cancelPrev : 0);
    var perAdultAll = perAdultGov + num(st.typing) + (st.ins ? num(st.insYr) * st.years : 0);
    var perChildAll = perChildGov + num(st.typing) + (st.ins ? num(st.insYr) * st.years : 0);
    // parents: one year of residence, not the family term
    var parentRes = (f.resBase !== undefined) ? f.resBase + f.resSmall : f.resApp + f.resYear + f.resSmart;
    var perParentGov = permitPer + parentRes + 200 + f.med[st.medSpeed];
    var perParentAll = perParentGov + num(st.typing) + (st.ins ? num(st.insYr) : 0);

    // eligibility
    var threshold = st.housing === "employer" ? 3000 : 4000;
    var salaryOk = st.salary >= threshold;
    var housingOk = st.tenancy !== "none";

    return {
      f: f, items: items, gov: gov, market: market, docs: money, spend: spend,
      refundable: refundable, cash: spend + refundable,
      perAdultGov: perAdultGov, perChildGov: perChildGov,
      perAdultAll: perAdultAll, perChildAll: perChildAll,
      perParentGov: perParentGov, perParentAll: perParentAll,
      dependents: dependents, medCount: medCount, inside: inside, docsCount: docs,
      threshold: threshold, salaryOk: salaryOk, housingOk: housingOk,
      resPer: resPer, eid: eid
    };
  }

  function altEmirate(){ return S.emirate === "dubai" ? "abudhabi" : "dubai"; }

  /* ---------- render ---------- */
  function render(){
    var r = compute(S);
    var alt = compute(Object.assign({}, S, { emirate: altEmirate() }));
    renderBadges(r);
    $("modeNote").textContent = r.f.short + " · " + r.dependents + " file" + (r.dependents === 1 ? "" : "s") + " · " + (S.location === "inside" ? "UAE 안에서" : "해외에서");
    $("totalV").textContent = r.dependents ? AED(r.cash) : "—";
    $("totalM").innerHTML = r.dependents
      ? "<b>" + AED(r.gov) + "</b> to the authority, <b>" + AED(r.market + r.docs) + "</b> to insurers, translators and counters" + (r.refundable ? ", 그리고 <b>" + AED(r.refundable) + "</b> lodged as a deposit" : "")
      : "아직 선택한 사람이 없습니다 — 위에서 배우자·자녀·부모를 추가하세요.";
    $("govV").textContent = AED(r.gov);
    $("govM").textContent = Math.round(r.gov / Math.max(1, r.cash) * 100) + "% (현금 대비)";
    $("refV").textContent = r.refundable ? AED(r.refundable) : "AED 0";
    $("refM").textContent = r.refundable ? "취소 시 환급되는 보증금" : "배우자·자녀 파일에는 보증금 없음";
    $("perV").textContent = AED(S.spouse ? r.perAdultAll : (S.parents ? r.perParentAll : r.perChildAll));
    $("perM").textContent = S.spouse ? "배우자, 총액" : (S.parents ? "부모, 총액" : "자녀 1인당, 총액");
    $("altV").textContent = AED(alt.cash);
    var diff = alt.cash - r.cash;
    $("altM").innerHTML = F[altEmirate()].short + " is " + (diff === 0 ? "같은 조건" : (diff > 0 ? "<b>" + AED(diff) + " 더 많음</b>" : "<b>" + AED(-diff) + " 더 적음</b>")) + " (이 가족 기준)";

    // breakdown
    var tb = $("bdRows"); tb.innerHTML = "";
    var groups = ["Government", "Documents", "서비스·시장", "Refundable"];
    groups.forEach(function(g){
      var rows = r.items.filter(function(i){ return i.g === g; });
      if (!rows.length) return;
      var trg = document.createElement("tr");
      trg.className = "grp";
      trg.innerHTML = "<td colspan=\"4\">" + (g === "서비스·시장" ? "시장 가격 (추정치)" : g === "Refundable" ? "보증금 — 돌려받는 돈" : g) + "</td>";
      tb.appendChild(trg);
      rows.forEach(function(it){
        var tr = document.createElement("tr");
        tr.className = it.ref ? "refundable" : "";
        tr.innerHTML = "<td>" + it.l + "<span class=\"tag" + (it.ref ? " ref" : "") + "\">" + it.tag + "</span></td>" +
          "<td>" + AED(it.u) + "</td><td>" + it.c + "</td><td>" + AED(it.t) + "</td>";
        tb.appendChild(tr);
      });
    });
    var tot = document.createElement("tr");
    tot.className = "tot";
    tot.innerHTML = "<td>Cash for this family</td><td></td><td></td><td>" + AED(r.cash) + "</td>";
    tb.appendChild(tot);

    $("bdSource").innerHTML = "정부 항목은 " + r.f.label + " 서비스 카드와 ICP 요율표, MoFA 서류당 AED 150은 인증 FAQ에서 가져왔습니다. 보험·타이핑·번역·Tadbeer 패키지는 바꿀 수 있는 시장 값입니다. 2026년 12월 9일 확인.";

    // per person table
    var pr = $("perRows"); pr.innerHTML = "";
    var rows = [];
    if (S.spouse) rows.push(["Spouse", r.perAdultGov, r.f.med[S.medSpeed], S.ins ? num(S.insYr) * S.years : 0, num(S.typing), r.perAdultAll]);
    if (S.kids && S.kids18 > 0 && S.kids18 >= S.kids) rows.push(["자녀 18세 이상", r.perAdultGov, r.f.med[S.medSpeed], S.ins ? num(S.insYr) * S.years : 0, num(S.typing), r.perAdultAll]);
    if (S.kids - Math.min(S.kids18, S.kids) > 0) rows.push(["자녀 18세 미만", r.perChildGov, 0, S.ins ? num(S.insYr) * S.years : 0, num(S.typing), r.perChildAll]);
    if (S.parents) rows.push(["부모, 1년 허가", r.perParentGov, r.f.med[S.medSpeed], S.ins ? num(S.insYr) : 0, num(S.typing), r.perParentAll]);
    if (!rows.length) rows.push(["선택한 부양가족 없음", 0, 0, 0, 0, 0]);
    rows.forEach(function(row){
      var tr = document.createElement("tr");
      var govMed = row[1] + row[2];
      tr.innerHTML = "<td>" + row[0] + "</td><td>" + AED(govMed) + "</td><td>" + (row[3] ? AED(row[3]) : "—") + "</td><td>" + AED(row[4]) + "</td><td><b>" + AED(row[5]) + "</b></td>";
      pr.appendChild(tr);
    });

    // verdict
    var v = $("verdict");
    var parts = [];
    parts.push("<b>" + (S.spouse ? "A spouse" : "") + (S.spouse && S.kids ? " and " : "") + (S.kids ? S.kids + " child" + (S.kids === 1 ? "" : "ren") : "") + (S.parents ? (S.spouse || S.kids ? " and " : "") + S.parents + " parent" + (S.parents === 1 ? "" : "s") : "") + "</b> 신청 " + (S.location === "inside" ? "UAE 안에서" : "해외에서") + " in " + r.f.short + ": <span class=\\\"big\\\">" + AED(r.cash) + "</span> (첫 서류부터 거주 카드까지), 그중 <b>" + AED(r.gov) + "</b>는 당국에, <b>" + AED(r.market + r.docs) + "</b>는 보험사·타이핑센터·번역사에 갑니다" + (r.refundable ? ", 그리고 <b>" + AED(r.refundable) + "</b>는 돌려받아야 할 보증금입니다." : ", 이 파일에는 <b>환급 보증금이 없습니다</b>."));
    if (S.worker) parts.push(" 가사도우미는 정부 단계 <b>" + AED(3640 + (S.location === "inside" ? 744 : 0)) + "</b>, Tadbeer 패키지 <b>" + AED(num(S.pkg)) + "</b>를 더합니다.");
    if (S.location === "outside" && r.dependents) parts.push(" 항공권은 별도입니다. 이 숫자만으로는 아무도 UAE에 오지 못합니다.");
    v.innerHTML = parts.join("");
  }

  function renderBadges(r){
    var box = $("badges"); box.innerHTML = "";
    function add(kind, sym, title, why){
      var d = document.createElement("div");
      d.className = "badge " + kind;
      d.innerHTML = "<span class=\\\"ic\\\">" + sym + "</span><span><b>" + title + "</b> <span class=\\\"why\\\">· " + why + "</span></span>";
      box.appendChild(d);
    }
    if (S.salary <= 0) add("bad", "!", "월급이 입력되지 않음", "파일에서 가장 먼저 급여증명서를 봅니다");
    else if (r.salaryOk) add("ok", "✓", "월급 요건 충족", "AED " + S.salary.toLocaleString("en-US") + " 통과 — 기준 AED " + r.threshold.toLocaleString("en-US") + " floor" + (S.housing === "employer" ? " (고용주 주거)" : ""));
    else add("bad", "!", "월급 기준 미달", "AED " + r.threshold.toLocaleString("en-US") + " 이 최소 기준입니다 — " + (S.housing === "employer" ? "고용주 주거" : "본인 부담 주거") + ". 두바이라면 인도적 위원회로 넘어갑니다");

    if (r.housingOk) add("ok", "✓", "주거 증빙 있음", S.tenancy === "owned" ? "등기부 인정" : "등록 임대차 인정 (Ejari / Tawtheeq)");
    else add("bad", "!", "주거 서류 없음", "수수료 단계 전에 보증 파일이 거절됩니다 — 임대차를 먼저 등록하세요");

    if (S.parents > 0){
      if (S.emirate === "dubai"){
        if (S.salary >= 10000) add("warn", "!", "부모: 두바이 카드 기준 충족", "AED 10,000이 공표 최소이지만 위원회가 파일을 더 읽습니다");
        else add("bad", "!", "부모: 두바이 카드 기준 미달", "GDRFA 인도적 카드는 AED 10,000을 요구하고, 아래면 수수료와 무관하게 위원회가 거절할 수 있습니다");
      } else {
        add("warn", "!", "부모: ICP 공표 기준 없음", "ICP는 AED 5,000 보증금만 적습니다 — 아부다비 파일에 어느 소득을 요구하는지 당국에 물으세요");
      }
    }
    if (S.worker){
      add("warn", "!", "가사도우미: 경로가 판정을 정함", "Tadbeer 사무소 후원 패키지는 가구 소득 심사가 없고, 민간 후원은 외국인 기준 AED 25,000으로 견적됩니다");
    }
    if (S.cancel) add("warn", "!", "승인 후에만 취소", "새 허가가 이미 승인된 경우에만 기존 거주허가를 먼저 취소합니다 — 그러면 부양가족에게 60일이 아니라 6개월 유예가 생깁니다");
    if (S.years === 3) add("warn", "!", "3년 기간", "가족의 거주는 내 것보다 길 수 없습니다 — GDRFA는 2년 초과 연도에 AED 100을 더 받습니다");
  }

  /* ---------- timeline ---------- */
  function parseDate(s){ var p = (s || "").split("-"); return p.length === 3 ? new Date(+p[0], +p[1] - 1, +p[2]) : null; }
  function addDays(d, n){ var x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; }
  function workdays(d, n){
    var x = new Date(d.getTime()), added = 0;
    while (added < n){
      x = addDays(x, 1);
      var w = x.getDay();
      if (w !== 0 && w !== 6) added++;
    }
    return x;
  }
  function fmt(d){
    return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  }
  function fmtShort(d){ return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" }); }

  function renderTimeline(){
    var r = compute(S);
    var inside = S.location === "inside";
    var start = parseDate(S.start) || new Date(2026, 11, 9);
    var expiry = parseDate(S.expiry);
    var permit = workdays(start, 2);
    var land = workdays(permit, 2);
    var med = workdays(land, 1);
    var eid = workdays(med, 1);
    var res = workdays(eid, 2);
    var entryDeadline = addDays(permit, 60);
    var resDeadline = addDays(land, 60);

    $("planMode").textContent = r.f.short + " · " + (inside ? "UAE 안에서" : "해외에서");
    $("fPermit").textContent = "60 days";
    $("fRes").textContent = "60 days";

    var steps = [];
    steps.push({
      t: r.f.file ? "보증 파일을 열고 첫 수수료를 냅니다" : "ICP에서 거주 신청을 시작합니다",
      w: fmt(start), wd: false,
      p: "보증 파일" + (r.f.file ? " AED 230 in Dubai" : " (ICP에는 보증 파일 항목이 없습니다)") + ", 그다음 입국허가 " + AED(inside ? r.f.entryIn : r.f.entryOut) + " a person.",
      why: "서류는 여기서 확인합니다. 거절된 파일의 환급은 느립니다."
    });
    steps.push({
      t: "입국허가 발급", w: fmt(permit), wd: true,
      p: "허가는 " + (inside ? "일 유효 — 국내 사용" : "travel") + " 가족의 시계는 입국할 때 시작됩니다.",
      why: inside ? "신분 변경 창구에 이걸 내세요. 방문비자는 아직 유효해야 합니다." : "이게 없으면 아무도 타지 않습니다. 발급 후 60일이면 만료됩니다."
    });
    if (inside){
      steps.push({
        t: "UAE에서 신분 변경",
        w: expiry ? "까지" + fmt(expiry) : fmt(land), wd: true,
        p: "신분 변경 " + AED(r.f.statusIn) + " 1인당. 방문비자는 접수일에 살아 있어야 합니다.",
        why: "기존 허가를 먼저 취소하지 마세요. 취소는 시계를 시작하고 승인은 기다리지 않습니다."
      });
    } else {
      steps.push({
        t: "입국, 60일 시계 시작", w: "by " + fmt(entryDeadline), wd: true,
        p: "허가의 60일 안이면 입국일은 어느 날이든 됩니다. 이 계획은 " + fmt(land) + "를 가정합니다. 입국일부터 60일 안에 거주허가가 나와야 하므로, 그날 입국하면 " + fmt(resDeadline) + "입니다.",
        why: "그 뒤 하루하루가 1인당 AED 50입니다."
      });
    }
    steps.push({
      t: "건강검진", w: fmt(med), wd: false,
      p: "18세 이상 전원, 승인 센터에서 1인당 " + AED(r.f.med[S.medSpeed]) + ", 결과는 24시간~2일.",
      why: "전염병 양성 반응이면 파일이 끝납니다. 창구에서 이의를 제기할 수 없습니다."
    });
    steps.push({
      t: "에미리트 ID 생체등록", w: fmt(eid), wd: false,
      p: AED(r.eid) + " 1인당 " + S.years + "년. 생체등록은 15세부터, 카드는 약 5일 뒤.",
      why: "카드는 거주허가와 함께 신청하고, 나중에 하지 않습니다."
    });
    steps.push({
      t: "거주 스탬프 — 파일 종료", w: fmt(res), wd: true,
      p: "거주허가 " + AED(r.resPer) + " a person" + (r.f.file ? ", 두바이 항목 AED 240 추가" : "") + ", 이후 전 기간 의료보험이 살아 있어야 합니다.",
      why: "가족의 거주는 내 것과 함께 만료됩니다. 더 먼저 끝나면 내 것을 먼저 갱신하세요."
    });

    if (inside && expiry && res > expiry){
      $("tlWarn").hidden = false;
      $("tlWarn").className = "warn bad";
      $("tlWarnText").innerHTML = "이 계획대로면 거주허가가 <b>" + fmt(res) + "</b>에 나오지만 현재 비자가 <b>" + fmt(expiry) + "</b>에 끝납니다. 더 일찍 시작하거나, 출국 후 입국허가로 다시 들어오게 하세요. 항공권이 초과체류 과태료보다 쌉니다.";
    } else if (inside && expiry && expiry < addDays(start, 21)){
      $("tlWarn").hidden = false;
      $("tlWarn").className = "warn";
      $("tlWarnText").innerHTML = "현재 비자가 <b>" + fmt(expiry) + "</b>에 끝납니다. 그 뒤에는 신분 변경을 접수할 수 없고 다음 날부터 1일 AED 50 초과체류가 시작됩니다.";
    } else {
      $("tlWarn").hidden = true;
    }

    var ol = $("tlList"); ol.innerHTML = "";
    steps.forEach(function(s){
      var li = document.createElement("li");
      li.innerHTML = "<span class=\\\"when" + (s.wd ? " due" : "") + "\">" + s.w + "</span><h3>" + s.t + "</h3><p>" + s.p + "</p><p class=\\\"why\\\">" + s.why + "</p>";
      ol.appendChild(li);
    });

    var total = Math.round((res - start) / 86400000);
    $("planNote").innerHTML = "정부 처리 일반 기준, 영업일만: 파일 전체가 첫날부터 약 <b style=\\\"color:var(--ink)\\\">" + total + "일</b> 뒤 마무리됩니다" + (S.location === "outside" ? ", 항공권 구매 전에" : "") + ". 실제 파일은 서류 속도로 움직입니다.";
  }

  /* ---------- interaction ---------- */
  function setSeg(sel, attr, val){
    document.querySelectorAll(sel + " button").forEach(function(b){
      b.setAttribute("aria-pressed", String(b.getAttribute("data-" + attr) === String(val)));
    });
  }
  function syncInputs(){
    $("salary").value = S.salary;
    $("ins").checked = S.ins;
    $("insYr").value = S.insYr;
    $("typing").value = S.typing;
    $("embassy").value = S.embassy;
    $("trans").value = S.trans;
    $("cancel").checked = S.cancel;
    $("pkg").value = S.pkg;
    $("medSpeed").value = S.medSpeed;
    $("start").value = S.start;
    $("expiry").value = S.expiry;
    $("worker").checked = S.worker;
    $("workerBox").hidden = !S.worker;
    var sel = $("kids18"); sel.innerHTML = "";
    for (var i = 0; i <= S.kids; i++){
      var o = document.createElement("option");
      o.value = i; o.textContent = i + (i === 1 ? " child" : " children") + " 18 or over";
      if (i === Math.min(S.kids18, S.kids)) o.selected = true;
      sel.appendChild(o);
    }
    $("docs").value = compute(S).docsCount;
  }
  function update(){
    syncInputs(); render(); renderTimeline(); writeHash();
  }

  document.querySelectorAll("[data-emirate]").forEach(function(b){
    b.addEventListener("click", function(){ S.emirate = b.getAttribute("data-emirate"); setSeg("[data-emirate]", "emirate", S.emirate); update(); });
  });
  document.querySelectorAll("[data-housing]").forEach(function(b){
    b.addEventListener("click", function(){ S.housing = b.getAttribute("data-housing"); setSeg("[data-housing]", "housing", S.housing); update(); });
  });
  document.querySelectorAll("[data-tenancy]").forEach(function(b){
    b.addEventListener("click", function(){ S.tenancy = b.getAttribute("data-tenancy"); setSeg("[data-tenancy]", "tenancy", S.tenancy); update(); });
  });
  document.querySelectorAll("[data-spouse]").forEach(function(b){
    b.addEventListener("click", function(){ S.spouse = +b.getAttribute("data-spouse"); setSeg("[data-spouse]", "spouse", S.spouse); update(); });
  });
  document.querySelectorAll("[data-kids]").forEach(function(b){
    b.addEventListener("click", function(){
      S.kids = +b.getAttribute("data-kids"); setSeg("[data-kids]", "kids", S.kids);
      if (S.kids18 > S.kids) S.kids18 = S.kids;
      update();
    });
  });
  document.querySelectorAll("[data-parents]").forEach(function(b){
    b.addEventListener("click", function(){ S.parents = +b.getAttribute("data-parents"); setSeg("[data-parents]", "parents", S.parents); update(); });
  });
  document.querySelectorAll("[data-location]").forEach(function(b){
    b.addEventListener("click", function(){ S.location = b.getAttribute("data-location"); setSeg("[data-location]", "location", S.location); update(); });
  });
  document.querySelectorAll("[data-years]").forEach(function(b){
    b.addEventListener("click", function(){ S.years = +b.getAttribute("data-years"); setSeg("[data-years]", "years", S.years); update(); });
  });

  $("salary").addEventListener("input", function(){ S.salary = num(this.value); render(); renderBadges(compute(S)); writeHash(); });
  $("kids18").addEventListener("change", function(){ S.kids18 = +this.value; update(); });
  $("worker").addEventListener("change", function(){ S.worker = this.checked; update(); });
  $("medSpeed").addEventListener("change", function(){ S.medSpeed = this.value; update(); });
  $("ins").addEventListener("change", function(){ S.ins = this.checked; update(); });
  ["insYr", "typing", "embassy", "trans", "pkg"].forEach(function(id){
    $(id).addEventListener("input", function(){
      S[id] = num(this.value);
      render(); writeHash();
    });
  });
  $("cancel").addEventListener("change", function(){ S.cancel = this.checked; update(); });
  $("start").addEventListener("change", function(){ S.start = this.value || "2026-12-09"; update(); });
  $("expiry").addEventListener("change", function(){ S.expiry = this.value; update(); });

  /* share */
  var KEYS = ["emirate","salary","housing","tenancy","spouse","kids","kids18","parents","location","years","medSpeed","ins","insYr","typing","embassy","trans","cancel","worker","pkg","start","expiry"];
  function writeHash(){
    try{
      var p = new URLSearchParams();
      KEYS.forEach(function(k){
        var v = S[k];
        if (typeof v === "boolean") v = v ? 1 : 0;
        if (v !== "" && v !== null && v !== undefined) p.set(k, v);
      });
      history.replaceState(null, "", location.pathname + (p.toString() ? "?" + p.toString() : ""));
    }catch(e){}
  }
  function readHash(){
    try{
      var p = new URLSearchParams(location.search);
      KEYS.forEach(function(k){
        if (!p.has(k)) return;
        var v = p.get(k);
        if (typeof S[k] === "boolean") S[k] = v === "1" || v === "true";
        else if (typeof S[k] === "number") S[k] = num(v);
        else S[k] = v;
      });
      if (!F[S.emirate]) S.emirate = "abudhabi";
      S.kids = Math.max(0, Math.min(5, S.kids));
      S.kids18 = Math.max(0, Math.min(S.kids, S.kids18));
      S.parents = Math.max(0, Math.min(2, S.parents));
      S.spouse = S.spouse ? 1 : 0;
      S.years = (S.years === 3) ? 3 : 2;
      setSeg("[data-emirate]", "emirate", S.emirate); setSeg("[data-housing]", "housing", S.housing);
      setSeg("[data-tenancy]", "tenancy", S.tenancy); setSeg("[data-spouse]", "spouse", S.spouse);
      setSeg("[data-kids]", "kids", S.kids); setSeg("[data-parents]", "parents", S.parents);
      setSeg("[data-location]", "location", S.location); setSeg("[data-years]", "years", S.years);
    }catch(e){}
  }
  function toast(msg){ var t = $("toast"); t.textContent = msg; t.className = "toast show"; setTimeout(function(){ t.className = "toast"; }, 2200); }
  $("shareBtn").addEventListener("click", function(){
    var url = location.href;
    if (navigator.share){ navigator.share({ title: "UAE 가족비자 비용", url: url }).catch(function(){}); }
    else { navigator.clipboard && navigator.clipboard.writeText(url); toast("링크 복사됨"); }
  });
  $("copyBtn").addEventListener("click", function(){
    if (navigator.clipboard) navigator.clipboard.writeText(location.href).then(function(){ toast("링크 복사됨"); }, function(){ toast("복사 차단됨 — 주소창에서 선택하세요"); });
    else toast("주소창에서 선택해 복사하세요");
  });
  $("printBtn").addEventListener("click", function(){ window.print(); });

  readHash();
  $("year").textContent = new Date().getFullYear();
  update();
})();
