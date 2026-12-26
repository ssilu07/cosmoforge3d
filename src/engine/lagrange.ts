import { CelestialBodyData, Vector2D } from '../types';

export type LagrangePoint = 'L1' | 'L4' | 'L5';

/** The closest of L1, L4 and L5 of a two-body pair to `probe`, and how far away it is. */
export function nearestLagrangePoint(
  primary: CelestialBodyData,
  secondary: CelestialBodyData,
  probe: CelestialBodyData
): { point: LagrangePoint; distance: number } {
  const dx = secondary.position.x - primary.position.x;
  const dy = secondary.position.y - primary.position.y;
  // L4 leads the secondary by 60 degrees along its orbit, L5 trails it
  const vx = secondary.velocity.x - primary.velocity.x;
  const vy = secondary.velocity.y - primary.velocity.y;
  const lead = dx * vy - dy * vx >= 0 ? 1 : -1;
  const l1 = 1 - Math.cbrt(secondary.mass / (3 * primary.mass));
  const triangle = (side: number): Vector2D => {
    const sin = (side * Math.sqrt(3)) / 2;
    return { x: dx * 0.5 - dy * sin, y: dx * sin + dy * 0.5 };
  };
  const offsets: [LagrangePoint, Vector2D][] = [
    ['L1', { x: dx * l1, y: dy * l1 }],
    ['L4', triangle(lead)],
    ['L5', triangle(-lead)],
  ];
  const [first, ...rest] = offsets.map(([point, o]) => ({
    point,
    distance: Math.hypot(
      probe.position.x - primary.position.x - o.x,
      probe.position.y - primary.position.y - o.y
    ),
  }));
  return rest.reduce((best, p) => (p.distance < best.distance ? p : best), first);
}
