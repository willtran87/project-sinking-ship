# Balance & AI Decision Math Reference

Exact mathematical equations governing economy payouts, deck probabilities, hull slack, computer manager decision-making, and Monte Carlo balance guardrails across [`src/core/rules.ts`](../src/core/rules.ts), [`src/core/rivals.ts`](../src/core/rivals.ts), and [`tests/balance.test.ts`](../tests/balance.test.ts). For the experimental history and tuning trade-offs behind these constants, see [`docs/balance-notes.md`](balance-notes.md).

- [1. Economy, Payouts & Deck Math](#1-economy-payouts--deck-math)
- [2. Ship Survival & Hull Slack Equations](#2-ship-survival--hull-slack-equations)
- [3. Computer Manager Decision Model](#3-computer-manager-decision-model)
- [4. Tuned AI Temperament Matrix](#4-tuned-ai-temperament-matrix)
- [5. Monte Carlo Balance Guardrails](#5-monte-carlo-balance-guardrails)

---

## 1. Economy, Payouts & Deck Math

All monetary quantities in [`src/core/rules.ts`](../src/core/rules.ts) are stored in thousands of dollars (`K`). Turn payouts and burst losses round to the nearest `$5K`:

$$\text{round}_5(x) = 5 \cdot \left\lfloor \frac{x}{5} + 0.5 \right\rfloor$$

### Voyage & Hazard Multipliers

For voyage $v \in \{1, 2, 3, 4, 5\}$ (`voyagePayStep = 0.25`):

$$M_{\text{voy}}(v) = 1 + 0.25(v - 1)$$

scaling from `1.0×` on Voyage 1 to `2.0×` on Voyage 5. Every **Medium** or **Large** burst raises Hazard Pay by `+30%` (`hazardPerBurst = 0.30`), whereas **Small** bursts do not:

$$M_{\text{haz}} = M_{\text{voy}}(v) \cdot \bigl(1 + 0.30 \cdot (B_{\text{total}} - B_{\text{small}})\bigr)$$

### Leak Sizes & Majority Vote Payouts

Each voyage shuffles the 9 rooms and deals hidden leak sizes from `sizeMix = { S: 3, M: 4, L: 2 }`:

| Leak Size $z$ | Count / Voyage | Vibe Pay Mult $\alpha_V(z)$ | Engineer Pay Mult $\alpha_E(z)$ | Burst Hull Damage $d(z)$ |
| :--- | :---: | :---: | :---: | :---: |
| **Small (`S`)** | `3` | `0.5×` | `1.0×` | `0` |
| **Medium (`M`)** | `4` | `1.0×` | `1.0×` | `1` |
| **Large (`L`)** | `2` | `1.5×` | `1.4×` | `2` |

On a fresh leak, active voters choose **Vibe** (`patch`), **Engineer** (`fix`), or **Resign** (`leave`, if the chopper is waiting). Resigning managers bank their unbanked voyage pay `payK` immediately and are excluded from the vote count. Among remaining voters:

- **Majority & Tie Rule:** Engineer wins if $N_{\text{fix}} \ge N_{\text{patch}}$ (ties go to Engineer); Vibe wins if $N_{\text{patch}} > N_{\text{fix}}$. **Only voters on the winning side are paid.**
- **Vibe Payout** (`patchPayK = 100`):
  $$\text{Pay}_{\text{vibe}}(z) = \text{round}_5\!\bigl(100 \cdot \alpha_V(z) \cdot M_{\text{haz}}\bigr)$$
- **Engineer Payout** (`cleanFixPayK = 50` until any leak has been Vibe-coded this voyage, then `fixPayK = 45`):
  $$\text{Pay}_{\text{eng}}(z) = \text{round}_5\!\bigl(B_{\text{fix}} \cdot \alpha_E(z) \cdot M_{\text{haz}}\bigr), \qquad B_{\text{fix}} = \begin{cases} 50 & \text{if clean start} \\ 45 & \text{otherwise} \end{cases}$$
- **Port Bonus** (`portBonusPerFixK = 3`, paid to managers still aboard when the draw pile empties):
  $$\text{Bonus}_{\text{port}}(i) = \text{round}\!\bigl(3 \cdot M_{\text{voy}}(v) \cdot W_{\text{fix}}(i)\bigr)$$
  where $W_{\text{fix}}(i)$ is the number of winning Engineer votes manager $i$ cast during that voyage.

### Burst Penalties, Day-One Debt & Deck Skew

- **Hull & Pay Loss on a Burst:** When a Vibe-coded room is drawn again, it bursts ($H \leftarrow H - d(z)$). If $H \le 0$, the ship sinks and all managers still aboard bank `$0` for the voyage. If $H > 0$, each manager $i$ aboard with unbanked stack $S_i$ loses:
  $$\text{Loss}_i = \text{round}_5(S_i \cdot \ell_i), \qquad \ell_i = \begin{cases} 0.15 & \text{if } z = \text{S} \quad (\text{smallBurstLoss}) \\ 0.41 & \text{if } z \in \{\text{M}, \text{L}\} \text{ and } i \in \text{Authors}(\text{room}) \quad (\text{burstBlameShare}) \\ 0.40 & \text{if } z \in \{\text{M}, \text{L}\} \text{ and } i \notin \text{Authors}(\text{room}) \quad (\text{burstLossShare}) \end{cases}$$
- **Day-One Debt** (`firstVibeGrowsMinCrew = 6`): At 6- and 8-player tables, the first leak Vibe-coded in a voyage pays out at its current size $z$, then grows one size ($\text{S} \to \text{M}$, $\text{M} \to \text{L}$, $\text{L} \to \text{L}$) as it is spliced back into the draw pile $D$ uniformly at random across indices $\{0, \dots, |D|\}$.
- **Small Leaks Come Late** (`smallLateMinCrew = 8`, `smallLateNoise = 3.5`): At 8-player tables, the 9 size tokens are ordered into the shuffled draw pile by ascending sort key:
  $$k_c = \mathbf{1}_{[z_c = \text{S}]} + U(0, 3.5)$$
  shifting Small leaks toward the back of the deck (mean index `5.5` of `0..8` vs. `4.0` unskewed) while keeping sizes hidden until flipped.
- **Inherited Legacy Patches** (`legacyPatches = [0, 0, 1, 1, 1]`, `inheritedSafeCards = 2`): Voyages 3–5 start with 1 pre-patched room chosen uniformly from draw indices $\{2, \dots, 8\}$ so a voyage never opens with a Turn 1–2 burst before anyone votes.

### Exact Next-Flip Deck Probabilities

Given current draw pile $D$, patched room set $P \subseteq D$, and hull-damaging patched subset $P_{>0} = \{r \in P : d(r) > 0\}$:

$$P_{\text{burst}} = \begin{cases} 0 & \text{if } |D| = 0 \\ \dfrac{|P|}{|D|} & \text{if } |D| > 0 \end{cases}, \qquad P_{\text{hull}} = \begin{cases} 0 & \text{if } |D| = 0 \\ \dfrac{|P_{>0}|}{|D|} & \text{if } |D| > 0 \end{cases}$$

Prospective odds if the current leak resolves as `patched` ($\delta = 1$) or `fixed` ($\delta = 0$):

$$P_{\text{burst}}(\delta) = \frac{|P| + \delta}{|D| + \delta}, \qquad P_{\text{hull}}(\delta) = \frac{|P_{>0}| + \delta \cdot \mathbf{1}_{[d_{\text{vibed}} > 0]}}{|D| + \delta}$$

---

## 2. Ship Survival & Hull Slack Equations

Defined in [`src/core/rivals.ts`](../src/core/rivals.ts) using only open table information:

- **Hull Slack (`slackOf`):** Hull points left over if every Vibe-coded leak currently in the draw pile eventually bursts:
  $$\text{Slack} = H - \sum_{r \in D \cap P} d(r)$$
- **Doomed Ship (`isDoomed`):** Since Vibe-coded leaks can only leave the deck by bursting, the ship is guaranteed to sink if the deck is played out whenever:
  $$\text{Slack} \le 0$$
- **Prospective Damage (`damageNow`):** Hull damage $d_{\text{now}}$ the active leak would deal if Vibe-coded (evaluated at its post-growth size if Day-One Debt applies).
- **Immediate Sink Threat (`deckCanSink`):**
  $$\text{deckCanSink} \iff \exists r \in D \cap P : d(r) \ge H$$
- **Weighted Next-Flip Danger (`dangerOf`):**
  $$\text{Danger} = P_{\text{burst}} \cdot \begin{cases} 1.00 & \text{if } \text{deckCanSink} \\ 0.40 & \text{otherwise} \end{cases}$$
- **Core Engineering Rule (`wantsFix`)** for temperament $m$ with threshold $\tau_m = \text{fixSlack}_m$:
  $$\text{wantsFix}(m) \iff (\text{Slack} > 0) \;\land\; \bigl(\text{Slack} - d_{\text{now}} \le \tau_m\bigr)$$
  *(Once $\text{Slack} \le 0$, nothing can save the ship, so `wantsFix` returns `false` and managers take the Vibe cash until they can resign.)*

---

## 3. Computer Manager Decision Model

Computer rivals never observe the human player's secret choice or hidden card order. Each turn runs three stages in [`src/core/rivals.ts`](../src/core/rivals.ts):

### Stage A — Chopper Resignation Inequality (`wouldLeave`)

Resigning is legal (`canResign`) **only** after at least one burst has occurred ($B_{\text{total}} > 0$) and before anyone has taken the voyage's single extraction chopper. When available, manager $i$ (holding unbanked pay $S_i$) evaluates:

1. **Expected Next-Flip Burst Probability:**
   $$p_{\text{next}} = \begin{cases} 0.5 \cdot P_{\text{burst}}(\text{patched}) + 0.5 \cdot P_{\text{burst}}(\text{fixed}) & \text{on a leak card} \\ P_{\text{burst}} & \text{on a burst card} \end{cases}$$
2. **Perceived Loss on Next Burst:**
   $$\text{couldSink} = \text{deckCanSink} \;\lor\; \bigl(\text{card is leak} \land H \le 1\bigr)$$
   $$L_{\text{burst}} = \begin{cases} S_i & \text{if } \text{couldSink} \\ S_i \cdot \beta_i & \text{otherwise} \end{cases}, \qquad \beta_i = \begin{cases} 0.41 & \text{if } \exists r \in D \cap P : i \in \text{Authors}(r) \\ 0.40 & \text{otherwise} \end{cases}$$
   *(Treating $H \le 1$ on a leak card as potentially fatal even when only Small patches remain in $D$ is an intentional calibrated caution; see [`docs/balance-notes.md` §17](balance-notes.md)).*
3. **One-Flip Upside + Foregone Port Bonus:**
   $$U_i = \bigl(\mathbf{1}_{[N_{\text{fresh}} > 0]} \cdot \text{Pay}_{\text{vibe}}(z_{\text{curr}})\bigr) + \text{Bonus}_{\text{port}}(i)$$
   where $N_{\text{fresh}}$ is the number of unpatched cards remaining (including the active card if it is a fresh leak).
   - Edge guards: if $N_{\text{fresh}} = 0 \land \text{Slack} \le 0$, return `true` (leave immediately); if $S_i \le 0$, return `false` (never resign with `$0`).
4. **Last-Call Detection & Nerve Jitter:**
   - Each rival checks whether any *other* manager $o \ne i$ aboard would leave under deterministic baseline nerve (`jitter = 1`):
     $$\text{lastCall}_i = \exists o \in \text{Aboard} \setminus \{i\} : \text{wouldLeave}(o, J=1)$$
   - Because the chopper never returns once boarded, `lastCall` weights staying risk by $W_{\text{last}} = 1.25$ (`LAST_CALL_WEIGHT`).
   - With per-turn uniform nerve jitter $J \sim U(0.8, 1.2)$, manager $i$ resigns iff:
     $$p_{\text{next}} \cdot L_{\text{burst}} \cdot \bigl(1 + 0.25 \cdot \mathbf{1}_{[\text{lastCall}_i]}\bigr) \;>\; \text{nerve}_i \cdot J \cdot U_i$$

### Stage B — Leak Vote Priority Waterfall (`decideRival`)

If manager $i$ does not resign (returning `stay` on a burst card), they evaluate a fresh leak card strictly in this order:

1. **Doom & Dash (`dashes`):** If `dashes > 0`, $S_i > 0$, chopper $\ne \text{gone}$, $\text{Slack} > 0$, $\text{Slack} - d_{\text{now}} \le 0$, and $i$ has not previously voted `patch` on a turn that resolved `fixed` this voyage $\to$ vote **Vibe** with probability `dashes`.
2. **Join Landslides (`joinsLandslides`):** Estimate remaining voters $V_{-i} = \{o \in \text{Aboard} \setminus \{i\} : \neg\text{wouldLeave}(o, J=1)\}$ and baseline Engineer count $F = |\{o \in V_{-i} : \text{wantsFix}(o)\}|$. If Engineer wins even if $i$ votes Vibe ($F \ge |V_{-i}| - F + 1$) $\to$ vote **Engineer** with probability `joinsLandslides`.
3. **Contrarian (`contrarian`):** With probability `contrarian`, vote against the room's lean (`patch` if $2F \ge |V_{-i}|$, else `fix`).
4. **Read the Room (`readsRoom`):** With probability `readsRoom`, check whether adding $i$'s vote makes Engineer win ($F + 1 \ge |V_{-i}| - F$) or Vibe win ($|V_{-i}| - F + 1 > F$). Join the winning side; if $i$ is the tie-breaking swing voter (both sides can win), pick **Engineer** if `wantsFix(i)` is true, otherwise **Vibe**.
5. **Clean-Start Bonus (`cleanFix`):** If `cleanStart` is active $\to$ vote **Engineer** with probability `cleanFix`.
6. **Habitual Engineering (`habitFix`):** Vote **Engineer** with probability `habitFix`.
7. **Slack Threshold + Greed Wobble:** If `wantsFix(i)` is true $\to$ defect to **Vibe** with probability `wobble`, otherwise vote **Engineer**.
8. **Default:** Vote **Vibe** (`patch`).

### Stage C — Social Persuasion Pass (`decideRivals`)

After every AI manager aboard has chosen via `decideRival`:

- For each AI manager $h$ with `hype > 0` whose choice is **Vibe** (`patch`), iterate over every other AI manager $o \ne h$ currently voting **Engineer** (`fix`) and independently flip $o \to \text{patch}$ with probability `hype`.
- The human player is never modified by `hype`.

---

## 4. Tuned AI Temperament Matrix

From `TEMPERAMENTS` in [`src/core/rivals.ts`](../src/core/rivals.ts):

| Manager | Title | `nerve` | `fixSlack` | `habitFix` | `wobble` | `cleanFix` | Special Parameters |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **Justin** | The Reluctant | `0.90` | `1` | `0.05` | `0.00` | `0.85` | — |
| **Brian** | The Hype Man | `1.30` | `0` | `0.04` | `0.60` | — | `hype: 0.20`, `joinsLandslides: 0.75`, `dashes: 1` |
| **Michael** | The Closer | `0.60` | `0` | `0.02` | `0.10` | `0.25` | — |
| **Travis** | The Steady Hand | `0.90` | `0` | `0.05` | `0.08` | `0.25` | — |
| **Tim** | The Captain | `4.00` | `1` | `0.08` | `0.03` | `0.75` | — |
| **Girish** | The Intellectual | `0.50` | `0` | `0.00` | `0.00` | `0.25` | — |
| **JJ** | The Maverick | `1.30` | `0` | `0.00` | `0.00` | — | `contrarian: 0.10`, `dashes: 1` |
| **Evan** | The Brain | `0.53` | `0` | `0.00` | `0.00` | — | `readsRoom: 1.00` |

---

## 5. Monte Carlo Balance Guardrails

Enforced automatically on every `npm test` run in [`tests/balance.test.ts`](../tests/balance.test.ts) (`RUNS = 400` five-voyage careers per seat; fair-share win rate $f = \frac{1}{N_{\text{crew}}}$, i.e., `12.5%` at 8p, `16.7%` at 6p, `25.0%` at 4p):

| Invariant | Mathematical Constraint |
| :--- | :--- |
| **Pure greed loses** | $\max_{\text{seat}} W(\text{alwaysPatch}) < 0.05$ (at 4p, 6p, 8p) and $\max_{\text{seat}} W(\text{patchLastHull}) < 0.15$ (at 8p) |
| **Always engineering is bounded** | $\overline{W}(\text{alwaysFix}) < 1.3 f$ and $\max_{\text{seat}} W(\text{alwaysFix}) < 2.0 f$ (at 4p, 6p, 8p) |
| **Reading the ship is rewarded** | $\min_{\text{seat}} W(\text{likeTravis}) > 0.135$ and $\overline{W}(\text{likeTravis}) > \overline{W}(\text{alwaysFix}) + 0.05$ (at 8p); $\min_{\text{seat}} W(\text{likeTravis}) > 0.8 f$ (at 4p, 6p) |
| **Voyage pacing & danger (8p)** | $7 < \mathbb{E}[\text{turns}] < 13$, $\mathbb{E}[\text{bursts}] > 1.2$, and $\overline{\text{drownedShare}}(\text{alwaysPatch}) > 0.06$ |
| **Table dynamics (all-AI, 8p)** | $\dfrac{\text{Vibe wins}}{\text{leak votes}} > 0.18$ and $0.12 < \dfrac{\text{sunk voyages}}{\text{voyages}} < 0.35$ |
| **Long-shot viability (8p)** | $W(\text{asRival}, m) > 0.02$ for each $m \in \{\text{brian}, \text{michael}, \text{jj}\}$ |
