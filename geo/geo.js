/* GEO / AEO AI-readiness checker + file generator
   Everything runs in the browser. Nothing you paste is uploaded or stored. */
(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };
  var PLACEHOLDER = "GUMROAD_CHECKOUT_URL";

  /* ────────────────────────── rubric ────────────────────────── */
  var CHECKS = [
    { id: "robots",  pts: 8,  group: "access", title: "robots.txt is published",
      desc: "A readable text file at your domain root." },
    { id: "aibots",  pts: 12, group: "access", title: "AI search crawlers are allowed",
      desc: "OAI-SearchBot, ClaudeBot, Claude-SearchBot, PerplexityBot, GPTBot, Googlebot." },
    { id: "llms",    pts: 14, group: "access", title: "llms.txt follows the spec",
      desc: "H1 title, blockquote summary, at least one H2 section with real links." },
    { id: "sitemap", pts: 6,  group: "access", title: "Sitemap declared",
      desc: "A Sitemap: line in robots.txt pointing at your XML sitemap." },
    { id: "h1",      pts: 10, group: "page", title: "One clear semantic H1",
      desc: "Exactly one h1, written in the words a buyer would use." },
    { id: "schema",  pts: 10, group: "page", title: "JSON-LD structured data",
      desc: "Valid application/ld+json with a real schema.org type." },
    { id: "faq",     pts: 8,  group: "page", title: "FAQ / Q&A markup",
      desc: "FAQPage schema with questions, or matching visible Q&A blocks." },
    { id: "meta",    pts: 8,  group: "page", title: "Title and description tuned",
      desc: "Title 15–60 characters, description 50–160, both specific." },
    { id: "og",      pts: 6,  group: "page", title: "Open Graph and Twitter cards",
      desc: "The preview an assistant shows when it links to you." },
    { id: "canon",   pts: 5,  group: "page", title: "Canonical URL and language",
      desc: "A canonical link and a non-empty lang attribute." },
    { id: "content", pts: 7,  group: "page", title: "Answer text in the HTML",
      desc: "300+ words a parser can read without running JavaScript." },
    { id: "fresh",   pts: 6,  group: "page", title: "Freshness signal",
      desc: "dateModified, a modified meta tag, or a visible updated date." }
  ];

  var REAL_TYPES = ["Organization", "LocalBusiness", "Corporation", "Person", "OnlineBusiness",
    "ProfessionalService", "Store", "Restaurant", "Service", "Product", "Offer", "Article",
    "NewsArticle", "BlogPosting", "HowTo", "FAQPage", "WebSite", "SoftwareApplication",
    "WebApplication", "Course", "Event", "MedicalBusiness", "RealEstateAgent", "TravelAgency"];

  var BOTS = [
    { key: "oai-searchbot", label: "OAI-SearchBot", role: "ChatGPT search" },
    { key: "perplexitybot", label: "PerplexityBot", role: "Perplexity answers" },
    { key: "claudebot", label: "ClaudeBot", role: "Claude + Claude search" },
    { key: "claude-searchbot", label: "Claude-SearchBot", role: "Claude search" },
    { key: "gptbot", label: "GPTBot", role: "OpenAI training" },
    { key: "googlebot", label: "Googlebot", role: "Google + AI Overviews" }
  ];

  /* ────────────────────────── helpers ────────────────────────── */
  function one(sel, root) { return (root || document).querySelector(sel); }
  function all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function words(s) { return (s || "").trim().split(/\s+/).filter(Boolean).length; }
  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
  function round(n, d) { var p = Math.pow(10, d || 0); return Math.round(n * p) / p; }

  /* ────────────────────────── robots parsing ────────────────────────── */
  function parseRobots(txt) {
    var groups = [], sitemaps = [], cur = null;
    (txt || "").split(/\r?\n/).forEach(function (raw) {
      var line = raw.replace(/#.*$/, "").trim();
      if (!line) return;
      var m = line.match(/^([A-Za-z][A-Za-z-]*)\s*:\s*(.*)$/);
      if (!m) return;
      var key = m[1].toLowerCase(), val = m[2].trim();
      if (key === "user-agent") {
        if (!cur || cur.rules.length) { cur = { agents: [], rules: [] }; groups.push(cur); }
        cur.agents.push(val.toLowerCase().replace(/\/.*$/, ""));
      } else if (key === "allow" || key === "disallow") {
        if (cur) cur.rules.push({ type: key, path: val });
      } else if (key === "sitemap") {
        if (val) sitemaps.push(val);
      }
    });
    return { groups: groups, sitemaps: sitemaps };
  }

  function botVerdict(parsed, bot) {
    var own = parsed.groups.filter(function (g) {
      return g.agents.indexOf(bot) !== -1;
    });
    var applied = own.length ? own : parsed.groups.filter(function (g) { return g.agents.indexOf("*") !== -1; });
    var scope = own.length ? "own" : (applied.length ? "star" : "none");
    var blocked = false, hit = null;
    applied.forEach(function (g) {
      g.rules.forEach(function (r) {
        if (r.path === "/" || r.path === "/*" || r.path === "") {
          if (r.type === "disallow" && (r.path === "/" || r.path === "/*")) { blocked = true; hit = r.path; }
        }
      });
    });
    return { blocked: blocked, scope: scope, hit: hit };
  }

  /* ────────────────────────── llms.txt parsing ────────────────────────── */
  function parseLlms(txt) {
    var lines = (txt || "").replace(/^\uFEFF/, "").split(/\r?\n/);
    var firstIdx = -1;
    for (var i = 0; i < lines.length; i++) { if (lines[i].trim()) { firstIdx = i; break; } }
    if (firstIdx < 0) return { h1: false, quote: false, sections: 0, sectionsWithLinks: 0, links: 0 };
    var h1 = /^#\s+\S/.test(lines[firstIdx]);
    var quote = false, sections = 0, sectionsWithLinks = 0, links = 0, curLinks = 0;
    for (var j = firstIdx + 1; j < lines.length; j++) {
      var l = lines[j];
      if (/^##\s+/.test(l)) {
        if (sections > 0 && curLinks > 0) sectionsWithLinks++;
        sections++; curLinks = 0;
      } else {
        var m = l.match(/\[[^\]]+\]\(([^)\s]+)\)/g);
        if (m) { curLinks += m.length; links += m.length; }
        if (!quote && /^>\s*\S/.test(l) && sections === 0) quote = true;
      }
    }
    if (sections > 0 && curLinks > 0) sectionsWithLinks++;
    return { h1: h1, quote: quote, sections: sections, sectionsWithLinks: sectionsWithLinks, links: links };
  }

  /* ────────────────────────── HTML analysis ────────────────────────── */
  function textOf(el) {
    var c = el.cloneNode(true);
    all("br", c).forEach(function (b) {
      b.parentNode.replaceChild(document.createTextNode(" "), b);
    });
    return c.textContent.replace(/\s+/g, " ").trim();
  }

  function analyseHtml(html) {
    var doc = new DOMParser().parseFromString(html, "text/html");
    var head = doc.head || doc.documentElement;
    var body = doc.body || doc.documentElement;

    var title = (doc.querySelector("title") || {}).textContent || "";
    title = title.trim();
    var metaDesc = (doc.querySelector('meta[name="description"]') || {}).getAttribute
      ? (doc.querySelector('meta[name="description"]').getAttribute("content") || "").trim() : "";

    var h1s = all("h1", body).map(textOf).filter(Boolean);

    var og = {
      "og:title": (doc.querySelector('meta[property="og:title"]') || {}).content || "",
      "og:description": (doc.querySelector('meta[property="og:description"]') || {}).content || "",
      "og:image": (doc.querySelector('meta[property="og:image"]') || {}).content || "",
      "twitter:card": (doc.querySelector('meta[name="twitter:card"]') || {}).content || ""
    };

    var canonical = (doc.querySelector('link[rel="canonical"]') || {}).href || "";
    var lang = (doc.documentElement.getAttribute("lang") || "").trim();

    var ldNodes = [], ldRaw = 0, ldErrors = 0, types = [];
    all('script[type="application/ld+json"]', doc).forEach(function (s) {
      ldRaw++;
      try {
        var data = JSON.parse(s.textContent);
        var stack = [data];
        while (stack.length) {
          var n = stack.pop();
          if (!n || typeof n !== "object") continue;
          if (Array.isArray(n)) { n.forEach(function (x) { stack.push(x); }); continue; }
          if (n["@graph"]) stack.push(n["@graph"]);
          if (n["@type"]) {
            var ts = Array.isArray(n["@type"]) ? n["@type"] : [n["@type"]];
            ts.forEach(function (t) { if (typeof t === "string") types.push(t); });
          }
          if (n.mainEntity) stack.push(n.mainEntity);
          if (n["@context"] === undefined) { /* keep walking structure below */ }
        }
        ldNodes.push(data);
      } catch (e) { ldErrors++; }
    });

    var schemaOrg = false;
    all('script[type="application/ld+json"]', doc).forEach(function (s) {
      if (/schema\.org/.test(s.textContent)) schemaOrg = true;
    });

    var faqQuestions = 0;
    (function walk(node) {
      if (!node || typeof node !== "object") return;
      if (Array.isArray(node)) { node.forEach(walk); return; }
      var t = node["@type"];
      var isFaq = Array.isArray(t) ? t.indexOf("FAQPage") !== -1 : t === "FAQPage";
      if (isFaq && Array.isArray(node.mainEntity)) faqQuestions = Math.max(faqQuestions, node.mainEntity.length);
      Object.keys(node).forEach(function (k) { if (typeof node[k] === "object") walk(node[k]); });
    })(ldNodes);

    var qHeadings = all("h2, h3", body).filter(function (h) { return /\?\s*$/.test(h.textContent.trim()); }).length;
    var detailsPairs = all("details summary", body).length;

    var clone = body.cloneNode(true);
    all("script, style, noscript, svg", clone).forEach(function (n) { n.remove && n.remove(); });
    var text = (clone.textContent || "").replace(/\s+/g, " ").trim();
    var wordCount = words(text);

    var fresh = { strong: false, weak: false, src: "" };
    var metaDates = ['meta[property="article:modified_time"]', 'meta[property="article:published_time"]',
      'meta[property="og:updated_time"]', 'meta[name="last-modified"]', 'meta[itemprop="dateModified"]'];
    metaDates.forEach(function (sel) {
      var el = doc.querySelector(sel);
      if (el && (el.content || "").trim()) { fresh.strong = true; fresh.src = sel; }
    });
    if (!fresh.strong) {
      var hasDateProp = false;
      (function walk2(node) {
        if (!node || typeof node !== "object" || hasDateProp) return;
        if (Array.isArray(node)) { node.forEach(walk2); return; }
        if (node.dateModified || node.datePublished) { hasDateProp = true; return; }
        Object.keys(node).forEach(function (k) { if (typeof node[k] === "object") walk2(node[k]); });
      })(ldNodes);
      if (hasDateProp) { fresh.strong = true; fresh.src = "JSON-LD date"; }
    }
    if (!fresh.strong) {
      var timeEl = doc.querySelector("time[datetime]");
      if (timeEl) { fresh.strong = true; fresh.src = "time[datetime]"; }
    }
    if (!fresh.strong) {
      if (/(updated|last updated|reviewed|published)\s*[:\-–]?\s*(19|20)\d{2}/i.test(text)) {
        fresh.weak = true; fresh.src = "visible date text";
      }
    }

    var scriptsWithBody = all("script", doc).length;

    return {
      title: title, metaDesc: metaDesc, h1s: h1s, og: og, canonical: canonical, lang: lang,
      ldRaw: ldRaw, ldErrors: ldErrors, types: types, schemaOrg: schemaOrg,
      faqQuestions: faqQuestions, qHeadings: qHeadings, detailsPairs: detailsPairs,
      wordCount: wordCount, fresh: fresh, scripts: scriptsWithBody,
      questionForms: doc.querySelectorAll("form").length
    };
  }

  /* ────────────────────────── scoring ────────────────────────── */
  function evaluate(input) {
    var hasHtml = !!(input.html && input.html.trim().length > 40);
    var hasRobots = !!(input.robots && input.robots.trim().length > 3);
    var hasLlms = !!(input.llms && input.llms.trim().length > 10);
    var page = hasHtml ? analyseHtml(input.html) : null;
    var robots = hasRobots ? parseRobots(input.robots) : null;
    var llms = hasLlms ? parseLlms(input.llms) : null;

    var out = {};
    var notes = {};

    /* 1 robots */
    if (!hasRobots) { out.robots = { r: null, note: "no robots.txt pasted", fix: 1 }; }
    else if (/^\s*</.test(input.robots)) {
      out.robots = { r: 0.3, note: "the file starts with an HTML tag — that is a 404 page, not a robots.txt" };
    } else {
      out.robots = { r: 1, note: robots.groups.length + " user-agent group" + (robots.groups.length === 1 ? "" : "s") + " found" };
    }

    /* 2 ai bots */
    if (!hasRobots) { out.aibots = { r: null, note: "needs robots.txt" }; }
    else {
      var allowed = [], blocked = [];
      BOTS.forEach(function (b) {
        var v = botVerdict(robots, b.key);
        (v.blocked ? blocked : allowed).push(b.label);
      });
      out.aibots = {
        r: allowed.length / BOTS.length,
        note: allowed.length + " of " + BOTS.length + " AI/search crawlers allowed",
        allowed: allowed, blocked: blocked
      };
    }

    /* 3 llms */
    if (!hasLlms) { out.llms = { r: null, note: "no llms.txt pasted — most sites don't have one yet" }; }
    else {
      var lr = 0;
      if (llms.h1) lr += 0.4;
      if (llms.quote) lr += 0.2;
      if (llms.sectionsWithLinks > 0) lr += 0.4;
      var bits = [];
      bits.push(llms.h1 ? "title ok" : "no H1 title");
      bits.push(llms.quote ? "summary ok" : "no blockquote summary");
      bits.push(llms.sectionsWithLinks > 0 ? llms.links + " links in " + llms.sectionsWithLinks + " section(s)" : "no H2 section with links");
      out.llms = { r: lr, note: bits.join(" · ") };
    }

    /* 4 sitemap */
    if (!hasRobots) { out.sitemap = { r: null, note: "needs robots.txt" }; }
    else {
      out.sitemap = robots.sitemaps.length
        ? { r: 1, note: robots.sitemaps.length + " sitemap declared: " + robots.sitemaps[0] }
        : { r: 0, note: "no Sitemap: line" };
    }

    if (!page) {
      ["h1", "schema", "faq", "meta", "og", "canon", "content", "fresh"].forEach(function (k) {
        out[k] = { r: null, note: "needs the page HTML" };
      });
      return { scored: out, page: null };
    }

    /* 5 h1 */
    var h1n = page.h1s.length;
    if (h1n === 1) {
      out.h1 = words(page.h1s[0]) >= 3
        ? { r: 1, note: "one h1: “" + trim(page.h1s[0], 70) + "”" }
        : { r: 0.5, note: "one h1, but only “" + trim(page.h1s[0], 40) + "” — too thin to describe the page" };
    } else if (h1n === 0) {
      out.h1 = { r: 0, note: "no h1 at all" };
    } else {
      out.h1 = { r: 0.5, note: h1n + " h1s on one page — parsers can't tell which one is the subject" };
    }

    /* 6 schema */
    if (page.ldRaw === 0) { out.schema = { r: 0, note: "no application/ld+json block" }; }
    else if (page.ldErrors && !page.types.length) {
      out.schema = { r: 0.3, note: "JSON-LD present but it does not parse as JSON" };
    } else {
      var hasReal = page.types.some(function (t) { return REAL_TYPES.indexOf(t) !== -1; });
      var r = hasReal ? 1 : (page.schemaOrg ? 0.7 : 0.45);
      if (page.ldErrors) r = Math.min(r, 0.7);
      out.schema = { r: r, note: page.types.length ? page.types.slice(0, 4).join(", ") : "JSON-LD without a recognised @type", types: page.types };
    }

    /* 7 faq */
    if (page.faqQuestions >= 2) out.faq = { r: 1, note: "FAQPage with " + page.faqQuestions + " questions" };
    else if (page.faqQuestions === 1) out.faq = { r: 0.7, note: "FAQPage with a single question" };
    else if (page.detailsPairs >= 2) out.faq = { r: 0.6, note: page.detailsPairs + " visible Q&A blocks, no FAQPage schema" };
    else if (page.qHeadings >= 2) out.faq = { r: 0.5, note: page.qHeadings + " question headings, no FAQPage schema" };
    else out.faq = { r: 0, note: "no FAQ schema and no question-and-answer blocks" };

    /* 8 meta */
    var tl = page.title.length, dl = page.metaDesc.length, mr = 0, mb = [];
    if (tl === 0) mb.push("no <title>");
    else if (tl < 15) { mr += 0.2; mb.push("title only " + tl + " characters"); }
    else if (tl > 60) { mr += 0.25; mb.push("title " + tl + " characters, cut in results"); }
    else { mr += 0.5; mb.push("title " + tl + " characters"); }
    if (dl === 0) mb.push("no meta description");
    else if (dl < 50) { mr += 0.2; mb.push("description " + dl + " characters, thin"); }
    else if (dl > 160) { mr += 0.25; mb.push("description " + dl + " characters, truncated"); }
    else { mr += 0.5; mb.push("description " + dl + " characters"); }
    out.meta = { r: mr, note: mb.join(" · ") };

    /* 9 og */
    var ogHave = Object.keys(page.og).filter(function (k) { return (page.og[k] || "").trim(); });
    var ogMissing = Object.keys(page.og).filter(function (k) { return !(page.og[k] || "").trim(); });
    out.og = {
      r: ogHave.length / 4,
      note: ogHave.length + " of 4 tags" + (ogMissing.length ? " · missing " + ogMissing.join(", ") : ""),
      missing: ogMissing
    };

    /* 10 canonical + lang */
    var cr = 0, cb = [];
    if (page.canonical) { cr += 0.5; cb.push("canonical set"); } else cb.push("no canonical link");
    if (page.lang) { cr += 0.5; cb.push("lang=\"" + page.lang + "\""); } else cb.push("no lang attribute");
    out.canon = { r: cr, note: cb.join(" · ") };

    /* 11 content */
    var wc = page.wordCount, wr;
    if (wc >= 300) wr = 1; else if (wc >= 150) wr = 0.5; else wr = 0;
    out.content = { r: wr, note: wc + " words of readable text in the HTML", words: wc, scripts: page.scripts };

    /* 12 freshness */
    if (page.fresh.strong) out.fresh = { r: 1, note: "date found via " + page.fresh.src };
    else if (page.fresh.weak) out.fresh = { r: 0.5, note: "only a visible date in the text" };
    else out.fresh = { r: 0, note: "no date anywhere in the markup" };

    return { scored: out, page: page };
  }

  function trim(s, n) { s = String(s || ""); return s.length > n ? s.slice(0, n - 1) + "…" : s; }

  /* ────────────────────────── rendering the score ────────────────────────── */
  var lastResult = null;

  function render(result, meta) {
    var scored = result.scored;
    var earned = 0, possible = 0, na = [];
    CHECKS.forEach(function (c) {
      var s = scored[c.id];
      if (!s || s.r === null || s.r === undefined) { na.push(c); return; }
      earned += c.pts * s.r;
      possible += c.pts;
    });
    var score = possible ? Math.round(earned / possible * 100) : null;
    lastResult = { score: score, earned: earned, possible: possible, scored: scored, na: na, meta: meta };

    $("scoreEmpty").hidden = true;
    $("scoreResult").hidden = false;

    var num = $("scoreNum2"), fill = $("gaugeFill2");
    num.textContent = score === null ? "–" : String(score);
    var C = 2 * Math.PI * 52;
    fill.setAttribute("stroke-dasharray", C.toFixed(2));
    fill.style.strokeDashoffset = String(C - C * ((score || 0) / 100));
    fill.setAttribute("class", "gauge-fill " + (score >= 85 ? "top" : score >= 65 ? "good" : score >= 40 ? "mid" : "low"));

    var grade = $("grade"), summary = $("scoreSummary"), foot = $("scoreFoot");
    if (score === null) {
      grade.textContent = "Nothing to score yet";
      summary.textContent = "Paste your page HTML (and files, if you have them) and run the audit again.";
      foot.textContent = "";
    } else {
      var g = score >= 85 ? ["AI-ready", "var(--green)"] : score >= 65 ? ["Solid base, fixable gaps", "var(--teal)"] : score >= 40 ? ["Half visible", "var(--amber)"] : ["Invisible to AI search", "var(--red)"];
      grade.textContent = g[0];
      grade.style.color = g[1];
      summary.textContent = bandText(score, earned, possible);
      foot.textContent = na.length
        ? "Not scored: " + na.map(function (c) { return c.title; }).join(", ") + ". Paste those files to complete the picture."
        : "All twelve checks scored.";
    }

    /* group bars */
    var groups = { access: { e: 0, p: 0, label: "Access & files" }, page: { e: 0, p: 0, label: "Page structure" } };
    CHECKS.forEach(function (c) {
      var s = scored[c.id];
      if (!s || s.r === null) return;
      groups[c.group].e += c.pts * s.r; groups[c.group].p += c.pts;
    });
    var bars = $("scoreBars2");
    bars.textContent = "";
    Object.keys(groups).forEach(function (k) {
      var g = groups[k];
      if (!g.p) return;
      var li = document.createElement("li");
      var name = document.createElement("span"); name.textContent = g.label;
      var val = document.createElement("span"); val.className = "val";
      val.textContent = Math.round(g.e) + " / " + g.p;
      var bar = document.createElement("span"); bar.className = "bar";
      var i = document.createElement("i");
      var pct = g.e / g.p;
      i.style.width = Math.round(pct * 100) + "%";
      if (pct < 0.5) i.className = "none"; else if (pct < 0.85) i.className = "partial";
      bar.appendChild(i);
      li.appendChild(name); li.appendChild(val); li.appendChild(bar);
      bars.appendChild(li);
    });

    renderDetail(scored, meta);
    $("auditDetail").hidden = false;

    /* prefill the generator from what we learned, only where empty */
    if (meta && meta.url) {
      if (!$("gUrl").value.trim()) $("gUrl").value = meta.url;
      var host = "";
      try { host = new URL(meta.url).hostname.replace(/^www\./, ""); } catch (e) {}
      if (!$("gName").value.trim() && host) $("gName").value = host;
    }
    if (result.page && result.page.title) {
      if (!$("gName").value.trim()) {
        $("gName").value = result.page.title.split(/[|–—-]/)[0].trim().slice(0, 60);
      }
      if (!$("gDesc").value.trim() && result.page.metaDesc) $("gDesc").value = result.page.metaDesc;
    }
    buildOutputs();
  }

  function bandText(score, earned, possible) {
    if (score >= 85) return "An assistant can crawl, parse and quote this page. The remaining points are polish — keep the dates fresh and the FAQ answers short.";
    if (score >= 65) return "The foundation is there. A few missing files and one structural fix would take this past 85 — the list below is ranked by what costs you most.";
    if (score >= 40) return "Half of this page is invisible to AI search: something is blocking the bots, or the page tells machines almost nothing about itself. Two or three of the fixes below are usually enough to double the score.";
    return "As it stands, an AI assistant has little reason to trust or understand this page. Start with robots.txt and llms.txt — they are the cheapest points on the board and take about twenty minutes together.";
  }

  var GROUP_LABEL = { access: "How machines reach you", page: "What your page says about itself" };

  function renderDetail(scored, meta) {
    var wrap = $("checkList");
    wrap.textContent = "";
    ["access", "page"].forEach(function (gk) {
      var items = CHECKS.filter(function (c) { return c.group === gk; });
      var box = document.createElement("div"); box.className = "check-group";
      var h = document.createElement("h4");
      var t = document.createElement("span"); t.textContent = GROUP_LABEL[gk];
      var pts = document.createElement("span");
      var e = 0, p = 0;
      items.forEach(function (c) { var s = scored[c.id]; if (s && s.r !== null) { e += c.pts * s.r; p += c.pts; } });
      pts.textContent = Math.round(e) + " / " + p + " points";
      h.appendChild(t); h.appendChild(pts); box.appendChild(h);

      items.forEach(function (c) {
        var s = scored[c.id] || { r: null, note: "" };
        var status = s.r === null ? "na" : s.r >= 0.99 ? "ok" : s.r > 0 ? "partial" : "no";
        var row = document.createElement("div"); row.className = "chk";
        var top = document.createElement("div"); top.className = "chk-top";
        var ico = document.createElement("span"); ico.className = "chk-ico " + status;
        ico.textContent = status === "ok" ? "✓" : status === "partial" ? "~" : status === "no" ? "✕" : "–";
        var tt = document.createElement("div"); tt.className = "chk-title";
        var b = document.createElement("b"); b.textContent = c.title;
        var msg = document.createElement("div"); msg.className = "chk-msg"; msg.textContent = s.note || c.desc;
        tt.appendChild(b); tt.appendChild(msg);

        if (c.id === "aibots" && s.blocked && s.blocked.length) {
          var tags = document.createElement("div"); tags.className = "chk-tags";
          s.blocked.forEach(function (bb) {
            var sp = document.createElement("span"); sp.className = "bad"; sp.textContent = "blocked · " + bb; tags.appendChild(sp);
          });
          tt.appendChild(tags);
        }
        if (c.id === "og" && s.missing && s.missing.length) {
          var tg = document.createElement("div"); tg.className = "chk-tags";
          s.missing.forEach(function (m) {
            var sp = document.createElement("span"); sp.textContent = "missing " + m; tg.appendChild(sp);
          });
          tt.appendChild(tg);
        }
        if (c.id === "content" && s.scripts && s.words < 80) {
          var warn = document.createElement("div"); warn.className = "chk-fix";
          warn.textContent = "This page loads " + s.scripts + " scripts and carries almost no text — if the copy is rendered by JavaScript, AI crawlers that don't execute scripts will see an empty page.";
          tt.appendChild(warn);
        }

        var fix = document.createElement("div"); fix.className = "chk-fix";
        if (s.r !== null && s.r < 0.99) fix.innerHTML = FIX[c.id] || "";
        if (fix.innerHTML) tt.appendChild(fix);

        var pt = document.createElement("div"); pt.className = "chk-pts";
        pt.textContent = s.r === null ? "–" : round(c.pts * s.r, 1) + " / " + c.pts;

        top.appendChild(ico); top.appendChild(tt); top.appendChild(pt);
        row.appendChild(top); box.appendChild(row);
      });
      wrap.appendChild(box);
    });
  }

  var FIX = {
    robots: 'Publish <code>https://yourdomain.com/robots.txt</code> as plain text. If you use a CMS, it is usually generated — check it returns 200, not a themed 404 page.',
    aibots: 'Remove <code>Disallow: /</code> for the search crawlers in general, or give each AI bot its own group with <code>Allow: /</code>. Remember: a bot that finds a group naming it ignores your <code>User-agent: *</code> rules, so repeat any rules you want it to follow. The generator below builds this file.',
    llms: 'Add <code># Your name</code> as the first line, then a one-line <code>&gt; summary</code>, then H2 sections whose bullets are markdown links: <code>- [Page](https://…): what it covers</code>. The generator writes it from your page list.',
    sitemap: 'Add <code>Sitemap: https://yourdomain.com/sitemap.xml</code> to robots.txt and check the URL returns XML, not a 404.',
    h1: 'Use one <code>&lt;h1&gt;</code> per page, and make it the question a customer asks — “Family residence visas in Abu Dhabi, costs and timeline” rather than “Welcome”.',
    schema: 'Add one <code>&lt;script type="application/ld+json"&gt;</code> block in the head with an Organization plus your page type, and validate it by pasting the JSON into any parser. The generator writes a starting set.',
    faq: 'Add two to five real questions with 25–60 word answers, marked up as FAQPage. Answers that stand alone get lifted; answers that say “see above” do not.',
    meta: 'Write a title a stranger would click (15–60 characters) and a description that states what you do, where and for whom (50–160).',
    og: 'Add <code>og:title</code>, <code>og:description</code>, a 1200×630 <code>og:image</code> and <code>twitter:card</code>. This is the card an assistant shows when it cites you.',
    canon: 'Add <code>&lt;link rel="canonical" href="…"&gt;</code> and a page language: <code>&lt;html lang="en"&gt;</code>.',
    content: 'Move the answer into the HTML. If your copy only exists inside a JavaScript widget, put the key paragraphs and prices in the markup as well.',
    fresh: 'Put a real date on the page: <code>dateModified</code> in your JSON-LD and a visible “Updated 9 December 2026” line.'
  };

  /* ────────────────────────── input plumbing ────────────────────────── */
  function readInput() {
    return { html: $("inHtml").value, robots: $("inRobots").value, llms: $("inLlms").value };
  }

  function urlMeta() {
    var raw = $("siteUrl").value.trim();
    if (!raw) return { url: "" };
    try {
      var u = new URL(/^https?:\/\//i.test(raw) ? raw : "https://" + raw);
      return { url: u.origin + (u.pathname === "/" ? "" : u.pathname), origin: u.origin };
    } catch (e) { return { url: "" }; }
  }

  function runAudit() {
    var input = readInput();
    if (!input.html.trim() && !input.robots.trim() && !input.llms.trim()) {
      notice("warn", "Paste something first — the page source, your robots.txt, or both. “Load a sample page” fills in a realistic example.");
      return;
    }
    var meta = urlMeta();
    var result = evaluate(input);
    render(result, meta);
    document.getElementById("audit").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function notice(kind, msg) {
    var el = $("fetchNotice");
    el.className = "notice " + kind;
    el.textContent = msg;
    el.hidden = false;
  }

  /* live fetch */
  function fetchText(url) {
    var ctl = new AbortController();
    var timer = setTimeout(function () { ctl.abort(); }, 9000);
    return fetch(url, { mode: "cors", credentials: "omit", redirect: "follow", signal: ctl.signal })
      .then(function (r) {
        clearTimeout(timer);
        if (!r.ok) return { ok: false, status: r.status };
        return r.text().then(function (t) { return { ok: true, text: t }; });
      })
      .catch(function (e) {
        clearTimeout(timer);
        return { ok: false, blocked: true, timeout: e && e.name === "AbortError" };
      });
  }

  function fileCandidates(u, name) {
    var parts = u.pathname.split("/").filter(Boolean);
    var base = (u.pathname.slice(-1) === "/" || !parts.length) ? parts : parts.slice(0, -1);
    var dirs = [];
    for (var i = base.length; i > 0; i--) dirs.push("/" + base.slice(0, i).join("/"));
    dirs.push("");
    return dirs.map(function (d) { return u.origin + d + "/" + name; });
  }

  function firstValid(urls) {
    return urls.reduce(function (chain, url) {
      return chain.then(function (found) {
        if (found) return found;
        return fetchText(url).then(function (r) {
          if (r.ok && r.text.trim() && !/^\s*</.test(r.text)) return { url: url, text: r.text };
          return null;
        });
      });
    }, Promise.resolve(null));
  }

  function goLive() {
    var meta = urlMeta();
    if (!meta.url) { notice("bad", "That doesn't look like a URL. Try example.com or https://example.com/page."); return; }
    var btn = $("btnFetch");
    btn.disabled = true; btn.textContent = "Checking…";
    notice("warn", "Reading " + meta.url + " …");

    var u;
    try { u = new URL(meta.url); } catch (e) { notice("bad", "That URL didn't parse."); btn.disabled = false; btn.textContent = "Check live"; return; }

    var loaded = [], blocked = [];
    fetchText(meta.url).then(function (page) {
      if (page.ok && /<[a-z!]/i.test(page.text.slice(0, 4000))) { $("inHtml").value = page.text; loaded.push("page HTML"); }
      else blocked.push("page HTML");
      var robotsCands = fileCandidates(u, "robots.txt");
      // the host root is what crawlers actually read, so it wins when both exist
      robotsCands = [u.origin + "/robots.txt"].concat(robotsCands.filter(function (c) { return c !== u.origin + "/robots.txt"; }));
      return firstValid(robotsCands).then(function (found) {
        if (found) { $("inRobots").value = found.text; loaded.push("robots.txt @ " + found.url.replace(u.origin, "")); }
        else blocked.push("robots.txt");
        return firstValid(fileCandidates(u, "llms.txt"));
      });
    }).then(function (foundLlms) {
      if (foundLlms) { $("inLlms").value = foundLlms.text; loaded.push("llms.txt @ " + foundLlms.url.replace(u.origin, "")); }
      else blocked.push("llms.txt");
      btn.disabled = false; btn.textContent = "Check live";
      markTabs();
      if (loaded.length > 1) {
        var msg = "Loaded: " + loaded.join(", ") + ".";
        if (blocked.length) msg += " Not found or not readable: " + blocked.join(", ") + ".";
        notice(blocked.length ? "warn" : "ok", msg);
        runAudit();
      } else if (loaded.length === 1) {
        notice("warn", "Got " + loaded.join(", ") + ", but this server doesn't send a CORS header for the files, or they don't exist. Paste robots.txt and llms.txt by hand if you have them.");
        runAudit();
      } else {
        notice("bad", "This server won't let a browser read it from another domain (no CORS header), so I couldn't load anything. Open the page, press Ctrl+U (⌘+Option+U on a Mac), copy the source, and paste it into the Page HTML tab — or run geo_audit.py from a terminal.");
        setAuditTab("html");
      }
    });
  }

  /* tabs */
  function setAuditTab(which) {
    var map = { html: "paneHtml", robots: "paneRobots", llms: "paneLlms" };
    var tabs = { html: "tabHtml", robots: "tabRobots", llms: "tabLlms" };
    Object.keys(map).forEach(function (k) {
      $(map[k]).hidden = k !== which;
      $(tabs[k]).classList.toggle("is-on", k === which);
      $(tabs[k]).setAttribute("aria-selected", k === which ? "true" : "false");
    });
  }
  function markTabs() {
    all(".tab-state").forEach(function (d) {
      var f = d.getAttribute("data-for");
      var val = f === "html" ? $("inHtml").value : f === "robots" ? $("inRobots").value : $("inLlms").value;
      d.className = "tab-state " + (val.trim() ? "on" : "");
    });
  }

  /* ────────────────────────── generator ────────────────────────── */
  function pageRow(label, path, note) {
    var row = document.createElement("div"); row.className = "rep-row";
    ["label", "path", "note"].forEach(function (k, i) {
      var inp = document.createElement("input");
      inp.type = "text";
      inp.placeholder = ["Page name", "/services", "One-line note"][i];
      inp.setAttribute("data-k", k);
      inp.value = [label, path, note][i] || "";
      inp.addEventListener("input", debounce(buildOutputs, 200));
      row.appendChild(inp);
    });
    var del = document.createElement("button");
    del.type = "button"; del.className = "rep-del"; del.setAttribute("aria-label", "Remove this page"); del.textContent = "×";
    del.addEventListener("click", function () { row.remove(); buildOutputs(); });
    row.appendChild(del);
    $("pageRows").appendChild(row);
  }

  function faqRow(q, a) {
    var row = document.createElement("div"); row.className = "rep-row faq";
    var qIn = document.createElement("input"); qIn.type = "text"; qIn.placeholder = "How much does a family residence visa cost?";
    qIn.value = q || ""; qIn.setAttribute("data-k", "q");
    var del = document.createElement("button");
    del.type = "button"; del.className = "rep-del"; del.setAttribute("aria-label", "Remove this question"); del.textContent = "×";
    del.addEventListener("click", function () { row.remove(); buildOutputs(); });
    var aIn = document.createElement("textarea"); aIn.placeholder = "Answer in 25–60 words, with the number in it.";
    aIn.value = a || ""; aIn.setAttribute("data-k", "a");
    qIn.addEventListener("input", debounce(buildOutputs, 200));
    aIn.addEventListener("input", debounce(buildOutputs, 200));
    row.appendChild(qIn); row.appendChild(del); row.appendChild(aIn);
    $("faqRows").appendChild(row);
  }

  function collectPages() {
    return all("#pageRows .rep-row").map(function (r) {
      return {
        label: r.querySelector('[data-k="label"]').value.trim(),
        path: r.querySelector('[data-k="path"]').value.trim(),
        note: r.querySelector('[data-k="note"]').value.trim()
      };
    }).filter(function (p) { return p.label || p.path; });
  }
  function collectFaq() {
    return all("#faqRows .rep-row").map(function (r) {
      return { q: r.querySelector('[data-k="q"]').value.trim(), a: r.querySelector('[data-k="a"]').value.trim() };
    }).filter(function (f) { return f.q && f.a; });
  }

  function siteBase() {
    var raw = $("gUrl").value.trim() || $("siteUrl").value.trim();
    if (!raw) return "";
    try {
      var u = new URL(/^https?:\/\//i.test(raw) ? raw : "https://" + raw);
      var path = u.pathname.replace(/\/[^/]*$/, "");
      if (path === "/") path = "";
      return u.origin + path;
    } catch (e) { return ""; }
  }
  function absUrl(p) {
    var base = siteBase();
    if (!p) return "";
    if (/^https?:\/\//i.test(p)) return p;
    if (!base) return p;
    return base + (p.charAt(0) === "/" ? p : "/" + p);
  }

  function buildLlms() {
    var name = $("gName").value.trim() || "Your site name";
    var base = siteBase();
    var desc = ($("gDesc").value.trim() || "One sentence on what this site is and who it is for.").replace(/\s+/g, " ");
    var facts = $("gFacts").value.split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);
    var pages = collectPages();
    var email = $("gEmail").value.trim();
    var same = $("gSameAs").value.split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);

    var out = "# " + name + "\n\n> " + desc + "\n";
    if (base) out += "\nBase URL: " + base + "/\n";
    if (facts.length) {
      out += "\nWhat we do, in facts:\n\n";
      facts.forEach(function (f) { out += "- " + f + "\n"; });
    }
    if (pages.length) {
      out += "\n## Main pages\n\n";
      pages.forEach(function (p) {
        var url = absUrl(p.path) || base || "";
        var label = p.label || p.path;
        out += "- [" + label + "](" + (url || "/") + ")" + (p.note ? ": " + p.note : "") + "\n";
      });
    } else {
      out += "\n## Main pages\n\n- [Home](" + (base || "/") + "): start here\n";
    }
    if (email || same.length) {
      out += "\n## Contact and profiles\n\n";
      if (email) out += "- Contact: " + email + "\n";
      same.forEach(function (s) { out += "- [" + hostOf(s) + "](" + s + ")\n"; });
    }
    out += "\n## Optional\n\n- [robots.txt](" + (base || "") + "/robots.txt): crawler rules, including which AI bots may use this content\n";
    return out;
  }

  function hostOf(u) {
    try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return u; }
  }

  function buildRobots() {
    var mode = $("gRobots").value;
    var base = siteBase();
    var name = $("gName").value.trim() || "site";
    var L = [];
    L.push("# robots.txt — " + name);
    L.push("# Generated " + new Date().toISOString().slice(0, 10) + " · UAE Desk AI Search Visibility generator");
    L.push("# A crawler that finds a group naming it follows only that group, so rules are repeated where they matter.");
    L.push("");
    L.push("User-agent: *");
    L.push("Allow: /");
    L.push("");
    if (mode === "all") {
      L.push("# AI crawlers: allowed, training included.");
      ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "Claude-User",
        "PerplexityBot", "Perplexity-User", "Google-Extended", "Applebot-Extended", "Amazonbot",
        "DuckAssistBot", "CCBot", "meta-externalagent"].forEach(function (b) { L.push("User-agent: " + b); });
      L.push("Allow: /");
    } else if (mode === "search") {
      L.push("# Training crawlers: opted out. This does not affect your normal search rankings.");
      ["GPTBot", "ClaudeBot", "Google-Extended", "Applebot-Extended", "CCBot", "meta-externalagent",
        "Bytespider", "MistralAI-Training"].forEach(function (b) { L.push("User-agent: " + b); });
      L.push("Disallow: /");
      L.push("");
      L.push("# AI search and on-demand fetchers: allowed, so assistants can find and quote this site.");
      ["OAI-SearchBot", "ChatGPT-User", "Claude-SearchBot", "Claude-User", "PerplexityBot",
        "Perplexity-User", "DuckAssistBot", "Amzn-SearchBot", "Googlebot", "Bingbot", "Applebot"].forEach(function (b) { L.push("User-agent: " + b); });
      L.push("Allow: /");
      L.push("");
      L.push("# llms.txt is the machine-readable summary agents should read first.");
      L.push("# " + (base || "https://yourdomain.com") + "/llms.txt");
    } else {
      L.push("# All AI crawlers: blocked. Expect to disappear from AI answers, not just from training.");
      ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "Claude-User",
        "PerplexityBot", "Perplexity-User", "Google-Extended", "Applebot-Extended", "Amazonbot",
        "DuckAssistBot", "CCBot", "meta-externalagent"].forEach(function (b) { L.push("User-agent: " + b); });
      L.push("Disallow: /");
    }
    L.push("");
    if (base) L.push("Sitemap: " + base + "/sitemap.xml");
    else L.push("Sitemap: https://yourdomain.com/sitemap.xml");
    L.push("");
    return L.join("\n");
  }

  function buildSchema() {
    var name = $("gName").value.trim() || "Your organisation";
    var base = siteBase() || "https://yourdomain.com";
    var desc = ($("gDesc").value.trim() || "").replace(/\s+/g, " ");
    var email = $("gEmail").value.trim();
    var same = $("gSameAs").value.split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);
    var lang = $("gLang").value;
    var faq = collectFaq();
    var pages = collectPages();

    var graph = [];
    var org = { "@type": "Organization", "@id": base + "/#organization", name: name, url: base + "/" };
    if (desc) org.description = desc;
    if (email) org.email = email;
    if (same.length) org.sameAs = same;
    graph.push(org);

    var site = { "@type": "WebSite", "@id": base + "/#website", url: base + "/", name: name, inLanguage: lang, publisher: { "@id": base + "/#organization" } };
    graph.push(site);

    if (pages.length) {
      var items = pages.filter(function (p) { return p.path; }).map(function (p, i) {
        return { "@type": "SiteNavigationElement", "@id": base + "/#nav-" + (i + 1), name: p.label || p.path, url: absUrl(p.path) };
      });
      if (items.length) graph.push({ "@type": "ItemList", "@id": base + "/#nav", name: "Main pages", itemListElement: items.map(function (it, i) { return { "@type": "ListItem", position: i + 1, item: it }; }) });
    }

    if (faq.length) {
      graph.push({
        "@type": "FAQPage",
        "@id": base + "/#faq",
        mainEntity: faq.map(function (f) {
          return { "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } };
        })
      });
    }

    return JSON.stringify({ "@context": "https://schema.org", "@graph": graph }, null, 2);
  }

  var currentOut = "llms";
  function buildOutputs() {
    var txt, metaLine = "", help = "", fname = "";
    if (currentOut === "llms") {
      txt = buildLlms(); fname = "llms.txt";
      metaLine = txt.split("\n").length + " lines · plain text, UTF-8 · " + (siteBase() ? "served at " + siteBase() + "/llms.txt" : "place at your domain root as /llms.txt");
      help = "Required by the spec: the H1 line. Everything else is what agents actually read. Keep it short — the detail belongs behind the links.";
    } else if (currentOut === "robots") {
      txt = buildRobots(); fname = "robots.txt";
      var mode = $("gRobots").value;
      metaLine = "policy: " + (mode === "search" ? "AI search allowed, training disallowed" : mode === "all" ? "all AI crawlers allowed" : "all AI crawlers blocked") + " · " + txt.split("\n").length + " lines";
      help = "Merge into an existing robots.txt rather than replacing it. If your site lives on a path (github.io/user/repo/), robots.txt can only sit at the host root — check where yours is served.";
    } else {
      txt = buildSchema(); fname = "schema.json";
      var ok = true, nodes = 0;
      try { var o = JSON.parse(txt); nodes = (o["@graph"] || []).length; } catch (e) { ok = false; }
      metaLine = ok ? "valid JSON · " + nodes + " nodes · put it inside <head> in a script type=\"application/ld+json\"" : "not valid JSON — fill in more fields";
      help = "Test it by pasting the JSON into any JSON validator, then into Google's Rich Results Test. Replace the placeholder domain before you ship.";
    }
    $("outCodeInner").textContent = txt;
    $("outMeta").innerHTML = "";
    var span = document.createElement("span");
    span.textContent = metaLine;
    $("outMeta").appendChild(span);
    $("outHelp").textContent = help;
    $("btnDownload").setAttribute("data-fname", fname);
    $("btnDownload").setAttribute("data-ext", currentOut === "schema" ? "json" : "txt");
  }

  function debounce(fn, ms) {
    var t; return function () { clearTimeout(t); t = setTimeout(fn, ms); };
  }

  function copyText(txt) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(txt);
    }
    return new Promise(function (res, rej) {
      var ta = document.createElement("textarea");
      ta.value = txt; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); res(); } catch (e) { rej(e); }
      document.body.removeChild(ta);
    });
  }

  function download(name, txt) {
    var blob = new Blob([txt], { type: "text/plain;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  /* ────────────────────────── sample ────────────────────────── */
  var SAMPLE_HTML = '<!doctype html><html><head><meta charset="utf-8"><title>Smile Studio Dubai | Best Dental Clinic</title>' +
    '<meta name="description" content="Dental clinic in Dubai.">' +
    '<meta property="og:title" content="Smile Studio Dubai"><meta name="twitter:card" content="summary">' +
    '<link rel="canonical" href="https://smilestudio.example/"><script src="/app.js"></script></head>' +
    '<body><header><h1>Welcome</h1></header><div id="root"></div>' +
    '<p>Smile Studio is a dental clinic in Jumeirah, Dubai. We do implants, whitening and emergency care.</p>' +
    '<div id="widget">Loading prices…</div><footer>© 2024 Smile Studio</footer></body></html>';
  var SAMPLE_ROBOTS = "User-agent: *\nDisallow: /wp-admin/\nAllow: /wp-admin/admin-ajax.php\n\n" +
    "User-agent: GPTBot\nDisallow: /\n\nUser-agent: Google-Extended\nDisallow: /\n\nSitemap: https://smilestudio.example/sitemap.xml\n";

  /* ────────────────────────── wiring ────────────────────────── */
  function init() {
    all("#primary-nav a").forEach(function (a) { a.addEventListener("click", function () {
      var nav = $("primary-nav"); nav.classList.remove("open");
      var t = one(".nav-toggle"); if (t) t.setAttribute("aria-expanded", "false");
    }); });
    var nt = one(".nav-toggle");
    if (nt) nt.addEventListener("click", function () {
      var nav = $("primary-nav");
      var open = nav.classList.toggle("open");
      nt.setAttribute("aria-expanded", open ? "true" : "false");
    });

    ["tabHtml", "tabRobots", "tabLlms"].forEach(function (id) {
      $(id).addEventListener("click", function () { setAuditTab(id.replace("tab", "").toLowerCase()); });
    });

    ["inHtml", "inRobots", "inLlms"].forEach(function (id) {
      $(id).addEventListener("input", debounce(markTabs, 150));
    });

    $("btnAnalyze").addEventListener("click", runAudit);
    $("btnFetch").addEventListener("click", goLive);
    $("siteUrl").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); goLive(); } });

    $("btnSample").addEventListener("click", function () {
      $("inHtml").value = SAMPLE_HTML;
      $("inRobots").value = SAMPLE_ROBOTS;
      $("inLlms").value = "";
      $("siteUrl").value = "https://smilestudio.example/";
      markTabs();
      runAudit();
    });
    $("btnClear").addEventListener("click", function () {
      $("inHtml").value = ""; $("inRobots").value = ""; $("inLlms").value = "";
      $("siteUrl").value = "";
      $("fetchNotice").hidden = true;
      $("scoreEmpty").hidden = false; $("scoreResult").hidden = true;
      $("auditDetail").hidden = true;
      markTabs();
    });

    $("btnGoGenerator").addEventListener("click", function () {
      $("generator").scrollIntoView({ behavior: "smooth", block: "start" });
      $("gName").focus({ preventScroll: true });
    });

    /* generator inputs */
    ["gName", "gUrl", "gDesc", "gFacts", "gEmail", "gSameAs", "gRobots", "gLang"].forEach(function (id) {
      $(id).addEventListener("input", debounce(buildOutputs, 220));
      $(id).addEventListener("change", buildOutputs);
    });
    $("btnAddPage").addEventListener("click", function () { pageRow("", "", ""); buildOutputs(); });
    $("btnAddFaq").addEventListener("click", function () { faqRow("", ""); buildOutputs(); });

    all(".tabs-out .tab").forEach(function (t) {
      t.addEventListener("click", function () {
        all(".tabs-out .tab").forEach(function (x) { x.classList.remove("is-on"); x.setAttribute("aria-selected", "false"); });
        t.classList.add("is-on"); t.setAttribute("aria-selected", "true");
        currentOut = t.getAttribute("data-out");
        buildOutputs();
      });
    });

    $("btnCopy").addEventListener("click", function () {
      copyText($("outCodeInner").textContent).then(function () {
        flash("Copied to clipboard");
      }).catch(function () { flash("Copy failed — select the text and copy manually"); });
    });
    $("btnDownload").addEventListener("click", function () {
      download($("btnDownload").getAttribute("data-fname"), $("outCodeInner").textContent);
      flash("Downloaded");
    });
    $("btnAll").addEventListener("click", function () {
      var bundle = "GEO setup pack — " + (siteBase() || "your site") + "\n" +
        "Generated " + new Date().toISOString().slice(0, 10) + " by uae-desk.com/geo/\n\n" +
        "1) Save the block below as llms.txt at your domain root.\n" +
        "2) Merge the robots.txt block into your existing robots.txt (or save it as robots.txt if you have none).\n" +
        "3) Paste the JSON-LD block inside <head>, in a script tag with type=\"application/ld+json\".\n\n" +
        "===================== FILE: llms.txt =====================\n\n" + buildLlms() + "\n\n" +
        "===================== FILE: robots.txt ===================\n\n" + buildRobots() + "\n\n" +
        "===================== FILE: schema.json ==================\n\n" + buildSchema() + "\n";
      download("geo-pack.txt", bundle);
      flash("Downloaded all three");
    });

    /* offer (not present on every build) */
    var buyBtn = $("btnBuy");
    if (buyBtn) buyBtn.addEventListener("click", function () {
      var target = buyBtn.getAttribute("data-checkout");
      if (!target || target === PLACEHOLDER) {
        var flag = $("buyFlag");
        if (flag) {
          flag.textContent = "Checkout isn't connected on this page yet. Until it is, use the contact form and you'll get the same $29 quote by reply.";
          var a = document.createElement("a");
          a.href = "../global/contact.html"; a.textContent = " Open the contact form";
          flag.appendChild(a);
        }
        return;
      }
      window.open(target, "_blank", "noopener");
    });

    function flash(msg) {
      var f = $("copyFlag");
      f.textContent = msg;
      setTimeout(function () { if (f.textContent === msg) f.textContent = ""; }, 2400);
    }

    /* starter rows */
    pageRow("Home", "/", "start here");
    pageRow("Services", "/services", "what we do and what it costs");
    pageRow("Contact", "/contact", "how to reach us");
    faqRow("", ""); faqRow("", "");
    buildOutputs();
    markTabs();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
