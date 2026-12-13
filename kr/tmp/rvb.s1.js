
(function(){
  "use strict";
  var $ = function(id){ return document.getElementById(id); };
  var nf = new Intl.NumberFormat("en-US", {maximumFractionDigits:0});
  function money(n){ return "AED " + nf.format(Math.round(n)).replace("-", "−"); }
  function signed(v, sym){
    var r = Math.round(v);
    return r < 0 ? "−" + nf.format(-r) : (sym || "") + nf.format(r);
  }
  function short(n){
    var a = Math.abs(n);
    if (a >= 1e6) return (n/1e6).toFixed(2).replace(/\.00$/,"") + "M";
    if (a >= 1e3) return Math.round(n/1e3) + "k";
    return String(Math.round(n));
  }
  function num(id, min, max, dflt){
    var el = $(id), v = parseFloat(el.value);
    if (!isFinite(v)) v = dflt;
    if (v < min) v = min;
    if (v > max) v = max;
    return v;
  }
  var state = { emirate:"dubai", muni:true };

  /* ---------- acquisition costs ---------- */
  function acquisition(s, loan){
    var P = s.price, out = [];
    if (s.emirate === "dubai"){
      out.push({k:"DLD 이전세, 4%", v:P*0.04, note:"관행상 매수자 부담"});
      out.push({k:"등기·행정 수수료", v:580, note:"AED 580"});
      out.push({k:"트러스티 사무소 수수료", v:(P>=500000?4000:2000)*1.05, note:P>=500000?"AED 4,000 + 부가세":"AED 500,000 미만은 AED 2,000 + 부가세"});
      out.push({k:"중개수수료, 2% + 부가세", v:P*0.02*1.05, note:"가격의 2% + 부가세 5%"});
      out.push({k:"저당 등록", v:loan>0?loan*0.0025+290:0, note:"대출액의 0.25% + AED 290"});
    } else {
      out.push({k:"DARI 매매 등록, 2%", v:P*0.02, note:"합의에 따라 매도자와 분담"});
      out.push({k:"DARI 전자서비스 수수료", v:875, note:"AED 875, once"});
      out.push({k:"Agency commission, 2% + VAT", v:P*0.02*1.05, note:"가격의 2% + 부가세 5%"});
      out.push({k:"Mortgage registration", v:loan>0?Math.min(loan*0.001,1000)+450*1.05:0, note:"대출액의 0.1%(최대 AED 1,000) + AED 450 + 부가세"});
    }
    out.push({k:"은행 취급·감정", v:loan>0?loan*s.bankPct/100+s.valFee:0, note:"취급수수료 + 감정료"});
    var total = out.reduce(function(a,b){ return a+b.v; }, 0);
    return {lines:out, total:total};
  }

  /* ---------- the model ---------- */
  function compute(s){
    var P = s.price, D = P * s.down/100, loan = Math.max(0, P - D);
    var m = s.rate/100/12, nPay = Math.round(s.term*12);
    var pay = 0;
    if (loan > 0.5){ pay = m > 0 ? loan*m/(1-Math.pow(1+m,-nPay)) : loan/nPay; }
    var acq = acquisition(s, loan);
    var bal = loan, c0 = D + acq.total, portfolio = c0, contrib = 0;
    var cumInt = 0, cumSvc = 0, cumMaint = 0, cumRent = 0, cumFee = 0, be = null;
    var rows = [];
    for (var y = 1; y <= s.years; y++){
      var yInt = 0, yPay = 0;
      for (var mo = 0; mo < 12; mo++){
        if (bal > 0.005){
          var i = bal*m, pr = pay - i;
          if (pr > bal) pr = bal;
          yInt += i; yPay += i + pr; bal -= pr;
        }
      }
      cumInt += yInt;
      var svc = s.svc*s.area; cumSvc += svc;
      var maint = P*s.maint/100; cumMaint += maint;
      var rent = s.rent*Math.pow(1+s.rentG/100, y-1); cumRent += rent;
      var fee = (s.tenFee || 0) + (s.muni ? rent*0.05 : 0); cumFee += fee;
      var value = P*Math.pow(1+s.growth/100, y);
      var sell = value*s.sell/100;
      var buyOut = yPay + svc + maint, rentOut = rent + fee;
      portfolio = portfolio*(1+s.invest/100) + (buyOut - rentOut);
      contrib += (buyOut - rentOut);
      var earned = portfolio - c0 - contrib;
      var buyNC = acq.total + cumInt + cumSvc + cumMaint + sell - (value - P);
      var rentNC = cumRent + cumFee - earned;
      if (be === null && buyNC <= rentNC) be = y;
      rows.push({y:y, int:yInt, cumInt:cumInt, svc:svc, cumSvc:cumSvc, maint:maint, cumMaint:cumMaint,
                 value:value, sell:sell, buyNC:buyNC, rent:rent, cumRent:cumRent, fee:fee, cumFee:cumFee,
                 earned:earned, rentNC:rentNC, bal:Math.max(0,bal), equity:value-sell-Math.max(0,bal),
                 portfolio:portfolio, buyOut:buyOut, rentOut:rentOut, yPay:yPay});
    }
    return {acq:acq, down:D, loan:loan, pay:pay, c0:c0, rows:rows, be:be};
  }

  /* ---------- reading the form ---------- */
  function read(){
    var em = state.emirate;
    return {
      emirate: em,
      price: num("price", 0, 100000000, 2000000),
      rent: num("rent", 0, 20000000, 135000),
      years: Math.round(num("hold", 1, 15, 5)),
      down: num("down", 0, 100, 20),
      rate: num("rate", 0, 20, 4.49),
      term: Math.round(num("term", 1, 35, 25)),
      svc: num("svc", 0, 200, 18),
      area: num("area", 0, 30000, 1200),
      maint: num("maint", 0, 5, 0.5),
      growth: num("growth", -20, 30, 4),
      rentG: num("rentGrowth", -20, 30, 5),
      invest: num("invest", 0, 30, 5.25),
      sell: num("sell", 0, 10, 2.1),
      bankPct: num("bankPct", 0, 5, 1),
      valFee: num("valFee", 0, 20000, 3000),
      muni: state.muni,
      tenFee: em === "dubai" ? 178 : 50
    };
  }

  /* ---------- charts ---------- */
  function niceMax(v){
    if (v <= 0) return 1;
    var p = Math.pow(10, Math.floor(Math.log10(v)));
    var f = v/p;
    var step = f <= 1.2 ? 1.2 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 4 ? 4 : f <= 5 ? 5 : f <= 8 ? 8 : 10;
    return step*p;
  }
  function lineChart(rows, be){
    var svg = $("lineChart");
    var W = Math.max(300, Math.round(svg.getBoundingClientRect().width) || 520);
    var H = W < 480 ? 250 : 270;
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    var L = W < 420 ? 48 : 58, R = 12, T = 18, B = 26;
    var max = 0, min = 0;
    rows.forEach(function(r){ max = Math.max(max, r.buyNC, r.rentNC); min = Math.min(min, r.buyNC, r.rentNC); });
    max = niceMax(max*1.06); min = Math.min(0, min);
    if (max === min) max = min + 1;
    var span = max - min, iw = W-L-R, ih = H-T-B, n = rows.length;
    var X = function(i){ return L + (n === 1 ? iw/2 : iw*(i)/(n-1)); };
    var Y = function(v){ return T + ih*(1-(v-min)/span); };
    var g = [];
    for (var k = 0; k <= 4; k++){
      var v = min + span*k/4, y = Y(v);
      g.push('<line x1="'+L+'" x2="'+(W-R)+'" y1="'+y.toFixed(1)+'" y2="'+y.toFixed(1)+'" stroke="#1b2836" stroke-width="1"/>');
      g.push('<text x="'+(L-7)+'" y="'+(y+3.5).toFixed(1)+'" text-anchor="end" font-family="ui-monospace,monospace" font-size="10" fill="#6f8598">'+short(v)+'</text>');
    }
    function path(key){
      return rows.map(function(r,i){ return (i?"L":"M")+X(i).toFixed(1)+" "+Y(r[key]).toFixed(1); }).join(" ");
    }
    var dots = function(key, col){
      return rows.map(function(r,i){ return '<circle cx="'+X(i).toFixed(1)+'" cy="'+Y(r[key]).toFixed(1)+'" r="2.4" fill="'+col+'"/>'; }).join("");
    };
    var marks = "";
    rows.forEach(function(r,i){
      if (n <= 8 || (i+1) % 2 === 1 || i === n-1){
        marks += '<text x="'+X(i).toFixed(1)+'" y="'+(H-8)+'" text-anchor="middle" font-size="10" fill="#6f8598">Y'+r.y+'</text>';
      }
    });
    var beMark = "";
    if (be){
      var bx = X(be-1);
      beMark = '<line x1="'+bx.toFixed(1)+'" x2="'+bx.toFixed(1)+'" y1="'+T+'" y2="'+(T+ih)+'" stroke="#6f8598" stroke-width="1" stroke-dasharray="4 4"/>'
             + '<text x="'+(Math.min(bx+4, W-64)).toFixed(1)+'" y="'+(T+11)+'" font-size="10" fill="#9db0c0">손익분기 '+be+'</text>';
    }
    svg.innerHTML = '<g>'+g.join("")+'</g>'+beMark
      + '<path d="'+path("rentNC")+'" fill="none" stroke="#5eead4" stroke-width="2.4" stroke-linejoin="round"/>'
      + '<path d="'+path("buyNC")+'" fill="none" stroke="#f5c26b" stroke-width="2.4" stroke-linejoin="round"/>'
      + dots("rentNC","#5eead4") + dots("buyNC","#f5c26b") + marks
      + '<line x1="'+L+'" x2="'+(W-R)+'" y1="'+(T+ih)+'" y2="'+(T+ih)+'" stroke="#2b3d4d" stroke-width="1"/>';
  }
  function barChart(rows){
    var svg = $("barChart");
    var W = Math.max(300, Math.round(svg.getBoundingClientRect().width) || 700);
    var H = W < 480 ? 230 : 250;
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    var L = W < 420 ? 46 : 56, R = 10, T = 14, B = 26;
    var iw = W-L-R, ih = H-T-B, n = rows.length;
    var max = 0;
    rows.forEach(function(r){ max = Math.max(max, r.buyOut, r.rentOut); });
    max = niceMax(max*1.05);
    var slot = iw/n, bw = Math.max(4, Math.min(26, slot*0.32));
    var g = [];
    for (var k = 0; k <= 3; k++){
      var v = max*k/3, y = T + ih*(1-k/3);
      g.push('<line x1="'+L+'" x2="'+(W-R)+'" y1="'+y.toFixed(1)+'" y2="'+y.toFixed(1)+'" stroke="#1b2836"/>');
      g.push('<text x="'+(L-7)+'" y="'+(y+3.5).toFixed(1)+'" text-anchor="end" font-size="10" font-family="ui-monospace,monospace" fill="#6f8598">'+short(v)+'</text>');
    }
    var bars = "", marks = "";
    rows.forEach(function(r,i){
      var cx = L + slot*(i+0.5);
      var hb = ih*r.buyOut/max, hr = ih*r.rentOut/max;
      bars += '<rect x="'+(cx-bw-1).toFixed(1)+'" y="'+(T+ih-hb).toFixed(1)+'" width="'+bw.toFixed(1)+'" height="'+hb.toFixed(1)+'" rx="2" fill="#f5c26b" opacity=".9"><title>'+r.y+' buying: AED '+nf.format(Math.round(r.buyOut))+'</title></rect>';
      bars += '<rect x="'+(cx+1).toFixed(1)+'" y="'+(T+ih-hr).toFixed(1)+'" width="'+bw.toFixed(1)+'" height="'+hr.toFixed(1)+'" rx="2" fill="#5eead4" opacity=".9"><title>'+r.y+' renting: AED '+nf.format(Math.round(r.rentOut))+'</title></rect>';
      if (n <= 10 || i % 2 === 0) marks += '<text x="'+cx.toFixed(1)+'" y="'+(H-8)+'" text-anchor="middle" font-size="10" fill="#6f8598">Y'+r.y+'</text>';
    });
    svg.innerHTML = g.join("") + bars + marks
      + '<line x1="'+L+'" x2="'+(W-R)+'" y1="'+(T+ih)+'" y2="'+(T+ih)+'" stroke="#2b3d4d"/>';
  }

  /* ---------- render ---------- */
  function render(){
    var s = read(), r = compute(s), last = r.rows[r.rows.length-1];
    var emName = s.emirate === "dubai" ? "Dubai" : "Abu Dhabi";

    $("modeNote").textContent = emName + " · " + s.years + (s.years === 1 ? " year" : " years");
    $("yearsOut").textContent = s.years + (s.years === 1 ? " year" : " years");
    $("downNote").textContent = money(r.down);
    $("svcNote").textContent = money(s.svc*s.area) + "/yr";
    $("payNote").textContent = money(r.pay) + "/mo";
    $("payDisp").value = nf.format(Math.round(r.pay));
    $("ltvNote").textContent = Math.round(100 - s.down) + "% mortgage";
    $("yieldNote").textContent = s.price > 0 ? (s.rent/s.price*100).toFixed(2) + "% of price" : "—";

    if (r.be === 1){
      $("beYear").textContent = "1년차";
      $("beNote").innerHTML = "이 숫자로는 <b>첫해</b>부터 매수가 앞섭니다.";
    } else if (r.be){
      $("beYear").textContent = "Year " + r.be;
      $("beNote").innerHTML = "매수의 누적 순비용이 <b>" + r.be + "년차</b>에 전세 아래로 내려갑니다. 그전까지는 전세가 앞섭니다.";
    } else {
      $("beYear").textContent = "No crossover";
      $("beNote").innerHTML = "이 숫자로는 <b>" + s.years + "년 내내</b> 전세가 앞섭니다. 가격을 낮추거나 월세를 올리거나 가격 상승률을 낮춰 보세요.";
    }

    $("cashDay").textContent = money(r.c0);
    $("cashNote").textContent = money(r.down) + " 계약금 + " + money(r.acq.total) + " 수수료 (" + (s.price>0?(r.acq.total/s.price*100).toFixed(1):"0") + "%)";

    $("nwBuy").textContent = money(last.equity);
    $("nwRent").textContent = money(last.portfolio);
    $("nwBuyNote").textContent = "집값 " + short(last.value) + " − 대출 " + short(last.bal) + " − 매도 비용";
    $("nwRentNote").textContent = last.portfolio >= 0
      ? "계약금과 수수료를 투자, " + s.invest + "%"
      : "월세가 계약금을 모두 써 버렸고 " + money(-last.portfolio) + " more";
    document.querySelector("#tileBuy .k").textContent = "매수 순자산, " + s.years;
    document.querySelector("#tileRent .k").textContent = "전세 순자산, " + s.years;
    var nwDiff = last.equity - last.portfolio;
    $("tileBuy").className = "tile " + (nwDiff >= 0 ? "pos" : "");
    $("tileRent").className = "tile " + (nwDiff < 0 ? "pos" : "");

    var ownCost = r.rows[0].int + r.rows[0].svc + r.rows[0].maint;
    $("ownPct").textContent = s.price > 0 ? (ownCost/s.price*100).toFixed(2) + "%" : "—";
    $("rentPct").textContent = s.price > 0 ? (s.rent/s.price*100).toFixed(2) + "%" : "—";
    $("gap").textContent = money(Math.abs(last.rentNC - last.buyNC));
    $("gapNote").innerHTML = (last.rentNC > last.buyNC ? "매수가 앞서는 시점: " : "전세가 앞서는 시점: ") + s.years + " years";

    lineChart(r.rows, r.be);
    barChart(r.rows);

    /* table */
    var html = "";
    r.rows.forEach(function(row){
      var ahead = row.buyNC <= row.rentNC
        ? '<span class="pill buy">매수 ' + short(Math.abs(row.rentNC - row.buyNC)) + '</span>'
        : '<span class="pill rent">전세 ' + short(Math.abs(row.rentNC - row.buyNC)) + '</span>';
      html += '<tr><td>Year ' + row.y + '</td>'
        + '<td class="num buycol">' + nf.format(Math.round(row.cumInt)) + '</td>'
        + '<td class="num buycol">' + nf.format(Math.round(row.cumSvc + row.cumMaint)) + '</td>'
        + '<td class="num buycol">' + signed(row.value - s.price, "+") + '</td>'
        + '<td class="num buycol">' + signed(row.buyNC) + '</td>'
        + '<td class="num rentcol">' + nf.format(Math.round(row.cumRent)) + '</td>'
        + '<td class="num rentcol">' + signed(row.earned, "−") + '</td>'
        + '<td class="num rentcol">' + signed(row.rentNC) + '</td>'
        + '<td>' + ahead + '</td></tr>';
    });
    $("yearRows").innerHTML = html;

    /* verdict */
    var v = "";
    var rentSide = last.portfolio >= 0
      ? "전세 비용 " + money(last.rentNC) + " 이고 남는 돈 " + money(last.portfolio) + " invested"
      : "전세 비용 " + money(last.rentNC) + " 이고, 월세가 남겨 둔 계약금과 " + money(-last.portfolio) + " more";
    if (r.be){
      v = '<b>' + emName + ', ' + s.years + ' 년:</b> 매수는 회수 불가 비용 ' + money(last.buyNC)
        + ' 를 내고 지분 ' + money(last.equity) + ' 을 남깁니다. ' + rentSide
        + '. 매수가 <b>' + money(nwDiff) + '</b> 앞서고 기간은 ' + s.years + ' 년입니다 — 가정한 대로 가격이 움직인다면.';
    } else {
      v = '<b>' + emName + ', ' + s.years + ' 년:</b> 전세가 ' + money(Math.abs(nwDiff))
        + ' 앞섭니다. 매수가 따라잡으려면 가격이 오르거나 월세가 더 빨리 오르거나 금리가 내려야 합니다.';
    }
    $("verdict").innerHTML = v;

    /* golden visa */
    var paid = r.down + (r.loan - last.bal);
    var gvTitle = "골든비자: ", gvText = "", cls = "gv";
    if (s.price >= 2000000 && paid >= 2000000){
      gvTitle += "두 해석 모두 AED 2,000,000 충족";
      gvText = "가격이 연방 기준을 넘고, 부동산에 들어간 내 돈도 "
        + nf.format(Math.round(paid)) + "년차에 AED " + s.years + " 에 도달합니다 — DLD 페이지의 납입액 문구도 충족합니다. 은행 확인서, 등기부, 의료보험이 여전히 파일을 좌우합니다.";
    } else if (s.price >= 2000000){
      gvTitle += "가액 판정 충족, 납입액 AED " + nf.format(Math.round(paid));
      gvText = "At " + money(s.price) + " 부동산이 ICP·GDRFA가 적용하는 AED 2,000,000 가액 판정을 넘고 UAE 은행 대출도 허용됩니다. 다만 DLD 투자자 페이지는 담보 매수자에게 AED 2,000,000 납입을 보여 주는 은행 확인서를 요구하고, "
        + nf.format(Math.round(2000000 - paid)) + "년차에 " + s.years + " 모자랍니다. 이 해석에 기대기 전에 DLD에 어느 기준인지 확인하세요.";
      cls = "gv warn";
    } else {
      gvTitle += "AED " + nf.format(Math.round(2000000 - s.price)) + " 기준 미달";
      gvText = "연방 기준은 본인 명의 부동산 가액 AED 2,000,000이고 두 채 이상 합산, UAE 은행 담보도 인정됩니다. " + money(s.price)
        + " 이 집 하나로는 미달입니다.";
      cls = "gv no";
    }
    $("gvTitle").textContent = gvTitle;
    $("gvText").textContent = gvText;
    $("gv").className = cls;
  }

  /* ---------- share link ---------- */
  function syncUrl(){
    var s = read();
    var q = new URLSearchParams();
    q.set("e", s.emirate); q.set("p", s.price); q.set("r", s.rent); q.set("y", s.years);
    q.set("d", s.down); q.set("i", s.rate); q.set("t", s.term); q.set("s", s.svc);
    q.set("a", s.area); q.set("m", s.maint); q.set("g", s.growth); q.set("rg", s.rentG);
    q.set("o", s.invest); q.set("sf", s.sell); q.set("bp", s.bankPct); q.set("vf", s.valFee);
    q.set("mf", s.muni ? 1 : 0);
    try { history.replaceState(null, "", location.pathname + "?" + q.toString()); } catch(e){}
    return location.href;
  }
  function loadUrl(){
    var q = new URLSearchParams(location.search);
    if (!q.has("p")) return;
    var set = function(id, key){ if (q.has(key)) $(id).value = q.get(key); };
    set("price","p"); set("rent","r"); set("hold","y"); set("down","d"); set("rate","i");
    set("term","t"); set("svc","s"); set("area","a"); set("maint","m"); set("growth","g");
    set("rentGrowth","rg"); set("invest","o"); set("sell","sf"); set("bankPct","bp"); set("valFee","vf");
    if (q.get("e") === "abudhabi") state.emirate = "abudhabi";
    if (q.get("mf") === "0") state.muni = false;
  }
  function toast(msg){
    var t = $("toast"); t.textContent = msg; t.className = "toast on";
    setTimeout(function(){ t.className = "toast"; }, 2200);
  }

  /* ---------- wire up ---------- */
  function syncControls(){
    document.querySelectorAll("[data-em]").forEach(function(b){
      b.setAttribute("aria-pressed", String(b.getAttribute("data-em") === state.emirate));
    });
    $("muniTog").setAttribute("aria-checked", String(state.muni));
  }
  function setEmirate(em){
    state.emirate = em;
    syncControls();
    render();
  }
  document.querySelectorAll("[data-em]").forEach(function(b){
    b.addEventListener("click", function(){ setEmirate(b.getAttribute("data-em")); });
  });
  document.querySelectorAll("[data-yield]").forEach(function(b){
    b.addEventListener("click", function(){
      var pct = parseFloat(b.getAttribute("data-yield"));
      var p = num("price", 0, 100000000, 2000000);
      $("rent").value = Math.round(p*pct/100);
      document.querySelectorAll("[data-yield]").forEach(function(o){ o.setAttribute("aria-pressed","false"); });
      b.setAttribute("aria-pressed","true");
      render();
    });
  });
  var ids = ["price","rent","hold","down","rate","term","svc","area","maint","growth","rentGrowth","invest","sell","bankPct","valFee"];
  ids.forEach(function(id){
    var el = $(id);
    el.addEventListener("input", render);
    el.addEventListener("change", render);
  });
  $("muniTog").addEventListener("click", function(){
    state.muni = this.getAttribute("aria-checked") !== "true";
    this.setAttribute("aria-checked", String(state.muni));
    render();
  });
  $("shareBtn").addEventListener("click", function(){
    var url = syncUrl();
    if (navigator.share){ navigator.share({title:"두바이·아부다비 전세 vs 매수", url:url}).catch(function(){}); }
    else { copy(url); }
  });
  $("copyBtn").addEventListener("click", function(){ copy(syncUrl()); });
  function copy(txt){
    if (navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(txt).then(function(){ toast("링크 복사됨"); }, function(){ toast("복사 실패"); });
    } else {
      var ta = document.createElement("textarea"); ta.value = txt; document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); toast("링크 복사됨"); } catch(e){ toast("복사 실패"); }
      document.body.removeChild(ta);
    }
  }

  loadUrl();
  syncControls();
  render();
  var rt;
  window.addEventListener("resize", function(){ clearTimeout(rt); rt = setTimeout(render, 140); });
  $("year").textContent = new Date().getFullYear();
})();
