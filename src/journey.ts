// ============================================================================
// CosmoForge: Badges, space rank and daily challenge record
// Every badge can be earned without paying. Storage can be blocked, so every
// access fails quietly.
// ============================================================================

import { dayNumber } from './data/dailyChallenge';
import { PuzzleStars } from './progress';

const JOURNEY_KEY = 'cosmoforge_journey_v1';
const DAILY_KEY = 'cosmoforge_daily_v1';
const TRIAL_KEY = 'cosmoforge_black_hole_trial_v1';

export const PLANET_IDS = ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'];

const ONCE_EVENTS = ['moon', 'crash', 'rings', 'supernova', 'black_hole'] as const;
export type OnceEvent = (typeof ONCE_EVENTS)[number];
export type JourneyEvent = 'launch' | OnceEvent | { planet: string };

export interface Journey {
  planets: string[];
  launches: number;
  done: OnceEvent[];
}

export interface DailyRecord {
  /** Date key of the last finished challenge, or empty */
  last: string;
  /** Stars earned on that day */
  stars: number;
  streak: number;
  total: number;
}

function read(key: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? '{}');
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage errors
  }
}

const count = (v: unknown): number => (Number.isInteger(v) && (v as number) > 0 ? (v as number) : 0);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

export function loadJourney(): Journey {
  const saved = read(JOURNEY_KEY);
  return {
    planets: PLANET_IDS.filter((id) => list(saved.planets).includes(id)),
    launches: count(saved.launches),
    done: ONCE_EVENTS.filter((e) => list(saved.done).includes(e)),
  };
}

/** Returns the same object when the event adds nothing new. */
export function recordEvent(journey: Journey, event: JourneyEvent): Journey {
  let next = journey;
  if (event === 'launch') next = { ...journey, launches: journey.launches + 1 };
  else if (typeof event === 'object') {
    if (PLANET_IDS.includes(event.planet) && !journey.planets.includes(event.planet)) {
      next = { ...journey, planets: [...journey.planets, event.planet] };
    }
  } else if (!journey.done.includes(event)) next = { ...journey, done: [...journey.done, event] };
  if (next !== journey) write(JOURNEY_KEY, next);
  return next;
}

export function loadDailyRecord(): DailyRecord {
  const saved = read(DAILY_KEY);
  const last = typeof saved.last === 'string' && /^\d{4}-\d\d-\d\d$/.test(saved.last) ? saved.last : '';
  return last
    ? { last, stars: Math.min(3, count(saved.stars)), streak: count(saved.streak), total: count(saved.total) }
    : { last: '', stars: 0, streak: 0, total: 0 };
}

export function completeDaily(dateKey: string, stars: number): DailyRecord {
  const record = loadDailyRecord();
  const gap = record.last ? dayNumber(dateKey) - dayNumber(record.last) : Infinity;
  if (gap < 0) return record;
  const next: DailyRecord =
    gap === 0
      ? { ...record, stars: Math.max(record.stars, stars) }
      : { last: dateKey, stars, streak: gap === 1 ? record.streak + 1 : 1, total: record.total + 1 };
  write(DAILY_KEY, next);
  return next;
}

export function isBlackHoleTrialUsed(): boolean {
  return read(TRIAL_KEY).used === true;
}

export function markBlackHoleTrialUsed(): void {
  write(TRIAL_KEY, { used: true });
}

export interface JourneySnapshot {
  journey: Journey;
  stars: PuzzleStars;
  daily: DailyRecord;
}

export interface Badge {
  id: string;
  icon: string;
  title: string;
  hint: string;
  goal: number;
  progress: (s: JourneySnapshot) => number;
}

const once = (event: OnceEvent) => (s: JourneySnapshot) => (s.journey.done.includes(event) ? 1 : 0);

export const BADGES: Badge[] = [
  { id: 'planets', icon: '🪐', title: 'Planet Explorer', hint: 'Tap all 8 planets', goal: 8, progress: (s) => s.journey.planets.length },
  { id: 'launch', icon: '🚀', title: 'Lift-off', hint: 'Launch something', goal: 1, progress: (s) => s.journey.launches },
  { id: 'launch10', icon: '🛰️', title: 'Busy Launch Pad', hint: 'Launch 10 things', goal: 10, progress: (s) => s.journey.launches },
  { id: 'moon', icon: '🌙', title: 'Moon Maker', hint: 'Give a planet a new moon', goal: 1, progress: once('moon') },
  { id: 'crash', icon: '💥', title: 'Big Bump', hint: 'Make two objects crash', goal: 1, progress: once('crash') },
  { id: 'rings', icon: '💫', title: 'Ring Maker', hint: 'Bring a moon so close that it breaks into rings', goal: 1, progress: once('rings') },
  { id: 'supernova', icon: '🌟', title: 'Star Boom', hint: 'Tap a star, then Supernova', goal: 1, progress: once('supernova') },
  { id: 'black_hole', icon: '🕳️', title: 'Into the Dark', hint: 'Meet a black hole', goal: 1, progress: once('black_hole') },
  { id: 'puzzle', icon: '🧩', title: 'Puzzle Solver', hint: 'Solve a puzzle', goal: 1, progress: (s) => Object.keys(s.stars).length },
  { id: 'stars6', icon: '⭐', title: 'Star Collector', hint: 'Earn 6 puzzle stars', goal: 6, progress: (s) => Object.values(s.stars).reduce((a, b) => a + b, 0) },
  { id: 'daily', icon: '📅', title: 'Challenge Accepted', hint: "Finish a day's challenge", goal: 1, progress: (s) => s.daily.total },
  { id: 'daily7', icon: '🏆', title: 'Space Regular', hint: 'Finish 7 daily challenges', goal: 7, progress: (s) => s.daily.total },
];

export function earnedBadges(s: JourneySnapshot): Badge[] {
  return BADGES.filter((b) => b.progress(s) >= b.goal);
}

export const RANKS = [
  { name: 'Cadet', from: 0 },
  { name: 'Explorer', from: 2 },
  { name: 'Pilot', from: 5 },
  { name: 'Captain', from: 8 },
  { name: 'Commander', from: 12 },
];

export function rankFor(badges: number): { name: string; next: { name: string; from: number } | null } {
  const index = RANKS.reduce((best, r, i) => (badges >= r.from ? i : best), 0);
  return { name: RANKS[index].name, next: RANKS[index + 1] ?? null };
}
