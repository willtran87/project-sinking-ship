# Large Leakage Model

A ten-minute push-your-luck game. You are one of eight engineering managers on the S.S. Synergy, an AI-hyped cruise ship that is taking on water. Vibe coding pays now and comes back worse. Real engineering pays less and lasts. Get rich, then resign before she sinks.

**Play it in your browser:** https://willtran87.github.io/project-sinking-ship/

## How to play

Each time the game loads, a short opening is ready to play: four scenes from the S.S. Synergy's archive, from her launch day keynote to the night she starts taking on water. It waits on a calm night at sea with a quiet lullaby (once the browser allows sound, after your first click or key press). Press **▶ Press to board** (or Enter) to watch it, or skip straight to the title screen; replay it any time with **🎬 Intro**.

New to it? Press **Tutorial** on the title screen for a two-minute, hands-on walkthrough at the table size you picked. **🖼 Live Scene** hides the menu so you can watch the ship: click a manager on deck to hear them, and click the sea or press `Esc` to come back.

1. Each turn a leak appears in one of the nine rooms. Everyone secretly votes **Vibe**, **Engineer** or **Resign**.
2. **The majority decides, and only the winning side is paid.** Ties go to Engineer.
   - **Vibe** pays `$100K`. The leak goes back in the deck.
   - **Engineer** pays `$45K`. The leak is gone for good.
   - **Resign** banks everything you have earned this voyage and takes you off the ship.
3. A vibe-coded leak that comes back **bursts**: the room floods, the hull loses a point, and everyone aboard loses 40% of their unbanked pay. Then everyone picks **Stay** or **Resign**.
4. **Three bursts sink the ship.** Anyone still aboard loses all of their pay for that voyage.
5. If the deck runs out, the ship makes port and everyone aboard banks their pay.

A career is five voyages. The richest manager at the end wins.

### Things worth knowing

- **A vibe-coded leak can never be engineered later.** Once the deck holds as many vibe-coded leaks as the hull has points, the ship is certain to sink. The banner under the top bar always tells you how many more she can take.
- **Hazard Pay:** every burst raises all pay by 30% for the rest of the voyage.
- **Later voyages pay more** (up to double on the fifth). From the third, each starts with a vibe-coded leak **inherited** from the last team: its room is tagged INHERITED, and it will come back as a burst, though never among the first two cards. Knowing it is in the deck tends to make the table play safer.
- **The deck is open information:** the top bar shows how many cards are left, how many are vibe-coded leaks, and the chance the next flip is a burst.
- **The standings are always on show:** the crew panel re-sorts into career order at the start of each voyage, a crown marks the leader, and every card shows a live rank. Your own card tells you what resigning right now would bank and where it would leave you (for example, "Resign now → bank $120K, #2 of 8").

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

- **`1` / `V`** Vibe (after a burst, **`1` / `S`** Stay) · **`2` / `E`** Engineer · **`3` / `R`** Resign
- **`Space` / `Enter`** next card, skip the rest of a voyage you have resigned from, continue · **`M`** sound on/off
- Everything is also clickable.

### Accessibility

- Screen readers hear each new card (with what each vote pays and the burst risk), every vote result, each burst, and the end of each voyage and career.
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
docs/
  game-mechanics-research.md   the research behind this design
```

### Balance at a glance

Career win rates for a scripted player, across every seat. The 8-player column is from `tests/support/report.ts`; the 4- and 6-player columns are from `tests/support/crew-report.ts`, with rivals drawn at random. A fair share is one in four, one in six or one in eight.

| How you play | 4 players | 6 players | 8 players |
| --- | --- | --- | --- |
| Always vibe code, never resign | 0% | 0% | 0% |
| Always vibe code, resign at the last moment | — | — | 0 to 1% |
| Always engineer | 2 to 8% | 2 to 6% | 3 to 5% |
| Vote the way Travis does | 29 to 45% | 25 to 37% | 24 to 30% |

Always engineering earns less than a fair share; playing the ship the way Travis does beats a fair share at every table size. Vibe wins about a quarter of all votes, and about one voyage in five ends with the ship going down: Brian and JJ will each, once a voyage, vote Vibe on the leak that dooms her and try to get out before she bursts. A player who always vibe codes drowns in about two voyages in five, and even one who always engineers sinks now and then. A voyage lasts about ten flips and sees two bursts on average. Every computer manager wins some careers. In all-computer careers at eight, Evan wins 24%, Travis 22%, Girish 18%, Michael 12%, Tim 6%, Brian and JJ 5% each, and Justin 4%.

## The earlier tactical game

The previous version (twelve rooms, move points, action points, cards and stations) is kept on the [`classic` branch](https://github.com/willtran87/project-sinking-ship/tree/classic).

## Credits

All art (portraits, character sprites, rooms, the ship, the helicopter, and the title and ending scenes) was generated with Google's Nano Banana image model.

## License

Released under the [MIT License](LICENSE). It covers everything in this repository, the code and the art alike.
