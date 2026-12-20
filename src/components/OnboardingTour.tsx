// ============================================================================
// CosmoForge: Game-Style Interactive First-Time Onboarding Walkthrough
// Mobile-first, zero backdrop-blur over WebGL, GPU-composited animations
// ============================================================================

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { ChevronLeft, ChevronRight, Hand, Rocket, Sparkles, X } from 'lucide-react';

export const ONBOARDING_STORAGE_KEY = 'cosmoforge_onboarding_v1_done';

export type TourGesture = 'none' | 'tap' | 'drag-orbit' | 'slingshot';

export interface TourStep {
  id: string;
  selector?: string;
  fallbackSelector?: string;
  title: string;
  body: string;
  gesture: TourGesture;
  ctaLabel?: string;
  /** Keep spotlight dimmed smoothly without tight box cutout (e.g. full-screen gestures) */
  wideCanvasSpotlight?: boolean;
  padding?: number;
}

export const ONBOARDING_STEPS: TourStep[] = [
  {
    id: 'welcome',
    title: 'Welcome to Your Pocket Universe',
    body: 'Create stars, launch planets, bend spacetime, and fly real space missions like Chandrayaan-3 — all in real-time 3D.',
    gesture: 'none',
    ctaLabel: 'Show Me Around',
  },
  {
    id: 'orbit',
    selector: '[data-tour="canvas-area"]',
    title: 'Drag to Explore in 3D',
    body: 'Swipe anywhere to rotate the camera around the Solar System. Pinch with two fingers (or use +/−) to zoom in close!',
    gesture: 'drag-orbit',
    wideCanvasSpotlight: true,
  },
  {
    id: 'bodies',
    selector: '[data-tour="bodies-strip"]',
    title: 'Lock Onto Any World',
    body: 'Tap any planet chip — Sun, Mercury, Venus, Earth — to inspect its orbit, temperature, habitability, and thrusters.',
    gesture: 'tap',
    padding: 6,
  },
  {
    id: 'camera-presets',
    selector: '[data-tour="camera-presets"]',
    title: 'See Gravity Bend Space',
    body: 'Try Funnel to view the 3D gravity well from the side, Follow to ride along with a planet, or Hero for dramatic scale!',
    gesture: 'tap',
    padding: 6,
  },
  {
    id: 'forge',
    selector: '[data-tour="forge-btn"]',
    fallbackSelector: '[data-tour="forge-drawer"]',
    title: 'Build Your Own Cosmos',
    body: 'Tap Forge to spawn planets, moons, stars, spacecraft, or black holes — then drag on the grid like a slingshot to launch them!',
    gesture: 'tap',
    padding: 7,
  },
  {
    id: 'modes',
    selector: '[data-tour="mode-switcher"]',
    title: '5 Ways to Play & Learn',
    body: 'Sandbox to experiment freely, Solar System to tweak orbits, Labs for physics, Missions for real spaceflights, and Puzzles for challenges.',
    gesture: 'tap',
    padding: 6,
  },
  {
    id: 'time-share',
    selector: '[data-tour="speed-controls"]',
    fallbackSelector: '[data-tour="play-pause"]',
    title: 'Fast-Forward Time & Share',
    body: 'Speed up orbits, rewind mistakes, pause to inspect — and hit Share to capture a snapshot of your universe!',
    gesture: 'tap',
    padding: 7,
    ctaLabel: "Let's Play!",
  },
];

interface RectBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface OnboardingTourProps {
  isOpen: boolean;
  onComplete: () => void;
  onSkip: () => void;
}

function findVisibleTarget(selector?: string, fallbackSelector?: string): HTMLElement | null {
  const candidates: string[] = [];
  if (selector) candidates.push(selector);
  if (fallbackSelector) candidates.push(fallbackSelector);

  for (const sel of candidates) {
    const nodes = document.querySelectorAll<HTMLElement>(sel);
    for (let i = 0; i < nodes.length; i += 1) {
      const el = nodes[i];
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const style = window.getComputedStyle(el);
        if (style.visibility !== 'hidden' && style.display !== 'none' && style.opacity !== '0') {
          return el;
        }
      }
    }
  }
  return null;
}

function markOnboardingDone(): void {
  try {
    window.localStorage.setItem(ONBOARDING_STORAGE_KEY, '1');
  } catch {
    // Storage may be restricted in private webviews; ignore gracefully
  }
}

export const OnboardingTour: React.FC<OnboardingTourProps> = ({
  isOpen,
  onComplete,
  onSkip,
}) => {
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<RectBox | null>(null);
  const [viewport, setViewport] = useState<{ width: number; height: number }>(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 390,
    height: typeof window !== 'undefined' ? window.innerHeight : 844,
  }));
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [cardHeight, setCardHeight] = useState(215);

  const step = ONBOARDING_STEPS[stepIndex] ?? ONBOARDING_STEPS[0];
  const totalSteps = ONBOARDING_STEPS.length;
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === totalSteps - 1;

  // Reset to step 0 whenever reopened
  useEffect(() => {
    if (isOpen) {
      setStepIndex(0);
    }
  }, [isOpen]);

  const measureTarget = useCallback(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    setViewport({ width: vw, height: vh });

    if (!step.selector || step.wideCanvasSpotlight) {
      setTargetRect(null);
      return;
    }

    const el = findVisibleTarget(step.selector, step.fallbackSelector);
    if (!el) {
      setTargetRect(null);
      return;
    }

    const r = el.getBoundingClientRect();
    const pad = step.padding ?? 7;

    // Clamp spotlight inside viewport bounds
    const left = Math.max(4, r.left - pad);
    const top = Math.max(4, r.top - pad);
    const right = Math.min(vw - 4, r.right + pad);
    const bottom = Math.min(vh - 4, r.bottom + pad);

    if (right - left <= 4 || bottom - top <= 4) {
      setTargetRect(null);
      return;
    }

    setTargetRect({
      left,
      top,
      width: right - left,
      height: bottom - top,
    });
  }, [step]);

  // Measure target rect & attach ResizeObserver + resize/scroll listeners
  useLayoutEffect(() => {
    if (!isOpen) return;

    measureTarget();
    const rafId = window.requestAnimationFrame(measureTarget);

    let ro: ResizeObserver | null = null;
    const el = !step.wideCanvasSpotlight
      ? findVisibleTarget(step.selector, step.fallbackSelector)
      : null;

    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => measureTarget());
      if (el) ro.observe(el);
      ro.observe(document.documentElement);
    }

    const onResize = () => measureTarget();
    const onScroll = () => measureTarget();

    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('orientationchange', onResize, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });

    return () => {
      window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      window.removeEventListener('scroll', onScroll, { capture: true });
    };
  }, [isOpen, step, measureTarget]);

  // Measure rendered card height for accurate non-overlapping placement
  useLayoutEffect(() => {
    if (!isOpen || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    if (rect.height > 0) {
      setCardHeight(rect.height);
    }
  }, [isOpen, stepIndex, viewport.width, viewport.height]);

  const handleSkip = useCallback(() => {
    markOnboardingDone();
    onSkip();
  }, [onSkip]);

  const handleFinish = useCallback(() => {
    markOnboardingDone();
    try {
      confetti({
        particleCount: 60,
        spread: 68,
        origin: { y: 0.62 },
        colors: ['#00f0ff', '#38bdf8', '#f59e0b', '#a855f7', '#34d399'],
        disableForReducedMotion: true,
        ticks: 160,
        gravity: 1.05,
        scalar: 0.92,
      });
    } catch {
      // Confetti is purely celebratory; never block completion
    }
    onComplete();
  }, [onComplete]);

  const handleNext = useCallback(() => {
    if (isLast) {
      handleFinish();
    } else {
      setStepIndex((prev) => Math.min(totalSteps - 1, prev + 1));
    }
  }, [isLast, handleFinish, totalSteps]);

  const handleBack = useCallback(() => {
    setStepIndex((prev) => Math.max(0, prev - 1));
  }, []);

  // Keyboard accessibility
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleSkip();
      } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowLeft' && !isFirst) {
        e.preventDefault();
        handleBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, handleSkip, handleNext, handleBack, isFirst]);

  // Compute safe tooltip card placement (never overlaps spotlight, status bar, or bottom nav/banner)
  const cardStyle = useMemo<React.CSSProperties>(() => {
    const isMobileViewport = viewport.width < 1024;
    const sideMargin = 14;
    const maxCardWidth = Math.min(368, viewport.width - sideMargin * 2);
    const safeTopMin = isMobileViewport ? 56 : 20;
    const bottomClearance = isMobileViewport ? 72 : 24;
    const gap = 18;

    let left = (viewport.width - maxCardWidth) / 2;
    let top: number;

    if (step.wideCanvasSpotlight) {
      // Leave the middle of the 3D canvas wide open for the drag-orbit gesture
      // and sit cleanly above the bottom dock on mobile so planet chips stay visible
      const dragBottomClearance = isMobileViewport ? 196 : 120;
      top = viewport.height - dragBottomClearance - cardHeight;
      top = Math.max(safeTopMin, top);
    } else if (!targetRect) {
      // Centered intro / fallback card
      top = Math.max(safeTopMin, (viewport.height - cardHeight) / 2 - 12);
    } else {
      const targetCenterY = targetRect.top + targetRect.height / 2;
      const spaceAbove = targetRect.top - safeTopMin;
      const spaceBelow = viewport.height - bottomClearance - (targetRect.top + targetRect.height);

      // Prefer below if target is in upper half (or more space below), else above
      const placeBelow =
        targetCenterY < viewport.height * 0.46
          ? spaceBelow >= cardHeight + gap || spaceBelow >= spaceAbove
          : spaceAbove < cardHeight + gap && spaceBelow > spaceAbove;

      if (placeBelow) {
        top = targetRect.top + targetRect.height + gap;
      } else {
        top = targetRect.top - cardHeight - gap;
      }

      // On desktop, gently align horizontally with target center (clamped inside viewport)
      if (!isMobileViewport) {
        const targetCenterX = targetRect.left + targetRect.width / 2;
        left = targetCenterX - maxCardWidth / 2;
      }
    }

    // Clamp horizontally and vertically inside safe bounds
    left = Math.max(sideMargin, Math.min(viewport.width - maxCardWidth - sideMargin, left));
    top = Math.max(safeTopMin, Math.min(viewport.height - bottomClearance - cardHeight, top));

    return {
      width: `${maxCardWidth}px`,
      left: `${Math.round(left)}px`,
      top: `${Math.round(top)}px`,
    };
  }, [viewport, targetRect, cardHeight, step.wideCanvasSpotlight]);

  // Compute pointer hand anchor position
  const handPosition = useMemo<{ x: number; y: number; visible: boolean }>(() => {
    if (step.gesture === 'none') {
      return { x: 0, y: 0, visible: false };
    }
    if (step.wideCanvasSpotlight) {
      return {
        x: viewport.width / 2,
        y: Math.max(190, Math.min(viewport.height * 0.38, viewport.height - 440)),
        visible: true,
      };
    }
    if (!targetRect) {
      return { x: 0, y: 0, visible: false };
    }
    // Offset slightly right/below center so label text stays readable
    const rawX = targetRect.left + targetRect.width * 0.56;
    const rawY = targetRect.top + targetRect.height * 0.58;
    return {
      x: Math.max(28, Math.min(viewport.width - 28, rawX)),
      y: Math.max(28, Math.min(viewport.height - 28, rawY)),
      visible: true,
    };
  }, [step.gesture, step.wideCanvasSpotlight, targetRect, viewport]);

  if (!isOpen) return null;

  const progressPct = ((stepIndex + 1) / totalSteps) * 100;

  return (
    <div
      className="fixed inset-0 z-[100] select-none overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={`CosmoForge Tutorial: Step ${stepIndex + 1} of ${totalSteps}`}
    >
      {/* Dimmed Backdrop / Spotlight Cutout (Zero backdrop-blur for 60 FPS over WebGL) */}
      {targetRect && !step.wideCanvasSpotlight ? (
        <div
          aria-hidden="true"
          className="fixed pointer-events-none transition-[top,left,width,height] duration-200 ease-out rounded-2xl"
          style={{
            top: `${targetRect.top}px`,
            left: `${targetRect.left}px`,
            width: `${targetRect.width}px`,
            height: `${targetRect.height}px`,
            boxShadow:
              '0 0 0 9999px rgba(2, 6, 23, 0.78), 0 0 0 2px #00f0ff, 0 0 24px rgba(0, 240, 255, 0.55)',
          }}
        />
      ) : (
        <div
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none"
          style={{
            backgroundColor: step.wideCanvasSpotlight
              ? 'rgba(2, 6, 23, 0.42)'
              : 'rgba(2, 6, 23, 0.78)',
          }}
        />
      )}

      {/* Subtle frame around 3D canvas during drag-orbit step */}
      {step.wideCanvasSpotlight && (
        <div
          aria-hidden="true"
          className="fixed inset-x-3 top-[134px] bottom-[192px] lg:inset-x-72 lg:top-20 lg:bottom-28 rounded-3xl border border-cyan-400/55 shadow-[0_0_28px_rgba(0,240,255,0.22)] pointer-events-none"
        />
      )}

      {/* Click-blocker overlay so stray taps don't mutate simulation while reading */}
      <div
        className="fixed inset-0 bg-transparent"
        aria-hidden="true"
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      />

      {/* Animated Game-Style Pointer Hand */}
      {handPosition.visible && (
        <div
          aria-hidden="true"
          className="fixed pointer-events-none z-[101]"
          style={{
            left: `${Math.round(handPosition.x)}px`,
            top: `${Math.round(handPosition.y)}px`,
          }}
        >
          {step.gesture === 'tap' && (
            <div className="relative -translate-x-1/2 -translate-y-1/2">
              <span className="tour-hand-ripple absolute left-1/2 top-1/2 w-12 h-12 rounded-full border-2 border-cyan-300 shadow-[0_0_16px_rgba(0,240,255,0.8)]" />
              <div className="tour-hand-tap relative flex items-center justify-center w-11 h-11 rounded-full bg-slate-950/85 border border-cyan-400/90 shadow-[0_6px_22px_rgba(0,240,255,0.5)]">
                <Hand className="w-6 h-6 text-cyan-200 -rotate-12" />
              </div>
            </div>
          )}

          {step.gesture === 'drag-orbit' && (
            <div className="relative -translate-x-1/2 -translate-y-1/2">
              {/* Fading motion trail dot */}
              <span className="tour-trail-drag absolute left-1/2 top-1/2 -ml-4 -mt-4 w-8 h-8 rounded-full bg-cyan-400/35 border border-cyan-300/60" />
              {/* Curved drag guide line */}
              <svg
                width="124"
                height="36"
                viewBox="0 0 124 36"
                className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 opacity-80"
                fill="none"
              >
                <path
                  d="M16 24 Q62 -2 108 24"
                  stroke="#00f0ff"
                  strokeWidth="2.5"
                  strokeDasharray="6 5"
                  strokeLinecap="round"
                />
              </svg>
              <div className="tour-hand-drag relative flex items-center justify-center w-12 h-12 rounded-full bg-slate-950/90 border-2 border-cyan-300 shadow-[0_6px_24px_rgba(0,240,255,0.6)]">
                <Hand className="w-6 h-6 text-cyan-200" />
              </div>
            </div>
          )}

          {step.gesture === 'slingshot' && (
            <div className="relative -translate-x-1/2 -translate-y-1/2">
              <div className="tour-hand-slingshot relative flex items-center justify-center w-11 h-11 rounded-full bg-slate-950/90 border-2 border-amber-300 shadow-[0_6px_22px_rgba(251,191,36,0.5)]">
                <Hand className="w-6 h-6 text-amber-200 -rotate-12" />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Smart Non-Overlapping Tooltip Card */}
      <div
        ref={cardRef}
        key={step.id}
        style={{
          ...cardStyle,
          backgroundColor: 'rgba(7, 16, 34, 0.97)',
        }}
        className="tour-card-enter fixed z-[102] rounded-2xl bg-slate-950 border border-cyan-400/60 shadow-[0_18px_50px_rgba(0,0,0,0.85),0_0_28px_rgba(0,240,255,0.25)] p-4 text-slate-100"
      >
        {/* Header Row: Step Badge + Skip X */}
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/45 text-[10px] font-mono font-bold uppercase tracking-wider text-cyan-300">
              <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
              Step {stepIndex + 1} of {totalSteps}
            </span>
          </div>

          <button
            type="button"
            onClick={handleSkip}
            aria-label="Skip Tutorial"
            className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-slate-400 hover:text-slate-200 hover:bg-slate-800/80 transition"
          >
            <span>Skip</span>
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* Sleek Progress Bar */}
        <div className="w-full h-1 rounded-full bg-slate-800 overflow-hidden mb-3">
          <div
            className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-sky-400 to-fuchsia-400 transition-[width] duration-300 ease-out"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Title & Copy */}
        <h2 className="text-base sm:text-[17px] font-extrabold tracking-tight text-white leading-snug mb-1.5">
          {step.title}
        </h2>
        <p className="text-[13px] leading-relaxed text-slate-300 mb-4">
          {step.body}
        </p>

        {/* Action Row: Progress Dots + Back / Next */}
        <div className="flex items-center justify-between gap-2">
          {/* Compact Step Dots */}
          <div className="flex items-center gap-1" aria-hidden="true">
            {ONBOARDING_STEPS.map((s, idx) => (
              <span
                key={s.id}
                className={`h-1.5 rounded-full transition-all duration-200 ${
                  idx === stepIndex
                    ? 'w-4 bg-cyan-300 shadow-[0_0_8px_rgba(0,240,255,0.8)]'
                    : idx < stepIndex
                      ? 'w-1.5 bg-cyan-500/60'
                      : 'w-1.5 bg-slate-700'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!isFirst && (
              <button
                type="button"
                onClick={handleBack}
                className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-700/90 text-slate-200 text-xs font-semibold flex items-center gap-0.5 hover:bg-slate-800 active:scale-95 transition"
              >
                <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Back</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleNext}
              className="min-h-[38px] px-4 py-1.5 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-400 text-slate-950 text-xs sm:text-[13px] font-extrabold shadow-[0_0_18px_rgba(0,240,255,0.45)] hover:brightness-110 active:scale-95 transition flex items-center gap-1"
            >
              <span>{step.ctaLabel ?? 'Next'}</span>
              {isLast ? (
                <Rocket className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
