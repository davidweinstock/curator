// Curator: built-in filters and matching rules.
// Shared by the content script and the popup. Also loads in Node for tests.
(function (root) {
  const NEXT = new Date().getFullYear() + (new Date().getMonth() === 11 ? 1 : 0);
  const THIS = NEXT - 1;

  // Each filter tests a post: { text, header, isPoll }.
  //   text   = the post's own words (no comments)
  //   header = the first few lines of the card (author line, "Promoted", etc.)
  const GROUPS = [
    {
      title: "Seasonal",
      items: [
        {
          id: "wrapped",
          label: "End of Year Wrapped",
          sub: "Year-in-review recaps and stats",
          test: (p) =>
            new RegExp(`\\b${THIS}\\b[^.\\n]{0,40}\\b(wrapped|recap|in review|by the numbers|highlights|lessons|reflections?)\\b`, "i").test(p.text) ||
            new RegExp(`\\b(wrapped|recap|year in review|looking back on|reflecting on)\\b[^.\\n]{0,30}\\b${THIS}\\b`, "i").test(p.text) ||
            new RegExp(`\\b${THIS} (was|has been|is ending as) (the|a|an|my|our|one|quite|such)\\b`, "i").test(p.text) ||
            new RegExp(`\\b(as|before) ${THIS} (comes to|draws to|wraps|winds|ends|closes)\\b`, "i").test(p.text) ||
            new RegExp(`\\b(goodbye|farewell|so long|bye),? ${THIS}\\b|\\b${THIS}:\\s*(a|the|my|our) year\\b`, "i").test(p.text) ||
            /\bwhat a year( it'?s been| it has been| this has been)?\b/i.test(p.text) ||
            /\b(my year in review|year[- ]in[- ]review)\b|#\w*(wrapped|yearinreview|yearend|recap)\w*/i.test(p.text),
        },
        {
          id: "predict",
          label: "Next Year Predictions",
          sub: "Trends to watch and forecasts for next year",
          test: (p) =>
            new RegExp(`\\b${NEXT}\\b[^.\\n]{0,40}\\b(predictions?|trends?|forecasts?|outlook|what to expect|will be the year)\\b`, "i").test(p.text) ||
            new RegExp(`\\b(predictions?|trends?|forecasts?|outlook)\\b[^.\\n]{0,25}\\b${NEXT}\\b`, "i").test(p.text),
        },
        {
          id: "newyear",
          label: "New Year, New Me",
          sub: "Resolutions and word-of-the-year posts",
          test: (p) =>
            /\bnew year,? new (me|you)\b/i.test(p.text) ||
            /\bmy word (of|for) (the year|20\d\d)\b/i.test(p.text) ||
            /\b(new year'?s?|my|20\d\d) resolutions?\b|\bresolutions? for 20\d\d\b/i.test(p.text),
        },
        {
          id: "holiday",
          label: "Holiday gratitude posts",
          sub: "Thankful-for-my-team roundups",
          test: (p) => {
            // A greeting only counts when it is the point of the post: near the start, or in a short post.
            const greet = /\b(happy holidays|season'?s greetings|merry christmas|happy hanukkah|happy kwanzaa)\b/i;
            if (greet.test(p.text.slice(0, 200)) || (p.text.length < 350 && greet.test(p.text))) return true;
            return new RegExp(`\\b(grateful|gratitude|thankful|thank you|thanks)\\b[^.\\n]{0,80}\\b(this year|${THIS}|holidays?|season|(amazing|incredible|great|wonderful|unforgettable) year)\\b`, "i").test(p.text);
          },
        },
      ],
    },
    {
      title: "Formats",
      items: [
        {
          id: "agree",
          label: "\u201cAgree?\u201d engagement bait",
          sub: "Posts that end with Agree?, Thoughts? or Repost",
          test: (p) => {
            const tail = p.text.trim().slice(-120);
            return /(agree\??|thoughts\?|am i wrong\??|who'?s with me\??|repost if[^\n]*|\u267b\ufe0f?[^\n]*)\s*(#\S+\s*)*$/i.test(tail) ||
              /\bcomment ["\u201c]?\w+["\u201d]? (below )?(and|&) i'?ll (send|dm)\b/i.test(p.text);
          },
        },
        {
          id: "polls",
          label: "Polls",
          sub: "",
          test: (p) => p.isPoll,
        },
        {
          id: "broetry",
          label: "One-line-per-sentence stories",
          sub: "8+ short lines with gaps between them",
          test: (p) => {
            // List items (bullets, numbers, arrows) are not story lines.
            const lines = p.text.split("\n").map((s) => s.trim()).filter(Boolean)
              .filter((l) => !/^([-\u2022*\u00b7\u25aa\u25cf\u2013\u2014>]|\d+[.)]|\u2192|->|\u2705|\u2714)/u.test(l));
            if (lines.length < 8) return false;
            const short = lines.filter((l) => l.length <= 70).length;
            return short / lines.length >= 0.8;
          },
        },
        {
          id: "llm",
          label: "Formulaic writing patterns",
          sub: "Arrow lists, \u201cHere\u2019s the thing\u201d, \u201cIt\u2019s not X. It\u2019s Y.\u201d",
          test: (p) => aiScore(p.text) >= 3,
        },
      ],
    },
    {
      title: "Topics",
      items: [
        {
          id: "hottake",
          label: "Hot takes",
          sub: "Posts that say \u201chot take\u201d or \u201chot takes\u201d",
          test: (p) => /\bhot[- ]?takes?\b|#hottakes?\b/i.test(p.text),
        },
        {
          id: "hustle",
          label: "4am hustle routines",
          sub: "",
          test: (p) =>
            /\b(4|5|four|five)(:\d\d)?\s?(am|a\.m\.)\b/i.test(p.text) ||
            /\b(rise and grind|grindset|no days off|#hustle)\b/i.test(p.text),
        },
        {
          id: "ai",
          label: "\u201cAI will replace you\u201d posts",
          sub: "",
          test: (p) =>
            /\bai (will|is going to|won'?t) (replace|take)\b/i.test(p.text) ||
            /\breplaced by ai\b/i.test(p.text),
        },
      ],
    },
    {
      title: "Feed clutter",
      items: [
        { id: "promoted", clutter: true, label: "Promoted posts (ads)", sub: "", test: (p) => /(^|\n)Promoted\b/.test(p.header) },
        { id: "suggested", clutter: true, label: "Suggested posts", sub: "From people you don't follow", test: (p) => /(^|\n)Suggested\b/.test(p.header) },
      ],
    },
    {
      title: "Side boxes",
      // These hide whole boxes beside the feed, found by their heading (box) or a page selector (sel). They never match a post.
      items: [
        { id: "news", label: "LinkedIn News", sub: "Headlines box on the right", box: /^LinkedIn News$/i, test: () => false },
        { id: "sideads", label: "Ads beside the feed", sub: "Ad box on the right", sel: 'aside iframe[title="advertisement" i], aside [componentkey$="_feed_ad"], .ad-banner-container', test: () => false },
        { id: "games", label: "Puzzle games", sub: "Daily games box", box: /^(LinkedIn )?Puzzle Games$|^Today['\u2019]s puzzles?$/i, test: () => false },
      ],
    },
  ];

  // Scores formulaic writing patterns (common in chatbot output, though people write this way too). 3+ points hides.
  const AI_PHRASES = [
    /\bhere'?s the (thing|truth|kicker|catch|deal)\b/i, /\bhere'?s (what|why|how)\b[^.\n]{0,40}:/i,
    /\blet that sink in\b/i, /\bread that again\b/i, /\bthe (result|best part|catch|twist|lesson|kicker)\?/i,
    /\bplot twist\b/i, /\bgame[- ]changer\b/i, /\bgoes (something )?like this:/i, /\bthe uncomfortable truth\b/i,
    /\bunpopular opinion\b/i, /\bmost people (don'?t|won'?t|never)\b/i, /\bspoiler( alert)?:/i, /\bno fluff\b/i,
    /\blet'?s dive in\b/i, /\bdelve\b/i, /\bin today'?s (fast[- ]paced|ever[- ]changing)\b/i, /\bfull stop\.?\s*$/im,
    /\band (that'?s|it'?s) (ok|okay|the point)\.?\s*$/im, /\bthis is the way\b/i,
  ];
  function aiScore(text) {
    if (!text) return 0;
    let score = 0;
    const lines = text.split("\n").map((l) => l.trim());
    const bullets = lines.filter((l) => /^(\u2192|\u279d|\u279c|\u27a1\ufe0f?|->|\ud83d\udc49|\u2705|\u274c|\ud83d\ude80|\ud83d\udca1|\ud83d\udd25|\u2714\ufe0f?|\u25b6\ufe0f?|\ud83d\udccc|\ud83d\udd39|\ud83d\udd38)\s*\S/u.test(l)).length;
    if (bullets >= 2) score += 2;
    score += Math.min(3, AI_PHRASES.filter((r) => r.test(text)).length);
    // "It's not X. It's Y." and "Hiring isn't broken. It's misunderstood."
    if (/(\bnot|n't)\b[^.\n]{1,50}\.\s+(it'?s|this is|that'?s|they'?re|it was|it'?s about)\b/i.test(text)) score += 2;
    if ((text.match(/\u2014/g) || []).length >= 3) score += 1;
    const paras = text.split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean);
    if (paras.length >= 6 && paras.filter((s) => (s.match(/[.!?](\s|$)/g) || []).length <= 2).length / paras.length >= 0.7) score += 1;
    return score;
  }

  // What each filter does, shown behind the "i" icon in the menu.
  const INFO = {
    wrapped: "Hides year-in-review recaps: \u201cMy 2026 Wrapped\u201d, \u201c2026 was the year we\u2026\u201d, \u201cAs 2026 comes to a close\u201d, #YearInReview. The year updates itself each December.",
    predict: "Hides forecasts for the coming year: \u201c10 predictions for 2027\u201d, \u201c2027 HR trends\u201d. Ordinary posts that mention next year are left alone.",
    newyear: "Hides resolution and word-of-the-year posts: \u201cNew year, new me\u201d, \u201cMy word for 2027 is\u2026\u201d. \u201cConflict resolution\u201d and similar phrases are left alone.",
    holiday: "Hides holiday greetings and thank-you-for-the-year roundups. A \u201cMerry Christmas\u201d sign-off at the end of a long business update does not count.",
    agree: "Hides posts that end by fishing for comments: \u201cAgree?\u201d, \u201cThoughts?\u201d, \u201cRepost if\u2026\u201d, or \u201cComment GUIDE and I\u2019ll send it\u201d.",
    polls: "Hides LinkedIn polls.",
    broetry: "Hides stories written one short sentence per line with gaps between them, 8 lines or more. Bulleted and numbered lists do not count.",
    llm: "Hides posts with 3 or more formulaic habits: arrow or emoji bullet lists, stock phrases like \u201cHere\u2019s the thing\u201d or \u201cLet that sink in\u201d, \u201cIt\u2019s not X. It\u2019s Y.\u201d contrasts, heavy em dashes, many one-line paragraphs. It judges the writing, not who wrote it.",
    hottake: "Hides posts that call themselves a hot take: \u201chot take\u201d, \u201chot takes\u201d, #HotTake.",
    hustle: "Hides early-alarm hustle posts: \u201cI wake up at 4am\u201d, \u201crise and grind\u201d, \u201cno days off\u201d.",
    ai: "Hides \u201cAI will replace you\u201d posts. Posts about using AI at work are left alone.",
    promoted: "Hides ads in the feed, including \u201cPromoted by\u201d and partnership posts. Ads are checked before every other rule.",
    suggested: "Hides posts LinkedIn marks \u201cSuggested\u201d, from people and pages you don\u2019t follow.",
    news: "Hides the LinkedIn News headlines box on the right of the feed.",
    sideads: "Hides the ad box on the right of the feed. The links under it stay.",
    games: "Hides the LinkedIn puzzle games box on the right of the feed.",
    buying: "Highlights posts where someone asks for vendor recommendations or alternatives, or is switching or replacing a product in your \u201cWhat you sell\u201d list. Example: \u201cCan anyone recommend a payroll provider?\u201d",
    leaders: "Highlights posts where someone in your \u201cTitles you sell to\u201d starts a new role. Example: \u201cHappy to share I\u2019ve joined Initech as CFO.\u201d With no titles set, any job change counts.",
    pain: "Highlights posts where someone describes a problem from your \u201cProblems you solve\u201d or \u201cWhat you sell\u201d lists. Example: \u201cOur month-end close is a nightmare.\u201d Needs at least one of those fields.",
    growth: "Highlights funding, acquisitions, expansion, and hiring for your target titles. With \u201cOnly inside my market\u201d on, funding and expansion posts count only when they also mention your market.",
    marketOnly: "When on, general signals (funding, growth, recommendation requests) count only if the post mentions one of your titles, products or problems. A funding announcement alone is not a buying signal.",
  };

  const ALL = GROUPS.flatMap((g) => g.items);
  for (const f of ALL) f.info = INFO[f.id] || f.sub;
  const BY_ID = Object.fromEntries(ALL.map((f) => [f.id, f]));

  const DAY = 86400000;
  const DEFAULTS = {
    filters: { wrapped: 0, predict: 0 }, // id -> expiry timestamp, 0 = always
    keywords: [], // [{ text, until }] words to ignore
    mutedAuthors: [], // [{ text, until }] people or pages to ignore
    duration: "30", // "1" | "7" | "30" | "always" (days)
    highlights: [], // [{ text }] people, companies or words to always show
    signals: {}, // signal group id -> true
    market: { titles: [], products: [], problems: [] }, // who you sell to, what you sell, problems you solve
    marketOnly: true, // general signals count only when they mention your market
    profiles: {}, // name -> { market, signals, marketOnly, highlights }
    activeProfile: "",
    presets: {}, // v0.7 saved markets; read once and carried into profiles
    paused: false,
    theme: "auto", // "auto" follows Chrome; or "dark" / "light"
  };

  function expiryFor(duration, now = Date.now()) {
    return duration === "always" ? 0 : now + Number(duration) * DAY;
  }
  function isLive(until, now = Date.now()) {
    return until === 0 || until > now;
  }

  function matchKeyword(text, kw) {
    const k = kw.trim().toLowerCase();
    if (!k) return false;
    const t = text.toLowerCase();
    if (k.startsWith("#")) return new RegExp(`(^|[^\\w#])${escape(k)}\\b`).test(t);
    return new RegExp(`(^|\\W)${escape(k)}(\\W|$)`).test(t);
  }
  function escape(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  // Returns the label of the first matching rule, or null.
  function why(post, settings, now = Date.now()) {
    // LinkedIn often uses curly apostrophes; the rules are written with straight ones.
    post = { ...post, text: (post.text || "").replace(/[\u2018\u2019]/g, "'") };
    const on = settings.filters || {};
    const live = ALL.filter((f) => f.id in on && isLive(on[f.id], now));
    // Ads and other clutter first, so an ad is always labelled as an ad.
    for (const f of live) if (f.clutter && f.test(post)) return f.label;
    // People and pages you muted.
    const who = `${post.author || ""}\n${post.header || ""}`;
    for (const a of settings.mutedAuthors || []) {
      if (isLive(a.until, now) && matchKeyword(who, a.text)) return `Muted \u00b7 ${a.text}`;
    }
    // Hiring posts are never hidden by the built-in topic and style rules.
    if (isHiring(post.text)) return null_or_keywords();
    for (const f of live) if (!f.clutter && f.test(post)) return f.label;
    return null_or_keywords();

    // Your own keywords always apply, hiring post or not.
    function null_or_keywords() {
      for (const k of settings.keywords || []) {
        if (isLive(k.until, now) && matchKeyword(post.text, k.text)) return `\u201c${k.text}\u201d`;
      }
      return null;
    }
  }

  // Highlight: posts to always show and mark. Checked before any Ignore rule.
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const anyOf = (words) => {
    const w = (words || []).map((s) => s.trim()).filter(Boolean);
    if (!w.length) return null;
    const re = new RegExp(`(^|[^\\w])(${w.map(esc).join("|")})(?![\\w])`, "i");
    re.terms = w;
    return re;
  };
  const firstMatch = (re, text) => {
    const m = re && text.match(re);
    if (!m) return null;
    // Report the term as you typed it, not as the post spelled it.
    return re.terms.find((t) => t.toLowerCase() === m[2].toLowerCase()) || m[2];
  };

  // Someone announcing a new role. Captures the sentence that follows, where the title usually is.
  const JOB_CHANGE = /\b(starting a new (position|role|chapter)|(i'?ve|i have|just) joined|(i'?m|i am) (joining|now the|now a)|(excited|thrilled|happy|proud|pleased) to (share|announce)[^.\n]{0,40}\b(joined|joining|new (role|position)|starting)|new role as|accepted (a|the) (position|role)|promoted to)\b[^.\n]{0,120}/i;
  const HIRE_VERB = /\b(hiring|looking for|searching for|recruiting|seeking|open role for|we need)\b[^.\n]{0,50}/gi;
  const SWITCH = /\b(replac(e|ing)|switch(ing|ed)?|migrat(e|ing|ion)|mov(e|ing|ed)|transition(ing)?|evaluat(e|ing)|shopping for|choosing|picking|recommend(ation)?s?( for)?|selection|rfp|demo(s|ing)?|alternatives? to)\b/i;

  const PRESETS = {
    recruiting: {
      titles: ["Head of Talent", "Talent Acquisition", "VP of People", "VP People", "Chief People Officer", "CHRO",
        "HR Director", "Director of HR", "Head of People", "People Operations", "Recruiting Operations", "RecOps",
        "Head of Recruiting", "Director of Recruiting", "Recruiting Manager", "TA Director", "TA Leader"],
      products: ["ATS", "applicant tracking", "Greenhouse", "Lever", "Ashby", "Workday", "iCIMS", "SmartRecruiters",
        "Pinpoint", "BambooHR", "JazzHR", "Taleo", "SuccessFactors", "Jobvite", "Workable", "Teamtailor", "Avature",
        "Paradox", "career site"],
    },
    sales: {
      titles: ["VP Sales", "VP of Sales", "CRO", "Chief Revenue Officer", "Head of Sales", "Sales Director",
        "Director of Sales", "RevOps", "Revenue Operations", "Sales Operations", "Sales Enablement"],
      products: ["CRM", "Salesforce", "HubSpot", "sales engagement", "Outreach", "Salesloft", "Gong", "Apollo",
        "ZoomInfo", "sales intelligence", "lead gen", "SDR agency"],
    },
    marketing: {
      titles: ["CMO", "Chief Marketing Officer", "VP Marketing", "VP of Marketing", "Head of Marketing", "Head of Growth",
        "Marketing Director", "Director of Marketing", "Demand Gen", "Demand Generation", "Marketing Operations", "Marketing Ops"],
      products: ["marketing automation", "Marketo", "HubSpot", "SEO", "ABM", "marketing agency", "content agency",
        "paid media", "PPC", "analytics", "attribution"],
    },
    finance: {
      titles: ["CFO", "Chief Financial Officer", "Controller", "VP Finance", "VP of Finance", "Head of Finance",
        "Finance Director", "Director of Finance", "FP&A", "Accounting Manager"],
      products: ["ERP", "NetSuite", "payroll", "bookkeeping", "AP automation", "QuickBooks", "Xero", "Bill.com",
        "expense management", "accounting firm", "fractional CFO", "audit"],
    },
    it: {
      titles: ["CIO", "Chief Information Officer", "CTO", "CISO", "Chief Information Security Officer", "IT Director",
        "Director of IT", "Head of IT", "VP IT", "VP of IT", "IT Manager", "Security Director"],
      products: ["MSP", "managed services", "endpoint", "SSO", "Okta", "cybersecurity", "help desk", "SIEM",
        "backup", "cloud migration", "penetration test", "SOC 2"],
    },
    jobseeker: {
      titles: ["Head of Talent", "Talent Acquisition", "Recruiter", "Technical Recruiter", "Talent Partner",
        "Hiring Manager", "Recruiting Manager"],
      products: [],
    },
  };

  // Problems each built-in market talks about, for Pain signals.
  const PROBLEMS = {
    recruiting: ["time to hire", "time-to-hire", "candidate drop-off", "no-shows", "ghosting", "bad hires", "slow hiring",
      "too many applicants", "candidate experience", "recruiter workload"],
    sales: ["pipeline", "quota", "churn", "lead quality", "CRM data", "forecast", "ramp time"],
    marketing: ["lead quality", "traffic", "conversion", "CAC", "attribution", "MQLs", "brand awareness"],
    finance: ["month-end close", "cash flow", "reconciliation", "invoices", "audit", "spreadsheets", "payroll errors"],
    it: ["breach", "phishing", "downtime", "ransomware", "outage", "ticket backlog", "shadow IT"],
    jobseeker: [],
  };
  for (const k of Object.keys(PRESETS)) PRESETS[k].problems = PROBLEMS[k] || [];

  // Signals come in four groups. Each returns a reason, or null.
  const ASK_REC = /\b(can|could|does|would) anyone (recommend|suggest)\b|\bany (recommendations|suggestions)\b|\brecommendations? for (a|an|good)\b|\bwho do you (use|recommend)\b|\b(looking for|need) (a |an )?(good |new )?(recommendation|vendor|partner|consultant|agency|provider|tool|software|platform)\b|\balternatives? to\b/i;
  const FUNDING = /\b(raised|closed|secured|announc(e|ed|ing))\b[^.\n]{0,40}\b(pre-?seed|seed|series [a-f]|funding|financing|round)\b|\bseries [a-f] (round|funding)\b/i;
  const ACQUISITION = /\b(acquired|acquires|acquisition of|has been acquired|merg(ed|ing|er) with)\b/i;
  const EXPANSION = /\b(opening|opened|launch(ing|ed)?) (a |our )?(new |second |first )?(office|location|headquarters|hq|hub)\b|\b(growing|doubling|tripling) (the |our )?team\b|\bhiring \d+\+? (people|roles|positions|engineers|reps)\b|\b\d+\+? open (roles|positions)\b|\bexpand(ing|ed)? (into|to) new markets\b/i;
  const EXPAND_PLACE = /\b[Ee]xpand(ing|ed)? (into|to) (the [A-Z]|[A-Z][a-z]+)/;
  const PAIN = /\b(struggl(e|es|ing)|frustrat(ed|ing)|painful|nightmare|broken|can'?t (find|seem to|figure|keep)|hardest part|biggest (challenge|problem)|challeng(e|es|ing)|bottleneck|too (slow|long|expensive|manual)|drowning|headache|problems? with|issues? with|killing (us|me)|losing (deals|candidates|customers))\b/i;

  const sentences = (t) => t.split(/(?<=[.!?\n])/);

  const SIGNAL_GROUPS = [
    {
      id: "buying", label: "Buying intent", tip: "Someone asks for vendor recommendations or alternatives, or is switching away from a product you compete with.",
      test: (p, m, inMarket, scoped) => {
        for (const s of sentences(p.text)) {
          const prod = firstMatch(m.products, s);
          if (prod && (SWITCH.test(s) || /\b(can|could|does) anyone\b|\bwho do you use\b/i.test(s))) return `Buying intent \u00b7 ${prod}`;
        }
        if (!ASK_REC.test(p.text)) return null;
        if (!scoped) return "Buying intent";
        const t = inMarket(p.text);
        return t ? `Buying intent \u00b7 ${t}` : null;
      },
    },
    {
      id: "leaders", label: "Decision-maker changes", tip: "Someone in your target titles starts a new role. Without titles, any job change.",
      test: (p, m, inMarket, scoped) => {
        const j = p.text.match(JOB_CHANGE);
        if (!j) return null;
        const t = firstMatch(m.titles, j[0]);
        if (t) return `Decision-maker \u00b7 ${t}`;
        return scoped ? null : "Decision-maker change";
      },
    },
    {
      id: "pain", label: "Pain signals", tip: "Someone describes a problem you solve. Uses \u201cProblems you solve\u201d and \u201cWhat you sell\u201d.",
      test: (p, m) => {
        for (const s of sentences(p.text)) {
          if (!PAIN.test(s)) continue;
          const t = firstMatch(m.problems, s) || firstMatch(m.products, s);
          if (t) return `Pain \u00b7 ${t}`;
        }
        return null;
      },
    },
    {
      id: "growth", label: "Growth signals", tip: "Funding, acquisitions, expansion or hiring for your target titles. Inside your market only, when you set one.",
      test: (p, m, inMarket, scoped) => {
        for (const h of p.text.matchAll(HIRE_VERB)) { const t = firstMatch(m.titles, h[0]); if (t) return `Growth \u00b7 hiring ${t}`; }
        const kind = FUNDING.test(p.text) ? "funding" : ACQUISITION.test(p.text) ? "acquisition" : (EXPANSION.test(p.text) || EXPAND_PLACE.test(p.text)) ? "expansion" : null;
        if (!kind) return null;
        if (!scoped) return `Growth \u00b7 ${kind}`;
        const t = inMarket(p.text);
        return t ? `Growth \u00b7 ${kind}, ${t}` : null;
      },
    },
  ];
  for (const g of SIGNAL_GROUPS) g.info = INFO[g.id] || g.tip;
  const SIGNAL_BY_ID = Object.fromEntries(SIGNAL_GROUPS.map((f) => [f.id, f]));

  // Built-in templates first, then the user's own profiles, sorted by name. Built-in names cannot be overwritten.
  const BUILT_IN = {
    Recruiting: "recruiting",
    "Sales tools": "sales",
    "Marketing tools": "marketing",
    "Finance & accounting": "finance",
    "IT & security": "it",
    "Job seeker": "jobseeker",
  };
  function allPresets(userProfiles) {
    const own = Object.entries(userProfiles || {})
      .filter(([name]) => !(name in BUILT_IN))
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, prof]) => ({ name, market: prof.market || prof, profile: prof.market ? prof : { market: prof }, builtIn: false }));
    return [...Object.entries(BUILT_IN).map(([name, id]) => ({ name, market: PRESETS[id], builtIn: true })), ...own];
  }
  function presetNameOk(name) {
    const n = (name || "").trim();
    if (!n) return "Type a name first.";
    if (n.length > 30) return "Keep the name under 30 characters.";
    if (Object.keys(BUILT_IN).some((b) => b.toLowerCase() === n.toLowerCase())) return `\u201c${n}\u201d is a built-in template. Pick another name.`;
    return null; // an existing name of your own is overwritten on purpose
  }

  // Older versions stored single signals; map them to the four groups. v0.5 recruiting signals also get the Recruiting market.
  const LEGACY = {
    newleader: "leaders", jobchange: "leaders", marketleader: "leaders",
    atschange: "buying", askrec: "buying", marketswitch: "buying",
    recops: "growth", taleader: "growth", funding: "growth", growth: "growth", markethiring: "growth",
  };
  function normalize(settings) {
    const signals = {};
    let recruitingLegacy = false;
    for (const [id, on] of Object.entries(settings.signals || {})) {
      if (!on) continue;
      if (id in SIGNAL_BY_ID) signals[id] = true;
      else if (id in LEGACY) { signals[LEGACY[id]] = true; if (["newleader", "atschange", "recops", "taleader"].includes(id)) recruitingLegacy = true; }
    }
    let market = { titles: [], products: [], problems: [], ...(settings.market || {}) };
    if (recruitingLegacy && !market.titles.length && !market.products.length) market = structuredClone(PRESETS.recruiting);
    // v0.7 stored presets as bare markets; they are now profiles.
    const profiles = {};
    for (const [name, v] of Object.entries({ ...(settings.presets || {}), ...(settings.profiles || {}) })) profiles[name] = v.market ? v : { market: v };
    return { ...settings, signals, market, profiles, marketOnly: settings.marketOnly !== false };
  }

  // Returns why a post is highlighted (your Always show list first, then signals), or null.
  function highlight(post, rawSettings) {
    const settings = normalize(rawSettings);
    const text = (post.text || "").replace(/[\u2018\u2019]/g, "'");
    const p = { ...post, text };
    const who = `${post.author || ""}\n${post.header || ""}`;
    for (const h of settings.highlights || []) {
      if (matchKeyword(text, h.text) || matchKeyword(who, h.text)) return `Always show \u00b7 ${h.text}`;
    }
    const mk = settings.market;
    const m = { titles: anyOf(mk.titles), products: anyOf(mk.products), problems: anyOf(mk.problems) };
    const hasMarket = !!(m.titles || m.products || m.problems);
    const scoped = settings.marketOnly && hasMarket; // general signals count only when they mention your market
    const inMarket = (t) => firstMatch(m.titles, t) || firstMatch(m.products, t) || firstMatch(m.problems, t);
    for (const g of SIGNAL_GROUPS) {
      if (!settings.signals[g.id]) continue;
      const why = g.test(p, m, inMarket, scoped);
      if (why) return why;
    }
    return null;
  }

  const HIRING = /\b(we'?re hiring|we are hiring|now hiring|i'?m hiring|is hiring|are hiring|join (our|my|the) team|apply (here|now|today|below|via|at|through)|open (roles?|positions?)|job (opening|opportunity|description)|looking to hire)\b|(^|\s)#(hiring|nowhiring|jobopening|jobs)\b/i;
  function isHiring(text) {
    return HIRING.test(text);
  }

  const api = { INFO, GROUPS, ALL, BY_ID, SIGNAL_GROUPS, SIGNAL_BY_ID, PRESETS, allPresets, presetNameOk, normalize, DEFAULTS, expiryFor, isLive, matchKeyword, isHiring, why, highlight, THIS, NEXT };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.FeedIgnore = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
