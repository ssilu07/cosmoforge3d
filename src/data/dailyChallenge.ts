// ============================================================================
// CosmoForge: One new challenge every day, free for everyone
// Built from the date alone, so it needs no server and everyone gets the same one.
// ============================================================================

import { GravityEngine } from '../engine/GravityEngine';
import { Message, msg } from '../i18n';
import { BodyType, CelestialBodyData, PuzzleMission } from '../types';

export interface DailyChallenge extends Omit<PuzzleMission, 'targetObjective'> {
  /** Local date as YYYY-MM-DD */
  dateKey: string;
  targetObjective: Message;
  /** What the slingshot launches */
  launchType: BodyType;
  showHabitableZone: boolean;
}

export function toDateKey(date: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** Days since 1970 for a date key. Uses UTC so that clock changes never skip or repeat a day. */
export function dayNumber(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
}

type Result = ReturnType<PuzzleMission['evaluate']>;
const waiting = (feedback: Message, progress = 0): Result => ({ status: 'in_progress', stars: 0, progress, feedback });
const won = (stars: number, feedback: Message): Result => ({ status: 'victory', stars, progress: 1, feedback });
const starsForLaunches = (launches: number) => (launches <= 1 ? 3 : launches === 2 ? 2 : 1);

function makeBody(
  id: string,
  name: string,
  type: BodyType,
  mass: number,
  radius: number,
  color: string,
  temperature: number,
  over: Partial<CelestialBodyData> = {}
): CelestialBodyData {
  return {
    id,
    name,
    type,
    mass,
    radius,
    position: { x: 0, y: 0 },
    velocity: { x: 0, y: 0 },
    color,
    trail: [],
    temperature,
    coreFuel: type === 'star' ? 1 : 0,
    spinAngle: 0,
    spinSpeed: 0.05,
    isDestroyed: false,
    ...over,
  };
}

const PLANETS: [name: string, type: BodyType, radius: number, color: string, temperature: number][] = [
  ['Earth', 'terrestrial', 6.5, '#38bdf8', 288],
  ['Mars', 'terrestrial', 6, '#ef4444', 210],
  ['Jupiter', 'gas_giant', 8, '#fb923c', 165],
  ['Venus', 'terrestrial', 6.5, '#eab308', 737],
  ['Saturn', 'gas_giant', 7.5, '#fde047', 134],
];

/** Shape of a body's orbit around the center (G = 1); null if it escapes or would hit the surface. */
function safeOrbit(body: CelestialBodyData, center: CelestialBodyData): { eccentricity: number } | null {
  const dx = body.position.x - center.position.x;
  const dy = body.position.y - center.position.y;
  const vx = body.velocity.x - center.velocity.x;
  const vy = body.velocity.y - center.velocity.y;
  const mu = center.mass + body.mass;
  const h = dx * vy - dy * vx;
  const energy = 0.5 * (vx * vx + vy * vy) - mu / Math.hypot(dx, dy);
  if (energy >= 0) return null;
  const eccentricity = Math.sqrt(Math.max(0, 1 + (2 * energy * h * h) / (mu * mu)));
  const closest = (h * h) / (mu * (1 + eccentricity));
  return closest > center.radius + body.radius ? { eccentricity } : null;
}

const zoneEngine = new GravityEngine();

export function createDailyChallenge(dateKey: string): DailyChallenge {
  const day = dayNumber(dateKey);
  // Small fixed scramble of the day, for variety that is the same on every device
  const pick = (salt: number, count: number) => {
    const x = Math.sin(day * 12.9898 + salt * 78.233) * 43758.5453;
    return Math.floor((x - Math.floor(x)) * count);
  };

  const [name, type, radius, color, temperature] = PLANETS[pick(1, PLANETS.length)];
  const mass = 800 + pick(2, 5) * 100;
  const planet = () =>
    makeBody(`daily_${name.toLowerCase()}`, name, type, mass, radius, color, temperature, {
      ...(name === 'Saturn' ? { rings: { innerRadius: radius * 1.4, outerRadius: radius * 2.3, color: '#fef08a' } } : {}),
    });
  const common = { id: `daily_${dateKey}`, dateKey, showHabitableZone: false, launchType: 'spacecraft' as BodyType };
  const flying = (bodies: CelestialBodyData[], from: number) => bodies.slice(from).filter((b) => !b.isDestroyed);

  switch (day % 4) {
    case 0: {
      const seconds = 6 + pick(3, 4);
      const current = (bodies: CelestialBodyData[]) => {
        const probe = flying(bodies, 1).pop();
        return probe && !bodies[0].isDestroyed ? { probe, orbit: safeOrbit(probe, bodies[0]) } : null;
      };
      return {
        ...common,
        title: 'Perfect Circle',
        description: 'Launch a probe so that it circles the planet. A rounder circle earns more stars.',
        targetObjective: msg('Keep it circling for {n} seconds.', { n: seconds }),
        setup: () => [planet()],
        isHolding: (bodies) => Boolean(bodies.length > 1 && current(bodies)?.orbit),
        evaluate: (bodies, elapsed) => {
          if (bodies.length < 2) return waiting(msg('Pull back beside the planet and let go to launch.'));
          const now = current(bodies);
          if (!now) return waiting(msg('It crashed. Launch another one!'));
          if (!now.orbit) return waiting(msg('It will crash or fly away. Try another launch!'));
          if (elapsed < seconds) {
            return waiting(msg('Circling... {percent}%', { percent: Math.floor((elapsed / seconds) * 100) }), elapsed / seconds);
          }
          const e = now.orbit.eccentricity;
          return won(e <= 0.12 ? 3 : e <= 0.35 ? 2 : 1, msg('Great launch! Your probe is in orbit.'));
        },
      };
    }

    case 1: {
      const seconds = 6 + pick(3, 3);
      const star = () => makeBody('daily_sun', 'Sun', 'star', 2000 + pick(4, 4) * 400, 6.5, '#f59e0b', 5778);
      const zone = zoneEngine.computeHabitableZone(star());
      const isInside = (b: CelestialBodyData, center: CelestialBodyData) => {
        const d = Math.hypot(b.position.x - center.position.x, b.position.y - center.position.y);
        return d >= zone.inner && d <= zone.outer;
      };
      const current = (bodies: CelestialBodyData[]) => flying(bodies, 1).pop();
      return {
        ...common,
        launchType: 'terrestrial',
        showHabitableZone: true,
        title: 'The Just-Right Zone',
        description: 'Launch a planet into the green zone, where water can stay liquid.',
        targetObjective: msg('Stay in the green zone for {n} seconds.', { n: seconds }),
        setup: () => [star()],
        isHolding: (bodies) => {
          const world = current(bodies);
          return Boolean(world && isInside(world, bodies[0]));
        },
        evaluate: (bodies, elapsed) => {
          if (bodies.length < 2) return waiting(msg('Start inside the green zone and launch sideways.'));
          const world = current(bodies);
          if (!world) return waiting(msg('It crashed. Launch another one!'));
          if (!isInside(world, bodies[0])) return waiting(msg('Outside the green zone. Try another launch!'));
          if (elapsed < seconds) {
            return waiting(msg('In the zone... {percent}%', { percent: Math.floor((elapsed / seconds) * 100) }), elapsed / seconds);
          }
          return won(starsForLaunches(bodies.length - 1), msg('Just right! This world could have oceans.'));
        },
      };
    }

    case 2: {
      const distance = 44 + pick(3, 4) * 5;
      const start = pick(4, 12) * (Math.PI / 6);
      const targetMass = 20;
      return {
        ...common,
        title: 'Moving Target',
        description: 'Hit the small world with a probe. It is moving, so aim ahead of it!',
        targetObjective: msg('Fewer launches earn more stars.'),
        setup: () => {
          const speed = Math.sqrt((mass + targetMass) / distance);
          return [
            planet(),
            makeBody('daily_target_mercury', 'Target', 'terrestrial', targetMass, 4.5, '#cbd5e1', 300, {
              position: { x: Math.cos(start) * distance, y: Math.sin(start) * distance },
              velocity: { x: -Math.sin(start) * speed, y: Math.cos(start) * speed },
            }),
          ];
        },
        evaluate: (bodies) => {
          const launches = bodies.length - 2;
          const target = bodies[1];
          if (!target || launches < 1) return waiting(msg('Pull back and let go to launch at the target.'));
          // A lighter probe merges into the target; a heavier one absorbs it
          if (target.isDestroyed || target.mass > targetMass) {
            return won(starsForLaunches(launches), msg('Bullseye! You needed {n} launches.', { n: launches }));
          }
          return waiting(
            flying(bodies, 2).length > 0 ? msg('On its way...') : msg('Missed! Aim a little ahead and launch again.')
          );
        },
      };
    }

    default: {
      const count = 2 + pick(3, 2);
      const seconds = 5;
      const orbiting = (bodies: CelestialBodyData[]) =>
        bodies[0].isDestroyed ? 0 : flying(bodies, 1).filter((b) => safeOrbit(b, bodies[0])).length;
      return {
        ...common,
        title: 'Busy Skies',
        description: 'Get several probes circling the planet at the same time.',
        targetObjective: msg('Keep {count} probes circling for {n} seconds.', { count, n: seconds }),
        setup: () => [planet()],
        isHolding: (bodies) => bodies.length > count && orbiting(bodies) >= count,
        evaluate: (bodies, elapsed) => {
          if (bodies.length < 2) return waiting(msg('Pull back beside the planet and let go to launch.'));
          const n = orbiting(bodies);
          if (n < count) return waiting(msg('{n} of {count} probes circling. Launch more!', { n, count }));
          if (elapsed < seconds) {
            return waiting(msg('Circling... {percent}%', { percent: Math.floor((elapsed / seconds) * 100) }), elapsed / seconds);
          }
          const spare = bodies.length - 1 - count;
          return won(spare <= 0 ? 3 : spare === 1 ? 2 : 1, msg('Well done! The sky is full of your probes.'));
        },
      };
    }
  }
}
