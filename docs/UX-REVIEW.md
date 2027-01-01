# Lexathlon UX review and 2027 refresh

January 2027. This review followed feedback from a regular player:

- Tangle was too easy.
- Switcheroo needed more variety in its categories.
- Bluff would get boring.
- The look should be brighter and sleeker, and fit the content better.

I reviewed the whole app screen by screen, at 390 × 844 in light and dark themes, from a full scripted playthrough (`npm run screens`). I also looked at the player's own saved results. This document lists what I found and what changed.

## 1. What the player's data said

- **Tangle scored 1,000 on almost every day played.** The weave used a short, gentle pattern, the category was always shown, and letter counts were shown every day. Because each letter was checked as soon as it was tapped, the game told you a wrong word the moment you tried it, so brute force worked.
- **Switcheroo used the same 8 meaning rules** (living / not living, bigger / smaller than a breadbox…). After a week the rules felt learned rather than read.
- **Bluff was always one format**: three words, one fake. Each day played the same way.

## 2. Findings: the look

| # | Finding | Severity |
|---|---|---|
| V1 | The palette was near-monochrome: grey-green paper, dark ink, one muted viridian. It looked sober and editorial. It suited a newspaper more than a morning game. | High |
| V2 | The serif display face (Fraunces) and italic quips felt literary. Scores set in a thin serif looked quiet when they should feel like a result. | Medium |
| V3 | Each event had its own colour, but it only showed as pale tints, so the seven events looked alike in a list. | High |
| V4 | The day card was a flat, heavy green that darkened to near-black through the week. Thursday to Sunday looked identical at a glance. | Medium |
| V5 | Medals were discs marked with "G", "S" or "B", so you had to read them. | Low |
| V6 | Primary buttons were black slabs: they stood out but felt severe. | Medium |
| V7 | The tab bar's active state was a 2 px line, easy to miss. | Low |
| V8 | Tangle tiles shrank to about 30 px and 10-letter weaves wrapped badly on phones. | Medium |
| V9 | The "Start" button pinned to the bottom covered the last rows of the day list. | Low (kept, with a fade) |

## 3. Findings: the games

| # | Finding | Change |
|---|---|---|
| G1 | Tangle is too easy (see §1). | New generator from 2 January 2027: messier weaves, words longer as the week goes on, and letter counts only shown early in the week. From Wednesday the third tangle's category is hidden. From Friday it becomes a **triple knot** of three words. Answers are checked only when you press **Pull thread**, and a wrong pull costs points. |
| G2 | Switcheroo repeats itself. | 14 new hand-checked meaning rules (hot or cold, loud or quiet, fast or slow, land or sea, day or night, sweet or savoury, wet or dry, old or new, soft or hard, things to wear or sit on…). They are paired with spelling rules drawn from a larger set (word length, contains a given letter, ends in a vowel, first or second half of the alphabet, even or odd length). A spelling rule is only used if it splits that day's words evenly. Over a year the pairings repeat at most every 16 days, with a median gap of 80 days. |
| G3 | Bluff will get stale. | **Four formats** that rotate day by day: *Spot the fake* (the original), *Lone word* (two fakes, one real word), *True meaning* (a rare word with three definitions, pick the real one) and *Verdict* (one word at a time, real or fake, against the clock). Over a year each format runs 91–92 days. |
| G4 | There were no number puzzles. | A **numbers event** joins the card every day, rotating so it never repeats on consecutive days: **Tally** (keep a running total as steps flash past), **Ledger** (each letter has a value, clue words give totals, work out the last word's total) and **Sequel** (find the rule and give the next number). They add a sixth skill, *Number sense*, so the radar chart is now a hexagon. |
| G5 | Fast keyboard entry lost digits. The scripted playthrough caught it. | The number pad tracks what was typed, not the last render, and key listeners attach as a component mounts. A submitting Enter no longer also skips the reveal. |

### Why the change starts on 2 January 2027

Puzzles are a pure function of the date. To keep every saved result and archive review correct, the new generators start on **2 January 2027**. Every day up to 1 January 2027 still builds exactly as before: a test compares the hash of all 366 days against fixtures recorded before the changes. The old Tangle, Switcheroo and Bluff generators are kept as frozen copies for those days.

## 4. The refresh

**Direction: bright, crisp and playful-precise.** The content is quick, colourful word and number play, so the chrome should feel like a modern game.

- **Colour.** Cool white paper (`#f4f5fb`) and pure white cards. The accent is a vivid violet (`#5a3ff0 → #8b3ff0` gradient) used for primary actions, the active tab and progress. The dark theme is deep navy (`#0b0d1c`) rather than charcoal.
- **Event identity.** Every event has an icon on a solid gradient tile. The 11 event hues are now at least 27° apart, so the seven on a card are easy to tell apart. Game screens carry a soft wash of the event's colour behind the top bar, and each rules card fades in from the event colour.
- **The day card.** A vivid gradient whose hue moves through the week (teal Monday → blue → indigo → violet → magenta → coral Saturday → deep plum Sunday), with difficulty shown by the gradient getting deeper. White text clears 4.5:1 on every gradient stop.
- **Type.** Bricolage Grotesque, a variable grotesk with some character, is used for display text, scores, tiles and the number pad. Inter stays for body text. Quips are no longer italic.
- **Shape and depth.** Buttons are pill-shaped and tiles have a 2–3 px bottom edge, so tapping feels tactile. The day's events sit on separate cards rather than one grouped list, with the next event outlined in its own colour.
- **Medals.** Brighter gold, silver and bronze, marked with a star instead of a letter.
- **Tab bar.** The active tab sits in a pill, Material-style.

## 5. Accessibility is unchanged

- Good and bad stay blue and orange (safe for colour-blind players), always paired with an icon and a word.
- Event text colours are still OKLCH at one lightness, at least 4.5:1 on the surface.
- The high-contrast palette, three text sizes, reduced motion and forced colours still work.
- `npm run qa` runs axe-core on every screen and mid-game state, including all three numbers events and both editions.

## 6. Not done, and why

- **An animated weekly recap.** It would be nice to have, but it would be a new screen, and the player's ask was about the daily loop.
- **Sound design for the number games.** They reuse the existing tap and good/bad cues.
- **Per-event illustrations.** The gradient tiles carry enough identity, and illustrations would make the app heavier to download.
