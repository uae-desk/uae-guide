/* ------------------------------------------------------------------
   PawAura — reading engine.
   Everything runs in the browser. No network calls, no storage.
   Input: name, species, birthday (or rough age), traits, owner birthday.
   Output: a deterministic reading (same pet = same reading), with the
   "today" block changing each day.
   ------------------------------------------------------------------ */
(function () {
  "use strict";

  /* ---------------- zodiac ---------------- */
  var SIGNS = [
    { key: "aries", name: "Aries", dates: "Mar 21 – Apr 19", element: "Fire", ruler: "Mars",
      opener: "Aries pets do not enter rooms. They arrive, and the door forgives them.",
      body: "First to the door, first to the bowl, first to forgive you. Aries in a pet body is pure ignition — a creature who would rather be in trouble for going than be safe for staying.",
      soft: "They fall asleep mid-argument, still pressed against your leg, because they never really stopped guarding you.",
      love: "Loud, physical, a little bit bruised. Love, to an Aries pet, is a contact sport.",
      flaw: "patience is a rumour" },
    { key: "taurus", name: "Taurus", dates: "Apr 20 – May 20", element: "Earth", ruler: "Venus",
      opener: "Taurus pets have opinions about texture, and one of those opinions is you.",
      body: "Slow to move, impossible to rush, deeply committed to the good blanket. Taurus is the pet who turns a house into a home by choosing the exact same square of it every day for nine years.",
      soft: "When they finally lean their whole weight on you, that isn't laziness. That's the confession.",
      love: "Steady, warm, rationed like good butter — and once given, never taken back.",
      flaw: "would rather digest the problem than discuss it" },
    { key: "gemini", name: "Gemini", dates: "May 21 – Jun 20", element: "Air", ruler: "Mercury",
      opener: "Gemini pets treat the house as a network of doors that exist to be tested.",
      body: "Two moods, one body, no warning. They will bark at a leaf and then ignore a stranger, and both reactions will be completely sincere.",
      soft: "They sleep with one ear up, waiting for your key in the lock, and will deny the whole thing at breakfast.",
      love: "Curious, chatty, easily distracted — and always circling back to check that you're still here.",
      flaw: "leaves every room mid-sentence" },
    { key: "cancer", name: "Cancer", dates: "Jun 21 – Jul 22", element: "Water", ruler: "the Moon",
      opener: "Cancer pets keep a small, private ledger of every kindness you have ever done them.",
      body: "They notice the suitcase before it is packed. They know your sad walk from your tired walk. Cancer guards the feeling in the room, not just the room.",
      soft: "They will find your worn shirt in the laundry and make a nest of it, because you smell like safety.",
      love: "Sideways, protective, enormous. They love you the way a shell loves the thing it closes around.",
      flaw: "remembers the one time you were late" },
    { key: "leo", name: "Leo", dates: "Jul 23 – Aug 22", element: "Fire", ruler: "the Sun",
      opener: "Leo pets do not sit in the good chair. The chair becomes theirs by decree.",
      body: "They come into a room and check whether the room noticed. The answer is always yes, because Leo performs even a nap with the confidence of someone being photographed.",
      soft: "The performance stops when the house is empty. Then they are just a warm animal at the window, waiting.",
      love: "Generous, dramatic, entirely real under the ribbon. They choose you publicly, every single time.",
      flaw: "has never once suspected they were the problem" },
    { key: "virgo", name: "Virgo", dates: "Aug 23 – Sep 22", element: "Earth", ruler: "Mercury",
      opener: "Virgo pets have a route, and the route has rules.",
      body: "Same corner, same order, same inspection of the bowl before eating. Virgo keeps the household running by noticing everything you forgot — the dropped crumb, the open cupboard, the mood.",
      soft: "They groom you when they think you're asleep. It is the only way they know how to say the thing out loud.",
      love: "Quiet, precise, expressed in routine. The 3am check-in is a love letter with no signature.",
      flaw: "will fix your feelings whether you asked or not" },
    { key: "libra", name: "Libra", dates: "Sep 23 – Oct 22", element: "Air", ruler: "Venus",
      opener: "Libra pets want everyone in the room to get along, including the two cats who will not.",
      body: "They spread affection evenly, sit between arguing humans, and refuse to pick a favourite blanket because both have feelings.",
      soft: "They hate raised voices. If the house gets loud, a paw lands on your hand like a tiny ambassador sent to end the war.",
      love: "Graceful, fair, flattering. They love you in the way that makes you like yourself more.",
      flaw: "has never made a decision without checking your face first" },
    { key: "scorpio", name: "Scorpio", dates: "Oct 23 – Nov 21", element: "Water", ruler: "Pluto",
      opener: "Scorpio pets have seen things, know things, and will never discuss either.",
      body: "Forty minutes of staring at a wall, then a look at you as if you're the strange one. Devotion and suspicion live in the same body and share a bed.",
      soft: "They let you hold their paw. For a Scorpio pet, that is public. That is a headline.",
      love: "All or nothing, with no interest in the middle. Once you are theirs, you are theirs in every room of this house and the next one.",
      flaw: "keeps one secret for no reason at all" },
    { key: "sagittarius", name: "Sagittarius", dates: "Nov 22 – Dec 21", element: "Fire", ruler: "Jupiter",
      opener: "Sagittarius pets believe every open gate is a personal invitation.",
      body: "They run first and think later, and the joy is so contagious that you end up running too, in slippers, shouting.",
      soft: "They come back. That is the point. However far the field goes, they turn at the gate to make sure you were watching.",
      love: "Adventurous, honest, allergic to being closed in. Love them by keeping the door open — they will choose the house every time.",
      flaw: "has never once arrived when called" },
    { key: "capricorn", name: "Capricorn", dates: "Dec 22 – Jan 19", element: "Earth", ruler: "Saturn",
      opener: "Capricorn pets take the job of being your animal seriously, and the job has a schedule.",
      body: "They patrol, they report, they check the hallway. There is a right time to eat and a wrong time, and one look will tell you which one it is.",
      soft: "They pretend not to need comfort, then fall asleep with their chin on your foot like a small stone monument.",
      love: "Reliable, unsentimental on the surface, permanent underneath. They don't say it. They show up.",
      flaw: "considers rest a form of negligence" },
    { key: "aquarius", name: "Aquarius", dates: "Jan 20 – Feb 18", element: "Air", ruler: "Uranus",
      opener: "Aquarius pets are in this house, but not entirely of it.",
      body: "They sit facing away from the party, then surprise you with a gesture so specifically affectionate that it could only be theirs. They love you from their own orbit.",
      soft: "There is one toy hidden that no one else is allowed to know about. When you find it, they will act as though it was always for you.",
      love: "Unusual, loyal, faintly alien. They choose you on purpose rather than out of habit, and that is rarer.",
      flaw: "answers affection on a seven-second delay" },
    { key: "pisces", name: "Pisces", dates: "Feb 19 – Mar 20", element: "Water", ruler: "Neptune",
      opener: "Pisces pets live about four inches to the left of this world.",
      body: "They stare at a corner where nothing is, and you get the feeling they are watching something you can't see. Then they blink, come back, and put their head on you.",
      soft: "They absorb the mood of the house. If you cry, they are beside you before you have made a sound.",
      love: "Boundless, soft, slightly dissolving. They love you the way water loves a shape: completely, and around every corner of it.",
      flaw: "cannot tell where they end and you begin" }
  ];

  /* first day of each sign, by calendar month; Aries starts the wheel on 21 March */
  var CUSP = { 1: 20, 2: 19, 3: 21, 4: 20, 5: 21, 6: 21, 7: 23, 8: 23, 9: 23, 10: 23, 11: 22, 12: 22 };

  function signFor(dateStr) {
    var p = String(dateStr).split("-");
    var m = parseInt(p[1], 10), d = parseInt(p[2], 10);
    if (!m || !d || m < 1 || m > 12) return null;
    /* SIGNS is ordered Aries → Pisces, and Aries begins in month 3 */
    var idx = d >= CUSP[m] ? (m - 3 + 12) % 12 : (m - 4 + 12) % 12;
    return SIGNS[idx];
  }

  /* ---------------- aura ---------------- */
  var AURAS = {
    aries: { name: "Ember Red", hex: "#E9583F", hex2: "#F4A26B", meaning: "courage that arrives before the plan",
      note: "When an Ember Red aura is tired, it doesn't dim — it gets shorter. Snapping, then leaning on you two minutes later." },
    taurus: { name: "Moss Gold", hex: "#B99544", hex2: "#E6CE8B", meaning: "comfort, patience, and an iron will disguised as a nap",
      note: "A tired Moss Gold aura goes quiet and heavy. That is not sulking. That is a battery that charges on your company." },
    gemini: { name: "Citrine Yellow", hex: "#E8B93C", hex2: "#F7E08A", meaning: "curiosity with legs",
      note: "A tired Citrine aura flickers: half-play, half-nap, and a sudden need to check a different room just in case." },
    cancer: { name: "Pearl Silver", hex: "#A9C3CE", hex2: "#E9F1F2", meaning: "a shell around something very soft",
      note: "A tired Pearl aura hides — under the bed, behind the curtain, in your jumper — and comes out when the house is calm again." },
    leo: { name: "Solar Gold", hex: "#EBA23E", hex2: "#FBE0A6", meaning: "warmth that expects to be noticed",
      note: "A tired Solar Gold aura dims politely, then sleeps with one paw out, in case applause arrives." },
    virgo: { name: "Sage Green", hex: "#7FA36A", hex2: "#CFE0B8", meaning: "care expressed as attention to detail",
      note: "A tired Sage aura over-grooms and over-checks. Give them something small and predictable to finish." },
    libra: { name: "Blush Rose", hex: "#E38C9C", hex2: "#FBD3D8", meaning: "harmony-seeking, beauty-loving, quietly vain",
      note: "A tired Blush aura becomes a peacekeeper with no patience left — flat ears, long looks, one diplomatic sigh." },
    scorpio: { name: "Deep Plum", hex: "#7B4478", hex2: "#C08FB4", meaning: "devotion with a locked door",
      note: "A tired Plum aura watches from the doorway and will not be carried. Sit down at a distance and let them come." },
    sagittarius: { name: "Violet Flame", hex: "#8A6BE0", hex2: "#C9B6F6", meaning: "an appetite for the horizon",
      note: "A tired Violet Flame aura still wants the walk — just a slower, sniffier one, with more stops and fewer rules." },
    capricorn: { name: "Slate Teal", hex: "#3F7F7C", hex2: "#9CC7BD", meaning: "duty wearing a calm face",
      note: "A tired Slate Teal aura works harder instead of resting. Take the job away gently; the nap will follow." },
    aquarius: { name: "Electric Aqua", hex: "#43BFBF", hex2: "#A9ECEA", meaning: "a heart in orbit",
      note: "A tired Electric Aqua aura goes strange instead of still — 3am laps, a new obsession, a bowl moved for no reason." },
    pisces: { name: "Moonwashed Indigo", hex: "#5B6FC9", hex2: "#B4C1F0", meaning: "porous to every feeling in the room",
      note: "A tired Indigo aura absorbs everything and says nothing. They need a dim room and no questions for an hour." }
  };

  /* ---------------- traits ---------------- */
  var TRAITS = [
    { key: "mischief", label: "Mischievous", essence: "a plan in soft paws",
      titles: { dog: "The Velvet Trickster", cat: "The Silk Burglar", small: "The Pocket Tornado" },
      tell: "leaves the room and returns with something {name} knows is contraband — a sock, a pen lid, your left shoe, a quiet threat.",
      behavior: "The naughtiness is not random. It is timed: usually the exact minute you get on a call. {name} is not bored, {name} is curating a reaction, and yours is the only audience that matters.",
      secret: "would like it noted that the sock was asking for it.",
      shadow: "Needs a job with an audience — a puzzle feeder, a trick, a cardboard box with a deadline — or the house becomes the job.",
      lucky: "Let {name} win one (1) argument with a cardboard box." },
    { key: "velcro", label: "Velcro / clingy", essence: "attached by an invisible thread, and the thread is strong",
      titles: { dog: "The Second Shadow", cat: "The Second Skin", small: "The Pocket Passenger" },
      tell: "moves room to room four steps behind you, like a very warm shadow with opinions.",
      behavior: "This is not neediness, it is proximity as a language. {name} is not checking on you, {name} is keeping you — and the bathroom door is a personal insult.",
      secret: "is not following you. is keeping you.",
      shadow: "Practice short, confident separations — five minutes, then ten. Absence rehearsed is absence survived.",
      lucky: "Leave the room for ninety seconds and come back delighted to see {name}." },
    { key: "shy", label: "Shy", essence: "soft entrance, long memory",
      titles: { dog: "The Quiet Doorway", cat: "The Curtained Oracle", small: "The Hushed Pebble" },
      tell: "checks the doorway first, then the person, then the room, and only then decides to exist in it.",
      behavior: "Strangers get the outline; you get the whole book. The shyness is not fear of people, it is a preference for the ones already proven.",
      secret: "would like everyone to stop looking at them, and to continue thinking about them constantly.",
      shadow: "A corner that is theirs, a blanket that smells like home, and time. Never a forced introduction.",
      lucky: "Introduce {name} to one new sound today, from a safe distance, on your lap." },
    { key: "dramatic", label: "Dramatic", essence: "an opera in a body too small for it",
      titles: { dog: "The Grand Stage", cat: "The Opera in Fur", small: "The Tiny Tempest" },
      tell: "produces a sound of genuine grief when the bowl is one inch short of full.",
      behavior: "Everything is felt at full volume and reported immediately. The upside: no one has ever had to guess what {name} needs. It is announced, usually at 6am.",
      secret: "is fine. is completely fine. the whole world may observe how fine they are.",
      shadow: "Don't laugh at the wound, even when the wound is a leaf. The feeling is real, even the theatre is not.",
      lucky: "Give {name} one small, solvable crisis to be brave about today." },
    { key: "hunter", label: "Hunter", essence: "the house has a job, and it is theirs",
      titles: { dog: "The Field General", cat: "The Dawn Assassin", small: "The Needle Claw" },
      tell: "freezes, one paw lifted, ear pointed at a sound no one else in the house can hear.",
      behavior: "The instinct is precise and entirely sincere. {name} surveys the room like territory, and every moving thing has been quietly assessed and ranked.",
      secret: "is aware the toy mouse is not alive. is doing it for you.",
      shadow: "Movement, chasing, ten minutes of real hunting a day — a talented predator with nothing to hunt will hunt the curtains.",
      lucky: "Hide three treats on one obvious path and let {name} find every single one." },
    { key: "napper", label: "Nap machine", essence: "the career is sleep, the hobby is sleep",
      titles: { dog: "The Sunspot Monk", cat: "The Velvet Coma", small: "The Warm Dumpling" },
      tell: "finds the exact square of sun in the room and rotates with it all day, like a slow plant.",
      behavior: "The sleeping is a service. The house gets calmer when {name} is asleep, and {name} knows it — that is why the favourite spot is always within two metres of you.",
      secret: "does not actually need this much sleep. the naps are partly for you.",
      shadow: "Watch for a change in sleeping — much more, or in odd hiding places. That is pain, not laziness.",
      lucky: "Take one ten-minute nap that you are not allowed to feel guilty about." },
    { key: "foodie", label: "Food-obsessed", essence: "the bowl is the first book",
      titles: { dog: "The Crumb Cartographer", cat: "The Butter Inspector", small: "The Seed Baron" },
      tell: "arrives before the food and checks the empty bowl again, in case physics has changed since breakfast.",
      behavior: "Appetite is how {name} reads the day: a good day has four chapters and a plot twist. The kitchen is not a room, it is a relationship.",
      secret: "the diet food is fine. the diet food is not fine.",
      shadow: "Portions and treats paid for in weight, not in guilt. And never the human food that quietly hurts them.",
      lucky: "Serve dinner five minutes early and act like it's a coincidence." },
    { key: "guardian", label: "Guardian", essence: "a door with feelings",
      titles: { dog: "The Oak Door", cat: "The Threshold King", small: "The Watchful Pebble" },
      tell: "sleeps between you and the front door, facing out, in a body that would absolutely try.",
      behavior: "The job is real to {name}, even if the threat is the postman. Protecting you is not a mood, it is a shift that never ends.",
      secret: "would take the door personally, if anything tried to come through it.",
      shadow: "Give the watch a shape with an end — a place to sit, a word that means 'thank you, stand down'.",
      lucky: "Thank {name} out loud for one specific thing they guarded today." },
    { key: "charmer", label: "Charmer", essence: "the mayor of the room, re-elected every time",
      titles: { dog: "The Room's Mayor", cat: "The Crowned Charmer", small: "The Pocket Star" },
      tell: "walks up to strangers as though they have already met, at a party, and got on famously.",
      behavior: "Charm is the strategy and it never fails. Every guest is a new vote, and {name} keeps a private ranking of who said 'oh what a beautiful—' first.",
      secret: "remembers every person who ever called them beautiful. ranks them.",
      shadow: "The confidence cracks when the attention leaves. Teach that the quiet is safe too.",
      lucky: "Let {name} greet one new person today like a tiny ambassador." },
    { key: "gentle", label: "Gentle soul", essence: "an old soul in a body that still fits on your lap",
      titles: { dog: "The Old Soul", cat: "The Paper Lantern", small: "The Cotton Heart" },
      tell: "watches the room first, then goes to the one who needs it — not the one who called.",
      behavior: "There is a stillness in {name} that other animals borrow. Small children, crying adults, new puppies — they all end up near {name} without being told why.",
      secret: "forgives you before you have even said sorry.",
      shadow: "Gentle is not invulnerable. {name} absorbs more than is fair to ask; check for pain quietly and often.",
      lucky: "Sit on the floor at {name}'s level for five minutes tonight, no phone." },
    { key: "chaos", label: "Chaos gremlin", essence: "a beautiful commotion with a tail",
      titles: { dog: "The Beautiful Wreck", cat: "The Midnight Gremlin", small: "The Tumbleweed" },
      tell: "is the only witness to a crash that definitely happened and definitely had nothing to do with them.",
      behavior: "The energy comes in waves with no forecast. {name} is not trying to wreck the room, {name} is trying to find the edge of it, and the edge keeps moving.",
      secret: "is as surprised as you are. every single time.",
      shadow: "The mess is communication. Give the energy somewhere to go before it invents somewhere.",
      lucky: "One long, slightly chaotic play session, and let the house be messy for ten minutes." },
    { key: "independent", label: "Independent", essence: "a sovereign, currently in residence",
      titles: { dog: "The Lone Ranger", cat: "The Rooftop Sovereign", small: "The Small Emperor" },
      tell: "sits facing away from you, then turns to check you are still there, then faces away again.",
      behavior: "Affection is granted, not requested. {name} will not perform for it and will not be summoned — which is exactly why the moment {name} chooses you lands like weather.",
      secret: "is not too good for you. is only pretending.",
      shadow: "Let them come. Calling them teaches them the door is closed; waiting teaches them it was never locked.",
      lucky: "Leave one door open and let {name} decide where the evening happens." }
  ];

  var SPECIES = {
    dog: { label: "Dog", noun: "dog", base: 92, sense: "Dogs read a house by smell and mood before anyone speaks.",
      treats: ["a cube of frozen liver", "a piece of cold apple", "a spoon of peanut butter", "a strip of dried fish skin", "a corner of plain cheese", "a sliver of cooked chicken"],
      treatsB: ["a five-minute sit in the doorway together", "a slow sniff of the same tree for as long as it takes", "a belly rub with both hands, no phone", "a walk that goes the wrong way on purpose"],
      hero: "d" },
    cat: { label: "Cat", noun: "cat", base: 90, sense: "Cats audit affection. They check whether it is safe, then whether it is real.",
      treats: ["a churu tube", "a sliver of poached chicken", "a lick of unsalted butter", "a freeze-dried prawn", "a drizzle of tuna water", "one anchovy from the tin"],
      treatsB: ["a cardboard box placed exactly where it is inconvenient", "ten minutes of a string with no purpose", "a window left open to the smell of outside", "a slow blink, returned"],
      hero: "c" },
    small: { label: "Small pet", noun: "small pet", base: 89, sense: "Small pets are all nerve and weather — a whole sky in a body you can hold in one hand.",
      treats: ["a blueberry", "a parsley leaf", "a slice of cucumber", "a sunflower seed", "a sliver of hard-boiled egg", "a plain oat"],
      treatsB: ["a fresh cardboard tunnel", "five minutes of quiet company at eye level", "a new smell on clean bedding", "a soft hide to rearrange exactly to their taste"],
      hero: "s" }
  };

  var RITUALS = [
    "a seven-minute sniff-walk with no destination",
    "ten minutes with a cardboard box and an audience",
    "a long drink from the good bowl, placed in the sun",
    "a five-minute brushing, with commentary on your day",
    "one silly game, played badly, won by them",
    "a quiet sit by an open window, side by side, in silence",
    "a slow breakfast with no phone in the room",
    "one new street, one new smell, half the usual distance",
    "a ten-minute sun nap where you are not allowed to move",
    "the old praise sandwich: good — good — good",
    "one chore done together, at their speed, badly",
    "a treasure hunt: three treats, three obvious places"
  ];

  /* three words that also land on the share card */
  var KEYWORDS = {
    mischief: ["playful", "bold", "curious"], velcro: ["devoted", "close", "warm"],
    shy: ["gentle", "watchful", "quiet"], dramatic: ["expressive", "loud", "true"],
    hunter: ["focused", "swift", "alert"], napper: ["calm", "sunlit", "still"],
    foodie: ["joyful", "hungry", "honest"], guardian: ["loyal", "steady", "brave"],
    charmer: ["charming", "social", "bright"], gentle: ["kind", "soft", "old-soul"],
    chaos: ["wild", "funny", "free"], independent: ["sovereign", "cool", "true"],
  };

  /* which aura a pet gets when no birthday is known — read from habit, not sky */
  var TRAIT_AURA = {
    mischief: "gemini", velcro: "cancer", shy: "virgo", dramatic: "leo",
    hunter: "scorpio", napper: "taurus", foodie: "sagittarius", guardian: "capricorn",
    charmer: "libra", gentle: "pisces", chaos: "aquarius", independent: "aries"
  };

  var LUCKY_WORDS = ["crumbs", "sunspot", "doorway", "quiet", "window", "sock", "warm", "stay", "small", "return", "shadow", "soft"];
  var LUCKY_HOURS = ["6–7am", "8–9am", "11am–12pm", "4–5pm", "6–7pm", "8–9pm"];

  var PAST_LIVES = [
    "a lighthouse keeper in a body that never needed the torch",
    "a ship's cat who knew the weather before the captain did",
    "the quiet bell of a monastery at five in the morning",
    "a keeper of a small library who knew everyone by their footsteps",
    "a rain-watcher in a kingdom that had been too long without it",
    "a shepherd's third dog — the one who never barked and never lost anyone",
    "a border guard who always let the right people through",
    "a kitchen spirit in a house full of children",
    "a night watchman at a museum, fond of one particular painting",
    "a gardener who talked to the roots instead of the flowers"
  ];

  var SAY_THIS = [
    "{name}, whatever you think you're in trouble for — you're not.",
    "You are not a chapter of my life. You're the house I come home to.",
    "I would do the whole day again just to get to this part: you, at the door.",
    "If love had a shape, it would be your weight against my leg.",
    "You don't have to be good to be loved. You just have to be here.",
    "Somewhere in every version of my life there is a bowl with your name on it.",
    "Thank you for waiting for me. I know it was a long day for you too.",
    "Nothing in this house is really mine. It's ours, and you were here first.",
    "I'm sorry I was on the phone. I'm here now, and I'm not going anywhere.",
    "You will never have to earn this. Not once. Not ever."
  ];

  /* ---------------- element pairing ---------------- */
  var PAIRS = {
    "Fire|Fire": { score: 96, title: "Two fires, one house", text: "You and {name} run on the same fuel: go first, apologise later. Nothing in this house has ever been quiet, and neither of you would want it to be. The risk isn't conflict — it's that both of you escalate out of love." },
    "Earth|Earth": { score: 96, title: "One foundation", text: "Two earth signs in one house means nothing gets rushed and nothing gets lost. Your love language is a routine neither of you would call romance and both of you would defend. The only thing missing is surprise." },
    "Air|Air": { score: 95, title: "Same frequency", text: "You talk, {name} answers in their own way, and somehow the conversation never stalls. Two air signs make a house with every window open — brilliant, breezy, and occasionally impossible to land." },
    "Water|Water": { score: 97, title: "One tide", text: "You feel it before it happens; so does {name}. Two water signs can sit in silence for an hour and call it a great conversation. The danger is that nobody in the room is in charge of the weather." },
    "Air|Fire": { score: 94, title: "Spark and wind", text: "One of you brings the idea, the other brings the ignition, and the house is a small, happy weather system. {name} makes you braver; you make {name} feel understood." },
    "Earth|Water": { score: 94, title: "Root and rain", text: "One of you holds the shape, the other fills it. {name} gives your steadiness somewhere to go, and you give their feeling somewhere to land. This is the pairing that lasts twenty years without a single dramatic story." },
    "Earth|Fire": { score: 89, title: "Warm ground", text: "You want to move; {name} wants to make sure the ground is solid first. It reads as friction and functions as ballast — fire without earth burns out, earth without fire gets cold." },
    "Air|Water": { score: 88, title: "Weather on the water", text: "You think out loud; {name} feels quietly. Together that's intuition with a vocabulary — but only if the talker remembers to stop and the feeler remembers to speak." },
    "Fire|Water": { score: 85, title: "Steam", text: "Opposites that produce something. Heat and water make steam: a lot of energy, occasional pressure, and no version of this that is boring. {name} cools your edges; you warm their depths." },
    "Air|Earth": { score: 86, title: "Dust and drafts", text: "One of you wants a plan, the other wants a theory. It works when the plan leaves room for the theory — and {name} has never once followed the plan anyway." }
  };

  /* ---------------- helpers ---------------- */
  function hash(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function pick(arr, rnd) { return arr[Math.floor(rnd() * arr.length) % arr.length]; }
  function fmt(str, ctx) {
    return String(str).replace(/\{name\}/g, ctx.name).replace(/\{noun\}/g, ctx.noun);
  }
  function todayKey() {
    var d = new Date();
    return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
  }
  function ageInfo(input, speciesKey) {
    var thresholds = { dog: [1.5, 8], cat: [1.5, 11], small: [1, 5] };
    var t = thresholds[speciesKey] || [1.5, 8];
    if (input.birthday) {
      var b = new Date(input.birthday + "T12:00:00");
      if (!isNaN(b.getTime())) {
        var days = (Date.now() - b.getTime()) / 86400000;
        if (days < 0) return { years: 0, label: "not born yet", stage: "young", note: "" };
        var years = days / 365.25;
        var label = years < 1 ? Math.max(1, Math.round(days / 30.4)) + " months" : (years < 2 ? years.toFixed(1) + " years" : Math.round(years) + " years");
        var stage = years < t[0] ? "young" : (years < t[1] ? "prime" : "senior");
        return { years: Math.round(years * 100) / 100, label: label, stage: stage, note: "" };
      }
    }
    var rough = input.ageBand || "adult";
    var map = { baby: ["young", "a few months"], young: ["young", "roughly a year"], adult: ["prime", "somewhere in their prime"], senior: ["senior", "well into their years"] };
    var m = map[rough] || map.adult;
    return { years: null, label: m[1], stage: m[0], note: "approximate" };
  }

  var STAGE_LINES = {
    young: "Everything is new enough to be worth tasting. The world is still arriving.",
    prime: "They are at full power: body and personality both fully assembled, and both used daily.",
    senior: "The hurry has left them and something better moved in. Every slow walk is now a conversation."
  };

  /* ---------------- reading ---------------- */
  function reading(input) {
    var name = (input.name || "").trim() || "your pet";
    var speciesKey = SPECIES[input.species] ? input.species : "dog";
    var sp = SPECIES[speciesKey];
    var traits = (input.traits || []).filter(function (k) {
      return TRAITS.some(function (t) { return t.key === k; });
    }).slice(0, 3);
    if (!traits.length) traits = ["mischief"];

    var sign = input.birthday ? signFor(input.birthday) : null;
    var seed = hash([name.toLowerCase(), speciesKey, input.birthday || "", traits.join(","), String(input.ownerBirthday || "")].join("|"));
    var rnd = mulberry32(seed);

    var auraKey = sign ? sign.key : (TRAIT_AURA[traits[0]] || "pisces");
    var aura = AURAS[auraKey] || AURAS.pisces;

    var primary = TRAITS.filter(function (t) { return t.key === traits[0]; })[0];
    var second = traits[1] ? TRAITS.filter(function (t) { return t.key === traits[1]; })[0] : null;
    var third = traits[2] ? TRAITS.filter(function (t) { return t.key === traits[2]; })[0] : null;

    var archetype = primary.titles[speciesKey] || primary.titles.dog;
    var age = ageInfo(input, speciesKey);

    /* bond */
    var ownerSign = input.ownerBirthday ? signFor(input.ownerBirthday) : null;
    var score, pairTitle, pairText;
    var devotion = { velcro: 5, guardian: 5, gentle: 4, foodie: 3, charmer: 3, mischief: 2, dramatic: 2, napper: 3, hunter: 2, shy: 3, chaos: 2, independent: 0 }[primary.key] || 3;
    if (ownerSign && sign) {
      var pair = PAIRS[[ownerSign.element, sign.element].sort(function (a, b) {
        return ["Air", "Earth", "Fire", "Water"].indexOf(a) - ["Air", "Earth", "Fire", "Water"].indexOf(b);
      }).join("|")] || PAIRS["Fire|Fire"];
      score = pair.score;
      pairTitle = pair.title;
      pairText = fmt(pair.text, { name: name, noun: sp.noun });
      score += Math.min(2, Math.max(-1, Math.round((devotion - 3) / 2)));
    } else {
      score = sp.base + devotion + Math.floor(rnd() * 3);
      pairTitle = "A bond with no translation";
      pairText = "{name} did not choose you the way people choose things. It happened the other way around: the house got smaller and warmer and suddenly there was only one person worth following. You are the reference point — the smell the whole day is measured against.".replace(/\{name\}/g, name);
    }
    score = Math.max(78, Math.min(99, score));

    /* pieces of text */
    var ctx = { name: name, noun: sp.noun };
    var tell = fmt(primary.tell, ctx);
    var behavior = fmt(primary.behavior, ctx);
    var secret = fmt(primary.secret, ctx);
    var shadow = fmt(primary.shadow, ctx);
    var lucky = fmt(primary.lucky, ctx);

    var signLine = sign ? sign.opener : "There is no birthday on file, so this reading is built from what " + name + " does rather than the sky they fell out of — which, honestly, is the more reliable document.";
    var signBody = sign ? sign.body : "Some pets arrive without paperwork. The habits are the chart: what they do at 6am, what they guard, what they refuse to eat.";
    var signSoft = sign ? sign.soft : "The softness shows up sideways — a paw on your foot, a body between you and the door, a long look with no explanation.";

    var daySalt = todayKey() + "|" + name.toLowerCase() + "|" + speciesKey;
    var drnd = mulberry32(hash(daySalt));
    var luck = {
      treat: pick(sp.treats, drnd),
      together: pick(sp.treatsB, drnd),
      hour: pick(LUCKY_HOURS, drnd),
      ritual: pick(RITUALS, drnd),
      word: pick(LUCKY_WORDS, drnd),
      color: aura.name,
      behavior: lucky
    };

    /* secondary traits colour the reading */
    var secondLine = "";
    if (second) {
      var st = fmt(second.tell, ctx);
      secondLine = "Under that runs a second current — " + second.label.toLowerCase() + ", " + second.essence + ". " + st.charAt(0).toUpperCase() + st.slice(1);
    }
    var thirdLine = "";
    if (third) {
      thirdLine = "And when the house is at its most relaxed, a third thing appears: " + third.essence + ".";
    }

    var sayThis = fmt(pick(SAY_THIS, rnd), ctx);
    var pastLife = pick(PAST_LIVES, rnd);

    var headline = sign ? sign.name + " · " + sign.element + " · " + archetype : archetype;

    return {
      name: name,
      species: speciesKey,
      speciesLabel: sp.label,
      noun: sp.noun,
      sign: sign,
      signLine: signLine,
      signBody: signBody,
      signSoft: signSoft,
      signLove: sign ? sign.love : "",
      signFlaw: sign ? sign.flaw : "has a system nobody else was briefed on",
      aura: aura,
      auraKey: auraKey,
      archetype: archetype,
      essence: primary.essence,
      age: age,
      stageLine: STAGE_LINES[age.stage],
      traits: traits.map(function (k) {
        return TRAITS.filter(function (t) { return t.key === k; })[0];
      }),
      primary: primary,
      tell: tell,
      behavior: behavior,
      secret: secret,
      shadow: shadow,
      secondLine: secondLine,
      thirdLine: thirdLine,
      ownerSign: ownerSign,
      score: score,
      pairTitle: pairTitle,
      pairText: pairText,
      headline: headline,
      luck: luck,
      sayThis: sayThis,
      pastLife: pastLife,
      cardLine: aura.meaning,
      keywords: KEYWORDS[primary.key] || ["devoted", "warm", "real"],
      seed: seed,
      dateLabel: new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
    };
  }

  window.PawAura = {
    reading: reading,
    signFor: signFor,
    SIGNS: SIGNS,
    AURAS: AURAS,
    TRAITS: TRAITS,
    SPECIES: SPECIES
  };
})();
