import { describe, expect, it } from 'vitest';
import { createDailyChallenge, DailyChallenge, dayNumber, toDateKey } from '../data/dailyChallenge';
import { GravityEngine } from '../engine/GravityEngine';
import { CelestialBodyData } from '../types';

const DT = 1 / 60;

function launch(c: DailyChallenge, angle: number, distance: number, speed: number, id: number): CelestialBodyData {
  const isPlanet = c.launchType === 'terrestrial';
  return {
    ...c.setup()[0],
    id: `launched_${id}`,
    type: c.launchType,
    mass: isPlanet ? 1 : 0.0005,
    radius: isPlanet ? 1.45 : 0.6,
    rings: undefined,
    position: { x: Math.cos(angle) * distance, y: Math.sin(angle) * distance },
    velocity: { x: -Math.sin(angle) * speed, y: Math.cos(angle) * speed },
  };
}

/** Plays a challenge the way the app does, and returns the stars won (0 = not won). */
function play(c: DailyChallenge, launches: CelestialBodyData[], seconds: number): number {
  const engine = new GravityEngine();
  const bodies = [...c.setup(), ...launches];
  let elapsed = 0;
  for (let time = 0; time < seconds; time += DT) {
    engine.stepVelocityVerlet(bodies, DT);
    engine.resolveCollisions(bodies);
    elapsed = !c.isHolding || c.isHolding(bodies) ? elapsed + DT : 0;
    const result = c.evaluate(bodies, elapsed);
    if (result.status === 'victory') return result.stars;
  }
  return 0;
}

function bestStars(c: DailyChallenge): number {
  const center = c.setup()[0];
  const circular = (d: number) => Math.sqrt(center.mass / d);
  switch (c.title) {
    case 'Perfect Circle':
      return play(c, [launch(c, 0, 30, circular(30), 1)], 12);
    case 'The Just-Right Zone': {
      const zone = new GravityEngine().computeHabitableZone(center);
      const d = (zone.inner + zone.outer) / 2;
      return play(c, [launch(c, 0, d, circular(d), 1)], 12);
    }
    case 'Busy Skies': {
      const count = Number(c.targetObjective.params?.count);
      return play(c, Array.from({ length: count }, (_, i) => launch(c, i * 2, 26 + i * 8, circular(26 + i * 8), i)), 12);
    }
    default: {
      let best = 0;
      for (let i = 0; i < 24 && best < 3; i++) {
        const shot = launch(c, (i * Math.PI) / 12, 80, 0, 1);
        shot.velocity = { x: (-shot.position.x / 80) * 4, y: (-shot.position.y / 80) * 4 };
        // Aim at the target's own orbit rather than the planet in the middle
        const side = Math.asin(Math.min(0.9, Math.hypot(c.setup()[1].position.x, c.setup()[1].position.y) / 80));
        const [vx, vy] = [shot.velocity.x * 3, shot.velocity.y * 3];
        shot.velocity = {
          x: vx * Math.cos(side) - vy * Math.sin(side),
          y: vx * Math.sin(side) + vy * Math.cos(side),
        };
        best = Math.max(best, play(c, [shot], 12));
      }
      return best;
    }
  }
}

const days = (from: number, count: number) =>
  Array.from({ length: count }, (_, i) => new Date((from + i) * 86400000).toISOString().slice(0, 10));

describe('daily challenge', () => {
  it('can be won with 3 stars on every one of 80 days', () => {
    const failed = days(dayNumber('2026-12-20'), 80).filter((d) => bestStars(createDailyChallenge(d)) !== 3);
    expect(failed).toEqual([]);
  }, 60000);

  it('is never won without launching anything', () => {
    for (const d of days(dayNumber('2027-01-01'), 8)) expect([d, play(createDailyChallenge(d), [], 15)]).toEqual([d, 0]);
  });

  it('is the same all day and different the next day', () => {
    const describeDay = (d: string) => JSON.stringify([createDailyChallenge(d), createDailyChallenge(d).setup()]);
    expect(describeDay('2027-01-01')).toBe(describeDay('2027-01-01'));
    expect(createDailyChallenge('2027-01-01').title).not.toBe(createDailyChallenge('2027-01-02').title);
    expect(toDateKey(new Date(2027, 0, 5, 23, 59))).toBe('2027-01-05');
  });
});
