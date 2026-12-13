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
      name: "1단계 — 매출 AED 5,000만 이상",
      asp: new Date(2026, 9, 30),
      live: new Date(2027, 0, 1)
    },
    p2: {
      name: "2단계 — 매출 AED 5,000만 미만",
      asp: new Date(2027, 2, 31),
      live: new Date(2027, 6, 1)
    },
    p3: {
      name: "정부기관 — 매출 기준 없음",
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
    if (score >= 85) return { name: "시행 준비 완료", sub: "기반은 갖춰졌습니다. 시험 증빙과 기준정보를 최신으로 유지하세요 — 예산 주기를 기다릴 일은 없습니다.", colour: "#5bd7c1" };
    if (score >= 65) return { name: "거의 다 됐습니다", sub: "핵심은 갖춰졌습니다. 남은 것은 대개 지루한 것들입니다. 구매자 데이터, 필드 매핑, 그리고 FTA 보고 단계를 포함한 시험.", colour: "#5bd7c1" };
    if (score >= 40) return { name: "뒤처졌지만 진행 중", sub: "다음 분기가 아니라 몇 주 안에 ASP 계약과 시스템 작업을 시작하면 날짜를 맞출 수 있을 만큼 진행돼 있습니다.", colour: "#ffc98a" };
    return { name: "Not ready", sub: "이 페이지에서 되돌릴 수 없는 것은 없지만 일정은 다릅니다. ASP 선정, ERP 변경, 시험 주기는 마지막 한 달에 들어가지 않습니다.", colour: "#ff9b8a" };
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
      $("resPhase").textContent = "지금은 제도 밖";
      $("resGoLive").textContent = "소비자 판매는 장관이 달리 정할 때까지 제외됩니다. B2B나 B2G 판매가 한 건이라도 생기면 매출이 정하는 단계로 다시 들어옵니다.";
      $("resDays").textContent = "아직 의무 시행일 없음";
    } else {
      var d = ph.def;
      $("resPhase").textContent = ph.def.name;
      $("resGoLive").textContent = "ASP 계약 기한 " + fmtDateShort(d.asp) + " · 시행 기한 " + fmtDateShort(d.live);
      var left = daysBetween(TODAY, d.live);
      if (left > 30) {
        $("resDays").textContent = left + " 일 남음 (시행까지)";
      } else if (left > 0) {
        $("resDays").textContent = left + (left === 1 ? " day" : " days") + " 일 남음 — 마지막 한 달입니다";
      } else if (left === 0) {
        $("resDays").textContent = "오늘이 시행일입니다";
      } else {
        $("resDays").textContent = "시행 후 " + fmtDateShort(d.live) + " — " + Math.abs(left) + " 일 지남";
      }
      var aspLeft = daysBetween(TODAY, d.asp);
      if (aspLeft < 0) {
        $("resGoLive").textContent += " · ASP 기한이 " + Math.abs(aspLeft) + " 일 전에 지났습니다";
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
      $("penaltyLead").textContent = "소비자에게만 판매하는 동안에는 전자세금계산서 과태료가 없습니다. 다만 VAT 인보이스 규칙은 그대로 적용됩니다.";
    } else if (s.asp === "onboarded" && s.test === "yes") {
      $("penaltyLead").textContent = "시행 준비가 된 것으로 보입니다. 아래 노출액은 시행일(" + fmtDateShort(ph.def.live) + ".";
    } else {
      $("penaltyLead").textContent = "전에는 납부할 것이 없습니다. " + fmtDateShort(ph.def.live) + " 이후로는 시행되지 않은 첫 달부터 시계가 돌기 시작합니다.";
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
    ftz: "자유무역지대 — 첫 플래그에 수익자 ID(공급 대상의 TRN 또는 TIN)가 필요합니다.",
    deemed: "의제공급 — 수령인에게 인보이스를 보내지 않는 경우 구매자 엔드포인트는 FTA 자리표시자 0235:9900000097입니다.",
    margin: "마진과세 — 문서상 VAT는 0이고 마진 VAT는 내부에서 계상합니다.",
    summary: "요약 인보이스 — 청구기간(시작일·종료일)이 필수가 됩니다.",
    continuous: "계속 공급 — 청구 주기와 기간을 추가합니다.",
    agent: "공개 대리인 청구 — 판매자 측 당사자 블록에 본인(principal)의 TRN을 넣습니다.",
    ecommerce: "전자상거래 공급 — 배송지 주소 블록이 필수가 됩니다.",
    exports: "수출 — 배송지 주소, 영세율 품목, 통관 참조와 Incoterms는 선택입니다.",
    group: "VAT 그룹 — 구성원마다 TIN과 Peppol ID가 따로 있고, 그룹 내부 거래는 2027년 1월 1일부터 24개월 유예입니다.",
    rcm: "국내 역과세 — 열거된 재화(전자기기, 귀금속, 석유, 가스, 탄화수소, 금속 스크랩)에만 해당하고, 해당 재화·용역의 수입은 전자세금계산서 밖입니다."
  };

  function checklistFor(s, ph) {
    var out = [];
    var dateLine = ph.key === "out"
      ? "소비자에게만 파는 동안에는 제도 밖이지만, 사업자에게 인보이스를 내는 순간 규칙이 적용됩니다."
      : "ASP 계약 기한 " + fmtDateShort(ph.def.asp) + ", 시행 기한 " + fmtDateShort(ph.def.live) + ".";

    out.push({ status: "ok", title: "1. 내 날짜와 과태료 시계를 압니다", why: dateLine, do: "두 날짜를 재무 캘린더에 넣으세요. 시행 과태료는 첫 달 AED 5,000부터 시작한다는 점을 기억하세요." });

    out.push(s.vat === "yes"
      ? { status: "ok", title: "2. TIN in hand", why: "TIN은 15자리 법인세 TRN의 앞 10자리이고, Peppol 식별자는 0235에 그 10자리를 붙인 값입니다.", do: "" }
      : s.vat === "progress"
        ? { status: "warn", title: "2. TIN in hand", why: "VAT 신청이 진행 중이어도 전자세금계산서 의무는 사라지지 않습니다 — 적용 범위는 VAT 등록과 무관합니다.", do: "법인세 등록을 확인해 TIN을 확보하거나, EmaraTax를 통해 FTA에 발급을 요청하세요." }
        : { status: "todo", title: "2. TIN in hand", why: "VAT TRN이 없어도 적용 대상이고, Peppol에서 도달 가능하려면 납세자번호(TIN)가 필요합니다.", do: "FTA에 TIN 등록을 하거나, 법인세 등록에서 이미 발급됐는지 확인하세요." });

    out.push(s.asp === "onboarded" || s.asp === "contracted"
      ? { status: "ok", title: "3. ASP 선정·계약", why: "ASP 하나가 송신과 수신을 모두 담당합니다. 계약에 대변전표, 공급자 인보이스 수신, 확인 메시지가 포함되는지 확인하세요.", do: s.asp === "contracted" ? "온보딩을 끝내세요 — 계약만으로 네트워크에 연결되지는 않습니다." : "" }
      : s.asp === "shortlisted"
        ? { status: "warn", title: "3. ASP 선정·계약", why: "제안을 비교 중입니다. 가격 모델이 건당·연결당·법인당으로 크게 다르고, 나중에 갈아타는 비용이 큽니다.", do: "후보를 Peppol 인증, 전자 인보이스 수신, 아랍어 지원, ERP 커넥터, 해지 조건으로 점수화하고 " + (ph.key === "out" ? "해당 단계 기한" : fmtDateShort(ph.def.asp)) + "." }
        : { status: "todo", title: "3. ASP 선정·계약", why: "공급자를 고르지 않았습니다. ERP 변경 다음으로 리드타임이 긴 항목입니다.", do: "재무부 공인 공급자 목록에서 시작해 세 곳을 추리고, 각각 고정 온보딩 가격을 요청하세요." });

    out.push(s.peppol === "yes"
      ? { status: "ok", title: "4. EmaraTax 온보딩과 Peppol 식별자 확보", why: "온보딩은 ASP가 아니라 본인이 EmaraTax의 전자세금계산서 타일에서 시작하고, 참여자 식별자는 ASP를 통해 발급됩니다.", do: "" }
      : s.peppol === "soon"
        ? { status: "warn", title: "4. EmaraTax 온보딩과 Peppol 식별자 확보", why: "TIN은 정리됐지만 0235 식별자가 아직 없어 문서를 주고받을 수 없습니다.", do: "EmaraTax에서 ASP 온보딩을 마치고 참여자 식별자를 서면으로 확인하세요." }
        : { status: "todo", title: "4. EmaraTax 온보딩과 Peppol 식별자 확보", why: "참여자 식별자가 없으면 어떤 인보이스도 주고받을 수 없습니다.", do: "선정한 ASP로 EmaraTax 전자세금계산서 타일에서 온보딩하고 식별자를 확인받으세요." });

    out.push(s.link === "api" || s.link === "file"
      ? { status: "ok", title: "5. 데이터 흐름과 확인 메시지 합의", why: "구조화 데이터 송신과, 성공·실패·FTA 보고 확인을 돌려받는 방법이 정해져 있습니다.", do: "" }
      : s.link === "portal"
        ? { status: "warn", title: "5. 데이터 흐름과 확인 메시지 합의", why: "수동 입력은 인보이스 몇 건에는 되지만 " + (s.volume >= 5000 ? "내 물량" : "growth") + "에는 안 됩니다. 장부와 인보이스 사이 감사 추적도 사라집니다.", do: "시행 전에 파일이나 API 피드로 옮기고, 실패 메시지를 누가 보는지 정하세요." }
        : { status: "todo", title: "5. 데이터 흐름과 확인 메시지 합의", why: "전송 방식이 미정이라 개발 작업과 시험 계획이 막혀 있습니다.", do: "API 호출인지, 파일인지, 포털 입력인지와 확인 메시지 수신 방법을 ASP와 합의하세요." });

    out.push(s.fields === "yes"
      ? { status: "ok", title: "6. 필수 필드 매핑·생성", why: "세금계산서 필수 필드 51개. 품목별 AED VAT와 에미레이트 국가 하위코드까지 포함합니다.", do: "" }
      : s.fields === "partly"
        ? { status: "warn", title: "6. 필수 필드 매핑·생성", why: "일부 데이터 항목이 빠졌습니다. 보통 구매자 TRN, 법인 등록 ID, 에미레이트, 단위 코드, 품목별 VAT입니다.", do: "재무부 필수 필드 목록을 실제 인보이스 한 장과 대조하고, 시스템이 지금 만들 수 없는 필드를 모두 적으세요." }
        : { status: "todo", title: "6. 필수 필드 매핑·생성", why: "매핑을 시작하지 않아 ERP가 문서를 만들 수 있는지조차 모릅니다.", do: "51개 필드 목록을 들고 실제 인보이스 한 장을 필드별로 표시하고, 빈틈을 ERP 티켓으로 바꾸세요." });

    out.push(s.master === "yes"
      ? { status: "ok", title: "7. 구매자·판매자 기준정보 정리", why: "모든 B2B 구매자의 TRN, 법인 등록 ID, 에미레이트 주소 — 프로젝트가 가장 과소평가하는 필드입니다.", do: "" }
      : s.master === "some"
        ? { status: "warn", title: "7. 구매자·판매자 기준정보 정리", why: "고객 일부에 TRN, 면허 번호, 에미레이트가 없습니다. 그 인보이스는 검증에서 떨어지거나 불완전하게 나갑니다.", do: "15자리 TRN이나 에미레이트가 없는 활성 B2B 고객 보고서를 뽑아 시험 전에 고치세요." }
        : { status: "todo", title: "7. 구매자·판매자 기준정보 정리", why: "구매자 정보를 관리하지 않아 이후 모든 단계가 추측이 됩니다.", do: "고객 기준정보에 TRN, 상업면허 번호, 에미레이트를 넣고 주문 입력 시 필수로 만드세요." });

    out.push(s.test === "yes"
      ? { status: "ok", title: "8. 종단간 시험 (FTA 보고 포함)", why: "ASP를 통해 확인 메시지와 세무데이터 보고 단계까지 시험했습니다.", do: "" }
      : s.test === "scheduled"
        ? { status: "warn", title: "8. 종단간 시험 (FTA 보고 포함)", why: "시험은 예정돼 있습니다. 실패 경로가 성공 경로만큼 중요합니다. 반려된 인보이스, 중복 번호, 빠진 TRN.", do: "ASP와 시험 기간을 잡고 일부러 깨진 인보이스 한 건을 포함하세요." }
        : { status: "todo", title: "8. 종단간 시험 (FTA 보고 포함)", why: "시험이 계획되지 않았는데, ERP 가정이 드러나는 곳이 시험입니다.", do: "ASP와 시험 계획을 합의하세요. 송신, 수신, 반려, 정정, FTA 보고 확인까지." });

    out.push(s.owner === "yes"
      ? { status: "ok", title: "9. 담당자·오류 처리·보관", why: "담당자 1명, ASP와의 에스컬레이션 절차, 5년(부동산 7년) 보관과 FTA 제출 가능성.", do: "" }
      : s.owner === "parttime"
        ? { status: "warn", title: "9. 담당자·오류 처리·보관", why: "파트타임 담당자로도 첫 반려 배치까지는 되지만, 그때는 당일 안에 책임질 사람이 필요합니다.", do: "담당자를 지정하고 ASP와 응답 시간을 합의하며, XML과 감사 추적을 어디에 보관하는지 확인하세요." }
        : { status: "todo", title: "9. 담당자·오류 처리·보관", why: "담당자가 없으면 반려 메시지가 공용 메일함으로 가고 5년 보관 체계는 설계되지 않습니다.", do: "시행 전에 담당자를 정하고 ASP와 오류 해결 모델을 합의하세요." });

    if (!s.scenarios.length) {
      out.push({ status: "ok", title: "10. 특수 시나리오 매핑", why: "표시한 시나리오가 없어 코드 00000000의 일반 국내 공급으로 처리됩니다.", do: "" });
    } else {
      out.push({
        status: "warn",
        title: "10. 특수 시나리오 매핑",
        why: s.scenarios.map(function (k) { return SCENARIO_NOTES[k]; }).join(" "),
        do: "플래그마다 필수 데이터가 붙습니다. 시험 전에 인보이스 템플릿이 그 값을 담는지 확인하세요."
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
    ["DL8.46.1", "금융서비스 (면세)"],
    ["DL8.46.2", "주거용 유닛 임대·매매 (면세)"],
    ["DL8.46.3", "나대지 (면세)"],
    ["DL8.46.4", "국내 여객운송 (면세)"],
    ["DL8.48.8.1", "금·다이아몬드 (역과세)"],
    ["DL8.48.8.2", "전자기기 (역과세)"],
    ["DL8.48.8.3", "금속 스크랩 거래 (역과세)"],
    ["DL8.48.3.1", "원유·정제유 (역과세)"],
    ["DL8.48.3.2", "천연가스 (역과세)"],
    ["DL8.48.3.3", "순수 탄화수소 (역과세)"]
  ];
  var SCENARIO_WARN = {
    "10000000": "자유무역지대: 수익자 식별자(BTAE-01)가 수익자 필드에서 작성됩니다. 비워 두면 규칙상 필수라 문서가 보류됩니다.",
    "01000000": "의제공급: 전달할 구매자가 없을 수 있습니다. 보내기 전에 ASP와 수령인 엔드포인트를 확인하세요.",
    "00100000": "마진과세: 모든 품목이 N 분류이고 문서상 VAT 금액은 0입니다. 마진과 그 VAT는 인보이스 밖에서 보고합니다.",
    "00010000": "요약 인보이스: 청구기간이 발행일부터 결제기한으로 작성됩니다 — 실제 요약하려는 기간으로 넓히세요.",
    "00001000": "계속 공급: 청구 주기와 기간을 ASP와 함께 추가하세요.",
    "00000100": "공개 대리인 청구: 본인 식별자가 본인 필드에서 작성되고, 판매자 VAT TRN과 달라야 합니다.",
    "00000010": "전자상거래 공급: 배송지 주소 블록이 구매자 주소로 작성됩니다. 재화가 다른 곳으로 가면 바꾸세요.",
    "00000001": "수출: 배송지 주소 블록(ibr-152)이 구매자 주소로 작성됩니다. 품목을 영세율(Z)로 표시하고 통관 참조가 있으면 함께 넣으세요."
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
    { name: "ERP 연동 — 컨설팅", qty: "40", unit: "HUR", price: "350.00", cat: "S", reason: "", gtin: "" },
    { name: "소프트웨어 라이선스 — 연간", qty: "1", unit: "EA", price: "2400.00", cat: "S", reason: "", gtin: "" }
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
    var reasons = '<option value="">— 없음 —</option>' + REASONS.map(function (r) {
      return '<option value="' + r[0] + '"' + (data.reason === r[0] ? " selected" : "") + ">" + r[0] + " · " + r[1] + "</option>";
    }).join("");
    card.innerHTML =
      '<div class="line-top"><input type="text" class="li-name" value="' + esc(data.name) + '" aria-label="품목명" placeholder="재화 또는 용역">' +
      '<button type="button" class="rm" aria-label="품목 삭제">×</button></div>' +
      '<div class="line-fields">' +
      '<label class="lf"><span>수량</span><input type="number" class="li-qty" value="' + esc(data.qty) + '" min="0" step="0.01" inputmode="decimal"></label>' +
      '<label class="lf"><span>단위</span><select class="li-unit">' + units + "</select></label>" +
      '<label class="lf"><span>단가 (AED)</span><input type="number" class="li-price" value="' + esc(data.price) + '" min="0" step="0.01" inputmode="decimal"></label>' +
      '<label class="lf"><span>VAT</span><select class="li-cat">' + cats + "</select></label>" +
      '<label class="lf wide2"><span>사유 (E) / 역과세 유형 (AE)</span><select class="li-reason">' + reasons + "</select></label>" +
      '<label class="lf"><span>품목 GTIN (AE)</span><input type="text" class="li-gtin" value="' + esc(data.gtin || "") + '" placeholder="GTIN" spellcheck="false"></label>' +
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
    if (!inv.sName) errors.push("판매자 등록 상호가 없습니다.");
    if (!/^\d{15}$/.test(inv.sTrn)) errors.push("판매자 VAT TRN은 15자리여야 합니다.");
    if (!/^\d{10}$/.test(inv.sTin)) errors.push("판매자 TIN은 10자리여야 합니다.");
    else if (/^\d{15}$/.test(inv.sTrn) && inv.sTrn.slice(0, 10) !== inv.sTin) warnings.push("판매자 TIN이 TRN의 앞 10자리가 아닙니다 — Peppol 식별자는 TIN으로 만듭니다.");
    if (!inv.sLic) errors.push("판매자 상업면허 번호가 없습니다.");
    if (!inv.sStreet || !inv.sCity) errors.push("판매자 주소에 도로명과 도시가 필요합니다.");
    if (!inv.bName) errors.push("구매자 등록 상호가 없습니다.");
    if (inv.bTrn && !/^\d{15}$/.test(inv.bTrn)) errors.push("구매자 VAT TRN은 15자리이거나 비어 있어야 합니다.");
    if (!inv.bTrn) warnings.push("구매자 TRN이 없습니다. 세금계산서(380)에는 구매자 VAT TRN이 필요하고, 면세·범위 밖 공급의 상업 인보이스(480)에는 필요 없습니다.");
    if (inv.bTin && !/^\d{10}$/.test(inv.bTin)) errors.push("구매자 TIN은 10자리이거나 비어 있어야 합니다.");
    if (inv.bTin && inv.bTrn && inv.bTrn.slice(0, 10) !== inv.bTin) warnings.push("구매자 TIN이 구매자 TRN의 앞 10자리가 아닙니다.");
    if (!inv.bStreet || !inv.bCity) errors.push("구매자 주소에 도로명과 도시가 필요합니다.");
    if (!inv.invNo) errors.push("인보이스 번호가 없습니다.");
    if (!parseDate(inv.invDate)) errors.push("발행일이 없거나 잘못됐습니다.");
    var issue = parseDate(inv.invDate), due = parseDate(inv.dueDate);
    if (due && issue && due < issue) errors.push("결제 기한이 발행일보다 앞섭니다.");
    var creditTransfer = inv.payMeans === "30" || inv.payMeans === "31";
    if (creditTransfer && !inv.iban) errors.push("결제 수단 " + inv.payMeans + "은 계좌이체입니다. 판매자 IBAN을 넣거나 1 — 미정의로 바꾸세요.");
    if (inv.iban && !/^AE\d{21}$/.test(inv.iban)) errors.push("UAE IBAN이 아닙니다: AE + 검증 숫자 2자리 + 19자리(총 23자).");
    if (inv.flag.charAt(0) === "1" && !inv.beneficiary) errors.push("자유무역지대(플래그 1)는 헤더에 수익자 TRN 또는 TIN이 필요합니다.");
    if (inv.flag.charAt(5) === "1" && !inv.principal) errors.push("공개 대리인 청구(플래그 6)는 헤더에 본인(principal) TRN이 필요합니다.");
    if (inv.flag.charAt(5) === "1" && inv.principal && inv.principal === inv.sTrn) errors.push("본인 TRN은 판매자 VAT TRN과 달라야 합니다.");
    if (inv.flag === "00100000" && inv.lines.some(function (l) { return l.cat !== "N"; })) errors.push("마진과세는 모든 품목이 N 분류(표준세율 추가 과세)여야 합니다.");
    if (!inv.lines.length) errors.push("인보이스 품목을 하나 이상 추가하세요.");
    inv.lines.forEach(function (l, i) {
      if (!l.name) errors.push("Line " + (i + 1) + "에 품목명이 없습니다.");
      if (!(l.qty > 0)) errors.push("Line " + (i + 1) + "의 수량이 0입니다.");
      if (!(l.price >= 0)) errors.push("Line " + (i + 1) + "에 단가가 없습니다.");
      if (l.cat === "E" && !l.reason) errors.push("Line " + (i + 1) + "은(는) 면세입니다. 면세 사유 코드(IBT-186)를 고르세요.");
      if (l.cat === "AE" && !l.reason) errors.push("Line " + (i + 1) + "은(는) 역과세입니다. 재화·용역 유형(BTAE-09)을 고르세요.");
      if (l.cat === "AE" && !l.gtin) errors.push("Line " + (i + 1) + "은(는) 역과세입니다. 표준 품목 식별자(IBT-157, 스킴 0160)가 필요합니다.");
    });
    if (SCENARIO_WARN[inv.flag]) warnings.push(SCENARIO_WARN[inv.flag]);
    if (inv.flag === "00000001" && inv.lines.some(function (l) { return l.cat === "S"; })) {
      warnings.push("표준세율 품목이 있는 수출입니다. 수출은 보통 영세율(Z)입니다.");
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
      box.innerHTML = "<strong>" + v.errors.length + (v.errors.length === 1 ? "개 필드에 " : "개 필드가 ") + " 확인 필요</strong><ul>" +
        v.errors.map(function (e) { return "<li>" + esc(e) + "</li>"; }).join("") + "</ul>";
    } else if (v.warnings.length) {
      box.className = "validation ok";
      box.innerHTML = "<strong>구조적으로 완성</strong> — 보내기 전에 이것부터 읽으세요:<div class=\\\"warnlist\\\"><ul>" +
        v.warnings.map(function (w) { return "<li>" + esc(w) + "</li>"; }).join("") + "</ul></div>";
    } else {
      box.className = "validation ok";
      box.innerHTML = "<strong>준비됨</strong> — 필수 필드가 모두 채워지고 합계가 품목과 일치합니다.";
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
      sub.textContent = left === 1 ? "일 남음 (의무 시행까지)" : "일 남음 (의무 시행까지)";
    } else if (left === 0) {
      n.textContent = "Today";
      sub.textContent = "이 1단계 시행일입니다";
    } else {
      n.textContent = String(Math.abs(left));
      sub.textContent = "일 지남 (1단계 시행 후)";
    }
    var next = $("phaseNext");
    if (next) {
      var tag = next.querySelector(".tag");
      if (tag) tag.textContent = TODAY < PHASES.p2.asp ? "Next" : "Current";
    }
  }

  function wireCheckout() {
    var CHECKOUT_URL = "https://uaedesk.gumroad.com/l/pint-ae-compliance-pack";   /* Gumroad product link */
    var live = /^https:\/\//.test(CHECKOUT_URL);
    var btn = $("buyBtn");
    if (!btn) return;
    if (live) {
      btn.setAttribute("href", CHECKOUT_URL);
      btn.setAttribute("target", "_blank");
      btn.setAttribute("rel", "noopener");
      btn.removeAttribute("aria-disabled");
      btn.textContent = "패키지 구매 — $49";
      $("packNote").textContent = "결제 대행 Gumroad를 통한 1회 결제입니다. 다운로드는 영수증에 표시되고 사본이 이메일로도 발송됩니다.";
    } else {
      btn.setAttribute("aria-disabled", "true");
      btn.textContent = "곧 결제가 열립니다";
      $("packNote").textContent = "패키지를 마무리 중입니다. 버튼은 이미 결제에 연결돼 있고, 링크가 열리기 전까지는 문의 양식이 열립니다.";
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
