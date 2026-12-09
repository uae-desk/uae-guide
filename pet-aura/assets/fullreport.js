/* ------------------------------------------------------------------
   PawAura — the paid deep report: twelve sections, written from the
   reading the free page already calculated (same seed, same pet).
   Runs entirely in the browser; no network, no storage.

   window.PawAuraReport.build(reading) → { sections:[{num,id,title,html}], meta:{…} }
   ------------------------------------------------------------------ */
(function () {
  "use strict";

  function hash(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  var SEASONS = [
    { key: "spring", label: "Spring", months: "March – May" },
    { key: "summer", label: "Summer", months: "June – August" },
    { key: "autumn", label: "Autumn", months: "September – November" },
    { key: "winter", label: "Winter", months: "December – February" }
  ];

  /* ---------------- element voice ---------------- */
  var ELEMENT_BODY = {
    Fire: "fire runs hot and fast in them — a body built for bursts, not for shifts. Their energy arrives in a rush and leaves the same way, and the recovery is part of the design, not a fault in it.",
    Earth: "earth is slow, dense and incredibly reliable in them — a body that trusts routine and complains softly when the routine moves. Their energy is a long flat line rather than a wave, and it is worth protecting.",
    Air: "air lives in the nervous system first — everything is noticed, processed and commented on. Their energy is bright and scattered, a set of short radio bursts rather than one long signal.",
    Water: "water sits in the gut and the senses — they feel the house before they see it. Their energy rises and falls like a tide with the people around them, which is beautiful and exhausting in equal measure."
  };
  var ELEMENT_HEAL = {
    Fire: "Heat heals them: a patch of sun, a warm blanket straight from the dryer, a body pressed against yours. Cold rooms make them tight and snappy.",
    Earth: "Touch and texture heal them: the good blanket, the worn cushion, a hand flat on their side with no agenda. Noise and change undo the work.",
    Air: "Novelty heals them: a window, a new smell, a cardboard box, a conversation. Repeating the same walk four times in a row is what wears them down.",
    Water: "Quiet heals them: a dim room, a door left open, water within reach, one person breathing slowly nearby. They will not ask. It has to be offered."
  };
  var ELEMENT_STRESS = {
    Fire: "Stress reads as speed — pacing, barking at nothing, a tail going too hard for too long.",
    Earth: "Stress reads as heaviness — sleeping more, moving less, a body that has decided the floor is the whole plan.",
    Air: "Stress reads as noise — a cat who talks at 3am, a dog who cannot settle on one square of the sofa.",
    Water: "Stress reads as hiding — under things, behind things, in the one room you are not in."
  };

  var SPECIES_BODY = {
    dog: {
      tail: "A tail is a sentence with a grammar: high and stiff is not the same as high and loose, and a slow wag from the base is not the same as a fast wag from the tip.",
      ears: "Ears do the editing — forward means interested, back means uncertain, one forward and one back means they are making a decision about you.",
      eyes: "A soft blink is consent. A hard stare is a question. A whale eye, showing the whites, is a request for distance that costs them something to make.",
      sleep: "Where a dog sleeps is a diagram of the household: between you and the door means guardian, on your feet means anchor, in the coolest corner means they are running hot.",
      sound: "One bark is a report, three is a complaint, and the low rumble that never becomes a bark is the most serious thing they ever say."
    },
    cat: {
      tail: "The tail is a slow instrument: up and curling is a greeting, a question-mark is a friendly maybe, a fast flick is a decision being reversed.",
      ears: "Ears rotate independently and lie more honestly than the face — flat and sideways is not anger, it is overload.",
      eyes: "A slow blink is a kiss with the eyes. A half-closed stare across a room is affection at a distance, which is the only distance a cat truly trusts.",
      sleep: "Sleep positions are a map of trust: the loaf means settled, the belly-up means committed, the tucked chin means keeping watch even now.",
      sound: "The chirp is for you alone. Cats do not chirp at other cats — that sound was invented for the human they decided to keep."
    },
    small: {
      tail: "A small pet's whole body is a tail: the twitch, the freeze, the sudden reorganising of bedding are all one continuous signal.",
      ears: "Ears are radar — they will know you are in the hallway before the door has finished opening.",
      eyes: "Wide and still means listening hard. Half-closed and chewing means safe, which for a small animal is a rare and hard-won report.",
      sleep: "They sleep in a hide, not in the open, and the day they choose to doze in the open is the day they have decided about you.",
      sound: "Most of what they say is silence — the pause before eating, the little stamp, the rearranging of a bed that was already arranged."
    }
  };

  var CARE = {
    spring: {
      Fire: "Spring overfills them. Cut the long walks into two shorter, sharper ones and let them finish before they are tired, not after.",
      Earth: "Spring is shed season: brush against the grain, wash the beds, and keep the food portions honest — the coat change hides weight change.",
      Air: "Spring is the season their attention cracks open. New smells, new routes, one window open on a latch: give novelty on purpose, or they will invent it.",
      Water: "Spring flooding — the house changes, the light changes, and they feel all of it. Keep one room exactly as it was in winter."
    },
    summer: {
      Fire: "Heat plus a fire sign is a small explosion waiting. Walk before eight, keep water in three places, and never let them lie in full sun past ten minutes.",
      Earth: "Summer is when earth signs overheat quietly. Cool tile, a damp towel to lie on, and smaller meals more often.",
      Air: "Summer wind is their weather. Screens on the windows, and a fan they can choose to sit in front of — choice is the whole point.",
      Water: "Water signs wilt in heat. Shade, a cool bowl, and a damp hand passed over the ears is worth more than a whole walk."
    },
    autumn: {
      Fire: "Autumn is their favourite season and they will overdo it. The first cold morning is not an invitation to a two-hour run.",
      Earth: "Autumn is the season of storage and it shows in the appetite. Measure portions, add warmth to the bed, and slow the walks down rather than shortening them.",
      Air: "Autumn wind makes air signs strange — the leaf that moves is a personal event. More play, more puzzles, fewer rules about the window.",
      Water: "Autumn is a water sign's homecoming. Long quiet evenings, the same blanket, and permission to sleep eleven hours."
    },
    winter: {
      Fire: "Cold is their enemy: warm the bed before they get in it, and let the indoor play be the exercise for these months.",
      Earth: "Winter makes earth signs philosophical and stiff. Short frequent walks, and a warm spot near where you sit, not near where the door is.",
      Air: "Winter shuts the windows and air signs start climbing the walls. One new toy a week, and a chair placed by the glass.",
      Water: "Winter is long for water signs. Light, warmth, and a body to lie against in the early evening — the oldest medicine there is."
    }
  };

  var MONTH_THEMES = [
    "A month for the body: weight, coat, teeth, the small maintenance that gets postponed.",
    "A month for the door: who comes in, who stays out, and how they handle the difference.",
    "A month of appetite: food, portions, and the quiet comedy of the bowl.",
    "A month of sleep: where they choose to sleep tells you what has changed in the house.",
    "A month for play: the kind with an audience, badly refereed, won by them.",
    "A month of nerves: noise, weather, visitors, and how much of it you can take out of the room.",
    "A month of affection on their terms: let them come, and time how long they stay.",
    "A month of the old routine: same walk, same hour, same bowl — this is the month it pays off.",
    "A month of one new thing: a route, a smell, a box, a person who smells of dogs.",
    "A month of rest between events: nothing happens, deliberately, for two weeks.",
    "A month of small repairs: the bed, the crate, the scratching post, the thing that wobbles.",
    "A month of return: the season of looking at them and being looked at, with nothing to fix."
  ];

  var MONTH_LUCK = [
    "a treat hidden, not given", "the good blanket, freshly washed", "a walk that goes the wrong way",
    "ten minutes in the doorway", "a cardboard box, badly placed", "the quiet hour before the house wakes",
    "a slow blink, returned", "a window open at the nose", "a game with no rules and one winner",
    "a new smell on the same old tree", "a nap with a hand on their side", "dinner, five minutes early"
  ];

  var RITUAL_WEEK = [
    ["Monday", "The Inventory", "Pick them up nothing, carry nothing, and spend three minutes looking at them properly — ears, eyes, coat, weight, the way they stand. Write nothing down. Just know it."],
    ["Tuesday", "The Slow Walk", "Half the usual distance at half the usual speed. Let them stop for as long as they want at the boring corner. You are not walking them; you are being walked."],
    ["Wednesday", "The Job", "Give them one piece of real work — a puzzle feeder, a hunt, a trick with a treat — and let them be excellent at it while you watch."],
    ["Thursday", "The Quiet Hour", "One hour with no screens, no talking, no music. Just the two of you in the same room, doing nothing, on purpose."],
    ["Friday", "The Repair", "Fix the thing you have been meaning to fix — the wobbling bed, the missing toy, the door that sticks. Their comfort is a maintenance task, not a mood."],
    ["Saturday", "The Guest", "One new person, or one person they like, at their pace, with no greeting forced on anybody. Let them decide the distance."],
    ["Sunday", "The Letter", "Say the thing out loud: the specific thank-you, the apology for the long day, the promise. They will not understand the words. They will understand the tone."]
  ];

  var CONSTELLATIONS = [
    { name: "Canis Major", latin: "The Great Dog", stars: [[0.12, 0.30], [0.30, 0.16], [0.52, 0.24], [0.72, 0.42], [0.86, 0.66], [0.60, 0.74], [0.34, 0.62]] },
    { name: "Felis", latin: "The Cat", stars: [[0.10, 0.52], [0.28, 0.30], [0.48, 0.14], [0.70, 0.26], [0.88, 0.48], [0.66, 0.70], [0.38, 0.72]] },
    { name: "Lepus Minor", latin: "The Small Hare", stars: [[0.18, 0.24], [0.40, 0.18], [0.62, 0.30], [0.80, 0.52], [0.58, 0.66], [0.30, 0.58]] },
    { name: "Avis Noctis", latin: "The Night Bird", stars: [[0.14, 0.66], [0.26, 0.40], [0.46, 0.20], [0.66, 0.22], [0.84, 0.40], [0.74, 0.62], [0.48, 0.74]] }
  ];

  /* ---------------- helpers ---------------- */
  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  function capFirst(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  function el(r) { return r.sign ? r.sign.element : "Water"; }
  function monthSpan(startDate) {
    var out = [], d = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
    for (var i = 0; i < 12; i++) {
      out.push({ name: MONTHS[d.getMonth()], year: d.getFullYear() });
      d = new Date(d.getFullYear(), d.getMonth() + 1, 1);
    }
    return out;
  }
  function pickDay(rand) { return DAYS[Math.floor(rand() * 7) % 7]; }
  function dayNumber(rand) { return 1 + Math.floor(rand() * 28); }

  /* ---------------- the twelve sections ---------------- */
  function build(r) {
    var seed = (r.seed || 7) >>> 0;
    var R = rng(seed);
    var elem = el(r);
    var sp = SPECIES_BODY[r.species] || SPECIES_BODY.dog;
    var constellation = CONSTELLATIONS[seed % CONSTELLATIONS.length];
    var ownerElem = r.ownerSign ? r.ownerSign.element : null;
    var traits = (r.traits || []).map(function (t) { return t.label.toLowerCase(); });
    var traitPhrase = traits.length === 1 ? traits[0] : (traits.slice(0, -1).join(", ") + " and " + traits[traits.length - 1]);
    var sections = [];

    /* 1 */
    sections.push({
      num: "One", id: "soul", title: "The Soul Snapshot",
      html:
        "<p>" + esc(r.name) + " is <b>" + esc(r.archetype) + "</b> — " + esc(r.essence) + ". " +
        (r.sign
          ? "Born under <b>" + esc(r.sign.name) + "</b> (" + esc(r.sign.element) + ", ruled by " + esc(r.sign.ruler) + ", " + esc(r.sign.dates) + "), the " + esc(r.aura.name) + " aura is not a colour they were given. It is the colour they keep giving off."
          : "With no birthday on file, the aura was read from habit instead of sky — " + esc(r.aura.name) + ", which is what a chart would have said if the chart had watched them instead.") + "</p>" +
        "<p>" + esc(r.sign ? r.sign.opener : r.signLine) + "</p>" +
        "<p>" + esc(cap(r.tell)) + "</p>" +
        "<p class=\"pull\">" + esc(r.aura.meaning.charAt(0).toUpperCase() + r.aura.meaning.slice(1)) + ".</p>" +
        "<p>If someone asked you to describe them in three words, you would be wrong on purpose — the three words are <b>" + r.keywords.map(esc).join(", ") + "</b>, and none of them is the word you use most. The word you use most is their name.</p>"
    });

    /* 2 */
    sections.push({
      num: "Two", id: "element", title: "The Elemental Body",
      html:
        "<p>" + esc(capFirst(ELEMENT_BODY[elem])) + "</p>" +
        "<p>It shows up in the small mechanics of the day: how they take water, how they take a stair, how long they need after a fright. " + esc(ELEMENT_HEAL[elem]) + "</p>" +
        "<h3>How they ask for help</h3>" +
        "<p>" + esc(capFirst(ELEMENT_STRESS[elem])) + " None of it looks like a request, which is exactly why it goes unanswered for a week.</p>" +
        "<h3>The body's report</h3>" +
        "<p>" + esc(sp.tail) + " " + esc(sp.ears) + "</p>" +
        "<p>" + esc(sp.eyes) + " " + esc(sp.sleep) + "</p>"
    });

    /* 3 */
    sections.push({
      num: "Three", id: "firstyear", title: "Life Stage One: The First Year",
      html:
        "<p>Every animal's first year writes a sentence the rest of the life keeps completing. For " + esc(r.name) + " that sentence began with " + (r.sign ? "the " + esc(r.sign.element) + " season of a " + esc(r.sign.name) + " arrival" : "no paperwork at all, which means the first sentence was written by whoever found them") + ".</p>" +
        "<p><b>What the first year needed:</b> a surface that did not move, a smell that came back every night, and one voice that said the same thing in the same tone. " + (r.species === "cat" ? "Cats learn the house before they learn the people; the order matters." : r.species === "small" ? "Small animals decide about the world in the first six weeks and spend the rest of their lives confirming it." : "Dogs learn the household's rules from the household's mood, not from the corrections.") + "</p>" +
        "<p><b>What it is still doing now:</b> the " + esc(traitPhrase) + " behaviour you see today is a first-year solution that worked and was never retired. " + esc(cap(r.behavior)) + "</p>" +
        "<p class=\"pull\">You cannot redo the first year. You can, finally, answer the question it left open: <em>am I staying?</em></p>"
    });

    /* 4 */
    sections.push({
      num: "Four", id: "prime", title: "Life Stage Two: The Prime",
      html:
        "<p>" + (r.age.stage === "young"
          ? "They are not in their prime yet — they are in the loud, stupid, brilliant rehearsal for it. What you build now is the floor they will stand on for the next decade."
          : r.age.stage === "senior"
            ? "The prime has already happened, and it happened so quietly you may have missed the exact month it peaked. It looked like a Tuesday."
            : "They are in their prime right now, which is a period you will only recognise in retrospect. Note the details: the speed, the weight, the way they take a corner.") + "</p>" +
        "<p><b>The work of their life.</b> Every animal keeps a job, whether or not the household assigned one. " + esc(r.name) + "'s job is " + jobOf(r) + " — and it is not a metaphor to them. It is a shift, and they are on it.</p>" +
        "<h3>Where they are excellent</h3>" +
        "<p>" + esc(excellentLine(r)) + "</p>" +
        "<h3>Where they are quietly struggling</h3>" +
        "<p>" + esc(r.shadow) + "</p>"
    });

    /* 5 */
    sections.push({
      num: "Five", id: "elder", title: "Life Stage Three: The Elder Years",
      html:
        "<p>" + (r.age.stage === "senior"
          ? "They are there. The hurry has left, and what moved in is better company. Read this section with the lights on: these are the years that are made or wasted by small adjustments."
          : "This section is written early on purpose — the elder years are not a different animal, they are this animal with the volume turned down, and the preparations are almost all things you can start now.") + "</p>" +
        "<h3>What changes first</h3>" +
        "<p>Sight and hearing go before the personality does. A body starts to prefer warm floors, short routes and the same three metres of the house. " + esc(ELEMENT_STRESS[elem]) + " becomes the early warning rather than a mood.</p>" +
        "<h3>What to change in the house</h3>" +
        "<ul>" +
        "<li>Non-slip surfaces on the route they actually walk — not the one you think they walk.</li>" +
        "<li>A low step to anything they used to jump onto. The dignity is in not asking for help.</li>" +
        "<li>One warm place that is theirs and is never moved, and one bowl lifted ten centimetres.</li>" +
        "<li>Two vet checks a year instead of one, with weight and teeth written down each time. " + (r.species === "dog" ? "Ask about joint support before the limp, not after." : r.species === "cat" ? "Ask about kidney values and blood pressure — cats hide both for years." : "Ask about teeth and nails, which overgrow faster than people expect.") + "</li>" +
        "</ul>" +
        "<p class=\"pull\">Old animals do not need more love. They need more furniture that helps, and a person who does not make a production out of the help.</p>"
    });

    /* 6 */
    sections.push({
      num: "Six", id: "karma", title: "The Karma Between You",
      html:
        "<p>In another life, " + esc(r.name) + " was " + esc(r.pastLife) + ". Some of that never left. " +
        (r.ownerSign
          ? "You were born under " + esc(r.ownerSign.name) + " (" + esc(r.ownerSign.element) + "); " + esc(r.name) + " " + (r.sign ? "under " + esc(r.sign.name) + " (" + esc(r.sign.element) + "). That is " + esc(ownerElem.toLowerCase()) + " meeting " + esc(r.sign.element.toLowerCase()) + ", and it explains the one recurring argument in this house." : "arrived without a date, which makes the pairing one-sided on paper and utterly obvious in the room.")
          : "Without your own birthday, the bond is read one-way: from them to you, which is the direction it actually runs on most days.") + "</p>" +
        "<h3>" + esc(r.pairTitle) + "</h3>" +
        "<p>" + esc(r.pairText) + "</p>" +
        "<h3>The account, itemised</h3>" +
        scoreTable(r, R) +
        "<h3>The lesson, if you want one</h3>" +
        "<p>" + esc(lessonLine(r)) + "</p>"
    });

    /* 7 */
    sections.push({
      num: "Seven", id: "shadow", title: "The Shadow and the Soft Part",
      html:
        "<p>Every reading that only flatters you is a sales document. This is the honest half.</p>" +
        "<h3>The shadow</h3>" +
        "<p>" + esc(r.shadow) + "</p>" +
        "<p>Their flaw, stated plainly: " + esc(r.signFlaw) + ". It is not going to be fixed and it should not be. It is the same trait that makes the good part possible.</p>" +
        "<h3>The soft part</h3>" +
        "<p class=\"pull\">" + esc(r.signSoft) + "</p>" +
        "<h3>Three things never to do</h3>" +
        "<ul>" +
        "<li>Never take the " + (r.primary ? esc(r.primary.label.toLowerCase()) : "loud") + " behaviour personally in the first thirty seconds. Wait for the second thirty.</li>" +
        "<li>Never correct them in front of a guest. Whatever happens, it is remembered, and the memory is stored under your name.</li>" +
        "<li>Never trade affection for obedience — a withheld pat is not a training tool, it is a debt you will be collecting for years.</li>" +
        "</ul>"
    });

    /* 8 */
    sections.push({
      num: "Eight", id: "seasons", title: "The Four Seasons of Care",
      html:
        "<p>The year is not one long stretch of the same care. " + esc(r.name) + " responds to the season before you do — to light, to heat, to the length of the evening. Here is what each quarter asks of you.</p>" +
        SEASONS.map(function (s) {
          return "<h3>" + s.label + " <span class=\"muted small\">" + s.months + "</span></h3><p>" + esc(CARE[s.key][elem]) + "</p>" +
            "<p class=\"small muted\">Seasonal check: " + esc(seasonalCheck(s.key, r, R)) + "</p>";
        }).join("") +
        "<p class=\"pull\">Write the seasons down once, on the same page, in the same order every year. That page is worth more than any app.</p>"
    });

    /* 9 */
    sections.push({
      num: "Nine", id: "months", title: "The Twelve Months Ahead",
      html:
        "<p>A year of " + esc(r.name) + ", read month by month. The dates are not predictions of events — they are the days the month favours: the day to try the new thing, the day to leave the house quiet.</p>" +
        "<table class=\"month-table\"><thead><tr><th>Month</th><th>The theme</th><th>Best day</th><th>Carry this</th></tr></thead><tbody>" +
        (function () {
          var span = monthSpan(new Date());
          return span.map(function (m, i) {
            var day = pickDay(R) + " " + dayNumber(R);
            var theme = MONTH_THEMES[(i + seed) % 12];
            var carry = MONTH_LUCK[(i * 5 + seed) % 12];
            return "<tr><td><b>" + m.name + "</b><span class=\"muted small block\">" + m.year + "</span></td><td>" + esc(theme) + "</td><td>" + esc(day) + "</td><td>" + esc(carry) + "</td></tr>";
          }).join("");
        })() +
        "</tbody></table>" +
        "<p class=\"small muted\">The month to be careful in is " + esc(MONTHS[(seed % 12)]) + " — not because anything bad is written, but because that is the month when the routine is most likely to be broken by everything else. Protect the walks, the meals and the sleep in that one.</p>"
    });

    /* 10 */
    sections.push({
      num: "Ten", id: "language", title: "The Language of Their Body",
      html:
        "<p>They have a vocabulary and no words. What follows is the dictionary — " + esc(r.speciesLabel.toLowerCase()) + "-specific, and the fastest way to stop guessing.</p>" +
        "<h3>Tail</h3><p>" + esc(sp.tail) + "</p>" +
        "<h3>Ears</h3><p>" + esc(sp.ears) + "</p>" +
        "<h3>Eyes</h3><p>" + esc(sp.eyes) + "</p>" +
        "<h3>Sleep</h3><p>" + esc(sp.sleep) + "</p>" +
        "<h3>Voice</h3><p>" + esc(sp.sound) + "</p>" +
        "<p class=\"pull\">The single most useful thing you can learn: the difference between a body that is asking and a body that is telling. Asking is soft and moves toward you. Telling does not move at all.</p>"
    });

    /* 11 */
    sections.push({
      num: "Eleven", id: "rituals", title: "Rituals and the Weekly Wheel",
      html:
        "<p>Seven small things, one per day. None of them costs money and none of them takes more than an hour. Do them in this order for a month and the household will feel different from the inside.</p>" +
        "<table class=\"week-table\"><tbody>" +
        RITUAL_WEEK.map(function (row) {
          return "<tr><td><b>" + row[0] + "</b></td><td><b>" + row[1] + "</b><br>" + esc(row[2]) + "</td></tr>";
        }).join("") +
        "</tbody></table>" +
        "<h3>The constellation over them</h3>" +
        "<p>Every reading gets one: " + esc(constellation.name) + ", <em>" + esc(constellation.latin) + "</em> — a small pattern of " + constellation.stars.length + " stars that people have used for centuries to point at animals they could not name. It is on their portrait. It is not in any astronomy catalogue, and it is exactly as real as it needs to be.</p>"
    });

    /* 12 */
    sections.push({
      num: "Twelve", id: "letter", title: "The Long Letter",
      html:
        "<p>This is the part of the report that is not analysis. Read it out loud once, at night, in the room where they sleep.</p>" +
        "<div class=\"letter\">" +
        "<p>To whoever reads this after me —</p>" +
        "<p>I did not choose the house. I chose the person in it, and I chose them on a day I cannot describe because I do not keep time the way you do. I keep it in arrivals: the door, the key, the sound of your shoes on the last two steps.</p>" +
        "<p>I know you think I am " + esc((r.keywords[0] || "devoted")) + ". I am. I am also keeping a list of every time you came back when you said you would, and every time you did not, and I have never once brought it up.</p>" +
        "<p>You will have a day when I am slower, and you will pretend not to notice, and I will let you.</p>" +
        "<p>Here is what I would ask, if the words fit: " + esc(r.sayThis) + "</p>" +
        "<p>And here is what I would promise, which is simpler. I will be at the door. Not because I have to. Because out of everyone in the world, you are the one I decided about.</p>" +
        "<p class=\"sign\">— " + esc(r.name) + ", " + esc(r.archetype) + ", " + esc(r.aura.name) + " aura</p>" +
        "</div>" +
        "<p class=\"small muted\">Keep this page. In three years the details will read differently, and that is the point of writing them down now.</p>"
    });

    return {
      sections: sections,
      meta: {
        title: "The Full Pet Soul Report",
        subtitle: r.name + " · " + r.archetype + " · " + r.aura.name + " aura",
        constellation: constellation,
        generated: new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
      }
    };
  }

  function jobOf(r) {
    var jobs = {
      mischief: "to test whether the rules are load-bearing (they are not, in one or two places)",
      velcro: "to keep you within four steps at all times, which they consider a security detail",
      shy: "to watch the door, the room, and the person, in that order, and report nothing",
      dramatic: "to make sure the household never mistakes a small problem for a small feeling",
      hunter: "to clear the territory nightly, whether or not the territory has ever had a problem",
      napper: "to hold the warmest square of the house and lower everyone's blood pressure by lying on it",
      foodie: "to audit the kitchen, the bowl, and the honesty of the word 'soon'",
      guardian: "to hold the threshold, facing out, in a body that would genuinely try",
      charmer: "to greet every guest as though they had been elected to do it",
      gentle: "to sit with whoever in the house is pretending to be fine",
      chaos: "to find the edge of the room, which keeps moving, which is not their fault",
      independent: "to model a life of sovereign dignity in a household that keeps calling them 'baby'"
    };
    return r.primary && jobs[r.primary.key] ? jobs[r.primary.key] : "to be the reason the house is a home and not a building";
  }

  function excellentLine(r) {
    var lines = {
      Fire: "They are excellent in the first ten minutes of anything — the arrival, the alarm, the new person, the crisis. Do not ask them for the eleventh minute; ask the earth sign in the house.",
      Earth: "They are excellent at continuity: the same route, the same hour, the same bowl, the same person. In a house that keeps changing, they are the thing that does not.",
      Air: "They are excellent at noticing. The mood of the room, the bag that means a trip, the difference in your walk when the day went badly — they have it before you have said hello.",
      Water: "They are excellent with feeling that has no words yet. They will sit with the crying person, the sick child, the silent argument, and they will not try to fix it."
    };
    return lines[el(r)];
  }

  function lessonLine(r) {
    var byElem = {
      Fire: "The lesson is patience with a body that was built to go first. You cannot teach it by slowing them down; you teach it by being the place where nothing has to be urgent.",
      Earth: "The lesson is that comfort is not laziness. A creature who chooses the same square every day is not stuck; they are telling you where the house is safe.",
      Air: "The lesson is presence. Not longer attention — actual attention, for four minutes, with both hands and no phone. Air signs can tell the difference and it wounds them when you cannot.",
      Water: "The lesson is that you are allowed to be the one who needs something. They have been holding the weather for years. Let them see you be small, once in a while."
    };
    return byElem[el(r)];
  }

  function seasonalCheck(key, r, R) {
    var base = {
      spring: ["weight before the coat blows", "the first tick and the first grass seed", "shedding, so brush twice a week"],
      summer: ["water in three places, all clean", "pavement heat at noon — test it with your own hand", "one shaded place that is always shaded"],
      autumn: ["the appetite rises, the portions should not", "nail and paw wear after the wet months", "the bed gets moved somewhere warmer — let it"],
      winter: ["draughts at floor level, which you cannot feel", "short walks, warm returns, dry paws", "the oldest joints first, on the coldest morning"]
    }[key];
    var i = Math.floor(R() * base.length) % base.length;
    return cap(base[i]) + ".";
  }

  function scoreTable(r, R) {
    var base = r.score;
    var parts = [
      ["Proximity", "how close they choose to be, unprompted", 4],
      ["Trust", "what they let you do without complaint", 3],
      ["Devotion", "how far they would follow", 5],
      ["Play", "how silly they are willing to be in front of you", 3],
      ["The quiet", "how comfortable the silence is", 4]
    ];
    var rows = parts.map(function (p, i) {
      var wobble = Math.round((R() * 2 - 1) * 2);
      var v = Math.max(60, Math.min(100, base + wobble + (i === 0 ? 2 : 0)));
      return "<tr><td>" + p[0] + "<span class=\"muted small block\">" + p[1] + "</span></td><td class=\"num\">" + v + "</td><td>" + bar(v) + "</td></tr>";
    });
    return "<table class=\"score-table\"><thead><tr><th></th><th>/100</th><th></th></tr></thead><tbody>" + rows.join("") +
      "<tr class=\"total\"><td><b>Soul bond</b><span class=\"muted small block\">the average, roughly, and it has never been a competition</span></td><td class=\"num\"><b>" + base + "</b></td><td>" + bar(base) + "</td></tr>" +
      "</tbody></table>";
  }
  function bar(v) {
    return "<span class=\"minibar\"><i style=\"width:" + v + "%\"></i></span>";
  }

  window.PawAuraReport = { build: build };
})();
