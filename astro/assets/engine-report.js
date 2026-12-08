/* Moonwake report builder: turns a computed chart into the free preview and
   the full nine-part reading. All text is assembled from computed placements. */
(function () {
  const M = window.Moonwake;
  const C = window.MoonwakeCopy;
  const SIGNS = M.SIGNS;

  const firstSentence = s => {
    const i = s.indexOf(". ", 30);
    return i === -1 ? s : s.slice(0, i + 1);
  };
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const fmtDate = d => d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const fmtDateY = d => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const fmtAuto = d => (d.getFullYear() === new Date().getFullYear() ? fmtDate(d) : fmtDateY(d));
  const ordinal = n => n + (["th", "st", "nd", "rd"][(n % 100 - 20) % 10] || ["th", "st", "nd", "rd"][n % 100] || "th");
  const monthName = i => ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][i];

  const ASPECT_WORD = { conjunction: "conjunct", opposition: "opposite", trine: "trine", square: "square", sextile: "sextile" };
  const BODY_NAME = { sun: "Sun", moon: "Moon", mercury: "Mercury", venus: "Venus", mars: "Mars", jupiter: "Jupiter", saturn: "Saturn", uranus: "Uranus", neptune: "Neptune", pluto: "Pluto", asc: "Ascendant", mc: "Midheaven" };
  const TARGET_NAME = { sun: "Sun", moon: "Moon", venus: "Venus", mars: "Mars", asc: "ascendant", dsc: "descendant", mc: "career angle" };

  const TRANSIT_COPY = {
    jupiter: {
      conjunction: "a year of expansion lands right on your {target} — doors open, and you are meant to walk through them.",
      trine: "growth flows easily around your {target} — the lucky kind of support, and easy to waste.",
      sextile: "a quiet opening around your {target} — small, timely chances that reward initiative.",
      square: "overreach around your {target} — too much of a good thing, then recalibration.",
      opposition: "expansion meets resistance at your {target} — a negotiation between more and enough."
    },
    saturn: {
      conjunction: "a structural exam on your {target} — what is real consolidates, what is borrowed gets taken away.",
      square: "pressure on your {target} — the year you finally restructure it, whether or not you wanted to.",
      opposition: "a test delivered by someone else regarding your {target} — the boundary has to be said out loud.",
      trine: "quiet consolidation around your {target} — unglamorous and genuinely useful.",
      sextile: "a small, workable step on your {target} — discipline is rewarded here."
    },
    uranus: {
      conjunction: "a sudden change at your {target} — freedom arrives whether or not it is convenient.",
      square: "disruption around your {target} — the plan breaks so a better one can be chosen.",
      opposition: "other people's changes shake your {target} — let them, then decide again.",
      trine: "unexpected freedom around your {target} — a breakthrough that feels almost easy.",
      sextile: "a spark of novelty at your {target} — try the thing that isn't your habit."
    },
    neptune: {
      conjunction: "fog and vision in the same weather at your {target} — inspiration now, clarity later; don't sign in the fog.",
      square: "confusion around your {target} — something is being blurred on purpose, possibly by you.",
      opposition: "idealisation at your {target} — see the person, not the projection.",
      trine: "imagination softens your {target} — beautiful for creative work, less so for contracts.",
      sextile: "a gentle opening at your {target} — intuition is unusually usable this month."
    },
    pluto: {
      conjunction: "a deep overhaul of your {target} — old power arrangements end and something more honest replaces them.",
      square: "a power struggle around your {target} — what you are really fighting about is control.",
      opposition: "someone else's transformation reshapes your {target} — negotiate rather than resist.",
      trine: "slow, deep power accumulates at your {target} — spend it deliberately.",
      sextile: "a quiet lever at your {target} — small moves with disproportionate effect."
    }
  };
  const transitLine = (body, aspect, target) => ((TRANSIT_COPY[body] || {})[aspect] || "a transit to your {target}.").replace("{target}", target);

  function signWindows(bodyName, signIdx, from, to) {
    const out = [];
    let start = null;
    for (let t = from.getTime(); t <= to.getTime(); t += 86400000) {
      const sign = Math.floor(M.lonOf(bodyName, new Date(t)) / 30);
      if (sign === signIdx && start === null) start = new Date(t);
      if (sign !== signIdx && start !== null) { out.push([start, new Date(t)]); start = null; }
    }
    if (start) out.push([start, to]);
    return out;
  }

  function houseTransitWindows(bodyName, chart, houseNum, from, to) {
    const target = chart.houseSigns[houseNum];
    return signWindows(bodyName, target, from, to);
  }

  function buildReport(chart, opts) {
    opts = opts || {};
    const p = chart.points;
    const sun = p.sun.signName, moon = p.moon.signName, asc = p.asc.signName;
    const dsc = p.dsc.signName, mc = p.mc.signName;
    const h2 = SIGNS[chart.houseSigns[2]], h6 = SIGNS[chart.houseSigns[6]], h10 = SIGNS[chart.houseSigns[10]], h5 = SIGNS[chart.houseSigns[5]], h7 = dsc, h11 = SIGNS[chart.houseSigns[11]];
    const now = new Date();
    const endOfYear = new Date(Date.UTC(2026, 11, 31));
    const in18 = new Date(now.getTime() + 548 * 86400000);

    /* element ranking */
    const elemOrder = Object.keys(chart.elements).sort((a, b) => chart.elements[b] - chart.elements[a]);
    const strongEl = elemOrder[0], weakEl = elemOrder[elemOrder.length - 1];
    const modOrder = Object.keys(chart.modalities).sort((a, b) => chart.modalities[b] - chart.modalities[a]);
    const strongMod = modOrder[0];

    /* ruler of the ascendant */
    const chartRulerName = M.SIGN_RULER[chart.ascSign];
    const chartRuler = Object.values(p).find(x => x.name === chartRulerName);
    const rulerSign = chartRuler ? chartRuler.signName : asc;
    const rulerHouse = chartRuler && chartRuler.house ? chartRuler.house : null;

    /* aspects: pick the tightest few that involve personal points */
    const personal = ["sun", "moon", "venus", "mars", "asc", "mc", "saturn"];
    const keyAspects = chart.aspects.filter(a => personal.includes(a.a) || personal.includes(a.b)).slice(0, 3);

    const keywords = [
      C.KEYWORDS[sun][0], C.KEYWORDS[moon][1], C.KEYWORDS[asc][2]
    ];
    const keywordChips = [cap(keywords[0]), cap(keywords[1]), cap(keywords[2])];

    /* ---------- preview ---------- */
    const summary = `Your Sun sits in <b>${sun}</b> at ${p.sun.text}, your Moon in <b>${moon}</b> at ${p.moon.text}${chart.timeKnown ? `, with <b>${asc}</b> rising at ${p.asc.text}` : ` — a rising sign estimated without a birth time, which you can sharpen by adding one`}. ${firstSentence(C.SUN[sun])} ${firstSentence(C.MOON[moon])}`;

    const bigThree = [
      { role: "Sun", glyph: "☉", sign: sun, deg: p.sun.text, note: `Core identity · House ${p.sun.house}`, line: firstSentence(C.SUN[sun]) },
      { role: "Moon", glyph: "☽", sign: moon, deg: p.moon.text, note: `Emotional wiring · House ${p.moon.house}`, line: firstSentence(C.MOON[moon]) },
      { role: "Rising", glyph: "AC", sign: asc, deg: p.asc.text, note: chart.timeKnown ? "How you land in a room" : "Solar estimate — add your birth time", line: firstSentence(C.RISING[asc]) }
    ];

    const elementBars = ["fire", "earth", "air", "water"].map(k => ({
      label: cap(k), value: Math.round((chart.elements[k] / 11) * 100), count: chart.elements[k]
    }));

    /* ---------- sections ---------- */
    const sections = [];

    /* 1. core trio */
    sections.push({
      id: "core", num: "One", title: "The Core Trio, in Full",
      teaser: C.SUN[sun],
      html: `
        <p>${C.SUN[sun]}</p>
        <h3>What your Moon needs — ${moon} Moon${chart.timeKnown ? "" : " (approx.)"}</h3>
        <p>${C.MOON[moon]}</p>
        <h3>How you land — ${asc} rising</h3>
        <p>${C.RISING[asc]}</p>
        <h3>The chemistry between the three</h3>
        <p>${synthesis(sun, moon, asc, chart)}</p>
        <h3>Element balance</h3>
        <p>${C.ELEM_HIGH[strongEl]} ${C.ELEM_LOW[weakEl]}</p>
        <p>${C.MODALITY[strongMod]}</p>
        <div class="bars">${elementBars.map(b => `<div class="bar-row"><span>${b.label}</span><span class="bar"><i style="width:${b.value}%"></i></span><span>${b.count}</span></div>`).join("")}</div>`
    });

    /* 2. patterns */
    sections.push({
      id: "patterns", num: "Two", title: "How You Move Through the World",
      teaser: `Your chart ruler is ${chartRulerName} in ${rulerSign}${rulerHouse ? `, in your ${ordinal(rulerHouse)} house` : ""}. ${rulerLine(chartRulerName, rulerSign)}`,
      html: `
        <p>Your chart ruler — the planet that runs the whole chart — is <b>${chartRulerName} in ${rulerSign}</b>${rulerHouse ? `, sitting in your ${ordinal(rulerHouse)} house` : ""}. That placement is the steering wheel: it is where your life force naturally goes, and it describes the kind of situation you keep finding yourself in until you learn to choose it deliberately.</p>
        <p>${rulerLine(chartRulerName, rulerSign)} Read in the ${ordinal(rulerHouse || 1)} house, it plays out through ${houseTheme(rulerHouse || 1)}.</p>
        ${keyAspects.length ? `<h3>The three aspects that shape the most</h3>${keyAspects.map(a => `<p><b>${a.aName} ${ASPECT_WORD[a.aspect.key]} ${a.bName}</b> (within ${a.orb.toFixed(1)}°). Your ${C.PLANET_Q[a.a] || a.aName} and your ${C.PLANET_Q[a.b] || a.bName} ${C.ASPECT_ADVICE[a.aspect.key]}</p>`).join("")}` : ""}
        <h3>Your ruling element</h3>
        <p>${C.ELEM_HIGH[strongEl]}</p>
        <p class="pull">"${cap(strongEl)} is your default language. ${strongEl === "fire" ? "Move first, explain later." : strongEl === "earth" ? "Build something you can stand on." : strongEl === "air" ? "Say it out loud, then decide." : "Feel it fully, then act."}"</p>`
    });

    /* 3. love */
    const venusWindows = houseTransitWindows("Venus", chart, 7, now, in18);
    const jupDsc = M.scanTransits(chart, now, in18).filter(h => h.body === "jupiter" && h.target === "asc" && h.aspect === "opposition");
    sections.push({
      id: "love", num: "Three", title: "Love, and the Person You're Looking For",
      teaser: `${dsc} on your descendant line. ${firstSentence(C.H7[dsc])}`,
      html: `
        <p><b>${dsc} is on your seventh-house line</b> — the descendant. That sign describes the partner you're actually drawn to, not the one you say you want. ${C.H7[dsc]}</p>
        <h3>How you love: Venus in ${p.venus.signName}</h3>
        <p>${C.VENUS[p.venus.signName]}</p>
        <h3>What you want: Mars in ${p.mars.signName}</h3>
        <p>${C.MARS[p.mars.signName]}</p>
        <h3>The shape of the person</h3>
        <p>With ${dsc} on the descendant and Venus in ${p.venus.signName}, you're pulled toward someone who reads as <b>${vibe(dsc)}</b> — and you tend to meet them ${C.MEET[dsc]}.</p>
        <p>Your fifth house of romance sits in ${h5}: the early stage works best when it has ${flavour(h5, "play")}. What lasts is a relationship where ${sustainLine(dsc, chart)}</p>
        <h3>When the doors open — the next eighteen months</h3>
        <ul class="timeline">
          ${venusWindows.filter(w => w[1] > now).sort((a, b) => a[0] - b[0]).slice(0, 4).map(w => `<li><span class="when">${fmtAuto(w[0])} – ${fmtAuto(w[1])}</span><span>Venus crossing your seventh house: the weeks when you are most visible and most approachable. Say yes to invitations, and initiate one thing.</span></li>`).join("")}
        </ul>
        ${jupDsc.length ? `<p>Jupiter reaches your descendant line around <b>${fmtAuto(jupDsc[0].date)}</b> — historically the most common timing for a relationship beginning or deepening. ${jupDsc.length > 1 ? `It repeats near ${fmtAuto(jupDsc[jupDsc.length - 1].date)} (retrograde pass).` : ""}</p>` : `<p>Jupiter is not crossing your descendant line in the next eighteen months; the Venus windows above are the ones to work with.</p>`}
        <div class="note-box"><b>The honest part.</b> Timing windows are weather, not fate. They describe when contact is more likely to turn into something — what you do in them is still entirely yours.</div>`
    });

    /* 4. career & money */
    const jupWindows2 = houseTransitWindows("Jupiter", chart, 2, now, in18);
    const satWindows10 = houseTransitWindows("Saturn", chart, 10, now, in18);
    sections.push({
      id: "work", num: "Four", title: "Career, Money and What's Opening",
      teaser: `${mc} on your midheaven. ${firstSentence(C.H10[mc])}`,
      html: `
        <p><b>${mc} is on your midheaven</b> — the public line of your chart. ${C.H10[mc]}</p>
        <h3>Money: second house in ${h2}</h3>
        <p>${C.H2[h2]}</p>
        <h3>How you work: sixth house in ${h6}</h3>
        <p>Your daily-work house sits in ${h6}, so your best output happens when ${flavour(h6, "work")}. Burnout for you looks like ${h6 === "Virgo" || h6 === "Capricorn" ? "mistaking exhaustion for virtue" : h6 === "Pisces" || h6 === "Cancer" ? "absorbing everyone else's emotional load" : "doing work that has nothing to do with your actual mind"}.</p>
        <h3>Where the money is — the next eighteen months</h3>
        <ul class="timeline">
          ${jupWindows2.filter(w => w[1] > now).slice(0, 3).map(w => `<li><span class="when">${fmtAuto(w[0])} – ${fmtAuto(w[1])}</span><span>Jupiter in your money house — raise your rate, ask for the raise, launch the paid thing. Jupiter expands whatever it touches, including your overspend, so direct it deliberately.</span></li>`).join("") || `<li><span class="when">Now</span><span>Jupiter is not in your money house in this window; work the Saturn line instead — consolidation pays more than new launches right now.</span></li>`}
          ${satWindows10.filter(w => w[1] > now).slice(0, 2).map(w => `<li><span class="when">${fmtAuto(w[0])} – ${fmtAuto(w[1])}</span><span>Saturn in your career house — the promotion, the title, the structural job. It feels slow and it lasts; do not quit during week three.</span></li>`).join("")}
        </ul>
        <p><b>Your natural market:</b> ${marketFields(mc)}. That's where your reputation compounds fastest.</p>`
    });

    /* 5. timeline */
    const hits = M.scanTransits(chart, now, in18);
    const picked = pickTimeline(hits);
    const mercRetro = M.retroWindows("Mercury", new Date(Date.UTC(2026, 8, 1)), new Date(Date.UTC(2028, 1, 1))).filter(w => w.end > now && w.start < in18);
    const ingresses = M.ingressDates(now, in18).filter(x => x.body === "jupiter" || x.body === "saturn");
    sections.push({
      id: "timeline", num: "Five", title: "Your Timeline, Dated",
      teaser: `The dated windows that actually matter for your chart — computed from your natal positions, not written in advance.`,
      html: `
        <p>These are your own transit windows for the next eighteen months — the days when a slow-moving planet lands precisely on a point in your birth chart. These are the months where effort converts fastest, and where the same effort feels strangely wasted. They are calculated, not written.</p>
        <ul class="timeline">
          ${picked.map(h => `<li><span class="when">${fmtAuto(h.date)}</span><span><b>${BODY_NAME[h.body]} ${ASPECT_WORD[h.aspect]}</b> ${h.targetLabel} — ${transitLine(h.body, h.aspect, h.targetLabel)}</span></li>`).join("")}
        </ul>
        ${ingresses.length ? `<h3>Sign changes that set the background</h3><ul class="timeline">${ingresses.map(x => `<li><span class="when">${fmtAuto(x.date)}</span><span>${BODY_NAME[x.body]} enters ${SIGNS[x.to]} — a ${x.body === "jupiter" ? "twelve-month" : "two-and-a-half-year"} shift that changes which part of your chart gets activated next.</span></li>`).join("")}</ul>` : ""}
        ${mercRetro.length ? `<h3>Mercury retrograde: review, don't sign</h3><ul class="timeline">${mercRetro.map(w => `<li><span class="when">${fmtAuto(w.start)} – ${fmtAuto(w.end)}</span><span>Back up the phone, read contracts twice, expect the ex to text. Good weeks for editing, bad weeks for launching.</span></li>`).join("")}</ul>` : ""}
        <div class="note-box">Transits are calculated from your exact birth time and place against the real positions of the planets. A window marked March does not mean something happens on 12 March — it means the weather favours you across that month.</div>`
    });

    /* 6. bazi */
    const bz = chart.bazi;
    sections.push({
      id: "east", num: "Six", title: "The Eastern Layer: Your Four Pillars",
      teaser: `Day Master ${C.STEM[bz.dayMasterIndex].split(":")[0]} — ${C.STEM[bz.dayMasterIndex].split(": ")[1] || ""}`,
      html: `
        <p>Western astrology reads the sky at your first breath; the Chinese four pillars read the same moment a different way — as a balance of five elements. Together they catch what either system alone misses.</p>
        <h3>Your pillars</h3>
        <div style="overflow-x:auto"><table class="planets"><tr><th></th><th>Year</th><th>Month</th><th>Day</th><th>Hour</th></tr>
          <tr><td>Pillar</td>${bz.pillars.map(x => `<td style="font-size:1.2rem;font-family:var(--serif)">${x.text}</td>`).join("")}</tr>
          <tr><td>Stem</td>${bz.pillars.map(x => `<td>${x.stemName.split(" (")[0]}</td>`).join("")}</tr>
          <tr><td>Branch</td>${bz.pillars.map(x => `<td>${x.branchName.split(" (")[0]}</td>`).join("")}</tr>
        </table></div>
        <p>Your day pillar — the one that describes <i>you</i> rather than your circumstances — is <b>${bz.pillars[2].text}</b>, the ${bz.dayMaster} stem. ${cap(stemDesc(bz.dayMasterIndex))}</p>
        <h3>Element balance</h3>
        <p>You are heaviest in <b>${bz.strongest}</b> (${BAZI_LABEL[bz.strongest]}) and thinnest in <b>${bz.weakest}</b> (${C.BAZI_ELEM[bz.weakest]}).${bz.missing.length ? ` There is no ${bz.missing.join(" and no ")} in your eight characters at all, which is why ${bz.missing.map(m => MISSING_NOTE[m]).join(", and ")}.` : ""}</p>
        <p>In practice: your weeks run more smoothly when you deliberately add ${C.BAZI_ELEM[bz.weakest]} — ${ADD_METHOD[bz.weakest]}.</p>
        <p>Your birth year sits in the ${bz.yearAnimal} cycle${bz.solarYear !== Number(chart.input.y) ? ` (the Chinese year begins at Lichun in early February, which is why you fall in the ${bz.solarYear} cycle)` : ""}.</p>`
    });

    /* 7. numerology */
    const nm = chart.numer;
    sections.push({
      id: "numbers", num: "Seven", title: "Numbers and Cycles",
      teaser: `Life Path ${nm.lifePath} · Personal Year ${nm.personalYear} — ${C.LIFEPATH[nm.lifePath] ? firstSentence(C.LIFEPATH[nm.lifePath]) : ""}`,
      html: `
        <p><b>Life Path ${nm.lifePath}.</b> ${cap((C.LIFEPATH[nm.lifePath] || "").replace(/^Life Path \d+: /, ""))}</p>
        <p><b>Birthday number ${nm.birthdayNumber}.</b> The day you arrived carries its own tone — ${birthdayNote(nm.birthdayNumber)}</p>
        <p><b>Personal Year ${nm.personalYear} (2026).</b> ${C.PYEAR[nm.personalYear] || ""}</p>
        ${nm.expression ? `<p><b>Expression number ${nm.expression}.</b> ${cap(expressionNote(nm.expression))}</p>` : ""}
        ${nm.soulUrge ? `<p><b>Soul urge ${nm.soulUrge}.</b> ${cap(soulNote(nm.soulUrge))}</p>` : ""}`
    });

    /* 8. tarot */
    const cards = drawCards(chart);
    sections.push({
      id: "tarot", num: "Eight", title: "The Cards for This Cycle",
      teaser: `Three cards drawn from your chart for ${monthName(now.getMonth())} ${now.getFullYear()} — past, present, and what's forming.`,
      html: `
        <p>These three cards are drawn from your birth data and the current month, so they change as your cycle turns. Read them as one sentence, not three.</p>
        <div class="tarot-grid">${cards.map(c => `<div class="tarot-card">${tarotSvg(c.i)}<div class="t-body"><div class="t-pos">${c.pos}</div><div class="t-name">${C.TAROT[c.i].n}</div><div class="t-txt">${C.TAROT[c.i].up}</div></div></div>`).join("")}</div>
        <h3>What the spread says together</h3>
        <p><b>Past — ${C.TAROT[cards[0].i].n}.</b> ${firstSentence(C.TAROT[cards[0].i].up)} <b>Now — ${C.TAROT[cards[1].i].n}.</b> The instruction is this: ${lower(firstSentence(C.TAROT[cards[1].i].up))} <b>Ahead — ${C.TAROT[cards[2].i].n}.</b> Follow it and this is where it goes: ${lower(firstSentence(C.TAROT[cards[2].i].up))}</p>
        <p>In love: ${C.TAROT[cards[1].i].love} At work: ${C.TAROT[cards[1].i].work}</p>`
    });

    /* 9. lucky + actions */
    const lucky = luckyKeys(chart);
    sections.push({
      id: "lucky", num: "Nine", title: "Your Keys for the Year",
      teaser: `Numbers ${lucky.numbers.join(", ")} · colours ${lucky.colors.join(", ")} · strongest day ${lucky.day}`,
      html: `
        <p><b>Numbers:</b> ${lucky.numbers.join(", ")} — these come from your life path, your birthday and your luminaries rather than a generic list.</p>
        <p><b>Colours:</b> ${lucky.colors.join(", ")}. Keep one of them near you on days that matter.</p>
        <p><b>Your strongest day of the week:</b> ${lucky.day} — the day ruled by ${lucky.ruler}. Schedule the difficult conversation or the pitch there.</p>
        <p><b>Best months of 2026 for you:</b> ${lucky.months.join(", ")}.</p>
        <h3>The next ninety days, in order</h3>
        <ol>${lucky.actions.map(a => `<li>${a}</li>`).join("")}</ol>
        <p class="pull">You are not waiting for a better chart. You already have this one.</p>`
    });

    return {
      meta: {
        name: (chart.input.name || "").trim(),
        birth: `${pad(chart.input.d)} ${monthName(+chart.input.mo - 1)} ${chart.input.y}`,
        place: chart.input.cityLabel || "—",
        when: chart.timeKnown ? `${pad(chart.input.hh)}:${pad(chart.input.mi)} local` : "birth time unknown (solar estimate)",
        utc: chart.utcISO
      },
      headline: `${sun} Sun · ${moon} Moon · ${asc} Rising`,
      preview: { summary, bigThree, keywordChips, elementBars },
      sections,
      chart
    };
  }

  /* ---------- helpers ---------- */
  const pad = n => String(n).padStart(2, "0");
  const lower = s => s.charAt(0).toLowerCase() + s.slice(1);

  const BAZI_LABEL = { wood: "growth and vision", fire: "visibility and drive", earth: "stability", metal: "structure and standards", water: "wisdom and flow" };
  const MISSING_NOTE = {
    wood: "you can struggle to start things that don't already have momentum",
    fire: "you can do the work and forget to let anyone see it",
    earth: "you can drift when nothing anchors your week",
    metal: "you can avoid the clean decision that would end the ambiguity",
    water: "you can push forward without checking whether the moment is right"
  };
  const ADD_METHOD = {
    wood: "start something small and green, take a course, spend time where things are growing",
    fire: "put your work in front of people, get daylight on your face, do the visible thing",
    earth: "cook, walk, keep one routine without exception, get your hands on physical work",
    metal: "write the rule, tidy the space, keep the appointment, finish the unfinished",
    water: "swim, sleep properly, keep a journal, and let one long conversation run"
  };

  function houseTheme(h) {
    return {
      1: "your body, your name, the way you begin things", 2: "your money, your resources, what you consider yours",
      3: "your words, siblings, the neighbourhood, daily information", 4: "home, family, the private ground you come from",
      5: "romance, creativity, children, play", 6: "work, routine, health, service",
      7: "partnership, contracts, the person you face", 8: "shared money, intimacy, what other people own",
      9: "travel, belief, study, distance", 10: "career, reputation, the public record",
      11: "friends, community, the future you're building with others", 12: "solitude, endings, the unconscious"
    }[h];
  }

  const SIGN_TONE = {
    Aries: "you act first and ask afterwards", Taurus: "you trust what you can touch", Gemini: "you need language and variety",
    Cancer: "you work through feeling and memory", Leo: "you need it to be visible and yours", Virgo: "you refine until it's right",
    Libra: "you decide through other people", Scorpio: "you go all the way in or stay out", Sagittarius: "you need the bigger frame",
    Capricorn: "you build for the long term", Aquarius: "you look for the pattern in the system", Pisces: "you follow the current rather than the plan"
  };

  function rulerLine(name, sign) {
    const key = (name || "").toLowerCase();
    const bank = { sun: C.SUN, moon: C.MOON, venus: C.VENUS, mars: C.MARS }[key];
    if (bank) return `${name} in ${sign} sets the tone of your ${C.PLANET_Q[key]} — ${firstSentence(bank[sign])}`;
    return `${name} in ${sign} colours how you ${C.PLANET_Q[key] || "operate"} — ${SIGN_TONE[sign]}.`;
  }

  function stemDesc(i) {
    const s = C.STEM[i] || "";
    return s.split(": ").slice(1).join(": ") || s;
  }

  function flavour(sign, mode) {
    const el = M.ELEMENT_OF[SIGNS.indexOf(sign)];
    if (mode === "play") return {
      fire: "a fast, playful edge — sport, spontaneity, a little competition",
      earth: "something physical to do together — food, a place, a slow build",
      air: "conversation and curiosity — jokes, ideas, plans that don't survive contact",
      water: "emotional honesty — late-night talks, music, a shared private world"
    }[el];
    return {
      fire: "there is momentum, a deadline and room to move",
      earth: "there is a routine and a visible result at the end of it",
      air: "the work involves words, people and variety",
      water: "the work has meaning and a human being on the other end"
    }[el];
  }
  function houseThemeShort(h, chart) {
    return {
      1: "you are visible from the first minute", 2: "the terms are yours to set", 3: "talking it through is the work",
      4: "home and belonging come first", 5: "play is part of the method", 6: "the routine holds everything up",
      7: "the other person is the doorway", 8: "you go all in or not at all", 9: "there is a bigger frame than this",
      10: "the public result matters", 11: "the group is the vehicle", 12: "the quiet work is the real work"
    }[h];
  }

  function vibe(sign) {
    return {
      Aries: "alive, direct and a little dangerous", Taurus: "steady, sensual and unhurried", Gemini: "quick, funny and impossible to predict",
      Cancer: "warm, private and protective", Leo: "golden, proud and generous", Virgo: "capable, precise and quietly kind",
      Libra: "graceful, fair and socially fluent", Scorpio: "magnetic, private and intense", Sagittarius: "expansive, funny and honest to a fault",
      Capricorn: "composed, ambitious and dryly funny", Aquarius: "original, independent and a bit alien", Pisces: "soft, intuitive and creatively alive"
    }[sign];
  }
  function sustainLine(dsc, chart) {
    const h7ruler = M.SIGN_RULER[SIGNS.indexOf(dsc)];
    return `${h7ruler === "Venus" ? "affection is expressed out loud" : h7ruler === "Mercury" ? "you can still talk to each other about the boring parts" : h7ruler === "Moon" ? "you both feel safe enough to be unimpressive" : h7ruler === "Sun" ? "you are both proud of each other in public" : h7ruler === "Saturn" ? "the commitment has structure, not just feeling" : h7ruler === "Jupiter" ? "you keep growing in the same direction" : "you keep choosing each other in the small moments"}.`;
  }
  function marketFields(mc) {
    return {
      Aries: "founder-led businesses, sales, sport, emergency work, anything where speed is the product",
      Taurus: "food, design, property, luxury goods, finance, anything tangible and built to last",
      Gemini: "media, marketing, writing, teaching, software, communications",
      Cancer: "care, food, family brands, community, real estate, hospitality",
      Leo: "creative direction, entertainment, coaching, premium brands, performance",
      Virgo: "medicine, analysis, editing, operations, craft, quality control",
      Libra: "design, law, negotiation, fashion, client relationships, partnerships",
      Scorpio: "finance, research, psychology, crisis management, anything confidential",
      Sagittarius: "education, publishing, travel, international business, law",
      Capricorn: "strategy, management, institutions, engineering, long-horizon projects",
      Aquarius: "technology, systems, social enterprise, research, communities",
      Pisces: "art, film, music, wellness, brand atmosphere, spiritual work"
    }[mc];
  }

  function synthesis(sun, moon, asc, chart) {
    const sunEl = M.ELEMENT_OF[SIGNS.indexOf(sun)], moonEl = M.ELEMENT_OF[SIGNS.indexOf(moon)];
    const same = sunEl === moonEl ? `Your Sun and Moon share the ${sunEl} element, so what you want and what you need are usually the same thing — a rare kind of internal agreement. The cost is that you can be slow to notice when you've outgrown the pattern.` :
      `Your Sun is ${sunEl} and your Moon is ${moonEl}. ${sunEl === "fire" || sunEl === "air" ? "The outside story is fast and bright" : "The outside story is patient and grounded"}; ${moonEl === "water" ? "the inner weather is deep and tidal" : moonEl === "earth" ? "the inner weather needs solid ground" : moonEl === "fire" ? "the inner weather runs hot" : "the inner weather needs air and language"}. You are not inconsistent — you are two valid systems working at different speeds.`;
    const risingDiff = moonEl !== M.ELEMENT_OF[chart.ascSign] ? `Your ${asc} rising makes people read you as ${M.ELEMENT_OF[chart.ascSign] === "fire" ? "more confident than you feel" : M.ELEMENT_OF[chart.ascSign] === "earth" ? "calmer than you feel" : M.ELEMENT_OF[chart.ascSign] === "air" ? "more detached than you feel" : "softer than your boundaries are"}, which is why so few people guess what's actually going on with you.` : "";
    return `${same} ${risingDiff}`;
  }

  function pickTimeline(hits) {
    const weight = { pluto: 5, neptune: 4, uranus: 4, saturn: 3, jupiter: 2 };
    const score = h => (weight[h.body] || 1) * (h.aspect === "conjunction" ? 3 : h.aspect === "opposition" ? 2 : 1) * (["sun", "moon", "asc"].includes(h.target) ? 1.5 : 1);
    const seen = new Set();
    return hits.slice().sort((a, b) => score(b) - score(a)).filter(h => {
      const k = h.body + h.target + h.aspect;
      if (seen.has(k)) return false; seen.add(k); return true;
    }).sort((a, b) => a.date - b.date).slice(0, 9);
  }

  function birthdayNote(n) {
    const notes = { 1: "you lead, even in small rooms.", 2: "you notice other people first.", 3: "you express before you explain.", 4: "you need the base to be solid.", 5: "you need room to move.", 6: "you take responsibility naturally.", 7: "you need to understand before you commit.", 8: "you measure yourself by results.", 9: "you finish what others leave." };
    return notes[n] || notes[n % 9 || 9] || "";
  }
  function expressionNote(n) {
    const notes = { 1: "you express as leadership and style.", 2: "you express as tact and warmth.", 3: "you express as voice and humour.", 4: "you express as reliability and craft.", 5: "you express as energy and adaptability.", 6: "you express as care and taste.", 7: "you express as insight and precision.", 8: "you express as authority and results.", 9: "you express as generosity and vision.", 11: "you express as intuition and inspiration.", 22: "you express as building things that last." };
    return notes[n] || "";
  }
  function soulNote(n) {
    const notes = { 1: "underneath, you want to be your own source.", 2: "underneath, you want one person who truly knows you.", 3: "underneath, you want to be seen enjoying yourself.", 4: "underneath, you want security you didn't have to fight for.", 5: "underneath, you want to be uncontainable.", 6: "underneath, you want to be needed and appreciated.", 7: "underneath, you want the truth, even the inconvenient one.", 8: "underneath, you want to know you're capable of real power.", 9: "underneath, you want to matter beyond yourself." };
    return notes[n] || "";
  }

  function luckyKeys(chart) {
    const p = chart.points, nm = chart.numer;
    const sunSign = p.sun.signName, asc = p.asc.signName, moon = p.moon.signName;
    const sunEl = M.ELEMENT_OF[SIGNS.indexOf(sunSign)];
    const colors = { fire: ["ember red", "gold"], earth: ["moss green", "sand"], air: ["pale blue", "silver"], water: ["deep teal", "moon white"] }[sunEl];
    const dayMap = { Sun: ["Sunday", "the Sun"], Moon: ["Monday", "the Moon"], Mars: ["Tuesday", "Mars"], Mercury: ["Wednesday", "Mercury"], Jupiter: ["Thursday", "Jupiter"], Venus: ["Friday", "Venus"], Saturn: ["Saturday", "Saturn"] };
    const ascRuler = M.SIGN_RULER[chart.ascSign];
    const day = dayMap[ascRuler] || dayMap.Sun;
    const months = [];
    const elem = sunEl;
    ({ fire: [0, 4, 8], earth: [1, 5, 9], air: [2, 6, 10], water: [3, 7, 11] }[elem] || [0, 4, 8]).forEach(i => months.push(monthName(i)));
    const numbers = Array.from(new Set([nm.lifePath, nm.birthdayNumber, p.sun.sign + 1, p.moon.sign + 1])).filter(n => n <= 33).slice(0, 4);
    const strongEl = Object.keys(chart.elements).sort((a, b) => chart.elements[b] - chart.elements[a])[0];
    const weakEl = Object.keys(chart.elements).sort((a, b) => chart.elements[a] - chart.elements[b])[0];
    const actions = [];
    actions.push(weakEl === "earth" ? "Put one repeating system in your week and keep it for all ninety days — the thing you usually abandon by day nine." : weakEl === "fire" ? "Start one thing without waiting to feel ready, and tell one person you're doing it." : weakEl === "air" ? "Say the sentence you've been editing. Out loud, to the person concerned." : "Schedule one unhurried conversation a week where you are allowed to have feelings.");
    actions.push(chart.aspects.some(a => (a.a === "saturn" || a.b === "saturn") && (a.aspect.key === "square" || a.aspect.key === "opposition")) ? "Name the one obligation you keep postponing; renegotiate it in writing rather than silently failing it." : "Take the opportunity you're currently describing as 'not the right time' — check the calendar first, then say yes.");
    actions.push(p.mars.retro ? "Move on the thing you've been circling, not the thing you've been planning." : "Finish one visible project and let people see it finished — this is how your next opportunity finds you.");
    actions.push(nm.personalYear === "8" ? "Ask for the number — your rate, your salary, the split — once, clearly, in writing." : nm.personalYear === "7" ? "Book the quiet: one full day a month with no input, and keep the notebook open." : "Put a date on the thing you want. Undated intentions are wishes.");
    actions.push(`Spend time with someone from your ${houseTheme(5).split(",")[0]} world — your fifth-house people are the ones who return you to yourself this year.`);
    return { numbers, colors, day: day[0], ruler: day[1], months, actions, strongEl, weakEl };
  }

  /* ---------- tarot ---------- */
  function drawCards(chart) {
    const now = new Date();
    const seedA = chart.numer.lifePath * 7 + chart.points.moon.sign * 3 + chart.input.mo;
    const seedB = chart.numer.personalYear * 5 + chart.points.sun.sign * 2 + now.getMonth();
    const seedC = chart.points.asc.sign * 7 + chart.points.venus.sign * 3 + now.getFullYear() % 23;
    const idx = [seedA, seedB, seedC].map(s => ((s % 22) + 22) % 22);
    if (idx[1] === idx[0]) idx[1] = (idx[1] + 7) % 22;
    if (idx[2] === idx[0] || idx[2] === idx[1]) idx[2] = (idx[2] + 11) % 22;
    return [
      { pos: "Where you came from", i: idx[0] },
      { pos: "Where you are", i: idx[1] },
      { pos: "What's forming", i: idx[2] }
    ];
  }

  const TAROT_MOTIF = [
    "M50 18 L60 34 L78 28 L68 46 L84 56 L64 58 L66 78 L50 66 L34 78 L36 58 L16 56 L32 46 L22 28 L40 34 Z",
    "M50 50 m-16 0 a16 16 0 0 1 32 0 a16 16 0 0 1 -32 0 M34 50 L66 50 M50 34 L50 66",
    "M50 50 m-18 0 a18 18 0 1 0 36 0 a14 14 0 1 1 -28 0",
    "M50 82 L50 44 M50 44 m-14 -10 a14 14 0 0 1 28 0 M50 30 L50 20 M36 44 L20 34 M64 44 L80 34",
    "M50 84 L50 40 M50 52 L26 34 M50 52 L74 34 M50 40 L38 18 M50 40 L62 18 M50 40 L50 14",
    "M32 82 L38 26 L50 14 L62 26 L68 82 Z M32 60 L68 60 M34 44 L66 44",
    "M28 82 L28 40 Q28 22 50 22 Q72 22 72 40 L72 82 M50 82 L50 54",
    "M22 24 L78 76 M78 24 L22 76 M50 18 L50 82",
    "M50 50 m-26 0 a26 26 0 1 0 52 0 a26 26 0 1 0 -52 0 M50 50 m-6 0 a6 6 0 1 0 12 0 a6 6 0 1 0 -12 0 M50 24 L50 44 M50 56 L50 76 M24 50 L44 50 M56 50 L76 50",
    "M50 26 L50 50 M50 50 L50 74 M50 74 L34 74 L44 50 L62 50 L74 74 L58 74",
    "M28 24 L72 24 L28 76 L72 76",
    "M50 18 L50 82 M26 26 L74 26 M26 26 L18 46 L34 46 Z M74 26 L66 46 L82 46 Z",
    "M50 74 a10 10 0 1 1 0 -20 a10 10 0 1 1 0 -20 M50 34 Q30 44 40 52 M50 54 Q70 64 60 72",
    "M50 14 Q30 50 50 86 M50 14 Q70 50 50 86",
    "M50 50 m-8 0 a8 8 0 1 0 16 0 a8 8 0 1 0 -16 0 M50 30 L50 12 M50 70 L50 88 M30 50 L12 50 M70 50 L88 50 M36 36 L22 22 M64 64 L78 78 M64 36 L78 22 M36 64 L22 78",
    "M34 80 L34 32 L66 32 L66 80 M34 32 L50 18 L66 32 M38 44 L44 44 M38 56 L44 56",
    "M50 16 L54 42 L80 46 L58 58 L62 84 L50 68 L38 84 L42 58 L20 46 L46 42 Z",
    "M50 82 L50 62 M50 62 Q28 52 22 32 M50 62 Q72 52 78 32 M50 22 m-6 0 a6 6 0 1 1 12 0 a6 6 0 1 1 -12 0",
    "M50 50 m-18 0 a18 18 0 1 0 36 0 a18 18 0 1 0 -36 0 M50 44 a6 6 0 1 1 0 12 a6 6 0 1 1 0 -12",
    "M50 50 m-24 0 a24 24 0 1 0 48 0 a24 24 0 1 0 -48 0 M50 30 L50 46",
    "M42 82 L42 50 L50 18 L58 50 L58 82 Z M42 50 L58 50",
    "M50 50 m-24 0 a24 24 0 1 0 48 0 a24 24 0 1 0 -48 0 M26 62 L40 74 M74 62 L60 74"
  ];
  function tarotSvg(i) {
    const motif = TAROT_MOTIF[i % TAROT_MOTIF.length];    return `<svg viewBox="0 0 100 128" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="tarot card">
      <defs><linearGradient id="tg${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a1a44"/><stop offset="1" stop-color="#120a20"/></linearGradient></defs>
      <rect x="2" y="2" width="96" height="124" rx="7" fill="url(#tg${i})" stroke="#c9a155" stroke-opacity=".55"/>
      <rect x="8" y="8" width="84" height="112" rx="4" fill="none" stroke="#e6c47c" stroke-opacity=".22"/>
      <g transform="translate(0,6)" fill="none" stroke="#e9cf92" stroke-width="1.2" stroke-opacity=".9" stroke-linejoin="round"><path d="${motif}"/></g>
      <circle cx="50" cy="24" r="2" fill="#e6c47c" opacity=".55"/>
      <circle cx="50" cy="104" r="2" fill="#e6c47c" opacity=".55"/>
      <path d="M20 16 L22 22 L28 24 L22 26 L20 32 L18 26 L12 24 L18 22 Z" fill="#a78bfa" opacity=".6"/>
      <path d="M80 88 L81.6 92 L86 93.5 L81.6 95 L80 99 L78.4 95 L74 93.5 L78.4 92 Z" fill="#a78bfa" opacity=".6"/>
      <text x="50" y="119" text-anchor="middle" font-family="serif" font-size="7" fill="#e6c47c" opacity=".85">${i === 0 ? "0" : roman(i)}</text>
    </svg>`;
  }
  function roman(n) {
    const map = [[10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
    let out = "";
    map.forEach(([v, s]) => { while (n >= v) { out += s; n -= v; } });
    return out;
  }

  window.MoonwakeReport = { buildReport, tarotSvg, drawCards };
})();
