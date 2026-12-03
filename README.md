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

## Winning

- **Escape:** collect all 3 badges (Hype, Impact, Network; later choppers also need gold seals), reach the Helipad, and Stake a Seat before liftoff. Highest `$TC` on the pad wins the seat. Leaving early is safe but can be out-earned by a rival who escapes later.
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
