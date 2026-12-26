/// <reference types="vite/client" />
import { afterEach, describe, expect, it } from 'vitest';
import { GUIDED_LABS } from '../components/GuidedLabsOverlay';
import { PUZZLE_MISSIONS } from '../components/PuzzleOverlay';
import { MONETIZATION_CONFIG } from '../monetization/config';
import { createDailyChallenge } from '../data/dailyChallenge';
import { BADGES, RANKS } from '../journey';
import { REAL_FACTS } from '../data/solarSystem';
import { BODY_TYPE_NAMES, bodyName, msg, setLanguage, t } from '../i18n';
import { HI } from '../i18n/hi';

const SOURCES = import.meta.glob(['../**/*.{ts,tsx}', '!../__tests__/**', '!../i18n/hi.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

/** Every literal passed to t() or msg(). */
function literalsInCode(): string[] {
  const found: string[] = [];
  for (const code of Object.values(SOURCES)) {
    for (const m of code.matchAll(/\b(?:t|msg)\(\s*(?:'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)")/g)) {
      found.push(m[1] ?? m[2]);
    }
  }
  return found;
}

const placeholders = (text: string) => [...text.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort();

describe('Hindi', () => {
  afterEach(() => setLanguage('en'));

  it('covers every text the code asks for', () => {
    const used = literalsInCode();
    expect(used.length).toBeGreaterThan(200);
    expect([...new Set(used)].filter((text) => !HI[text])).toEqual([]);
  });

  it('covers puzzles, labs, body names and products', () => {
    const { proUnlock, proMonthly } = MONETIZATION_CONFIG.products;
    const texts = [
      ...PUZZLE_MISSIONS.flatMap((p) => [p.title, p.description, p.targetObjective]),
      ...GUIDED_LABS.flatMap((l) => [l.title, l.shortTitle, l.description]),
      ...[...PUZZLE_MISSIONS, ...GUIDED_LABS].flatMap((x) => x.setup().map((b) => b.name)),
      ...Object.values(BODY_TYPE_NAMES),
      ...['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-04']
        .map(createDailyChallenge)
        .flatMap((c) => [c.title, c.description, c.targetObjective.text, ...c.setup().map((b) => b.name)]),
      ...BADGES.flatMap((b) => [b.title, b.hint]),
      ...RANKS.map((r) => r.name),
      ...Object.values(REAL_FACTS).map((f) => f.fact),
      ...['Mercury', 'Venus', 'Uranus', 'Neptune', 'Round', 'Oval', 'Flying away'],
      ...['Gentle', 'Medium', 'Strong', 'Max', 'Speed Up', 'Slow Down', 'Push Outward', 'Pull Inward'],
      ...['Tiny rock', 'Small and grey', 'Very light', 'Rock and water', 'Huge, with rings', 'Like our Sun'],
      ...['Ice with a tail', 'Icy, like Pluto', 'Small, cool star', 'Tiny core of an old star'],
      ...['Giant blue star', 'Spins very fast', 'Pulls the hardest'],
      ...['{n} hours', '{n} days', '{n} years'],
      ...[proUnlock, proMonthly].flatMap((p) => [p.title, p.subtitle, p.badge]),
      ...['Habitable', 'Too Hot', 'Frozen', 'No Surface', 'No Air', 'Too small to hold on to air'],
      ...['Liquid water is possible', 'Far too hot for water', 'Water would boil away'],
      ...['Deep-frozen world', 'Water would freeze', 'A mild moon, like Earth in temperature'],
      ...['No solid ground, but its moons might suit life', 'No solid ground to stand on'],
      ...['Circular', 'Elliptical', 'Parabolic', 'Hyperbolic'],
    ];
    expect(texts.filter((text) => !HI[text])).toEqual([]);
  });

  it('has no leftover entries and keeps every placeholder', () => {
    const code = Object.values(SOURCES).join('\n');
    expect(Object.keys(HI).filter((key) => !code.includes(key))).toEqual([]);
    for (const [en, hi] of Object.entries(HI)) expect([en, placeholders(hi)]).toEqual([en, placeholders(en)]);
  });

  it('switches language, including text already on screen', () => {
    const feedback = msg('Holding {point} point... {percent}%', { point: 'L4', percent: 50 });
    expect(t(feedback)).toBe('Holding L4 point... 50%');
    setLanguage('hi');
    expect(t(feedback)).toBe('L4 बिंदु पर टिकी है... 50%');
    expect(t('Not translated')).toBe('Not translated');
  });

  it('names launched bodies, moons and remnants', () => {
    expect(bodyName('GAS GIANT-2')).toBe('GAS GIANT-2');
    setLanguage('hi');
    expect(bodyName('GAS GIANT-2')).toBe('गैस दानव-2');
    expect(bodyName('Earth Moon')).toBe('पृथ्वी का चंद्रमा');
    expect(bodyName('Sun Pulsar Remnant')).toBe('सूर्य का पल्सर अवशेष');
    expect(bodyName('Vikram Lander')).toBe('Vikram Lander');
  });
});
