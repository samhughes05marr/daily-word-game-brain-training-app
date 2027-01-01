# Lexathlon

**A daily seven-event word-athlon.** Five core word events, a numbers event and a Wildcard of the Day, about ten minutes every morning. Everyone gets the same puzzles on the same date. It runs on your device, offline, with no account or backend; inside Claude, progress is also saved privately to your Claude account.

<p>
  <img src="docs/screenshots/today.png" width="200" alt="Today: a gentle Monday, with a teal day card and seven events listed">
  <img src="docs/screenshots/tangle.png" width="200" alt="Tangle: two dances woven together, POLKA being pulled free">
  <img src="docs/screenshots/tally.png" width="200" alt="Tally: a running total flashing on a blue stage">
  <img src="docs/screenshots/summary.png" width="200" alt="Day summary: a perfect day, seven golds, spoiler-free share card">
</p>

| Event | The idea | Trains |
|---|---|---|
| **Bluff** | Real words against confident fakes, in four formats that rotate daily: *Spot the fake*, *Lone word* (find the one real word), *True meaning* (pick a rare word's real definition) and *Verdict* (real or fake, one at a time). Afterwards you learn what the real ones mean. | vocabulary, speed |
| **Tangle** | Words from one category are woven together letter by letter. Pull one thread out and press **Pull**. Later in the week, lengths are hidden, a category goes missing and the last tangle becomes a triple knot. | pattern recognition |
| **Switcheroo** | Sort words left or right, fast. The card's frame says which rule applies, and the rule keeps flipping. Rules change daily: 16 meaning rules paired with spelling rules. | mental flexibility, speed |
| **Flashback** | Words flash past. Then tap only the ones you really saw, while avoiding the word your brain swears was there. | working memory |
| **Whittle** | Cut one letter at a time. Every cut must leave a real word. Reach par. | flexibility, vocabulary |
| **Numbers** | Rotates daily: **Tally** (keep a running total as steps flash past), **Ledger** (letters are worth 1–9; from the clue words, total the last word) and **Sequel** (what comes next?). | number sense, memory, pattern |
| **Wildcard** | Rotates daily: **Doublets** (COLD → WARM one letter at a time), **Bridge** (SUN ▢▢▢▢▢▢ POT), **Stowaways** (sCOWl hides an animal). | varies |

Difficulty follows the week, from **Gentle Monday** to **Brutal Sunday**. Each event scores 0–1,000, with medals at 400 / 650 / 850. The whole design, including the 19 mechanics I brainstormed and scored, the reasoning and what I cut, is in **[DESIGN.md](DESIGN.md)**. The January 2027 review and visual refresh are written up in **[docs/UX-REVIEW.md](docs/UX-REVIEW.md)**.

## Quick start

Requires **Node 20.19+ or 22.12+**.

```bash
npm install
npm run dev        # http://localhost:5173
```

Production build (installable PWA):

```bash
npm run build      # typecheck + build into dist/
npm run preview    # http://localhost:4173
```

To install it, open the app in Chrome, Edge or Safari and choose **Install** or **Add to Home Screen**. After the first visit it works fully offline. `dist/` is a static site with relative paths, so any static host (or a subfolder of one) can serve it.

The word data in `src/generated/` is pre-built and checked in. You only need `npm run words` if you change the word pipeline.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server with hot reload |
| `npm run build` / `preview` | Typecheck, production build, local preview of `dist/` |
| `npm test` | Unit tests (Vitest): generators, solvers, scoring, progression, data safety |
| `npm run validate [start] [days]` | Generates and verifies a year of daily sets (default: 365 days from today) and writes `reports/validation.md` |
| `npm run screens [-- --out dir --dsf 2]` | End-to-end playthrough in Chromium. Plays the day's seven events perfectly (the clock is set to a 2027 date with `--date`) through the real UI and screenshots every screen (default `screenshots/`) |
| `npm run qa` | Plays like a fallible human: wrong answers, timeouts, hints, give-ups, undo, keyboard-only stretches, a Zen archive day. Also runs an **axe-core** accessibility audit on every screen and mid-game state |
| `npm run words` | Rebuilds `src/generated/*.json` from the word corpora |
| `npm run icons` | Re-renders the PWA icons |
| `npm run typecheck` | `tsc --noEmit` |

`screens` and `qa` use the Playwright and Chromium already installed on your machine (`require('playwright')`). They aren't project dependencies. If you don't have them: `npm i -D playwright && npx playwright install chromium`.

## How the puzzles work

**Deterministic by date.** The seed is a hash of `lexathlon-v1|YYYY-MM-DD`, fed to a small PRNG (sfc32). Every generator draws only from that stream, so the same code and data give the same puzzles on every device. Puzzle #1 is 2026-01-01.

**Editions.** The 2027 changes start on **2 January 2027** (`src/engine/edition.ts`). Every earlier day still builds byte-for-byte as it did, using frozen copies of the old Tangle, Switcheroo and Bluff generators (`src/engine/puzzles/v1/`), so saved results and archive reviews stay valid. `tests/editions.test.ts` checks a hash of every 2026 day against fixtures recorded before the change. The archive can replay any past day. Usage-aware "decks" keep content from repeating for weeks:

- Bluff fakes: closest repeat about 100 days.
- Tangle pairs: at least about two weeks, median about 100 days.
- Stowaways hosts: over a month.
- Doublets and Switcheroo: no repeats within a year.

`validate` reports the closest and median gap for each kind of content.

**Every generator has a solver.** No puzzle ships unless an independent check passes:

- **Bluff:** the fake is in none of three dictionaries and isn't a real word with a prefix or suffix stuck on. Both real words are common enough at that day's tier. Nothing offensive appears, even as a substring.
- **Tangle:** enumerates every way to split the weave into two (or, for a triple knot, three) dictionary words, not only words in the category. Exactly one split must exist, and the weave must actually be tangled.
- **Switcheroo:** every word has an unambiguous label under both rules, sides are balanced, and there are enough "conflict" cards where the rules disagree.
- **Flashback:** studied and unstudied sets are disjoint and share no stems. The lures really are lures.
- **Whittle / Doublets:** search over common words computes *par*. Rarer real words are still accepted from players.
- **Bridge:** across every closed compound in the dictionary (including accidental ones like CAR+PET), exactly one middle word fits.
- **Stowaways:** exactly one member of the broad category hides in each host, and give-aways (CATS hiding CAT) are rejected.
- **Tally:** the running total stays within the day's cap, and no step undoes or repeats the one before it.
- **Ledger:** a search over whole-number combinations of the clue words (coefficients −2 to 2) shows that the target's total is forced by the clues, whatever the hidden letter values.
- **Sequel:** the sequence is fitted against every rule family (steps, ratios, growing steps, squares, alternating, interleaved, Fibonacci-style…). Every rule that fits the six terms must give the same next number.

**Word data.** `scripts/build-words.ts` turns openly licensed corpora into compact JSON. The raw corpora are never shipped.

- **SCOWL** supplies 79k words in frequency tiers (1 common … 4 rare, plus spelling variants).
- **WordNet 3.1** supplies short glosses for the 3,139 Bluff real words.
- **LDNOOBW**, a custom blocklist and WordNet usage flags remove offensive words and their inflections. Generated fakes (4,500, from a letter-level Markov model) are also screened for offensive substrings.
- Categories, Switcheroo labels, memory themes and compounds are hand-curated.

Licences and notices are in **[LICENSES.md](LICENSES.md)**.

## Brain training and rewards

- **Six skills:** vocabulary, working memory, processing speed, mental flexibility, pattern recognition and number sense. Each event feeds weighted samples, scaled by difficulty (a perfect Sunday reads 100, a perfect Monday 60).
- **Progress views:** a radar chart (with your profile four weeks ago for comparison), trend lines and a table view. A *weakest skill* callout suggests targeted practice.
- **Practice:** unlimited, with per-event adaptive difficulty. The **archive** holds every past day, worth XP but not streak credit.
- **Rewards:** streaks with freezes (earn one per 7-day run, bank two, applied automatically), XP and levels, 31 badges, 15 titles and 7 unlockable themes. Personal bests are kept per event, and an all-gold day earns a perfect-day bonus.
- **No nagging:** no notifications, no loss-aversion copy, no energy meters, no fake scarcity. Unlocks come from playing, never from paying.

## Accessibility

- **Keyboard:** fully playable. Each rules card lists its keys (for example 1/2/3 in Bluff, ←/→ or A/D in Switcheroo, arrows + Enter in Whittle and Flashback), and Enter starts an event.
- **Screen readers:** focus moves to each screen's heading and to the next action. Live regions announce rounds, results and switches.
- **Colour:** good and bad use a blue/orange pair that is safe for colour-blind players, and every state also has an icon and a word. Event colours are OKLCH at a single lightness, so every event clears 5:1 against its background. Settings has a high-contrast palette and three text sizes, and Windows high-contrast mode (forced colours) is supported.
- **Motion:** reduced motion follows the system setting or a toggle; confetti and big animations switch off.
- **Audited:** `npm run qa` finishes with zero axe-core violations: every screen and mid-game state in the light theme, plus key screens in a dark theme.

## Privacy and storage

In a plain browser or the installed PWA, everything lives in `localStorage` (`lexathlon:v1`, versioned with migrations, typically under 100 kB) and nothing leaves the device.

When Lexathlon runs as a Claude artifact, the viewer may not keep `localStorage` between visits, so progress is also saved to the artifact's per-person database (`src/state/cloud.ts`): one private document at `data/users/<id>/profile` plus one per played day. Nothing is written until the cloud copy has been read. The two copies are merged, never overwritten (`src/state/merge.ts`, unit-tested), so no completed day is lost, and a reset wins over older history on every device. Settings and the Archive show where your progress is saved.

Settings has **Export** and **Import** (a JSON file; importing merges) and **Reset**. Sharing sends or copies a spoiler-free emoji card.

### Feedback from your history

`src/engine/insights.ts` reads every result against your own record: your personal best, last-five average, last attempt, rank and the difficulty you faced, plus improvement streaks. It also compares day totals with your recent days and your best result on the same weekday, and shows how far each skill moved. The day card gives a short note before you play (for example, "Last Sunday you scored 2,821"), and Progress has a form-by-event table and a recent-days chart.

## Project layout

```
src/
  engine/            pure TypeScript, no DOM: shared by app, tests and scripts
    puzzles/*.ts     one file per event: generator + solver/verifier + scoring
    daily.ts         builds a day's set from its date; schedule.ts rotates wildcards
    rng.ts deck.ts   seeded PRNG and usage-aware decks
    skills.ts progress.ts share.ts   skills, XP/levels/badges/streaks, share card
  data/              hand-curated categories, themes, compounds, blocklists
  generated/         built word data (lexicon + Bluff), lazy-loaded
  state/             persisted store, actions, data loading
  ui/                Preact app: screens/, games/ (one per event), components/, fx/
  styles/            tokens (themes), base, screens, games
scripts/             word pipeline, year validator, screenshot run, QA run, icons
tests/               Vitest suites
docs/screenshots/    images used in this README
```

The stack: TypeScript, Preact, Vite and vite-plugin-pwa (Workbox). Charts are hand-written SVG, confetti is drawn on a canvas, and sound comes from a small WebAudio synth (off by default). DESIGN.md §5 explains why each was chosen.

<p>
  <img src="docs/screenshots/bluff.png" width="160" alt="Bluff reveal with definitions">
  <img src="docs/screenshots/switcheroo.png" width="160" alt="Switcheroo card">
  <img src="docs/screenshots/flashback.png" width="160" alt="Flashback recall grid">
  <img src="docs/screenshots/stowaways.png" width="160" alt="Stowaways: a hidden word found">
  <img src="docs/screenshots/progress.png" width="160" alt="Progress radar chart">
  <img src="docs/screenshots/today-dark.png" width="160" alt="Ink dark theme">
</p>
