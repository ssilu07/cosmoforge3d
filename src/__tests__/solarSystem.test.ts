import { describe, expect, it } from 'vitest';
import { createSolarSystem, realFactsFor } from '../data/solarSystem';
import { GravityEngine } from '../engine/GravityEngine';

describe('Solar System', () => {
  it('has the Sun, eight planets and the Moon, each with real facts', () => {
    const bodies = createSolarSystem(new GravityEngine());
    expect(bodies.map((b) => b.name)).toEqual([
      'Sun', 'Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Moon',
    ]);
    for (const b of bodies) expect(realFactsFor(b)).not.toBeNull();
    expect(realFactsFor({ ...bodies[0], type: 'pulsar' })).toBeNull();
    expect(realFactsFor({ ...bodies[1], id: 'body_1' })).toBeNull();
  });

  it('stays intact and in order for ten minutes', () => {
    const engine = new GravityEngine();
    const bodies = createSolarSystem(engine);
    const start = bodies.map((b) => Math.hypot(b.position.x, b.position.y));
    let disrupted = false;
    let worst = 0;
    for (let i = 0; i < 600 * 60; i++) {
      engine.stepVelocityVerlet(bodies, 1 / 60);
      engine.resolveCollisions(bodies, () => (disrupted = true));
      engine.evaluateRocheDisruptions(bodies, () => (disrupted = true));
      for (let k = 1; k < 9 && !disrupted; k++) {
        const r = Math.hypot(bodies[k].position.x - bodies[0].position.x, bodies[k].position.y - bodies[0].position.y);
        worst = Math.max(worst, Math.abs(r / start[k] - 1));
      }
    }
    expect(disrupted).toBe(false);
    expect(bodies).toHaveLength(10);
    expect(worst).toBeLessThan(0.15);
  }, 60000);

  it('has room for a moon around the outer planets', () => {
    const engine = new GravityEngine();
    const bodies = createSolarSystem(engine);
    for (const id of ['mars', 'jupiter', 'saturn', 'uranus', 'neptune']) {
      const parent = bodies.find((b) => b.id === id)!;
      expect(engine.createStableMoon(parent, bodies, { id: 'm', name: 'M', color: '#fff' }), id).not.toBeNull();
    }
  });
});
