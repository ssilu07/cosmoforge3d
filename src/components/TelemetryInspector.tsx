// ============================================================================
// CosmoForge Web: Live Orbital Telemetry Inspector, Habitability & Δv Thrusters
// ============================================================================

import React, { useState } from 'react';
import {
  CelestialBodyData,
  ConicOrbitElements,
  DeltaVDirection,
  HabitabilityAssessment,
} from '../types';
import {
  Flame,
  Gauge,
  Orbit,
  Radius,
  Weight,
  X,
  Zap,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowUp,
  ArrowDown,
  CalendarDays,
  Sun,
  Sparkles,
  Moon,
  Sprout,
  Target,
  ChevronRight,
} from 'lucide-react';

import { RealFacts } from '../data/solarSystem';
import { surfaceTemperature } from '../engine/GravityEngine';
import { BODY_TYPE_NAMES, bodyName, getLanguage, useT } from '../i18n';

const PUSH_STRENGTHS = [
  { value: 0.25, label: 'Gentle' },
  { value: 0.5, label: 'Medium' },
  { value: 1.0, label: 'Strong' },
  { value: 2.0, label: 'Max' },
];

const Fact: React.FC<{ icon: React.ReactNode; label: string; value: string; note?: string }> = ({
  icon,
  label,
  value,
  note,
}) => (
  <div className="bg-slate-900/70 p-2 rounded-xl border border-slate-800/60">
    <div className="flex items-center gap-1 text-slate-400 text-[11px]">
      {icon} {label}
    </div>
    <div className="text-slate-100 font-bold mt-0.5">{value}</div>
    {note && <div className="text-[10px] text-slate-400">{note}</div>}
  </div>
);

interface TelemetryInspectorProps {
  selectedBody: CelestialBodyData | null;
  /** Real measured facts, shown instead of the simulation's own numbers */
  realFacts?: RealFacts | null;
  dominantAttractor: CelestialBodyData | null;
  conic: ConicOrbitElements | null;
  habitability?: HabitabilityAssessment | null;
  gravitationalConstant?: number;
  onClose: () => void;
  onDeltaVBurn?: (bodyId: string, direction: DeltaVDirection, dvMag: number) => void;
  onCircularize?: (bodyId: string) => void;
  onSpawnMoon?: (parentBody: CelestialBodyData) => void;
  onTriggerSupernova?: (body: CelestialBodyData) => void;
}

export const TelemetryInspector: React.FC<TelemetryInspectorProps> = ({
  selectedBody,
  realFacts = null,
  dominantAttractor,
  conic,
  habitability,
  gravitationalConstant = 1.0,
  onClose,
  onDeltaVBurn,
  onCircularize,
  onSpawnMoon,
  onTriggerSupernova,
}) => {
  const t = useT();
  const [dvStep, setDvStep] = useState<number>(0.5);

  if (!selectedBody) return null;

  const speed = Math.hypot(selectedBody.velocity.x, selectedBody.velocity.y);
  const relDist =
    dominantAttractor && dominantAttractor.id !== selectedBody.id
      ? Math.hypot(
          selectedBody.position.x - dominantAttractor.position.x,
          selectedBody.position.y - dominantAttractor.position.y
        )
      : null;
  const mu =
    dominantAttractor && dominantAttractor.id !== selectedBody.id
      ? gravitationalConstant * (dominantAttractor.mass + selectedBody.mass)
      : null;
  const vCirc = relDist && mu ? Math.sqrt(mu / Math.max(0.1, relDist)) : null;
  const vEsc = vCirc ? vCirc * Math.SQRT2 : null;

  const num = (n: number) => n.toLocaleString(getLanguage() === 'hi' ? 'en-IN' : 'en-US', { maximumFractionDigits: 3 });
  const degrees = (c: number) => `${num(c).replace('-', '−')} °C`;
  const TIME_TEXT = { hours: '{n} hours', days: '{n} days', years: '{n} years' } as const;
  const isMoon = selectedBody.type === 'moon';
  const isStar = selectedBody.type === 'star' || selectedBody.type === 'hypergiant';
  const orbitShape = !conic
    ? null
    : conic.eccentricity < 0.05
    ? 'Round'
    : conic.eccentricity < 1
    ? 'Oval'
    : 'Flying away';
  // The Solar System scene is not to scale, so its raw distances and times are not real units
  const distanceUnit = realFacts ? '' : ' AU';

  return (
    <div
      className="fixed lg:absolute bottom-2 left-2 right-2 lg:left-auto lg:right-3 lg:top-20 lg:bottom-3 z-30 lg:z-20 lg:w-72 max-h-[44dvh] lg:max-h-none bg-slate-950/95 lg:bg-slate-950/88 lg:backdrop-blur-md border border-slate-800/90 rounded-2xl p-3 lg:p-3.5 shadow-2xl space-y-2.5 overflow-y-auto overscroll-contain safe-bottom-inset"
      onMouseDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className="flex items-center justify-between pb-2 border-b border-slate-800">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-3.5 h-3.5 rounded-full shadow-md ring-2 ring-white/20 shrink-0"
            style={{
              backgroundColor: selectedBody.color,
              boxShadow: `0 0 12px ${selectedBody.color}`,
            }}
          />
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-100 leading-tight truncate">
              {bodyName(selectedBody.name)}
            </h3>
            <span className="text-[10px] text-cyan-400 font-mono uppercase tracking-wider">
              {selectedBody.type === 'star'
                ? t('Star')
                : realFacts && !isMoon
                ? t('Planet')
                : t(BODY_TYPE_NAMES[selectedBody.type])}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('Close details')}
          className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition shrink-0"
          title={t('Close details')}
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {realFacts && (
        <p className="text-xs leading-relaxed text-cyan-50 bg-cyan-950/50 border border-cyan-800/50 rounded-xl px-2.5 py-2">
          {t(realFacts.fact)}
        </p>
      )}

      {/* Main facts: real ones for the Solar System, the simulation's own elsewhere */}
      <div className="grid grid-cols-2 gap-1.5 text-xs">
        {realFacts ? (
          <>
            <Fact
              icon={<Radius className="w-3 h-3 text-cyan-400" />}
              label={t('Width')}
              value={t('{n} km', { n: num(realFacts.width) })}
              note={
                selectedBody.id === 'earth'
                  ? undefined
                  : t('{n} × Earth', { n: num(Number((realFacts.width / 12756).toPrecision(2))) })
              }
            />
            <Fact
              icon={<Weight className="w-3 h-3 text-amber-400" />}
              label={t('Mass')}
              value={t('{n} × Earth', { n: num(realFacts.mass) })}
            />
            <Fact
              icon={<Flame className="w-3 h-3 text-rose-400" />}
              label={t('Temperature')}
              value={
                (selectedBody.impactHeat ?? 0) > 0.02
                  ? degrees(Math.round(surfaceTemperature(selectedBody) - 273.15))
                  : Array.isArray(realFacts.temperature)
                  ? t('{a} to {b}', { a: degrees(realFacts.temperature[0]), b: degrees(realFacts.temperature[1]) })
                  : degrees(realFacts.temperature)
              }
            />
            <Fact
              icon={<ArrowDown className="w-3 h-3 text-violet-400" />}
              label={t('Gravity')}
              value={t('{n} × Earth', { n: num(realFacts.gravity) })}
            />
            {realFacts.distance !== undefined && (
              <Fact
                icon={<Orbit className="w-3 h-3 text-purple-400" />}
                label={isMoon ? t('From Earth') : t('From the Sun')}
                value={
                  isMoon
                    ? t('{n} km', { n: num(realFacts.distance * 1e6) })
                    : t('{n} million km', { n: num(realFacts.distance) })
                }
              />
            )}
            {realFacts.year && (
              <Fact
                icon={<CalendarDays className="w-3 h-3 text-emerald-400" />}
                label={isMoon ? t('Trip around Earth') : t('One year')}
                value={t(TIME_TEXT[realFacts.year[1]], { n: num(realFacts.year[0]) })}
              />
            )}
            <Fact
              icon={<Sun className="w-3 h-3 text-amber-300" />}
              label={isStar ? t('One spin') : t('One day')}
              value={t(TIME_TEXT[realFacts.day[1]], { n: num(realFacts.day[0]) })}
            />
            {realFacts.moons && (
              <Fact
                icon={<Moon className="w-3 h-3 text-slate-300" />}
                label={t('Moons')}
                value={`${realFacts.moons.count}${realFacts.moons.more ? '+' : ''}`}
              />
            )}
          </>
        ) : (
          <>
            <Fact
              icon={<Weight className="w-3 h-3 text-amber-400" />}
              label={t('Mass')}
              value={t('{n} × Earth', { n: num(selectedBody.mass) })}
            />
            <Fact
              icon={<Radius className="w-3 h-3 text-cyan-400" />}
              label={t('Width')}
              value={t('{n} × Earth', { n: num(Number(selectedBody.radius.toFixed(2))) })}
            />
            <Fact
              icon={<Gauge className="w-3 h-3 text-emerald-400" />}
              label={t('Speed')}
              value={`${speed.toFixed(1)} km/s`}
            />
            <Fact
              icon={<Flame className="w-3 h-3 text-rose-400" />}
              label={t('Temperature')}
              value={degrees(Math.round(surfaceTemperature(selectedBody) - 273.15))}
            />
          </>
        )}
      </div>

      {/* Astrobiology & Habitability Meter */}
      {habitability &&
        habitability.status !== 'Exotic' &&
        habitability.status !== 'Spacecraft' && (
          <div className="bg-slate-900/70 p-2.5 rounded-xl border border-slate-800/70 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-300 flex items-center gap-1 font-bold">
                <Sprout className="w-3.5 h-3.5 text-emerald-400" /> {t('Could life exist?')}
              </span>
              <span
                className={`px-1.5 py-0.5 rounded font-bold ${
                  habitability.status === 'Habitable'
                    ? 'bg-emerald-950 text-emerald-300 border border-emerald-700/60'
                    : habitability.status === 'Too Hot'
                    ? 'bg-rose-950 text-rose-300 border border-rose-700/60'
                    : habitability.status === 'Frozen'
                    ? 'bg-sky-950 text-sky-300 border border-sky-700/60'
                    : 'bg-amber-950 text-amber-300 border border-amber-700/60'
                }`}
              >
                {t(habitability.status)}
              </span>
            </div>

            <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  habitability.score >= 70
                    ? 'bg-gradient-to-r from-emerald-500 to-cyan-400'
                    : habitability.score >= 35
                    ? 'bg-amber-400'
                    : 'bg-rose-500'
                }`}
                style={{ width: `${habitability.score}%` }}
              />
            </div>

            <div className="text-[11px] text-slate-400">
              <span>{t(habitability.label)}</span>
            </div>
          </div>
        )}

      {orbitShape && (
        <div className="flex items-center justify-between text-xs px-0.5">
          <span className="text-slate-400 flex items-center gap-1">
            <Orbit className="w-3.5 h-3.5 text-purple-400" /> {t('Path shape')}
          </span>
          <span className="font-bold text-slate-100">{t(orbitShape)}</span>
        </div>
      )}

      {/* Vector Δv Thrusters & Cataclysm Actions */}
      <div className="pt-2 border-t border-slate-800/80 space-y-2">
        <div className="flex items-center justify-between text-xs text-slate-300 font-bold">
          <span className="flex items-center gap-1">
            <Zap className="w-3 h-3 text-cyan-400" /> {t('Push it')}
          </span>
        </div>

        {/* Δv Step Size Selector */}
        {onDeltaVBurn && (
          <>
            <div className="flex items-center gap-1 bg-slate-900/80 p-0.5 rounded-lg border border-slate-800 text-[11px]">
              {PUSH_STRENGTHS.map(({ value: val, label }) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setDvStep(val)}
                  className={`flex-1 py-0.5 rounded transition ${
                    dvStep === val
                      ? 'bg-cyan-500/25 text-cyan-200 font-bold border border-cyan-500/40'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {t(label)}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onDeltaVBurn(selectedBody.id, 'prograde', dvStep)}
                className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-xl text-[11px] font-semibold bg-emerald-950/50 hover:bg-emerald-900/60 text-emerald-300 border border-emerald-800/60 transition active:scale-95"
                title={t('Push it forward along its path')}
              >
                <ArrowUpRight className="w-3.5 h-3.5" /> {t('Speed Up')}
              </button>
              <button
                type="button"
                onClick={() => onDeltaVBurn(selectedBody.id, 'retrograde', dvStep)}
                className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-xl text-[11px] font-semibold bg-amber-950/50 hover:bg-amber-900/60 text-amber-300 border border-amber-800/60 transition active:scale-95"
                title={t('Push it backward along its path')}
              >
                <ArrowDownLeft className="w-3.5 h-3.5" /> {t('Slow Down')}
              </button>
              <button
                type="button"
                onClick={() => onDeltaVBurn(selectedBody.id, 'radial_out', dvStep)}
                className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-xl text-[11px] font-semibold bg-sky-950/50 hover:bg-sky-900/60 text-sky-300 border border-sky-800/60 transition active:scale-95"
                title={t('Push it away from the center')}
              >
                <ArrowUp className="w-3.5 h-3.5" /> {t('Push Outward')}
              </button>
              <button
                type="button"
                onClick={() => onDeltaVBurn(selectedBody.id, 'radial_in', dvStep)}
                className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-xl text-[11px] font-semibold bg-violet-950/50 hover:bg-violet-900/60 text-violet-300 border border-violet-800/60 transition active:scale-95"
                title={t('Push it toward the center')}
              >
                <ArrowDown className="w-3.5 h-3.5" /> {t('Pull Inward')}
              </button>
            </div>
          </>
        )}

        <div className="grid grid-cols-2 gap-1.5">
          {onCircularize && dominantAttractor && dominantAttractor.id !== selectedBody.id && (
            <button
              type="button"
              onClick={() => onCircularize(selectedBody.id)}
              className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-xl text-[11px] font-semibold bg-cyan-950/60 hover:bg-cyan-900/70 text-cyan-200 border border-cyan-700/60 transition active:scale-95"
              title={t('Give it just the right speed for a round orbit')}
            >
              <Target className="w-3.5 h-3.5" /> {t('Make It Round')}
            </button>
          )}

          {onSpawnMoon &&
            selectedBody.type !== 'moon' &&
            selectedBody.type !== 'asteroid' &&
            selectedBody.type !== 'comet' &&
            selectedBody.type !== 'spacecraft' && (
              <button
                type="button"
                onClick={() => onSpawnMoon(selectedBody)}
                className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-xl text-[11px] font-semibold bg-indigo-950/50 hover:bg-indigo-900/60 text-indigo-300 border border-indigo-800/60 transition active:scale-95"
                title={t('Place an icy moon in orbit around this body')}
              >
                <Moon className="w-3.5 h-3.5" /> {t('Add Moon')}
              </button>
            )}

          {onTriggerSupernova && (
            <button
              type="button"
              onClick={() => onTriggerSupernova(selectedBody)}
              className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-xl text-[11px] font-semibold bg-rose-950/60 hover:bg-rose-900/70 text-rose-300 border border-rose-800/60 transition active:scale-95"
              title={t('Explode it')}
            >
              <Sparkles className="w-3.5 h-3.5" /> {isStar ? t('Supernova') : t('Blow Up')}
            </button>
          )}
        </div>
      </div>

      {/* Exact numbers for students who want them */}
      {conic && (
        <details className="cosmoforge-accordion bg-slate-900/50 rounded-xl border border-slate-800/70 px-2.5 py-2 text-[11px]">
          <summary className="flex items-center gap-1 text-cyan-300 font-semibold select-none">
            <ChevronRight className="w-3 h-3" /> {t('Orbit numbers (advanced)')}
          </summary>
          <div className="pt-1.5 space-y-1 text-slate-400 border-t border-slate-800/60 mt-1.5 font-mono">
            {realFacts && (
              <p className="font-sans leading-snug pb-1">
                {t('These are from the model. It is squeezed to fit your screen, so they are not real distances or times.')}
              </p>
            )}
            {[
              [t('Eccentricity (e):'), conic.eccentricity.toFixed(4)],
              [
                t('Semi-Major Axis (a):'),
                Number.isFinite(conic.semiMajorAxis) ? conic.semiMajorAxis.toFixed(1) + distanceUnit : t('∞ (Escape)'),
              ],
              [
                t('One lap at 1x:'),
                Number.isFinite(conic.orbitalPeriod)
                  ? t('{n} seconds', { n: conic.orbitalPeriod.toFixed(0) })
                  : t('Unbound'),
              ],
              [t('Speed'), speed.toFixed(2)],
              ...(vCirc !== null && vEsc !== null
                ? [
                    ['v_circ = √(μ/r):', vCirc.toFixed(2)],
                    ['v_esc = √(2μ/r):', vEsc.toFixed(2)],
                  ]
                : []),
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-2">
                <span>{label}</span>
                <span className="text-slate-200 font-bold">{value}</span>
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
};
