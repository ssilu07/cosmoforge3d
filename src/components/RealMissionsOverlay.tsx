// ============================================================================
// CosmoForge Web: Real Space Missions Control Overlay
// Interactive Aerospace Telemetry & Δv Burn Control for Historical Missions
// ============================================================================

import React, { useState } from 'react';
import { RealMissionEvaluation } from '../types';
import { REAL_MISSIONS } from '../data/realMissions';
import { ChevronDown, ChevronUp, Flame, Info, Lock, Navigation2, Rocket, RotateCcw, Crosshair } from 'lucide-react';
import { useMonetization } from '../monetization/MonetizationContext';

interface RealMissionsOverlayProps {
  activeMissionIndex: number;
  onSelectMissionIndex: (index: number) => void;
  evaluation: RealMissionEvaluation;
  onExecuteBurn: (craftId: string, factor: number, relativeToBodyId?: string) => void;
  onFocusBody: (bodyId: string) => void;
  onResetMission: () => void;
}

export const RealMissionsOverlay: React.FC<RealMissionsOverlayProps> = ({
  activeMissionIndex,
  onSelectMissionIndex,
  evaluation,
  onExecuteBurn,
  onFocusBody,
  onResetMission,
}) => {
  const mission = REAL_MISSIONS[activeMissionIndex] || REAL_MISSIONS[0];
  const [isCollapsed, setIsCollapsed] = useState(false);
  const { isUnlocked } = useMonetization();

  return (
    <div
      className="absolute top-[6.25rem] lg:top-20 left-2 right-2 md:left-1/2 md:right-auto md:-translate-x-1/2 md:w-[520px] max-h-[46dvh] lg:max-h-[78dvh] overflow-y-auto overscroll-contain z-20 bg-slate-950/95 lg:bg-slate-950/90 lg:backdrop-blur-md border border-slate-800/90 rounded-2xl p-3 sm:p-4 shadow-2xl space-y-2.5 sm:space-y-3"
      onMouseDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* Mission Selector Tabs */}
      <div className="flex items-start sm:items-center justify-between gap-2 pb-2 border-b border-slate-800">
        <div className="flex flex-wrap items-center gap-1 py-0.5 min-w-0">
          {REAL_MISSIONS.map((m, idx) => {
            const locked = !isUnlocked(`mission:${idx}`);
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onSelectMissionIndex(idx)}
                className={`min-h-[30px] px-2 py-1 text-[11px] sm:text-xs font-bold rounded-lg transition-all whitespace-nowrap flex items-center gap-1 ${
                  activeMissionIndex === idx
                    ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 shadow-md shadow-amber-500/25'
                    : 'bg-slate-900/70 text-slate-400 hover:text-slate-200 border border-slate-800'
                }`}
              >
                {locked && <Lock className="w-3 h-3 text-amber-300 shrink-0" aria-hidden="true" />}
                <span>{m.agency}</span>
                <span className="opacity-75">•</span>
                <span>{m.id === 'chandrayaan_3' ? 'Chandrayaan-3' : m.id === 'apollo_8' ? 'Apollo 8' : 'JWST L2'}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              onFocusBody(evaluation.craftId);
              if (window.innerWidth < 1024) setIsCollapsed(true);
            }}
            aria-label="Inspect Spacecraft Telemetry"
            className="min-w-[32px] min-h-[32px] flex items-center justify-center p-1.5 text-cyan-400 hover:text-cyan-200 rounded-lg hover:bg-slate-800 transition"
            title="Select & Inspect Spacecraft Telemetry"
          >
            <Crosshair className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onResetMission}
            aria-label="Restart Mission"
            className="min-w-[32px] min-h-[32px] flex items-center justify-center p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
            title="Restart Mission"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setIsCollapsed((c) => !c)}
            aria-expanded={!isCollapsed}
            aria-label={isCollapsed ? 'Expand mission panel' : 'Collapse mission panel'}
            className="min-w-[32px] min-h-[32px] flex items-center justify-center p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
            title={isCollapsed ? 'Expand Mission Panel' : 'Collapse to View 3D'}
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
            <Rocket className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
            <span className="truncate">{mission.title}</span>
          </span>
          <span className="text-[10px] font-mono text-cyan-300 shrink-0 uppercase">
            {evaluation.phase}
          </span>
        </div>
      ) : (
        <>
          {/* Mission Title & Agency Badge */}
          <div className="space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2 min-w-0">
                <Rocket className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
                <span>{mission.title}</span>
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-500/15 text-amber-300 border border-amber-500/40 shrink-0">
                {mission.agency} • {mission.year}
              </span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">{mission.description}</p>
          </div>

          {/* Live Flight Phase & Telemetry Grid */}
          <div className="bg-slate-900/70 p-2.5 sm:p-3 rounded-xl border border-slate-800/80 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono font-bold text-cyan-300 flex items-center gap-1.5">
                <Navigation2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" aria-hidden="true" />
                PHASE: {evaluation.phase.toUpperCase()}
              </span>
              <button
                type="button"
                onClick={() => {
                  onFocusBody(evaluation.craftId);
                  if (window.innerWidth < 1024) setIsCollapsed(true);
                }}
                className="text-[10px] font-mono text-slate-300 hover:text-cyan-300 underline underline-offset-2 shrink-0"
              >
                Inspect Craft
              </button>
            </div>

            <p className="text-xs text-slate-200 font-mono">{evaluation.statusMessage}</p>

            {/* Live Telemetry Metrics (full label visibility without ellipsis truncation) */}
            <div className="grid grid-cols-3 gap-1.5">
              {evaluation.metrics.slice(0, 3).map((metric) => (
                <div
                  key={metric.label}
                  className="bg-slate-950/75 px-2 py-1.5 rounded-lg border border-slate-800/70 min-w-0"
                >
                  <div className="text-[10px] font-mono text-slate-400 leading-tight break-words">
                    {metric.label}
                  </div>
                  <div
                    className={`text-xs font-bold font-mono mt-0.5 break-words ${
                      metric.highlight === 'emerald'
                        ? 'text-emerald-400'
                        : metric.highlight === 'amber'
                        ? 'text-amber-300'
                        : metric.highlight === 'rose'
                        ? 'text-rose-400'
                        : 'text-cyan-300'
                    }`}
                  >
                    {metric.value}
                  </div>
                </div>
              ))}
            </div>

            {/* Recommended Maneuver Burn Button (e.g. Chandrayaan-3 LOI) */}
            {evaluation.recommendedBurn && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() =>
                    onExecuteBurn(
                      evaluation.craftId,
                      evaluation.recommendedBurn!.factor,
                      evaluation.recommendedBurn!.relativeToBodyId
                    )
                  }
                  className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-slate-950 font-bold text-xs shadow-lg shadow-emerald-500/25 flex items-center justify-center gap-2 transition active:scale-[0.99]"
                >
                  <Flame className="w-4 h-4" aria-hidden="true" />
                  <span>{evaluation.recommendedBurn.label}</span>
                </button>
                <p className="text-[10px] text-emerald-300/80 font-mono mt-1 text-center">
                  {evaluation.recommendedBurn.hint}
                </p>
              </div>
            )}
          </div>

          {/* Physics Insight Footer */}
          <div className="flex items-start gap-2 text-[11px] text-slate-400 bg-slate-900/40 px-2.5 py-2 rounded-xl border border-slate-800/50">
            <Info className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{mission.scienceNote}</span>
          </div>
        </>
      )}
    </div>
  );
};
