// ============================================================================
// CosmoForge Web: Master Application Component (True 3D Edition)
// ============================================================================

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  CelestialBodyData,
  WorkbenchMode,
  BodyType,
  Vector2D,
  DeltaVDirection,
  SharedUniverseState,
} from './types';
import { GravityEngine } from './engine/GravityEngine';
import { CosmicAudioSynth } from './engine/CosmicAudioSynth';
import { SpacetimeCanvas, ExplosionEventData, SpacetimeCanvasHandle } from './components/SpacetimeCanvas';
import { TopHeader } from './components/TopHeader';
import { CelestialDrawer } from './components/CelestialDrawer';
import { TelemetryInspector } from './components/TelemetryInspector';
import { DAILY_PUZZLE_INDEX, PuzzleOverlay, PUZZLE_MISSIONS } from './components/PuzzleOverlay';
import { JourneyDialog } from './components/JourneyDialog';
import { BlackHoleTrial, TRIAL_SECONDS, TrialState } from './components/BlackHoleTrial';
import { RealMissionsOverlay } from './components/RealMissionsOverlay';
import { GUIDED_LABS, GuidedLabsOverlay } from './components/GuidedLabsOverlay';
import { DirectorDock } from './components/DirectorDock';
import { ShareDialog } from './components/ShareDialog';
import { OnboardingTour, ONBOARDING_STORAGE_KEY } from './components/OnboardingTour';
import { PaywallModal } from './components/PaywallModal';
import { SimulatedAdModal } from './components/SimulatedAdModal';
import { useMonetization } from './monetization/MonetizationContext';
import { REAL_MISSIONS } from './data/realMissions';
import { createSolarSystem, realFactsFor } from './data/solarSystem';
import { createDailyChallenge, DailyChallenge, toDateKey } from './data/dailyChallenge';
import {
  Badge,
  completeDaily,
  DailyRecord,
  earnedBadges,
  isBlackHoleTrialUsed,
  Journey,
  JourneyEvent,
  loadDailyRecord,
  loadJourney,
  markBlackHoleTrialUsed,
  rankFor,
  recordEvent,
} from './journey';
import {
  buildShareableUniverse,
  decodeUniverseState,
  encodeUniverseState,
  extractUniverseCode,
  readSharedUniverseFromLocation,
} from './engine/UniverseSerializer';
import { RewindBuffer } from './engine/RewindBuffer';
import { isNativeAndroid } from './monetization/nativePlugins';
import { dataUrlToBlob, saveFile } from './native/media';
import {
  loadPuzzleStars,
  loadSandboxToken,
  PuzzleStars,
  savePuzzleStars,
  saveSandboxToken,
} from './progress';
import { BODY_TYPE_NAMES, bodyName, getLanguage, Message, msg, useT } from './i18n';
import { Sparkles } from 'lucide-react';

const BURN_NAMES: Record<DeltaVDirection, string> = {
  prograde: 'Speed Up',
  retrograde: 'Slow Down',
  radial_out: 'Push Outward',
  radial_in: 'Pull Inward',
};

declare global {
  interface Window {
    /** Called by MainActivity when Android's back button is pressed. */
    cosmoforgeHandleBack?: () => boolean;
  }
}

/** Direction the free-trial black hole comes from, in radians */
const TRIAL_ARRIVAL_ANGLE = 2.6;

export const App: React.FC = () => {
  const t = useT();
  const language = getLanguage();
  const engine = useMemo(() => new GravityEngine(), []);
  const audio = useMemo(() => new CosmicAudioSynth(), []);
  const {
    requireAccess,
    isUnlocked,
    startTrial,
    endTrial,
    maybeShowInterstitial,
    setBannerSuppressed,
    paywallRequest,
    closePaywall,
    isBusy: isPurchaseBusy,
  } = useMonetization();

  // Application State
  const [mode, setMode] = useState<WorkbenchMode>('solar_system');
  const [bodies, setBodies] = useState<CelestialBodyData[]>([]);
  const [selectedBodyId, setSelectedBodyId] = useState<string | null>(null);
  const [selectedPreset, setSelectedPreset] = useState<BodyType>('terrestrial');
  const [isSlingshotActive, setIsSlingshotActive] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [timeScale, setTimeScale] = useState<number>(1.0);
  const [showTrajectories, setShowTrajectories] = useState<boolean>(true);
  // The Solar System opens as plain space; the grid appears with the gravity view
  const [showSpacetimeGrid, setShowSpacetimeGrid] = useState<boolean>(false);
  const isGridAutoRef = useRef<boolean>(false);
  const [showVelocityVectors, setShowVelocityVectors] = useState<boolean>(false);
  const [showHabitableZone, setShowHabitableZone] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);

  // 3D Particle Explosions & Toast Feed
  const [explosions, setExplosions] = useState<ExplosionEventData[]>([]);
  const [eventToast, setEventToast] = useState<string | null>(null);

  // Puzzle & Real Mission State
  const [puzzleIndex, setPuzzleIndex] = useState<number>(0);
  const [puzzleElapsed, setPuzzleElapsed] = useState<number>(0);
  const [puzzleResult, setPuzzleResult] = useState<{
    status: 'in_progress' | 'victory' | 'defeat';
    stars: number;
    progress: number;
    feedback: Message;
  }>({
    status: 'in_progress',
    stars: 0,
    progress: 0,
    feedback: msg('Select or launch bodies to begin.'),
  });

  const [missionIndex, setMissionIndex] = useState<number>(0);
  const [missionElapsed, setMissionElapsed] = useState<number>(0);
  const [labIndex, setLabIndex] = useState<number>(0);

  // Responsive Mobile Breakpoint & Overlay Drawer State
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false
  );
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(false);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1023px)');
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  // Director Mode & Capture State
  const [isDirectorMode, setIsDirectorMode] = useState<boolean>(false);
  const [autoOrbit, setAutoOrbit] = useState<boolean>(false);
  const [directorHideLabels, setDirectorHideLabels] = useState<boolean>(false);
  const [directorCaption, setDirectorCaption] = useState<string>('');
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordingSeconds, setRecordingSeconds] = useState<number>(0);

  // Share Dialog State
  const [isShareOpen, setIsShareOpen] = useState<boolean>(false);
  const [shared, setShared] = useState<{ code: string; url: string | null }>({ code: '', url: null });
  const [snapshotDataUrl, setSnapshotDataUrl] = useState<string | null>(null);

  // Interactive First-Time Onboarding Walkthrough State
  const [isTourOpen, setIsTourOpen] = useState<boolean>(false);
  const tourAutoTimerRef = useRef<number | null>(null);
  const isShareOpenRef = useRef<boolean>(isShareOpen);
  isShareOpenRef.current = isShareOpen;
  const isDirectorModeRef = useRef<boolean>(isDirectorMode);
  isDirectorModeRef.current = isDirectorMode;

  const canvasHandleRef = useRef<SpacetimeCanvasHandle>(null);
  const recorderRef = useRef<{ mediaRecorder: MediaRecorder; stopStream: () => void } | null>(null);
  const recordTimerRef = useRef<number | null>(null);

  // Refs for stable 60 FPS physics loop (avoids tearing down rAF every frame)
  const bodiesRef = useRef<CelestialBodyData[]>(bodies);
  bodiesRef.current = bodies;
  const isPausedRef = useRef<boolean>(isPaused);
  isPausedRef.current = isPaused;
  const timeScaleRef = useRef<number>(timeScale);
  timeScaleRef.current = timeScale;
  const modeRef = useRef<WorkbenchMode>(mode);
  modeRef.current = mode;
  const puzzleIndexRef = useRef<number>(puzzleIndex);
  puzzleIndexRef.current = puzzleIndex;
  const puzzleElapsedRef = useRef<number>(puzzleElapsed);
  puzzleElapsedRef.current = puzzleElapsed;

  // Latches a solved puzzle so later drift or impacts cannot undo the win
  const puzzleWonRef = useRef<boolean>(false);

  const resetPuzzleRun = () => {
    puzzleWonRef.current = false;
    puzzleElapsedRef.current = 0;
    setPuzzleElapsed(0);
    setPuzzleResult({
      status: 'in_progress',
      stars: 0,
      progress: 0,
      feedback: msg('Select or launch bodies to begin.'),
    });
  };

  const rewindBuffer = useMemo(() => new RewindBuffer(), []);
  const [puzzleStars, setPuzzleStars] = useState<PuzzleStars>(loadPuzzleStars);

  // Daily challenge, badges and rank
  const [dailyChallenge, setDailyChallenge] = useState<DailyChallenge>(() => createDailyChallenge(toDateKey(new Date())));
  const dailyChallengeRef = useRef<DailyChallenge>(dailyChallenge);
  dailyChallengeRef.current = dailyChallenge;
  const [dailyRecord, setDailyRecord] = useState<DailyRecord>(loadDailyRecord);
  const [journey, setJourney] = useState<Journey>(loadJourney);
  const journeyRef = useRef<Journey>(journey);
  const [isJourneyOpen, setIsJourneyOpen] = useState<boolean>(false);
  const [newBadges, setNewBadges] = useState<{ badge: Badge; rank: string | null }[]>([]);
  const earnedIdsRef = useRef<Set<string> | null>(null);
  if (earnedIdsRef.current === null) {
    earnedIdsRef.current = new Set(earnedBadges({ journey, stars: puzzleStars, daily: dailyRecord }).map((b) => b.id));
  }

  /** Announces badges that the saved progress now qualifies for. */
  const checkBadges = useCallback(() => {
    const known = earnedIdsRef.current!;
    const fresh = earnedBadges({
      journey: journeyRef.current,
      stars: loadPuzzleStars(),
      daily: loadDailyRecord(),
    }).filter((b) => !known.has(b.id));
    if (fresh.length === 0) return;
    const announced = fresh.map((badge) => {
      const before = rankFor(known.size).name;
      known.add(badge.id);
      const after = rankFor(known.size).name;
      return { badge, rank: after !== before ? after : null };
    });
    setNewBadges((queue) => [...queue, ...announced]);
  }, []);

  const track = useCallback(
    (event: JourneyEvent) => {
      const next = recordEvent(journeyRef.current, event);
      if (next === journeyRef.current) return;
      journeyRef.current = next;
      setJourney(next);
      checkBadges();
    },
    [checkBadges]
  );

  useEffect(() => {
    if (newBadges.length === 0) return;
    const timer = window.setTimeout(() => setNewBadges((queue) => queue.slice(1)), 4000);
    return () => window.clearTimeout(timer);
  }, [newBadges]);

  useEffect(() => {
    if (mode === 'solar_system' && selectedBodyId) track({ planet: selectedBodyId });
  }, [mode, selectedBodyId, track]);

  // One free minute with a black hole
  const [trial, setTrial] = useState<TrialState | null>(null);
  const [hasBlackHoleTrial, setHasBlackHoleTrial] = useState<boolean>(() => !isBlackHoleTrialUsed());
  const swallowedRef = useRef<number>(0);

  // A sandbox opened from someone's link must not overwrite the player's own saved one
  const isSandboxBorrowedRef = useRef<boolean>(false);

  /** Replaces the whole universe; earlier history belongs to a different one, so it is dropped. */
  const loadBodies = (next: CelestialBodyData[]) => {
    rewindBuffer.clear();
    setBodies(next);
  };

  // Bumped by every save and clear, so a slow save cannot bring back an older state
  const sandboxVersionRef = useRef<number>(0);
  const sandboxSaveRef = useRef<Promise<void>>(Promise.resolve());

  const clearSavedSandbox = () => {
    sandboxVersionRef.current++;
    saveSandboxToken(null);
  };

  const writeSandbox = useCallback(async () => {
    if (modeRef.current !== 'sandbox' || isSandboxBorrowedRef.current) return;
    const current = bodiesRef.current.filter((b) => !b.isDestroyed);
    const version = ++sandboxVersionRef.current;
    if (current.length === 0) {
      saveSandboxToken(null);
      return;
    }
    const token = await encodeUniverseState({
      v: 1,
      mode: 'sandbox',
      bodies: current,
      selectedBodyId: null,
      timeScale: 1,
      showTrajectories: true,
      showSpacetimeGrid: true,
      showVelocityVectors: false,
    });
    if (version === sandboxVersionRef.current) saveSandboxToken(token);
  }, []);

  const saveSandbox = useCallback(() => {
    sandboxSaveRef.current = writeSandbox();
    return sandboxSaveRef.current;
  }, [writeSandbox]);

  useEffect(() => {
    if (mode !== 'sandbox') return;
    const timer = window.setInterval(() => void saveSandbox(), 3000);
    const onHide = () => {
      if (document.visibilityState === 'hidden') void saveSandbox();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [mode, saveSandbox]);

  const restoreSandbox = async () => {
    await sandboxSaveRef.current;
    const token = loadSandboxToken();
    const saved = token ? await decodeUniverseState(token) : null;
    if (!saved || saved.bodies.length === 0) return;
    if (modeRef.current !== 'sandbox' || bodiesRef.current.length > 0) return;
    loadBodies(saved.bodies);
    triggerEventToast(t('🌌 Your saved sandbox is back'));
  };

  const triggerEventToast = (msg: string) => {
    setEventToast(msg);
  };

  useEffect(() => {
    if (!eventToast) return;
    const t = setTimeout(() => setEventToast(null), 4200);
    return () => clearTimeout(t);
  }, [eventToast]);

  // Initialize Standard 3D Solar System with Golden-Angle Orbital Distribution
  const initSolarSystem = () => {
    loadBodies(createSolarSystem(engine));
    setSelectedBodyId(window.innerWidth >= 1024 ? 'earth' : null);
  };

  const shouldRestoreSandboxRef = useRef<boolean>(false);
  useEffect(() => {
    if (mode !== 'sandbox' || !shouldRestoreSandboxRef.current) return;
    shouldRestoreSandboxRef.current = false;
    void restoreSandbox();
  });

  const applySharedUniverse = (shared: SharedUniverseState) => {
    isSandboxBorrowedRef.current = shared.mode === 'sandbox';
    setMode(shared.mode);
    loadBodies(shared.bodies);
    setSelectedBodyId(shared.selectedBodyId);
    setTimeScale(shared.timeScale);
    setShowTrajectories(shared.showTrajectories);
    setShowSpacetimeGrid(shared.showSpacetimeGrid);
    setShowVelocityVectors(shared.showVelocityVectors);
    if (shared.missionIndex !== undefined && REAL_MISSIONS[shared.missionIndex]) {
      setMissionIndex(shared.missionIndex);
    }
    if (shared.puzzleIndex !== undefined && PUZZLE_MISSIONS[shared.puzzleIndex]) {
      setPuzzleIndex(shared.puzzleIndex);
    }
    if (shared.labIndex !== undefined && GUIDED_LABS[shared.labIndex]) {
      setLabIndex(shared.labIndex);
    }
    if (shared.showHabitableZone !== undefined) {
      setShowHabitableZone(shared.showHabitableZone);
    }
    setDirectorCaption(shared.caption ?? '');
    setMissionElapsed(0);
    resetPuzzleRun();
    setIsPaused(false);
  };

  /** Opens a pasted link, code or shared message. Returns false if it holds no valid universe. */
  const handleOpenSharedText = async (text: string): Promise<boolean> => {
    const code = extractUniverseCode(text);
    const universe = code ? await decodeUniverseState(code) : null;
    if (!universe || universe.bodies.length === 0) return false;
    await saveSandbox();
    applySharedUniverse(universe);
    setIsShareOpen(false);
    triggerEventToast(t('🌌 Loaded shared universe!'));
    return true;
  };

  // Initialize on mount (load shared universe from ?u= if present, else Solar System)
  useEffect(() => {
    let cancelled = false;
    audio.init();

    (async () => {
      const shared = await readSharedUniverseFromLocation();
      if (cancelled) return;
      if (shared && shared.bodies.length > 0) {
        applySharedUniverse(shared);
        triggerEventToast(t('🌌 Loaded shared universe from link!'));
      } else {
        initSolarSystem();
        // Auto-launch first-time onboarding walkthrough after 600ms
        try {
          const alreadyDone = window.localStorage.getItem(ONBOARDING_STORAGE_KEY);
          if (!alreadyDone) {
            tourAutoTimerRef.current = window.setTimeout(() => {
              if (!cancelled && !isShareOpenRef.current && !isDirectorModeRef.current) {
                setIsDrawerOpen(false);
                setIsTourOpen(true);
              }
            }, 600);
          }
        } catch {
          // Ignore storage access errors
        }
      }
    })();

    return () => {
      cancelled = true;
      if (tourAutoTimerRef.current !== null) {
        window.clearTimeout(tourAutoTimerRef.current);
        tourAutoTimerRef.current = null;
      }
    };
  }, [audio]);

  // Global Keyboard Shortcuts (H = Director Mode, Space = Play/Pause)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (isShareOpen) return;

      if (e.key === 'h' || e.key === 'H') {
        if (isDirectorMode) {
          setIsDirectorMode(false);
        } else {
          requireAccess('director_mode', 'Director Mode & Video Capture', () => {
            setIsDirectorMode(true);
          });
        }
      } else if (e.code === 'Space') {
        e.preventDefault();
        setIsPaused((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isShareOpen, isDirectorMode, requireAccess]);

  // Android back button: close the topmost panel. Returning false sends the app to the background.
  useEffect(() => {
    const closeTopmost = (): boolean => {
      if (paywallRequest) {
        if (!isPurchaseBusy) closePaywall();
      } else if (isShareOpen) setIsShareOpen(false);
      else if (isJourneyOpen) setIsJourneyOpen(false);
      else if (trial && trial.phase !== 'running') handleCloseTrial();
      else if (isTourOpen) setIsTourOpen(false);
      else if (isDirectorMode) {
        if (isRecording) handleToggleRecording();
        setIsDirectorMode(false);
      } else if (isDrawerOpen) setIsDrawerOpen(false);
      else if (isMobile && selectedBodyId) setSelectedBodyId(null);
      else return false;
      return true;
    };
    window.cosmoforgeHandleBack = closeTopmost;
    return () => {
      delete window.cosmoforgeHandleBack;
    };
  });

  // Suppress banner ads cleanly while in Director Mode, Share Dialog, Onboarding Tour, Mobile Forge Drawer, or Paywall Modal
  useEffect(() => {
    setBannerSuppressed(
      isDirectorMode ||
        isShareOpen ||
        isTourOpen ||
        isDrawerOpen ||
        isJourneyOpen ||
        trial !== null ||
        Boolean(paywallRequest)
    );
  }, [isDirectorMode, isShareOpen, isTourOpen, isDrawerOpen, isJourneyOpen, trial, paywallRequest, setBannerSuppressed]);

  // Handle Mode Change
  const handleModeChange = (newMode: WorkbenchMode, withAd = true) => {
    if (newMode !== mode && withAd) {
      void maybeShowInterstitial(`mode_switch:${newMode}`);
    }
    void saveSandbox();
    isSandboxBorrowedRef.current = false;
    setMode(newMode);
    setSelectedBodyId(null);
    setIsDrawerOpen(false);
    setIsSlingshotActive(false);

    const desktopView = window.innerWidth >= 1024;
    isGridAutoRef.current = false;
    setShowSpacetimeGrid(newMode !== 'solar_system');
    setShowHabitableZone(false);

    if (newMode === 'solar_system') {
      initSolarSystem();
      setDirectorCaption('');
      setIsPaused(false);
      setTimeScale(1.0);
    } else if (newMode === 'sandbox') {
      loadBodies([]);
      setDirectorCaption('');
      setIsSlingshotActive(true);
      setIsPaused(false);
      setTimeScale(1.0);
      shouldRestoreSandboxRef.current = true;
    } else if (newMode === 'labs') {
      const lab = GUIDED_LABS[0];
      const labBodies = lab.setup();
      setLabIndex(0);
      loadBodies(labBodies);
      setSelectedBodyId(desktopView ? (labBodies[1]?.id ?? null) : null);
      setShowHabitableZone(true);
      setDirectorCaption('');
      setIsPaused(false);
      setTimeScale(1.0);
    } else if (newMode === 'missions') {
      const mission = REAL_MISSIONS[0];
      const missionBodies = mission.setup();
      setMissionIndex(0);
      setMissionElapsed(0);
      loadBodies(missionBodies);
      setSelectedBodyId(desktopView ? (missionBodies[2]?.id ?? null) : null);
      setDirectorCaption(mission.defaultCaption);
      setIsPaused(false);
      setTimeScale(mission.recommendedTimeScale);
    } else if (newMode === 'puzzles') {
      setDirectorCaption('');
      setIsPaused(false);
      setTimeScale(1.0);
      // Newcomers start with puzzle 1; everyone else gets today's challenge until it is done
      if (puzzleStars[PUZZLE_MISSIONS[0].id] && dailyRecord.last !== toDateKey(new Date())) {
        openDaily();
      } else {
        setPuzzleIndex(0);
        resetPuzzleRun();
        loadBodies(PUZZLE_MISSIONS[0].setup());
      }
    }
  };

  /** Shows (or restarts) the challenge of the current day. */
  const openDaily = () => {
    const today = toDateKey(new Date());
    const challenge = today === dailyChallenge.dateKey ? dailyChallenge : createDailyChallenge(today);
    setDailyChallenge(challenge);
    setPuzzleIndex(DAILY_PUZZLE_INDEX);
    resetPuzzleRun();
    loadBodies(challenge.setup());
    setSelectedBodyId(null);
    setSelectedPreset(challenge.launchType);
    setIsSlingshotActive(true);
    setShowHabitableZone(challenge.showHabitableZone);
    setIsPaused(false);
  };

  const handleStartTrial = () => {
    markBlackHoleTrialUsed();
    setHasBlackHoleTrial(false);
    handleModeChange('solar_system', false);
    // This path meets most of the planets and the Sun within the minute, and stays in view
    const angle = TRIAL_ARRIVAL_ANGLE;
    const heading = angle + Math.PI + 0.15;
    loadBodies([
      ...createSolarSystem(engine),
      {
        id: 'trial_black_hole',
        name: 'Black Hole',
        type: 'black_hole',
        mass: 50000,
        radius: 11,
        position: { x: Math.cos(angle) * 340, y: Math.sin(angle) * 340 },
        velocity: { x: Math.cos(heading) * 6, y: Math.sin(heading) * 6 },
        color: '#8b5cf6',
        trail: [],
        temperature: 10,
        coreFuel: 0,
        spinAngle: 0,
        spinSpeed: 0.45,
        isDestroyed: false,
      },
    ]);
    setSelectedBodyId(null);
    swallowedRef.current = 0;
    startTrial('body:black_hole');
    setTrial({ phase: 'running', left: TRIAL_SECONDS });
    track('black_hole');
  };

  const finishTrial = () => {
    const staysUnlocked = endTrial();
    if (staysUnlocked) {
      setTrial(null);
      return;
    }
    if (selectedPreset === 'black_hole') {
      setSelectedPreset('terrestrial');
      setIsSlingshotActive(false);
    }
    if (mode === 'solar_system' && !isDirectorMode) {
      setTrial({ phase: 'ended', swallowed: swallowedRef.current });
    } else {
      setTrial(null);
      triggerEventToast(t('Your free minute is over'));
    }
  };

  const handleCloseTrial = () => {
    if (trial?.phase === 'ended') {
      initSolarSystem();
      canvasHandleRef.current?.applyCameraPreset('cinema');
    }
    setTrial(null);
  };

  // The countdown waits while the app is hidden or paused, or another dialog is open
  const isTrialRunning = trial?.phase === 'running';
  const trialTickRef = useRef<() => void>(() => {});
  trialTickRef.current = () => {
    if (trial?.phase !== 'running' || document.hidden || isPaused) return;
    if (paywallRequest || isShareOpen || isJourneyOpen) return;
    if (trial.left <= 1) finishTrial();
    else setTrial({ phase: 'running', left: trial.left - 1 });
  };
  useEffect(() => {
    if (!isTrialRunning) return;
    canvasHandleRef.current?.watchArrivalFrom(TRIAL_ARRIVAL_ANGLE);
    const timer = window.setInterval(() => trialTickRef.current(), 1000);
    return () => window.clearInterval(timer);
  }, [isTrialRunning]);

  // In the Solar System the grid comes and goes with the gravity view, unless the player set it
  const handleGravityView = useCallback((active: boolean) => {
    if (modeRef.current !== 'solar_system') return;
    if (active) {
      setShowSpacetimeGrid((shown) => {
        if (!shown) isGridAutoRef.current = true;
        return true;
      });
    } else if (isGridAutoRef.current) {
      isGridAutoRef.current = false;
      setShowSpacetimeGrid(false);
    }
  }, []);

  // Slingshot Launch Handler (stabilized with useCallback for React.memo(SpacetimeCanvas))
  const handleSlingshotLaunch = useCallback((pos: Vector2D, vel: Vector2D) => {
    let mass = 1.0;
    let radius = 1.2;
    let color = '#38bdf8';
    let temp = 288;
    let fuel = 0;

    switch (selectedPreset) {
      case 'asteroid':
        mass = 0.001;
        radius = 0.5;
        color = '#94a3b8';
        temp = 180;
        break;
      case 'moon':
        mass = 0.012;
        radius = 0.65;
        color = '#cbd5e1';
        temp = 220;
        break;
      case 'comet':
        mass = 0.001;
        radius = 0.4;
        color = '#a5f3fc';
        temp = 120;
        break;
      case 'dwarf_planet':
        mass = 0.0022;
        radius = 0.55;
        color = '#d6b08c';
        temp = 45;
        break;
      case 'spacecraft':
        mass = 0.0005;
        radius = 0.6;
        color = '#fbbf24';
        temp = 295;
        fuel = 1.0;
        break;
      case 'terrestrial':
        mass = 1.0;
        radius = 1.45;
        color = '#38bdf8';
        temp = 288;
        break;
      case 'gas_giant':
        mass = 318.0;
        radius = 3.8;
        color = '#fb923c';
        temp = 160;
        break;
      case 'star':
        mass = 1000.0;
        radius = 6.5;
        color = '#f59e0b';
        temp = 5778;
        fuel = 1.0;
        break;
      case 'red_dwarf':
        mass = 300.0;
        radius = 3.4;
        color = '#f8572f';
        temp = 3200;
        fuel = 1.0;
        break;
      case 'white_dwarf':
        mass = 600.0;
        radius = 1.3;
        color = '#dbeafe';
        temp = 12000;
        break;
      case 'hypergiant':
        mass = 25000.0;
        radius = 10.0;
        color = '#3b82f6';
        temp = 28000;
        fuel = 1.0;
        break;
      case 'pulsar':
        mass = 1800.0;
        radius = 1.5;
        color = '#00f0ff';
        temp = 1e6;
        break;
      case 'black_hole':
        mass = 50000.0;
        radius = 3.5;
        color = '#8b5cf6';
        temp = 10;
        break;
    }

    const id = `body_${Date.now()}`;
    const labelPrefix = selectedPreset.replace('_', ' ').toUpperCase();
    let launchedName = labelPrefix;
    setBodies((prev) => {
      launchedName = `${labelPrefix}-${prev.length + 1}`;
      const newBody: CelestialBodyData = {
        id,
        name: launchedName,
        type: selectedPreset,
        mass,
        radius,
        position: { x: pos.x, y: pos.y },
        velocity: { x: vel.x, y: vel.y },
        color,
        trail: [],
        temperature: temp,
        coreFuel: fuel,
        spinAngle: 0,
        spinSpeed: selectedPreset === 'pulsar' ? 12.0 : 0.45,
        isDestroyed: false,
        rings:
          selectedPreset === 'gas_giant'
            ? {
                innerRadius: radius * 1.4,
                outerRadius: radius * 2.5,
                color: '#fde047',
              }
            : undefined,
      };
      return [...prev, newBody];
    });
    if (!isMobile || mode !== 'puzzles') {
      setSelectedBodyId(id);
    }
    audio.playLaunchBurst();
    triggerEventToast(t('🚀 Launched {name}!', { name: bodyName(launchedName) }));
    track('launch');
    if (selectedPreset === 'black_hole') track('black_hole');
  }, [selectedPreset, isMobile, mode, audio, triggerEventToast, track]);

  // Interactive Orbital Thrusters (Absolute or Relative-to-Target Δv Burns)
  const handleAdjustVelocity = useCallback(
    (bodyId: string, factor: number, relativeToBodyId?: string) => {
      setBodies((prev) => {
        const refBody = relativeToBodyId
          ? prev.find((b) => b.id === relativeToBodyId && !b.isDestroyed)
          : undefined;
        return prev.map((b) => {
          if (b.id !== bodyId) return b;
          if (refBody) {
            return {
              ...b,
              velocity: {
                x: refBody.velocity.x + (b.velocity.x - refBody.velocity.x) * factor,
                y: refBody.velocity.y + (b.velocity.y - refBody.velocity.y) * factor,
              },
            };
          }
          return {
            ...b,
            velocity: {
              x: b.velocity.x * factor,
              y: b.velocity.y * factor,
            },
          };
        });
      });
      audio.playLaunchBurst();
      triggerEventToast(
        factor < 1
          ? t('🔥 Retrograde Δv Burn executed on spacecraft!')
          : t('🔥 Prograde Δv Burn executed on spacecraft!')
      );
    },
    [audio]
  );

  // Vector Δv Thruster Burn (Prograde, Retrograde, Radial Out, Radial In)
  const handleDeltaVBurn = useCallback(
    (bodyId: string, direction: DeltaVDirection, dvMag: number) => {
      setBodies((prev) => {
        const active = prev.filter((b) => !b.isDestroyed && b.id !== bodyId);
        const refBody = active.reduce<CelestialBodyData | undefined>(
          (best, b) => (!best || b.mass > best.mass ? b : best),
          undefined
        );
        return prev.map((b) => {
          if (b.id !== bodyId) return b;
          const cloned = structuredClone(b);
          engine.applyDeltaVBurn(cloned, direction, dvMag, refBody);
          return cloned;
        });
      });
      audio.playLaunchBurst();
      triggerEventToast(
        t('🔥 {name}: {direction}', {
          name: bodyName(bodiesRef.current.find((b) => b.id === bodyId)?.name ?? ''),
          direction: t(BURN_NAMES[direction]),
        })
      );
    },
    [audio, engine]
  );

  // Instant Tangential Circularization Burn (e -> 0)
  const handleCircularize = useCallback(
    (bodyId: string) => {
      const curBodies = bodiesRef.current;
      const targetNow = curBodies.find((b) => b.id === bodyId && !b.isDestroyed);
      const attractorNow = curBodies
        .filter((b) => !b.isDestroyed && b.id !== bodyId)
        .reduce<CelestialBodyData | undefined>(
          (best, b) => (!best || b.mass > best.mass ? b : best),
          undefined
        );
      if (!targetNow || !attractorNow) return;

      const rxNow = targetNow.position.x - attractorNow.position.x;
      const ryNow = targetNow.position.y - attractorNow.position.y;
      const rNow = Math.hypot(rxNow, ryNow);
      if (rNow < 1e-4) return;

      const rvxNow = targetNow.velocity.x - attractorNow.velocity.x;
      const rvyNow = targetNow.velocity.y - attractorNow.velocity.y;
      const signNow = rxNow * rvyNow - ryNow * rvxNow >= 0 ? 1 : -1;
      const vCircNow = Math.sqrt((engine.G * (attractorNow.mass + targetNow.mass)) / rNow);
      const newVxNow = attractorNow.velocity.x + ((-signNow * ryNow) / rNow) * vCircNow;
      const newVyNow = attractorNow.velocity.y + ((signNow * rxNow) / rNow) * vCircNow;
      const spentDv = Math.hypot(newVxNow - targetNow.velocity.x, newVyNow - targetNow.velocity.y);

      setBodies((prev) =>
        prev.map((b) =>
          b.id === bodyId
            ? {
                ...b,
                velocity: { x: newVxNow, y: newVyNow },
                deltaVUsed: (b.deltaVUsed ?? 0) + spentDv,
              }
            : b
        )
      );
      audio.playLaunchBurst();
      triggerEventToast(t('🎯 The orbit is round now'));
    },
    [audio, engine]
  );

  // Spawn an Orbiting Moon around the Selected Body
  const handleSpawnMoon = (parent: CelestialBodyData) => {
    const moonId = `moon_${Date.now()}`;
    const newMoon = engine.createStableMoon(parent, bodiesRef.current, {
      id: moonId,
      name: `${parent.name} Moon`,
      color: '#e2e8f0',
    });
    if (!newMoon) {
      triggerEventToast(t('🌙 No room for a stable moon orbit around {name}', { name: bodyName(parent.name) }));
      return;
    }
    setBodies((prev) => [...prev, newMoon]);
    setSelectedBodyId(moonId);
    audio.playLaunchBurst();
    track('moon');
    triggerEventToast(t('🌙 Added a moon in orbit around {name}!', { name: bodyName(parent.name) }));
  };

  // Trigger Manual Cataclysmic Supernova / Shatter Event
  const handleTriggerSupernova = (target: CelestialBodyData) => {
    audio.playSupernovaBoom();
    const expId = `exp_${Date.now()}_${Math.random()}`;
    setExplosions((prev) => [
      ...prev.slice(-8),
      {
        id: expId,
        x: target.position.x,
        y: target.position.y,
        color: target.color,
        radius: target.radius * 2.5,
        type: 'supernova',
      },
    ]);

    if (target.type === 'star' || target.type === 'hypergiant') {
      // Collapse star into a spinning Pulsar remnant!
      setBodies((prev) =>
        prev.map((b) =>
          b.id === target.id
            ? {
                ...b,
                name: `${b.name} Pulsar Remnant`,
                type: 'pulsar',
                radius: 1.6,
                color: '#00f0ff',
                temperature: 1e6,
                spinSpeed: 14.0,
              }
            : b
        )
      );
      track('supernova');
      triggerEventToast(t('💥 SUPERNOVA! {name} collapsed into a Relativistic Pulsar!', { name: bodyName(target.name) }));
    } else {
      setBodies((prev) =>
        prev.map((b) => (b.id === target.id ? { ...b, isDestroyed: true } : b))
      );
      setSelectedBodyId(null);
      triggerEventToast(t('💥 {name} blew up!', { name: bodyName(target.name) }));
    }
  };

  // Fixed Physics & Audio Tick (60 FPS physics, throttled ~8Hz React UI sync for butter-smooth mobile)
  useEffect(() => {
    let animId: number;
    let lastTime = performance.now();
    let lastUiSyncTime = 0;
    let frameCounter = 0;

    const tick = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000.0, 0.05);
      lastTime = now;

      const currentBodies = bodiesRef.current;
      const curTimeScale = timeScaleRef.current;

      if (!isPausedRef.current && currentBodies.length > 0) {
        if (curTimeScale < 0) {
          // Reverse Time Rewind
          const past = rewindBuffer.rewind(currentBodies, dt);
          puzzleElapsedRef.current = 0;
          if (past) {
            bodiesRef.current = past;
            if (now - lastUiSyncTime >= 100) {
              lastUiSyncTime = now;
              setBodies(past);
            }
          } else {
            setBodies(currentBodies);
            setTimeScale(1);
            setIsPaused(true);
            triggerEventToast(t('⏪ That is as far back as the rewind goes'));
          }
        } else {
          frameCounter++;
          rewindBuffer.record(currentBodies, dt);

          // Advance Physics Integration & Radiative Thermodynamics
          const effectiveDt = dt * curTimeScale;
          const prevCount = currentBodies.length;
          engine.stepVelocityVerlet(currentBodies, effectiveDt);
          engine.updatePlanetaryTemperatures(currentBodies);
          engine.coolImpacts(currentBodies, effectiveDt);

          let structureChanged = false;

          // Evaluate Collisions & Mergers -> Trigger 3D Particle Shockwave!
          engine.resolveCollisions(currentBodies, (primary, secondary, impact) => {
            structureChanged = true;
            audio.playSupernovaBoom(0.3 + 0.7 * impact.heat);
            setExplosions((prev) => [
              ...prev.slice(-6),
              {
                id: `col_${Date.now()}_${Math.random()}`,
                x: primary.position.x,
                y: primary.position.y,
                color: secondary.color,
                radius: primary.radius + secondary.radius,
                type: 'collision',
                impact: { ...impact, primary, secondary },
              },
            ]);
            track('crash');
            if (primary.type === 'black_hole') swallowedRef.current++;
            triggerEventToast(
              primary.type === 'black_hole'
                ? t('🕳️ The black hole swallowed {name}!', { name: bodyName(secondary.name) })
                : t('💥 {small} crashed into {big}!', {
                    small: bodyName(secondary.name),
                    big: bodyName(primary.name),
                  })
            );
          });

          // Evaluate Roche Limit Tidal Disruptions -> Trigger 3D Ring Formation!
          engine.evaluateRocheDisruptions(currentBodies, (primary, moon) => {
            structureChanged = true;
            audio.playSupernovaBoom();
            setExplosions((prev) => [
              ...prev.slice(-6),
              {
                id: `roche_${Date.now()}_${Math.random()}`,
                x: primary.position.x,
                y: primary.position.y,
                color: moon.color,
                radius: primary.radius * 2.0,
                type: 'roche',
              },
            ]);
            track('rings');
            triggerEventToast(
              t('🪐 Roche Limit Crossed! {moon} shattered into 3D Rings around {planet}!', {
                moon: bodyName(moon.name),
                planet: bodyName(primary.name),
              })
            );
          });

          if (currentBodies.length !== prevCount) {
            structureChanged = true;
          }

          // Update Spacetime Hum every 4th frame
          if (frameCounter % 4 === 0) {
            const centerWarp = engine.calculateSpacetimeCurvature(0, 0, currentBodies);
            audio.updateSpacetimeHum(centerWarp);
          }

          // Advance Elapsed Clock for Missions / Puzzles
          const shouldSyncUi = structureChanged || now - lastUiSyncTime >= 125;
          if (modeRef.current === 'puzzles') {
            const isDaily = puzzleIndexRef.current === DAILY_PUZZLE_INDEX;
            const puzzle = isDaily ? dailyChallengeRef.current : PUZZLE_MISSIONS[puzzleIndexRef.current];
            // Hold-type puzzles only accumulate time while the objective is actually being met
            const isHolding = puzzle.isHolding?.(currentBodies) ?? true;
            const nextElapsed = isHolding ? puzzleElapsedRef.current + effectiveDt : 0;
            puzzleElapsedRef.current = nextElapsed;
            if (shouldSyncUi && !puzzleWonRef.current) {
              const result = puzzle.evaluate(currentBodies, nextElapsed);
              puzzleWonRef.current = result.status === 'victory';
              if (puzzleWonRef.current) {
                if (isDaily) setDailyRecord(completeDaily(dailyChallengeRef.current.dateKey, result.stars));
                else setPuzzleStars(savePuzzleStars(puzzle.id, result.stars));
                checkBadges();
              }
              setPuzzleElapsed(nextElapsed);
              setPuzzleResult(result);
            }
          } else if (modeRef.current === 'missions' && shouldSyncUi) {
            setMissionElapsed((prev) => prev + effectiveDt);
          }

          // Throttle React state sync to ~8Hz (Three.js reads bodiesRef at full 60FPS!)
          if (shouldSyncUi) {
            lastUiSyncTime = now;
            setBodies([...currentBodies]);
          }
        }
      }

      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animId);
  }, [engine, audio, track, checkBadges]);

  // Cleanup MediaRecorder on unmount
  useEffect(() => {
    return () => {
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      if (recorderRef.current) {
        try {
          recorderRef.current.mediaRecorder.stop();
        } catch {
          // ignore
        }
        recorderRef.current.stopStream();
      }
    };
  }, []);

  // Selected Body & Attractor Data
  const activeBodies = useMemo(() => bodies.filter((b) => !b.isDestroyed), [bodies]);
  const selectedBody = activeBodies.find((b) => b.id === selectedBodyId) || null;
  const dominantAttractor = activeBodies[0] || null;

  const conic =
    selectedBody && dominantAttractor && selectedBody.id !== dominantAttractor.id
      ? engine.calculateOsculatingElements(selectedBody, dominantAttractor)
      : null;

  const habitability = useMemo(
    () => (selectedBody ? engine.assessHabitability(selectedBody, bodies) : null),
    [selectedBody, bodies, engine]
  );

  const currentRealMission = REAL_MISSIONS[missionIndex] || REAL_MISSIONS[0];
  const missionEval = useMemo(
    () => (mode === 'missions' ? currentRealMission.evaluate(bodies, missionElapsed) : null),
    [mode, currentRealMission, bodies, missionElapsed]
  );

  const systemStats = useMemo(() => {
    const totalMassNum = activeBodies.reduce((sum, b) => sum + b.mass, 0);
    const dominant = activeBodies.reduce<CelestialBodyData | null>(
      (best, b) => (!best || b.mass > best.mass ? b : best),
      null
    );
    const title =
      directorCaption.trim() ||
      (mode === 'missions'
        ? currentRealMission.title
        : mode === 'labs'
        ? t(GUIDED_LABS[labIndex]?.title ?? 'Labs')
        : mode === 'puzzles'
        ? t(puzzleIndex === DAILY_PUZZLE_INDEX ? dailyChallenge.title : (PUZZLE_MISSIONS[puzzleIndex]?.title ?? 'Puzzles'))
        : mode === 'solar_system'
        ? t('Solar System Simulation')
        : t('Custom Gravity Sandbox'));
    return {
      title,
      bodyCount: activeBodies.length,
      totalMass: `${totalMassNum.toLocaleString(undefined, { maximumFractionDigits: 1 })} M⊕`,
      dominantName: dominant ? bodyName(dominant.name) : '—',
    };
  }, [activeBodies, directorCaption, mode, currentRealMission, puzzleIndex, dailyChallenge, labIndex, language]);

  const saveWithToast = async (blob: Blob, filename: string, savedMessage: string) => {
    try {
      // 'shared' means the share sheet is already open, which speaks for itself
      if ((await saveFile(blob, filename)) === 'saved') triggerEventToast(savedMessage);
    } catch (err) {
      console.warn('[Media] save failed:', err);
      triggerEventToast(t('⚠️ Could not save the file. Please check your free storage.'));
    }
  };

  // Share Universe & Snapshot Card Handler
  const handleOpenShare = async () => {
    const telemetrySummary = `${systemStats.title} • ${t('{count} Bodies', { count: systemStats.bodyCount })} • ${systemStats.totalMass}`;
    const snap = canvasHandleRef.current?.captureCompositeDataUrl({
      includeHud: !directorHideLabels,
      caption: directorCaption,
      telemetrySummary,
      showWatermark: true,
    });
    setSnapshotDataUrl(snap || null);

    const result = await buildShareableUniverse(
      {
        v: 1,
        mode,
        bodies,
        selectedBodyId,
        timeScale,
        showTrajectories,
        showSpacetimeGrid,
        showVelocityVectors,
        missionIndex: mode === 'missions' ? missionIndex : undefined,
        puzzleIndex: mode === 'puzzles' && puzzleIndex !== DAILY_PUZZLE_INDEX ? puzzleIndex : undefined,
        labIndex: mode === 'labs' ? labIndex : undefined,
        showHabitableZone,
        caption: directorCaption.trim() || undefined,
      },
      isNativeAndroid()
    );
    setShared(result);
    setIsShareOpen(true);
  };

  // Director Mode Instant PNG Snapshot
  const handleDirectorSnapPng = () => {
    const dataUrl = canvasHandleRef.current?.captureCompositeDataUrl({
      includeHud: !directorHideLabels,
      caption: directorCaption,
      showWatermark: true,
    });
    if (dataUrl) {
      void saveWithToast(
        dataUrlToBlob(dataUrl),
        `cosmoforge-${Date.now()}.png`,
        t('📸 High-Res 3D Cosmic Snapshot saved!')
      );
    }
  };

  // Director Mode WebM Video Recorder
  const handleToggleRecording = () => {
    if (isRecording && recorderRef.current) {
      try {
        recorderRef.current.mediaRecorder.stop();
      } catch {
        // ignore
      }
      if (recordTimerRef.current) {
        window.clearInterval(recordTimerRef.current);
        recordTimerRef.current = null;
      }
      setIsRecording(false);
      return;
    }

    if (typeof MediaRecorder === 'undefined') {
      triggerEventToast(t('⚠️ Video recording is not supported in this browser.'));
      return;
    }

    const capture = canvasHandleRef.current?.startCompositeRecording(30, {
      includeHud: !directorHideLabels,
      caption: directorCaption,
      showWatermark: true,
    });
    if (!capture) {
      triggerEventToast(t('⚠️ Unable to initialize 3D video capture stream.'));
      return;
    }

    const mimeCandidates = [
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
    ];
    const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m));
    const chunks: BlobPart[] = [];

    const mediaRecorder = mimeType
      ? new MediaRecorder(capture.stream, { mimeType, videoBitsPerSecond: 6_000_000 })
      : new MediaRecorder(capture.stream);

    mediaRecorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };
    mediaRecorder.onstop = () => {
      capture.stop();
      const blob = new Blob(chunks, { type: mimeType || 'video/webm' });
      void saveWithToast(blob, `cosmoforge-clip-${Date.now()}.webm`, t('🎬 WebM Video Clip saved!'));
    };

    recorderRef.current = { mediaRecorder, stopStream: capture.stop };
    setRecordingSeconds(0);
    setIsRecording(true);
    mediaRecorder.start(250);
    recordTimerRef.current = window.setInterval(() => {
      setRecordingSeconds((s) => s + 1);
    }, 1000);
  };

  return (
    <div className="relative w-[100dvw] h-[100dvh] overflow-hidden bg-[#02040a]">
      {/* 1. True 3D Three.js WebGL Simulation Viewport + Tactical HUD */}
      <SpacetimeCanvas
        ref={canvasHandleRef}
        bodies={bodies}
        selectedBodyId={selectedBodyId}
        onSelectBody={setSelectedBodyId}
        engine={engine}
        showTrajectories={showTrajectories}
        showSpacetimeGrid={showSpacetimeGrid}
        showVelocityVectors={showVelocityVectors}
        isSlingshotActive={isSlingshotActive && !isDirectorMode}
        onSlingshotLaunch={handleSlingshotLaunch}
        explosions={explosions}
        autoOrbit={isDirectorMode && autoOrbit}
        hideBottomDock={isDirectorMode || (isMobile && Boolean(selectedBody))}
        hideHudLabels={isDirectorMode && directorHideLabels}
        showHabitableZone={showHabitableZone}
        showRocheOverlay={mode === 'labs' && labIndex === 2}
        isSolarSystem={mode === 'solar_system'}
        onGravityView={handleGravityView}
        isLowerHalfCovered={isMobile && !isDirectorMode && Boolean(selectedBody)}
      />

      {/* Live Cosmic Event Toast Notification */}
      {eventToast && !isDirectorMode && !isTourOpen && (
        <div
          className={`absolute ${isTrialRunning ? 'top-[10.25rem] lg:top-[7.5rem]' : 'top-[8.75rem] lg:top-20'} left-3 right-3 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-auto max-w-sm mx-auto z-40 pointer-events-none flex items-center justify-center gap-2 px-3.5 py-2 rounded-2xl bg-slate-950/95 border border-amber-500/60 text-amber-200 text-xs font-semibold shadow-[0_0_30px_rgba(245,158,11,0.35)]`}
        >
          <Sparkles className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
          <span className="truncate">{eventToast}</span>
        </div>
      )}

      {/* 2. Standard Workbench Chrome (Hidden cleanly in Director Mode) */}
      {!isDirectorMode && (
        <>
          <TopHeader
            mode={mode}
            onModeChange={handleModeChange}
            isPaused={isPaused}
            onTogglePause={() => setIsPaused((prev) => !prev)}
            timeScale={timeScale}
            onTimeScaleChange={setTimeScale}
            showTrajectories={showTrajectories}
            onToggleTrajectories={() => setShowTrajectories((prev) => !prev)}
            showSpacetimeGrid={showSpacetimeGrid}
            onToggleSpacetimeGrid={() => {
              isGridAutoRef.current = false;
              setShowSpacetimeGrid((prev) => !prev);
            }}
            showVelocityVectors={showVelocityVectors}
            onToggleVelocityVectors={() => setShowVelocityVectors((prev) => !prev)}
            showHabitableZone={showHabitableZone}
            onToggleHabitableZone={() => setShowHabitableZone((prev) => !prev)}
            isMuted={isMuted}
            onToggleMute={() => {
              setIsMuted((prev) => {
                const next = !prev;
                audio.setMuted(next);
                return next;
              });
            }}
            onResetToBarycenter={() => {
              setSelectedBodyId(dominantAttractor?.id ?? null);
              canvasHandleRef.current?.applyCameraPreset('cinema');
            }}
            isDirectorMode={isDirectorMode}
            onToggleDirectorMode={() => {
              requireAccess('director_mode', 'Director Mode & Video Capture', () => {
                setIsDrawerOpen(false);
                setIsDirectorMode(true);
              });
            }}
            onOpenShare={handleOpenShare}
            onStartTour={() => {
              setIsDrawerOpen(false);
              setIsTourOpen(true);
            }}
            isDrawerOpen={isDrawerOpen}
            onToggleDrawer={() => setIsDrawerOpen((prev) => !prev)}
            onOpenJourney={() => {
              setIsDrawerOpen(false);
              setIsJourneyOpen(true);
            }}
            journeyHasNews={dailyRecord.last !== dailyChallenge.dateKey}
          />

          <CelestialDrawer
            selectedPreset={selectedPreset}
            hasBlackHoleTrial={hasBlackHoleTrial}
            onSelectPreset={(type) => {
              if (type === 'black_hole' && hasBlackHoleTrial && !isUnlocked('body:black_hole')) {
                setIsDrawerOpen(false);
                setTrial({ phase: 'offer' });
                return;
              }
              requireAccess(`body:${type}`, BODY_TYPE_NAMES[type], () => {
                setSelectedPreset(type);
                setIsSlingshotActive(true);
              });
            }}
            isSlingshotActive={isSlingshotActive}
            onToggleSlingshot={() => setIsSlingshotActive((prev) => !prev)}
            onClearUniverse={() => {
              loadBodies([]);
              isSandboxBorrowedRef.current = false;
              if (mode === 'sandbox') clearSavedSandbox();
              resetPuzzleRun();
            }}
            isOpen={isDrawerOpen}
            onClose={() => setIsDrawerOpen(false)}
          />

          <TelemetryInspector
            selectedBody={selectedBody}
            realFacts={mode === 'solar_system' && selectedBody ? realFactsFor(selectedBody) : null}
            dominantAttractor={dominantAttractor}
            conic={conic}
            habitability={habitability}
            gravitationalConstant={engine.G}
            onClose={() => setSelectedBodyId(null)}
            onDeltaVBurn={handleDeltaVBurn}
            onCircularize={handleCircularize}
            onSpawnMoon={handleSpawnMoon}
            onTriggerSupernova={handleTriggerSupernova}
          />

          {mode === 'labs' && (
            <GuidedLabsOverlay
              activeLabIndex={labIndex}
              onSelectLabIndex={(idx) => {
                const lab = GUIDED_LABS[idx];
                requireAccess(`lab:${idx}`, lab.title, () => {
                  const nextBodies = lab.setup();
                  setLabIndex(idx);
                  loadBodies(nextBodies);
                  setSelectedBodyId(!isMobile ? (nextBodies[1]?.id ?? null) : null);
                  setShowHabitableZone(idx !== 2);
                  setIsPaused(false);
                });
              }}
              bodies={bodies}
              engine={engine}
              onUpdateBodies={(updater) => setBodies(updater)}
              onResetLab={() => {
                const lab = GUIDED_LABS[labIndex];
                const nextBodies = lab.setup();
                loadBodies(nextBodies);
                setSelectedBodyId(!isMobile ? (nextBodies[1]?.id ?? null) : null);
                setIsPaused(false);
              }}
            />
          )}

          {mode === 'missions' && missionEval && (
            <RealMissionsOverlay
              activeMissionIndex={missionIndex}
              onSelectMissionIndex={(idx) => {
                const mission = REAL_MISSIONS[idx];
                requireAccess(`mission:${idx}`, mission.title, () => {
                  const nextBodies = mission.setup();
                  setMissionIndex(idx);
                  setMissionElapsed(0);
                  loadBodies(nextBodies);
                  setSelectedBodyId(!isMobile ? (nextBodies[2]?.id ?? null) : null);
                  setDirectorCaption(mission.defaultCaption);
                  setTimeScale(mission.recommendedTimeScale);
                  setIsPaused(false);
                });
              }}
              evaluation={missionEval}
              onExecuteBurn={handleAdjustVelocity}
              onFocusBody={(bodyId) => {
                setSelectedBodyId(bodyId);
              }}
              onResetMission={() => {
                const mission = REAL_MISSIONS[missionIndex];
                const nextBodies = mission.setup();
                setMissionElapsed(0);
                loadBodies(nextBodies);
                setSelectedBodyId(!isMobile ? (nextBodies[2]?.id ?? null) : null);
                setIsPaused(false);
              }}
            />
          )}

          {mode === 'puzzles' && (
            <PuzzleOverlay
              activeMissionIndex={puzzleIndex}
              onSelectMissionIndex={(idx) => {
                setPuzzleIndex(idx);
                setShowHabitableZone(false);
                resetPuzzleRun();
              }}
              onLoadMissionBodies={(newBodies) => {
                loadBodies(newBodies);
                resetPuzzleRun();
              }}
              evalResult={puzzleResult}
              onResetMission={() => {
                if (puzzleIndex === DAILY_PUZZLE_INDEX) {
                  openDaily();
                  return;
                }
                void maybeShowInterstitial('puzzle_reset');
                resetPuzzleRun();
                loadBodies(PUZZLE_MISSIONS[puzzleIndex].setup());
              }}
              bestStars={puzzleStars}
              daily={dailyChallenge}
              dailyRecord={dailyRecord}
              onSelectDaily={openDaily}
            />
          )}
        </>
      )}

      {/* 3. Director Mode Floating Cinematography Dock */}
      {isDirectorMode && (
        <DirectorDock
          isRecording={isRecording}
          recordingSeconds={recordingSeconds}
          autoOrbit={autoOrbit}
          onToggleAutoOrbit={() => setAutoOrbit((p) => !p)}
          hideHudLabels={directorHideLabels}
          onToggleHudLabels={() => setDirectorHideLabels((p) => !p)}
          isPaused={isPaused}
          onTogglePause={() => setIsPaused((p) => !p)}
          caption={directorCaption}
          onCaptionChange={setDirectorCaption}
          onSnapPng={handleDirectorSnapPng}
          onToggleRecording={handleToggleRecording}
          onExitDirector={() => {
            if (isRecording) handleToggleRecording();
            setIsDirectorMode(false);
          }}
        />
      )}

      {/* 4. Native Modal Share Dialog & Cosmic Snapshot Card */}
      <ShareDialog
        isOpen={isShareOpen}
        onClose={() => setIsShareOpen(false)}
        shareUrl={shared.url}
        shareCode={shared.code}
        onOpenShared={handleOpenSharedText}
        snapshotDataUrl={snapshotDataUrl}
        systemStats={systemStats}
        onDownloadSnapshot={() => {
          if (snapshotDataUrl) {
            void saveWithToast(
              dataUrlToBlob(snapshotDataUrl),
              `cosmoforge-card-${Date.now()}.png`,
              t('🖼️ Cosmic Snapshot Card saved!')
            );
          }
        }}
      />

      {/* 5. Game-Style First-Time Onboarding Walkthrough */}
      <OnboardingTour
        isOpen={isTourOpen && !isShareOpen && !isDirectorMode}
        onComplete={() => {
          setIsTourOpen(false);
          triggerEventToast(t("🚀 You're ready! Swipe to look around, or tap a planet."));
        }}
        onSkip={() => setIsTourOpen(false)}
      />

      {trial && !isDirectorMode && (
        <BlackHoleTrial
          state={trial}
          onStart={handleStartTrial}
          onClose={handleCloseTrial}
          onSeePro={() => {
            handleCloseTrial();
            requireAccess('body:black_hole', BODY_TYPE_NAMES.black_hole, () => {
              setSelectedPreset('black_hole');
              setIsSlingshotActive(true);
            });
          }}
        />
      )}

      {isJourneyOpen && (
        <JourneyDialog
          snapshot={{ journey, stars: puzzleStars, daily: dailyRecord }}
          challengeTitle={dailyChallenge.title}
          isTodayDone={dailyRecord.last === dailyChallenge.dateKey}
          onPlayToday={() => {
            setIsJourneyOpen(false);
            handleModeChange('puzzles', false);
            openDaily();
          }}
          onClose={() => setIsJourneyOpen(false)}
        />
      )}

      {newBadges.length > 0 && !isDirectorMode && (
        <div
          role="status"
          className="fixed left-1/2 -translate-x-1/2 bottom-36 z-50 pointer-events-none flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-slate-950 border border-amber-400/70 shadow-[0_0_30px_rgba(245,158,11,0.4)] whitespace-nowrap"
        >
          <span className="text-2xl" aria-hidden="true">
            {newBadges[0].badge.icon}
          </span>
          <span>
            <span className="block text-[11px] text-amber-200">
              {newBadges[0].rank ? t('New badge! Your rank is now {rank}', { rank: t(newBadges[0].rank) }) : t('New badge!')}
            </span>
            <span className="block text-sm font-bold text-slate-100">{t(newBadges[0].badge.title)}</span>
          </span>
        </div>
      )}

      {/* 6. Monetization Modals: Pro Paywall & Web-Only Ad Preview */}
      <PaywallModal />
      <SimulatedAdModal />
    </div>
  );
};
