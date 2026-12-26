import { afterEach, describe, expect, it, vi } from 'vitest';
import { GravityEngine } from '../engine/GravityEngine';
import { decodeUniverseState, encodeUniverseState } from '../engine/UniverseSerializer';
import { BODY_TYPE_NAMES, bodyName, setLanguage } from '../i18n';
import { isFeaturePremiumByDefault } from '../monetization/config';
import { BodyType, CelestialBodyData } from '../types';

const DT = 1 / 60;

function body(type: BodyType, mass: number, radius: number, temperature: number, x = 0, vy = 0): CelestialBodyData {
  return {
    id: type, name: type, type, mass, radius, temperature,
    position: { x, y: 0 }, velocity: { x: 0, y: vy },
    color: '#ffffff', trail: [], coreFuel: 0, spinAngle: 0, spinSpeed: 0, isDestroyed: false,
  };
}
const sun = () => body('star', 1000, 6.5, 5778);
const redDwarf = () => body('red_dwarf', 300, 3.4, 3200);
const whiteDwarf = () => body('white_dwarf', 600, 1.3, 12000);

describe('new objects', () => {
  const engine = new GravityEngine();
  afterEach(() => vi.unstubAllGlobals());

  it('puts the habitable zone of small stars much closer in', () => {
    const outer = (s: CelestialBodyData) => engine.computeHabitableZone(s).outer;
    expect(outer(redDwarf())).toBeLessThan(outer(sun()) * 0.6);
    expect(outer(whiteDwarf())).toBeLessThan(outer(redDwarf()));
    for (const star of [redDwarf(), whiteDwarf()]) {
      const { inner } = engine.computeHabitableZone(star);
      expect(inner).toBeGreaterThan(star.radius + 1.45);
    }
  });

  it('warms a comet as it swings past a star, without breaking it up', () => {
    const star = sun();
    const comet = body('comet', 0.001, 0.4, 120, 150, 1.0);
    const bodies = [star, comet];
    let hottest = 0;
    let closest = Infinity;
    for (let i = 0; i < 90 / DT; i++) {
      engine.stepVelocityVerlet(bodies, DT);
      engine.updatePlanetaryTemperatures(bodies);
      engine.resolveCollisions(bodies);
      engine.evaluateRocheDisruptions(bodies);
      hottest = Math.max(hottest, comet.temperature);
      closest = Math.min(closest, Math.hypot(comet.position.x - star.position.x, comet.position.y - star.position.y));
    }
    expect(closest).toBeLessThan(30);
    expect(hottest).toBeGreaterThan(380);
    expect(comet.isDestroyed).toBe(false);
  });

  it('never calls a small airless world habitable', () => {
    for (const type of ['comet', 'dwarf_planet', 'asteroid'] as BodyType[]) {
      const world = engine.assessHabitability(body(type, 0.002, 0.5, 288, 50), [sun()]);
      expect(world.status).toBe('No Air');
      expect(world.score).toBeLessThan(30);
    }
    expect(engine.assessHabitability(body('terrestrial', 1, 1.45, 288, 50), [sun()]).status).toBe('Habitable');
  });

  it('keeps a dwarf planet in orbit around the Sun', () => {
    const dwarf = body('dwarf_planet', 0.0022, 0.55, 45, 80, Math.sqrt(1000 / 80));
    const bodies = [sun(), dwarf];
    for (let i = 0; i < 60 / DT; i++) {
      engine.stepVelocityVerlet(bodies, DT);
      engine.evaluateRocheDisruptions(bodies);
    }
    expect(dwarf.isDestroyed).toBe(false);
    expect(Math.hypot(dwarf.position.x, dwarf.position.y)).toBeCloseTo(80, 0);
  });

  it('are free and survive saving and sharing', async () => {
    const added: BodyType[] = ['comet', 'dwarf_planet', 'red_dwarf', 'white_dwarf'];
    expect(added.filter((t) => isFeaturePremiumByDefault(`body:${t}`))).toEqual([]);
    const types = Object.keys(BODY_TYPE_NAMES) as BodyType[];
    const token = await encodeUniverseState({
      v: 1, mode: 'sandbox', bodies: types.map((t) => body(t, 1, 1, 300)), selectedBodyId: null, timeScale: 1,
      showTrajectories: true, showSpacetimeGrid: true, showVelocityVectors: false,
    });
    expect((await decodeUniverseState(token))?.bodies.map((b) => b.type)).toEqual(types);
  });

  it('have Hindi names once launched', () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
    vi.stubGlobal('document', { documentElement: {} });
    setLanguage('hi');
    expect(bodyName('RED DWARF-3')).toBe('लाल बौना तारा-3');
    expect(bodyName('DWARF PLANET-2')).toBe('बौना ग्रह-2');
    setLanguage('en');
  });
});
