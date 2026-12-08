# Balance notes

How the game's numbers were tuned, what was tried, what the numbers showed, and what to keep in mind next time. The README's "Balance at a glance" gives the headline results; this is the working behind them. For the exact payout, probability, slack and AI decision equations themselves, see [balance-and-ai-math.md](balance-and-ai-math.md).

- [How to reproduce](#how-to-reproduce)
- [Method](#method)
- [What the metrics mean](#what-the-metrics-mean)
- [Validated results: old rules against new](#validated-results-old-rules-against-new)
- [The tuning log](#the-tuning-log)
- [Lessons for future tuning](#lessons-for-future-tuning)
- [Open problems](#open-problems)
- [Limits of this evidence](#limits-of-this-evidence)

## How to reproduce

```bash
npx vite-node tests/support/balance-study.ts      # the full study: 3 seed sets, 95% intervals (about 2 minutes)
SETS=1 npx vite-node tests/support/balance-study.ts   # one seed set
npx vite-node tests/support/report.ts             # every scripted strategy in every seat, 8 players
npx vite-node tests/support/crew-report.ts        # the same at 4, 6 and 8 players
npm test                                          # includes the balance guard rails (tests/balance.test.ts)
```

To compare two rule sets on identical seeds, check the older commit out into a separate worktree, copy `tests/support/balance-study.ts` into it, link `node_modules`, and run the same command in both. That is how the old-against-new table below was made (old rules: commit `ea4c7fe`).

## Method

**Monte Carlo careers on the real rules.** Every number comes from simulating full five-voyage careers with the game's own code (`src/core/rules.ts`, `src/core/rivals.ts`); nothing is re-implemented. Seeds are fixed, so every result is exactly reproducible, and variants compared side by side use the same seeds (common random numbers), which cuts noise in A-against-B comparisons.

**Who plays.**

- *Computer managers* play by their temperaments in `src/core/rivals.ts`.
- *Scripted players* (`tests/support/sim.ts`) stand in for a human in one seat:
  - **likeTravis** votes by the Steady Hand's rule (vibe code while it is safe, engineer the leak that would doom her). It is the proxy for "a player who reads the ship".
  - **alwaysFix** and **alwaysPatch** are the one-note strategies: always engineer, always vibe code.
  - A few others (bail early, resign at the last hull, and so on) appear in `report.ts`.
  - A scripted player who wants to resign with no chopper to board votes like Travis instead.
- *Table sizes*: at 8 players everyone sails; at 4 and 6, rivals are drawn at random (a fresh crew every 20 careers in the study).

**What counts as a win.** Richest at the end of the career. A fair share is 1 in 4, 1 in 6 or 1 in 8.

**Uncertainty.** The study reports 95% Wilson intervals on pooled counts, plus each seed set separately so you can see how much a result moves between independent samples. Rough interval half-widths for a 20% rate:

| Sample | ±95% |
| --- | --- |
| 1,200 careers (study: one seat, 3 seed sets) | ±2.3 points |
| 9,600 careers (study: all eight seats pooled) | ±0.8 points |
| 400 careers (one seat, one seed set) | ±4 points |
| 150 careers (the quick sweeps in the tuning log) | ±6.5 points |

**Worst and best seat.** The "worst seat" and "best seat" are the most extreme of eight seats, so they are the noisiest numbers in any table; read them with their intervals.

## What the metrics mean

| Metric | Meaning |
| --- | --- |
| **Vote won by Vibe** | Share of leak votes the Vibe side wins (all-computer careers). |
| **Close** | The vote was decided by one (Vibe and Engineer counts differ by 0 or 1). A rough measure of a contested decision. |
| **Unanimous** | Nobody voted the other way. A rough measure of a non-decision. |
| **Locked** | When the vote opened, vibe coding the leak showing would doom her (or she already was). Before leak sizes this meant "slack ≤ 1"; it now accounts for each leak's hull damage. Earlier "locked" figures in the tuning log used the old definition. |
| **Turns 1–2 / turns 3+** | The opening against the rest of the voyage. |
| **Turn 1: an Engineer vote is paid** | Given how the rivals voted on turn 1, would one more Engineer vote have been on the winning side? Measures how much the opening punishes caution. |
| **Slack** | Hull points left minus the hull damage the vibe-coded leaks still in the deck would do. At 0 or below the ship is certain to sink ("doomed"). |

## Validated results: old rules against new

Three independent seed sets (10,000, 40,000, 70,000); 400 careers per seat per strategy per table size per set; 2,000 all-computer careers and 4,000 voyages per shape per set. Old rules: commit `ea4c7fe`. New rules: one chopper after the first burst, $3K port bonus, 41% blame, clean start ($50K), leak sizes.

**Scripted players** (pooled over every seat [95% CI]; worst and best seat):

| Strategy · table (fair share) | Old rules | New rules |
| --- | --- | --- |
| Like Travis · 4p (25%) | 32.8% [31.9–33.8] · seats 29.8–36.3 | 31.0% [30.1–32.0] · seats 24.8–34.7 |
| Like Travis · 6p (16.7%) | 30.0% [29.1–30.9] · seats 26.3–33.8 | 27.3% [26.4–28.2] · seats 21.8–30.7 |
| Like Travis · 8p (12.5%) | 25.6% [24.8–26.5] · seats 21.9–28.7 | 22.6% [21.8–23.5] · seats 16.8–26.6 |
| Always engineer · 4p | 3.4% [3.1–3.8] · seats 2.3–6.0 | **25.4% [24.5–26.2] · seats 12.0–34.3** |
| Always engineer · 6p | 3.8% [3.4–4.2] · seats 2.6–6.5 | 5.4% [5.0–5.9] · seats 2.6–10.3 |
| Always engineer · 8p | 3.7% [3.3–4.1] · seats 2.1–5.6 | 1.6% [1.3–1.8] · seats 0.3–4.7 |
| Always vibe code · any | 0.0% | 0.0% |

**All-computer careers, 8 players:**

| Measure | Old rules | New rules |
| --- | --- | --- |
| Vote won by Vibe | 25.8% | 48.3% |
| Voyage sinks | 19.1% [18.7–19.6] | 16.4% [16.0–16.8] |
| Flips a voyage | 10.1 | 12.2 |
| Bursts a voyage | 2.2 | 4.1 (most of them small) |
| Career wins | Evan 24.3, Travis 22.6, Girish 20.1, Michael 11.3, Tim 5.5, JJ 5.5, Justin 5.3, Brian 5.3 | Evan 25.8, Travis 22.0, Girish 19.3, Michael 14.5, Brian 10.5, JJ 4.7, Tim 2.2, Justin 0.9 |

**The shape of a voyage** (leak votes; one seat played like Travis):

| Measure | Old · 8p | New · 8p | Old · 4p | New · 4p |
| --- | --- | --- | --- | --- |
| Turns 1–2: Vibe wins | 73.3% | 70.7% | 63.3% | 52.9% |
| Turns 3+: Vibe wins | 6.2% | **38.6%** | 6.1% | **36.6%** |
| Turns 3+: close | 5.7% | **13.3%** | 20.0% | 25.7% |
| Turns 3+: unanimous | 58.8% | **42.1%** | 64.3% | 59.4% |
| Turns 3+: locked | 99.2% | **59.7%** | 84.9% | **51.0%** |
| Turn 1: an Engineer vote is paid | 5.5% | **39.6%** | 43.2% | **75.0%** |

Most figures moved by a point or two between seed sets; the most variable was reading the ship at 4 players under the new rules (32.9%, 31.9%, 28.2%). Every old-against-new change above is far larger than that, so the direction of each change is solid.

**What the validated numbers say.**

- **The goal was met:** the rest of the voyage is no longer locked. Later turns are about six times as likely to go to Vibe, about twice as likely to be close at 8 players, and locked on 60% of turns instead of 99%.
- **The opening is a little more open,** mostly thanks to the clean start: an Engineer vote on turn 1 is paid 40% of the time at 8 players, up from 5.5%. But Vibe still wins most opening votes at 8.
- **Skill still wins, by a smaller margin.** Reading the ship beats a fair share on average at every table size. At 4 players its worst seat is now right at a fair share (24.8%).
- **Always engineering is now about a fair share at 4 players,** above it in some seats (up to 34%), and near zero at 6–8. This is the one place where the new rules let a one-note strategy compete with skill.
- **Tim and Justin, the cautious engineers, rarely win** (2.2% and 0.9%).

### Validated: day-one debt, the first vibe code grows the leak (6 and 8 players)

The same study (three seed sets) with the rule added (tuning log 11). "Before" is the leak-size rules above. "Locked" here counts the leak at the size it would be once vibe coded, so a first vibe code that would grow into a doom counts as locked; the "before" column is unaffected by that, since nothing grew.

| Measure | Before | First vibe grows |
| --- | --- | --- |
| 8p turns 1–2: Vibe wins | 70.7% | **51.8%** [51.1–52.4] |
| 8p turn 1: an Engineer vote is paid | 39.6% | **52.6%** [51.7–53.5] |
| 8p turns 1–2: close | 9.3% | 10.9% |
| 8p turns 3+: Vibe wins | 38.6% | 29.3% [29.0–29.6] |
| 8p turns 3+: close | 13.3% | 11.3% |
| 8p turns 1–2 / 3+: locked | 22.7% / 59.7% | 43.0% / **70.3%** |
| Always engineer · 6p (16.7%) | 5.4% · seats 2.6–10.3 | **19.8%** [19.0–20.6] · seats 12.6–28.5 |
| Always engineer · 8p (12.5%) | 1.6% · seats 0.3–4.7 | **11.0%** [10.4–11.6] · seats 6.3–17.8 |
| Like Travis · 6p / 8p | 27.3% / 22.6% | 27.3% / 25.6% |
| Voyage sinks (all-computer, 8p) | 16.4% | 16.6% |
| Vote won by Vibe (all-computer, 8p) | 48.3% | 37.2% |
| Flips / bursts a voyage | 12.2 / 4.1 | 11.2 / 3.2 |
| Career wins (all-computer, 8p) | Evan 25.8, Travis 22.0, Girish 19.3, Michael 14.5, Brian 10.5, JJ 4.7, Tim 2.2, Justin 0.9 | Travis 23.9, Evan 19.9, Girish 16.4, Brian 10.8, Michael 10.3, Tim 9.0, JJ 7.2, Justin 2.6 |
| Everything at 4 players | — | identical (the rule is off there) |

- **The opening at 6 and 8 is contested now:** Vibe takes about half of the first two votes instead of seven in ten, and an Engineer vote is paid on turn 1 more often than not.
- **Engineering is a real strategy at 6 and 8,** about a fair share on average. At 6 its best seat (28.5%) is well above one; the balance guard now checks the average across seats (under 1.3× a fair share) plus a runaway cap at 2×, instead of every seat under 1.3×.
- **The slower managers win more:** Tim 2.2% → 9.0%, JJ 4.7% → 7.2%, Justin 0.9% → 2.6%; Evan and Girish lose their grip.
- **The cost is the late game at 8:** fewer late Vibe wins (39% → 29%) and more locked turns (60% → 70%). It is still far from the 99% before leak sizes.

### Validated: small leaks come late (8 players)

Current rules against the same rules without the skew (three seed sets). 4 and 6 players are identical to the decimal; the rule is off there.

| Measure (8 players) | Without | With |
| --- | --- | --- |
| Turns 1–2: Vibe wins | 51.8% | 40.0% [39.3–40.6] |
| Turn 1: an Engineer vote is paid | 52.6% | 56.8% |
| Turns 3+: close | 11.3% | 13.3% [13.1–13.6] |
| Turns 3+: locked | 70.3% | 65.8% [65.5–66.2] |
| Turns 3+: Vibe wins | 29.3% | 30.7% |
| Voyage sinks | 16.6% | 15.8% [15.4–16.2] |
| Like Travis | 25.6% · seats 20.3–27.9 | 23.5% · seats 20.6–26.5 |
| Always engineer | 11.0% · seats 6.3–17.8 | 11.0% · seats 5.2–23.3 |
| Career wins | Travis 23.9, Evan 19.9, Girish 16.4, Brian 10.8, Michael 10.3, Tim 9.0, JJ 7.2, Justin 2.6 | Evan 22.1, Travis 21.9, Girish 17.2, Brian 12.0, Michael 10.0, Tim 9.3, JJ 5.2, Justin 2.4 |

## The tuning log

In order. The quick sweeps used one seed set and 150 careers per seat (±6.5 points), so treat their small differences as noise; the validated table above is the reference. Settings that were tried and dropped are no longer in the code; each entry says enough to rebuild it.

### 1. The inherited leak (before this log)

Inherited vibe-coded leaks were never placed among a voyage's first two cards, so no voyage opens with a burst. Opening bursts in voyages 3–5 went from about 11% to 0%.

### 2. "AI wins the first turns": diagnosing the herd

*Observation:* on turn 1 at 8 players the rivals voted Vibe 85% of the time and Vibe won 99%; an Engineer vote was paid 5%. The deck starts almost safe, so five of eight temperaments take the $100K.

*Checked:* the rivals do not cheat. They see only public information (hull, patched leaks in the deck, burst odds) and decide without seeing the player's vote; Evan predicts the player by their manager's temperament.

### 3. Justin and Tim engineer from the start (rejected)

*Tried:* `fixSlack: 2` for both, with and without a chance to take the money.

*Result:* at 8 players turn 1 still went to Vibe 99% of the time (two cautious voters cannot outvote five, and Brian talks Engineer votes round). Their own career wins fell to 3–4%. The version with a chance to take the money raised sinkings to 30%.

*Lesson:* the herd is not one temperament; it is that most temperaments share the same sensible rule.

### 4. Rewarding saving the ship: port bonus, blame, one chopper

Hypotheses: engineering is a pure public good (it costs you and helps everyone), so reward it (a port bonus per Engineer vote that won), make vibers carry their bursts ("blame": the leak's vibe coders lose a bigger share), and stop free bailing out (one chopper a voyage).

- **Big numbers broke the game.** A $20K+ bonus or 60% blame made always engineering the best strategy (40–80% at 8 players).
- **One chopper that could come at any time turned resigning into a race** won by the jumpiest managers (Girish, Evan), and "bail at the first danger" rose to about 19%.
- **The chopper only coming after the first burst was what made it work.** With that, bailing early fell to 9% or below.
- **Seats:** a 1-seat or 2-seat chopper was barely different from one that takes everyone who resigns together; we kept "everyone, one trip".

### 5. Teaching the computer managers the new rules

The step that changed the numbers most. Until the managers know a rule, simulations flatter it.

- **The last-call stampede.** With "the chopper is about to go, so staying is for the rest of the voyage" weighted double, plus "a doomed ship is no place to stay", every manager (even Tim, who never leaves) piled on. The chopper carried 5.4 managers instead of 2.7, the ship was abandoned rather than sunk, and "sinks" dropped from 19% to 9%. That looked like safety but was a measurement artefact. Fixed by keeping a mild last call (staying weighs 1.25×) and dropping the doomed override.
- **Doom and dash** now requires a chopper that has not yet gone (it may still be coming: a burst will bring it).
- **The bonus and blame had to shrink:** with aware managers, $3K and 42% let always engineering reach 21–23%. They went to $1K and 41% (and later, with leak sizes, back to $3K).

### 6. The clean start (kept)

Engineer pays $50K instead of $45K until anyone vibe codes this voyage, and some temperaments take it: Justin 85%, Tim 75%, Travis 25%, Michael 25%, Girish 25% (Girish was 50% at first, which let Evan's room reading take over).

- $55–75K made turn 1 more even but let always engineering reach 42–53% at 4 players.
- Teaching every manager's predictions about the clean start did not change much; the predictions were left as they were.

### 7. The late-game lock: diagnosing it

*Observation:* after turn 2 the ship sat at "one more dooms her" on 94–99% of turns at 8 players, and later votes were mostly unanimous Engineer.

*Cause:* slack only ever goes down. A Vibe win spends a point; a burst removes a leak from the deck and a hull point, so slack is unchanged; nothing gives it back. Each voyage held about two free Vibe votes, spent on turns 1–2 because early Vibe is safest. After that the only Vibe left was the one that dooms her.

### 8. Ideas for choice all voyage

Quick sweeps, one seed set; 8 players unless stated.

| Idea | What happened | Verdict |
| --- | --- | --- |
| **Shared Vibe pot** (a fixed pot split among the Vibe winners) | A fixed pot behaved completely differently at 4 and 8 players. Scaled per head, it was a knife-edge: $45–55K per head broke the herd (turns 1–2 Vibe 38%) but made always engineering win 40–73%; $65K changed almost nothing. It never unlocked the late game. | Dropped |
| **Bursts that sometimes hold** (a returning leak bursts only 3 in 4) | First version counted each leak by its chance; the managers felt safe and sank 94% of the time. With danger judged as before: late Vibe wins 7% → 14%, still locked 91%, and engineering got weaker. | Dropped. A fair version would need managers who gamble at the tight point by temperament. |
| **Engineer wins repair the hull** (every 3rd or 4th) | Late Vibe wins 7% → 17–20%, but the managers spend recovered slack at once, so the ship is tight again; Evan and Girish took over. | Dropped |
| **The chopper returns** (after the next burst, or 2–4 flips later) | It almost never made a second trip (about 1.0 trips a voyage either way); a slight spread of wins to the slower managers. | Dropped |
| **Keeping 30–50% of your pay on a sinking** | No added choice (still 98% locked); 50% handed Evan 44% of careers. | Dropped |
| **Leak sizes** (small, medium, large) | Late Vibe wins 7% → 40%, locked 98% → 59%. First version broke balance (Evan and Girish won three careers in four), because small bursts still cost 40% of pay and raised Hazard Pay, bleeding whoever stayed. | **Kept**, with the fixes below |

**Leak sizes, tuned.** Small bursts were made cheap (15% of pay, no hull, no Hazard Pay) and small Vibe pay halved, which restored balance; Engineer pay went to 1.0× on small and 1.4× on large, and the port bonus to $3K. Letting Justin and Tim vibe code small leaks lifted them to 4–7% of careers but made votes more unanimous again (close votes 14% → 9%), so it was left out.

### 9. Small leaks cost half a hull (rejected)

*Idea:* two small bursts add to one hull point, so no burst is free. Simulated as small = ½ hull, and again with the small burst's pay loss cut from 15% to 5%.

*Result (three seed sets):* the opening did not move (8p turns 1–2 Vibe 70.7% → 69.1%; turn 1 Engineer paid 39.6% either way). The late game locked up again: late Vibe wins 38.6% → 20.4%, locked 59.7% → 83.7%, close votes 13.3% → 8.7%, sinks 16.4% → 19.3%. Always engineering at 4 players rose to 31%. Tim and Justin did win more (9.3%, 3.1%). The 5% pay loss changed nothing measurable.

*Lesson:* hull damage early in a voyage changes nothing (the deck is safe); it only adds up later, where it closes the choice rather than opening it.

### 10. Early-game pay levers (no effect)

*Tried:* clean-start Engineer pay of $65K and $80K; Vibe pay ×0.7 and ×0.5 on each voyage's first two flips.

*Result:* opening votes did not move at all (8p turns 1–2 Vibe 70.7% in every variant). Only the scripted strategies' returns changed: always engineering at 4 players rose to 30–32% with the bigger clean start.

*Lesson:* the computer managers vote on the state of the ship and their temperament, not on pay. Pay levers cannot move how the table votes; a rule has to change the ship's state (or the managers must be taught to weigh pay).

### 11. Day-one debt: the first vibe code grows the leak (kept, at 6 and 8)

*Rule:* the first leak vibe coded each voyage grows a size as it goes back in the deck (small to medium, medium to large); it pays at its old size. The managers judge the leak at its grown size.

*Everywhere:* 8p turns 1–2 Vibe 70.7% → 51.8%, and at 4 players 52.9% → 37.7%; always engineering reached fair shares at 6 and 8 (20%, 11%) but 42% at 4 (seats up to 51%).

*At 6 and 8 only:* 4 players unchanged; the 6- and 8-player gains held (see "Validated: the first vibe code grows the leak"). The 4-player opening was already contested (53% Vibe), so it did not need the rule.

### 12. Vibe code that ages (rejected)

*Idea:* one consistent rule instead of day-one debt: a vibe-coded leak grows a size after it has sat N flips in the deck without bursting. Tried with smalls only (growing to medium) after 2, 3 and 4 flips, and with every leak growing a size every 3 flips; day-one debt off; all table sizes. Then repeated with the managers taught to count the deck's leaks at their grown size.

*Result (three seed sets, 8 players):* sinks rose from 16.6% to 51–74% (52% with smalls after 3 flips and aware managers). Reading the ship fell below a fair share at every table size (like Travis 17 / 13 / 8% at 4 / 6 / 8 players). Evan and Girish, who bail early, took about three careers in four; Tim, Justin and JJ fell to about 1% each. Late turns stayed locked 76–81%.

*Lesson:* a deck is only about ten flips long, so almost every vibe-coded small would grow; and the ship can become doomed between votes, with nobody choosing it. That breaks the read-the-ship skill the game is built on, and teaching the managers only trimmed sinks from 65% to 52%.

### 13. Half-hull smalls with day-one debt (rejected)

*Result (three seed sets):* the opening stayed contested (8p turns 1–2 Vibe 50.3%) and career wins were the flattest yet (Tim 19.3%, Justin 6.0%). But the late game locked hardest of any version (87.4% at 8 players; late Vibe wins 16.8%, close votes 7.9%), and always engineering beat a fair share everywhere: 31 / 29 / 21% at 4 / 6 / 8 players, best seats 39 / 40 / 27%. Both rules add hull pressure; together they make engineering the default again.

### 14. A paid lone vibe that compromises the room (rejected)

*Idea:* when Engineer wins with exactly one Vibe vote, pay that manager anyway (Vibe pay for one size down) and leave the leak vibe coded one size down (large to medium, medium to small). Small leaks either stayed vibe-coded smalls (A) or were fixed properly (B).

*Result (three seed sets):* lone vibes happened 0.86 times a voyage (11% of leak votes). Sinks rose from 16.6% to 37.9% in both versions. Reading the ship fell to 24 / 21 / 17% at 4 / 6 / 8 players, always engineering to 13 / 8 / 3%, and the early bailers took 70% of careers (Evan 26%, Girish 23%, Michael 19%); Brian, Tim and Justin fell to 1–4%. Late votes were no closer (11.6%) and locked more (74%).

*Lesson:* an Engineer win stopped being safe. One dissenter could put the leak straight back in the deck, often enough to doom her: the ship got worse without the table choosing it (lesson 8).

### 15. Levers for the late game (rejected)

| Lever | 8p late: close / locked | What else happened | Verdict |
| --- | --- | --- | --- |
| **Vibe pay +10% per card turned** | 8.7% / 70.3% | Nothing for the late game (the managers vote on the ship, not pay); always engineering fell to 14 / 6 / 2% | Dropped |
| **…plus pay-aware doom and dash** (dashers and quick bailers doom her for a payout worth half their pay) | 9.6% / 71.4% | Sinks 32.8%; like-Travis seats spread 11–38% at 8 | Dropped |
| **4 hull points at 8 players** | 12.7% / 59.3% | The 8-player opening herd returned (Vibe 76% of turns 1–2; turn 1 Engineer paid 34%); always engineering at 8 fell to 0.8% | Dropped |
| **Sizes dealt by deck position, all sizes** (large first, small last) | 14.6–15.5% / 59–61% | Openings full of large leaks (locked 60%); the early bailers took over (Evan 30–36%); Tim, JJ and Justin 1–3% | Dropped for the version below |

### 16. Small leaks come late (kept, at 8)

*Rule:* the voyage's small leaks are dealt toward the back of the deck; large and medium stay mixed. Each card's sort key is 1 for a small leak (0 otherwise) plus a random 0–3.5. On average a small leak sits at deck position 5.5 of 0–8, against 4.0 unskewed. Sizes stay hidden until the flip, so players never see the rule.

*Tuning (three seed sets):*

| Version | 8p late close / locked | 8p opening Vibe | Always engineer 4 / 6 / 8 | Evan / Tim |
| --- | --- | --- | --- | --- |
| Noise 0.8 (strong), every table | 14.6% / 64.5% | 36.0% | **31** / 19 / 9% | 26.8 / 4.0% |
| Noise 1.5, every table, day-one debt off | 17.3% / 54.9% | 55.7% | **31** / 8 / **3**% | **33.7 / 1.8%** |
| Noise 1.5 at 6 and 8 | 14.6% / 64.4% | 36.2% | 25 / 21 / 10% | 25.3 / 5.7% |
| Noise 2.5 at 6 and 8 | 13.7% / 64.9% | 37.5% | 25 / **22** / 11% | 22.5 / 8.5% |
| **Noise 3.5 at 8 only (kept)** | **13.3% / 65.8%** | **40.0%** | **25 / 20 / 11%** | **22.1 / 9.3%** |

At 4 and 6 players the skew pushed always engineering over the balance limit and did little for the late game, so it is on at 8 only. Removing day-one debt opened the late game most but handed careers to the early bailers and broke always engineering at both ends: day-one debt earns its place.

### 17. The managers' resign caution at 1 hull (kept as it is)

*Found in code review:* when deciding whether to resign on a leak card, the managers treat any burst at 1 hull as one that could sink her, even when every vibe-coded leak in the deck is small (and cannot). Judging it by size instead was tried.

*Result (three seed sets):* the managers stayed aboard longer and the balance moved a long way. Always engineering fell to 22.5 / 14 / 5% at 4 / 6 / 8 players, reading the ship rose to 33 / 32.5 / 26%, late close votes at 8 fell from 13.3% to 10.6%, and Tim and Justin fell to 2.6% and 1.3% of careers (Evan 26%, Girish 21%).

*Kept:* the caution is part of the tuned temperaments. The code says so (`wouldLeave` in rivals.ts). Restoring it reproduced the validated numbers exactly.

### 18. Final settings

| Setting | Value |
| --- | --- |
| Hull | 3 points |
| Pay (medium leak) | Vibe $100K, Engineer $45K ($50K on a clean start) |
| Leak sizes per voyage | 3 small, 4 medium, 2 large, each kept secret until its card flips (inherited leaks are known). The computer managers never looked ahead at sizes, so hiding them does not change the figures above; it only takes planning-ahead information away from the player. |
| Small leak | Vibe ×0.5, Engineer ×1.0; burst costs no hull, 15% of pay, no Hazard Pay |
| Day-one debt | At 6 and 8 players, the first leak vibe coded each voyage grows a size (S→M, M→L); it pays at its old size |
| Small leaks come late | At 8 players, small leaks are dealt toward the back of the deck (sort key: 1 if small, plus random 0–3.5) |
| Large leak | Vibe ×1.5, Engineer ×1.4; burst costs 2 hull |
| Burst loss (medium, large) | 40% of unbanked pay; 41% for the leak's vibe coders |
| Hazard Pay | +30% per medium or large burst |
| Port bonus | $3K per Engineer vote that won, times the voyage's pay step |
| Chopper | One trip a voyage, available from the first burst |
| Rivals' last call | Staying weighs 1.25× when others look set to take the chopper |
| Clean-start Engineer chance | Justin 0.85, Tim 0.75, Travis, Michael, Girish 0.25 |

## Lessons for future tuning

1. **Teach the computer managers before trusting a number.** Rules the managers ignore look better than they are. Every rule here moved once they knew it, and some broke.
2. **Watch for measurement artefacts.** "Sinks" fell when ships were abandoned instead; "locked" changed meaning with leak sizes. Check what a metric counts before celebrating it.
3. **Most of what you tune is the shape of the slack.** Slack only goes down, so the Vibe budget is spent as early as it is safe. Mechanics that only change how often you reach the tight point (repairs, holds) do not change what happens there; making each card's risk different (sizes) does.
4. **One-note strategies collapse once there is real choice.** That is healthy, but it also flattens the characters who are one-note (Tim, Justin).
5. **Table size matters.** A rule that is balanced at 8 can be broken at 4 (the shared pot, the clean start's pay, always engineering under leak sizes, the first vibe code growing the leak). Check 4, 6 and 8 every time.
6. **Small samples mislead at the edges.** Use the study (three seed sets, intervals) before deciding on differences of a few points, especially worst and best seats.
7. **The managers vote on the ship, not on pay.** Pay changes alter what the scripted strategies earn but not how the table votes; to change the votes, change the ship's state.
8. **Do not let the ship change between votes.** Rules that move the danger without anyone choosing it (vibe code that ages) make reading the ship pointless, and reward whoever bails first.

## Open problems

- **Always engineering** is about a fair share at every table size on average, but above it in some seats: up to 34% at 4 players and 28.5% at 6. Candidates: a lower clean-start or small-leak Engineer pay, or a smaller port bonus at small tables.
- **The late game at 8 players** is still mostly decided: locked 66% of the time, late close votes 13%. Every lever tried (tuning log 9–16) traded balance for a few points; slack that only goes down is the root cause.
- **Seat position matters a lot:** always engineering ranges 12–34% by seat at 4 players and 5–23% at 8; reading the ship 25–35% at 4. Unexplained, and possibly a fixable fault rather than a balance trade-off.
- **Justin and JJ rarely win** (2.4%, 5.2%); Tim is at 9.3%.
- **Untested ideas worth trying:** secret voyage objectives (diverse private incentives against the herd), bursts that sometimes hold *with* temperament-based gambling at the tight point, a foggy deck (approximate rather than exact counts), and managers who weigh pay as well as the ship.

## Limits of this evidence

- **Simulated players are not people.** "Reading the ship" is one fixed rule. Real players adapt, bluff and learn the managers; nothing here has been playtested.
- **One study, three seed sets.** The intervals cover sampling noise, not modelling choices (the strategies, the temperaments, the definitions above).
- **The quick sweeps in the tuning log** were single-seed and small; only the validated table has intervals.
