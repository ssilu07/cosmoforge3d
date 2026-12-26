import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BADGES,
  completeDaily,
  earnedBadges,
  isBlackHoleTrialUsed,
  loadDailyRecord,
  loadJourney,
  markBlackHoleTrialUsed,
  PLANET_IDS,
  rankFor,
  RANKS,
  recordEvent,
} from '../journey';

describe('journey', () => {
  let store: Map<string, string>;

  beforeEach(() => {
    store = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
  });

  it('remembers each planet once and ignores other objects', () => {
    let j = recordEvent(loadJourney(), { planet: 'mars' });
    expect(recordEvent(j, { planet: 'mars' })).toBe(j);
    expect(recordEvent(j, { planet: 'sun' })).toBe(j);
    for (const planet of PLANET_IDS) j = recordEvent(j, { planet });
    expect(loadJourney().planets).toHaveLength(8);
    expect(earnedBadges({ journey: j, stars: {}, daily: loadDailyRecord() }).map((b) => b.id)).toEqual(['planets']);
  });

  it('counts days in a row, once per day', () => {
    completeDaily('2026-12-30', 1);
    completeDaily('2026-12-31', 2);
    completeDaily('2026-12-31', 1);
    expect(completeDaily('2027-01-01', 3)).toEqual({ last: '2027-01-01', stars: 3, streak: 3, total: 3 });
    expect(completeDaily('2026-12-01', 3).total).toBe(3);
    expect(completeDaily('2027-01-05', 2)).toEqual({ last: '2027-01-05', stars: 2, streak: 1, total: 4 });
  });

  it('gives every badge and the top rank to a player who did everything', () => {
    let j = loadJourney();
    for (const planet of PLANET_IDS) j = recordEvent(j, { planet });
    for (let i = 0; i < 10; i++) j = recordEvent(j, 'launch');
    for (const e of ['moon', 'crash', 'rings', 'supernova', 'black_hole'] as const) j = recordEvent(j, e);
    const daily = { last: '2027-01-07', stars: 3, streak: 7, total: 7 };
    expect(earnedBadges({ journey: loadJourney(), stars: { a: 3, b: 3 }, daily })).toHaveLength(BADGES.length);
    expect(rankFor(BADGES.length)).toEqual({ name: RANKS[RANKS.length - 1].name, next: null });
    expect(rankFor(0).name).toBe('Cadet');
  });

  it('survives damaged data and allows the trial only once', () => {
    store.set('cosmoforge_journey_v1', '{"planets":"x","launches":-4,"done":["nope","moon"]}');
    store.set('cosmoforge_daily_v1', 'null');
    expect(loadJourney()).toEqual({ planets: [], launches: 0, done: ['moon'] });
    expect(loadDailyRecord().total).toBe(0);
    expect(isBlackHoleTrialUsed()).toBe(false);
    markBlackHoleTrialUsed();
    expect(isBlackHoleTrialUsed()).toBe(true);
  });
});
