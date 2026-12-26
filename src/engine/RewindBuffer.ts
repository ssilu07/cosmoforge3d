// ============================================================================
// CosmoForge Web: Rewind History
// Records body states at a fixed rate and plays them back smoothly in reverse.
// ============================================================================

import { CelestialBodyData, Vector2D } from '../types';

const SNAPSHOTS_PER_SECOND = 15;
const HISTORY_SECONDS = 30;
/** How much faster than real time the history plays back. */
const PLAYBACK_SPEED = 2;

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export class RewindBuffer {
  private snapshots: CelestialBodyData[][] = [];
  private sinceLastSnapshot = Infinity;
  /** The later of the two snapshots being blended while rewinding. */
  private head: CelestialBodyData[] | null = null;
  private phase = 0;

  clear(): void {
    this.snapshots = [];
    this.sinceLastSnapshot = Infinity;
    this.head = null;
    this.phase = 0;
  }

  /** Call every frame while time runs forward; `dt` is real seconds. */
  record(bodies: CelestialBodyData[], dt: number): void {
    this.head = null;
    this.phase = 0;
    this.sinceLastSnapshot += dt;
    if (this.sinceLastSnapshot < 1 / SNAPSHOTS_PER_SECOND) return;
    this.sinceLastSnapshot = 0;
    this.snapshots.push(
      bodies.map((b) => ({ ...b, position: { ...b.position }, velocity: { ...b.velocity }, trail: [] }))
    );
    if (this.snapshots.length > SNAPSHOTS_PER_SECOND * HISTORY_SECONDS) this.snapshots.shift();
  }

  /** Steps back by `dt` real seconds from `current`; returns null once the history has run out. */
  rewind(current: CelestialBodyData[], dt: number): CelestialBodyData[] | null {
    if (!this.head) this.head = this.snapshots.pop() ?? null;
    if (!this.head) return null;

    this.phase += dt * SNAPSHOTS_PER_SECOND * PLAYBACK_SPEED;
    while (this.phase >= 1 && this.snapshots.length > 0) {
      this.head = this.snapshots.pop()!;
      this.phase -= 1;
    }
    const earlier = this.snapshots[this.snapshots.length - 1];
    if (!earlier && this.phase >= 1) return null;

    return this.head.map((b) => {
      const past = earlier?.find((p) => p.id === b.id);
      // At high time warp a body turns too far between snapshots for a straight blend to look right
      const canBlend =
        past !== undefined && past.velocity.x * b.velocity.x + past.velocity.y * b.velocity.y >= 0;
      const position = canBlend
        ? {
            x: lerp(b.position.x, past.position.x, this.phase),
            y: lerp(b.position.y, past.position.y, this.phase),
          }
        : { ...b.position };
      const live = current.find((c) => c.id === b.id);
      return {
        ...b,
        position,
        velocity: { ...b.velocity },
        spinAngle: canBlend ? lerp(b.spinAngle, past.spinAngle, this.phase) : b.spinAngle,
        trail: live ? trimFutureTrail(live.trail, position, b.velocity) : [],
      };
    });
  }
}

/** Drops the trail points that lie ahead of a body which has been moved back in time. */
function trimFutureTrail(trail: Vector2D[], position: Vector2D, velocity: Vector2D): Vector2D[] {
  let end = trail.length;
  while (end > 0) {
    const p = trail[end - 1];
    if ((p.x - position.x) * velocity.x + (p.y - position.y) * velocity.y <= 0) break;
    end--;
  }
  return trail.slice(0, end);
}
