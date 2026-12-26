// ============================================================================
// CosmoForge: The Solar System scene and the real facts shown for each world
// Distances, sizes and masses in the scene are squeezed so that everything fits
// on a screen and moons stay stable. The facts are the real, measured values
// (rounded, from the NASA planetary fact sheets).
// ============================================================================

import { GravityEngine } from '../engine/GravityEngine';
import { BodyType, CelestialBodyData, Vector2D } from '../types';

export interface RealFacts {
  /** Diameter in km */
  width: number;
  /** Mass compared with Earth */
  mass: number;
  /** Typical temperature in °C, or the coldest and hottest */
  temperature: number | [number, number];
  /** Average distance from the Sun (from Earth for the Moon) in million km */
  distance?: number;
  /** One trip around the Sun (around Earth for the Moon) */
  year?: [number, 'days' | 'years'];
  /** Sunrise to sunrise, or one spin for the Sun and the giant planets */
  day: [number, 'days' | 'hours'];
  /** Surface gravity compared with Earth */
  gravity: number;
  /** Known moons; `more` when new ones are still being found */
  moons?: { count: number; more?: boolean };
  fact: string;
}

export const REAL_FACTS: Record<string, RealFacts> = {
  sun: {
    width: 1392000, mass: 333000, temperature: 5500, day: [25, 'days'], gravity: 28,
    fact: 'The Sun is a star. About 1.3 million Earths would fit inside it.',
  },
  mercury: {
    width: 4879, mass: 0.055, temperature: [-173, 427], distance: 58, year: [88, 'days'], day: [176, 'days'],
    gravity: 0.38, moons: { count: 0 },
    fact: 'The smallest and fastest planet. One day here is longer than its year!',
  },
  venus: {
    width: 12104, mass: 0.815, temperature: 464, distance: 108, year: [225, 'days'], day: [117, 'days'],
    gravity: 0.91, moons: { count: 0 },
    fact: 'The hottest planet. Its thick clouds trap heat like a blanket.',
  },
  earth: {
    width: 12756, mass: 1, temperature: 15, distance: 150, year: [365, 'days'], day: [24, 'hours'],
    gravity: 1, moons: { count: 1 },
    fact: 'Our home, and the only place where we know life exists.',
  },
  moon: {
    width: 3475, mass: 0.012, temperature: [-173, 127], distance: 0.384, year: [27.3, 'days'], day: [29.5, 'days'],
    gravity: 0.17,
    fact: 'We always see the same side of the Moon. Chandrayaan-3 landed near its south pole in 2023.',
  },
  mars: {
    width: 6792, mass: 0.107, temperature: -65, distance: 228, year: [687, 'days'], day: [24.7, 'hours'],
    gravity: 0.38, moons: { count: 2 },
    fact: 'Rusty dust makes it red. It has the tallest volcano we know, Olympus Mons.',
  },
  jupiter: {
    width: 142984, mass: 318, temperature: -110, distance: 779, year: [11.9, 'years'], day: [9.9, 'hours'],
    gravity: 2.4, moons: { count: 90, more: true },
    fact: 'The biggest planet. Its Great Red Spot is a storm wider than Earth.',
  },
  saturn: {
    width: 120536, mass: 95, temperature: -140, distance: 1430, year: [29.4, 'years'], day: [10.7, 'hours'],
    gravity: 0.92, moons: { count: 270, more: true },
    fact: 'Its rings are made of countless pieces of ice and rock.',
  },
  uranus: {
    width: 51118, mass: 14.5, temperature: -195, distance: 2870, year: [84, 'years'], day: [17.2, 'hours'],
    gravity: 0.89, moons: { count: 28, more: true },
    fact: 'It spins lying on its side, like a rolling ball.',
  },
  neptune: {
    width: 49528, mass: 17.1, temperature: -200, distance: 4500, year: [165, 'years'], day: [16.1, 'hours'],
    gravity: 1.1, moons: { count: 16, more: true },
    fact: 'The farthest planet. Its winds blow faster than 2,000 km per hour.',
  },
};

/** Real facts for a body of the Solar System scene, or null if it is not one (or no longer is). */
export function realFactsFor(body: CelestialBodyData): RealFacts | null {
  if (body.id === 'sun' && body.type !== 'star') return null;
  return Object.prototype.hasOwnProperty.call(REAL_FACTS, body.id) ? REAL_FACTS[body.id] : null;
}

const SUN_MASS = 10000;

export function createSolarSystem(engine: GravityEngine): CelestialBodyData[] {
  const planet = (
    name: string,
    type: BodyType,
    mass: number,
    radius: number,
    dist: number,
    angle: number,
    color: string,
    temperature: number
  ): CelestialBodyData => {
    const speed = Math.sqrt((engine.G * SUN_MASS) / dist);
    // Start with a short trail so the direction of travel shows immediately
    const trail: Vector2D[] = [];
    for (let i = 45; i >= 1; i--) {
      const past = angle - i * 0.02;
      trail.push({ x: Math.cos(past) * dist, y: Math.sin(past) * dist });
    }
    return {
      id: name.toLowerCase(),
      name,
      type,
      mass,
      radius,
      position: { x: Math.cos(angle) * dist, y: Math.sin(angle) * dist },
      velocity: { x: -Math.sin(angle) * speed, y: Math.cos(angle) * speed },
      color,
      trail,
      temperature,
      coreFuel: 0,
      spinAngle: Math.random() * Math.PI,
      spinSpeed: 0.45,
      isDestroyed: false,
    };
  };

  const sun: CelestialBodyData = {
    id: 'sun',
    name: 'Sun',
    type: 'star',
    mass: SUN_MASS,
    radius: 9.5,
    position: { x: 0, y: 0 },
    velocity: { x: 0, y: 0 },
    color: '#f59e0b',
    trail: [],
    temperature: 5778,
    coreFuel: 1.0,
    spinAngle: 0,
    spinSpeed: 0.12,
    isDestroyed: false,
  };
  const earth = planet('Earth', 'terrestrial', 8.0, 1.45, 82, -2.0, '#38bdf8', 288);
  const saturn = planet('Saturn', 'gas_giant', 8.0, 2.9, 196, -0.7, '#fde047', 134);
  saturn.rings = {
    innerRadius: saturn.radius * 1.4,
    outerRadius: saturn.radius * 2.4,
    color: '#fef08a',
  };

  // The outer planets start near the camera's line of sight, so a tall phone screen shows them all
  const bodies = [
    sun,
    planet('Mercury', 'terrestrial', 0.055, 0.85, 34, -2.6, '#94a3b8', 440),
    planet('Venus', 'terrestrial', 0.815, 1.25, 54, 0.3, '#eab308', 737),
    earth,
    planet('Mars', 'terrestrial', 0.5, 0.75, 110, 2.5, '#ef4444', 210),
    planet('Jupiter', 'gas_giant', 14.0, 3.2, 148, -1.47, '#fb923c', 165),
    saturn,
    planet('Uranus', 'gas_giant', 1.5, 2.0, 234, -1.22, '#7dd3d8', 78),
    planet('Neptune', 'gas_giant', 1.7, 1.95, 268, -0.95, '#4f7ddb', 73),
  ];

  const moon = engine.createStableMoon(earth, bodies, { id: 'moon', name: 'Moon', color: '#cbd5e1' });
  if (moon) bodies.push(moon);
  return bodies;
}
