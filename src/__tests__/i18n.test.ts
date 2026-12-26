/// <reference types="vite/client" />
import { afterEach, describe, expect, it } from 'vitest';
import { GUIDED_LABS } from '../components/GuidedLabsOverlay';
import { PUZZLE_MISSIONS } from '../components/PuzzleOverlay';
import { MONETIZATION_CONFIG } from '../monetization/config';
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
      ...[proUnlock, proMonthly].flatMap((p) => [p.title, p.subtitle, p.badge]),
      ...['Habitable', 'Too Hot', 'Frozen', 'No Surface'],
      ...['Liquid Water Zone', 'Molten / Runaway Greenhouse', 'Too Hot (Surface Boiling)'],
      ...['Cryogenic Ice World', 'Frozen (Sub-Zero)', 'Temperate Exomoon'],
      ...['Gas Giant (Habitable Moons Possible)', 'Gas Giant (No Solid Surface)'],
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
