# Curator

**Take control of your feed.**

See more of what matters on LinkedIn, and less of what doesn't. Curator is a free Chrome extension that hides the noise and highlights the posts worth your time.

Free. Open source. No account required. Nothing leaves your browser.

Click the Curator icon and it opens as a panel docked beside LinkedIn. It stays open while you scroll, and its counts and signal list update as new posts load. The panel follows Chrome's light or dark setting; the icon in its header switches between Auto, Dark and Light.

## Filters: hide what you are tired of

Matching posts collapse to one line that names the author and the reason. Click the line to see the post. Click the bar on top of it to hide it again.

| Group | Filters |
|---|---|
| Seasonal | End of Year Wrapped, Next Year Predictions, New Year New Me, Holiday gratitude posts |
| Formats | "Agree?" engagement bait, Polls, One-line-per-sentence stories, Formulaic writing patterns |
| Topics | Hot takes, 4am hustle routines, "AI will replace you" posts |
| Feed clutter | Promoted posts (ads), Suggested posts |
| Side boxes | Ads beside the feed, LinkedIn News, Puzzle games |
| Your own | Any word, phrase, hashtag, person or page |

Mutes last 24 hours, 7 days, 30 days or always. Hiring posts are never hidden by the topic and style filters, and ads are always checked first.

**Right-click rules.** On LinkedIn, right-click a post to mute its author or always show them. Select some words and right-click to mute or always show posts that use them. Each rule shows a notice with **Undo**.

"Formulaic writing patterns" looks for writing habits such as arrow lists, "Here's the thing" and "It's not X. It's Y." It describes how a post is written, not who or what wrote it.

## Signals: spot the posts worth acting on

Highlighted posts get a gold border and a tag that says why. They are never hidden by a filter. The Overview tab lists the signals on your screen, and one click scrolls to each.

| Signal | What it looks for |
|---|---|
| Buying intent | Someone asks for vendor recommendations or alternatives, or is switching away from a product you compete with |
| Decision-maker changes | Someone in your target titles starts a new role |
| Pain signals | Someone describes a problem you solve |
| Growth signals | Funding, acquisitions, expansion, or hiring for your target titles |

Tell Curator about your market with three fields: **Titles you sell to**, **What you sell** and **Problems you solve**. With **Only inside my market** on, funding, growth and recommendation posts count only when they mention your market. A funding announcement alone is not a buying signal.

**Always show** keeps chosen people, companies and words in view, whatever your filters say.

### Profiles

Save your market, signals and Always show list as a profile, then switch between profiles without rebuilding anything. Start from a template:

| Template | Example titles | Example products |
|---|---|---|
| Recruiting | Head of Talent, CHRO, RecOps | ATS, Greenhouse, Workday |
| Sales tools | VP Sales, CRO, RevOps | CRM, Salesforce, Gong |
| Marketing tools | CMO, Head of Growth, Demand Gen | Marketo, SEO, marketing agency |
| Finance & accounting | CFO, Controller, FP&A | NetSuite, payroll, AP automation |
| IT & security | CIO, CISO, IT Director | MSP, Okta, cybersecurity |
| Job seeker | Recruiter, Talent Partner, Hiring Manager | (replace the titles with your target role) |

Profiles sync to any computer where you are signed in to Chrome.

### Saved signals

Every highlighted post is saved in the **Saved** tab for 30 days: who posted it, why it was highlighted, the first lines and a link. Filter by signal type, or pick **Hiring posts (jobs)** to see only "hiring a [title]" posts. Click × to remove a post you don't want, then **Export CSV** to open what's showing in a spreadsheet. Example: pick the Job seeker profile, turn on Growth signals, and every "we're hiring a Recruiter" post you scroll past ends up in one list.

Curator only sees posts that load while you scroll LinkedIn. It does not check your feed in the background.

## Install (about 2 minutes)

1. Click the green **Code** button on this page, then **Download ZIP**.
2. Unzip the file.
3. In Chrome, go to `chrome://extensions`.
4. Turn on **Developer mode** (top right).
5. Click **Load unpacked** and pick the unzipped folder.
6. Pin Curator from the puzzle-piece menu, open your LinkedIn feed, and click the Curator icon to open its side panel.

Works in Chrome, Edge, Brave and Arc. For Edge, the page is `edge://extensions`. Browsers without side panels show Curator as a small menu instead.

## Privacy

Curator reads the posts on your screen, once each, inside your browser. It has no server, no analytics and no account, and it makes no network requests. Your settings and saved signals are kept with Chrome's own storage. Saved signals stay on this computer. It asks for three permissions: `storage` for your settings, `contextMenus` for the right-click rules, and `sidePanel` to dock beside the page.

## When it stops working

LinkedIn changes its page code from time to time. If posts stop hiding, open an issue on this repository with the date. The page selectors are at the top of `src/content.js`.

## Contributing

Filter and signal rules live in `src/filters.js`. Run the tests with Node 20 or newer:

```bash
node --test test/
```

## Suggestions

Have an idea to improve Curator, or a filter you wish it had? Message David on LinkedIn, or open an issue on this repository.

## Not affiliated with LinkedIn

Curator is an independent project. It is not made, approved or supported by LinkedIn. LinkedIn is a trademark of LinkedIn Corporation.

## License

MIT. Built by [David Weinstock](https://www.linkedin.com/in/david-weinstock/) at [Advantage Talent Advisors](https://advantagetalentadvisors.com/).
