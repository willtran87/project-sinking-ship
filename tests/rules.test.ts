import { describe, expect, it } from 'vitest';
import {
  Career,
  MANAGER_IDS,
  ROOMS,
  SeededRng,
  TUNING,
  Voyage,
  type Choice,
  type ManagerId,
} from '../src/core/rules';
import { decideRivals, isDoomed, slackOf } from '../src/core/rivals';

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
    const rec = v.resolve({ justin: 'fix', brian: 'patch', michael: 'patch', travis: 'patch', tim: 'fix', girish: 'patch' });
    expect(rec.result).toBe('patched');
    expect(rec.paidK).toEqual({ justin: 0, brian: 100, michael: 100, travis: 100, tim: 0, girish: 100 });
    expect(v.drawPile).toContain(room);
    expect(v.patched.has(room)).toBe(true);
    expect(v.rooms[room]).toBe('patched');
  });

  it('pays only the fixers and removes the card when the fix vote wins', () => {
    const v = new Voyage(7, 1);
    const room = v.current!.roomId;
    const rec = v.resolve({ justin: 'fix', brian: 'fix', michael: 'fix', travis: 'patch', tim: 'fix', girish: 'patch' });
    expect(rec.result).toBe('fixed');
    expect(rec.paidK).toEqual({ justin: 50, brian: 50, michael: 50, travis: 0, tim: 50, girish: 0 });
    expect(v.drawPile).not.toContain(room);
    expect(v.rooms[room]).toBe('fixed');
  });

  it('gives a tied vote to the fix', () => {
    const v = new Voyage(7, 1);
    const rec = v.resolve({ justin: 'fix', brian: 'fix', michael: 'patch', travis: 'patch', tim: 'fix', girish: 'patch' });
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
      expect(v.managers[id].bankedK).toBe(ROOMS.length * 50);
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
    expect(new Voyage(3, 2).patched.size).toBe(1);
    expect(new Voyage(3, 5).patched.size).toBe(2);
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
  it('is all six managers unless a smaller one is named', () => {
    const v = new Voyage(3, 1);
    expect(v.crew).toEqual(MANAGER_IDS);
    expect(Object.keys(v.managers).length).toBe(6);
    const small: ManagerId[] = ['brian', 'tim', 'girish'];
    const career = new Career(7, small);
    const w = career.nextVoyage();
    expect(w.aboard).toEqual(small);
    expect(Object.keys(career.totals).sort()).toEqual([...small].sort());
  });
});
