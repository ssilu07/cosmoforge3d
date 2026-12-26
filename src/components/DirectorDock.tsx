// ============================================================================
// CosmoForge Web: Director Mode Dock & Cinematic Lower-Third Overlay
// Clean HUD-free capture, auto-orbit drift, lower-third captions & WebM video
// ============================================================================

import React, { useId, useState } from 'react';
import {
  Camera,
  Captions,
  Eye,
  EyeOff,
  Film,
  LogOut,
  Orbit,
  Pause,
  Play,
  Square,
  Video,
} from 'lucide-react';

import { useT } from '../i18n';

interface DirectorDockProps {
  isRecording: boolean;
  recordingSeconds: number;
  autoOrbit: boolean;
  onToggleAutoOrbit: () => void;
  hideHudLabels: boolean;
  onToggleHudLabels: () => void;
  isPaused: boolean;
  onTogglePause: () => void;
  caption: string;
  onCaptionChange: (val: string) => void;
  onSnapPng: () => void;
  onToggleRecording: () => void;
  onExitDirector: () => void;
}

function formatDuration(totalSec: number): string {
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const DirectorDock: React.FC<DirectorDockProps> = ({
  isRecording,
  recordingSeconds,
  autoOrbit,
  onToggleAutoOrbit,
  hideHudLabels,
  onToggleHudLabels,
  isPaused,
  onTogglePause,
  caption,
  onCaptionChange,
  onSnapPng,
  onToggleRecording,
  onExitDirector,
}) => {
  const t = useT();
  const [showCaptionEditor, setShowCaptionEditor] = useState(false);
  const captionInputId = useId();

  return (
    <>
      {/* Live On-Screen Lower-Third Caption Preview */}
      {caption.trim().length > 0 && (
        <div className="absolute bottom-24 left-3 right-3 sm:bottom-8 sm:left-8 sm:right-auto z-20 pointer-events-none sm:max-w-[65vw]">
          <div className="flex items-center gap-3 px-4 py-2.5 rounded-r-xl bg-gradient-to-r from-slate-950/95 via-slate-900/85 to-transparent border-l-4 border-cyan-400 lg:backdrop-blur-sm">
            <span className="text-sm sm:text-base font-bold tracking-tight text-slate-50 drop-shadow">
              {caption}
            </span>
          </div>
        </div>
      )}

      {/* Floating Bottom-Right Director Toolbar (not captured into WebGL/HUD canvas) */}
      <div
        className="absolute bottom-3 left-2 right-2 sm:left-auto sm:right-4 z-30 flex flex-col items-stretch sm:items-end gap-2 safe-bottom-inset"
        onMouseDown={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {showCaptionEditor && (
          <div className="w-full sm:w-80 p-3 rounded-2xl bg-slate-950/95 lg:bg-slate-950/92 lg:backdrop-blur-md border border-slate-700/80 shadow-2xl space-y-1.5">
            <label
              htmlFor={captionInputId}
              className="text-[10px] font-mono uppercase tracking-wider text-cyan-300 flex items-center justify-between"
            >
              <span>{t('Cinematic Lower-Third Caption')}</span>
              <button
                type="button"
                onClick={() => onCaptionChange('')}
                className="text-slate-400 hover:text-slate-200 underline"
              >
                {t('Clear')}
              </button>
            </label>
            <input
              id={captionInputId}
              name="director-caption"
              type="text"
              value={caption}
              maxLength={100}
              onChange={(e) => onCaptionChange(e.target.value)}
              placeholder={t('e.g. Chandrayaan-3 • Translunar Injection')}
              className="w-full px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-cyan-400"
            />
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center sm:justify-end gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-2 rounded-2xl bg-slate-950/95 lg:bg-slate-950/90 lg:backdrop-blur-md border border-slate-800/90 shadow-2xl text-xs max-w-full">
          <span className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-fuchsia-300 pr-1.5 border-r border-slate-800 shrink-0">
            <Film className="w-3.5 h-3.5 text-fuchsia-400" aria-hidden="true" />
            <span>{t('Director')}</span>
          </span>

          <button
            type="button"
            onClick={onTogglePause}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition"
            title={isPaused ? t('Resume (Space)') : t('Pause (Space)')}
          >
            {isPaused ? <Play className="w-4 h-4 text-emerald-400" /> : <Pause className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onToggleAutoOrbit}
            className={`px-2 py-1 rounded-lg font-medium flex items-center gap-1 transition ${
              autoOrbit
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
            title={t('Smooth Cinematic Auto-Orbit')}
          >
            <Orbit className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t('Auto-Orbit')}</span>
          </button>

          <button
            type="button"
            onClick={onToggleHudLabels}
            className={`px-2 py-1 rounded-lg font-medium flex items-center gap-1 transition ${
              !hideHudLabels
                ? 'bg-slate-800 text-slate-200'
                : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
            }`}
            title={t('Show or Hide Floating Planet Labels')}
          >
            {hideHudLabels ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{hideHudLabels ? t('Labels Off') : t('Labels On')}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowCaptionEditor((p) => !p)}
            className={`p-1.5 rounded-lg transition ${
              showCaptionEditor || caption.trim()
                ? 'bg-cyan-500/20 text-cyan-300'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
            title={t('Edit Lower-Third Title')}
          >
            <Captions className="w-4 h-4" />
          </button>

          <div className="w-[1px] h-4 bg-slate-800 mx-0.5" />

          <button
            type="button"
            onClick={onSnapPng}
            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 font-semibold flex items-center gap-1 transition"
            title={t('Capture High-Res PNG Frame')}
          >
            <Camera className="w-3.5 h-3.5" />
            <span>{t('Snap')}</span>
          </button>

          <button
            type="button"
            onClick={onToggleRecording}
            className={`px-2.5 py-1 rounded-lg font-bold flex items-center gap-1.5 transition ${
              isRecording
                ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-lg shadow-rose-600/40 animate-pulse'
                : 'bg-gradient-to-r from-fuchsia-600 to-violet-600 hover:from-fuchsia-500 hover:to-violet-500 text-white'
            }`}
            title={isRecording ? t('Stop & Download WebM Video') : t('Record WebM Video Clip')}
          >
            {isRecording ? (
              <>
                <Square className="w-3 h-3 fill-current" />
                <span className="font-mono">REC {formatDuration(recordingSeconds)}</span>
              </>
            ) : (
              <>
                <Video className="w-3.5 h-3.5" />
                <span>{t('Rec')}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onExitDirector}
            className="px-2 py-1 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 flex items-center gap-1 transition"
            title={t('Exit Director Mode (Shortcut: H)')}
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden md:inline font-mono text-[10px]">{t('Exit (H)')}</span>
          </button>
        </div>
      </div>
    </>
  );
};
