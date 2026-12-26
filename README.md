# Large Leakage Model

A ten-minute push-your-luck game. You are one of eight engineering managers on the S.S. Synergy, an AI-hyped cruise ship that is taking on water. Vibe coding pays now and comes back worse. Real engineering pays less and lasts. Get rich, then resign before she sinks.

**Play it in your browser:** https://willtran87.github.io/project-sinking-ship/

![Large Leakage Model title screen showing the S.S. Synergy listing at sea with eight managers on deck and a helicopter overhead](docs/screenshots/title.jpg)

| Mid-Voyage Vote | Leak Burst & Chopper |
| :---: | :---: |
| ![Large Leakage Model voyage screen with a medium leak in the Product Container and Vibe vs. Engineer voting](docs/screenshots/voyage.jpg) | ![Large Leakage Model burst screen with the AI Lounge flooded, ship doomed, and chopper waiting on deck for Stay or Resign](docs/screenshots/burst.jpg) |
| *Secret vote: Vibe code for quick cash or Engineer it for good* | *A vibe-coded leak bursts, flooding the room as the one-trip chopper lands* |

## How to play

Each time the game loads, a short opening is ready to play: four scenes from the S.S. Synergy's archive, from her launch day keynote to the night she starts taking on water. It waits on a calm night at sea with a quiet lullaby (once the browser allows sound, after your first click or key press). Press **▶ Press to board** (or Enter) to watch it, or skip straight to the title screen; replay it any time with **🎬 Intro**.

New to it? Press **Tutorial** on the title screen for a two-minute, hands-on walkthrough at the table size you picked. **🖼 Live Scene** hides the menu so you can watch the ship: click a manager on deck to hear them, and click the sea or press `Esc` to come back.

1. Each turn a leak appears in one of the nine rooms. Everyone secretly votes **Vibe** or **Engineer** (or **Resign**, once the chopper has come).
2. **The majority decides, and only the winning side is paid.** Ties go to Engineer.
   - **Vibe** pays `$100K` for a medium leak. The leak goes back in the deck.
   - **Engineer** pays `$45K` for a medium leak. The leak is gone for good. On a **clean start** (until anyone has vibe coded this voyage) it pays `$50K`.
   - **Leaks come in three sizes**, dealt at random each voyage (3 small, 4 medium, 2 large; at 8 players the small ones tend to turn up late in the deck) and kept secret until the room's card flips; then its S, M or L chip appears on the room:

     | Size | Vibe pays | Engineer pays | If its vibe code bursts |
     | --- | --- | --- | --- |
     | Small | half | the same | no hull lost; everyone aboard loses 15% of their pay; no Hazard Pay |
     | Medium | `$100K` | `$45K` | 1 hull point |
     | Large | 1.5× | 1.4× | 2 hull points |
   - **Day-one debt (6 and 8 players).** The first leak vibe coded each voyage grows a size as it goes back in the deck (small to medium, medium to large; large stays large). It pays at the size it was, but it will burst at the bigger size. The prompt and the Vibe button say so when it applies, and the grown leak's chip carries a small arrow. (At 4 players the opening is already close, so the rule is off.)
   - **Resign** banks everything you have earned this voyage and flies you off the ship.
3. A vibe-coded leak that comes back **bursts**: the room floods, the hull loses points by the leak's size, and everyone aboard loses 40% of their unbanked pay. **Your patch, your outage:** whoever vibe coded that leak loses 41%. Then everyone picks **Stay** or **Resign**.
4. **One chopper a voyage.** It lands with the first burst; nobody can resign before then. It makes one trip: everyone who resigns on the same vote leaves together, and then it is gone. Whoever is still aboard stays to the end.
5. **When the hull's three points are gone, the ship sinks.** Anyone still aboard loses all of their pay for that voyage.
6. If the deck runs out, the ship makes port and everyone aboard banks their pay, plus a **port bonus** of `$3K` (times the voyage's pay step) for each of their Engineer votes that won.

A career is five voyages. The richest manager at the end wins.

### Things worth knowing

- **A vibe-coded leak can never be engineered later.** Once the vibe-coded leaks in the deck would take as much hull as she has left, the ship is certain to sink. The hull shows this directly: points already owed to vibe-coded medium and large leaks in the deck are striped in that leak's colour (amber medium, red large), so the green points left are what vibe code can still spend; hovering Vibe previews the points it would claim. The banner under the top bar always tells you how much more she can take. A small leak's burst costs pay, not hull, so small leaks stay worth a gamble all voyage, except as a voyage's first vibe code at 6 or 8 players, when day-one debt grows the leak to medium.
- **Hazard Pay:** every medium or large burst raises all pay by 30% for the rest of the voyage.
- **Later voyages pay more** (up to double on the fifth). From the third, each starts with a vibe-coded leak **inherited** from the last team: its room is tagged INHERITED, and it will come back as a burst, though never among the first two cards. Knowing it is in the deck tends to make the table play safer.
- **The chopper:** the top bar shows whether it is **NOT YET** here, **WAITING** on the pad, or **GONE**. When the ship is doomed and the chopper is waiting, everyone wants to be on it; once it has gone, a doomed ship takes everyone left down with her.
- **The deck is open information:** the top bar shows how many cards are left and which are vibe-coded leaks, coloured by size (red large, amber medium, green small) with the hull they would take between them. **NEXT FLIP** gives the chance the next card is a burst and, separately, the chance it costs hull: the red part of the gauge is a medium or large burst, the striped part a small one that only costs pay.
- **The standings are always on show:** the crew panel re-sorts into career order at the start of each voyage, a crown marks the leader, and every card shows a live rank. Your own card tells you what resigning right now would bank and where it would leave you (for example, "Resign now → bank $120K, #2 of 8"), or that there is no chopper to resign on.

### The eight managers

You play one; the computer plays the rest. Pick the table size on the title screen: **4 players** (you plus three rivals drawn at random), **6 players** (you plus five), or **8** (everyone). A smaller table is redrawn for every career. Each rival has a tell:

| Manager | Tell |
| --- | --- |
| **Justin**, the Reluctant | Votes Engineer early, well before the ship is in danger. |
| **Brian**, the Hype Man | Vibe codes and talks others into it, even when it dooms the ship. Engineers only when it can’t lose. |
| **Michael**, the Closer | Engineers only to save his own skin. Resigns at the first burst. |
| **Travis**, the Steady Hand | Vibe codes while it is safe; engineers when one more would doom her. Last to resign. |
| **Tim**, the Captain | Engineers early to keep her afloat and never leaves her. If she sinks, he sinks with her. |
| **Girish**, the Intellectual | Does the maths. Engineers only when one more would doom her; resigns once the odds turn. |
| **JJ**, the Maverick | Now and then votes against the crowd, even to doom her for the payout. Stays to finish the job. |
| **Evan**, the Brain | Joins whichever side the vote is trending towards. Treats a burst like an outage: resigns early. |

### Controls

- **`1` / `V`** Vibe (after a burst, **`1` / `S`** Stay) · **`2` / `E`** Engineer · **`3` / `R`** Resign (only while the chopper is waiting)
- **`Space` / `Enter`** next card, skip the rest of a voyage you have resigned from, continue · **`M`** sound on/off
- Everything is also clickable.

### Accessibility

- Screen readers hear each new card (its size, the hull it would cost if it burst, what each vote pays and the burst risk), every vote result, each burst (and whether the chopper is waiting), and the end of each voyage and career.
- Keyboard focus stays on the vote buttons when the screen redraws, so you can play without a mouse.
- Animations are switched off when your system is set to reduce motion.

### Replaying a career

Add `?seed=1234` to the URL to replay a specific career exactly. Your career count, wins and best total are kept in this browser's `localStorage` only. Add `?intro=0` to go straight to the title screen without the opening.

## Development

Use Node 24, the version the deploy builds with.

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # rules tests and Monte Carlo balance checks
npm run build    # type-check and production build into dist/
npm run preview  # serve the production build locally
```

Every push to `main` runs the tests, builds the site and publishes it to GitHub Pages (`.github/workflows/deploy.yml`).

Print the full balance table (each scripted strategy in each seat, 1,500 careers apiece):

```bash
npx vite-node tests/support/report.ts
```

Print the same summary at 4, 6 and 8 players, with rivals drawn at random:

```bash
npx vite-node tests/support/crew-report.ts
```

Run the full balance study (three seed sets with 95% intervals, all-computer careers, and how contested each turn of a voyage is), as reported in [docs/balance-notes.md](docs/balance-notes.md):

```bash
npx vite-node tests/support/balance-study.ts
```

### Project layout

```
src/
  core/rules.ts      the whole rule set: deck, votes, bursts, voyages, career (no rendering)
  core/rivals.ts     the computer managers and their temperaments
  content/lines.ts   manager profiles, reactions, first-run coaching text
  ui/app.ts          voyage screen, crew panel and summaries (plain DOM)
  ui/styles.css      in-game styling
  ui/assets.ts       room art addresses
  ui/sound.ts        synthesised in-game sound effects
  ui/music.ts        the opening's waiting lullaby, and title, voyage, victory and defeat music
  ui/wipe.ts         the wave transition between screens
  ui/seaBackdrop.ts  the stormy sea behind the voyage screen and tutorial: rain, lightning, the ship
                     riding the swell, the sea over her rooms after a breach, and hull splashes
  ui/endScene.ts     the career-end scene behind the podium
  ui/coldOpen.ts     the opening on every load: the Press to board screen, then four scenes and the
                     camera craning down to the deck
  ui/coldOpen.css    opening sequence styling
  ui/title.ts        title screen: logo, roster, table size, start and tutorial buttons, ship feed, Live Scene
  ui/title.css       title screen styling
  ui/TitleSplashAnimator.ts   the live title scene: ship, managers on deck, chopper, speech bubbles, splashes
  ui/SoundFX.ts      title ambience and ship horn
  ui/tutorial.ts     the hands-on tutorial
  ui/tutorial.css    tutorial styling
  visuals/           parallax sea and sky, water textures, the hull pour effect, the pixel
                     splashes shared by the title and the voyage screen (PixelSplash.ts), and the
                     voyage screen's rain and lightning (Storm.ts)
public/assets/       portraits, room art, title, opening and ending art
tests/
  rules.test.ts      rule-by-rule tests
  balance.test.ts    Monte Carlo guard rails
  support/sim.ts     scripted players used by the balance tests
  support/report.ts  prints the balance table
  support/crews.ts   win rates at a smaller table, with rivals drawn at random
  support/crew-report.ts  prints them for 4, 6 and 8 players
  support/balance-study.ts  the full balance study: seed sets, intervals, the shape of a voyage
docs/
  game-mechanics-research.md   the research behind this design
  balance-and-ai-math.md       exact equations for payouts, deck odds, AI rival decisions, and balance guardrails
  balance-notes.md             how the numbers were tuned: method, experiments, findings, lessons
```

### Balance at a glance

Career win rates for a scripted player: the average over every seat, then the worst and best seat. From `tests/support/balance-study.ts` (three independent seed sets, 9,600 careers per row); the exact payout, probability and AI decision equations are in [docs/balance-and-ai-math.md](docs/balance-and-ai-math.md), and the method, 95% intervals, comparison with the old rules and tuning history are in [docs/balance-notes.md](docs/balance-notes.md). A fair share is one in four, one in six or one in eight.

| How you play | 4 players | 6 players | 8 players |
| --- | --- | --- | --- |
| Always vibe code, never resign | 0% | 0% | 0% |
| Always engineer | 25% (seats 12 to 34%) | 20% (13 to 29%) | 11% (5 to 23%) |
| Vote the way Travis does | 31% (seats 25 to 35%) | 27% (23 to 31%) | 24% (21 to 27%) |

Playing the ship the way Travis does (vibe coding while it is safe, engineering the leaks that would doom her) beats a fair share at every table size. Always vibe coding drowns. Always engineering earns about a fair share: at four players because small tables vote closer, and at six and eight because of day-one debt (the first vibe code of a voyage grows the leak), which makes opening with Vibe a real risk. Leak sizes keep the choice alive all voyage: a small leak is often worth a gamble and a large one is a real risk, and at eight players small leaks are dealt toward the back of the deck, so late votes are more often a gamble on pay than a vote on doom. Later turns at eight are locked at "this one dooms her" 66% of the time (against 99% before leak sizes), Vibe takes 40% of the first two votes, and roughly one voyage in six ends with the ship going down. A voyage lasts about eleven flips and sees about three bursts, most of them small. Brian and JJ will each, once a voyage, vote Vibe on the leak that dooms her and try to get out on the chopper before she bursts; with only one chopper, which comes after the first burst, bailing out early is no escape hatch. In all-computer careers at eight, Evan wins 22%, Travis 22%, Girish 17%, Brian 12%, Michael 10%, Tim 9%, JJ 5%, and Justin 2%.

The clean start, the port bonus and the blame are small on purpose: once the computer managers play around them, anything bigger made always engineering the best strategy.

## The earlier tactical game

The previous version (twelve rooms, move points, action points, cards and stations) is kept on the [`classic` branch](https://github.com/willtran87/project-sinking-ship/tree/classic).

## Credits

All art (portraits, character sprites, rooms, the ship, the helicopter, and the title and ending scenes) was generated with Google's Nano Banana image model.

## License

Released under the [MIT License](LICENSE). It covers everything in this repository, the code and the art alike.
