// ============================================================================
// CosmoForge Web: Celestial Body Catalog Drawer with Tactile 3D Icons
// Conforms to User Specification: Real 3D Icons & Tactile Mobile Touch Feedback
// ============================================================================

import React, { useEffect, useState } from 'react';
import { BodyType } from '../types';
import { Icon3D } from './Icon3D';
import { Crosshair, Lock, MousePointerClick, X } from 'lucide-react';
import { useMonetization } from '../monetization/MonetizationContext';

interface CelestialDrawerProps {
  selectedPreset: BodyType | null;
  onSelectPreset: (type: BodyType) => void;
  isSlingshotActive: boolean;
  onToggleSlingshot: () => void;
  onClearUniverse: () => void;
  isOpen?: boolean;
  onClose?: () => void;
}

export const CelestialDrawer: React.FC<CelestialDrawerProps> = ({
  selectedPreset,
  onSelectPreset,
  isSlingshotActive,
  onToggleSlingshot,
  onClearUniverse,
  isOpen = false,
  onClose,
}) => {
  const { isUnlocked } = useMonetization();
  const [isDesktop, setIsDesktop] = useState<boolean>(
    () => typeof window !== 'undefined' && window.innerWidth >= 1024
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const iconsActive = isOpen || isDesktop;
  const celestialPresets: {
    type: BodyType;
    label: string;
    sublabel: string;
    color: string;
  }[] = [
    { type: 'asteroid', label: 'Asteroid', sublabel: '0.001 M⊕', color: '#94a3b8' },
    { type: 'moon', label: 'Moon', sublabel: '0.012 M⊕', color: '#cbd5e1' },
    { type: 'spacecraft', label: 'Space Probe', sublabel: '0.0001 M⊕', color: '#fbbf24' },
    { type: 'terrestrial', label: 'Earth-like', sublabel: '1.0 M⊕', color: '#38bdf8' },
    { type: 'gas_giant', label: 'Gas Giant', sublabel: '318 M⊕', color: '#fbbf24' },
    { type: 'star', label: 'Yellow Sun', sublabel: '1,000 M⊕', color: '#f59e0b' },
    { type: 'hypergiant', label: 'Hypergiant', sublabel: '25,000 M⊕', color: '#3b82f6' },
    { type: 'pulsar', label: 'Pulsar', sublabel: '1,800 M⊕', color: '#00f0ff' },
    { type: 'black_hole', label: 'Black Hole', sublabel: '50,000 M⊕', color: '#8b5cf6' },
  ];

  // Dismiss mobile overlay drawer on Escape key
  useEffect(() => {
    if (!isOpen || !onClose) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  return (
    <>
      {/* Mobile Dimmed Backdrop (tap outside to dismiss) */}
      {isOpen && onClose && (
        <div
          onClick={onClose}
          aria-hidden="true"
          className="fixed inset-0 z-30 bg-slate-950/75 lg:hidden"
        />
      )}

      <aside
        id="celestial-forge-drawer"
        data-tour="forge-drawer"
        aria-label="Celestial Forge"
        onMouseDown={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        style={{
          top: 'max(0.5rem, env(safe-area-inset-top, 0px))',
          bottom: 'max(0.5rem, env(safe-area-inset-bottom, 0px))',
        }}
        className={`fixed lg:absolute left-2 lg:left-3 lg:!top-20 lg:!bottom-3 z-40 lg:z-20 flex flex-col justify-between w-[min(17.5rem,82dvw)] lg:w-64 bg-slate-950/95 lg:bg-slate-950/85 lg:backdrop-blur-md border border-slate-800/80 rounded-2xl p-3 shadow-2xl overflow-y-auto overscroll-contain transition-transform duration-200 ease-out ${
          isOpen ? 'translate-x-0 pointer-events-auto' : '-translate-x-[115%] pointer-events-none lg:translate-x-0 lg:pointer-events-auto'
        }`}
      >
        <div>
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-800/80">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Celestial Forge
              </span>
              <span className="text-[10px] text-cyan-400 font-mono font-medium">True 3D</span>
            </div>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Celestial Forge Drawer"
                className="lg:hidden min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Slingshot Launch Mode Button */}
          <button
            type="button"
            onClick={() => {
              onToggleSlingshot();
              if (!isSlingshotActive && onClose && window.innerWidth < 1024) {
                onClose();
              }
            }}
            className={`w-full mb-3 flex items-center justify-center gap-2 min-h-[38px] py-2 px-3 rounded-xl text-xs font-bold transition-all shadow-lg ${
              isSlingshotActive
                ? 'bg-gradient-to-r from-pulsar to-cyan-500 text-slate-950 shadow-pulsar/30 ring-2 ring-pulsar'
                : 'bg-slate-900 border border-slate-800 text-slate-300 hover:border-slate-600 hover:text-white'
            }`}
          >
            <Crosshair className={`w-4 h-4 ${isSlingshotActive ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{isSlingshotActive ? 'Slingshot Active (Drag Grid)' : 'Activate 3D Slingshot'}</span>
          </button>

          {/* 3D Celestial Icons Grid */}
          <div className="grid grid-cols-2 gap-2">
            {celestialPresets.map((preset) => {
              const locked = !isUnlocked(`body:${preset.type}`);
              return (
                <div key={preset.type} className="relative">
                  <Icon3D
                    type={preset.type}
                    label={preset.label}
                    sublabel={preset.sublabel}
                    color={preset.color}
                    isSelected={selectedPreset === preset.type}
                    isActive={iconsActive}
                    onClick={() => {
                      onSelectPreset(preset.type);
                      if (!locked && onClose && window.innerWidth < 1024) {
                        onClose();
                      }
                    }}
                  />
                  {locked && (
                    <span
                      aria-label="Pro feature"
                      className="pointer-events-none absolute top-1.5 right-1.5 flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 text-[8px] font-mono font-bold shadow"
                    >
                      <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                      PRO
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* 3D Controls Guide & Bottom Actions */}
        <div className="pt-2.5 border-t border-slate-800/80 space-y-2 mt-2">
          {/* Desktop Controls Guide */}
          <div className="hidden lg:block bg-slate-900/70 rounded-xl p-2 border border-slate-800/60 text-[10px] text-slate-400 space-y-1">
            <div className="font-bold text-slate-200 flex items-center gap-1">
              <MousePointerClick className="w-3 h-3 text-cyan-400" aria-hidden="true" /> 3D Controls Guide
            </div>
            <div className="flex justify-between">
              <span>Left Drag:</span>
              <span className="text-slate-200 font-mono">360° 3D Rotate</span>
            </div>
            <div className="flex justify-between">
              <span>Right Drag / Shift:</span>
              <span className="text-slate-200 font-mono">Pan Camera</span>
            </div>
            <div className="flex justify-between">
              <span>Scroll Wheel:</span>
              <span className="text-slate-200 font-mono">3D Zoom In/Out</span>
            </div>
            <div className="flex justify-between">
              <span>Double-Click Planet:</span>
              <span className="text-cyan-300 font-mono">Follow Close-Up</span>
            </div>
          </div>

          {/* Mobile Touch Controls Guide */}
          <div className="lg:hidden bg-slate-900/70 rounded-xl p-2 border border-slate-800/60 text-[10px] text-slate-400 space-y-1">
            <div className="font-bold text-slate-200 flex items-center gap-1">
              <MousePointerClick className="w-3 h-3 text-cyan-400" aria-hidden="true" /> Touch Controls
            </div>
            <div className="flex justify-between">
              <span>1-Finger Drag:</span>
              <span className="text-slate-200 font-mono">Rotate / Slingshot</span>
            </div>
            <div className="flex justify-between">
              <span>Pinch / 2 Fingers:</span>
              <span className="text-slate-200 font-mono">Zoom &amp; Pan</span>
            </div>
            <div className="flex justify-between">
              <span>Tap Planet:</span>
              <span className="text-cyan-300 font-mono">Inspect Telemetry</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClearUniverse}
            className="w-full min-h-[34px] py-1.5 text-xs font-semibold text-rose-400 bg-rose-950/20 hover:bg-rose-950/40 border border-rose-900/40 rounded-xl transition"
          >
            Clear Universe
          </button>
        </div>
      </aside>
    </>
  );
};
