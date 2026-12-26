// ============================================================================
// CosmoForge Web: Core Types & Interfaces
// ============================================================================

import type { Message } from './i18n';

export type BodyType =
  | 'asteroid'
  | 'comet'
  | 'moon'
  | 'dwarf_planet'
  | 'spacecraft'
  | 'terrestrial'
  | 'gas_giant'
  | 'red_dwarf'
  | 'star'
  | 'white_dwarf'
  | 'hypergiant'
  | 'pulsar'
  | 'black_hole';

export interface Vector2D {
  x: number;
  y: number;
}

export interface CelestialBodyData {
  id: string;
  name: string;
  type: BodyType;
  mass: number; // In Earth masses (M_earth)
  radius: number; // In Earth radii (R_earth)
  position: Vector2D; // In AU or scaled units
  velocity: Vector2D; // In km/s or scaled units
  color: string;
  trail: Vector2D[];
  temperature: number; // Kelvin
  /** Heat left over from the last collision, 1 (fully molten) down to 0. Kept apart from sunlight warming. */
  impactHeat?: number;
  /** World direction of that impact from the body's centre, and the body's spin at the time (radians) */
  impactAngle?: number;
  impactSpin?: number;
  coreFuel: number; // 0.0 - 1.0 for stars
  spinAngle: number; // Radians
  spinSpeed: number; // Radians per sec
  isDestroyed: boolean;
  deltaVUsed?: number; // Cumulative Δv spent (km/s)
  deltaVBudget?: number; // Optional Δv fuel budget (km/s)
  rings?: {
    innerRadius: number;
    outerRadius: number;
    color: string;
  };
}

/** What happened at the moment two bodies met. */
export interface ImpactDetails {
  /** Direction from the bigger body's centre to the point of contact (radians) */
  angle: number;
  /** How violent the impact was, 0 to 1 */
  heat: number;
}

export type WorkbenchMode = 'sandbox' | 'solar_system' | 'labs' | 'missions' | 'puzzles';

export type DeltaVDirection = 'prograde' | 'retrograde' | 'radial_out' | 'radial_in';

export interface HabitabilityAssessment {
  score: number;
  status: 'Habitable' | 'Too Hot' | 'Frozen' | 'No Surface' | 'No Air' | 'Exotic' | 'Spacecraft';
  label: string;
  tempKelvin: number;
  tempCelsius: number;
  hzInner: number | null;
  hzOuter: number | null;
  distanceToStar: number | null;
}

export interface ConicOrbitElements {
  semiMajorAxis: number;
  eccentricity: number;
  periapsisDistance: number;
  apoapsisDistance: number;
  orbitalPeriod: number;
  specificEnergy: number;
  type: 'Circular' | 'Elliptical' | 'Parabolic' | 'Hyperbolic';
}

export interface PuzzleMission {
  id: string;
  title: string;
  description: string;
  targetObjective: string;
  setup: () => CelestialBodyData[];
  /** For "hold for N seconds" goals: `elapsed` counts only while this is true and restarts when it is not. */
  isHolding?: (bodies: CelestialBodyData[]) => boolean;
  evaluate: (bodies: CelestialBodyData[], elapsed: number) => {
    status: 'in_progress' | 'victory' | 'defeat';
    stars: number;
    progress: number;
    feedback: Message;
  };
}

export interface RealMissionMetric {
  label: string;
  value: string;
  highlight?: 'cyan' | 'emerald' | 'amber' | 'rose';
}

export interface RealMissionEvaluation {
  phase: string;
  statusMessage: string;
  craftId: string;
  targetBodyId: string;
  metrics: RealMissionMetric[];
  recommendedBurn?: {
    label: string;
    factor: number;
    hint: string;
    relativeToBodyId?: string;
  };
}

export interface RealMissionDefinition {
  id: string;
  title: string;
  agency: string;
  year: number;
  subtitle: string;
  description: string;
  scienceNote: string;
  defaultCaption: string;
  recommendedTimeScale: number;
  setup: () => CelestialBodyData[];
  evaluate: (bodies: CelestialBodyData[], elapsed: number) => RealMissionEvaluation;
}

export interface SharedUniverseState {
  v: 1;
  mode: WorkbenchMode;
  bodies: CelestialBodyData[];
  selectedBodyId: string | null;
  timeScale: number;
  showTrajectories: boolean;
  showSpacetimeGrid: boolean;
  showVelocityVectors: boolean;
  missionIndex?: number;
  puzzleIndex?: number;
  labIndex?: number;
  showHabitableZone?: boolean;
  caption?: string;
}
