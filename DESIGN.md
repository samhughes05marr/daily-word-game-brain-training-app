# Lexathlon — design doc

> **A daily six-event word-athlon.** Six short events and one morning: about seven minutes.
> Everyone in the world gets the same events on the same date, fully offline.

## 1. Brainstorm: 19 mechanics, scored

Scores are 1–5. **Fun** = moment-to-moment delight. **Depth** = skill ceiling and room to improve.
**Replay** = how well it survives 365 generated days. **Verify** = how well a solver can prove the puzzle is fair and has an unambiguous answer, offline (a hard gate for this product).

| # | Mechanic | Fun | Depth | Replay | Verify | Main skill | Verdict |
|---|----------|:--:|:--:|:--:|:--:|---|---|
| 1 | Anagram ladder (add a letter, rearrange) | 4 | 4 | 4 | 5 | Vocab / flexibility | Cut: Whittle does the same "words inside words" job with more planning depth |
| 2 | Compound word chains (SUN·FLOWER·POT) | 4 | 3 | 3 | 4 | Vocabulary | **Wildcard: Bridge** |
| 3 | Hidden words in a letter grid | 2 | 2 | 3 | 5 | Pattern | Cut: passive scanning, very well-trodden |
| 4 | Missing vowels (skeleton, re-spaced) | 3 | 3 | 4 | 4 | Pattern | Cut: strongly tied to a TV quiz round, and overlaps Tangle |
| 5 | Word morphing (Carroll's 1877 *Doublets*) | 4 | 4 | 5 | 5 | Flexibility | **Wildcard: Doublets** (public-domain classic, solver gives par) |
| 6 | Rapid category sprint (name a fruit starting with K) | 4 | 2 | 4 | 1 | Speed | Cut: open answers can't be judged fairly offline |
| 7 | Odd one out | 3 | 3 | 3 | 2 | Pattern | Cut: semantic "oddness" is arguable. Its spirit lives in Switcheroo |
| 8 | Mini cryptic clues | 5 | 5 | 2 | 1 | Flexibility | Cut: needs hand-written clues, can't be generated or machine-verified |
| 9 | Spelling-bee hive | 4 | 3 | 4 | 5 | Vocab | Cut: too close to a famous existing game |
| 10 | 16-word grouping | 5 | 4 | 3 | 2 | Pattern | Cut: too close to a famous existing game, and red herrings need humans |
| 11 | Etymology riddles | 3 | 2 | 1 | 1 | Vocab | Cut: trivia rather than a skill; finite and unverifiable |
| 12 | **Whittle**: remove one letter at a time, each step a word *(original)* | 5 | 5 | 5 | 5 | Flexibility + WM | **Core** |
| 13 | **Tangle**: two words woven together, order kept *(original)* | 4 | 4 | 5 | 5 | Pattern | **Core** |
| 14 | **Switcheroo**: rapid sort while the rule flips *(original, built on the task-switching paradigm)* | 4 | 4 | 5 | 5 | Flexibility + speed | **Core** |
| 15 | **Bluff**: three words, one is a fake *(original, built on lexical decision / LexTALE)* | 4 | 3 | 5 | 5 | Vocab + speed | **Core** |
| 16 | **Flashback**: memorise a list, resist false memories *(original, built on the DRM paradigm)* | 4 | 3 | 4 | 5 | Working memory | **Core** |
| 17 | **Stowaways**: each word hides a member of a category *(original)* | 4 | 3 | 4 | 5 | Pattern | **Wildcard** |
| 18 | Letter pivot (one letter completes four fragments) | 3 | 3 | 4 | 5 | Pattern | Cut for scope; strong future wildcard |
| 19 | Overlap chain (last two letters start the next word) | 3 | 2 | 3 | 3 | Vocab | Cut: weak "aha", many answers |

## 2. The daily set

Each day has five core events, one per skill, then a rotating Wildcard of the Day. Each event lasts 45–90 seconds. (From 2027 a numbers event joins the card: see §7.)

| # | Event | One-liner | Feel / input | Skills (weights) |
|---|---|---|---|---|
| 1 | **Bluff** | Two real words, one impostor. Find the fake. | Arcade: tap 1 of 3, per-card timer | Vocabulary .7, Speed .3 |
| 2 | **Tangle** | Two words are woven together. Pull one thread out. | Tactile: tap letters to lift a thread | Pattern .7, Vocabulary .3 |
| 3 | **Switcheroo** | Sort each card left or right. The card's frame says which rule applies. | Rhythm: swipe or arrow keys, fast | Flexibility .6, Speed .4 |
| 4 | **Flashback** | Words flash by. Then pick out the ones you really saw. | Calm study, then a tense recognition grid | Working memory 1.0 |
| 5 | **Whittle** | Carve a long word down one letter at a time. Every cut must leave a word. | Puzzle: tap to cut, plan ahead, undo costs | Flexibility .4, Vocabulary .3, WM .3 |
| 6 | **Wildcard** | Rotates daily: **Doublets** (morph COLD→WARM), **Bridge** (SUN ▢▢▢▢▢▢ POT), **Stowaways** (sCOWl hides an animal) | Typing / highlighting | varies |

**Why these:** each event covers a different cognitive skill and has its own input feel (tap-to-choose, tap-to-thread, swipe, recognise, cut, type). Every one can be generated without limit, and a solver can check each one offline.

## 3. Mechanics, rules and scoring (each event scores 0–1000; medals at 400 / 650 / 850)

- **Bluff**: 10 triads. The fakes are built at build time with a letter-level Markov model trained on common words. They are rejected if they appear in any of three large dictionaries (SCOWL, WordNet, a 275k list), if they look like a real word plus a prefix or suffix, or if they contain any offensive substring. Real words come from WordNet lemmas, graded by SCOWL tier. Each card scores 70 for a correct answer plus up to 30 for speed. The recap teaches the real words with a short WordNet gloss. *Solver:* the fake is in no dictionary, both reals are in the dictionary, and nothing is offensive.
- **Tangle**: 3 tangles of growing length, each two words from a named category ("two animals, 5 + 4"). *Solver:* enumerates every split of the woven string into two dictionary words of those lengths, across the whole dictionary and not only the category. Exactly one pair must exist, and the weave must actually be mixed up.
- **Switcheroo**: 20–24 cards. A *meaning* rule (alive? / bigger than a shoebox?) and a *spelling* rule (starts with a vowel? / 6+ letters?) alternate. Monday switches every few cards and announces it; Sunday switches at random with tight deadlines. Switch cards and conflict cards (where the two rules disagree) count extra. *Solver:* every word has an unambiguous label under both rules, the left/right sides are balanced, and enough conflict trials exist.
- **Flashback**: Study 8–12 words from 1–2 themes at 1.6 s down to 0.9 s each. Then tap the ones you saw in a grid that holds the *critical lure* (the word everyone "remembers"), related lures and unrelated foils. Score = hits − false alarms, plus a bonus for resisting the lure. *Solver:* studied and unstudied sets are disjoint, no two words share a stem, and no word is in two themes.
- **Whittle**: a 6–9 letter start word. *Solver:* a memoised DFS over a "fair" dictionary (common tiers) computes **par**, the shortest reachable word (2–3 letters). A wider dictionary still *accepts* legitimate obscure moves. Undo costs 60 points. Beating par with an obscure word earns a bonus.
- **Doublets**: change one letter per step. *Solver:* BFS gives par through common words. Any valid path counts; you score full marks at par.
- **Bridge**: 5 links. *Solver:* across the curated compounds *and* every closed compound in the dictionary (including accidental ones like CAR+PET), there must be exactly one middle word.
- **Stowaways**: 6 host words. *Solver:* exactly one member of the broad category list (obscure members included) hides inside each host, and inflected giveaways (CATS hiding CAT) are rejected.

**Hints** exist in every event and cost a fixed slice of the event's score (10–15%). They are announced before you use them and recorded in the summary. A hint-free day earns a badge.

**Modes:** *Standard* (natural timers only in the speed events), *Timed* (a visible clock and a 20% speed component everywhere), *Zen* (no clocks at all; speed events become self-paced and don't update the Speed skill).

## 4. Daily loop, difficulty and progression

- **Deterministic:** seed = hash("lexathlon-v1|YYYY-MM-DD"), fed to a small PRNG (sfc32). Every generator draws only from that stream, so identical code and data give identical puzzles on every device. Puzzle #1 = 2026-01-01.
- **Weekly curve:** difficulty d runs from 1.0 to 5.0. Mon *Gentle* 1.0 → Tue *Steady* 1.7 → Wed *Brisk* 2.4 → Thu *Tricky* 3.0 → Fri *Spicy* 3.6 → Sat *Fierce* 4.3 → Sun *Brutal* 5.0. d drives word tiers, lengths, timers, weave chaos, switch randomness and list length.
- **Rewards:** XP comes from the score plus a perfect-day bonus (all six golds). Levels unlock titles ("Letter Rookie" up to "Sesquipedalian Supreme") and themes. 28 badges reward skill and variety; personal bests are kept per event. **Streaks** come with freezes: one is earned per 7-day run, up to two banked, and they're used automatically.
- **No dark patterns:** no notifications, no loss-aversion copy ("you'll lose your streak!"), no fake scarcity and no energy systems. A broken streak reads "Fresh start — your best of 12 is safe in the record books." Practice is unlimited and free.
- **Brain training:** five skills (Vocabulary, Working memory, Processing speed, Mental flexibility, Pattern recognition). Each event emits weighted skill samples: `sample = p × (60 + 10(d−1))`, so a perfect Sunday reads 100 and a perfect Monday 60. These are smoothed with an EMA (exponential moving average). A radar chart shows the current profile and 30-day trend lines show change. The weakest skill gets a one-tap targeted practice suggestion.
- **Practice:** unlimited, per-event adaptive rating (1–5) that moves up after golds and down after misses. **Archive:** every past day since #1, playable for XP but not for streak credit.

## 5. Tech stack (and why)

| Choice | Why |
|---|---|
| **TypeScript (strict)** | Generators and solvers are pure functions with real invariants, and types catch whole classes of puzzle bugs. |
| **Preact + Vite** | 4 kB React-compatible runtime: fast first paint on cheap phones. Vite builds in seconds; Vitest shares its config. |
| **vite-plugin-pwa (Workbox)** | Precaches app, fonts and word data, so it's installable and works fully offline after the first visit. |
| **localStorage**, versioned and migrated | Under 100 kB of state, synchronous, simple to back up. IndexedDB would add async complexity for no gain. |
| **Hand-rolled SVG charts, canvas confetti, WebAudio synth** | No heavy chart library and no audio assets. Everything respects reduced-motion settings. |
| **Build-time data pipeline** (`scripts/build-words.ts`) | SCOWL tiers + LDNOOBW and custom blocklists + WordNet glosses + Markov fakes become compact JSON. Raw corpora never ship. |
| **Vitest + Playwright** | Unit and property tests for engines; Playwright for screenshots and end-to-end playtests. |

**Word data:** SCOWL (Kevin Atkinson, permissive licence) provides frequency and difficulty tiers 10–70. LDNOOBW (CC-BY-4.0) plus a custom blocklist remove offensive words and their inflections, and offensive substrings are removed from anything generated. WordNet 3.1 (Princeton licence) supplies lemmas and short glosses. All curated content (categories, Switcheroo labels, memory themes, compounds) is hand-written for this project.

## 6. What I cut, and why

- **Hive, grouping and guess-the-word formats**: too close to famous games, and the brief is originality.
- **Cryptics and etymology**: delightful, but they need humans to write and check each one. Shipping unverifiable puzzles breaks the fairness promise, so they're out until there's an editorial pipeline.
- **Leaderboards and accounts**: they need a backend, which the brief rules out. The share card does the social job without one.
- **Push notifications**: these are the main tool of nagging. The app has to earn the morning visit instead.
- **Two-word phrases in Bridge**: their spelling is ambiguous (ICE CREAM vs ICECREAM). Only closed compounds are used.

## 7. The 2027 edition (from 2 January 2027)

A regular player found Tangle too easy, Switcheroo repetitive and Bluff at risk of going stale, and asked for number challenges and a brighter look. The full review is in [docs/UX-REVIEW.md](docs/UX-REVIEW.md). In short:

- **The card has seven events:** the five core events, then a **numbers event**, then the Wildcard. The numbers event rotates so it is never the same two days running.
  - **Tally:** keep a running total in your head as steps flash past. Replays cost 40% of the round. Skills: Number sense .6, WM .4.
  - **Ledger:** each letter is worth 1–9. Clue words give their totals; work out the last word's total. The generator proves the total is forced by the clues. Skills: Number sense .5, Pattern .5.
  - **Sequel:** six numbers, one hidden rule, give the seventh. Every rule family that fits must agree on the answer. Skills: Pattern .6, Number sense .4.
- **A sixth skill, Number sense.** Older saves are filled in on load.
- **Tangle is harder:**
  - messier weaves, and lengths shown only early in the week;
  - the category is hidden on the last tangle from Wednesday;
  - a triple knot of three words from Friday;
  - answers are checked only on **Pull**, and a wrong pull costs.
- **Switcheroo:** 16 meaning rules paired daily with spelling rules that split those words evenly.
- **Bluff:** four formats rotating by day (Spot the fake, Lone word, True meaning, Verdict).
- **The look:**
  - bright cool paper with a vivid violet accent;
  - a gradient icon tile for each event, with hues at least 27° apart;
  - a day card whose gradient moves from teal to plum through the week;
  - Bricolage Grotesque for display text.

Days up to 1 January 2027 still build exactly as before, using frozen copies of the old generators (`src/engine/puzzles/v1/`), so every saved result still matches its puzzle.
