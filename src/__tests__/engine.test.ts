import { describe, expect, it } from 'vitest';
import { PUZZLE_MISSIONS } from '../components/PuzzleOverlay';
import { GravityEngine } from '../engine/GravityEngine';
import { nearestLagrangePoint } from '../engine/lagrange';
import { RewindBuffer } from '../engine/RewindBuffer';
import {
  buildShareableUniverse,
  decodeUniverseState,
  extractUniverseCode,
} from '../engine/UniverseSerializer';
import { CelestialBodyData, SharedUniverseState } from '../types';

const DT = 1 / 60;

function body(id: string, over: Partial<CelestialBodyData> = {}): CelestialBodyData {
  return {
    id,
    name: id,
    type: 'terrestrial',
    mass: 1,
    radius: 1,
    position: { x: 0, y: 0 },
    velocity: { x: 0, y: 0 },
    color: '#ffffff',
    trail: [],
    temperature: 288,
    coreFuel: 0,
    spinAngle: 0,
    spinSpeed: 0,
    isDestroyed: false,
    ...over,
  };
}

const sun = () => body('sun', { type: 'star', mass: 10000, radius: 9.5 });
const earth = () =>
  body('earth', { mass: 8, radius: 1.45, position: { x: 82, y: 0 }, velocity: { x: 0, y: Math.sqrt(10000 / 82) } });

describe('stable moons', () => {
  it('keeps the moon in orbit for two minutes', () => {
    const engine = new GravityEngine();
    const bodies = [sun(), earth()];
    const moon = engine.createStableMoon(bodies[1], bodies, { id: 'moon', name: 'Moon', color: '#fff' });
    expect(moon).not.toBeNull();
    bodies.push(moon!);
    let disrupted = false;
    for (let i = 0; i < 120 / DT; i++) {
      engine.stepVelocityVerlet(bodies, DT);
      engine.resolveCollisions(bodies, () => (disrupted = true));
      engine.evaluateRocheDisruptions(bodies, () => (disrupted = true));
    }
    expect(disrupted).toBe(false);
    expect(bodies).toHaveLength(3);
  });

  it('refuses a moon where the star would strip it away', () => {
    const engine = new GravityEngine();
    const mercury = body('mercury', { mass: 0.055, radius: 0.85, position: { x: 34, y: 0 } });
    expect(
      engine.createStableMoon(mercury, [sun(), mercury], { id: 'm', name: 'M', color: '#fff' })
    ).toBeNull();
  });
});

describe('puzzle 1', () => {
  const puzzle = PUZZLE_MISSIONS[0];
  const withProbe = (speed: number) => [
    ...puzzle.setup(),
    body('probe', { type: 'spacecraft', mass: 0.0005, radius: 0.6, position: { x: 40, y: 0 }, velocity: { x: 0, y: speed } }),
  ];

  it('counts a circular orbit and gives three stars', () => {
    const bodies = withProbe(Math.sqrt(1000 / 40));
    expect(puzzle.isHolding!(bodies)).toBe(true);
    expect(puzzle.evaluate(bodies, 5)).toMatchObject({ status: 'victory', stars: 3 });
  });

  it('does not count escaping or crashing probes', () => {
    expect(puzzle.isHolding!(withProbe(9))).toBe(false);
    expect(puzzle.isHolding!(withProbe(1))).toBe(false);
  });
});

describe('puzzle 2', () => {
  const puzzle = PUZZLE_MISSIONS[1];

  it.each([
    ['L4', 1],
    ['L5', -1],
  ] as const)('can be won at %s', (point, side) => {
    const engine = new GravityEngine();
    const bodies = puzzle.setup();
    const [e, m] = bodies;
    // The equilateral point turns with the pair around the barycentre
    const x = e.position.x + (m.position.x - e.position.x) / 2;
    const y = (side * (m.position.x - e.position.x) * Math.sqrt(3)) / 2;
    const spin = m.velocity.y / m.position.x;
    bodies.push(
      body('probe', { type: 'spacecraft', mass: 0.0005, radius: 0.6, position: { x, y }, velocity: { x: -y * spin, y: x * spin } })
    );
    expect(nearestLagrangePoint(e, m, bodies[2])).toMatchObject({ point });
    for (let i = 0; i < 6 / DT; i++) {
      engine.stepVelocityVerlet(bodies, DT);
      expect(puzzle.isHolding!(bodies)).toBe(true);
    }
    expect(puzzle.evaluate(bodies, 6)).toMatchObject({ status: 'victory' });
  });

  it('finds L1 between the two bodies', () => {
    const [e, m] = puzzle.setup();
    const probe = body('p', { position: { x: e.position.x + 60 * (1 - Math.cbrt(60 / 3000)), y: 0 } });
    const nearest = nearestLagrangePoint(e, m, probe);
    expect(nearest.point).toBe('L1');
    expect(nearest.distance).toBeCloseTo(0);
  });
});

describe('RewindBuffer', () => {
  it('retraces motion smoothly for many seconds and then reports the end', () => {
    const buffer = new RewindBuffer();
    let bodies = [body('a', { velocity: { x: 10, y: 0 } })];
    for (let i = 0; i < 20 / DT; i++) {
      bodies[0].position.x += 10 * DT;
      if (i % 5 === 0) bodies[0].trail.push({ ...bodies[0].position });
      buffer.record(bodies, DT);
    }
    let seconds = 0;
    let previousX = bodies[0].position.x;
    for (;;) {
      const past = buffer.rewind(bodies, DT);
      if (!past) break;
      const x = past[0].position.x;
      expect(x).toBeLessThanOrEqual(previousX + 1e-9);
      expect(previousX - x).toBeLessThan(2);
      expect(past[0].trail.every((p) => p.x <= x + 1e-9)).toBe(true);
      previousX = x;
      bodies = past;
      seconds += DT;
    }
    // 20 s of history at 2x speed
    expect(seconds).toBeGreaterThan(9);
    expect(seconds).toBeLessThan(11);
    expect(previousX).toBeLessThan(1);
  });

  it('forgets everything when cleared', () => {
    const buffer = new RewindBuffer();
    buffer.record([body('a')], 1);
    buffer.clear();
    expect(buffer.rewind([body('a')], DT)).toBeNull();
  });
});

describe('sharing', () => {
  const state: SharedUniverseState = {
    v: 1,
    mode: 'sandbox',
    bodies: [sun(), earth()],
    selectedBodyId: 'earth',
    timeScale: 1,
    showTrajectories: true,
    showSpacetimeGrid: true,
    showVelocityVectors: false,
  };

  it('never puts the private app address in what gets shared from Android', async () => {
    const { code, url } = await buildShareableUniverse(state, true);
    expect(url ?? '').not.toContain('localhost');
    expect(code).toMatch(/^(z1|j1)\./);
  });

  it('opens from a bare code, a link or a whole message', async () => {
    const { code } = await buildShareableUniverse(state, true);
    const pasted = [code, `https://example.com/?u=${code}`, `Look at this!\nGet the app\n${code}\n`];
    for (const text of pasted) {
      const found = extractUniverseCode(text);
      expect(found).toBe(code);
      const decoded = await decodeUniverseState(found!);
      expect(decoded?.bodies.map((b) => b.id)).toEqual(['sun', 'earth']);
    }
    expect(extractUniverseCode('hello')).toBeNull();
  });
});
