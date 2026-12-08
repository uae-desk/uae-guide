/* Moonwake chart engine — real ephemeris (astronomy-engine, MIT), houses,
   aspects, BaZi pillars, numerology. Runs entirely in the browser. */
(function () {
  const A = window.Astronomy;

  const SIGNS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];
  const SIGN_GLYPH = ["♈", "♉", "♊", "♋", "♌", "♍", "♎", "♏", "♐", "♑", "♒", "♓"];
  const ELEMENT_OF = ["fire", "earth", "air", "water", "fire", "earth", "air", "water", "fire", "earth", "air", "water"];
  const MODALITY_OF = ["cardinal", "fixed", "mutable", "cardinal", "fixed", "mutable", "cardinal", "fixed", "mutable", "cardinal", "fixed", "mutable"];
  const RULAR = { fire: "Mars", earth: "Venus", air: "Mercury", water: "Moon" };
  const SIGN_RULER = ["Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Pluto", "Jupiter", "Saturn", "Uranus", "Neptune"];

  const BODIES = [
    { key: "sun", name: "Sun", glyph: "☉", body: "Sun" },
    { key: "moon", name: "Moon", glyph: "☽", body: "Moon" },
    { key: "mercury", name: "Mercury", glyph: "☿", body: "Mercury" },
    { key: "venus", name: "Venus", glyph: "♀", body: "Venus" },
    { key: "mars", name: "Mars", glyph: "♂", body: "Mars" },
    { key: "jupiter", name: "Jupiter", glyph: "♃", body: "Jupiter" },
    { key: "saturn", name: "Saturn", glyph: "♄", body: "Saturn" },
    { key: "uranus", name: "Uranus", glyph: "♅", body: "Uranus" },
    { key: "neptune", name: "Neptune", glyph: "♆", body: "Neptune" },
    { key: "pluto", name: "Pluto", glyph: "♇", body: "Pluto" }
  ];

  const norm360 = x => ((x % 360) + 360) % 360;
  const toRad = d => d * Math.PI / 180;
  const toDeg = r => r * 180 / Math.PI;
  const fmtDeg = lon => {
    const s = Math.floor(norm360(lon) / 30);
    const within = norm360(lon) - s * 30;
    const d = Math.floor(within);
    const m = Math.floor((within - d) * 60);
    return { sign: s, signName: SIGNS[s], degInSign: within, text: d + "° " + String(m).padStart(2, "0") + "′" };
  };

  /* ---------- time zones ---------- */
  function tzOffsetMinutes(tz, instant) {
    try {
      const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "longOffset", hour12: false }).formatToParts(instant);
      const name = (parts.find(p => p.type === "timeZoneName") || {}).value || "GMT+00:00";
      const m = name.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
      if (!m) return 0;
      return (m[1] === "-" ? -1 : 1) * (parseInt(m[2], 10) * 60 + parseInt(m[3] || "0", 10));
    } catch (e) { return 0; }
  }
  function localToInstant(y, mo, d, hh, mi, tz) {
    let guess = Date.UTC(y, mo - 1, d, hh, mi, 0);
    for (let i = 0; i < 4; i++) {
      const off = tzOffsetMinutes(tz, new Date(guess));
      const next = Date.UTC(y, mo - 1, d, hh, mi, 0) - off * 60000;
      if (next === guess) break;
      guess = next;
    }
    return new Date(guess);
  }

  /* ---------- positions ---------- */
  function lonOf(bodyName, date) {
    const vec = A.GeoVector(A.Body[bodyName], date, true);
    return norm360(A.Ecliptic(vec).elon);
  }
  const MS_DAY = 86400000;

  function ascendant(date, lat, lon) {
    const gast = A.SiderealTime(date);          // hours
    const ramc = norm360(gast * 15 + lon);
    const t = (date.getTime() / MS_DAY + 2440587.5 - 2451545.0) / 36525;
    const eps = 23.43929111 - 0.0130042 * t - 1.64e-7 * t * t + 5.04e-7 * t * t * t;
    const E = toRad(eps), R = toRad(ramc), P = toRad(lat);
    const y = Math.cos(R);
    const x = -(Math.sin(R) * Math.cos(E) + Math.tan(P) * Math.sin(E));
    const asc = norm360(toDeg(Math.atan2(y, x)));
    const mc = norm360(toDeg(Math.atan2(Math.sin(R), Math.cos(R) * Math.cos(E))));
    return { asc, mc, ramc, eps };
  }

  function meanNode(date) {
    const jd = date.getTime() / MS_DAY + 2440587.5;
    const T = (jd - 2451545.0) / 36525;
    const om = 125.0445479 - 1934.1362891 * T + 0.0020754 * T * T + (T * T * T) / 467441 - (T * T * T * T) / 60616000;
    return norm360(om);
  }

  /* ---------- BaZi ---------- */
  const STEMS = ["Jia (Yang Wood)", "Yi (Yin Wood)", "Bing (Yang Fire)", "Ding (Yin Fire)", "Wu (Yang Earth)", "Ji (Yin Earth)", "Geng (Yang Metal)", "Xin (Yin Metal)", "Ren (Yang Water)", "Gui (Yin Water)"];
  const STEM_CH = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
  const BRANCHES = ["Zi (Rat)", "Chou (Ox)", "Yin (Tiger)", "Mao (Rabbit)", "Chen (Dragon)", "Si (Snake)", "Wu (Horse)", "Wei (Goat)", "Shen (Monkey)", "You (Rooster)", "Xu (Dog)", "Hai (Pig)"];
  const BRANCH_CH = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
  const STEM_ELEMENT = ["wood", "wood", "fire", "fire", "earth", "earth", "metal", "metal", "water", "water"];
  const STEM_YIN = [false, true, false, true, false, true, false, true, false, true];
  const BRANCH_ELEMENT = ["water", "earth", "wood", "wood", "earth", "fire", "fire", "earth", "metal", "metal", "earth", "water"];

  function computeBazi(y, mo, d, hh, sunLon) {
    let solarYear = y;
    if (mo === 1 || (mo === 2 && sunLon < 315)) solarYear = y - 1;
    const yStem = ((solarYear - 4) % 10 + 10) % 10;
    const yBranch = ((solarYear - 4) % 12 + 12) % 12;

    const monthIdx = Math.floor(norm360(sunLon - 315) / 30); // 0 = Yin (Tiger)
    const mStem = (yStem * 2 + 2 + monthIdx) % 10;
    const mBranch = (2 + monthIdx) % 12;

    let jdn = Math.floor(Date.UTC(y, mo - 1, d) / MS_DAY) + 2440588;
    if (hh >= 23) jdn += 1;                                   // late-rat convention
    const dayIdx = ((jdn - 11) % 60 + 60) % 60;
    const dStem = dayIdx % 10, dBranch = dayIdx % 12;

    const hBranch = Math.floor(((hh + 1) % 24) / 2);
    const hStem = (dStem * 2 + hBranch) % 10;

    const pillars = [
      { name: "Year", stem: yStem, branch: yBranch },
      { name: "Month", stem: mStem, branch: mBranch },
      { name: "Day", stem: dStem, branch: dBranch },
      { name: "Hour", stem: hStem, branch: hBranch }
    ].map(p => ({
      ...p,
      stemName: STEMS[p.stem], stemChar: STEM_CH[p.stem], branchName: BRANCHES[p.branch], branchChar: BRANCH_CH[p.branch],
      stemElement: STEM_ELEMENT[p.stem], branchElement: BRANCH_ELEMENT[p.branch],
      text: STEM_CH[p.stem] + BRANCH_CH[p.branch]
    }));

    const counts = { wood: 0, fire: 0, earth: 0, metal: 0, water: 0 };
    pillars.forEach(p => { counts[p.stemElement]++; counts[p.branchElement]++; });
    const sorted = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
    return {
      pillars, counts, solarYear,
      yearAnimal: BRANCHES[yBranch].replace(/^.*\((.*)\)$/, "$1"),
      dayMaster: STEMS[dStem], dayMasterIndex: dStem, dayMasterElement: STEM_ELEMENT[dStem],
      strongest: sorted[0], weakest: sorted[sorted.length - 1],
      missing: sorted.filter(k => counts[k] === 0)
    };
  }

  /* ---------- numerology ---------- */
  function digitalRoot(n) { n = Math.abs(n); while (n > 9) { n = String(n).split("").reduce((a, c) => a + +c, 0); } return n; }
  function reduceKeepMaster(n) {
    n = Math.abs(n);
    while (n > 9 && n !== 11 && n !== 22 && n !== 33) { n = String(n).split("").reduce((a, c) => a + +c, 0); }
    return n;
  }
  const LETTERS = { a: 1, b: 2, c: 3, d: 4, e: 5, f: 6, g: 7, h: 8, i: 9, j: 1, k: 2, l: 3, m: 4, n: 5, o: 6, p: 7, q: 8, r: 9, s: 1, t: 2, u: 3, v: 4, w: 5, x: 6, y: 7, z: 8 };

  function numerology(name, y, mo, d) {
    const digits = String(y) + String(mo).padStart(2, "0") + String(d).padStart(2, "0");
    const lifePath = reduceKeepMaster(digits.split("").reduce((a, c) => a + +c, 0));
    const pySum = (String(mo) + String(d) + "2026").split("").reduce((a, c) => a + +c, 0);
    const personalYear = digitalRoot(pySum);
    const birthdayNumber = reduceKeepMaster(d);
    let expression = null, soulUrge = null;
    const clean = (name || "").toLowerCase().replace(/[^a-z]/g, "");
    if (clean.length > 1) {
      expression = reduceKeepMaster(clean.split("").reduce((a, c) => a + (LETTERS[c] || 0), 0));
      const vowels = clean.split("").filter(c => "aeiou".includes(c));
      if (vowels.length) soulUrge = reduceKeepMaster(vowels.reduce((a, c) => a + (LETTERS[c] || 0), 0));
    }
    return { lifePath, personalYear, birthdayNumber, expression, soulUrge };
  }

  /* ---------- aspects ---------- */
  const ASPECTS = [
    { key: "conjunction", name: "conjunction", angle: 0, glyph: "☌", orb: 8, orbFast: 6, verb: "conjunct" },
    { key: "opposition", name: "opposition", angle: 180, glyph: "☍", orb: 8, orbFast: 6, verb: "opposite" },
    { key: "trine", name: "trine", angle: 120, glyph: "△", orb: 7, orbFast: 5, verb: "trine" },
    { key: "square", name: "square", angle: 90, glyph: "□", orb: 7, orbFast: 5, verb: "square" },
    { key: "sextile", name: "sextile", angle: 60, glyph: "⚹", orb: 5, orbFast: 3, verb: "sextile" }
  ];
  const LUM = { sun: 1, moon: 1 };

  function findAspects(points) {
    const out = [];
    const keys = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto", "asc", "mc"];
    for (let i = 0; i < keys.length; i++) {
      for (let j = i + 1; j < keys.length; j++) {
        const a = points[keys[i]], b = points[keys[j]];
        if (!a || !b) continue;
        let diff = Math.abs(norm360(a.lon - b.lon));
        if (diff > 180) diff = 360 - diff;
        for (const asp of ASPECTS) {
          const orb = (LUM[keys[i]] || LUM[keys[j]]) ? asp.orb : asp.orbFast;
          const delta = Math.abs(diff - asp.angle);
          if (delta <= orb) {
            out.push({ a: keys[i], b: keys[j], aName: a.name, bName: b.name, aspect: asp, orb: delta, exact: diff });
            break;
          }
        }
      }
    }
    return out.sort((x, y) => x.orb - y.orb);
  }

  /* ---------- main ---------- */
  function computeChart(input) {
    const y = +input.y, mo = +input.mo, d = +input.d;
    const hh = input.timeKnown ? +input.hh : 12;
    const mi = input.timeKnown ? +input.mi : 0;
    const instant = localToInstant(y, mo, d, hh, mi, input.tz);
    const angles = ascendant(instant, +input.lat, +input.lon);

    const points = {};
    BODIES.forEach(b => {
      const lon = lonOf(b.body, instant);
      const later = lonOf(b.body, new Date(instant.getTime() + 12 * 3600 * 1000));
      const earlier = lonOf(b.body, new Date(instant.getTime() - 12 * 3600 * 1000));
      let delta = later - earlier;
      if (delta > 180) delta -= 360;
      if (delta < -180) delta += 360;
      const info = fmtDeg(lon);
      points[b.key] = { key: b.key, name: b.name, glyph: b.glyph, lon, retro: delta < 0, ...info };
    });
    const nodeLon = meanNode(instant);
    points.node = { key: "node", name: "North Node", glyph: "☊", lon: nodeLon, retro: true, isNode: true, ...fmtDeg(nodeLon) };
    const ascInfo = fmtDeg(angles.asc), mcInfo = fmtDeg(angles.mc);
    points.asc = { key: "asc", name: "Ascendant", glyph: "AC", lon: angles.asc, retro: false, ...ascInfo };
    points.mc = { key: "mc", name: "Midheaven", glyph: "MC", lon: angles.mc, retro: false, ...mcInfo };
    points.dsc = { key: "dsc", name: "Descendant", glyph: "DC", lon: norm360(angles.asc + 180), retro: false, ...fmtDeg(angles.asc + 180) };
    points.ic = { key: "ic", name: "IC", glyph: "IC", lon: norm360(angles.mc + 180), retro: false, ...fmtDeg(angles.mc + 180) };

    // whole-sign houses from the ascendant
    const ascSign = points.asc.sign;
    Object.values(points).forEach(p => {
      if (p.key === "asc" || p.key === "mc" || p.key === "dsc" || p.key === "ic") return;
      p.house = ((p.sign - ascSign + 12) % 12) + 1;
    });
    points.asc.house = 1; points.dsc.house = 7;

    const houseSigns = [];
    for (let h = 1; h <= 12; h++) houseSigns[h] = (ascSign + h - 1) % 12;

    const elements = { fire: 0, earth: 0, air: 0, water: 0 };
    const modalities = { cardinal: 0, fixed: 0, mutable: 0 };
    ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto"].forEach(k => {
      elements[ELEMENT_OF[points[k].sign]]++;
      modalities[MODALITY_OF[points[k].sign]]++;
    });
    elements[ELEMENT_OF[ascSign]] += 1;
    modalities[MODALITY_OF[ascSign]] += 1;

    const sunLon = points.sun.lon;
    const bazi = computeBazi(y, mo, d, input.timeKnown ? hh : 12, sunLon);
    const numer = numerology(input.name, y, mo, d);
    const aspects = findAspects(points);
    const phase = A.MoonPhase(instant);

    return {
      input, instant, points, angles, ascSign, houseSigns, elements, modalities, bazi, numer, aspects,
      moonPhase: { angle: phase, name: phaseName(phase), illumination: (1 - Math.cos(toRad(phase))) / 2 },
      utcISO: instant.toISOString(),
      timeKnown: !!input.timeKnown
    };
  }

  function phaseName(deg) {
    const d = norm360(deg);
    if (d < 22.5 || d >= 337.5) return "New Moon";
    if (d < 67.5) return "Waxing Crescent";
    if (d < 112.5) return "First Quarter";
    if (d < 157.5) return "Waxing Gibbous";
    if (d < 202.5) return "Full Moon";
    if (d < 247.5) return "Waning Gibbous";
    if (d < 292.5) return "Last Quarter";
    return "Waning Crescent";
  }

  /* ---------- transits ---------- */
  function scanTransits(chart, fromDate, toDate) {
    const targets = [
      { key: "sun", label: "Sun" }, { key: "moon", label: "Moon" }, { key: "venus", label: "Venus" },
      { key: "mars", label: "Mars" }, { key: "asc", label: "Ascendant" },
      { key: "mc", label: "Midheaven" }
    ];
    const transiting = ["jupiter", "saturn", "uranus", "neptune", "pluto"];
    const hits = [];
    const step = 1;
    const lastHit = {};
    for (let t = fromDate.getTime(); t <= toDate.getTime(); t += step * MS_DAY) {
      const date = new Date(t);
      transiting.forEach(bk => {
        const lon = lonOf(BODIES.find(b => b.key === bk).body, date);
        targets.forEach(tg => {
          let diff = Math.abs(norm360(lon - chart.points[tg.key].lon));
          if (diff > 180) diff = 360 - diff;
          for (const asp of ASPECTS) {
            const delta = Math.abs(diff - asp.angle);
            if (delta < 0.3) {
              const key = bk + "|" + tg.key + "|" + asp.key + "|" + (asp.key === "conjunction" ? (lon < chart.points[tg.key].lon ? "w" : "e") : "x");
              const last = lastHit[key];
              if (!last || (date.getTime() - last) > 70 * MS_DAY) {
                hits.push({ date: new Date(date.getTime()), body: bk, target: tg.key, targetLabel: tg.label, aspect: asp.key, exact: diff });
                lastHit[key] = date.getTime();
              }
              break;
            }
          }
        });
      });
    }
    return hits;
  }

  function retroWindows(bodyName, fromDate, toDate) {
    const out = [];
    let prev = null;
    for (let t = fromDate.getTime(); t <= toDate.getTime(); t += MS_DAY) {
      const date = new Date(t);
      const l1 = lonOf(bodyName, date);
      const l2 = lonOf(bodyName, new Date(t + MS_DAY));
      let d = l2 - l1; if (d > 180) d -= 360; if (d < -180) d += 360;
      const retro = d < 0;
      if (prev === null) prev = retro;
      if (retro !== prev) { out.push({ date: new Date(t), starts: retro }); prev = retro; }
    }
    const merged = [];
    for (let i = 0; i < out.length; i += 2) {
      if (out[i] && out[i + 1]) merged.push({ start: out[i].date, end: out[i + 1].date });
    }
    return merged;
  }

  function ingressDates(fromDate, toDate) {
    const bodies = ["jupiter", "saturn", "uranus", "neptune", "pluto"];
    const out = [];
    bodies.forEach(bk => {
      const name = BODIES.find(b => b.key === bk).body;
      let prevSign = null;
      for (let t = fromDate.getTime(); t <= toDate.getTime(); t += MS_DAY) {
        const date = new Date(t);
        const sign = Math.floor(lonOf(name, date) / 30);
        if (prevSign !== null && sign !== prevSign) out.push({ date: new Date(date.getTime()), body: bk, from: prevSign, to: sign });
        prevSign = sign;
      }
    });
    return out.filter(x => x).sort((a, b) => a.date - b.date);
  }

  window.Moonwake = {
    SIGNS, SIGN_GLYPH, ELEMENT_OF, MODALITY_OF, SIGN_RULER, RULAR, BODIES, ASPECTS,
    norm360, fmtDeg, computeChart, scanTransits, retroWindows, ingressDates, lonOf,
    localToInstant, tzOffsetMinutes, digitalRoot, reduceKeepMaster,
    STEMS, BRANCHES, STEM_CH, BRANCH_CH, STEM_ELEMENT, BRANCH_ELEMENT, STEM_YIN
  };
})();
