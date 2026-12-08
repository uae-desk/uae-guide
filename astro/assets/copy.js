/* Moonwake interpretive library. Written for the full report; every sentence
   is keyed to a computed placement so the reading stays personal. */
(function () {
  const SUN = {
    Aries: "You move first and think second, and honestly that instinct has carried you further than any plan. Aries Sun runs on the thrill of starting — the blank page, the cold call, the first hour — and loses interest right where other people finally warm up. The lesson you keep circling is patience, not courage.",
    Taurus: "You build slowly and keep what you build. Taurus Sun treats comfort as a discipline rather than a weakness: good food, good objects, an unhurried morning are proof that life is going right. You will endure almost anything except being rushed.",
    Gemini: "You are a collector of versions — of yourself, of stories, of the way a thing can be said. Gemini Sun thinks in tangents and finds the fastest route through a room full of strangers. The risk isn't that you're shallow; it's that you can argue yourself out of a decision you already know is right.",
    Cancer: "You remember everything, especially the things people didn't say. Cancer Sun reads a room before entering it, protects a small circle with a fierceness that surprises people, and needs a home that feels like a body around you. Your softness is strategy, not weakness.",
    Leo: "You were not built to be background. Leo Sun gives warmth generously and wants it noticed, and that isn't a contradiction — you make the room feel lit. Underneath the performance is someone who takes loyalty seriously and betrayal personally.",
    Virgo: "You notice the detail everyone else skipped, and then you carry it. Virgo Sun is built for craft: the edit, the diagnosis, the version that actually works. Your harshest critic lives in your own head, and learning to speak to yourself like a colleague rather than a supervisor is the real work.",
    Libra: "You are the one who can see both sides and is therefore trusted with the truth. Libra Sun is built for relationship — negotiation, aesthetics, the social choreography most people never notice is happening. The cost is a habit of postponing your own opinion until it's safe, which it never is.",
    Scorpio: "You don't do half-truths. Scorpio Sun feels in high definition and can smell a polite lie three sentences in. You give loyalty once and completely, and keep part of yourself permanently underwater — what looks like secrecy is really a refusal to be handled.",
    Sagittarius: "You need the horizon or you start to rust. Sagittarius Sun is motivated by meaning: a journey, a belief, a bigger frame for the same small day. You'd rather be wrong about something interesting than right about nothing — and commitment is the adventure you keep underestimating.",
    Capricorn: "You were the grown-up in the room before anyone asked you to be. Capricorn Sun takes the long view, plays the slow game, and measures itself by what it has actually built rather than what it says. The trap is treating rest as a debt you'll pay later.",
    Aquarius: "You see the system behind the person and the pattern behind the system. Aquarius Sun is a natural outsider inside the group — warm in principle, a little distant in practice, allergic to being told what everyone else does. Your ideas arrive early and your feelings arrive late.",
    Pisces: "You absorb what's in the room before you speak. Pisces Sun works with metaphor and atmosphere; you understand people by feeling the shape of them rather than cataloguing facts. Boundaries are the subject of your life — the soft edge is what makes you good and what makes you tired."
  };
  const MOON = {
    Aries: "Feelings arrive as a jolt: instant, hot, and over almost as fast as they came. You process emotion physically — a walk, a workout, an argument that clears the air — because sitting with it only makes it louder. You want reassurance, but you'd rather earn it than ask.",
    Taurus: "You soothe yourself with texture: food, blankets, familiar places, a person who smells like home. Emotional security is physical for you, and change that arrives too fast makes your whole body brace. You are the steady one in other people's storms and rarely ask anyone to hold you through yours.",
    Gemini: "You process feelings by talking about them — sometimes to a friend, sometimes to a stranger, sometimes out loud to nobody. Emotion that can't be put into words unsettles you more than emotion that merely hurts. Boredom is a genuine threat to your mental health.",
    Cancer: "Your memory is emotional rather than chronological — whole years stored in the smell of one kitchen. You protect the people you've decided are yours and are slow to let anyone see the parts that ache. You comfort others by feeding them, listening and remembering.",
    Leo: "You need to be seen in the specific way you want to be seen, and the gap between those two things is where your heartache lives. Affection that isn't expressed feels like it isn't there. You're generous with pride and will forgive almost anything except being made small.",
    Virgo: "You feel better when something is in order: the desk, the plan, the inbox, the body. Anxiety shows up in your life as fixing, and fixing is often just worry with a task attached. You show love by being useful, which is not the same as being valued.",
    Libra: "You're not comfortable until the people around you are comfortable, which is a lovely trait and an exhausting job. Conflict feels physically wrong to you, so you smooth, soften, and occasionally swallow something true. Peace you have to fake isn't the peace you want.",
    Scorpio: "Your inner life is intense, private and unusually hard to surprise. You need people who can handle the real thing, which is why you test them — sometimes without meaning to. Emotional honesty, once given, is total, and you remember exactly who was there.",
    Sagittarius: "You feel best with something ahead of you: a trip, a plan, a Saturday that isn't accounted for. Being contained makes you restless and a little blunt. Your optimism is real, but it works like a muscle — it needs movement to stay honest.",
    Capricorn: "You learned early to manage feelings rather than display them, and competence became your love language. You are safer in responsibility than in vulnerability, which makes intimacy a risk you keep postponing. The people who have seen you undone are a very short list.",
    Aquarius: "You need distance in order to feel close — a little air around the emotion so you can examine it. You care deeply in a way that sometimes reads as detachment, and you'd rather be interesting than comforted. Group belonging matters to you more than you admit.",
    Pisces: "You feel other people's weather in your own body, often before they say anything. It makes you kind and it makes you permeable; you need water, music, sleep and solitude to come back to yourself. You love people you have already grieved a little."
  };
  const RISING = {
    Aries: "People read you as direct, fast, slightly unbothered — the one who says the thing first. You create momentum when you walk into a room and get treated as braver than you feel. Your first instinct in any new situation is forward.",
    Taurus: "You give off calm, solid, well-put-together energy; people relax around you and assume you know what you're doing. You move at your own tempo and it reads as confidence rather than slowness. Your aesthetic does a lot of your talking.",
    Gemini: "You come across as quick, curious and younger than you are. You interview people without meaning to, mirror their vocabulary, and can be funny before anyone has decided to be. People underestimate how much of the room you are actually reading.",
    Cancer: "Strangers treat you as safe before you've said much — the friend, the caretaker, the one people confide in at parties. Your face gives away more than you'd like, and your mood sets the temperature of a room. You look softer than your boundaries are.",
    Leo: "You're noticed on the way in. Something about your hair, your posture, your timing makes people turn, and you've learned to work with it. You take up space naturally, which is exactly why you're expected to be confident.",
    Virgo: "You read as precise, self-contained, quietly competent. People notice how you do small things and trust you with practical decisions. You'd be surprised how often someone is intimidated by your standards before discovering you're kind.",
    Libra: "You're pleasant to be around in a way that has real effects: doors open, people assume good things. You dress for how you want to be treated and are usually right. Your difficulty is that your face is so agreeable people miss the no behind it.",
    Scorpio: "You're magnetic and slightly unreadable, and that combination makes people project onto you. You notice the hierarchy of a room within seconds and never show how much you caught. Trust arrives slowly on both sides.",
    Sagittarius: "You come across as open, funny, a bit of a traveller even in your own city. People assume you're up for anything and tell you things they wouldn't tell someone more careful. Your optimism is the first thing people fall for.",
    Capricorn: "You read as older, more established, more serious than you actually feel; people assume authority and hand you responsibility. You look organised even on days when nothing is. Warmth from you is expensive and therefore very persuasive.",
    Aquarius: "You come across as distinctive, a bit outside the expected, someone with their own operating system. People don't quite know how to place you, and you've always been fine with that. Your detachment buys you good ideas and confusing first impressions.",
    Pisces: "You're the one people soften towards; your presence suggests permission. You pick up the emotional temperature of a room instantly, which makes you both easy to be around and easy to overwhelm. Your eyes give you away more often than you think."
  };
  const KEYWORDS = {
    Aries: ["ignition", "nerve", "tempo"], Taurus: ["ground", "taste", "endurance"], Gemini: ["wit", "range", "motion"],
    Cancer: ["memory", "shelter", "care"], Leo: ["warmth", "pride", "presence"], Virgo: ["craft", "precision", "repair"],
    Libra: ["grace", "balance", "alliance"], Scorpio: ["depth", "loyalty", "reinvention"], Sagittarius: ["horizon", "belief", "roam"],
    Capricorn: ["structure", "patience", "ascent"], Aquarius: ["systems", "freedom", "daylight"], Pisces: ["atmosphere", "mercy", "merge"]
  };
  const H7 = {
    Aries: "You need a partner with a spine — someone who argues back, takes initiative, and doesn't flinch when you're direct. Attraction starts with fire and movement; comfort is where the growth happens.",
    Taurus: "You need steadiness, loyalty, and someone who builds the way you do: slowly, materially, without drama. Courtship should feel like a good meal and a better conversation, not a competition.",
    Gemini: "You need conversation more than declaration. The partner who keeps you curious — who sends a thought at 2pm, who surprises you at the level of language — will hold your attention longer than anyone prettier.",
    Cancer: "You need a partner who makes home feel like a place rather than a stop. Care, food, family history and emotional memory are your love language; you'll forgive almost anything except being made to feel unheld.",
    Leo: "You need to be chosen loudly — not flattery, actual pride in who you are, shown in front of other people. Your relationship has to be the place where you get to be more of yourself, not less.",
    Virgo: "You need someone who notices how you love, because you show it in details: the appointment you remembered, the thing you fixed. Reliability is your love language, and being taken for granted is the one unforgivable.",
    Libra: "You need partnership in the real sense: decisions made together, a life with a shared aesthetic, and someone willing to name what's actually going on. Your lesson is choosing the truth over the appearance of harmony.",
    Scorpio: "You need depth or you are bored. Real intimacy, full disclosure, a partner who doesn't panic when you go quiet. Trust is your currency and once broken you don't extend credit twice.",
    Sagittarius: "You need someone who expands your world rather than secures it: their own horizon, their own friends, their own beliefs to disagree with. Possessiveness kills your love before distance can.",
    Capricorn: "You need commitment that behaves like commitment — planning, showing up, building. You are drawn to people who are going somewhere, and the romance you trust is the one that survived a difficult year.",
    Aquarius: "You need a best friend first: honest, unconventional, at ease with your need for space. Loyalty matters to you more than flowers, and it usually arrives quietly.",
    Pisces: "You need tenderness with structure — someone who understands your sensitivity and still tells you the truth. You're drawn to people with a creative or spiritual inner life; without it the connection stays on the surface."
  };
  const MEET = {
    Aries: "at the gym, on a new project, anywhere people are starting something and competing to start it first",
    Taurus: "through work that involves taste — wine, design, food, property — or at a friend's table over a very long dinner",
    Gemini: "in group chats, classes, bookshops, on group trips, or next to the friend-of-a-friend you get seated with",
    Cancer: "quietly: through family, through a friend's kitchen, or somewhere that slowly becomes your place",
    Leo: "in visible rooms — a launch, a stage, a party where you're both being a little much in the best way",
    Virgo: "through work, through routine and health, or in a fix-it situation where one of you needed help and the other was useful",
    Libra: "where aesthetics are the point: openings, weddings, art, music, any party where you both look good at the same moment",
    Scorpio: "during a turning point — something ends, something is lost, someone is at their most real",
    Sagittarius: "in transit: a trip, a course, a foreign city, or a friend visiting from far away",
    Capricorn: "through work, mentorship or professional events, in a situation where your ambition is taken seriously",
    Aquarius: "online, in a community, in a group where the topic matters more than the mingling",
    Pisces: "somewhere soft or collective — music, the sea, a ceremony, a creative project, a night when nobody was performing"
  };
  const H10 = {
    Aries: "You need autonomy and speed: founding something, running a unit, leading the launch. Slow consensus culture makes you genuinely ill.",
    Taurus: "You build value you can point at — products, brands with a body, portfolios, land. Your career strengthens when it stops chasing and starts compounding.",
    Gemini: "You earn by moving information: media, marketing, writing, teaching, sales, or translating complex technology into human sentences.",
    Cancer: "You do best in care-shaped work — people, food, home, family, community, any business that builds belonging. Reputation matters to you as much as title.",
    Leo: "You need a public dimension: craft that carries your name, clients who want you specifically, a stage — literal or otherwise.",
    Virgo: "You're trusted with quality: analysis, medicine, editing, operations, craft. Your career grows by narrowing, not widening.",
    Libra: "You work through relationships: partnerships, negotiation, design, law, client-facing roles where taste and fairness are real assets.",
    Scorpio: "You're built for high-stakes depth: research, finance, psychology, crisis work — anywhere other people's money and secrets are involved.",
    Sagittarius: "You need scope and belief: education, publishing, travel, law, international business — something you can describe like a mission.",
    Capricorn: "You're a long-game operator: strategy, management, structure, institutions — and you'll still be building when others have changed careers twice.",
    Aquarius: "You work at the edge: technology, systems, communities, reform. You're happiest with freedom over method and a problem nobody has framed.",
    Pisces: "You work best where intuition counts as skill: art, healing, film, music, brand atmosphere. Structure should support you, not define you."
  };
  const H2 = {
    Aries: "Money arrives when you act early and leaves just as fast. Your best earning comes from initiative and risk you actually understand — not from waiting for permission.",
    Taurus: "You are a natural accumulator; money sticks when it's in something real. Your risk isn't spending, it's over-attaching to security and under-investing in growth.",
    Gemini: "Income multiplies through several streams and through communication. Your leak is small repeated costs — subscriptions, impulse, the things nobody audits.",
    Cancer: "You earn through trust and care, and you save for a feeling of safety rather than a number. Emotional spending is the leak: comfort purchases after a hard day.",
    Leo: "You spend on presentation and generosity, and often earn through both. Being paid what you're worth is a self-esteem problem before it's a negotiation problem.",
    Virgo: "You know exactly what things cost. Your task is to charge for the value you deliver rather than the hours you spent making it perfect.",
    Libra: "Money arrives through relationship and aesthetics, often through other people. Decide what you're worth once, in writing, and stop re-deciding it in the room.",
    Scorpio: "You do well with leverage, joint money and anything requiring nerve. Your lesson is transparency with partners about money — silence there costs more than any market.",
    Sagittarius: "Income comes in waves, often from far away. Budgeting bores you, which is precisely why one automated system will make you rich.",
    Capricorn: "You accumulate through patience and structure. Your risk is under-spending on joy and calling it discipline; wealth you never touch becomes a scoreboard.",
    Aquarius: "Your money tends to come from unconventional sources and communities. You're generous with causes and oddly careless about your own baseline.",
    Pisces: "Money is fluid for you: it comes from atmosphere, creativity and people who believe in you. A written boundary about lending is worth more than any budget app."
  };
  const VENUS = {
    Aries: "You love the chase — the spark, the honesty, the person unafraid of you. Boredom ends your relationships faster than conflict does.",
    Taurus: "You love through the senses and through staying. Touch, food, time and a familiar body are your proof of love.",
    Gemini: "You fall for how someone thinks: messages, jokes, curiosity, a partner who keeps surprising you at the level of language.",
    Cancer: "You love by nesting. You remember what they said about their mother. You want to be needed, and you need to be safe being needed.",
    Leo: "You love generously and want to be someone's favourite. Romance, ritual, a little drama on purpose, and pride that isn't only yours.",
    Virgo: "You love in specifics: the appointment booked, the thing fixed, the detail noticed. You feel loved when someone hears the criticism behind your care.",
    Libra: "You love with style and fairness — a partnership that looks and feels beautiful, where both people count. Work on saying the hard thing on time.",
    Scorpio: "You love like it's the last thing you'll do: total intimacy, total loyalty, no masks. You'd rather feel something terrible than something shallow.",
    Sagittarius: "You love as an adventure: laughter, travel, a partner who teaches you something. You need freedom inside the relationship, not instead of it.",
    Capricorn: "You love through commitment and time. You don't say it much — you show up, you plan, you build. Warmth is your most valuable currency.",
    Aquarius: "You love the person, not the format. Friendship as the base, space as the rhythm, someone who finds your oddness attractive.",
    Pisces: "You love with imagination. You see the best version of someone and love that version — beautiful, and the source of most of your grief."
  };
  const MARS = {
    Aries: "Direct, fast, competitive: you want and you go. Your anger is a flash and your courage is real.",
    Taurus: "Slow-burning and immovable. You don't fight, you refuse — and your endurance outlasts most people's aggression.",
    Gemini: "Drive shows up as words: argument, persuasion, a dozen tabs open. Your energy scatters until a deadline focuses it.",
    Cancer: "Your fight is defensive and protective. You act hardest when someone you love is threatened, and you need to feel safe before you push.",
    Leo: "You need an audience for your effort, and that isn't vanity — it's fuel. You perform best when someone is proud of you.",
    Virgo: "You act through method: the plan, the list, the correct technique. Frustration is energy that needs a task, not a target.",
    Libra: "You fight with fairness and sometimes not at all. Deciding quickly is a skill you can practise.",
    Scorpio: "You want completely. Your drive is strategic, patient and relentless, and it doesn't forget.",
    Sagittarius: "You move when inspired. Freedom is a physical need; confinement makes you reckless.",
    Capricorn: "You act like it's a long campaign — discipline over impulse. Just don't let the campaign outlive the reason.",
    Aquarius: "You act when the principle is right, and you don't need company. Your energy follows the idea, not the money.",
    Pisces: "You act in currents: indirect, intuitive, occasionally avoidant. Your strength is timing and mercy, not force."
  };
  const ELEM_HIGH = {
    fire: "Fire-dominant: you run on instinct, momentum and appetite. You start more than you finish, and your presence is felt before your argument is heard.",
    earth: "Earth-dominant: you trust what you can touch — results, routines, money, bodies. You're the one who actually builds it, and you get impatient with theory.",
    air: "Air-dominant: you live in language, ideas and the space between people. You can talk your way into almost anything, including past your own feelings.",
    water: "Water-dominant: you feel the room before you enter it. Your intuition is a skill — it just needs banks, or it becomes overwhelm."
  };
  const ELEM_LOW = {
    fire: "Fire is the thinnest thread in your chart, so you tend to wait for permission or proof. Start before you feel ready; the energy arrives after the decision.",
    earth: "Earth is thin here, which is why plans can stay beautiful and unbuilt. One boring repeating system will do more for you than any burst of inspiration.",
    air: "Air is thin here, so things get felt but not said. Naming the thing out loud is the entire trick.",
    water: "Water is thin here, so you can reason your way past your own pain. Let someone close enough to see it."
  };
  const MODALITY = {
    cardinal: "Cardinal-heavy: you initiate. You're the one who starts, decides, and then has to learn follow-through.",
    fixed: "Fixed-heavy: you persist. What you decide stays decided — a strength until it becomes stubbornness.",
    mutable: "Mutable-heavy: you adapt. You can handle anything shifting, at the cost of ever naming the final version."
  };
  const PLANET_Q = { sun: "identity", moon: "emotional needs", mercury: "thinking", venus: "love", mars: "drive", jupiter: "growth", saturn: "structure", uranus: "disruption", neptune: "imagination", pluto: "power", asc: "outward style", mc: "public direction" };
  const ASPECT_ADVICE = {
    conjunction: "run as one circuit — stronger together and harder to see apart.",
    opposition: "pull in opposite directions, and the tension between them is the point; balance them rather than picking a winner.",
    trine: "cooperate without effort, which makes this a talent you may not value enough.",
    square: "grind against each other, and that friction is the engine behind most of what you've achieved.",
    sextile: "help each other when you take the initiative — an opportunity, not a guarantee."
  };
  const LIFEPATH = {
    1: "Life Path 1: the independent. You are here to lead your own experiment — original, self-directed, and allergic to being second in your own life. Your challenge is asking for help before the crash, not after.",
    2: "Life Path 2: the connector. Your gift is emotional intelligence and the ability to hold two people's truth at once. The challenge is choosing yourself in a room where someone else is louder.",
    3: "Life Path 3: the expresser. Words, images, performance and humour are your instruments, and your life works when you are making something. The challenge is finishing, and not using charm in place of depth.",
    4: "Life Path 4: the builder. You are here for foundations — systems, craft, reliability, the kind of work that still stands in ten years. The challenge is flexibility: not every change is a threat.",
    5: "Life Path 5: the mover. Freedom is your non-negotiable and variety is how you learn. The challenge is commitment — depth without a cage.",
    6: "Life Path 6: the caretaker. You are here for love, responsibility and beauty in the home; you make people feel held. The challenge is boundaries, and not confusing being needed with being loved.",
    7: "Life Path 7: the analyst. You need solitude and truth, and you can see through what other people are saying. The challenge is trust — letting a few people in past the research stage.",
    8: "Life Path 8: the operator. Money, power and scale are your curriculum; you learn by building real things and taking real responsibility. The challenge is not mistaking control for safety.",
    9: "Life Path 9: the completer. You are here to finish things, to give generously, and to see the whole story rather than your part in it. The challenge is not giving away what you can't afford.",
    11: "Master number 11: the transmitter. Your intuition runs hotter than most people's and your sensitivity is a job, not a flaw. The challenge is grounding the insight in something practical.",
    22: "Master number 22: the architect. You can see a structure that doesn't exist yet and then actually build it. The challenge is patience with the timeline.",
    33: "Master number 33: the teacher. Your life points toward care at scale — teaching, healing, lifting a community. The challenge is not carrying everyone."
  };
  const PYEAR = {
    1: "2026 is a year of beginnings for you: a reset, a launch, a decision you can't un-decide. Plant now; don't wait for unanimous approval.",
    2: "2026 is a year of partnership and patience: slow, relational, and closer to the truth than it looks. Say what you need instead of testing whether people guess.",
    3: "2026 is a year of expression: visibility, creative output, social bandwidth. Make things in public — the audience arrives as you go.",
    4: "2026 is a year of foundations: boring work that will matter for years. Say yes to structure and no to one more shiny distraction.",
    5: "2026 is a year of change: movement, new people, a loosened grip on the plan. Choose the change before it chooses you.",
    6: "2026 is a year of home and responsibility: family, commitment, the shape of your everyday life. Sort the domestic layer and the rest gets easier.",
    7: "2026 is a year of depth: study, solitude, spiritual or psychological work. The answers are inside the quiet — go there deliberately.",
    8: "2026 is a year of power and money: negotiations, promotions, business, the receipts of ambition. Ask for exactly what you want in writing.",
    9: "2026 is a year of endings: completion, release, clearing space. Finish it properly — 2027 needs the room."
  };
  const STEM = {
    0: "Tall-tree energy: principled, growing upward, sometimes too rigid to bend.",
    1: "Vine energy: adaptable, climbing, socially fluent, quietly relentless.",
    2: "Sun energy: warm, visible, generous — you want to be seen doing something real.",
    3: "Candle energy: focused, intimate, lighting the small circle around you.",
    4: "Mountain energy: stable, dependable, slow to move and hard to knock over.",
    5: "Garden-soil energy: nurturing, resourceful, cultivates people and projects.",
    6: "Blade energy: decisive, direct, allergic to ambiguity.",
    7: "Jewellery energy: refined, precise, sensitive to quality and to slights.",
    8: "Ocean energy: ambitious, wide-ranging, powerful once focused.",
    9: "Rain energy: intuitive, adaptive, quietly influencing everything it touches."
  };
  const BAZI_ELEM = {
    wood: "growth, plans, the courage to expand", fire: "visibility, warmth, drive", earth: "stability, loyalty, practicality",
    metal: "clarity, standards, structure", water: "wisdom, flexibility, communication"
  };
  const TAROT = [
    { n: "The Fool", kw: "beginning · leap", up: "A door opens before you feel ready. The step is the qualification.", love: "Say yes to the first date. Overthinking it is the only risk.", work: "Start before the plan is perfect; the first version teaches you." },
    { n: "The Magician", kw: "power · agency", up: "You have the tools already. What's missing is the decision to use them.", love: "Make the first move — clarity is attractive.", work: "Ask for the opportunity directly; you are more ready than you claim." },
    { n: "The High Priestess", kw: "intuition · silence", up: "You know something you haven't admitted yet. Give it a quiet week.", love: "Watch what they do; the words are decoration.", work: "Do not negotiate yet. Gather information in silence." },
    { n: "The Empress", kw: "abundance · nurture", up: "Growth is already happening under the surface. Tend it instead of picking at it.", love: "Let yourself be cared for; pleasure is information.", work: "Your creative or care-based side is the profitable one this month." },
    { n: "The Emperor", kw: "structure · authority", up: "Boundaries and a plan, not more inspiration. Decide, then build the routine.", love: "You need to name the relationship, not hint at it.", work: "Step into the position you keep waiting to be offered." },
    { n: "The Hierophant", kw: "tradition · teacher", up: "You need a mentor, a method, or a proven path — not a new theory.", love: "Stop improvising; ask what commitment actually means to them.", work: "Learn the rules before you break them. Find the person who has done it." },
    { n: "The Lovers", kw: "choice · alignment", up: "Two options pull at you equally; what decides it is your actual values, not the pros and cons list.", love: "A real choice is in front of you. Make it out loud.", work: "Follow whichever option makes you more yourself." },
    { n: "The Chariot", kw: "momentum · will", up: "Direction, not reassurance. Pick one target and move for six weeks.", love: "Pursue with intent or let it go — the middle is burning you out.", work: "Discipline beats motivation here. Ship it." },
    { n: "Strength", kw: "patience · temperance", up: "Softness is the strategy. Steady pressure, kindly applied, outlasts force.", love: "Gentleness now. Yours, and theirs.", work: "The difficult person is manageable with calm; do not escalate." },
    { n: "The Hermit", kw: "solitude · truth", up: "Step back from the noise. What you're looking for isn't in the room.", love: "Some space, honest and negotiated, will strengthen it.", work: "Deep work in private now pays better than visibility." },
    { n: "Wheel of Fortune", kw: "cycle · timing", up: "The pattern is bigger than your plan. Timing is the only lever — prepare, don't push.", love: "There is a turn coming. Arrive ready, not desperate.", work: "Position yourself now; the opportunity lands soon." },
    { n: "Justice", kw: "truth · balance", up: "The honest accounting — costs, contracts, agreements. Get it in writing.", love: "Fairness matters more than romance right now. Say what you need, plainly.", work: "Negotiate clearly; the numbers are more important than the atmosphere." },
    { n: "The Hanged Man", kw: "pause · reframe", up: "The stuck feeling is a rearrangement, not a dead end. Look from another angle.", love: "Let it be still for one month. Clarity comes after the pause.", work: "Do not quit yet; finish the unglamorous thing first." },
    { n: "Death", kw: "ending · reset", up: "Something has genuinely finished. Grieving it is cheaper than reviving it.", love: "An old version of the relationship has to end for a real one to start.", work: "Close the project, cancel the thing, clear the desk." },
    { n: "Temperance", kw: "blend · rhythm", up: "The answer is a mix, not a choice. Balance your inputs like a recipe.", love: "Something between the extremes of too much and too little.", work: "Sustainable pace beats heroic sprints this cycle." },
    { n: "The Devil", kw: "attachment · desire", up: "You can see the loop now. Naming the attachment out loud is what unhooks it.", love: "Watch for desire dressed as safety, or as proof you couldn't do better.", work: "Money or status is running the decision. Ask what you'd do without it." },
    { n: "The Tower", kw: "rupture · clarity", up: "The structure is going because it was unsafe. Save the person, not the building.", love: "A truth drops. Honesty is painful and better than the alternative.", work: "The plan that fails will reveal what was actually needed." },
    { n: "The Star", kw: "hope · repair", up: "The worst has occurred; this is what comes after. Slow, quiet rebuilding.", love: "Something genuinely lovely is still possible — stay open, gently.", work: "Make the thing you'd make if money and status didn't matter." },
    { n: "The Moon", kw: "fog · instinct", up: "Not all the information is in. Trust the unease or the pull, but don't sign anything.", love: "Something is unspoken. Ask the question you've been avoiding.", work: "Check the facts a second time. Not everyone's numbers are honest." },
    { n: "The Sun", kw: "success · clarity", up: "Simple good fortune and a clean sight line. Say the thing publicly, finally.", love: "Light, honesty, joy — a good time to be seen together.", work: "Visible success. Let people know." },
    { n: "Judgement", kw: "reckoning · call", up: "Something is being called back to life, or called to account. Answer honestly.", love: "An old connection returns — go in with new rules, not old hopes.", work: "Time to answer the bigger question about what you're doing in life." },
    { n: "The World", kw: "completion · arrival", up: "One chapter closes cleanly. Take the win, then release it.", love: "A milestone: commitment, moving in, closing a distance.", work: "Finished. Collect the credit and the lessons, and ship it." }
  ];

  window.MoonwakeCopy = { SUN, MOON, RISING, KEYWORDS, H7, MEET, H10, H2, VENUS, MARS, ELEM_HIGH, ELEM_LOW, MODALITY, PLANET_Q, ASPECT_ADVICE, LIFEPATH, PYEAR, STEM, BAZI_ELEM, TAROT };
})();
