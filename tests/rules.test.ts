import { describe, expect, it } from 'vitest';
import {
  Career,
  MANAGER_IDS,
  ROOMS,
  SeededRng,
  TUNING,
  Voyage,
  pickCrew,
  type Choice,
  type ManagerId,
} from '../src/core/rules';
import { decideRivals, isDoomed, slackOf } from '../src/core/rivals';
import { CHATTER, LINES, PROFILES, isNeutral, pickChatter, pickLine } from '../src/content/lines';

const all = (c: Choice): Partial<Record<ManagerId, Choice>> => Object.fromEntries(MANAGER_IDS.map((id) => [id, c]));

const round5 = (k: number) => Math.round(k / 5) * 5;
/** What each vote on the leak now showing pays before any burst on voyage 1: [Vibe, Engineer]. */
const paysFor = (v: Voyage, clean: boolean): [number, number] => {
  const [vx, fx] = TUNING.sizeEffects[v.sizes[v.current!.roomId]];
  return [round5(TUNING.patchPayK * vx), round5((clean ? TUNING.cleanFixPayK : TUNING.fixPayK) * fx)];
};

/** Play fresh leaks with `choice` (staying through bursts) until `done` says stop or the voyage ends. */
function playUntil(v: Voyage, choice: Choice, done: (v: Voyage) => boolean): void {
  while (!v.over && !done(v)) v.play(all(v.current!.kind === 'leak' ? choice : 'stay'));
}

describe('a voyage', () => {
  it('starts with nine leak cards, a full hull and the first card showing', () => {
    const v = new Voyage(1, 1);
    expect(v.drawPile.length).toBe(ROOMS.length - 1);
    expect(v.hull).toBe(TUNING.maxHull);
    expect(v.current?.kind).toBe('leak');
    // No chopper until the first burst, so nobody can resign yet.
    expect(v.legalChoices()).toEqual(['patch', 'fix']);
    expect(v.chopper).toBe('coming');
    expect(v.aboard).toEqual(MANAGER_IDS);
  });

  it('deals each voyage small, medium and large leaks in the tuned mix', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const v = new Voyage(seed, 1 + (seed % 5));
      const count = (k: string) => ROOMS.filter((r) => v.sizes[r.id] === k).length;
      expect([count('S'), count('M'), count('L')]).toEqual([TUNING.sizeMix.S, TUNING.sizeMix.M, TUNING.sizeMix.L]);
      for (const r of ROOMS) expect(v.damageOf(r.id)).toBe(TUNING.sizeEffects[v.sizes[r.id]][2]);
    }
  });

  it('is the same voyage for the same seed', () => {
    const a = new Voyage(42, 3);
    const b = new Voyage(42, 3);
    expect(a.drawPile).toEqual(b.drawPile);
    expect([...a.patched]).toEqual([...b.patched]);
  });

  it('pays only the patchers and returns the card to the deck when the patch vote wins', () => {
    const v = new Voyage(7, 1);
    const room = v.current!.roomId;
    const [P] = paysFor(v, true);
    const rec = v.resolve({ justin: 'fix', brian: 'patch', michael: 'patch', travis: 'patch', tim: 'fix', girish: 'patch', jj: 'patch', evan: 'fix' });
    expect(rec.result).toBe('patched');
    expect(rec.paidK).toEqual({ justin: 0, brian: P, michael: P, travis: P, tim: 0, girish: P, jj: P, evan: 0 });
    expect(v.drawPile).toContain(room);
    expect(v.patched.has(room)).toBe(true);
    expect(v.rooms[room]).toBe('patched');
  });

  it('pays only the fixers and removes the card when the fix vote wins', () => {
    const v = new Voyage(7, 1);
    const room = v.current!.roomId;
    // Nobody has vibe coded yet this voyage: the clean start pays more for Engineer.
    const [, F] = paysFor(v, true);
    const rec = v.resolve({ justin: 'fix', brian: 'fix', michael: 'fix', travis: 'patch', tim: 'fix', girish: 'patch', jj: 'fix', evan: 'patch' });
    expect(rec.result).toBe('fixed');
    expect(rec.paidK).toEqual({ justin: F, brian: F, michael: F, travis: 0, tim: F, girish: 0, jj: F, evan: 0 });
    expect(v.drawPile).not.toContain(room);
    expect(v.rooms[room]).toBe('fixed');
  });

  it('pays Engineer the clean-start rate until anyone has vibe coded, then the usual rate', () => {
    const v = new Voyage(7, 1);
    expect(v.cleanStart).toBe(true);
    expect(v.preview('justin').fixK).toBe(paysFor(v, true)[1]);
    v.play(all('fix'));
    expect(v.cleanStart).toBe(true);
    if (v.current?.kind === 'leak') v.play(all('patch'));
    expect(v.cleanStart).toBe(false);
    if (!v.over && v.bursts === 0 && v.current?.kind === 'leak') expect(v.preview('justin').fixK).toBe(paysFor(v, false)[1]);
  });

  it('gives a tied vote to the fix', () => {
    const v = new Voyage(7, 1);
    const rec = v.resolve({ justin: 'fix', brian: 'fix', michael: 'patch', travis: 'patch', tim: 'fix', girish: 'patch', jj: 'fix', evan: 'patch' });
    expect(rec.result).toBe('fixed');
    expect(v.managers.michael.payK).toBe(0);
  });

  it('banks a leaver and takes them off the ship', () => {
    const v = new Voyage(7, 1);
    playUntil(v, 'patch', (x) => x.current?.kind === 'burst');
    const before = v.managers.michael.payK;
    v.resolve({ ...all('stay'), michael: 'leave' });
    expect(v.managers.michael.status).toBe('left');
    expect(v.managers.michael.bankedK).toBe(before);
    expect(v.aboard).not.toContain('michael');
  });

  it('bursts a patched leak when it returns: hull down by its size, room flooded, pay docked', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 80 && seen.size < 3; seed++) {
      const v = new Voyage(seed, 1);
      playUntil(v, 'patch', (x) => x.current?.kind === 'burst');
      if (v.current?.kind !== 'burst') continue;
      const room = v.current.roomId;
      const size = v.sizes[room];
      seen.add(size);
      expect(v.hull).toBe(TUNING.maxHull - TUNING.sizeEffects[size][2]);
      expect(v.rooms[room]).toBe('flooded');
      expect(v.legalChoices()).toEqual(['stay', 'leave']);
      // Everyone voted Vibe, so Justin vibe coded it: a small leak costs its own share, others the blame share.
      const lost = v.burstLossK.justin ?? 0;
      const share = size === 'S' ? TUNING.smallBurstLoss : TUNING.burstBlameShare;
      expect(lost).toBe(round5((v.managers.justin.payK + lost) * share));
    }
    expect(seen.size).toBe(3);
  });

  it('sinks when the hull runs out and wipes out everyone still aboard', () => {
    const v = new Voyage(11, 1);
    playUntil(v, 'patch', () => false);
    expect(v.outcome).toBe('sunk');
    expect(v.hull).toBeLessThanOrEqual(0);
    for (const id of v.crew) {
      expect(v.managers[id].status).toBe('sunk');
      expect(v.managers[id].bankedK).toBe(0);
    }
  });

  it('makes port when every leak is fixed, banking everyone aboard', () => {
    const v = new Voyage(5, 1);
    // Nobody ever vibe codes, so every Engineer vote is paid at the clean-start rate for its size.
    const pay = ROOMS.reduce((a, r) => a + round5(TUNING.cleanFixPayK * TUNING.sizeEffects[v.sizes[r.id]][1]), 0);
    playUntil(v, 'fix', () => false);
    expect(v.outcome).toBe('port');
    expect(v.turn).toBe(ROOMS.length);
    // Every Engineer vote carried, so each banks the pay plus the port bonus for all nine.
    const bonus = Math.round(TUNING.portBonusPerFixK * v.payMult * ROOMS.length);
    for (const id of v.crew) {
      expect(v.managers[id].status).toBe('port');
      expect(v.managers[id].portBonusK).toBe(bonus);
      expect(v.managers[id].bankedK).toBe(pay + bonus);
    }
  });

  it('ends as abandoned when the last manager leaves', () => {
    const v = new Voyage(5, 1);
    playUntil(v, 'patch', (x) => x.current?.kind === 'burst');
    v.resolve(all('leave'));
    expect(v.outcome).toBe('abandoned');
    expect(v.managers.travis.bankedK).toBeGreaterThan(0);
  });

  it('has one chopper: it lands with the first burst and leaves once, with everyone who resigns then', () => {
    const v = new Voyage(11, 1);
    playUntil(v, 'patch', (x) => x.bursts > 0);
    expect(v.bursts).toBe(1);
    expect(v.chopper).toBe('waiting');
    expect(v.legalChoices()).toEqual(['stay', 'leave']);
    const rec = v.resolve({ ...all('stay'), brian: 'leave', jj: 'leave' });
    expect(rec.leavers).toEqual(['brian', 'jj']);
    expect(v.chopper).toBe('gone');
    v.advance();
    if (!v.over) {
      expect(v.legalChoices()).not.toContain('leave');
      // A resignation once it has gone is not possible: the manager stays aboard and votes the default.
      v.resolve({ ...all(v.current!.kind === 'leak' ? 'patch' : 'stay'), travis: 'leave' });
      expect(v.managers.travis.status).toBe('aboard');
    }
  });

  it('keeps the computer managers to the one chopper: nobody resigns before a burst, and it flies once', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const v = new Voyage(seed, 1 + (seed % 5));
      const rng = new SeededRng(seed);
      while (!v.over) {
        const before = v.bursts;
        const rec = v.play(decideRivals(v, rng));
        if (before === 0 && rec.kind === 'leak') expect(rec.leavers).toEqual([]);
      }
      expect(v.log.filter((r) => r.leavers.length > 0).length).toBeLessThanOrEqual(1);
    }
  });

  it('docks the managers who vibe coded a leak a bigger share when it bursts', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const v = new Voyage(seed, 1);
      // Vibe wins the first leak 5-3; everything after is engineered, until (if ever) it comes back.
      const room = v.current!.roomId;
      v.play({ justin: 'fix', brian: 'patch', michael: 'patch', travis: 'patch', tim: 'fix', girish: 'patch', jj: 'patch', evan: 'fix' });
      const kind = () => v.current?.kind;
      while (!v.over && kind() === 'leak') v.play(all('fix'));
      if (kind() !== 'burst' || v.current!.roomId !== room) continue;
      // What each held just before the burst: what is left plus what it took.
      const before = (id: ManagerId) => v.managers[id].payK + (v.burstLossK[id] ?? 0);
      expect(v.burstAuthors).toEqual(['brian', 'michael', 'travis', 'girish', 'jj']);
      for (const id of v.crew) {
        const share = v.burstAuthors.includes(id) ? TUNING.burstBlameShare : TUNING.burstLossShare;
        expect(v.burstLossK[id]).toBe(round5(before(id) * share));
      }
      return;
    }
    throw new Error('no seed brought the patched leak back');
  });

  it('pays the port bonus only to those aboard at port, for their Engineer votes that carried', () => {
    const v = new Voyage(5, 2);
    // Brian always votes Vibe (outvoted every time); Tim resigns at the first chance.
    while (!v.over) {
      const leak = v.current!.kind === 'leak';
      v.play({ ...all(leak ? 'fix' : 'stay'), brian: leak ? 'patch' : 'stay', tim: v.canResign ? 'leave' : leak ? 'fix' : 'stay' });
    }
    expect(v.outcome).toBe('port');
    expect(v.managers.brian.portBonusK).toBe(0);
    expect(v.managers.justin.portBonusK).toBe(Math.round(TUNING.portBonusPerFixK * v.payMult * ROOMS.length));
    expect(v.managers.justin.portBonusK).toBeGreaterThan(0);
  });

  it('pays more after each medium or large burst (Hazard Pay) and on later voyages', () => {
    let checked = 0;
    for (let seed = 1; seed <= 60 && checked < 5; seed++) {
      const v = new Voyage(seed, 1);
      playUntil(v, 'patch', (x) => x.bursts === 1 && x.current?.kind === 'leak');
      if (v.over || v.bursts !== 1 || v.current?.kind !== 'leak') continue;
      // A medium or large burst raises all pay by Hazard Pay; a small one does not.
      const smallBurst = v.smallBursts === 1;
      const mult = smallBurst ? 1 : 1 + TUNING.hazardPerBurst;
      expect(v.preview('justin').patchK).toBe(round5(TUNING.patchPayK * TUNING.sizeEffects[v.sizes[v.current.roomId]][0] * mult));
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
    expect(new Voyage(11, 5).payMult).toBe(2);
  });

  it('starts later voyages with leaks the last team already patched', () => {
    expect(new Voyage(3, 1).patched.size).toBe(0);
    for (let n = 1; n <= TUNING.voyages; n++) {
      expect(new Voyage(3, n).patched.size).toBe(TUNING.legacyPatches[n - 1]);
    }
    expect(new Voyage(3, TUNING.voyages).patched.size).toBeGreaterThan(0);
  });

  it('never puts an inherited leak among the first cards, so a voyage never opens with a burst', () => {
    for (let seed = 1; seed <= 500; seed++) {
      for (let n = 3; n <= TUNING.voyages; n++) {
        const v = new Voyage(seed, n);
        expect([...v.inherited]).toEqual([...v.patched]);
        // The first card is already turned over; the second is on top of the deck.
        expect(v.current?.kind).toBe('leak');
        expect(v.inherited.has(v.current!.roomId)).toBe(false);
        for (const id of v.drawPile.slice(0, TUNING.inheritedSafeCards - 1)) expect(v.inherited.has(id)).toBe(false);
      }
    }
  });

  it('reports the burst odds from the deck', () => {
    const v = new Voyage(7, 1);
    expect(v.burstOdds).toBe(0);
    expect(v.oddsIfCurrent('patched')).toBeCloseTo(1 / 9);
    v.play(all('patch'));
    if (v.current?.kind === 'leak') expect(v.burstOdds).toBeCloseTo(1 / 8);
  });
});

describe('first vibe code grows the leak', () => {
  const firstWith = (size: 'S' | 'M' | 'L', crew?: ManagerId[]): Voyage => {
    for (let seed = 1; seed < 500; seed++) {
      const v = new Voyage(seed, 1, crew);
      if (v.current?.kind === 'leak' && v.sizes[v.current.roomId] === size) return v;
    }
    throw new Error(`no voyage opens on a ${size} leak`);
  };

  it('grows the first leak vibe coded at 6 or 8 players by a size, paying at the size it was', () => {
    for (const [from, to] of [['S', 'M'], ['M', 'L']] as const) {
      const v = firstWith(from);
      const room = v.current!.roomId;
      expect(v.growsIfVibed).toBe(true);
      expect(v.sizeIfVibed).toBe(to);
      expect(v.damageIfVibed).toBe(TUNING.sizeEffects[to][2]);
      const [P] = paysFor(v, true);
      const rec = v.play(all('patch'));
      expect(rec.paidK.justin).toBe(P);
      expect(v.sizes[room]).toBe(to);
      expect(v.grown).toBe(room);
      expect(v.damageOf(room)).toBe(TUNING.sizeEffects[to][2]);
    }
    const six = firstWith('S', pickCrew('justin', 6, new SeededRng(3)));
    expect(six.growsIfVibed).toBe(true);
  });

  it('never grows a large leak, a second vibe-coded leak, or any leak at 4 players', () => {
    const large = firstWith('L');
    expect(large.growsIfVibed).toBe(false);
    large.play(all('patch'));
    expect(large.grown).toBe(null);

    const v = firstWith('S');
    v.play(all('patch'));
    const first = v.grown;
    while (!v.over && v.current?.kind !== 'leak') v.play(all('stay'));
    if (!v.over) {
      expect(v.growsIfVibed).toBe(false);
      const second = v.current!.roomId;
      const before = v.sizes[second];
      v.play(all('patch'));
      expect(v.sizes[second]).toBe(before);
      expect(v.grown).toBe(first);
    }

    const four = firstWith('S', pickCrew('justin', 4, new SeededRng(3)));
    expect(four.growsIfVibed).toBe(false);
    const room = four.current!.roomId;
    four.play(all('patch'));
    expect(four.sizes[room]).toBe('S');
  });

  it('is weighed by the computer managers at the grown size', () => {
    const v = firstWith('M');
    // A medium leak that grows to large takes 2 hull: with 2 hull left and nothing else in the deck,
    // vibe coding it would doom her, so a cautious crew engineers it.
    expect(v.damageIfVibed).toBe(2);
    v.hull = 2;
    expect(slackOf(v) - v.damageIfVibed).toBe(0);
  });
});

describe('small leaks come late', () => {
  /** Mean deck position (0 = first card, 8 = last) of a voyage's small leaks; 4 means no skew. */
  const meanSmallPosition = (size: number): number => {
    let sum = 0;
    let n = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const v = new Voyage(seed, 1, pickCrew('justin', size, new SeededRng(seed)));
      [v.current!.roomId, ...v.drawPile].forEach((id, i) => {
        if (v.sizes[id] === 'S') {
          sum += i;
          n++;
        }
      });
    }
    return sum / n;
  };

  it('deals small leaks toward the back of the deck at 8 players, and evenly at 4 and 6', () => {
    expect(meanSmallPosition(8)).toBeGreaterThan(5);
    for (const size of [4, 6]) {
      expect(meanSmallPosition(size)).toBeGreaterThan(3.6);
      expect(meanSmallPosition(size)).toBeLessThan(4.4);
    }
  });

  it('still deals the tuned mix of sizes', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const v = new Voyage(seed, 1);
      const count = (k: string) => ROOMS.filter((r) => v.sizes[r.id] === k).length;
      expect([count('S'), count('M'), count('L')]).toEqual([TUNING.sizeMix.S, TUNING.sizeMix.M, TUNING.sizeMix.L]);
    }
  });
});

describe('doom', () => {
  it('is certain once the deck holds as many patched leaks as the hull has points', () => {
    const v = new Voyage(21, 1);
    expect(slackOf(v)).toBe(3);
    expect(isDoomed(v)).toBe(false);
    playUntil(v, 'patch', (x) => isDoomed(x));
    // From here every fresh leak is fixed, yet the ship still goes down.
    playUntil(v, 'fix', () => false);
    expect(v.outcome).toBe('sunk');
  });
});

describe('rivals', () => {
  it('only make legal choices and always finish a voyage', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const v = new Voyage(seed, 1 + (seed % 5));
      const rng = new SeededRng(seed);
      let guard = 0;
      while (!v.over) {
        const choices = decideRivals(v, rng);
        for (const c of Object.values(choices)) expect(v.legalChoices()).toContain(c);
        v.play(choices);
        expect(++guard).toBeLessThan(40);
      }
    }
  });
});

describe('a career', () => {
  it('adds up five voyages and ranks the managers', () => {
    const career = new Career(99);
    const rng = new SeededRng(99);
    while (!career.finished) {
      const v = career.nextVoyage();
      while (!v.over) v.play(decideRivals(v, rng));
      career.record(v);
    }
    expect(career.history.length).toBe(TUNING.voyages);
    for (const id of career.crew) {
      expect(career.totals[id]).toBe(career.history.reduce((a, h) => a + h.bankedK[id], 0));
    }
    const rank = career.ranking();
    expect(rank.length).toBe(MANAGER_IDS.length);
    expect(career.totals[rank[0]]).toBeGreaterThanOrEqual(career.totals[rank[rank.length - 1]]);
  });
});

describe('a crew', () => {
  it('is all eight managers unless a smaller one is named', () => {
    const v = new Voyage(3, 1);
    expect(v.crew).toEqual(MANAGER_IDS);
    expect(Object.keys(v.managers).length).toBe(8);
    const small: ManagerId[] = ['brian', 'tim', 'girish'];
    const career = new Career(7, small);
    const w = career.nextVoyage();
    expect(w.aboard).toEqual(small);
    expect(Object.keys(career.totals).sort()).toEqual([...small].sort());
  });
});

describe('picking a crew', () => {
  it('seats you plus random rivals, in seat order, the same way for the same seed', () => {
    for (const size of [4, 6, 8]) {
      const crew = pickCrew('evan', size, new SeededRng(42));
      expect(crew).toHaveLength(size);
      expect(crew).toContain('evan');
      expect(new Set(crew).size).toBe(size);
      expect(crew).toEqual(MANAGER_IDS.filter((id) => crew.includes(id)));
      expect(pickCrew('evan', size, new SeededRng(42))).toEqual(crew);
    }
    const seen = new Set<string>();
    for (let s = 0; s < 40; s++) seen.add(pickCrew('tim', 4, new SeededRng(s)).join());
    expect(seen.size).toBeGreaterThan(10);
  });
});

describe('lines at a smaller table', () => {
  it('never name a manager who is not aboard, and count the right number of people', () => {
    const crew: ManagerId[] = ['justin', 'girish', 'travis', 'evan'];
    const absent = MANAGER_IDS.filter((id) => !crew.includes(id)).map((id) => PROFILES[id].name);
    for (let i = 0; i < 300; i++) {
      for (const id of crew) {
        for (const line of [pickLine(id, 'idle', crew), pickLine(id, 'paidPatch', crew), pickChatter(id, 'calm', crew), pickChatter(id, 'tense', crew)]) {
          for (const name of absent) expect(line).not.toMatch(new RegExp(`\\b${name}\\b`));
          expect(line).not.toMatch(/[{}]/);
          expect(line).not.toMatch(/\bseven\b/);
        }
      }
    }
  });

  it('count only the people still aboard, and skip head counts when almost everyone has gone', () => {
    const counts = new Set<string>();
    for (let i = 0; i < 400; i++) counts.add(pickChatter('evan', 'calm', MANAGER_IDS, 4));
    expect([...counts].some((l) => l.includes('three to one'))).toBe(true);
    expect([...counts].some((l) => /seven|five to three/.test(l))).toBe(false);
    for (let i = 0; i < 400; i++) {
      for (const line of [pickChatter('evan', 'calm', MANAGER_IDS, 2), pickChatter('michael', 'calm', MANAGER_IDS, 2)]) {
        expect(line).not.toMatch(/\b(zero|one|two) (of you|to)\b/);
      }
    }
  });

  it('every pool has a line that suits any table', () => {
    for (const id of MANAGER_IDS) {
      for (const pool of [...Object.values(LINES[id]), ...Object.values(CHATTER[id])]) {
        expect(pool.some(isNeutral)).toBe(true);
      }
    }
  });
});
