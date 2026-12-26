// ============================================================================
// CosmoForge Web: Top Header Bar & Simulation Controls
// Conforms to Technical Specifications Section 6
// ============================================================================

import React, { useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Orbit,
  Grid,
  Navigation,
  Compass,
  Rocket,
  Film,
  Share2,
  FlaskConical,
  Sprout,
  Layers,
  SlidersHorizontal,
  ChevronUp,
  Crown,
  HelpCircle,
  Languages,
  Medal,
} from 'lucide-react';
import { WorkbenchMode } from '../types';
import { useMonetization } from '../monetization/MonetizationContext';
import { getLanguage, setLanguage, useT } from '../i18n';

interface TopHeaderProps {
  mode: WorkbenchMode;
  onModeChange: (mode: WorkbenchMode) => void;
  isPaused: boolean;
  onTogglePause: () => void;
  timeScale: number;
  onTimeScaleChange: (scale: number) => void;
  showTrajectories: boolean;
  onToggleTrajectories: () => void;
  showSpacetimeGrid: boolean;
  onToggleSpacetimeGrid: () => void;
  showVelocityVectors: boolean;
  onToggleVelocityVectors: () => void;
  showHabitableZone: boolean;
  onToggleHabitableZone: () => void;
  isMuted: boolean;
  onToggleMute: () => void;
  onResetToBarycenter: () => void;
  isDirectorMode: boolean;
  onToggleDirectorMode: () => void;
  onOpenShare: () => void;
  onStartTour?: () => void;
  isDrawerOpen?: boolean;
  onToggleDrawer?: () => void;
  onOpenJourney: () => void;
  /** Today's challenge is still waiting */
  journeyHasNews: boolean;
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  mode,
  onModeChange,
  isPaused,
  onTogglePause,
  timeScale,
  onTimeScaleChange,
  showTrajectories,
  onToggleTrajectories,
  showSpacetimeGrid,
  onToggleSpacetimeGrid,
  showVelocityVectors,
  onToggleVelocityVectors,
  showHabitableZone,
  onToggleHabitableZone,
  isMuted,
  onToggleMute,
  onResetToBarycenter,
  isDirectorMode,
  onToggleDirectorMode,
  onOpenShare,
  onStartTour,
  isDrawerOpen = false,
  onToggleDrawer,
  onOpenJourney,
  journeyHasNews,
}) => {
  const t = useT();
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false);
  const { isPro, isUnlocked, openPaywall } = useMonetization();
  const directorLocked = !isUnlocked('director_mode');

  // Named in the other language, so people who cannot read the current one still find it
  const otherLanguage = getLanguage() === 'hi' ? 'en' : 'hi';
  const languageButton = {
    onClick: () => setLanguage(otherLanguage),
    lang: otherLanguage,
    'aria-label': otherLanguage === 'hi' ? 'हिन्दी में बदलें' : 'Switch to English',
    title: otherLanguage === 'hi' ? 'हिन्दी में बदलें' : 'Switch to English',
  } as const;

  const modeTabs: {
    id: WorkbenchMode;
    mobileLabel: string;
    desktopLabel: string;
    activeClass: string;
    icon?: React.ReactNode;
  }[] = [
    {
      id: 'sandbox',
      mobileLabel: t('Sandbox'),
      desktopLabel: t('Sandbox'),
      activeClass: 'bg-gradient-to-r from-pulsar to-cyan-500 text-slate-950 shadow-md shadow-pulsar/30',
    },
    {
      id: 'solar_system',
      mobileLabel: t('Solar'),
      desktopLabel: t('Solar System'),
      activeClass: 'bg-gradient-to-r from-pulsar to-cyan-500 text-slate-950 shadow-md shadow-pulsar/30',
    },
    {
      id: 'labs',
      mobileLabel: t('Labs'),
      desktopLabel: t('Labs'),
      activeClass: 'bg-gradient-to-r from-emerald-400 to-cyan-400 text-slate-950 shadow-md shadow-emerald-500/30',
      icon: <FlaskConical className="w-3 h-3 shrink-0 hidden sm:inline-block" aria-hidden="true" />,
    },
    {
      id: 'missions',
      mobileLabel: t('Missions'),
      desktopLabel: t('Missions'),
      activeClass: 'bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 shadow-md shadow-amber-500/30',
      icon: <Rocket className="w-3 h-3 shrink-0 hidden sm:inline-block" aria-hidden="true" />,
    },
    {
      id: 'puzzles',
      mobileLabel: t('Puzzles'),
      desktopLabel: t('Puzzles'),
      activeClass: 'bg-gradient-to-r from-horizon to-fuchsia-500 text-slate-100 shadow-md shadow-horizon/30',
    },
  ];

  return (
    <header
      style={{ top: 'max(0.5rem, env(safe-area-inset-top, 0px))' }}
      className="absolute left-2 right-2 lg:top-3 lg:left-3 lg:right-3 z-30 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-1.5 lg:gap-2 px-2.5 py-2 lg:px-3 lg:py-1.5 bg-slate-950/95 lg:bg-slate-950/90 lg:backdrop-blur-md border border-slate-800/80 rounded-2xl shadow-2xl"
    >
      {/* Row 1 (Mobile) / Left Section (Desktop): Drawer Trigger + Brand + Mobile Quick Actions */}
      <div className="flex items-center justify-between gap-1.5 w-full lg:w-auto shrink-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          {onToggleDrawer && (
            <button
              type="button"
              data-tour="forge-btn"
              onClick={onToggleDrawer}
              aria-expanded={isDrawerOpen}
              aria-controls="celestial-forge-drawer"
              aria-label={isDrawerOpen ? t('Close the add menu') : t('Open the add menu')}
              className={`lg:hidden flex items-center gap-1 px-2 py-1.5 min-h-[34px] rounded-xl text-[11px] font-bold border transition shrink-0 ${
                isDrawerOpen
                  ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/60'
                  : 'bg-slate-900 text-slate-200 border-slate-700/80 hover:border-slate-500'
              }`}
            >
              <Layers className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
              <span>{t('Add')}</span>
            </button>
          )}

          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 shrink">
            <img
              src="/app-icon.png"
              alt="CosmoForge"
              className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg object-cover shadow-lg shadow-pulsar/25 ring-1 ring-pulsar/30 shrink-0"
            />
            <div className="hidden sm:block lg:hidden xl:block min-w-0">
              <h1 className="text-[13px] sm:text-sm font-bold tracking-tight bg-gradient-to-r from-slate-100 via-slate-200 to-pulsar bg-clip-text text-transparent whitespace-nowrap">
                CosmoForge
              </h1>
              <p className="hidden 2xl:block text-[10px] text-slate-400 font-mono leading-none">
                The Gravity &amp; Cosmos Sandbox
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenJourney}
            aria-label={t('My Journey')}
            title={t('My Journey')}
            className="relative lg:hidden min-w-[30px] min-h-[30px] flex items-center justify-center rounded-xl bg-slate-900/90 border border-slate-700/80 text-amber-300 hover:bg-slate-800 transition shrink-0"
          >
            <Medal className="w-4 h-4" aria-hidden="true" />
            {journeyHasNews && (
                <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-fuchsia-500 ring-2 ring-slate-950" aria-hidden="true" />
              )}
          </button>
        </div>

        {/* Mobile Quick Controls (Play/Pause, Speed & Visuals Drawer, Pro, Share) */}
        <div className="flex lg:hidden items-center gap-1 shrink-0">
          <button
            type="button"
            data-tour="play-pause"
            onClick={onTogglePause}
            aria-label={isPaused ? t('Resume Simulation') : t('Pause Simulation')}
            className="min-w-[32px] min-h-[34px] flex items-center justify-center rounded-xl bg-slate-900 border border-slate-800 text-slate-200 hover:bg-slate-800 transition"
          >
            {isPaused ? (
              <Play className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            ) : (
              <Pause className="w-4 h-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            data-tour="speed-controls"
            onClick={() => setMobileToolsOpen((prev) => !prev)}
            aria-expanded={mobileToolsOpen}
            aria-label={t('Toggle speed and visual controls')}
            className={`min-h-[34px] px-1.5 sm:px-2 py-1 rounded-xl border text-[11px] font-mono font-bold flex items-center gap-0.5 sm:gap-1 transition ${
              mobileToolsOpen
                ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/60'
                : 'bg-slate-900 text-slate-300 border-slate-800 hover:bg-slate-800'
            }`}
          >
            {mobileToolsOpen ? (
              <ChevronUp className="w-3.5 h-3.5 text-cyan-300" aria-hidden="true" />
            ) : (
              <SlidersHorizontal className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
            )}
            <span>{timeScale < 0 ? t('REW') : `${timeScale}x`}</span>
          </button>

          <button
            type="button"
            onClick={() => openPaywall()}
            aria-label={isPro ? t('CosmoForge Pro Active') : t('Upgrade to Pro')}
            className={`min-h-[34px] px-1.5 sm:px-2 py-1 rounded-xl border text-[11px] font-bold flex items-center gap-0.5 sm:gap-1 transition ${
              isPro
                ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
                : 'bg-gradient-to-r from-amber-500/25 to-orange-500/25 border-amber-400/60 text-amber-200'
            }`}
          >
            <Crown className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
            <span>{isPro ? 'PRO' : t('Pro')}</span>
          </button>

          <button
            type="button"
            data-tour="share-btn"
            onClick={onOpenShare}
            aria-label={t('Share Universe')}
            className="min-h-[34px] px-2 py-1 rounded-xl bg-gradient-to-r from-cyan-500/25 to-sky-500/25 border border-cyan-500/50 text-cyan-200 text-[11px] font-bold flex items-center justify-center gap-1 transition"
          >
            <Share2 className="w-3.5 h-3.5 text-cyan-300" aria-hidden="true" />
            <span className="hidden min-[390px]:inline">{t('Share')}</span>
          </button>
        </div>
      </div>

      {/* Mode Switcher: 5-column equal grid on mobile (no horizontal clipping), inline pill row on desktop */}
      <nav
        data-tour="mode-switcher"
        aria-label={t('Workbench modes')}
        className="grid grid-cols-5 lg:flex lg:items-center gap-0.5 bg-slate-900/80 p-0.5 rounded-xl border border-slate-800 w-full lg:w-auto shrink-0"
      >
        {modeTabs.map((tab) => {
          const active = mode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onModeChange(tab.id)}
              aria-current={active ? 'page' : undefined}
              className={`min-h-[30px] px-1.5 lg:px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-all flex items-center justify-center gap-1 whitespace-nowrap ${
                active ? tab.activeClass : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.icon}
              <span className="lg:hidden">{tab.mobileLabel}</span>
              <span className="hidden lg:inline 2xl:hidden">{tab.mobileLabel}</span>
              <span className="hidden 2xl:inline">{tab.desktopLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Desktop Time-Warp Controls */}
      <div
        data-tour="speed-controls"
        className="hidden lg:flex items-center gap-1 bg-slate-900/80 px-1.5 py-0.5 rounded-xl border border-slate-800 shrink-0"
      >
        <button
          type="button"
          data-tour="play-pause"
          onClick={onTogglePause}
          aria-label={isPaused ? t('Resume Simulation') : t('Pause')}
          className="p-1 text-slate-300 hover:text-white rounded-lg hover:bg-slate-800 transition"
          title={isPaused ? t('Resume Simulation') : t('Pause')}
        >
          {isPaused ? <Play className="w-3.5 h-3.5 text-emerald-400" /> : <Pause className="w-3.5 h-3.5" />}
        </button>

        {[0.1, 1, 10, 100].map((scale) => (
          <button
            type="button"
            key={scale}
            onClick={() => onTimeScaleChange(scale)}
            className={`px-1.5 py-0.5 text-[11px] font-mono rounded transition ${
              timeScale === scale
                ? 'bg-cyan-500/20 text-pulsar font-bold border border-pulsar/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {scale}x
          </button>
        ))}

        <button
          type="button"
          onClick={() => onTimeScaleChange(-1)}
          aria-label={t('Reverse Time Rewind')}
          className={`p-1 rounded-lg transition ${
            timeScale < 0
              ? 'bg-fuchsia-500/20 text-fuchsia-400 border border-fuchsia-400/40'
              : 'text-slate-400 hover:text-slate-200'
          }`}
          title={t('Reverse Time Rewind')}
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Desktop Visual Overlays, Director & Share */}
      <div className="hidden lg:flex items-center gap-0.5 bg-slate-900/80 p-0.5 rounded-xl border border-slate-800 shrink-0">
        <button
          type="button"
          onClick={onToggleTrajectories}
          aria-label={t('Toggle Forward Trajectory')}
          className={`p-1.5 rounded-lg transition ${
            showTrajectories ? 'bg-cyan-500/20 text-pulsar' : 'text-slate-500 hover:text-slate-300'
          }`}
          title={t('Toggle Forward Trajectory')}
        >
          <Orbit className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onToggleSpacetimeGrid}
          aria-label={t('Toggle Spacetime Curvature Grid')}
          className={`p-1.5 rounded-lg transition ${
            showSpacetimeGrid ? 'bg-cyan-500/20 text-pulsar' : 'text-slate-500 hover:text-slate-300'
          }`}
          title={t('Toggle Spacetime Curvature Grid')}
        >
          <Grid className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onToggleVelocityVectors}
          aria-label={t('Toggle Velocity Vectors')}
          className={`p-1.5 rounded-lg transition ${
            showVelocityVectors ? 'bg-cyan-500/20 text-pulsar' : 'text-slate-500 hover:text-slate-300'
          }`}
          title={t('Toggle Velocity Vectors')}
        >
          <Navigation className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onToggleHabitableZone}
          aria-label={t('Toggle Goldilocks Habitable Zone Overlay')}
          className={`p-1.5 rounded-lg transition ${
            showHabitableZone ? 'bg-emerald-500/25 text-emerald-400' : 'text-slate-500 hover:text-slate-300'
          }`}
          title={t('Toggle Goldilocks Habitable Zone Overlay')}
        >
          <Sprout className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onResetToBarycenter}
          aria-label={t('Reset Camera to Center of Mass')}
          className="p-1.5 text-slate-400 hover:text-slate-200 rounded-lg hover:bg-slate-800 transition"
          title={t('Reset Camera to Center of Mass')}
        >
          <Compass className="w-3.5 h-3.5" />
        </button>
        <div className="w-[1px] h-4 bg-slate-800 mx-0.5" />
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={isMuted ? t('Unmute Audio') : t('Mute Audio')}
          className="p-1.5 text-slate-400 hover:text-slate-200 rounded-lg hover:bg-slate-800 transition"
          title={isMuted ? t('Unmute Audio') : t('Mute Audio')}
        >
          {isMuted ? <VolumeX className="w-3.5 h-3.5 text-red-400" /> : <Volume2 className="w-3.5 h-3.5 text-cyan-400" />}
        </button>
        <button
          type="button"
          {...languageButton}
          className="px-1.5 py-1 text-[11px] font-bold text-slate-300 hover:text-white rounded-lg hover:bg-slate-800 transition"
        >
          {otherLanguage === 'hi' ? 'हि' : 'EN'}
        </button>
        <div className="w-[1px] h-4 bg-slate-800 mx-0.5" />
        <button
          type="button"
          onClick={onToggleDirectorMode}
          className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition whitespace-nowrap ${
            isDirectorMode
              ? 'bg-fuchsia-500/25 text-fuchsia-300 border border-fuchsia-400/50'
              : 'text-slate-300 hover:text-white hover:bg-slate-800'
          }`}
          title={t('Director Mode: Clean HUD, Captions, Snapshots & Video Recording (H)')}
        >
          <Film className="w-3.5 h-3.5 text-fuchsia-400" aria-hidden="true" />
          <span className="sr-only 2xl:not-sr-only">{t('Director')}</span>
          {directorLocked && <Crown className="w-3 h-3 text-amber-300" aria-hidden="true" />}
        </button>
        <button
          type="button"
          onClick={() => openPaywall()}
          className={`px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 border transition whitespace-nowrap ${
            isPro
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/40'
              : 'bg-gradient-to-r from-amber-500/20 to-orange-500/20 hover:from-amber-500/35 hover:to-orange-500/35 text-amber-200 border-amber-400/50'
          }`}
          title={isPro ? t('CosmoForge Pro Active') : t('Upgrade to Pro & Remove Ads')}
        >
          <Crown className="w-3.5 h-3.5 text-amber-300" />
          <span className="sr-only xl:not-sr-only">{isPro ? 'PRO ✓' : t('Go Pro')}</span>
        </button>
        <button
          type="button"
          onClick={onOpenJourney}
          aria-label={t('My Journey')}
          className="relative p-1.5 text-amber-300 hover:text-amber-100 rounded-lg hover:bg-slate-800 transition"
          title={t('My Journey')}
        >
          <Medal className="w-3.5 h-3.5" aria-hidden="true" />
          {journeyHasNews && (
                <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-fuchsia-500 ring-2 ring-slate-950" aria-hidden="true" />
              )}
        </button>
        {onStartTour && (
          <button
            type="button"
            onClick={onStartTour}
            aria-label={t('Start Tutorial')}
            className="p-1.5 text-cyan-300 hover:text-cyan-100 rounded-lg hover:bg-slate-800 transition"
            title={t('Start Interactive Tutorial')}
          >
            <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          data-tour="share-btn"
          onClick={onOpenShare}
          className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-cyan-500/20 to-sky-500/20 hover:from-cyan-500/35 hover:to-sky-500/35 border border-cyan-500/40 text-cyan-200 text-[11px] font-bold flex items-center gap-1 transition whitespace-nowrap"
          title={t('Share Universe Link & Download Cosmic Snapshot Card')}
        >
          <Share2 className="w-3.5 h-3.5 text-cyan-300" />
          <span className="sr-only xl:not-sr-only">{t('Share')}</span>
        </button>
      </div>

      {/* Mobile Expandable Speed & Visual Overlays Panel */}
      {mobileToolsOpen && (
        <div className="lg:hidden pt-1.5 border-t border-slate-800/80 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1 bg-slate-900/80 px-2 py-1 rounded-xl border border-slate-800">
            <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">{t('Speed')}</span>
            <div className="flex items-center gap-1">
              {[0.1, 1, 10, 100].map((scale) => (
                <button
                  type="button"
                  key={scale}
                  onClick={() => onTimeScaleChange(scale)}
                  className={`min-h-[28px] px-2 py-0.5 text-[11px] font-mono rounded-lg transition ${
                    timeScale === scale
                      ? 'bg-cyan-500/25 text-pulsar font-bold border border-pulsar/50'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {scale}x
                </button>
              ))}
              <button
                type="button"
                onClick={() => onTimeScaleChange(-1)}
                aria-label={t('Reverse Time Rewind')}
                className={`min-h-[28px] px-2 py-0.5 rounded-lg text-[11px] font-mono flex items-center gap-1 transition ${
                  timeScale < 0
                    ? 'bg-fuchsia-500/25 text-fuchsia-300 border border-fuchsia-400/50'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                <span>{t('Rew')}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-1 bg-slate-900/80 px-1.5 py-1 rounded-xl border border-slate-800">
            <button
              type="button"
              onClick={onToggleTrajectories}
              aria-label={t('Toggle Forward Trajectory')}
              className={`min-h-[30px] px-2 py-1 rounded-lg text-[11px] flex items-center gap-1 transition ${
                showTrajectories ? 'bg-cyan-500/20 text-pulsar' : 'text-slate-400'
              }`}
            >
              <Orbit className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t('Orbits')}</span>
            </button>
            <button
              type="button"
              onClick={onToggleSpacetimeGrid}
              aria-label={t('Toggle Spacetime Curvature Grid')}
              className={`min-h-[30px] px-2 py-1 rounded-lg text-[11px] flex items-center gap-1 transition ${
                showSpacetimeGrid ? 'bg-cyan-500/20 text-pulsar' : 'text-slate-400'
              }`}
            >
              <Grid className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t('Grid')}</span>
            </button>
            <button
              type="button"
              onClick={onToggleVelocityVectors}
              aria-label={t('Toggle Velocity Vectors')}
              className={`min-h-[30px] px-2 py-1 rounded-lg text-[11px] flex items-center gap-1 transition ${
                showVelocityVectors ? 'bg-cyan-500/20 text-pulsar' : 'text-slate-400'
              }`}
            >
              <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t('Vectors')}</span>
            </button>
            <button
              type="button"
              onClick={onToggleHabitableZone}
              aria-label={t('Toggle Habitable Zone')}
              className={`min-h-[30px] px-2 py-1 rounded-lg text-[11px] flex items-center gap-1 transition ${
                showHabitableZone ? 'bg-emerald-500/25 text-emerald-300' : 'text-slate-400'
              }`}
            >
              <Sprout className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t('HZ')}</span>
            </button>
            <button
              type="button"
              onClick={onResetToBarycenter}
              aria-label={t('Reset Camera to Center of Mass')}
              className="min-h-[30px] px-2 py-1 rounded-lg text-[11px] text-slate-300 hover:bg-slate-800 flex items-center gap-1 transition"
            >
              <Compass className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t('Reset')}</span>
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={isMuted ? t('Unmute Audio') : t('Mute Audio')}
              className="min-h-[30px] px-2 py-1 rounded-lg text-[11px] text-slate-300 hover:bg-slate-800 flex items-center gap-1 transition"
            >
              {isMuted ? (
                <VolumeX className="w-3.5 h-3.5 text-red-400" aria-hidden="true" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              {...languageButton}
              className="min-h-[30px] px-2 py-1 rounded-lg text-[11px] font-bold text-slate-300 hover:bg-slate-800 flex items-center gap-1 transition"
            >
              <Languages className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
              <span>{otherLanguage === 'hi' ? 'हिन्दी' : 'English'}</span>
            </button>
            {onStartTour && (
              <button
                type="button"
                onClick={() => {
                  setMobileToolsOpen(false);
                  onStartTour();
                }}
                aria-label={t('Start Tutorial')}
                className="min-h-[30px] px-2 py-1 rounded-lg text-[11px] text-slate-300 hover:bg-slate-800 flex items-center gap-1 transition"
              >
                <HelpCircle className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
                <span>{t('Help')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMobileToolsOpen(false);
                onToggleDirectorMode();
              }}
              className="min-h-[30px] px-2 py-1 rounded-lg text-[11px] font-semibold bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-400/40 flex items-center gap-1 transition"
            >
              <Film className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t('Director')}</span>
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
