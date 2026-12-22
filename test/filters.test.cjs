const test = require("node:test");
const assert = require("node:assert");
const F = require("../src/filters.js");

const post = (text, extra = {}) => ({ text, header: "", isPoll: false, ...extra });
const only = (id) => ({ filters: { [id]: 0 }, keywords: [] });
const hits = (id, text, extra) => F.why(post(text, extra), only(id)) !== null;

test("wrapped", () => {
  assert.ok(hits("wrapped", `My ${F.THIS} Wrapped: 312 posts, 1.2M impressions`));
  assert.ok(hits("wrapped", `Looking back on ${F.THIS}, here is what I learned`));
  assert.ok(hits("wrapped", "My year in review"));
  assert.ok(hits("wrapped", `${F.THIS} was the year we rebuilt our platform.`));
  assert.ok(hits("wrapped", `${F.THIS} has been a wild ride.`));
  assert.ok(hits("wrapped", `As ${F.THIS} comes to a close, a few thoughts`));
  assert.ok(hits("wrapped", `Goodbye ${F.THIS}!`));
  assert.ok(hits("wrapped", "What a year it has been."));
  assert.ok(hits("wrapped", "Proud of the team #YearInReview"));
  assert.ok(!hits("wrapped", `We plan to hire 40 people in ${F.NEXT}.`));
  assert.ok(!hits("wrapped", `Our ${F.THIS} salary survey is out.`));
  assert.ok(!hits("wrapped", "We cut time-to-offer from 41 to 19 days."));
});
test("predictions", () => {
  assert.ok(hits("predict", `10 predictions for ${F.NEXT} that will change HR`));
  assert.ok(hits("predict", `${F.NEXT} HR trends you need to know`));
  assert.ok(!hits("predict", "Predictions are hard, especially about the future."));
});
test("new year", () => {
  assert.ok(hits("newyear", `My word for ${F.NEXT} is DISCIPLINE.`));
  assert.ok(hits("newyear", "New year, new me!"));
  assert.ok(!hits("newyear", "Conflict resolution is a core manager skill."));
});
test("holiday", () => {
  assert.ok(hits("holiday", "Happy holidays from all of us"));
  assert.ok(hits("holiday", "So grateful for this incredible team this year"));
  assert.ok(!hits("holiday", "Grateful for feedback on our new career site."));
});
test("agree bait", () => {
  assert.ok(hits("agree", "Culture eats strategy for breakfast.\n\nAgree?"));
  assert.ok(hits("agree", "Hiring is broken. Thoughts?"));
  assert.ok(hits("agree", "Great tips\n\n♻️ Repost to help your network"));
  assert.ok(hits("agree", 'Comment "GUIDE" and I\'ll send it to you'));
  assert.ok(!hits("agree", "Do you agree with this policy? Here is our data."));
});
test("broetry", () => {
  const b = ["I got fired.", "", "On a Tuesday.", "", "I cried.", "", "Then I called my mom.", "", "She said one thing.", "", "Keep going.", "", "So I did.", "", "Now I'm a CEO."].join("\n");
  assert.ok(hits("broetry", b));
  assert.ok(!hits("broetry", "A normal paragraph with several sentences. It keeps going. It ends here."));
});
test("hustle and ai", () => {
  assert.ok(hits("hustle", "I wake up at 4am every day"));
  assert.ok(hits("hustle", "Rise and grind"));
  assert.ok(hits("ai", "AI will replace recruiters by 2030"));
  assert.ok(!hits("ai", "We use AI to schedule interviews."));
});
test("clutter and polls", () => {
  assert.ok(hits("promoted", "anything", { header: "Feed post\nAcme\nPromoted" }));
  assert.ok(!hits("promoted", "Promoted to VP!", { header: "Feed post\nJane\n2h" }));
  assert.ok(hits("suggested", "x", { header: "Suggested\nJane" }));
  assert.ok(hits("polls", "x", { isPoll: true }));
});
test("keywords", () => {
  const s = { filters: {}, keywords: [{ text: "#thoughtleadership", until: 0 }, { text: "synergy", until: 0 }] };
  assert.equal(F.why(post("Big ideas #ThoughtLeadership"), s), "\u201c#thoughtleadership\u201d");
  assert.ok(F.why(post("Let's find synergy."), s));
  assert.equal(F.why(post("synergyX is a product"), s), null);
});
test("expiry", () => {
  const now = Date.now();
  const s = { filters: { wrapped: now - 1000 }, keywords: [{ text: "x", until: now - 1 }] };
  assert.equal(F.why(post(`${F.THIS} Wrapped x`), s, now), null);
  assert.equal(F.expiryFor("always"), 0);
  assert.ok(F.expiryFor("14", now) === now + 14 * 86400000);
});
test("formulaic writing patterns", () => {
  const llm = [
    "Take-home assignments have more or less died.", "",
    "The most common fail I see now goes like this:", "",
    "→ A candidate does the work at home and sends it in",
    "→ It looks good",
    "→ They come on-site and can't explain it", "",
    "Often, they haven't even read it.", "",
    "Right now that's the biggest filter in the process. I'm starting to wonder how long it should be.", "",
    "AI writes the code. Increasingly, AI reviews the changes too.", "",
    "So does an engineer actually need to read every line?",
  ].join("\n");
  assert.ok(hits("llm", llm));
  assert.ok(hits("llm", "Hiring isn't broken. It's misunderstood.\n\nHere's the thing:\n\n✅ Speed\n✅ Clarity\n✅ Respect\n\nLet that sink in."));
  assert.ok(hits("llm", "We launched.\n\nThe result?\n\n40% more applicants.\n\nThe best part?\n\nNo new tools.\n\nRead that again."));
  assert.ok(!hits("llm", "We cut time-to-offer from 41 to 19 days. No new tool. We removed two approval steps nobody could explain. Writeup in comments."));
  assert.ok(!hits("llm", "Greenhouse tip: build one scorecard per role family, not per req. Our hiring managers actually fill them out now. It took about two weeks to roll out across 30 roles, and the biggest win was consistency in debriefs."));
  assert.ok(hits("llm", "Hiring isn\u2019t broken. It\u2019s misunderstood.\n\n\u2192 Speed\n\u2192 Clarity"));
  assert.ok(!hits("llm", "We signed a new client. It's a big one. Grateful for the team."));
  assert.ok(!hits("llm", "Three things we changed this quarter:\n- Shorter job posts\n- Faster feedback\n- Clear salary ranges\nHappy to share the templates."));
});

test("side boxes", () => {
  assert.ok(F.BY_ID.news.box.test("LinkedIn News"));
  assert.ok(F.BY_ID.sideads.sel.includes("advertisement"));
  assert.ok(F.BY_ID.games.box.test("LinkedIn Puzzle Games"));
  assert.ok(F.BY_ID.games.box.test("Today\u2019s puzzles"));
  assert.equal(F.why(post("LinkedIn News today"), { filters: { news: 0, games: 0 }, keywords: [] }), null);
});

// Bugs from the 2026-12-22 live test.
test("bulleted job posts are not one-line stories", () => {
  const job = ["We're hiring a Fractional CFO in Nashville.", "", "What you'll do:", "- Own the monthly close", "- Build the board pack", "- Lead budgeting", "- Partner with the CEO", "- Manage cash flow", "- Support the next raise", "", "Apply via the link below."].join("\n");
  assert.equal(F.why(post(job), { filters: { broetry: 0, llm: 0, holiday: 0 }, keywords: [] }), null);
  const bullets = ["Our stack:", "• Greenhouse", "• Gem", "• Ashby", "• Lever", "• Pinpoint", "• Workday", "• SmartRecruiters", "• iCIMS"].join("\n");
  assert.ok(!hits("broetry", bullets));
});
test("hiring posts are never hidden by built-in style or topic rules", () => {
  const s = { filters: { holiday: 0, broetry: 0, llm: 0, agree: 0, hustle: 0 }, keywords: [] };
  assert.equal(F.why(post("Happy holidays! Radisson is hiring across Nashville. Apply today."), s), null);
  assert.equal(F.why(post("Koantek is hiring.\n\nJoin our team.\n\nThoughts?"), s), null);
});
test("ads are checked first and hiring does not save them", () => {
  const s = { filters: { broetry: 0, promoted: 0 }, keywords: [] };
  const story = ["a.", "b.", "c.", "d.", "e.", "f.", "g.", "h.", "i."].join("\n\n");
  assert.equal(F.why(post(story, { header: "Feed post\nYM Tech\nPromoted" }), s), "Promoted posts (ads)");
  assert.equal(F.why(post("We're hiring!", { header: "Acme\nPromoted" }), s), "Promoted posts (ads)");
});
test("holiday: a sign-off on a long update does not hide it; thank-you posts do", () => {
  const update = "Q4 update from our team. ".repeat(20) + "\n\nMerry Christmas!";
  assert.ok(!hits("holiday", update));
  assert.ok(hits("holiday", "Merry Christmas from all of us!"));
  assert.ok(hits("holiday", "Thank you to everyone who made 2026 such an incredible year."));
  assert.ok(hits("holiday", "Thank you to our community for an amazing year."));
});
test("hiring hashtag", () => { assert.ok(F.isHiring("Great role in Austin #Hiring")); assert.ok(!F.isHiring("Thoughts on hiring in 2027?")); });

// Highlight: Always show list and the four opportunity signal groups.
const hl = (text, s, extra = {}) => F.highlight(post(text, extra), { highlights: [], signals: {}, ...s });
const REC = { titles: F.PRESETS.recruiting.titles, products: F.PRESETS.recruiting.products, problems: F.PRESETS.recruiting.problems };
const FIN = { titles: ["CFO", "Controller"], products: ["payroll", "Gusto"], problems: ["month-end close"] };

test("always show: people, companies and words", () => {
  const s = { highlights: [{ text: "Jane Doe" }, { text: "Greenhouse" }] };
  assert.equal(hl("Great quarter.", s, { author: "Jane Doe" }), "Always show \u00b7 Jane Doe");
  assert.equal(hl("We moved to Greenhouse last month.", s), "Always show \u00b7 Greenhouse");
  assert.equal(hl("Nothing here.", s), null);
});
test("buying intent", () => {
  const s = { signals: { buying: true }, market: FIN };
  assert.equal(hl("We're switching to Gusto next month.", s), "Buying intent \u00b7 Gusto");
  assert.equal(hl("Can anyone recommend a payroll provider?", s), "Buying intent \u00b7 payroll");
  assert.equal(hl("Can anyone recommend a good dentist?", s), null, "outside the market");
  assert.equal(hl("Can anyone recommend a good dentist?", { signals: { buying: true } }), "Buying intent", "no market set");
  assert.equal(hl("After 6 years on Lever we're switching to Ashby.", { signals: { buying: true }, market: REC }), "Buying intent \u00b7 Lever");
});
test("decision-maker changes", () => {
  const s = { signals: { leaders: true }, market: FIN };
  assert.equal(hl("Happy to share I've joined Initech as CFO.", s), "Decision-maker \u00b7 CFO");
  assert.equal(hl("I'm starting a new position as Senior Engineer at Acme!", s), null);
  assert.equal(hl("I'm starting a new position as Senior Engineer at Acme!", { signals: { leaders: true } }), "Decision-maker change");
  assert.equal(hl("Excited to announce I've joined Initech as VP of People.", { signals: { leaders: true }, market: REC }), "Decision-maker \u00b7 VP of People");
});
test("pain signals need your market", () => {
  const s = { signals: { pain: true }, market: FIN };
  assert.equal(hl("Our month-end close is a nightmare every single time.", s), "Pain \u00b7 month-end close");
  assert.equal(hl("We keep struggling with payroll errors.", s), "Pain \u00b7 payroll");
  assert.equal(hl("Traffic was a nightmare this morning.", s), null);
  assert.equal(hl("Our month-end close is a nightmare.", { signals: { pain: true } }), null);
  assert.equal(hl("Time to hire is killing us. Struggling with time to hire for engineers.", { signals: { pain: true }, market: REC }), "Pain \u00b7 time to hire");
});
test("growth signals count only inside your market when one is set", () => {
  const s = { signals: { growth: true }, market: FIN };
  assert.equal(hl("We just raised our $12M Series A.", s), null, "funding alone is not an opportunity");
  assert.equal(hl("We just raised our $12M Series A and are hiring our first CFO.", s), "Growth \u00b7 hiring CFO");
  assert.equal(hl("We closed our seed round. Next up: moving payroll off spreadsheets.", s), "Growth \u00b7 funding, payroll");
  assert.equal(hl("Acme has been acquired by Initech.", { signals: { growth: true } }), "Growth \u00b7 acquisition");
  assert.equal(hl("Opening our new office in Denver today.", { signals: { growth: true } }), "Growth \u00b7 expansion");
  assert.equal(hl("We just raised our $12M Series A.", { signals: { growth: true }, market: FIN, marketOnly: false }), "Growth \u00b7 funding");
  assert.equal(hl("We're hiring a Director of Talent Acquisition in Nashville.", { signals: { growth: true }, market: REC }), "Growth \u00b7 hiring Talent Acquisition");
});
test("signals off means no highlight", () => {
  assert.equal(hl("We're replacing our ATS next quarter.", { signals: {}, market: REC }), null);
});
test("older settings carry over", () => {
  const n = F.normalize({ signals: { newleader: true, atschange: true, funding: true }, presets: { Chambers: { titles: ["Chamber President"], products: [] } } });
  assert.deepEqual(n.signals, { leaders: true, buying: true, growth: true });
  assert.ok(n.market.titles.includes("Head of Talent"));
  assert.deepEqual(n.profiles.Chambers.market.titles, ["Chamber President"]);
  assert.equal(n.marketOnly, true);
});
test("muted authors", () => {
  const s = { filters: {}, keywords: [], mutedAuthors: [{ text: "Loud Larry", until: 0 }] };
  assert.equal(F.why(post("Anything at all", { author: "Loud Larry" }), s), "Muted \u00b7 Loud Larry");
  assert.equal(F.why(post("Anything at all", { author: "Quiet Quinn" }), s), null);
});
test("hot takes is its own filter", () => {
  assert.ok(hits("hottake", "Hot take: cover letters are back."));
  assert.ok(hits("hottake", "5 hot takes on recruiting in 2027"));
  assert.ok(hits("hottake", "My spicy #HotTake for the week"));
  assert.ok(!hits("hottake", "The coffee was hot. Take a seat."));
  assert.ok(!hits("predict", "Hot take: cover letters are back."));
});
test("labels", () => {
  assert.equal(F.BY_ID.wrapped.label, "End of Year Wrapped");
  assert.equal(F.BY_ID.predict.label, "Next Year Predictions");
  assert.equal(F.BY_ID.llm.label, "Formulaic writing patterns");
});
test("templates: built-in first, then your profiles by name", () => {
  const mine = { Chambers: { market: { titles: ["Chamber President"], products: [] } }, Agencies: { titles: ["Agency Owner"], products: ["CRM"] } };
  const names = F.allPresets(mine).map((p) => p.name);
  assert.deepEqual(names.slice(0, 6), ["Recruiting", "Sales tools", "Marketing tools", "Finance & accounting", "IT & security", "Job seeker"]);
  assert.deepEqual(names.slice(-2), ["Agencies", "Chambers"]);
  for (const p of F.allPresets({}).slice(0, 5)) assert.ok(p.market.titles.length && p.market.problems.length, p.name);
  assert.equal(F.presetNameOk("Chambers"), null);
  assert.ok(F.presetNameOk("recruiting"));
  assert.ok(F.presetNameOk(""));
});
test("core templates catch their own market", () => {
  const use = (id, text) => hl(text, { signals: { buying: true, leaders: true, growth: true, pain: true }, market: F.PRESETS[id] });
  assert.equal(use("sales", "Thrilled to share I've joined Acme as VP of Sales."), "Decision-maker \u00b7 VP of Sales");
  assert.equal(use("sales", "We're moving off Salesforce to HubSpot next quarter."), "Buying intent \u00b7 Salesforce");
  assert.equal(use("marketing", "We're hiring a Head of Growth in Denver."), "Growth \u00b7 hiring Head of Growth");
  assert.equal(use("finance", "We're evaluating NetSuite alternatives."), "Buying intent \u00b7 NetSuite");
  assert.equal(use("it", "We're hiring a CISO."), "Growth \u00b7 hiring CISO");
  assert.equal(use("it", "Ransomware is the biggest challenge for small firms."), "Pain \u00b7 ransomware");
  assert.equal(use("sales", "Great weather in Nashville today."), null);
});
test("every filter and signal has an explanation", () => {
  for (const f of [...F.ALL, ...F.SIGNAL_GROUPS]) assert.ok(f.info && f.info.length > 20, f.id);
  assert.ok(F.INFO.marketOnly);
});
