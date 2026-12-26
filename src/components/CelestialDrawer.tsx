// ============================================================================
// CosmoForge Web: Celestial Body Catalog Drawer with Tactile 3D Icons
// Conforms to User Specification: Real 3D Icons & Tactile Mobile Touch Feedback
// ============================================================================

import React, { useEffect, useState } from 'react';
import { BodyType } from '../types';
import { Icon3D } from './Icon3D';
import { Crosshair, Lock, MousePointerClick, X } from 'lucide-react';
import { useMonetization } from '../monetization/MonetizationContext';
import { BODY_TYPE_NAMES, useT } from '../i18n';

interface CelestialDrawerProps {
  selectedPreset: BodyType | null;
  onSelectPreset: (type: BodyType) => void;
  isSlingshotActive: boolean;
  onToggleSlingshot: () => void;
  onClearUniverse: () => void;
  isOpen?: boolean;
  onClose?: () => void;
  /** The black hole can still be tried for free */
  hasBlackHoleTrial?: boolean;
}

export const CelestialDrawer: React.FC<CelestialDrawerProps> = ({
  selectedPreset,
  onSelectPreset,
  isSlingshotActive,
  onToggleSlingshot,
  onClearUniverse,
  isOpen = false,
  onClose,
  hasBlackHoleTrial = false,
}) => {
  const t = useT();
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
    sublabel: string;
    color: string;
  }[] = [
    { type: 'asteroid', sublabel: 'Tiny rock', color: '#94a3b8' },
    { type: 'comet', sublabel: 'Ice with a tail', color: '#a5f3fc' },
    { type: 'moon', sublabel: 'Small and grey', color: '#cbd5e1' },
    { type: 'dwarf_planet', sublabel: 'Icy, like Pluto', color: '#d6b08c' },
    { type: 'spacecraft', sublabel: 'Very light', color: '#fbbf24' },
    { type: 'terrestrial', sublabel: 'Rock and water', color: '#38bdf8' },
    { type: 'gas_giant', sublabel: 'Huge, with rings', color: '#fbbf24' },
    { type: 'red_dwarf', sublabel: 'Small, cool star', color: '#f8572f' },
    { type: 'star', sublabel: 'Like our Sun', color: '#f59e0b' },
    { type: 'white_dwarf', sublabel: 'Tiny core of an old star', color: '#dbeafe' },
    { type: 'hypergiant', sublabel: 'Giant blue star', color: '#3b82f6' },
    { type: 'pulsar', sublabel: 'Spins very fast', color: '#00f0ff' },
    { type: 'black_hole', sublabel: 'Pulls the hardest', color: '#8b5cf6' },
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
        aria-label={t('Add Objects')}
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
                {t('Add Objects')}
              </span>
            </div>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label={t('Close the add menu')}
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
            <span>{isSlingshotActive ? t('Slingshot On: drag to launch') : t('Turn On Slingshot')}</span>
          </button>

          {/* 3D Celestial Icons Grid */}
          <div className="grid grid-cols-2 gap-2">
            {celestialPresets.map((preset) => {
              const locked = !isUnlocked(`body:${preset.type}`);
              const canTry = locked && preset.type === 'black_hole' && hasBlackHoleTrial;
              return (
                <div key={preset.type} className="relative">
                  <Icon3D
                    type={preset.type}
                    label={t(BODY_TYPE_NAMES[preset.type])}
                    sublabel={t(preset.sublabel)}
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
                  {canTry && (
                    <span className="pointer-events-none absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-full bg-violet-500/30 border border-violet-300/60 text-violet-100 text-[9px] font-bold shadow">
                      {t('TRY FREE')}
                    </span>
                  )}
                  {locked && !canTry && (
                    <span
                      aria-label={t('Pro feature')}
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
              <MousePointerClick className="w-3 h-3 text-cyan-400" aria-hidden="true" /> {t('3D Controls Guide')}
            </div>
            <div className="flex justify-between">
              <span>{t('Left Drag:')}</span>
              <span className="text-slate-200 font-mono">{t('360° 3D Rotate')}</span>
            </div>
            <div className="flex justify-between">
              <span>{t('Right Drag / Shift:')}</span>
              <span className="text-slate-200 font-mono">{t('Pan Camera')}</span>
            </div>
            <div className="flex justify-between">
              <span>{t('Scroll Wheel:')}</span>
              <span className="text-slate-200 font-mono">{t('3D Zoom In/Out')}</span>
            </div>
            <div className="flex justify-between">
              <span>{t('Double-Click Planet:')}</span>
              <span className="text-cyan-300 font-mono">{t('Follow Close-Up')}</span>
            </div>
          </div>

          {/* Mobile Touch Controls Guide */}
          <div className="lg:hidden bg-slate-900/70 rounded-xl p-2 border border-slate-800/60 text-[10px] text-slate-400 space-y-1">
            <div className="font-bold text-slate-200 flex items-center gap-1">
              <MousePointerClick className="w-3 h-3 text-cyan-400" aria-hidden="true" /> {t('Touch Controls')}
            </div>
            <div className="flex justify-between">
              <span>{t('1-Finger Drag:')}</span>
              <span className="text-slate-200 font-mono">{t('Rotate / Slingshot')}</span>
            </div>
            <div className="flex justify-between">
              <span>{t('Pinch / 2 Fingers:')}</span>
              <span className="text-slate-200 font-mono">{t('Zoom & Pan')}</span>
            </div>
            <div className="flex justify-between">
              <span>{t('Tap Planet:')}</span>
              <span className="text-cyan-300 font-mono">{t('See its facts')}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClearUniverse}
            className="w-full min-h-[34px] py-1.5 text-xs font-semibold text-rose-400 bg-rose-950/20 hover:bg-rose-950/40 border border-rose-900/40 rounded-xl transition"
          >
            {t('Clear Universe')}
          </button>
        </div>
      </aside>
    </>
  );
};
