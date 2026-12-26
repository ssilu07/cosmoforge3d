// ============================================================================
// CosmoForge Web: Symplectic Gravity & Keplerian Orbit Engine
// Conforms to Technical Specifications Section 1, 2, 3
// ============================================================================

import {
  CelestialBodyData,
  ConicOrbitElements,
  DeltaVDirection,
  HabitabilityAssessment,
  ImpactDetails,
  Vector2D,
} from '../types';

/** Moon radius relative to its parent. Kept small so several moons can share a planet without scattering each other. */
const MOON_SCALE = 0.02;

/** How much a fully molten surface adds to a body's temperature (K). */
const MOLTEN_HEAT_KELVIN = 2200;

/** Seconds of simulated time for impact heat to drop to about a third. */
const COOLING_SECONDS = 11;

/** Temperature including what is left of any impact heat. */
export function surfaceTemperature(body: CelestialBodyData): number {
  return body.temperature + (body.impactHeat ?? 0) * MOLTEN_HEAT_KELVIN;
}

/** Stars that light and warm the worlds around them. */
export function isShiningStar(body: CelestialBodyData): boolean {
  return (
    body.type === 'star' || body.type === 'hypergiant' || body.type === 'red_dwarf' || body.type === 'white_dwarf'
  );
}

export class GravityEngine {
  public G: number = 1.0;
  public softening: number = 0.05; // Plummer epsilon
  public c: number = 50.0; // Speed of light in simulation units

  // Reusable flat scratch buffers for zero-allocation Velocity Verlet integration
  private accCapacity: number = 32;
  private accX0: Float64Array = new Float64Array(32);
  private accY0: Float64Array = new Float64Array(32);
  private accX1: Float64Array = new Float64Array(32);
  private accY1: Float64Array = new Float64Array(32);

  private ensureAccCapacity(n: number): void {
    if (n <= this.accCapacity) return;
    let nextCap = this.accCapacity;
    while (nextCap < n) nextCap *= 2;
    this.accCapacity = nextCap;
    this.accX0 = new Float64Array(nextCap);
    this.accY0 = new Float64Array(nextCap);
    this.accX1 = new Float64Array(nextCap);
    this.accY1 = new Float64Array(nextCap);
  }

  /**
   * Computes gravitational accelerations into pre-allocated flat Float64Arrays.
   */
  private computeAccelerationsInto(
    bodies: CelestialBodyData[],
    outX: Float64Array,
    outY: Float64Array
  ): void {
    const n = bodies.length;
    for (let i = 0; i < n; i++) {
      outX[i] = 0;
      outY[i] = 0;
    }
    const epsSqr = this.softening * this.softening;
    const G = this.G;

    for (let i = 0; i < n; i++) {
      const b1 = bodies[i];
      if (b1.isDestroyed) continue;
      const x1 = b1.position.x;
      const y1 = b1.position.y;
      const m1 = b1.mass;

      for (let j = i + 1; j < n; j++) {
        const b2 = bodies[j];
        if (b2.isDestroyed) continue;

        const dx = b2.position.x - x1;
        const dy = b2.position.y - y1;
        const r2 = dx * dx + dy * dy + epsSqr;
        const dist = Math.sqrt(r2);
        const fOverR = G / (r2 * dist);

        const fx = dx * fOverR;
        const fy = dy * fOverR;
        const m2 = b2.mass;

        outX[i] += fx * m2;
        outY[i] += fy * m2;

        outX[j] -= fx * m1;
        outY[j] -= fy * m1;
      }
    }
  }

  /**
   * Calculates gravitational acceleration on a target body from all other bodies.
   */
  public computeAccelerations(bodies: CelestialBodyData[]): Vector2D[] {
    const n = bodies.length;
    this.ensureAccCapacity(n);
    this.computeAccelerationsInto(bodies, this.accX0, this.accY0);
    const accels: Vector2D[] = new Array(n);
    for (let i = 0; i < n; i++) {
      accels[i] = { x: this.accX0[i], y: this.accY0[i] };
    }
    return accels;
  }

  /**
   * Symplectic Velocity Verlet Integrator Step with Sub-Stepping:
   * x(t + dt) = x(t) + v(t)*dt + 0.5 * a(t) * dt^2
   * v(t + dt) = v(t) + 0.5 * (a(t) + a(t + dt)) * dt
   */
  public stepVelocityVerlet(bodies: CelestialBodyData[], dt: number): void {
    const n = bodies.length;
    if (n === 0 || dt === 0) return;

    const clampedDt = Math.max(-0.5, Math.min(0.5, dt));
    const maxSubDt = 0.012;
    const steps = Math.min(32, Math.max(1, Math.ceil(Math.abs(clampedDt) / maxSubDt)));
    const subDt = clampedDt / steps;
    const halfSubDt = 0.5 * subDt;
    const halfSubDtSq = 0.5 * subDt * subDt;

    this.ensureAccCapacity(n);
    const ax0 = this.accX0;
    const ay0 = this.accY0;
    const ax1 = this.accX1;
    const ay1 = this.accY1;

    for (let s = 0; s < steps; s++) {
      // Step 1: Initial accelerations a(t)
      this.computeAccelerationsInto(bodies, ax0, ay0);

      // Step 2: Update positions x(t + subDt)
      for (let i = 0; i < n; i++) {
        const b = bodies[i];
        if (b.isDestroyed) continue;

        b.position.x += b.velocity.x * subDt + ax0[i] * halfSubDtSq;
        b.position.y += b.velocity.y * subDt + ay0[i] * halfSubDtSq;
      }

      // Step 3: Compute new accelerations a(t + subDt)
      this.computeAccelerationsInto(bodies, ax1, ay1);

      // Step 4: Update velocities v(t + subDt)
      for (let i = 0; i < n; i++) {
        const b = bodies[i];
        if (b.isDestroyed) continue;

        b.velocity.x += (ax0[i] + ax1[i]) * halfSubDt;
        b.velocity.y += (ay0[i] + ay1[i]) * halfSubDt;
      }
    }

    // Update rotational spin & trail history once per frame (distance-gated + object reuse)
    const spinDt = Math.min(Math.abs(clampedDt), 0.05) * (clampedDt < 0 ? -1 : 1);
    for (let i = 0; i < n; i++) {
      const b = bodies[i];
      if (b.isDestroyed) continue;

      b.spinAngle += b.spinSpeed * spinDt;

      if (!b.trail) b.trail = [];
      const len = b.trail.length;
      if (len > 0) {
        const last = b.trail[len - 1];
        const dx = b.position.x - last.x;
        const dy = b.position.y - last.y;
        if (dx * dx + dy * dy <= 0.25) continue;
      }

      if (len >= 110) {
        const reused = b.trail.shift()!;
        reused.x = b.position.x;
        reused.y = b.position.y;
        b.trail.push(reused);
      } else {
        b.trail.push({ x: b.position.x, y: b.position.y });
      }
    }
  }

  /**
   * Computes analytical osculating Keplerian orbital elements (conic section).
   */
  public calculateOsculatingElements(
    body: CelestialBodyData,
    attractor: CelestialBodyData
  ): ConicOrbitElements {
    const rx = body.position.x - attractor.position.x;
    const ry = body.position.y - attractor.position.y;
    const vx = body.velocity.x - attractor.velocity.x;
    const vy = body.velocity.y - attractor.velocity.y;

    const r = Math.sqrt(rx * rx + ry * ry);
    const vSqr = vx * vx + vy * vy;
    const mu = this.G * (attractor.mass + body.mass);

    if (r < 1e-6 || mu < 1e-12) {
      return {
        semiMajorAxis: r,
        eccentricity: 0,
        periapsisDistance: r,
        apoapsisDistance: r,
        orbitalPeriod: 0,
        specificEnergy: 0,
        type: 'Circular',
      };
    }

    // Specific orbital energy: E = v^2/2 - mu/r
    const specificEnergy = 0.5 * vSqr - mu / r;

    // Relative specific angular momentum h = r x v (Z component in 2D)
    const h = rx * vy - ry * vx;
    const hSqr = h * h;

    // Eccentricity: e = sqrt(1 + 2 * E * h^2 / mu^2)
    const eTerm = 1.0 + (2.0 * specificEnergy * hSqr) / (mu * mu);
    const ecc = Math.sqrt(Math.max(0.0, eTerm));

    let a: number;
    let rPeri: number;
    let rApo: number;
    let period: number;
    let type: ConicOrbitElements['type'];

    if (ecc < 1e-4) {
      type = 'Circular';
      a = r;
      rPeri = r;
      rApo = r;
      period = 2.0 * Math.PI * Math.sqrt((a * a * a) / mu);
    } else if (ecc < 1.0 - 1e-4) {
      type = 'Elliptical';
      a = -mu / (2.0 * specificEnergy);
      rPeri = a * (1.0 - ecc);
      rApo = a * (1.0 + ecc);
      period = a > 0 ? 2.0 * Math.PI * Math.sqrt((a * a * a) / mu) : Infinity;
    } else if (Math.abs(ecc - 1.0) <= 1e-4) {
      type = 'Parabolic';
      a = Infinity;
      rPeri = hSqr / (2.0 * mu);
      rApo = Infinity;
      period = Infinity;
    } else {
      type = 'Hyperbolic';
      a = specificEnergy > 1e-9 ? -mu / (2.0 * specificEnergy) : Infinity;
      rPeri = Math.abs(a) * (ecc - 1.0);
      rApo = Infinity;
      period = Infinity;
    }

    return {
      semiMajorAxis: a,
      eccentricity: ecc,
      periapsisDistance: rPeri,
      apoapsisDistance: rApo,
      orbitalPeriod: period,
      specificEnergy,
      type,
    };
  }

  /**
   * Zero-allocation forward trajectory predictor writing directly into a flat Float32Array
   * as interleaved (x, yVal, z) triplets. Returns the number of vertices written.
   */
  public predictForwardTrajectoryInto(
    target: CelestialBodyData,
    allBodies: CelestialBodyData[],
    outBuffer: Float32Array,
    maxSteps: number = 300,
    dt: number = 0.04,
    yVal: number = 0.2,
    startVertexOffset: number = 0
  ): number {
    let curX = target.position.x;
    let curY = target.position.y;
    let curVx = target.velocity.x;
    let curVy = target.velocity.y;
    const epsSqr = this.softening * this.softening;
    const G = this.G;
    const maxVertices = Math.floor(outBuffer.length / 3);
    const steps = Math.min(maxSteps, Math.max(0, maxVertices - startVertexOffset));
    const n = allBodies.length;
    const targetId = target.id;

    for (let s = 0; s < steps; s++) {
      let ax = 0;
      let ay = 0;

      for (let i = 0; i < n; i++) {
        const other = allBodies[i];
        if (other.id === targetId || other.isDestroyed) continue;

        const dx = other.position.x - curX;
        const dy = other.position.y - curY;
        const distSqr = dx * dx + dy * dy + epsSqr;
        const fOverR = (G * other.mass) / (distSqr * Math.sqrt(distSqr));

        ax += dx * fOverR;
        ay += dy * fOverR;
      }

      curVx += ax * dt;
      curVy += ay * dt;
      curX += curVx * dt;
      curY += curVy * dt;

      const o = (startVertexOffset + s) * 3;
      outBuffer[o] = curX;
      outBuffer[o + 1] = yVal;
      outBuffer[o + 2] = curY;
    }

    return startVertexOffset + steps;
  }

  /**
   * Predicts forward ghost trajectory coordinates up to maxSteps (500 steps)
   * without mutating live world states.
   */
  public predictForwardTrajectory(
    target: CelestialBodyData,
    allBodies: CelestialBodyData[],
    maxSteps: number = 300,
    dt: number = 0.04
  ): Vector2D[] {
    const points: Vector2D[] = new Array(maxSteps);
    let curX = target.position.x;
    let curY = target.position.y;
    let curVx = target.velocity.x;
    let curVy = target.velocity.y;
    const epsSqr = this.softening * this.softening;
    const G = this.G;
    const n = allBodies.length;
    const targetId = target.id;

    for (let s = 0; s < maxSteps; s++) {
      let ax = 0;
      let ay = 0;

      for (let i = 0; i < n; i++) {
        const other = allBodies[i];
        if (other.id === targetId || other.isDestroyed) continue;

        const dx = other.position.x - curX;
        const dy = other.position.y - curY;
        const distSqr = dx * dx + dy * dy + epsSqr;
        const fOverR = (G * other.mass) / (distSqr * Math.sqrt(distSqr));

        ax += dx * fOverR;
        ay += dy * fOverR;
      }

      curVx += ax * dt;
      curVy += ay * dt;
      curX += curVx * dt;
      curY += curVy * dt;

      points[s] = { x: curX, y: curY };
    }

    return points;
  }

  /**
   * Detects and resolves perfectly inelastic collisions conserving linear momentum.
   */
  public resolveCollisions(
    bodies: CelestialBodyData[],
    onCollision?: (primary: CelestialBodyData, secondary: CelestialBodyData, impact: ImpactDetails) => void
  ): void {
    const n = bodies.length;

    for (let i = 0; i < n; i++) {
      const b1 = bodies[i];
      if (b1.isDestroyed) continue;

      for (let j = i + 1; j < n; j++) {
        const b2 = bodies[j];
        if (b2.isDestroyed) continue;

        const dx = b2.position.x - b1.position.x;
        const dy = b2.position.y - b1.position.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const contactDist = b1.radius + b2.radius;

        if (dist <= contactDist) {
          const primary = b1.mass >= b2.mass ? b1 : b2;
          const secondary = b1.mass >= b2.mass ? b2 : b1;

          const totalM = primary.mass + secondary.mass;
          const vMerged: Vector2D = {
            x: (primary.mass * primary.velocity.x + secondary.mass * secondary.velocity.x) / totalM,
            y: (primary.mass * primary.velocity.y + secondary.mass * secondary.velocity.y) / totalM,
          };

          const impact: ImpactDetails = {
            angle: Math.atan2(secondary.position.y - primary.position.y, secondary.position.x - primary.position.x),
            heat: this.calculateImpactHeat(primary, secondary),
          };

          // Merged radius scales by volume
          primary.radius = Math.cbrt(Math.pow(primary.radius, 3) + Math.pow(secondary.radius, 3));
          primary.mass = totalM;
          primary.velocity = vMerged;

          secondary.isDestroyed = true;

          // Nothing that falls into a black hole can warm it
          if (primary.type !== 'black_hole') {
            const remaining = primary.impactHeat ?? 0;
            if (impact.heat >= remaining) {
              primary.impactAngle = impact.angle;
              primary.impactSpin = primary.spinAngle;
            }
            primary.impactHeat = Math.min(1, remaining + impact.heat);
          }

          onCollision?.(primary, secondary, impact);
        }
      }
    }
  }

  /**
   * How strongly a collision heats the merged body, from 0 to 1: the kinetic energy lost in the
   * crash compared with the energy holding the body together. The cube root keeps small hits visible.
   */
  public calculateImpactHeat(primary: CelestialBodyData, secondary: CelestialBodyData): number {
    const totalM = primary.mass + secondary.mass;
    if (totalM <= 0) return 0;
    const dvx = primary.velocity.x - secondary.velocity.x;
    const dvy = primary.velocity.y - secondary.velocity.y;
    const lostEnergy = (0.5 * primary.mass * secondary.mass * (dvx * dvx + dvy * dvy)) / totalM;
    const bindingEnergy = (0.6 * this.G * totalM * totalM) / Math.max(primary.radius, 0.1);
    return Math.min(1, Math.cbrt(lostEnergy / bindingEnergy));
  }

  /** Lets impact heat radiate away; `dt` is simulated seconds. */
  public coolImpacts(bodies: CelestialBodyData[], dt: number): void {
    const keep = Math.exp(-Math.max(0, dt) / COOLING_SECONDS);
    for (const body of bodies) {
      if (!body.impactHeat) continue;
      const heat = body.impactHeat * keep;
      body.impactHeat = heat < 0.004 ? 0 : heat;
    }
  }

  /**
   * Evaluates fluid Roche limit tidal disruption into planetary rings:
   * d_Roche = 2.44 * R_M * (rho_M / rho_m)^(1/3)
   */
  public evaluateRocheDisruptions(
    bodies: CelestialBodyData[],
    onDisrupted?: (primary: CelestialBodyData, moon: CelestialBodyData) => void
  ): void {
    for (let i = 0; i < bodies.length; i++) {
      const primary = bodies[i];
      if (primary.isDestroyed || primary.radius <= 0) continue;

      for (let j = 0; j < bodies.length; j++) {
        if (i === j) continue;
        const moon = bodies[j];
        // Fluid Roche tidal disruption applies to natural moons & asteroids held together by self-gravity,
        // not rigid tensile-strength spacecraft or stellar/compact bodies.
        if (
          moon.isDestroyed ||
          (moon.type !== 'moon' && moon.type !== 'asteroid') ||
          moon.mass >= primary.mass ||
          moon.radius <= 0
        ) {
          continue;
        }

        const dRoche = this.calculateRocheLimit(primary, moon);
        if (dRoche <= 0) continue;

        const dx = moon.position.x - primary.position.x;
        const dy = moon.position.y - primary.position.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < dRoche && dist > primary.radius && !this.isHeadedForImpact(primary, moon)) {
          moon.isDestroyed = true;
          // Spawn ring on primary
          primary.rings = {
            innerRadius: primary.radius * 1.3,
            outerRadius: dRoche * 1.1,
            color: moon.color || '#94a3b8',
          };
          onDisrupted?.(primary, moon);
        }
      }
    }
  }

  /**
   * True for a body that will strike `primary` before tides have time to pull it apart: an asteroid
   * on a collision course, or a moon thrown in faster than escape speed. Orbiting moons still break up.
   */
  private isHeadedForImpact(primary: CelestialBodyData, body: CelestialBodyData): boolean {
    const rx = body.position.x - primary.position.x;
    const ry = body.position.y - primary.position.y;
    const vx = body.velocity.x - primary.velocity.x;
    const vy = body.velocity.y - primary.velocity.y;
    if (rx * vx + ry * vy >= 0) return false;

    const mu = this.G * (primary.mass + body.mass);
    const energy = (vx * vx + vy * vy) / 2 - mu / Math.hypot(rx, ry);
    if (body.type !== 'asteroid' && energy < 0) return false;

    const spin = rx * vy - ry * vx;
    const eccentricity = Math.sqrt(Math.max(0, 1 + (2 * energy * spin * spin) / (mu * mu)));
    const closestApproach = (spin * spin) / (mu * (1 + eccentricity));
    return closestApproach < primary.radius + body.radius;
  }

  /**
   * Computes fluid Roche limit radius around primary for a given satellite.
   */
  public calculateRocheLimit(primary: CelestialBodyData, satellite: CelestialBodyData): number {
    if (primary.radius <= 0 || satellite.radius <= 0 || satellite.mass <= 0 || primary.mass <= 0) {
      return 0;
    }
    const volP = (4.0 / 3.0) * Math.PI * Math.pow(primary.radius, 3);
    const volM = (4.0 / 3.0) * Math.PI * Math.pow(satellite.radius, 3);
    const rhoP = primary.mass / volP;
    const rhoM = satellite.mass / volM;
    if (rhoM <= 0) return 0;
    return 2.44 * primary.radius * Math.cbrt(rhoP / rhoM);
  }

  /**
   * Places a moon on a long-lived circular orbit around `parent`, or returns null when no such orbit exists.
   * - Orbit stays within 35% of the Hill radius, so heavier bodies cannot strip the moon away.
   * - Density is chosen so the orbit sits safely outside the Roche limit of the parent and heavier bodies.
   */
  public createStableMoon(
    parent: CelestialBodyData,
    bodies: CelestialBodyData[],
    identity: { id: string; name: string; color: string }
  ): CelestialBodyData | null {
    const others = bodies.filter((b) => !b.isDestroyed && b.id !== parent.id);
    const heavier = others
      .filter((b) => b.mass > parent.mass)
      .map((b) => ({
        body: b,
        dist: Math.hypot(b.position.x - parent.position.x, b.position.y - parent.position.y),
      }));

    let hill = Infinity;
    for (const { body, dist } of heavier) {
      hill = Math.min(hill, dist * Math.cbrt(parent.mass / (3 * body.mass)));
    }

    const orbit = Math.min(Math.max(6.0, parent.radius * 3.0), hill * 0.35);
    // Leave clearance above the surface for the orbit's natural eccentricity swings
    const radius = Math.min(parent.radius * MOON_SCALE, (orbit * 0.85 - parent.radius) * 0.9);
    if (radius < parent.radius * MOON_SCALE * 0.5) return null;

    // Invert d_Roche = 2.44 * R * (rhoP / rhoM)^(1/3) to get the minimum safe moon density
    const minDensity = (p: CelestialBodyData, maxRoche: number): number =>
      (p.mass / Math.pow(p.radius, 3)) * Math.pow((2.44 * p.radius) / maxRoche, 3);
    let density = minDensity(parent, orbit * 0.75);
    for (const { body, dist } of heavier) {
      density = Math.max(density, minDensity(body, dist * 0.5));
    }
    const mass = density * Math.pow(radius, 3);

    // Share the orbit with existing moons at a stable 60 degree (Trojan) spacing where possible
    const taken = others
      .filter((b) => b.mass < parent.mass)
      .map((b) => ({ x: b.position.x - parent.position.x, y: b.position.y - parent.position.y }))
      .filter((d) => Math.hypot(d.x, d.y) < orbit * 2)
      .map((d) => Math.atan2(d.y, d.x));
    let angle = 0;
    if (taken.length > 0) {
      let bestClearance = -1;
      for (const base of taken) {
        for (const offset of [Math.PI / 3, -Math.PI / 3]) {
          const candidate = base + offset;
          const clearance = Math.min(
            ...taken.map((t) => Math.abs(Math.atan2(Math.sin(candidate - t), Math.cos(candidate - t))))
          );
          if (clearance > bestClearance + 1e-6) {
            bestClearance = clearance;
            angle = candidate;
          }
        }
      }
      if (bestClearance < Math.PI / 4) return null;
    }

    const speed = Math.sqrt((this.G * (parent.mass + mass)) / orbit);
    return {
      ...identity,
      type: 'moon',
      mass,
      radius,
      position: {
        x: parent.position.x + Math.cos(angle) * orbit,
        y: parent.position.y + Math.sin(angle) * orbit,
      },
      velocity: {
        x: parent.velocity.x - Math.sin(angle) * speed,
        y: parent.velocity.y + Math.cos(angle) * speed,
      },
      trail: [],
      temperature: isShiningStar(parent) ? 250 : parent.temperature,
      coreFuel: 0,
      spinAngle: 0,
      spinSpeed: 0.35,
      isDestroyed: false,
    };
  }

  /**
   * Computes scaled luminosity factor and inner/outer Goldilocks Habitable Zone radii for a star.
   * Calibrated so a Sun-like star (R=9.5, T=5778K) places Earth (82 AU, 288 K) squarely inside [64.4, 100.6].
   */
  public computeHabitableZone(star: CelestialBodyData): { lumRel: number; inner: number; outer: number } {
    const radRatio = Math.max(0.4, Math.min(2.2, star.radius / 9.5));
    const tempRatio = Math.max(0.35, Math.min(2.5, star.temperature / 5778.0));
    // A white dwarf is hot but no bigger than a planet, so it gives off very little light in total
    const sizeDimming = star.type === 'white_dwarf' ? 0.03 : 1;
    const lumRel = Math.pow(radRatio, 1.5) * Math.pow(tempRatio, 2.2) * sizeDimming;
    const sqrtLum = Math.sqrt(lumRel);
    return {
      lumRel,
      inner: 64.4 * sqrtLum,
      outer: 100.6 * sqrtLum,
    };
  }

  /**
   * Dynamically updates radiative equilibrium temperatures of planets, moons, and asteroids
   * based on distance and luminosity of active stars.
   */
  public updatePlanetaryTemperatures(bodies: CelestialBodyData[]): void {
    const n = bodies.length;
    let hasStar = false;
    for (let i = 0; i < n; i++) {
      const b = bodies[i];
      if (!b.isDestroyed && isShiningStar(b)) {
        hasStar = true;
        break;
      }
    }
    if (!hasStar) return;

    for (let i = 0; i < n; i++) {
      const body = bodies[i];
      if (
        body.isDestroyed ||
        (body.type !== 'terrestrial' &&
          body.type !== 'gas_giant' &&
          body.type !== 'moon' &&
          body.type !== 'dwarf_planet' &&
          body.type !== 'comet' &&
          body.type !== 'asteroid')
      ) {
        continue;
      }

      let flux = 0;
      for (let j = 0; j < n; j++) {
        const star = bodies[j];
        if (star.isDestroyed || !isShiningStar(star)) continue;
        const { lumRel } = this.computeHabitableZone(star);
        const dx = body.position.x - star.position.x;
        const dy = body.position.y - star.position.y;
        const distSq = Math.max(star.radius * star.radius * 1.4, dx * dx + dy * dy);
        flux += (lumRel * 82.0 * 82.0) / distSq;
      }

      const eqTemp = Math.max(40, Math.min(2400, 288.0 * Math.pow(Math.max(0.0004, flux), 0.25)));
      body.temperature += (eqTemp - body.temperature) * 0.12;
    }
  }

  /**
   * Evaluates astrobiological habitability for a selected body.
   */
  public assessHabitability(
    body: CelestialBodyData,
    allBodies: CelestialBodyData[]
  ): HabitabilityAssessment {
    const tempKelvin = surfaceTemperature(body);
    const tempCelsius = tempKelvin - 273.15;

    if (body.type === 'spacecraft') {
      return {
        score: 0,
        status: 'Spacecraft',
        label: 'Artificial Craft',
        tempKelvin,
        tempCelsius,
        hzInner: null,
        hzOuter: null,
        distanceToStar: null,
      };
    }

    if (
      isShiningStar(body) ||
      body.type === 'pulsar' ||
      body.type === 'black_hole'
    ) {
      return {
        score: 0,
        status: 'Exotic',
        label: body.type === 'black_hole' ? 'Relativistic Singularity' : 'Stellar / Compact Body',
        tempKelvin,
        tempCelsius,
        hzInner: null,
        hzOuter: null,
        distanceToStar: null,
      };
    }

    const stars = allBodies.filter(
      (b) => !b.isDestroyed && isShiningStar(b)
    );

    let nearestStar: CelestialBodyData | null = null;
    let minDist = Infinity;
    for (const s of stars) {
      const d = Math.hypot(body.position.x - s.position.x, body.position.y - s.position.y);
      if (d < minDist) {
        minDist = d;
        nearestStar = s;
      }
    }

    const hz = nearestStar ? this.computeHabitableZone(nearestStar) : null;
    const distanceToStar = nearestStar ? minDist : null;

    if (body.type === 'gas_giant') {
      const inZone = hz && distanceToStar !== null && distanceToStar >= hz.inner && distanceToStar <= hz.outer;
      return {
        score: inZone ? 22 : 6,
        status: 'No Surface',
        label: inZone ? 'No solid ground, but its moons might suit life' : 'No solid ground to stand on',
        tempKelvin,
        tempCelsius,
        hzInner: hz?.inner ?? null,
        hzOuter: hz?.outer ?? null,
        distanceToStar,
      };
    }

    // Thermal score (peaks at 288 K, liquid water window 260 K .. 325 K)
    let thermalScore = 0;
    if (tempKelvin >= 260 && tempKelvin <= 325) {
      thermalScore = 100 - Math.abs(tempKelvin - 288) * 0.8;
    } else if (tempKelvin < 260) {
      thermalScore = Math.max(0, 65 - (260 - tempKelvin) * 0.65);
    } else {
      thermalScore = Math.max(0, 65 - (tempKelvin - 325) * 0.45);
    }

    // Mass/atmosphere retention bonus (terrestrial ideal 0.3..15 M_earth)
    const isAirless = body.type === 'asteroid' || body.type === 'comet' || body.type === 'dwarf_planet';
    const massFactor =
      isAirless
        ? 0.25
        : body.type === 'moon'
        ? 0.72
        : body.mass >= 0.3 && body.mass <= 20
        ? 1.0
        : body.mass < 0.3
        ? 0.78
        : 0.65;

    const score = Math.round(Math.max(0, Math.min(100, thermalScore * massFactor)));

    let status: HabitabilityAssessment['status'] = 'Habitable';
    let label = 'Liquid water is possible';
    if (tempKelvin > 325) {
      status = 'Too Hot';
      label = tempKelvin > 500 ? 'Far too hot for water' : 'Water would boil away';
    } else if (tempKelvin < 260) {
      status = 'Frozen';
      label = tempKelvin < 150 ? 'Deep-frozen world' : 'Water would freeze';
    } else if (isAirless) {
      status = 'No Air';
      label = 'Too small to hold on to air';
    } else if (body.type === 'moon') {
      label = 'A mild moon, like Earth in temperature';
    }

    return {
      score,
      status,
      label,
      tempKelvin,
      tempCelsius,
      hzInner: hz?.inner ?? null,
      hzOuter: hz?.outer ?? null,
      distanceToStar,
    };
  }

  /**
   * Applies an accurate vector Δv thruster burn along Prograde, Retrograde, Radial-Out, or Radial-In.
   */
  public applyDeltaVBurn(
    body: CelestialBodyData,
    direction: DeltaVDirection,
    dvMag: number,
    referenceBody?: CelestialBodyData
  ): number {
    if (dvMag <= 0) return 0;

    const rvx = referenceBody ? body.velocity.x - referenceBody.velocity.x : body.velocity.x;
    const rvy = referenceBody ? body.velocity.y - referenceBody.velocity.y : body.velocity.y;
    const speed = Math.hypot(rvx, rvy);

    let tx = 1;
    let ty = 0;
    if (speed > 1e-6) {
      tx = rvx / speed;
      ty = rvy / speed;
    } else if (referenceBody) {
      const dx = body.position.x - referenceBody.position.x;
      const dy = body.position.y - referenceBody.position.y;
      const d = Math.hypot(dx, dy);
      if (d > 1e-6) {
        tx = -dy / d;
        ty = dx / d;
      }
    }

    // Radial outward direction (away from referenceBody, or +90 deg normal to tangent)
    let rx = ty;
    let ry = -tx;
    if (referenceBody) {
      const dx = body.position.x - referenceBody.position.x;
      const dy = body.position.y - referenceBody.position.y;
      const d = Math.hypot(dx, dy);
      if (d > 1e-6) {
        rx = dx / d;
        ry = dy / d;
      }
    }

    let dvx = 0;
    let dvy = 0;
    switch (direction) {
      case 'prograde':
        dvx = tx * dvMag;
        dvy = ty * dvMag;
        break;
      case 'retrograde':
        dvx = -tx * dvMag;
        dvy = -ty * dvMag;
        break;
      case 'radial_out':
        dvx = rx * dvMag;
        dvy = ry * dvMag;
        break;
      case 'radial_in':
        dvx = -rx * dvMag;
        dvy = -ry * dvMag;
        break;
    }

    body.velocity.x += dvx;
    body.velocity.y += dvy;
    body.deltaVUsed = (body.deltaVUsed ?? 0) + dvMag;
    return dvMag;
  }

  /**
   * Calculates 2.5D Spacetime Curvature Grid depression at a coordinate (x, y):
   * z_warp(x, y) = - sum_i [ G * m_i / (dist_i + c^2) ]
   */
  public calculateSpacetimeCurvature(x: number, y: number, bodies: CelestialBodyData[]): number {
    const cSq = this.c * this.c;
    let warp = 0;

    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      if (b.isDestroyed) continue;

      const dx = x - b.position.x;
      const dy = y - b.position.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      warp -= (this.G * b.mass) / (dist + cSq);
    }

    return warp;
  }
}
