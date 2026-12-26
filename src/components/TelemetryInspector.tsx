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
  Sparkles,
  Moon,
  Sprout,
  Target,
  ChevronRight,
} from 'lucide-react';

import { BODY_TYPE_NAMES, bodyName, useT } from '../i18n';

interface TelemetryInspectorProps {
  selectedBody: CelestialBodyData | null;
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
              {selectedBody.type === 'star' ? t('Star') : t(BODY_TYPE_NAMES[selectedBody.type])}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('Close Telemetry Inspector')}
          className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition shrink-0"
          title={t('Close Inspector')}
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Primary Physical Stats */}
      <div className="grid grid-cols-2 gap-1.5 text-xs">
        <div className="bg-slate-900/70 p-2 rounded-xl border border-slate-800/60">
          <div className="flex items-center gap-1 text-slate-400 text-[10px] font-mono">
            <Weight className="w-3 h-3 text-amber-400" /> {t('Mass')}
          </div>
          <div className="text-slate-100 font-bold font-mono mt-0.5">
            {selectedBody.mass.toLocaleString(undefined, { maximumFractionDigits: 3 })} M⊕
          </div>
        </div>

        <div className="bg-slate-900/70 p-2 rounded-xl border border-slate-800/60">
          <div className="flex items-center gap-1 text-slate-400 text-[10px] font-mono">
            <Radius className="w-3 h-3 text-cyan-400" /> {t('Radius')}
          </div>
          <div className="text-slate-100 font-bold font-mono mt-0.5">
            {selectedBody.radius.toFixed(2)} R⊕
          </div>
        </div>

        <div className="bg-slate-900/70 p-2 rounded-xl border border-slate-800/60">
          <div className="flex items-center gap-1 text-slate-400 text-[10px] font-mono">
            <Gauge className="w-3 h-3 text-emerald-400" /> {t('Speed')}
          </div>
          <div className="text-slate-100 font-bold font-mono mt-0.5">
            {speed.toFixed(2)} km/s
          </div>
        </div>

        <div className="bg-slate-900/70 p-2 rounded-xl border border-slate-800/60">
          <div className="flex items-center gap-1 text-slate-400 text-[10px] font-mono">
            <Flame className="w-3 h-3 text-rose-400" /> {t('Temp')}
          </div>
          <div className="text-slate-100 font-bold font-mono mt-0.5">
            {selectedBody.temperature.toFixed(0)} K{' '}
            <span className="text-[10px] text-slate-400">
              ({(selectedBody.temperature - 273.15).toFixed(0)}°C)
            </span>
          </div>
        </div>
      </div>

      {/* Astrobiology & Habitability Meter */}
      {habitability &&
        habitability.status !== 'Exotic' &&
        habitability.status !== 'Spacecraft' && (
          <div className="bg-slate-900/70 p-2.5 rounded-xl border border-slate-800/70 space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-mono">
              <span className="text-slate-300 flex items-center gap-1 font-bold uppercase tracking-wider">
                <Sprout className="w-3.5 h-3.5 text-emerald-400" /> {t('Habitability')}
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
                {t(habitability.status)} ({habitability.score}%)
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

            <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
              <span>{t(habitability.label)}</span>
              {habitability.hzInner !== null && habitability.hzOuter !== null && (
                <span>
                  {t('HZ')}: {habitability.hzInner.toFixed(0)}–{habitability.hzOuter.toFixed(0)} AU
                </span>
              )}
            </div>
          </div>
        )}

      {/* Keplerian Conic Elements */}
      {conic && (
        <div className="pt-2 border-t border-slate-800/80 space-y-1">
          <div className="flex items-center justify-between text-[11px] font-mono">
            <span className="text-slate-400 flex items-center gap-1">
              <Orbit className="w-3 h-3 text-purple-400" /> {t('Orbit Type:')}
            </span>
            <span
              className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                conic.type === 'Circular'
                  ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                  : conic.type === 'Elliptical'
                  ? 'bg-cyan-950 text-cyan-400 border border-cyan-800'
                  : 'bg-amber-950 text-amber-400 border border-amber-800'
              }`}
            >
              {t(conic.type)}
            </span>
          </div>

          <div className="flex items-center justify-between text-[11px] font-mono">
            <span className="text-slate-400">{t('Eccentricity (e):')}</span>
            <span className="text-slate-200 font-bold">{conic.eccentricity.toFixed(4)}</span>
          </div>

          <div className="flex items-center justify-between text-[11px] font-mono">
            <span className="text-slate-400">{t('Semi-Major Axis (a):')}</span>
            <span className="text-slate-200 font-bold">
              {Number.isFinite(conic.semiMajorAxis)
                ? `${conic.semiMajorAxis.toFixed(1)} AU`
                : t('∞ (Escape)')}
            </span>
          </div>

          <div className="flex items-center justify-between text-[11px] font-mono">
            <span className="text-slate-400">{t('Orbital Period (T):')}</span>
            <span className="text-slate-200 font-bold">
              {Number.isFinite(conic.orbitalPeriod) ? `${conic.orbitalPeriod.toFixed(1)} ${t('d')}` : t('Unbound')}
            </span>
          </div>
        </div>
      )}

      {/* Collapsible Live Physics Equation Breakdown (native <details> accordion) */}
      {vCirc !== null && vEsc !== null && relDist !== null && (
        <details className="cosmoforge-accordion bg-slate-900/50 rounded-xl border border-slate-800/70 px-2.5 py-1.5 text-[10px] font-mono">
          <summary className="flex items-center justify-between text-cyan-300 font-semibold select-none">
            <span className="flex items-center gap-1">
              <ChevronRight className="w-3 h-3" /> {t('Live Physics Equations')}
            </span>
            <span className="text-slate-400">r={relDist.toFixed(1)}</span>
          </summary>
          <div className="pt-1.5 space-y-1 text-slate-300 border-t border-slate-800/60 mt-1.5">
            <div className="flex justify-between">
              <span className="text-slate-400">v_circ = √(μ/r):</span>
              <span className="text-emerald-300 font-bold">{vCirc.toFixed(2)} km/s</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">v_esc = √(2μ/r):</span>
              <span className="text-amber-300 font-bold">{vEsc.toFixed(2)} km/s</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">{t('Ratio v / v_esc:')}</span>
              <span className="text-cyan-300 font-bold">{(speed / vEsc).toFixed(3)}</span>
            </div>
          </div>
        </details>
      )}

      {/* Vector Δv Thrusters & Cataclysm Actions */}
      <div className="pt-2 border-t border-slate-800/80 space-y-2">
        <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-slate-400">
          <span className="flex items-center gap-1">
            <Zap className="w-3 h-3 text-cyan-400" /> {t('Δv Vector Thrusters')}
          </span>
          {selectedBody.deltaVUsed ? (
            <span className="text-cyan-300 font-bold">
              {t('Used:')} {selectedBody.deltaVUsed.toFixed(2)}
            </span>
          ) : null}
        </div>

        {/* Δv Step Size Selector */}
        {onDeltaVBurn && (
          <>
            <div className="flex items-center gap-1 bg-slate-900/80 p-0.5 rounded-lg border border-slate-800 text-[10px] font-mono">
              <span className="px-1.5 text-slate-400">Δv:</span>
              {[0.25, 0.5, 1.0, 2.0].map((val) => (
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
                  {val}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onDeltaVBurn(selectedBody.id, 'prograde', dvStep)}
                className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-xl text-[11px] font-semibold bg-emerald-950/50 hover:bg-emerald-900/60 text-emerald-300 border border-emerald-800/60 transition active:scale-95"
                title={t('Add +{dv} km/s along orbital direction', { dv: dvStep })}
              >
                <ArrowUpRight className="w-3.5 h-3.5" /> {t('Prograde')}
              </button>
              <button
                type="button"
                onClick={() => onDeltaVBurn(selectedBody.id, 'retrograde', dvStep)}
                className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-xl text-[11px] font-semibold bg-amber-950/50 hover:bg-amber-900/60 text-amber-300 border border-amber-800/60 transition active:scale-95"
                title={t('Burn -{dv} km/s opposite orbital direction', { dv: dvStep })}
              >
                <ArrowDownLeft className="w-3.5 h-3.5" /> {t('Retrograde')}
              </button>
              <button
                type="button"
                onClick={() => onDeltaVBurn(selectedBody.id, 'radial_out', dvStep)}
                className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-xl text-[11px] font-semibold bg-sky-950/50 hover:bg-sky-900/60 text-sky-300 border border-sky-800/60 transition active:scale-95"
                title={t('Thrust +{dv} km/s outward from attractor', { dv: dvStep })}
              >
                <ArrowUp className="w-3.5 h-3.5" /> {t('Radial Out')}
              </button>
              <button
                type="button"
                onClick={() => onDeltaVBurn(selectedBody.id, 'radial_in', dvStep)}
                className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-xl text-[11px] font-semibold bg-violet-950/50 hover:bg-violet-900/60 text-violet-300 border border-violet-800/60 transition active:scale-95"
                title={t('Thrust -{dv} km/s inward toward attractor', { dv: dvStep })}
              >
                <ArrowDown className="w-3.5 h-3.5" /> {t('Radial In')}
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
              title={t('Execute exact tangential Δv burn to circularize orbit (e → 0)')}
            >
              <Target className="w-3.5 h-3.5" /> {t('Circularize')}
            </button>
          )}

          {onSpawnMoon &&
            selectedBody.type !== 'moon' &&
            selectedBody.type !== 'asteroid' &&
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
              title={t('Detonate cataclysmic supernova / shatter event')}
            >
              <Sparkles className="w-3.5 h-3.5" /> {t('Supernova')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
