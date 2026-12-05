# S.S. Synergy: Last One Down

A ten-minute push-your-luck game. You are one of eight engineering managers on an AI-hyped cruise ship that is taking on water. Vibe coding pays now and comes back worse. Real engineering pays less and lasts. Get rich, then resign before she sinks.

**Play it in your browser:** https://willtran87.github.io/project-sinking-ship/

## How to play

1. Each turn a leak appears in one of the nine rooms. Everyone secretly votes **Vibe Code**, **Engineer** or **Resign**.
2. **The majority decides, and only the winning side is paid.** Ties go to Engineer.
   - **Vibe Code** pays `$100K`. The leak goes back in the deck.
   - **Engineer** pays `$35K`. The leak is gone for good.
   - **Resign** banks everything you have earned this voyage and takes you off the ship.
3. A vibe-coded leak that comes back **bursts**: the room floods, the hull loses a point, and everyone aboard loses 40% of their unbanked pay. Then everyone picks **Stay** or **Resign**.
4. **Three bursts sink the ship.** Anyone still aboard loses all of their pay for that voyage.
5. If the deck runs out, the ship makes port and everyone aboard banks their pay.

A career is five voyages. The richest manager at the end wins.

### Things worth knowing

- **A vibe-coded leak can never be engineered later.** Once the deck holds as many vibe-coded leaks as the hull has points, the ship is certain to sink. The banner under the top bar always tells you how many more she can take.
- **Hazard Pay:** every burst raises all pay by 30% for the rest of the voyage.
- **Later voyages pay more** (up to double on the fifth) and start with leaks the last team already vibe-coded.
- **The deck is open information:** the top bar shows how many cards are left, how many are vibe-coded leaks, and the chance the next flip is a burst.

### The eight managers

You play one; the computer plays the rest. Pick the table size on the title screen: **4 players** (you plus three rivals drawn at random), **6 players** (you plus five), or **8** (everyone). A smaller table is redrawn for every career, and the daily voyage draws the same rivals for everyone who picks the same manager and size. Each rival has a tell:

| Manager | Tell |
| --- | --- |
| **Justin**, the Reluctant | Votes Engineer early, well before the ship is in danger. |
| **Brian**, the Hype Man | Vibe codes and talks others into it, even when it dooms the ship. Engineers only when it can’t lose. |
| **Michael**, the Closer | Engineers only to save his own skin. Resigns at the first burst. |
| **Travis**, the Steady Hand | Vibe codes while it is safe; engineers when one more would doom her. Last to resign. |
| **Tim**, the Captain | Engineers early to keep her afloat and never leaves her. If she sinks, he sinks with her. |
| **Girish**, the Intellectual | Does the maths. Engineers only when one more would doom her; resigns once the odds turn. |
| **JJ**, the Maverick | Now and then votes against the crowd to get things moving. Stays aboard to finish the job. |
| **Evan**, the Brain | Joins whichever side the vote is trending towards. Treats a burst like an outage: resigns early. |

### Controls

- **`1` / `V`** Vibe Code (or Stay after a burst) · **`2` / `E`** Engineer · **`3` / `R`** Resign
- **`Space`** next card, skip the rest of a voyage you have resigned from, continue · **`M`** sound on/off
- Everything is also clickable.

### Seeded voyages

Add `?daily` to the URL for the day's shared seed, or `?seed=1234` to replay a specific career. Your career count, wins and best total are kept in this browser's `localStorage` only.

## Development

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # rules tests and Monte Carlo balance checks
npm run build    # type-check and production build into dist/
```

Print the full balance table (each scripted strategy in each seat, 1,500 careers apiece):

```bash
npx vite-node tests/support/report.ts
```

Print the same summary at 4, 6 and 8 players, with rivals drawn at random:

```bash
npx vite-node tests/support/crew-report.ts
```

### Project layout

```
src/
  core/rules.ts      the whole rule set: deck, votes, bursts, voyages, career (no rendering)
  core/rivals.ts     the computer managers and their temperaments
  content/lines.ts   manager profiles, reactions, first-run coaching text
  ui/app.ts          voyage screen and summaries (plain DOM)
  ui/styles.css      in-game styling
  ui/sound.ts        synthesised in-game sound effects
  ui/title.ts        animated title screen: logo, roster, how-to, start button
  ui/title.css       title screen styling
  ui/TitleSplashAnimator.ts   the live title scene: ship, managers on deck, chopper, speech bubbles
  ui/SoundFX.ts      title ambience and ship horn
  visuals/           parallax sea and sky behind the title scene
public/assets/       portraits, room art, title and ending art
tests/
  rules.test.ts      rule-by-rule tests
  balance.test.ts    Monte Carlo guard rails
  support/sim.ts     scripted players used by the balance tests
  support/report.ts  prints the balance table
  support/crews.ts   win rates at a smaller table, with rivals drawn at random
  support/crew-report.ts  prints them for 4, 6 and 8 players
docs/
  game-mechanics-research.md   the research behind this design
```

### Balance at a glance

Career win rates for a scripted player, across every seat. The 8-player column is from `tests/support/report.ts`; the 4- and 6-player columns are from `tests/support/crew-report.ts`, with rivals drawn at random. A fair share is one in four, one in six or one in eight.

| How you play | 4 players | 6 players | 8 players |
| --- | --- | --- | --- |
| Always vibe code, never resign | 0% | 0% | 0% |
| Always vibe code, resign at the last moment | — | — | 0% |
| Always engineer | 8 to 14% | 3 to 7% | 3 to 7% |
| Vote the way Travis does | 20 to 28% | 18 to 24% | 16 to 21% |

Always engineering earns less than a fair share; playing the ship the way Travis does earns about a fair share at four players and more at six and eight. A player who always vibe codes goes down with the ship in about one voyage in five, and even one who always engineers sinks now and then, because Brian can talk the table into trouble. A voyage lasts about ten flips and sees two bursts on average. Every computer manager wins some careers. In all-computer careers at eight, Evan wins 24%, Girish 18%, Travis 14%, JJ 10%, Justin 9%, Brian and Tim 7% each, and Michael 6%.

## The earlier tactical game

The previous version (twelve rooms, move points, action points, cards and stations) is kept on the [`classic` branch](https://github.com/willtran87/project-sinking-ship/tree/classic).

## Credits

Room art generated with Google's Nano Banana image model.
