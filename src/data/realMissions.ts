// ============================================================================
// CosmoForge Web: Real Space Mission Recreations
// Scientifically calibrated N-body orbital trajectories (G = 1.0)
// ============================================================================

import { CelestialBodyData, RealMissionDefinition } from '../types';

const G = 1.0;

/**
 * Helper to pre-populate a short orbital trail behind a body moving around (0,0).
 */
function buildCircularTrail(r: number, angle: number, steps = 40, stepRad = 0.04): { x: number; y: number }[] {
  const pts: { x: number; y: number }[] = [];
  for (let i = steps; i >= 1; i--) {
    const a = angle - i * stepRad;
    pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
  }
  return pts;
}

export const REAL_MISSIONS: RealMissionDefinition[] = [
  {
    id: 'chandrayaan_3',
    title: 'Chandrayaan-3: Translunar Injection & Lunar Capture',
    agency: 'ISRO',
    year: 2023,
    subtitle: 'Earth → Moon Hohmann-style Transfer & LOI Burn',
    description:
      'Watch Chandrayaan-3 climb from an elliptical Earth parking transfer toward the Moon, then fire a Retrograde Lunar Orbit Insertion (LOI) burn near closest approach to capture into lunar orbit.',
    scienceNote:
      'Vis-Viva Principle: Raising apogee to the Moon’s orbit minimizes launch Δv, while braking near perilune reduces specific orbital energy below zero relative to the Moon.',
    defaultCaption: 'Chandrayaan-3 • Translunar Injection & Lunar Capture (ISRO 2023)',
    recommendedTimeScale: 1.0,
    setup: (): CelestialBodyData[] => {
      const mEarth = 1000.0;
      const mMoon = 18.0;
      const totalM = mEarth + mMoon;
      const rMoon = 95.0;
      const vRel = Math.sqrt((G * totalM) / rMoon);
      const omegaMoon = vRel / rMoon;

      // Transfer ellipse from r_p = 15 to r_a = 95 around Earth
      const rp = 15.0;
      const ra = 95.0;
      const aTrans = (rp + ra) / 2.0; // 55
      const tHalf = Math.PI * Math.sqrt((aTrans * aTrans * aTrans) / (G * mEarth)); // ~40.55s

      // Spacecraft starts at angle -PI/2 (0, -15) moving +X so apogee is at +PI/2 (0, +95)
      // Moon must arrive at angle +PI/2 at t = tHalf => start angle = PI/2 - omegaMoon * tHalf
      const moonAngle = Math.PI / 2 - omegaMoon * tHalf;
      const vp = Math.sqrt(G * mEarth * (2.0 / rp - 1.0 / aTrans));

      return [
        {
          id: 'earth_cy3',
          name: 'Earth',
          type: 'terrestrial',
          mass: mEarth,
          radius: 5.2,
          position: { x: -(mMoon / totalM) * rMoon * Math.cos(moonAngle), y: -(mMoon / totalM) * rMoon * Math.sin(moonAngle) },
          velocity: {
            x: (mMoon / totalM) * vRel * Math.sin(moonAngle),
            y: -(mMoon / totalM) * vRel * Math.cos(moonAngle),
          },
          color: '#38bdf8',
          trail: [],
          temperature: 288,
          coreFuel: 0,
          spinAngle: 0,
          spinSpeed: 0.45,
          isDestroyed: false,
        },
        {
          id: 'moon_cy3',
          name: 'Moon',
          type: 'moon',
          mass: mMoon,
          radius: 1.7,
          position: { x: (mEarth / totalM) * rMoon * Math.cos(moonAngle), y: (mEarth / totalM) * rMoon * Math.sin(moonAngle) },
          velocity: {
            x: -(mEarth / totalM) * vRel * Math.sin(moonAngle),
            y: (mEarth / totalM) * vRel * Math.cos(moonAngle),
          },
          color: '#cbd5e1',
          trail: buildCircularTrail(rMoon, moonAngle, 36, 0.05),
          temperature: 250,
          coreFuel: 0,
          spinAngle: 0,
          spinSpeed: 0.25,
          isDestroyed: false,
        },
        {
          id: 'craft_cy3',
          name: 'Chandrayaan-3',
          type: 'spacecraft',
          mass: 0.001,
          radius: 0.55,
          position: { x: 0, y: -rp },
          velocity: { x: vp, y: 0 },
          color: '#fbbf24',
          trail: [],
          temperature: 310,
          coreFuel: 1.0,
          spinAngle: 0,
          spinSpeed: 0.2,
          isDestroyed: false,
        },
      ];
    },
    evaluate: (bodies) => {
      const earth = bodies.find((b) => b.id === 'earth_cy3');
      const moon = bodies.find((b) => b.id === 'moon_cy3');
      const craft = bodies.find((b) => b.id === 'craft_cy3');

      if (!earth || !moon || !craft || craft.isDestroyed) {
        return {
          phase: 'Signal Lost',
          statusMessage: 'Spacecraft impacted or lost telemetry. Reset mission to retry.',
          craftId: 'craft_cy3',
          targetBodyId: 'moon_cy3',
          metrics: [{ label: 'Status', value: 'OFFLINE', highlight: 'rose' }],
        };
      }

      const dEarth = Math.hypot(craft.position.x - earth.position.x, craft.position.y - earth.position.y);
      const dMoon = Math.hypot(craft.position.x - moon.position.x, craft.position.y - moon.position.y);
      const rvx = craft.velocity.x - moon.velocity.x;
      const rvy = craft.velocity.y - moon.velocity.y;
      const relSpeedMoon = Math.hypot(rvx, rvy);
      const speedEarth = Math.hypot(craft.velocity.x - earth.velocity.x, craft.velocity.y - earth.velocity.y);

      // Specific orbital energy relative to Moon
      const muMoon = G * (moon.mass + craft.mass);
      const lunarEnergy = 0.5 * (rvx * rvx + rvy * rvy) - muMoon / Math.max(0.5, dMoon);
      const lunarHill = 95 * Math.cbrt(moon.mass / (3 * earth.mass)); // ~17.2

      let phase = 'Translunar Coast';
      let statusMessage = 'Climbing Earth gravity well toward Lunar Sphere of Influence.';
      let recommendedBurn: RealMissionDefinition['evaluate'] extends (...args: never[]) => infer R
        ? R extends { recommendedBurn?: infer B }
          ? B
          : undefined
        : undefined;

      if (lunarEnergy < 0 && dMoon < lunarHill * 1.4) {
        phase = 'Lunar Orbit Captured';
        statusMessage = 'Captured in bound lunar orbit! Fine-tune eccentricity with small Δv burns.';
      } else if (dMoon <= lunarHill * 1.6) {
        phase = 'LOI Capture Window';
        statusMessage = 'Inside Lunar Sphere of Influence! Fire Moon-Relative LOI Burn to capture into lunar orbit.';
        recommendedBurn = {
          label: 'Fire LOI Capture Burn (-22% rel Δv)',
          factor: 0.78,
          relativeToBodyId: 'moon_cy3',
          hint: 'Brakes relative to the Moon at perilune so specific lunar energy drops below zero.',
        };
      } else if (dEarth < 24) {
        phase = 'Earth Perigee Departure';
        statusMessage = 'High-speed Translunar Injection (TLI) burn underway near Earth perigee.';
      }

      return {
        phase,
        statusMessage,
        craftId: 'craft_cy3',
        targetBodyId: 'moon_cy3',
        recommendedBurn,
        metrics: [
          {
            label: 'Dist to Moon',
            value: `${dMoon.toFixed(1)} u`,
            highlight: dMoon <= lunarHill * 1.5 ? 'emerald' : 'cyan',
          },
          { label: 'Dist to Earth', value: `${dEarth.toFixed(1)} u` },
          { label: 'Rel Speed (Moon)', value: `${relSpeedMoon.toFixed(2)} km/s`, highlight: 'amber' },
          {
            label: 'Lunar Energy (ε)',
            value: `${lunarEnergy.toFixed(2)}`,
            highlight: lunarEnergy < 0 ? 'emerald' : 'cyan',
          },
          { label: 'Earth Speed', value: `${speedEarth.toFixed(2)} km/s` },
        ],
      };
    },
  },
  {
    id: 'apollo_8',
    title: 'Apollo 8: Free-Return Figure-8 Flyby',
    agency: 'NASA',
    year: 1968,
    subtitle: 'Gravitational Slingshot Around the Moon & Return',
    description:
      'Relive humanity’s first voyage to the Moon. Apollo 8 loops ahead of the Moon’s path so lunar gravity naturally bends its trajectory back toward Earth—even without a main engine burn.',
    scienceNote:
      'Free-Return Trajectory: Passing slightly ahead of the Moon’s orbital motion decelerates the spacecraft in the Earth frame and swings its velocity vector homeward.',
    defaultCaption: 'Apollo 8 • Free-Return Lunar Flyby Trajectory (NASA 1968)',
    recommendedTimeScale: 1.0,
    setup: (): CelestialBodyData[] => {
      const mEarth = 1000.0;
      const mMoon = 24.0;
      const totalM = mEarth + mMoon;
      const rMoon = 88.0;
      const vRel = Math.sqrt((G * totalM) / rMoon);
      const omegaMoon = vRel / rMoon;

      const rp = 14.0;
      const ra = 98.0; // Slightly beyond Moon's orbit for crisp free-return loop
      const aTrans = (rp + ra) / 2.0;
      const tHalf = Math.PI * Math.sqrt((aTrans * aTrans * aTrans) / (G * mEarth));

      // Place Moon slightly behind apogee line so craft crosses ahead of Moon and swings around
      const moonAngle = Math.PI / 2 - omegaMoon * (tHalf * 0.96);
      const vp = Math.sqrt(G * mEarth * (2.0 / rp - 1.0 / aTrans));

      return [
        {
          id: 'earth_ap8',
          name: 'Earth',
          type: 'terrestrial',
          mass: mEarth,
          radius: 5.2,
          position: { x: -(mMoon / totalM) * rMoon * Math.cos(moonAngle), y: -(mMoon / totalM) * rMoon * Math.sin(moonAngle) },
          velocity: {
            x: (mMoon / totalM) * vRel * Math.sin(moonAngle),
            y: -(mMoon / totalM) * vRel * Math.cos(moonAngle),
          },
          color: '#38bdf8',
          trail: [],
          temperature: 288,
          coreFuel: 0,
          spinAngle: 0,
          spinSpeed: 0.45,
          isDestroyed: false,
        },
        {
          id: 'moon_ap8',
          name: 'Moon',
          type: 'moon',
          mass: mMoon,
          radius: 2.1,
          position: { x: (mEarth / totalM) * rMoon * Math.cos(moonAngle), y: (mEarth / totalM) * rMoon * Math.sin(moonAngle) },
          velocity: {
            x: -(mEarth / totalM) * vRel * Math.sin(moonAngle),
            y: (mEarth / totalM) * vRel * Math.cos(moonAngle),
          },
          color: '#cbd5e1',
          trail: buildCircularTrail(rMoon, moonAngle, 36, 0.05),
          temperature: 250,
          coreFuel: 0,
          spinAngle: 0,
          spinSpeed: 0.25,
          isDestroyed: false,
        },
        {
          id: 'craft_ap8',
          name: 'Apollo 8 CSM',
          type: 'spacecraft',
          mass: 0.001,
          radius: 0.9,
          position: { x: 0, y: -rp },
          velocity: { x: vp, y: 0 },
          color: '#e2e8f0',
          trail: [],
          temperature: 295,
          coreFuel: 1.0,
          spinAngle: 0,
          spinSpeed: 0.3,
          isDestroyed: false,
        },
      ];
    },
    evaluate: (bodies, elapsed) => {
      const earth = bodies.find((b) => b.id === 'earth_ap8');
      const moon = bodies.find((b) => b.id === 'moon_ap8');
      const craft = bodies.find((b) => b.id === 'craft_ap8');

      if (!earth || !moon || !craft || craft.isDestroyed) {
        return {
          phase: 'Mission Ended',
          statusMessage: 'Spacecraft trajectory terminated. Reset to replay flyby.',
          craftId: 'craft_ap8',
          targetBodyId: 'moon_ap8',
          metrics: [{ label: 'Telemetry', value: 'LOST', highlight: 'rose' }],
        };
      }

      const dEarth = Math.hypot(craft.position.x - earth.position.x, craft.position.y - earth.position.y);
      const dMoon = Math.hypot(craft.position.x - moon.position.x, craft.position.y - moon.position.y);
      const speed = Math.hypot(craft.velocity.x - earth.velocity.x, craft.velocity.y - earth.velocity.y);
      const radialVel =
        ((craft.position.x - earth.position.x) * (craft.velocity.x - earth.velocity.x) +
          (craft.position.y - earth.position.y) * (craft.velocity.y - earth.velocity.y)) /
        Math.max(0.1, dEarth);

      let phase = 'Translunar Coast';
      let statusMessage = 'Coasting outbound toward lunar gravity encounter.';

      if (dMoon < 22) {
        phase = 'Pericynthion Flyby';
        statusMessage = 'Swinging around the Moon’s far side! Lunar gravity bends trajectory homeward.';
      } else if (elapsed > 28 && radialVel < 0) {
        phase = 'Trans-Earth Return';
        statusMessage = 'Free-return slingshot complete—heading back toward Earth reentry corridor.';
      }

      return {
        phase,
        statusMessage,
        craftId: 'craft_ap8',
        targetBodyId: 'moon_ap8',
        recommendedBurn:
          dMoon < 24
            ? {
                label: 'Mid-Course Retrograde (-15% Δv)',
                factor: 0.85,
                hint: 'Optional SPS engine burn to tighten lunar pericynthion or capture.',
              }
            : undefined,
        metrics: [
          { label: 'Dist to Moon', value: `${dMoon.toFixed(1)} u`, highlight: dMoon < 24 ? 'amber' : 'cyan' },
          { label: 'Dist to Earth', value: `${dEarth.toFixed(1)} u` },
          { label: 'Speed', value: `${speed.toFixed(2)} km/s` },
          {
            label: 'Radial Motion',
            value: radialVel >= 0 ? 'Outbound ↑' : 'Inbound ↓',
            highlight: radialVel < 0 && elapsed > 20 ? 'emerald' : 'cyan',
          },
        ],
      };
    },
  },
  {
    id: 'jwst_l2',
    title: 'James Webb Space Telescope: Sun-Earth L2',
    agency: 'NASA / ESA / CSA',
    year: 2021,
    subtitle: 'Outer Lagrange Saddle-Point Co-Orbiting Station',
    description:
      'Observe how JWST orbits the Sun in lockstep with Earth from the outer L2 Lagrange point—where the combined gravity of Sun and Earth pulls JWST faster so its orbital period matches Earth’s year.',
    scienceNote:
      'Lagrange L2 Balance: Normally outer orbits are slower, but at r_L2 ≈ r_E(1 + (m_E / 3M_☉)^(1/3)), Earth’s extra inward pull supplies the centripetal force to match Earth’s angular rate ω.',
    defaultCaption: 'JWST • Sun-Earth L2 Lagrange Equilibrium (NASA / ESA / CSA)',
    recommendedTimeScale: 1.0,
    setup: (): CelestialBodyData[] => {
      const mSun = 10000.0;
      const mEarth = 25.0;
      const totalM = mSun + mEarth;
      const rEarth = 100.0;
      const vRel = Math.sqrt((G * totalM) / rEarth);
      const omega = vRel / rEarth;

      // Exact barycentric positions so Sun & Earth share circular angular velocity
      const xSun = -(mEarth / totalM) * rEarth;
      const vSun = -(mEarth / totalM) * vRel;
      const xEarth = (mSun / totalM) * rEarth;
      const vEarth = (mSun / totalM) * vRel;

      // Solve exact collinear L2 point: M/(x-xS)^2 + mE/(x-xE)^2 = omega^2 * x
      const omega2 = omega * omega;
      let lo = xEarth + 1.0;
      let hi = xEarth + 25.0;
      for (let i = 0; i < 50; i++) {
        const mid = (lo + hi) * 0.5;
        const f = mSun / ((mid - xSun) ** 2) + mEarth / ((mid - xEarth) ** 2) - omega2 * mid;
        if (f > 0) lo = mid;
        else hi = mid;
      }
      const xL2 = (lo + hi) * 0.5;
      const vL2 = omega * xL2;

      return [
        {
          id: 'sun_jwst',
          name: 'Sun',
          type: 'star',
          mass: mSun,
          radius: 9.0,
          position: { x: xSun, y: 0 },
          velocity: { x: 0, y: vSun },
          color: '#f59e0b',
          trail: [],
          temperature: 5778,
          coreFuel: 1.0,
          spinAngle: 0,
          spinSpeed: 0.12,
          isDestroyed: false,
        },
        {
          id: 'earth_jwst',
          name: 'Earth',
          type: 'terrestrial',
          mass: mEarth,
          radius: 2.3,
          position: { x: xEarth, y: 0 },
          velocity: { x: 0, y: vEarth },
          color: '#38bdf8',
          trail: buildCircularTrail(xEarth, 0, 42, 0.045),
          temperature: 288,
          coreFuel: 0,
          spinAngle: 0,
          spinSpeed: 0.5,
          isDestroyed: false,
        },
        {
          id: 'craft_jwst',
          name: 'JWST (L2)',
          type: 'spacecraft',
          mass: 0.0005,
          radius: 1.0,
          position: { x: xL2, y: 0 },
          velocity: { x: 0, y: vL2 },
          color: '#fde047',
          trail: buildCircularTrail(xL2, 0, 42, 0.045),
          temperature: 45,
          coreFuel: 1.0,
          spinAngle: 0,
          spinSpeed: 0.15,
          isDestroyed: false,
        },
      ];
    },
    evaluate: (bodies) => {
      const sun = bodies.find((b) => b.id === 'sun_jwst');
      const earth = bodies.find((b) => b.id === 'earth_jwst');
      const jwst = bodies.find((b) => b.id === 'craft_jwst');

      if (!sun || !earth || !jwst || jwst.isDestroyed) {
        return {
          phase: 'Observatory Offline',
          statusMessage: 'JWST telemetry lost. Reset mission to restore L2 halo.',
          craftId: 'craft_jwst',
          targetBodyId: 'earth_jwst',
          metrics: [{ label: 'Status', value: 'OFFLINE', highlight: 'rose' }],
        };
      }

      const rE = Math.hypot(earth.position.x - sun.position.x, earth.position.y - sun.position.y);
      const gamma = Math.cbrt(earth.mass / (3.0 * sun.mass));
      const ux = (earth.position.x - sun.position.x) / Math.max(0.001, rE);
      const uy = (earth.position.y - sun.position.y) / Math.max(0.001, rE);
      const idealL2X = sun.position.x + ux * rE * (1.0 + gamma);
      const idealL2Y = sun.position.y + uy * rE * (1.0 + gamma);

      const l2Offset = Math.hypot(jwst.position.x - idealL2X, jwst.position.y - idealL2Y);
      const dEarth = Math.hypot(jwst.position.x - earth.position.x, jwst.position.y - earth.position.y);

      const isLocked = l2Offset < 4.5;

      return {
        phase: isLocked ? 'L2 Station Locked' : 'Saddle-Point Drift',
        statusMessage: isLocked
          ? 'Co-orbiting Sun synchronously behind Earth! Use small thruster burns to test L2 saddle stability.'
          : 'L2 is an unstable equilibrium saddle point—JWST is drifting off the Sun-Earth axis.',
        craftId: 'craft_jwst',
        targetBodyId: 'earth_jwst',
        recommendedBurn: !isLocked
          ? {
              label: 'Station-Keeping Pulse (-5% Δv)',
              factor: 0.95,
              hint: 'Applies a small correctional thruster burn.',
            }
          : undefined,
        metrics: [
          {
            label: 'L2 Axis Offset',
            value: `${l2Offset.toFixed(2)} u`,
            highlight: isLocked ? 'emerald' : 'amber',
          },
          { label: 'Dist from Earth', value: `${dEarth.toFixed(2)} u`, highlight: 'cyan' },
          { label: 'Cold Side Temp', value: `${jwst.temperature.toFixed(0)} K`, highlight: 'cyan' },
        ],
      };
    },
  },
];
