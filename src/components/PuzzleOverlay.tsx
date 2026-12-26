// ============================================================================
// CosmoForge Web: Gamified Orbital Puzzles & Missions Overlay
// Conforms to Technical Specifications Section 4: Gamified Challenges
// ============================================================================

import React, { useState } from 'react';
import { CelestialBodyData, PuzzleMission } from '../types';
import { Award, CalendarCheck, CheckCircle2, ChevronDown, ChevronUp, Lock, RotateCcw, Star, Trophy, XCircle } from 'lucide-react';
import confetti from 'canvas-confetti';
import { useMonetization } from '../monetization/MonetizationContext';
import { nearestLagrangePoint } from '../engine/lagrange';
import { DailyChallenge } from '../data/dailyChallenge';
import { DailyRecord } from '../journey';
import { PuzzleStars } from '../progress';
import { Message, msg, useT } from '../i18n';

/** Stands for the daily challenge where a puzzle index is expected */
export const DAILY_PUZZLE_INDEX = -1;

interface PuzzleOverlayProps {
  onLoadMissionBodies: (bodies: CelestialBodyData[]) => void;
  activeMissionIndex: number;
  onSelectMissionIndex: (index: number) => void;
  evalResult: {
    status: 'in_progress' | 'victory' | 'defeat';
    stars: number;
    progress: number;
    feedback: Message;
  };
  onResetMission: () => void;
  /** Best saved result per puzzle id */
  bestStars: PuzzleStars;
  daily: DailyChallenge;
  dailyRecord: DailyRecord;
  onSelectDaily: () => void;
}

/** Orbital energy and periapsis of a body around a central mass (G = 1). */
function orbitAround(body: CelestialBodyData, center: Pick<CelestialBodyData, 'mass' | 'position' | 'velocity'>) {
  const dx = body.position.x - center.position.x;
  const dy = body.position.y - center.position.y;
  const vx = body.velocity.x - center.velocity.x;
  const vy = body.velocity.y - center.velocity.y;
  const mu = center.mass + body.mass;
  const h = dx * vy - dy * vx;
  const energy = 0.5 * (vx * vx + vy * vy) - mu / Math.hypot(dx, dy);
  const ecc = Math.sqrt(Math.max(0, 1 + (2 * energy * h * h) / (mu * mu)));
  return { isBound: energy < 0, periapsis: (h * h) / (mu * (1 + ecc)) };
}

const LAGRANGE_TOLERANCE = 12.0;

export const PUZZLE_MISSIONS: PuzzleMission[] = [
  {
    id: 'm1_orbital_injection',
    title: '1. The Orbital Injection',
    description: 'Slingshot a space probe into a stable circular orbit around Earth without crashing or escaping.',
    targetObjective: 'Achieve circular orbit (e ≤ 0.08) and survive 5 seconds.',
    setup: () => [
      {
        id: 'earth_m1',
        name: 'Earth',
        type: 'terrestrial',
        mass: 1000.0,
        radius: 8.0,
        position: { x: 0, y: 0 },
        velocity: { x: 0, y: 0 },
        color: '#38bdf8',
        trail: [],
        temperature: 288,
        coreFuel: 0,
        spinAngle: 0,
        spinSpeed: 0.05,
        isDestroyed: false,
      },
    ],
    isHolding: (bodies) => {
      const [earth, probe] = bodies;
      if (!earth || !probe || probe.isDestroyed) return false;
      const orbit = orbitAround(probe, earth);
      return orbit.isBound && orbit.periapsis > earth.radius + probe.radius;
    },
    evaluate: (bodies, elapsed) => {
      if (bodies.length < 2) {
        return {
          status: 'in_progress',
          stars: 0,
          progress: 0,
          feedback: msg('Use Slingshot mode to launch a probe into Earth orbit.'),
        };
      }
      const earth = bodies[0];
      const probe = bodies[1];

      if (probe.isDestroyed) {
        return {
          status: 'defeat',
          stars: 0,
          progress: 0,
          feedback: msg('Probe was destroyed by collision!'),
        };
      }

      const dx = probe.position.x - earth.position.x;
      const dy = probe.position.y - earth.position.y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist <= earth.radius) {
        probe.isDestroyed = true;
        return {
          status: 'defeat',
          stars: 0,
          progress: 0,
          feedback: msg('Probe impacted Earth surface!'),
        };
      }
      if (dist > 160) {
        return {
          status: 'defeat',
          stars: 0,
          progress: 0,
          feedback: msg('Probe escaped Earth gravitational well!'),
        };
      }

      // Orbital elements
      const vx = probe.velocity.x - earth.velocity.x;
      const vy = probe.velocity.y - earth.velocity.y;
      const v2 = vx * vx + vy * vy;
      const mu = 1.0 * (earth.mass + probe.mass);
      const h = dx * vy - dy * vx;
      const energy = 0.5 * v2 - mu / dist;
      const ecc = Math.sqrt(Math.max(0, 1.0 + (2.0 * energy * h * h) / (mu * mu)));

      if (elapsed === 0) {
        return {
          status: 'in_progress',
          stars: 0,
          progress: 0,
          feedback: energy >= 0
            ? msg('Too fast! Probe is escaping Earth.')
            : msg('Orbit too low: probe will hit Earth.'),
        };
      }

      const reqTime = 5.0;
      const progress = Math.min(1.0, elapsed / reqTime);

      if (elapsed >= reqTime) {
        const stars = ecc <= 0.08 ? 3 : ecc <= 0.2 ? 2 : 1;
        return {
          status: 'victory',
          stars,
          progress: 1.0,
          feedback: msg('Orbit Stable! Eccentricity: {ecc}. You achieved {stars} stars!', { ecc: ecc.toFixed(3), stars }),
        };
      }

      return {
        status: 'in_progress',
        stars: 0,
        progress,
        feedback: msg('Holding orbit... Eccentricity: {ecc}. Progress: {percent}%', {
          ecc: ecc.toFixed(3),
          percent: (progress * 100).toFixed(0),
        }),
      };
    },
  },
  {
    id: 'm2_lagrange_parking',
    title: '2. Lagrange Parking',
    description: 'Park a space telescope into the L1, L4 or L5 gravitational equilibrium sweet spot of Earth-Moon.',
    targetObjective: 'Maintain station-keeping within equilibrium zone for 6 seconds.',
    setup: () => {
      const G = 1.0;
      const mEarth = 1000.0;
      const mMoon = 60.0;
      const totalM = mEarth + mMoon;
      const r = 60.0;
      const vRel = Math.sqrt((G * totalM) / r);

      return [
        {
          id: 'earth_m2',
          name: 'Earth',
          type: 'terrestrial',
          mass: mEarth,
          radius: 6.0,
          position: { x: -(mMoon / totalM) * r, y: 0 },
          velocity: { x: 0, y: -(mMoon / totalM) * vRel },
          color: '#38bdf8',
          trail: [],
          temperature: 288,
          coreFuel: 0,
          spinAngle: 0,
          spinSpeed: 0.05,
          isDestroyed: false,
        },
        {
          id: 'moon_m2',
          name: 'Moon',
          type: 'moon',
          mass: mMoon,
          radius: 2.2,
          position: { x: (mEarth / totalM) * r, y: 0 },
          velocity: { x: 0, y: (mEarth / totalM) * vRel },
          color: '#cbd5e1',
          trail: [],
          temperature: 250,
          coreFuel: 0,
          spinAngle: 0,
          spinSpeed: 0.05,
          isDestroyed: false,
        },
      ];
    },
    isHolding: (bodies) => {
      const [earth, moon, probe] = bodies;
      if (!earth || !moon || !probe || probe.isDestroyed) return false;
      return nearestLagrangePoint(earth, moon, probe).distance <= LAGRANGE_TOLERANCE;
    },
    evaluate: (bodies, elapsed) => {
      if (bodies.length < 3) {
        return {
          status: 'in_progress',
          stars: 0,
          progress: 0,
          feedback: msg('Deploy space telescope probe near the L1, L4 or L5 sweet spot.'),
        };
      }
      const earth = bodies[0];
      const moon = bodies[1];
      const tele = bodies[2];

      if (tele.isDestroyed) {
        return { status: 'defeat', stars: 0, progress: 0, feedback: msg('Telescope collided with celestial body!') };
      }

      const { point, distance } = nearestLagrangePoint(earth, moon, tele);
      if (distance <= LAGRANGE_TOLERANCE) {
        const reqTime = 6.0;
        const progress = Math.min(1.0, elapsed / reqTime);
        if (elapsed >= reqTime) {
          return { status: 'victory', stars: 3, progress: 1.0, feedback: msg('Lagrange Station-Keeping Successful!') };
        }
        return { status: 'in_progress', stars: 0, progress, feedback: msg('Holding {point} point... {percent}%', { point, percent: (progress * 100).toFixed(0) }) };
      }

      return { status: 'in_progress', stars: 0, progress: 0, feedback: msg('Distance to {point} point: {distance} units.', { point, distance: distance.toFixed(1) }) };
    },
  },
  {
    id: 'm3_planetary_defense',
    title: '3. Planetary Defense',
    description: 'An extinction asteroid is on direct collision course with Earth. Deploy a gravity-tractor probe to deflect it.',
    targetObjective: 'Alter asteroid trajectory to achieve safe flyby distance > 30 units.',
    setup: () => [
      {
        id: 'earth_m3',
        name: 'Earth',
        type: 'terrestrial',
        mass: 2000.0,
        radius: 8.0,
        position: { x: 0, y: 0 },
        velocity: { x: 0, y: 0 },
        color: '#38bdf8',
        trail: [],
        temperature: 288,
        coreFuel: 0,
        spinAngle: 0,
        spinSpeed: 0.05,
        isDestroyed: false,
      },
      {
        id: 'asteroid_m3',
        name: 'Apophis',
        type: 'asteroid',
        mass: 30.0,
        radius: 1.5,
        position: { x: 130.0, y: 1.0 },
        velocity: { x: -11.5, y: 0 },
        color: '#94a3b8',
        trail: [],
        temperature: 200,
        coreFuel: 0,
        spinAngle: 0,
        spinSpeed: 0.1,
        isDestroyed: false,
      },
    ],
    evaluate: (bodies, elapsed) => {
      const earth = bodies[0];
      const ast = bodies[1];
      if (!ast || ast.isDestroyed) {
        return { status: 'defeat', stars: 0, progress: 0, feedback: msg('Extinction Impact Occurred on Earth!') };
      }

      const dist = Math.sqrt((ast.position.x - earth.position.x) ** 2 + (ast.position.y - earth.position.y) ** 2);
      if (dist <= earth.radius + ast.radius) {
        ast.isDestroyed = true;
        return { status: 'defeat', stars: 0, progress: 0, feedback: msg('Cataclysmic asteroid impact!') };
      }

      if (ast.position.x < -20.0) {
        if (dist >= 30.0) {
          return { status: 'victory', stars: 3, progress: 1.0, feedback: msg('Earth Saved! Deflected to {distance} AU!', { distance: dist.toFixed(1) }) };
        } else {
          return { status: 'victory', stars: 1, progress: 1.0, feedback: msg('Close shave! Flyby distance: {distance} AU.', { distance: dist.toFixed(1) }) };
        }
      }

      return { status: 'in_progress', stars: 0, progress: Math.min(1.0, elapsed / 8.0), feedback: msg('Asteroid inbound! Dist: {distance} units.', { distance: dist.toFixed(1) }) };
    },
  },
  {
    id: 'm4_barycentric_ballet',
    title: '4. Barycentric Ballet',
    description: 'Two massive stars orbit their barycenter. Place an inhabited planet into a stable circumbinary orbit.',
    targetObjective: 'Circumbinary orbit radius 50-160 units stable for 8 seconds.',
    setup: () => {
      const G = 1.0;
      const m1 = 1500.0;
      const m2 = 1200.0;
      const totalM = m1 + m2;
      const sep = 25.0;
      const vRel = Math.sqrt((G * totalM) / sep);

      return [
        {
          id: 'starA',
          name: 'Sol A',
          type: 'star',
          mass: m1,
          radius: 5.0,
          position: { x: -(m2 / totalM) * sep, y: 0 },
          velocity: { x: 0, y: -(m2 / totalM) * vRel },
          color: '#f59e0b',
          trail: [],
          temperature: 5800,
          coreFuel: 1.0,
          spinAngle: 0,
          spinSpeed: 0.05,
          isDestroyed: false,
        },
        {
          id: 'starB',
          name: 'Sol B',
          type: 'star',
          mass: m2,
          radius: 4.2,
          position: { x: (m1 / totalM) * sep, y: 0 },
          velocity: { x: 0, y: (m1 / totalM) * vRel },
          color: '#ec4899',
          trail: [],
          temperature: 4600,
          coreFuel: 1.0,
          spinAngle: 0,
          spinSpeed: 0.05,
          isDestroyed: false,
        },
      ];
    },
    isHolding: (bodies) => {
      const [starA, starB, planet] = bodies;
      if (!starA || !starB || !planet || planet.isDestroyed) return false;
      const dist = Math.hypot(planet.position.x, planet.position.y);
      const mass = starA.mass + starB.mass;
      const barycenter = {
        mass,
        position: { x: 0, y: 0 },
        velocity: {
          x: (starA.mass * starA.velocity.x + starB.mass * starB.velocity.x) / mass,
          y: (starA.mass * starA.velocity.y + starB.mass * starB.velocity.y) / mass,
        },
      };
      return dist >= 40 && dist <= 180 && orbitAround(planet, barycenter).isBound;
    },
    evaluate: (bodies, elapsed) => {
      if (bodies.length < 3) {
        return { status: 'in_progress', stars: 0, progress: 0, feedback: msg('Launch inhabited planet into circumbinary orbit.') };
      }
      const planet = bodies[2];
      if (planet.isDestroyed) {
        return { status: 'defeat', stars: 0, progress: 0, feedback: msg('Planet collided with binary star!') };
      }

      const dist = Math.sqrt(planet.position.x ** 2 + planet.position.y ** 2);
      if (dist < 40 || dist > 180) {
        return { status: 'defeat', stars: 0, progress: 0, feedback: msg('Planet left stable circumbinary habitable zone!') };
      }

      if (elapsed === 0) {
        return { status: 'in_progress', stars: 0, progress: 0, feedback: msg('Too fast! Planet is escaping the binary.') };
      }

      const reqTime = 8.0;
      const progress = Math.min(1.0, elapsed / reqTime);
      if (elapsed >= reqTime) {
        return { status: 'victory', stars: 3, progress: 1.0, feedback: msg('Circumbinary Ballet Mastered!') };
      }

      return { status: 'in_progress', stars: 0, progress, feedback: msg('Circumbinary orbit stable... {percent}%', { percent: (progress * 100).toFixed(0) }) };
    },
  },
  {
    id: 'm5_ring_smith',
    title: '5. The Ring Smith',
    description: 'Carefully de-orbit an icy moon so that it crosses the gas giant Roche limit, forging a glorious ring system.',
    targetObjective: 'Cross fluid Roche limit without crashing into planet surface.',
    setup: () => [
      {
        id: 'chronos',
        name: 'Chronos',
        type: 'gas_giant',
        mass: 3000.0,
        radius: 12.0,
        position: { x: 0, y: 0 },
        velocity: { x: 0, y: 0 },
        color: '#fbbf24',
        trail: [],
        temperature: 165,
        coreFuel: 0,
        spinAngle: 0,
        spinSpeed: 0.05,
        isDestroyed: false,
      },
      {
        id: 'cryo',
        name: 'Cryo Moon',
        type: 'moon',
        mass: 10.0,
        radius: 2.0,
        position: { x: 55.0, y: 0 },
        velocity: { x: 0, y: Math.sqrt(3000.0 / 55.0) },
        color: '#e2e8f0',
        trail: [],
        temperature: 100,
        coreFuel: 0,
        spinAngle: 0,
        spinSpeed: 0.05,
        isDestroyed: false,
      },
    ],
    evaluate: (bodies, elapsed) => {
      const giant = bodies[0];
      const moon = bodies[1];

      if (giant.rings) {
        return {
          status: 'victory',
          stars: 3,
          progress: 1.0,
          feedback: msg('Glorious Saturn-style planetary rings created! 85% particle retention!'),
        };
      }

      if (!moon || moon.isDestroyed) {
        return { status: 'defeat', stars: 0, progress: 0, feedback: msg('Moon crashed into planet core!') };
      }

      const dist = Math.sqrt(moon.position.x ** 2 + moon.position.y ** 2);
      return {
        status: 'in_progress',
        stars: 0,
        progress: Math.min(1.0, elapsed / 8.0),
        feedback: msg('Nudge moon inward towards Roche threshold... Distance: {distance} units.', { distance: dist.toFixed(1) }),
      };
    },
  },
];

export const PuzzleOverlay: React.FC<PuzzleOverlayProps> = ({
  onLoadMissionBodies,
  activeMissionIndex,
  onSelectMissionIndex,
  evalResult,
  onResetMission,
  bestStars,
  daily,
  dailyRecord,
  onSelectDaily,
}) => {
  const t = useT();
  const isDaily = activeMissionIndex === DAILY_PUZZLE_INDEX;
  const mission = isDaily ? daily : PUZZLE_MISSIONS[activeMissionIndex];
  const isDailyDone = dailyRecord.last === daily.dateKey;
  const [isCollapsed, setIsCollapsed] = useState(false);
  const { isUnlocked, requireAccess } = useMonetization();

  const handleSelect = (idx: number) => {
    requireAccess(`puzzle:${idx}`, PUZZLE_MISSIONS[idx].title, () => {
      onSelectMissionIndex(idx);
      onLoadMissionBodies(PUZZLE_MISSIONS[idx].setup());
    });
  };

  // Trigger Confetti on Victory
  React.useEffect(() => {
    if (evalResult.status === 'victory') {
      confetti({
        particleCount: 100,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#00f0ff', '#8b5cf6', '#f59e0b', '#ec4899'],
      });
    }
  }, [evalResult.status]);

  return (
    <div
      className="absolute top-[7.75rem] lg:top-20 left-2 right-2 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-[480px] max-h-[44dvh] lg:max-h-[75dvh] overflow-y-auto overscroll-contain z-20 bg-slate-950/95 lg:bg-slate-950/90 lg:backdrop-blur-md border border-slate-800/80 rounded-2xl p-3 sm:p-4 shadow-2xl space-y-2.5 sm:space-y-3"
      onMouseDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* Level Selector Tabs */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800">
        <div className="flex flex-wrap items-center gap-1 py-0.5 min-w-0">
          <button
            type="button"
            onClick={onSelectDaily}
            className={`min-h-[30px] px-2.5 py-1 text-xs font-bold rounded-lg transition-all flex items-center gap-1 ${
              isDaily
                ? 'bg-fuchsia-600 text-white shadow-md shadow-fuchsia-600/30'
                : 'bg-fuchsia-950/60 text-fuchsia-200 border border-fuchsia-500/50'
            }`}
          >
            <CalendarCheck className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>{t('Today')}</span>
            {isDailyDone && (
              <span
                className="flex items-center text-amber-300"
                aria-label={t('Best: {stars} of 3 stars', { stars: dailyRecord.stars })}
              >
                {dailyRecord.stars}
                <Star className="w-3 h-3 fill-amber-300" aria-hidden="true" />
              </span>
            )}
          </button>
          {PUZZLE_MISSIONS.map((m, idx) => {
            const locked = !isUnlocked(`puzzle:${idx}`);
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => handleSelect(idx)}
                className={`min-h-[30px] px-2.5 py-1 text-xs font-bold rounded-lg transition-all flex items-center gap-1 ${
                  activeMissionIndex === idx
                    ? 'bg-fuchsia-600 text-white shadow-md shadow-fuchsia-600/30'
                    : 'bg-slate-900/60 text-slate-400 hover:text-slate-200 border border-slate-800'
                }`}
              >
                {locked && <Lock className="w-3 h-3 text-amber-300 shrink-0" aria-hidden="true" />}
                <span>L{idx + 1}</span>
                {bestStars[m.id] && (
                  <span
                    className="flex items-center text-amber-300"
                    aria-label={t('Best: {stars} of 3 stars', { stars: bestStars[m.id] })}
                  >
                    {bestStars[m.id]}
                    <Star className="w-3 h-3 fill-amber-300" aria-hidden="true" />
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onResetMission}
            aria-label={t('Restart Mission')}
            className="min-w-[32px] min-h-[32px] flex items-center justify-center p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
            title={t('Restart Mission')}
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setIsCollapsed((c) => !c)}
            aria-expanded={!isCollapsed}
            aria-label={isCollapsed ? t('Expand puzzle panel') : t('Collapse puzzle panel')}
            className="min-w-[32px] min-h-[32px] flex items-center justify-center p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
            title={isCollapsed ? t('Expand Puzzle') : t('Collapse to View 3D')}
          >
            {isCollapsed ? (
              <ChevronDown className="w-4 h-4" aria-hidden="true" />
            ) : (
              <ChevronUp className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {isCollapsed ? (
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-bold text-slate-100 flex items-center gap-1.5 truncate">
            <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
            <span className="truncate">{t(mission.title)}</span>
          </span>
          <span className="text-[11px] font-mono text-fuchsia-300 shrink-0">
            {(evalResult.progress * 100).toFixed(0)}%
          </span>
        </div>
      ) : (
        <>
          {/* Mission Objective & Title */}
          <div>
            <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
              <span>{t(mission.title)}</span>
            </h3>
            <p className="text-xs text-slate-300 mt-1">{t(mission.description)}</p>
            <p className="text-[11px] text-fuchsia-400 font-mono mt-1">
              {t('Target:')} {t(mission.targetObjective)}
            </p>
          </div>

          {/* Real-Time Mission Status & Progress */}
          <div className="bg-slate-900/60 p-2.5 sm:p-3 rounded-xl border border-slate-800/60 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-mono min-w-0">
                {evalResult.status === 'victory' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                ) : evalResult.status === 'defeat' ? (
                  <XCircle className="w-4 h-4 text-rose-400 shrink-0" aria-hidden="true" />
                ) : (
                  <Award className="w-4 h-4 text-cyan-400 animate-pulse shrink-0" aria-hidden="true" />
                )}
                <span
                  className={
                    evalResult.status === 'victory'
                      ? 'text-emerald-400 font-bold'
                      : evalResult.status === 'defeat'
                      ? 'text-rose-400 font-bold'
                      : 'text-slate-300'
                  }
                >
                  {evalResult.status === 'victory'
                    ? t('MISSION ACCOMPLISHED!')
                    : evalResult.status === 'defeat'
                    ? t('MISSION FAILED')
                    : t('MISSION IN PROGRESS')}
                </span>
              </div>

              {/* Star Rating Display */}
              <div className="flex items-center gap-0.5 shrink-0">
                {[1, 2, 3].map((star) => (
                  <Star
                    key={star}
                    className={`w-4 h-4 ${
                      star <= evalResult.stars
                        ? 'text-amber-400 fill-amber-400 drop-shadow-[0_0_6px_rgba(245,158,11,0.6)]'
                        : 'text-slate-700'
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Progress Bar */}
            <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  evalResult.status === 'victory'
                    ? 'bg-emerald-400'
                    : evalResult.status === 'defeat'
                    ? 'bg-rose-500'
                    : 'bg-gradient-to-r from-pulsar to-fuchsia-500'
                }`}
                style={{ width: `${evalResult.progress * 100}%` }}
              />
            </div>

            <p className="text-xs text-slate-300 font-mono">{t(evalResult.feedback)}</p>
            {isDaily && evalResult.status === 'victory' && (
              <p className="text-xs text-fuchsia-200">
                {t('Days finished: {total} · In a row: {streak}', {
                  total: dailyRecord.total,
                  streak: dailyRecord.streak,
                })}{' '}
                {t('A new challenge comes tomorrow.')}
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
};
