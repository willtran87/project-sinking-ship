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
    expect(v.legalChoices()).toEqual(['patch', 'fix', 'leave']);
    expect(v.aboard).toEqual(MANAGER_IDS);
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
    const rec = v.resolve({ justin: 'fix', brian: 'patch', michael: 'patch', travis: 'patch', tim: 'fix', girish: 'patch', jj: 'patch', evan: 'fix' });
    expect(rec.result).toBe('patched');
    expect(rec.paidK).toEqual({ justin: 0, brian: 100, michael: 100, travis: 100, tim: 0, girish: 100, jj: 100, evan: 0 });
    expect(v.drawPile).toContain(room);
    expect(v.patched.has(room)).toBe(true);
    expect(v.rooms[room]).toBe('patched');
  });

  it('pays only the fixers and removes the card when the fix vote wins', () => {
    const v = new Voyage(7, 1);
    const room = v.current!.roomId;
    const rec = v.resolve({ justin: 'fix', brian: 'fix', michael: 'fix', travis: 'patch', tim: 'fix', girish: 'patch', jj: 'fix', evan: 'patch' });
    expect(rec.result).toBe('fixed');
    const F = TUNING.fixPayK;
    expect(rec.paidK).toEqual({ justin: F, brian: F, michael: F, travis: 0, tim: F, girish: 0, jj: F, evan: 0 });
    expect(v.drawPile).not.toContain(room);
    expect(v.rooms[room]).toBe('fixed');
  });

  it('gives a tied vote to the fix', () => {
    const v = new Voyage(7, 1);
    const rec = v.resolve({ justin: 'fix', brian: 'fix', michael: 'patch', travis: 'patch', tim: 'fix', girish: 'patch', jj: 'fix', evan: 'patch' });
    expect(rec.result).toBe('fixed');
    expect(v.managers.michael.payK).toBe(0);
  });

  it('banks a leaver and takes them off the ship', () => {
    const v = new Voyage(7, 1);
    v.play(all('patch'));
    playUntil(v, 'patch', (x) => x.current?.kind === 'leak');
    const before = v.managers.michael.payK;
    v.resolve({ justin: 'patch', brian: 'patch', michael: 'leave', travis: 'patch' });
    expect(v.managers.michael.status).toBe('left');
    expect(v.managers.michael.bankedK).toBe(before);
    expect(v.aboard).not.toContain('michael');
  });

  it('bursts a patched leak when it returns: hull down, room flooded, pay docked', () => {
    const v = new Voyage(11, 1);
    playUntil(v, 'patch', (x) => x.current?.kind === 'burst');
    expect(v.current?.kind).toBe('burst');
    expect(v.hull).toBe(TUNING.maxHull - 1);
    expect(v.rooms[v.current!.roomId]).toBe('flooded');
    expect(v.legalChoices()).toEqual(['stay', 'leave']);
    const lost = v.burstLossK.justin ?? 0;
    expect(lost).toBeGreaterThan(0);
    // Pay before the burst was payK + lost; the share taken is the tuned one (rounded to $5K).
    expect(lost / (v.managers.justin.payK + lost)).toBeCloseTo(TUNING.burstLossShare, 1);
  });

  it('sinks on the third burst and wipes out everyone still aboard', () => {
    const v = new Voyage(11, 1);
    playUntil(v, 'patch', () => false);
    expect(v.outcome).toBe('sunk');
    expect(v.bursts).toBe(TUNING.maxHull);
    for (const id of v.crew) {
      expect(v.managers[id].status).toBe('sunk');
      expect(v.managers[id].bankedK).toBe(0);
    }
  });

  it('makes port when every leak is fixed, banking everyone aboard', () => {
    const v = new Voyage(5, 1);
    playUntil(v, 'fix', () => false);
    expect(v.outcome).toBe('port');
    expect(v.turn).toBe(ROOMS.length);
    for (const id of v.crew) {
      expect(v.managers[id].status).toBe('port');
      expect(v.managers[id].bankedK).toBe(ROOMS.length * TUNING.fixPayK);
    }
  });

  it('ends as abandoned when the last manager leaves', () => {
    const v = new Voyage(5, 1);
    v.play(all('patch'));
    playUntil(v, 'patch', (x) => x.current?.kind === 'leak');
    v.resolve(all('leave'));
    expect(v.outcome).toBe('abandoned');
    expect(v.managers.travis.bankedK).toBeGreaterThan(0);
  });

  it('pays more after each burst (Hazard Pay) and on later voyages', () => {
    const v = new Voyage(11, 1);
    expect(v.preview('justin').patchK).toBe(100);
    playUntil(v, 'patch', (x) => x.bursts === 1 && x.current?.kind === 'leak');
    if (!v.over) expect(v.preview('justin').patchK).toBe(130);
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
