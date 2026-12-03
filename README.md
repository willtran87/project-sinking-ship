# S.S. Synergy: Last One Down

A turn-based tactical corporate satire where you play as **Justin, Brian, Michael, or Travis**, four engineering managers on an AI-hyped cruise ship that is taking on water. Out-position the other three across a 12-compartment ship, stack Total Compensation (`$TC`), and either win the bidding for a helicopter seat or stay behind and save the ship.

**Play it in your browser:** https://willtran87.github.io/project-sinking-ship/

## Playable Engineering Managers

- **Justin (home: `AI Lounge`):** starts with `+$80K` on his offer; every Fix play pays `+$75K` extra.
- **Brian (home: `Promenade`):** starts with the Hype badge; Hype and Network plays pay `+$60K` extra.
- **Michael (home: `Platform`):** Sabotage plays pay `+$95K` extra, and fixing a rival's room pays `+$70K` extra.
- **Travis (home: `Infra Engine`):** starts with the Impact badge; his fixes drain 1 extra water and pay `+$70K` extra.

## Quick Start

```bash
npm install
npm run dev
```

Run the unit tests and the headless Monte Carlo balance tests:

```bash
npm test
```

## The Ship: 12 Compartments (3 columns × 4 decks)

| Deck | West | Center | East |
| --- | --- | --- | --- |
| 4 | Recruiter Lounge | Bridge | Helipad |
| 3 | Promenade | AI Lounge | Comms Room |
| 2 | Server Room | Galley | Platform |
| 1 | Infra Engine | Bilge Pump | Cargo Hold |

- **West ladder** runs through all 4 decks. Reliable, but far from the Helipad.
- **Center ladder** joins Decks 1 to 3 only. The Bridge is reached through a door.
- **East ladder** joins Deck 2 up to the Helipad and does not reach the Cargo Hold.
- Deck 4 never floods. The 9 rooms below it take leaks and water; the sea also rises from Deck 1 upward every round.

## Turns

A **round** is one turn for each manager, then a **Ship Phase**.

- **Initiative:** lowest `$TC` acts first, ties rotate through the seats each round, and Round 1 is seat order (you open). The Bridge's Captain's Log and the Calendar Hijack card put you first next round.
- **One manager acts at a time.** Rivals announce their next move (`NEXT: …`) and then play it out on their own turn, so you can take their target before they get there.
- **Ship Phase:** the chopper resolves, leaks tick, water spills down through ladder hatches, and the sea rises.

### Your two budgets (refresh every turn)

- **Move Points (4 🥾):** door `1`, ladder up `2`, ladder down `1`, `+1` / `+2` to wade into a room at 2 / 3 water. A submerged room (4 water) can be entered (`+3`) but not walked through. Unused MP is lost.
- **Action Points (2 ⚡):** cards (always their printed cost), Station Actions, and the three leak choices.
- **Hustle:** spend `1 ⚡` for `+2 🥾`, as often as you have AP.
- Moves can be undone until you take an action or reveal hidden information (a crate, a forecast).

### Things to do with an action

- **Station Action (1 ⚡, built into each room).** Most can be used once per round by whoever gets there first:
  Recruiter Call (Network badge), Captain's Log (see hidden leaks, act first next round), Stake Seat (bid for the chopper), Stage Demo (safe Hype), AI Demo (big Hype, plants a hidden defect), Git Blame / Reassign (push a leak into a rival's room), Remote Hotfix (drain a Deck 2 room), Double Shot (`+3 🥾`), Harden (Patched → Reinforced), Deep Fix (gold Impact), Run Pump (drain all of Deck 1). The Cargo Hold receives a loot crate every 2 rounds: walk in to take it.
- **Leak choices (on site):** Fix it Right, AI Patch, or Git Blame.
- **Cards** print a range: `ON-SITE` (stand in the room), `REACH 1` (your room or one next door), `REMOTE` (anywhere). If you are out of range but have the MP, playing the card walks you there first.

### Greed vs. the hull

- **Hazard Pay:** every payout grows by 15% per flood stage (0 to 4), for everyone. The lower the ship sits, the more each action is worth, and the closer you are to losing all of it.
- **Sprint Goal:** each round has one public bonus (fix a named leak, or use a named station). The first manager to do it takes the money.
- **Cross-Functional combo:** the second *different* kind of action in a turn (fix, hype, network, sabotage, ops) pays `+$75K`; a third pays `+$150K`.
- **Card keywords:** Fix cards pay **Dry Run** `+$50K` for leaving a wet room completely dry; Hype cards pay **Viral** `+$45K` per rival standing in the room; Network and Sabotage cards pay **Leverage** `+$60K` while you are not the `$TC` leader.
- **Flood track and bank preview:** the HUD shows water aboard against the sink line, and what boarding the current chopper would bank versus staying.
- **Build perks:** *Matrix-Org Lanyard* doubles combo bonuses; *Waterproof Offer Letter* counts your Hazard Pay one flood stage higher.
- **Elite rival:** from the fourth ship on, one rival gets `+1 🥾` per turn and a better earn rate.

### Seeded voyages and local stats

- Add `?daily` to the URL for the day's shared seed, or `?seed=1234` to replay a specific voyage.
- Each finished voyage is logged to this browser's `localStorage` only (nothing is sent anywhere). Run `ssTelemetry()` in the browser console for pick counts and win rates per card, station and leak choice.

## Winning

- **Escape:** collect all 3 badges (Hype, Impact, Network; later choppers also need gold seals), reach the Helipad, and Stake a Seat before liftoff. Highest `$TC` on the pad wins the seat. A seat is always a win. If nobody who escapes after you out-earns you, you also collect the **Top Earner** bonus (+25%).
- **Career quotas:** cumulative `$TC` gates at the end of Quarters 2 and 4 are set so that safe early exits alone will not clear them. Sooner or later you have to stay aboard longer than is comfortable.
- **Save the ship:** from Round 6, hold 7 of 9 rooms Reinforced (at least 4 of them your own work) with every room at 1 water or less.
- The ship sinks when 5 rooms are submerged or the hull takes on too much water overall.

## Controls

- **Click a room:** walk there, use its station, pick a leak choice, or play a card on it. Reachable rooms are tinted and show their boot cost.
- **`[1]` `[2]` `[3]`** select a hand card · **`[H]`** Hustle · **`[Space]`** End Turn (press twice if you still have AP) · **`[Z]`** Undo move · **`[R]`** Reset moves
- **`[Tab]`** cycle reachable rooms, **`[Enter]`** confirm the highlighted room · **`[Esc]`** cancel
- On the hovered room: **`[W]`** walk · **`[S]`** Station Action · **`[F]`** Fix it Right · **`[A]`** AI Patch · **`[G]`** Git Blame
- **`[Q]`** gadget · **`[E]`** loot · **`[P]`** pin a card · **`[V]`** cycle speed (1× / 2× / 4×)
- While rivals are acting, **`[Space]`** or the **Skip** button jumps to your next turn.

## Project Layout

```
src/
  core/        Game rules, no rendering
    ShipLayout.ts       12 rooms, door/ladder graph, MP/AP constants
    GameSimulation.ts   state, pathfinding, cards, stations, turn engine, ship phase
    RivalAI.ts          rival planning and step-by-step turn execution
    CareerManager.ts    multi-ship career, loadouts, perks, quotas
    types.ts            shared types and animation events
  content/     satire.ts: characters, cards (with ranges), kits, perks, ships
  scenes/      ShipPlayScene.ts: Phaser scene (ship rendering, overlays, playback, input)
  visuals/     room interiors, water, ocean and title backdrops
  ui/          DOM HUD, title screen, end screen, pixel icons
    HudContracts.ts     the payloads and hooks shared by the scene and the HUD
public/assets/ images served by the game
tests/         tactical.test.ts (rules), career.test.ts (career and win paths),
               balance.test.ts (Monte Carlo), support/voyageBot.ts (scripted player bots)
```

Other scripts: `npm run build` (type-check and production build into `dist/`) and `npm run preview` (serve that build).
