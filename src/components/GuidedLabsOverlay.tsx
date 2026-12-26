// ============================================================================
// CosmoForge Web: Guided Gravitation & Orbital Physics Labs
// Interactive STEM Experiments with Live Sliders & Equation Breakdown
// ============================================================================

import React, { useId, useState } from 'react';
import { CelestialBodyData } from '../types';
import { GravityEngine } from '../engine/GravityEngine';
import { FlaskConical, Lock, RotateCcw, Sparkles, ChevronRight, ChevronDown, ChevronUp } from 'lucide-react';
import { useMonetization } from '../monetization/MonetizationContext';
import { useT } from '../i18n';

export interface GuidedLabPreset {
  id: 'vis_viva' | 'kepler_third' | 'roche_tidal';
  shortTitle: string;
  title: string;
  formulaLabel: string;
  description: string;
  setup: () => CelestialBodyData[];
}

export const GUIDED_LABS: GuidedLabPreset[] = [
  {
    id: 'vis_viva',
    shortTitle: '1. Vis-Viva & Escape',
    title: 'Lab 1: Vis-Viva Equation & Orbital Energy',
    formulaLabel: 'v² = GM (2/r − 1/a)',
    description:
      'Vary central star mass and luminosity while testing circular, elliptical, and hyperbolic escape orbits.',
    setup: () => {
      const mStar = 2500.0;
      const r = 75.0;
      const vCirc = Math.sqrt(mStar / r);
      return [
        {
          id: 'lab_star',
          name: 'Host Star',
          type: 'star',
          mass: mStar,
          radius: 8.5,
          position: { x: 0, y: 0 },
          velocity: { x: 0, y: 0 },
          color: '#f59e0b',
          trail: [],
          temperature: 5778,
          coreFuel: 1.0,
          spinAngle: 0,
          spinSpeed: 0.12,
          isDestroyed: false,
        },
        {
          id: 'lab_planet',
          name: 'Exoplanet α',
          type: 'terrestrial',
          mass: 1.0,
          radius: 1.5,
          position: { x: r, y: 0 },
          velocity: { x: 0, y: vCirc },
          color: '#38bdf8',
          trail: [],
          temperature: 288,
          coreFuel: 0,
          spinAngle: 0,
          spinSpeed: 0.45,
          isDestroyed: false,
        },
      ];
    },
  },
  {
    id: 'kepler_third',
    shortTitle: '2. Kepler’s 3rd Law',
    title: 'Lab 2: Kepler’s Harmonic Law (T² ∝ a³)',
    formulaLabel: 'T² / a³ = 4π² / GM',
    description:
      'Adjust inner & outer orbital radii (a₁, a₂) and verify that T² / a³ remains invariant for every bound planet.',
    setup: () => {
      const mStar = 3000.0;
      const r1 = 42.0;
      const r2 = 92.0;
      return [
        {
          id: 'lab_k_star',
          name: 'Kepler Star',
          type: 'star',
          mass: mStar,
          radius: 8.0,
          position: { x: 0, y: 0 },
          velocity: { x: 0, y: 0 },
          color: '#f59e0b',
          trail: [],
          temperature: 5778,
          coreFuel: 1.0,
          spinAngle: 0,
          spinSpeed: 0.12,
          isDestroyed: false,
        },
        {
          id: 'lab_k_p1',
          name: 'Planet Inner',
          type: 'terrestrial',
          mass: 0.5,
          radius: 1.2,
          position: { x: r1, y: 0 },
          velocity: { x: 0, y: Math.sqrt(mStar / r1) },
          color: '#38bdf8',
          trail: [],
          temperature: 340,
          coreFuel: 0,
          spinAngle: 0,
          spinSpeed: 0.45,
          isDestroyed: false,
        },
        {
          id: 'lab_k_p2',
          name: 'Planet Outer',
          type: 'gas_giant',
          mass: 2.0,
          radius: 2.4,
          position: { x: -r2, y: 0 },
          velocity: { x: 0, y: -Math.sqrt(mStar / r2) },
          color: '#fb923c',
          trail: [],
          temperature: 220,
          coreFuel: 0,
          spinAngle: 0,
          spinSpeed: 0.45,
          isDestroyed: false,
        },
      ];
    },
  },
  {
    id: 'roche_tidal',
    shortTitle: '3. Roche Tidal Limit',
    title: 'Lab 3: Fluid Roche Limit & Ring Formation',
    formulaLabel: 'd_Roche ≈ 2.44 R_M (ρ_M / ρ_m)¹/³',
    description:
      'Resize the icy moon to vary its density and watch the red 3D Roche ring expand. Brake inward to forge rings!',
    setup: () => {
      const mGiant = 3000.0;
      const rMoon = 52.0;
      return [
        {
          id: 'lab_giant',
          name: 'Jovian Giant',
          type: 'gas_giant',
          mass: mGiant,
          radius: 11.0,
          position: { x: 0, y: 0 },
          velocity: { x: 0, y: 0 },
          color: '#fbbf24',
          trail: [],
          temperature: 165,
          coreFuel: 0,
          spinAngle: 0,
          spinSpeed: 0.35,
          isDestroyed: false,
        },
        {
          id: 'lab_moon',
          name: 'Icy Moon',
          type: 'moon',
          mass: 12.0,
          radius: 2.1,
          position: { x: rMoon, y: 0 },
          velocity: { x: 0, y: Math.sqrt(mGiant / rMoon) },
          color: '#e2e8f0',
          trail: [],
          temperature: 110,
          coreFuel: 0,
          spinAngle: 0,
          spinSpeed: 0.25,
          isDestroyed: false,
        },
      ];
    },
  },
];

interface GuidedLabsOverlayProps {
  activeLabIndex: number;
  onSelectLabIndex: (idx: number) => void;
  bodies: CelestialBodyData[];
  engine: GravityEngine;
  onUpdateBodies: (updater: (prev: CelestialBodyData[]) => CelestialBodyData[]) => void;
  onResetLab: () => void;
}

export const GuidedLabsOverlay: React.FC<GuidedLabsOverlayProps> = ({
  activeLabIndex,
  onSelectLabIndex,
  bodies,
  engine,
  onUpdateBodies,
  onResetLab,
}) => {
  const t = useT();
  const lab = GUIDED_LABS[activeLabIndex] || GUIDED_LABS[0];
  const uidPrefix = useId();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const { isUnlocked } = useMonetization();

  // Lab 1 refs
  const star1 = bodies.find((b) => b.id === 'lab_star');
  const planet1 = bodies.find((b) => b.id === 'lab_planet' && !b.isDestroyed);

  // Lab 2 refs
  const starK = bodies.find((b) => b.id === 'lab_k_star');
  const p1 = bodies.find((b) => b.id === 'lab_k_p1' && !b.isDestroyed);
  const p2 = bodies.find((b) => b.id === 'lab_k_p2' && !b.isDestroyed);

  // Lab 3 refs
  const giant3 = bodies.find((b) => b.id === 'lab_giant');
  const moon3 = bodies.find((b) => b.id === 'lab_moon' && !b.isDestroyed);

  const sliderStyle = (val: number, min: number, max: number): React.CSSProperties =>
    ({
      '--attr-min': min,
      '--attr-max': max,
      '--control-value': val,
    } as React.CSSProperties);

  const setLab1OrbitPreset = (kind: 'circular' | 'elliptical' | 'escape') => {
    onUpdateBodies((prev) => {
      const s = prev.find((b) => b.id === 'lab_star');
      const p = prev.find((b) => b.id === 'lab_planet');
      if (!s || !p) return prev;

      const r = 75.0;
      const vCirc = Math.sqrt((engine.G * s.mass) / r);
      const speedMult = kind === 'circular' ? 1.0 : kind === 'elliptical' ? 1.2 : 1.46;
      return prev.map((b) =>
        b.id === 'lab_planet'
          ? {
              ...b,
              isDestroyed: false,
              position: { x: s.position.x + r, y: s.position.y },
              velocity: { x: s.velocity.x, y: s.velocity.y + vCirc * speedMult },
              trail: [],
            }
          : b
      );
    });
  };

  const setKeplerRadius = (bodyId: string, newRadius: number) => {
    onUpdateBodies((prev) => {
      const s = prev.find((b) => b.id === 'lab_k_star');
      if (!s) return prev;
      const vCirc = Math.sqrt((engine.G * s.mass) / newRadius);
      return prev.map((b) => {
        if (b.id !== bodyId) return b;
        const dx = b.position.x - s.position.x;
        const dy = b.position.y - s.position.y;
        const curR = Math.max(1e-3, Math.hypot(dx, dy));
        const ux = dx / curR;
        const uy = dy / curR;
        // Keep instantaneous orbital phase & set tangential circular velocity
        return {
          ...b,
          position: { x: s.position.x + ux * newRadius, y: s.position.y + uy * newRadius },
          velocity: { x: s.velocity.x - uy * vCirc, y: s.velocity.y + ux * vCirc },
          trail: [],
        };
      });
    });
  };

  return (
    <div
      className="absolute top-[7.75rem] lg:top-20 left-2 right-2 md:left-1/2 md:right-auto md:-translate-x-1/2 md:w-[520px] max-h-[46dvh] lg:max-h-[78dvh] overflow-y-auto overscroll-contain z-20 bg-slate-950/95 lg:bg-slate-950/92 lg:backdrop-blur-md border border-slate-800/90 rounded-2xl p-3 sm:p-4 shadow-2xl space-y-2.5 sm:space-y-3"
      onMouseDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* Lab Selector Header */}
      <div className="flex items-start sm:items-center justify-between gap-2 pb-2 border-b border-slate-800">
        <div className="flex flex-wrap items-center gap-1 py-0.5 min-w-0">
          {GUIDED_LABS.map((item, idx) => {
            const locked = !isUnlocked(`lab:${idx}`);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectLabIndex(idx)}
                className={`min-h-[30px] px-2 py-1 text-[11px] sm:text-xs font-bold rounded-lg transition-all whitespace-nowrap flex items-center gap-1 ${
                  activeLabIndex === idx
                    ? 'bg-gradient-to-r from-emerald-400 to-cyan-400 text-slate-950 shadow-md shadow-emerald-500/25'
                    : 'bg-slate-900/70 text-slate-400 hover:text-slate-200 border border-slate-800'
                }`}
              >
                {locked && <Lock className="w-3 h-3 text-amber-300 shrink-0" aria-hidden="true" />}
                <span>{t(item.shortTitle)}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onResetLab}
            aria-label={t('Reset Lab')}
            className="min-w-[32px] min-h-[32px] flex items-center justify-center p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
            title={t('Reset Lab')}
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setIsCollapsed((c) => !c)}
            aria-expanded={!isCollapsed}
            aria-label={isCollapsed ? t('Expand lab panel') : t('Collapse lab panel')}
            className="min-w-[32px] min-h-[32px] flex items-center justify-center p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
            title={isCollapsed ? t('Expand Lab') : t('Collapse to View 3D')}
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
            <FlaskConical className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
            <span className="truncate">{t(lab.title)}</span>
          </span>
          <span className="px-2 py-0.5 rounded-lg bg-slate-900 border border-cyan-500/40 text-cyan-300 font-mono text-[10px] font-bold shrink-0">
            {lab.formulaLabel}
          </span>
        </div>
      ) : (
        <>
          {/* Lab Title & Governing Equation */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-100 flex items-center gap-1.5">
                <FlaskConical className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                <span>{t(lab.title)}</span>
              </h3>
              <p className="text-xs text-slate-300 mt-1">{t(lab.description)}</p>
            </div>
            <span className="self-start px-2.5 py-1 rounded-xl bg-slate-900 border border-cyan-500/40 text-cyan-300 font-mono text-[11px] font-bold shrink-0">
              {lab.formulaLabel}
            </span>
          </div>

          {/* LAB 1: Vis-Viva & Escape */}
          {lab.id === 'vis_viva' && star1 && (
            <div className="bg-slate-900/70 p-2.5 sm:p-3 rounded-xl border border-slate-800/80 space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                <div>
                  <div className="flex justify-between text-[11px] font-mono mb-0.5">
                    <label htmlFor={`${uidPrefix}-mass`} className="text-slate-300">
                      {t('Star Mass (M)')}
                    </label>
                    <span className="text-amber-300 font-bold">{star1.mass.toFixed(0)} M⊕</span>
                  </div>
                  <input
                    id={`${uidPrefix}-mass`}
                    type="range"
                    min={500}
                    max={5000}
                    step={100}
                    value={star1.mass}
                    aria-valuetext={t('{value} Earth masses', { value: star1.mass.toFixed(0) })}
                    style={sliderStyle(star1.mass, 500, 5000)}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      onUpdateBodies((prev) =>
                        prev.map((b) => (b.id === 'lab_star' ? { ...b, mass: val } : b))
                      );
                    }}
                    className="cosmoforge-slider"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-[11px] font-mono mb-0.5">
                    <label htmlFor={`${uidPrefix}-temp`} className="text-slate-300">
                      {t('Star Temp (T*)')}
                    </label>
                    <span className="text-emerald-300 font-bold">{star1.temperature.toFixed(0)} K</span>
                  </div>
                  <input
                    id={`${uidPrefix}-temp`}
                    type="range"
                    min={3500}
                    max={9500}
                    step={100}
                    value={star1.temperature}
                    aria-valuetext={t('{value} Kelvin', { value: star1.temperature.toFixed(0) })}
                    style={sliderStyle(star1.temperature, 3500, 9500)}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      onUpdateBodies((prev) =>
                        prev.map((b) => (b.id === 'lab_star' ? { ...b, temperature: val } : b))
                      );
                    }}
                    className="cosmoforge-slider"
                  />
                </div>
              </div>

              {planet1 && (() => {
                const r = Math.hypot(
                  planet1.position.x - star1.position.x,
                  planet1.position.y - star1.position.y
                );
                const v = Math.hypot(
                  planet1.velocity.x - star1.velocity.x,
                  planet1.velocity.y - star1.velocity.y
                );
                const vCirc = Math.sqrt((engine.G * star1.mass) / Math.max(1, r));
                const vEsc = Math.SQRT2 * vCirc;
                const eps = 0.5 * v * v - (engine.G * star1.mass) / Math.max(1, r);

                return (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[11px] font-mono">
                    <div className="bg-slate-950/75 p-2 rounded-lg border border-slate-800/70">
                      <div className="text-[10px] text-slate-400">{t('v (Live)')}</div>
                      <div className="text-cyan-300 font-bold">{v.toFixed(2)}</div>
                    </div>
                    <div className="bg-slate-950/75 p-2 rounded-lg border border-slate-800/70">
                      <div className="text-[10px] text-slate-400">v_circ</div>
                      <div className="text-emerald-400 font-bold">{vCirc.toFixed(2)}</div>
                    </div>
                    <div className="bg-slate-950/75 p-2 rounded-lg border border-slate-800/70">
                      <div className="text-[10px] text-slate-400">v_escape</div>
                      <div className="text-amber-300 font-bold">{vEsc.toFixed(2)}</div>
                    </div>
                    <div className="bg-slate-950/75 p-2 rounded-lg border border-slate-800/70">
                      <div className="text-[10px] text-slate-400">{t('Energy (ε)')}</div>
                      <div className={`font-bold ${eps >= 0 ? 'text-rose-400' : 'text-emerald-300'}`}>
                        {eps.toFixed(1)}
                      </div>
                    </div>
                  </div>
                );
              })()}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => setLab1OrbitPreset('circular')}
                  className="py-1.5 px-2 rounded-xl text-[11px] font-semibold bg-emerald-950/60 hover:bg-emerald-900/70 text-emerald-300 border border-emerald-700/60 transition"
                >
                  {t('Circular (e = 0)')}
                </button>
                <button
                  type="button"
                  onClick={() => setLab1OrbitPreset('elliptical')}
                  className="py-1.5 px-2 rounded-xl text-[11px] font-semibold bg-cyan-950/60 hover:bg-cyan-900/70 text-cyan-300 border border-cyan-700/60 transition"
                >
                  {t('Elliptical (e ≈ 0.44)')}
                </button>
                <button
                  type="button"
                  onClick={() => setLab1OrbitPreset('escape')}
                  className="py-1.5 px-2 rounded-xl text-[11px] font-semibold bg-rose-950/60 hover:bg-rose-900/70 text-rose-300 border border-rose-700/60 transition"
                >
                  {t('Test Escape (v > v_esc)')}
                </button>
              </div>
            </div>
          )}

          {/* LAB 2: Kepler's Third Law */}
          {lab.id === 'kepler_third' && starK && p1 && p2 && (() => {
            const r1 = Math.hypot(p1.position.x - starK.position.x, p1.position.y - starK.position.y);
            const r2 = Math.hypot(p2.position.x - starK.position.x, p2.position.y - starK.position.y);
            const c1 = engine.calculateOsculatingElements(p1, starK);
            const c2 = engine.calculateOsculatingElements(p2, starK);
            const theoreticalRatio = (4 * Math.PI * Math.PI) / (engine.G * starK.mass);
            const ratio1 =
              Number.isFinite(c1.orbitalPeriod) && Number.isFinite(c1.semiMajorAxis) && c1.semiMajorAxis > 0
                ? (c1.orbitalPeriod ** 2) / (c1.semiMajorAxis ** 3)
                : theoreticalRatio;
            const ratio2 =
              Number.isFinite(c2.orbitalPeriod) && Number.isFinite(c2.semiMajorAxis) && c2.semiMajorAxis > 0
                ? (c2.orbitalPeriod ** 2) / (c2.semiMajorAxis ** 3)
                : theoreticalRatio;

            return (
              <div className="bg-slate-900/70 p-2.5 sm:p-3 rounded-xl border border-slate-800/80 space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                  <div>
                    <div className="flex justify-between text-[11px] font-mono mb-0.5">
                      <label htmlFor={`${uidPrefix}-r1`} className="text-cyan-300">
                        {t('Inner Radius (a₁)')}
                      </label>
                      <span className="text-slate-100 font-bold">{r1.toFixed(0)} AU</span>
                    </div>
                    <input
                      id={`${uidPrefix}-r1`}
                      type="range"
                      min={25}
                      max={68}
                      step={1}
                      value={Math.round(r1)}
                      aria-valuetext={`${Math.round(r1)} AU`}
                      style={sliderStyle(Math.round(r1), 25, 68)}
                      onChange={(e) => setKeplerRadius('lab_k_p1', Number(e.target.value))}
                      className="cosmoforge-slider"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] font-mono mb-0.5">
                      <label htmlFor={`${uidPrefix}-r2`} className="text-amber-300">
                        {t('Outer Radius (a₂)')}
                      </label>
                      <span className="text-slate-100 font-bold">{r2.toFixed(0)} AU</span>
                    </div>
                    <input
                      id={`${uidPrefix}-r2`}
                      type="range"
                      min={72}
                      max={140}
                      step={1}
                      value={Math.round(r2)}
                      aria-valuetext={`${Math.round(r2)} AU`}
                      style={sliderStyle(Math.round(r2), 72, 140)}
                      onChange={(e) => setKeplerRadius('lab_k_p2', Number(e.target.value))}
                      className="cosmoforge-slider"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1.5 text-[11px] font-mono">
                  <div className="bg-slate-950/75 p-2 rounded-lg border border-slate-800/70">
                    <div className="text-[10px] text-cyan-400">{t('Inner T₁² / a₁³')}</div>
                    <div className="text-slate-100 font-bold">{ratio1.toFixed(5)}</div>
                    <div className="text-[10px] text-slate-400">T₁ = {c1.orbitalPeriod.toFixed(1)} {t('d')}</div>
                  </div>
                  <div className="bg-slate-950/75 p-2 rounded-lg border border-slate-800/70">
                    <div className="text-[10px] text-amber-400">{t('Outer T₂² / a₂³')}</div>
                    <div className="text-slate-100 font-bold">{ratio2.toFixed(5)}</div>
                    <div className="text-[10px] text-slate-400">T₂ = {c2.orbitalPeriod.toFixed(1)} {t('d')}</div>
                  </div>
                  <div className="bg-slate-950/75 p-2 rounded-lg border border-emerald-800/60">
                    <div className="text-[10px] text-emerald-400">4π² / GM</div>
                    <div className="text-emerald-300 font-bold">{theoreticalRatio.toFixed(5)}</div>
                    <div className="text-[10px] text-emerald-400/80">{t('Invariant ✓')}</div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* LAB 3: Roche Limit & Tidal Disruption */}
          {lab.id === 'roche_tidal' && giant3 && (
            <div className="bg-slate-900/70 p-2.5 sm:p-3 rounded-xl border border-slate-800/80 space-y-2.5">
              {moon3 ? (() => {
                const dRoche = engine.calculateRocheLimit(giant3, moon3);
                const dist = Math.hypot(
                  moon3.position.x - giant3.position.x,
                  moon3.position.y - giant3.position.y
                );
                const volM = (4 / 3) * Math.PI * moon3.radius ** 3;
                const rhoM = moon3.mass / volM;

                return (
                  <>
                    <div>
                      <div className="flex flex-wrap justify-between gap-1 text-[11px] font-mono mb-0.5">
                        <label htmlFor={`${uidPrefix}-moonrad`} className="text-slate-300">
                          {t('Moon Radius (Lower ρ → Larger Roche)')}
                        </label>
                        <span className="text-rose-300 font-bold">
                          {moon3.radius.toFixed(2)} R⊕ (ρ={rhoM.toFixed(2)})
                        </span>
                      </div>
                      <input
                        id={`${uidPrefix}-moonrad`}
                        type="range"
                        min={1.2}
                        max={3.5}
                        step={0.05}
                        value={moon3.radius}
                        aria-valuetext={t('{value} Earth radii', { value: moon3.radius.toFixed(2) })}
                        style={sliderStyle(moon3.radius, 1.2, 3.5)}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          onUpdateBodies((prev) =>
                            prev.map((b) => (b.id === 'lab_moon' ? { ...b, radius: val } : b))
                          );
                        }}
                        className="cosmoforge-slider"
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 text-[11px] font-mono">
                      <div className="bg-slate-950/75 p-2 rounded-lg border border-slate-800/70">
                        <div className="text-[10px] text-slate-400">{t('Moon Dist (d)')}</div>
                        <div className="text-cyan-300 font-bold">{dist.toFixed(1)} u</div>
                      </div>
                      <div className="bg-slate-950/75 p-2 rounded-lg border border-rose-800/60">
                        <div className="text-[10px] text-rose-400">{t('d_Roche Limit')}</div>
                        <div className="text-rose-300 font-bold">{dRoche.toFixed(1)} u</div>
                      </div>
                      <div className="bg-slate-950/75 p-2 rounded-lg border border-slate-800/70">
                        <div className="text-[10px] text-slate-400">{t('Safety Margin')}</div>
                        <div
                          className={`font-bold ${
                            dist - dRoche < 8 ? 'text-amber-300' : 'text-emerald-300'
                          }`}
                        >
                          +{(dist - dRoche).toFixed(1)} u
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        onUpdateBodies((prev) =>
                          prev.map((b) =>
                            b.id === 'lab_moon'
                              ? {
                                  ...b,
                                  velocity: { x: b.velocity.x * 0.88, y: b.velocity.y * 0.88 },
                                }
                              : b
                          )
                        )
                      }
                      className="w-full py-1.5 px-3 rounded-xl text-xs font-bold bg-gradient-to-r from-amber-500 to-rose-500 hover:from-amber-400 hover:to-rose-400 text-slate-950 transition"
                    >
                      {t('Apply Retrograde Decay (-12% Δv) Toward Red Roche Ring')}
                    </button>
                  </>
                );
              })() : (
                <div className="flex items-center justify-between gap-2 text-xs font-mono text-emerald-300 py-1">
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
                    <span>{t('Tidal forces shattered Icy Moon into a planetary ring system!')}</span>
                  </span>
                  <button
                    type="button"
                    onClick={onResetLab}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold shrink-0"
                  >
                    {t('Reset')}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Quick Educational Tip Footer */}
          <details className="cosmoforge-accordion bg-slate-900/40 rounded-xl border border-slate-800/60 px-3 py-1.5 text-[11px] text-slate-400">
            <summary className="flex items-center gap-1.5 font-semibold text-slate-300 select-none">
              <ChevronRight className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
              <span>{t('How to observe this in 3D')}</span>
            </summary>
            <p className="pt-1.5 leading-relaxed">
              {t('Turn on the Habitable Zone (sprout icon), or watch the orbit path and the spacetime funnel change live as you drag the sliders above.')}
            </p>
          </details>
        </>
      )}
    </div>
  );
};
