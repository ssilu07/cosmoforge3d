import { describe, expect, it } from 'vitest';
import { GravityEngine, surfaceTemperature } from '../engine/GravityEngine';
import { RewindBuffer } from '../engine/RewindBuffer';
import { BodyType, CelestialBodyData, ImpactDetails } from '../types';

const DT = 1 / 60;

function body(id: string, type: BodyType, mass: number, radius: number, x: number, vx: number): CelestialBodyData {
  return {
    id, name: id, type, mass, radius,
    position: { x, y: 0 }, velocity: { x: vx, y: 0 },
    color: '#ffffff', trail: [], temperature: 288, coreFuel: 0, spinAngle: 0.7, spinSpeed: 0, isDestroyed: false,
  };
}

function crash(engine: GravityEngine, big: CelestialBodyData, small: CelestialBodyData): ImpactDetails {
  let impact: ImpactDetails | undefined;
  engine.resolveCollisions([big, small], (_p, _s, details) => (impact = details));
  expect(impact).toBeDefined();
  return impact!;
}

const planet = () => body('planet', 'terrestrial', 1, 1.45, 0, 0);

describe('impact heat', () => {
  const engine = new GravityEngine();

  it('melts a planet hit by another planet, but only marks it when an asteroid hits', () => {
    const giant = planet();
    const small = planet();
    crash(engine, giant, body('other', 'terrestrial', 0.9, 1.4, 2, -8));
    crash(engine, small, body('rock', 'asteroid', 0.0005, 0.4, 1.5, -8));
    expect(giant.impactHeat).toBe(1);
    expect(small.impactHeat).toBeGreaterThan(0.05);
    expect(small.impactHeat).toBeLessThan(0.4);
  });

  it('grows with impact speed', () => {
    const heats = [2, 6, 18].map((v) => crash(engine, planet(), body('m', 'moon', 0.01, 0.4, 1.5, -v)).heat);
    expect(heats[0]).toBeLessThan(heats[1]);
    expect(heats[1]).toBeLessThan(heats[2]);
  });

  it('points at the side that was hit', () => {
    expect(crash(engine, planet(), body('left', 'moon', 0.01, 0.4, -1.5, 5)).angle).toBeCloseTo(Math.PI);
  });

  it('never warms a black hole', () => {
    const hole = body('hole', 'black_hole', 50000, 3.5, 0, 0);
    crash(engine, hole, body('p', 'terrestrial', 1, 1.45, 4, -100));
    expect(hole.impactHeat ?? 0).toBe(0);
  });

  it('survives sunlight warming and then cools back to normal', () => {
    const star = body('star', 'star', 1000, 6.5, -82, 0);
    const hot = planet();
    crash(engine, hot, body('other', 'terrestrial', 0.9, 1.4, 2, -8));
    const run = (seconds: number) => {
      for (let i = 0; i < seconds / DT; i++) {
        engine.updatePlanetaryTemperatures([star, hot]);
        engine.coolImpacts([star, hot], DT);
      }
    };
    run(3);
    expect(surfaceTemperature(hot)).toBeGreaterThan(1500);
    run(90);
    expect(hot.impactHeat).toBe(0);
    expect(surfaceTemperature(hot)).toBe(hot.temperature);
  });

  it('is undone by rewinding to before the crash', () => {
    const buffer = new RewindBuffer();
    const bodies = [planet(), body('m', 'moon', 0.05, 0.4, 1.5, -5)];
    buffer.record(bodies, 1);
    engine.resolveCollisions(bodies);
    expect(bodies[0].impactHeat).toBeGreaterThan(0);
    const past = buffer.rewind(bodies, DT)!;
    expect(past[0].impactHeat ?? 0).toBe(0);
    expect(past[1].isDestroyed).toBe(false);
  });
});

describe('impact or rings', () => {
  /** Runs the same steps as the app until the small body is gone. */
  function fate(big: CelestialBodyData, small: CelestialBodyData): string {
    const engine = new GravityEngine();
    let result = 'survived';
    for (let i = 0; i < 40 / DT && result === 'survived'; i++) {
      engine.stepVelocityVerlet([big, small], DT);
      engine.resolveCollisions([big, small], () => (result = 'impact'));
      engine.evaluateRocheDisruptions([big, small], () => (result = 'rings'));
    }
    return result;
  }
  const giant = () => body('giant', 'gas_giant', 318, 3.8, 0, 0);

  it('lets the asteroid and moon from the menu hit what they are thrown at', () => {
    for (const target of [planet, giant]) {
      expect(fate(target(), body('rock', 'asteroid', 0.001, 0.5, 40, -6))).toBe('impact');
      expect(fate(target(), body('moon', 'moon', 0.012, 0.65, 40, -6))).toBe('impact');
    }
    expect(fate(planet(), body('dropped', 'asteroid', 0.001, 0.5, 10, 0))).toBe('impact');
  });

  it('still turns orbiting and passing bodies into rings', () => {
    const orbiting = body('moon', 'moon', 0.012, 0.65, 40, 0);
    orbiting.velocity.y = Math.sqrt(318 / 40);
    expect(fate(giant(), orbiting)).toBe('rings');
    const passing = body('rock', 'asteroid', 0.001, 0.5, 60, -6);
    passing.position.y = 30;
    expect(fate(giant(), passing)).toBe('rings');
  });
});
