// ============================================================================
// CosmoForge Web: Symplectic Gravity & Keplerian Orbit Engine
// Conforms to Technical Specifications Section 1, 2, 3
// ============================================================================

import {
  CelestialBodyData,
  ConicOrbitElements,
  DeltaVDirection,
  HabitabilityAssessment,
  Vector2D,
} from '../types';

export class GravityEngine {
  public G: number = 1.0;
  public softening: number = 0.05; // Plummer epsilon
  public c: number = 50.0; // Speed of light in simulation units

  /**
   * Calculates gravitational acceleration on a target body from all other bodies.
   */
  public computeAccelerations(bodies: CelestialBodyData[]): Vector2D[] {
    const n = bodies.length;
    const accels: Vector2D[] = Array.from({ length: n }, () => ({ x: 0, y: 0 }));
    const epsSqr = this.softening * this.softening;

    for (let i = 0; i < n; i++) {
      const b1 = bodies[i];
      if (b1.isDestroyed) continue;

      for (let j = i + 1; j < n; j++) {
        const b2 = bodies[j];
        if (b2.isDestroyed) continue;

        const dx = b2.position.x - b1.position.x;
        const dy = b2.position.y - b1.position.y;
        const r2 = dx * dx + dy * dy + epsSqr;
        const dist = Math.sqrt(r2);
        const invDist3 = 1.0 / (dist * dist * dist);

        // F = G * m1 * m2 / r^2
        const fOverR = this.G * invDist3;

        accels[i].x += dx * (b2.mass * fOverR);
        accels[i].y += dy * (b2.mass * fOverR);

        accels[j].x -= dx * (b1.mass * fOverR);
        accels[j].y -= dy * (b1.mass * fOverR);
      }
    }

    return accels;
  }

  /**
   * Symplectic Velocity Verlet Integrator Step with Sub-Stepping:
   * x(t + dt) = x(t) + v(t)*dt + 0.5 * a(t) * dt^2
   * v(t + dt) = v(t) + 0.5 * (a(t) + a(t + dt)) * dt
   */
  public stepVelocityVerlet(bodies: CelestialBodyData[], dt: number): void {
    if (bodies.length === 0 || dt === 0) return;

    const maxSubDt = 0.008;
    const steps = Math.min(80, Math.max(1, Math.ceil(Math.abs(dt) / maxSubDt)));
    const subDt = dt / steps;

    for (let s = 0; s < steps; s++) {
      // Step 1: Initial accelerations a(t)
      const a0 = this.computeAccelerations(bodies);

      // Step 2: Update positions x(t + subDt)
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        if (b.isDestroyed) continue;

        b.position.x += b.velocity.x * subDt + 0.5 * a0[i].x * subDt * subDt;
        b.position.y += b.velocity.y * subDt + 0.5 * a0[i].y * subDt * subDt;
      }

      // Step 3: Compute new accelerations a(t + subDt)
      const a1 = this.computeAccelerations(bodies);

      // Step 4: Update velocities v(t + subDt)
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        if (b.isDestroyed) continue;

        b.velocity.x += 0.5 * (a0[i].x + a1[i].x) * subDt;
        b.velocity.y += 0.5 * (a0[i].y + a1[i].y) * subDt;
      }
    }

    // Update rotational spin & trail history once per frame
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      if (b.isDestroyed) continue;

      b.spinAngle += b.spinSpeed * Math.min(dt, 0.05);

      if (!b.trail) b.trail = [];
      b.trail.push({ x: b.position.x, y: b.position.y });
      if (b.trail.length > 110) {
        b.trail.shift();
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
   * Predicts forward ghost trajectory coordinates up to maxSteps (500 steps)
   * without mutating live world states.
   */
  public predictForwardTrajectory(
    target: CelestialBodyData,
    allBodies: CelestialBodyData[],
    maxSteps: number = 300,
    dt: number = 0.04
  ): Vector2D[] {
    const points: Vector2D[] = [];
    let curX = target.position.x;
    let curY = target.position.y;
    let curVx = target.velocity.x;
    let curVy = target.velocity.y;
    const epsSqr = this.softening * this.softening;

    for (let s = 0; s < maxSteps; s++) {
      let ax = 0;
      let ay = 0;

      for (let i = 0; i < allBodies.length; i++) {
        const other = allBodies[i];
        if (other.id === target.id || other.isDestroyed) continue;

        const dx = other.position.x - curX;
        const dy = other.position.y - curY;
        const distSqr = dx * dx + dy * dy + epsSqr;
        const dist = Math.sqrt(distSqr);
        const invDist3 = 1.0 / (dist * dist * dist);
        const fOverR = this.G * other.mass * invDist3;

        ax += dx * fOverR;
        ay += dy * fOverR;
      }

      curVx += ax * dt;
      curVy += ay * dt;
      curX += curVx * dt;
      curY += curVy * dt;

      points.push({ x: curX, y: curY });
    }

    return points;
  }

  /**
   * Detects and resolves perfectly inelastic collisions conserving linear momentum.
   */
  public resolveCollisions(
    bodies: CelestialBodyData[],
    onCollision?: (primary: CelestialBodyData, secondary: CelestialBodyData, vMerged: Vector2D) => void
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

          // Merged radius scales by volume
          primary.radius = Math.cbrt(Math.pow(primary.radius, 3) + Math.pow(secondary.radius, 3));
          primary.mass = totalM;
          primary.velocity = vMerged;

          secondary.isDestroyed = true;

          onCollision?.(primary, secondary, vMerged);
        }
      }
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

        if (dist < dRoche && dist > primary.radius) {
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
   * Computes scaled luminosity factor and inner/outer Goldilocks Habitable Zone radii for a star.
   * Calibrated so a Sun-like star (R=9.5, T=5778K) places Earth (82 AU, 288 K) squarely inside [64.4, 100.6].
   */
  public computeHabitableZone(star: CelestialBodyData): { lumRel: number; inner: number; outer: number } {
    const radRatio = Math.max(0.4, Math.min(2.2, star.radius / 9.5));
    const tempRatio = Math.max(0.35, Math.min(2.5, star.temperature / 5778.0));
    const lumRel = Math.pow(radRatio, 1.5) * Math.pow(tempRatio, 2.2);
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
    const stars = bodies.filter(
      (b) => !b.isDestroyed && (b.type === 'star' || b.type === 'hypergiant')
    );
    if (stars.length === 0) return;

    for (const body of bodies) {
      if (
        body.isDestroyed ||
        (body.type !== 'terrestrial' &&
          body.type !== 'gas_giant' &&
          body.type !== 'moon' &&
          body.type !== 'asteroid')
      ) {
        continue;
      }

      let flux = 0;
      for (const star of stars) {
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
    const tempKelvin = body.temperature;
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
      body.type === 'star' ||
      body.type === 'hypergiant' ||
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
      (b) => !b.isDestroyed && (b.type === 'star' || b.type === 'hypergiant')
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
        label: inZone ? 'Gas Giant (Habitable Moons Possible)' : 'Gas Giant (No Solid Surface)',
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
    const massFactor =
      body.type === 'moon' || body.type === 'asteroid'
        ? 0.72
        : body.mass >= 0.3 && body.mass <= 20
        ? 1.0
        : body.mass < 0.3
        ? 0.78
        : 0.65;

    const score = Math.round(Math.max(0, Math.min(100, thermalScore * massFactor)));

    let status: HabitabilityAssessment['status'] = 'Habitable';
    let label = 'Liquid Water Zone';
    if (tempKelvin > 325) {
      status = 'Too Hot';
      label = tempKelvin > 500 ? 'Molten / Runaway Greenhouse' : 'Too Hot (Surface Boiling)';
    } else if (tempKelvin < 260) {
      status = 'Frozen';
      label = tempKelvin < 150 ? 'Cryogenic Ice World' : 'Frozen (Sub-Zero)';
    } else if (body.type === 'moon') {
      label = 'Temperate Exomoon';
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
