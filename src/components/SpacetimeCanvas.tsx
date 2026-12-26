// ============================================================================
// CosmoForge Web: True 3D WebGL (Three.js) Spacetime & Orbital Renderer
// Features:
//  - Interactive 3D Orbit Camera (Yaw, Pitch, Zoom, Pan & Smooth Body Follow)
//  - Procedural 3D PBR Planet Textures, Bump Maps, Rotating Clouds & City Lights
//  - Real 3D Deformed Spacetime Gravity Funnel with Heatmap Vertex Coloring
//  - Volumetric Solar Corona, Relativistic Black Hole Disk & Pulsar Beams
//  - Collisions Sized by Impact Energy, with Molten Surfaces that Cool Over Time
//  - Razor-Sharp Projected 3D-to-2D Tactical HUD Overlay & Slingshot Raycaster
// ============================================================================

import React, { useRef, useEffect, useState, useCallback, forwardRef, useImperativeHandle } from 'react';
import * as THREE from 'three';
import { CelestialBodyData, ImpactDetails, Vector2D } from '../types';
import { GravityEngine, isShiningStar } from '../engine/GravityEngine';
import { bodyName, useT } from '../i18n';
import {
  getCoronaTexture,
  getGlowSpriteTexture,
  getLensHaloTexture,
  getMilkyWayTexture,
  getPlanetaryRingTexture,
  getPlanetTextures,
  starHue,
  StarHue,
} from '../engine/ProceduralPlanetTextures';
import { createImpactEffect, ImpactEffect } from '../engine/ImpactEffects';
import {
  applyPlanetShading,
  CometTails,
  createAccretionDiskMaterial,
  createAsteroidGeometry,
  createAtmosphereMaterial,
  createBeamMaterial,
  createCometTails,
  createHeatUniforms,
  createMilkyWay,
  createRadialRingGeometry,
  createRingMaterial,
  createStarfield,
  createStarMaterial,
  HeatUniforms,
} from '../engine/SpaceMaterials';
import {
  Camera,
  Compass,
  Eye,
  Focus,
  Hand,
  Layers,
  Maximize2,
  Move3d,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

export interface ExplosionEventData {
  id: string;
  x: number;
  y: number;
  color: string;
  radius: number;
  type: 'collision' | 'roche' | 'supernova';
  label?: string;
  /** Collisions only: what hit what, and how hard */
  impact?: ImpactDetails & { primary: CelestialBodyData; secondary: CelestialBodyData };
}

export interface CaptureCompositeOptions {
  includeHud?: boolean;
  caption?: string;
  telemetrySummary?: string;
  showWatermark?: boolean;
}

export interface SpacetimeCanvasHandle {
  captureCompositeDataUrl: (options?: CaptureCompositeOptions) => string | null;
  startCompositeRecording: (
    fps?: number,
    options?: CaptureCompositeOptions
  ) => { stream: MediaStream; stop: () => void } | null;
  applyCameraPreset: (preset: 'cinema' | 'funnel' | 'top' | 'closeup') => void;
  /** Looks across the center towards something coming in from `angle` (radians). */
  watchArrivalFrom: (angle: number) => void;
}

interface SpacetimeCanvasProps {
  bodies: CelestialBodyData[];
  selectedBodyId: string | null;
  onSelectBody: (id: string | null) => void;
  engine: GravityEngine;
  showTrajectories: boolean;
  showSpacetimeGrid: boolean;
  showVelocityVectors: boolean;
  isSlingshotActive: boolean;
  onSlingshotLaunch: (pos: Vector2D, vel: Vector2D) => void;
  explosions?: ExplosionEventData[];
  autoOrbit?: boolean;
  hideBottomDock?: boolean;
  hideHudLabels?: boolean;
  showHabitableZone?: boolean;
  showRocheOverlay?: boolean;
  /** Draws each planet's whole orbit and frames the camera on the full system */
  isSolarSystem?: boolean;
  /** The info panel covers the lower part of the screen, so centre the scene above it */
  isLowerHalfCovered?: boolean;
  /** Called when the gravity view is entered or left */
  onGravityView?: (active: boolean) => void;
}

/** Axial tilt in radians, matching the real planets where we know them. */
function getAxialTilt(b: CelestialBodyData): number {
  const id = b.id.toLowerCase();
  if (id.includes('mercury') || id.includes('venus')) return 0.03;
  if (id.includes('jupiter')) return 0.055;
  if (id === 'uranus') return 1.71;
  if (id === 'neptune') return 0.49;
  if (id.includes('mars')) return 0.44;
  if (id.includes('earth')) return 0.41;
  if (isShiningStar(b)) return 0.13;
  if (b.type === 'moon') return 0.1;
  return b.type === 'gas_giant' ? 0.466 : 0.35;
}

/** Air colour and how strongly it shows, or null for airless bodies. */
function getAtmosphere(b: CelestialBodyData): { color: THREE.Color; strength: number; shell: number } | null {
  const id = b.id.toLowerCase();
  if (id === 'uranus') return { color: new THREE.Color(0.55, 0.88, 0.92), strength: 0.4, shell: 1.03 };
  if (id === 'neptune') return { color: new THREE.Color(0.35, 0.58, 1.0), strength: 0.5, shell: 1.03 };
  if (b.type === 'gas_giant') return { color: new THREE.Color(0.9, 0.72, 0.5), strength: 0.28, shell: 1.025 };
  if (b.type !== 'terrestrial' || id.includes('mercury')) return null;
  if (id.includes('mars') || b.color === '#ef4444') return { color: new THREE.Color(0.85, 0.5, 0.32), strength: 0.3, shell: 1.03 };
  if (id.includes('venus')) return { color: new THREE.Color(1.0, 0.85, 0.55), strength: 0.6, shell: 1.05 };
  return { color: new THREE.Color(0.25, 0.52, 1.0), strength: 1.0, shell: 1.06 };
}

interface BodyMeshRecord {
  /** World direction to the light, shared with this body's shaders */
  sunDir: THREE.Vector3;
  group: THREE.Group;
  sphere: THREE.Mesh;
  heat: HeatUniforms;
  /** Halo around a body that is glowing hot, added on its first impact */
  heatGlow?: THREE.Sprite;
  cometTails?: CometTails;
  clouds?: THREE.Mesh;
  atmosphere?: THREE.Mesh;
  /** Colour of the air when it is not glowing hot */
  airColor?: THREE.Color;
  ringMesh?: THREE.Mesh;
  accretionDisk?: THREE.Mesh;
  pulsarCone1?: THREE.Mesh;
  pulsarCone2?: THREE.Mesh;
  coronaSprite?: THREE.Sprite;
  pointLight?: THREE.PointLight;
  trailLine: THREE.Line;
  trailPositions: Float32Array;
  trailPosAttr: THREE.BufferAttribute;
  plumbLine: THREE.Line;
  plumbPositions: Float32Array;
  plumbPosAttr: THREE.BufferAttribute;
  lastRingState?: boolean;
  bodyType: string;
}

interface ActiveExplosion3D {
  id: string;
  group: THREE.Group;
  points: THREE.Points;
  velocities: Float32Array;
  shockwave: THREE.Mesh;
  age: number;
  maxAge: number;
}

interface ActiveImpact {
  effect: ImpactEffect;
  primaryId: string;
  /** Reach of the flash light, from the size of what crashed */
  flashReach: number;
}

/** Limb, corona and light colours of each kind of star, and how brightly it lights the scene. */
const STAR_LOOKS: Record<StarHue, { edge: [number, number, number]; corona: number; light: number; power: number }> = {
  yellow: { edge: [1.0, 0.3, 0.05], corona: 0xffb566, light: 0xfff4e6, power: 5 },
  blue: { edge: [0.25, 0.45, 1.0], corona: 0x8fb8ff, light: 0xc4d8ff, power: 5 },
  red: { edge: [0.8, 0.1, 0.02], corona: 0xff6a3c, light: 0xffb08a, power: 3.6 },
  white: { edge: [0.55, 0.75, 1.0], corona: 0xcfe2ff, light: 0xeaf2ff, power: 3 },
};

const AXIS_Y = new THREE.Vector3(0, 1, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);
const HOT_AIR = new THREE.Color(1.0, 0.32, 0.08);

export const SpacetimeCanvas = React.memo(forwardRef<SpacetimeCanvasHandle, SpacetimeCanvasProps>(({
  bodies,
  selectedBodyId,
  onSelectBody,
  engine,
  showTrajectories,
  showSpacetimeGrid,
  showVelocityVectors,
  isSlingshotActive,
  onSlingshotLaunch,
  explosions = [],
  autoOrbit = false,
  hideBottomDock = false,
  hideHudLabels = false,
  showHabitableZone = false,
  showRocheOverlay = false,
  isSolarSystem = false,
  isLowerHalfCovered = false,
  onGravityView,
}, ref) => {
  const t = useT();
  const mountRef = useRef<HTMLDivElement>(null);
  const hudCanvasRef = useRef<HTMLCanvasElement>(null);

  // Camera Preset, Drag Mode & Visual Scale UI State
  const [cameraFollow, setCameraFollow] = useState<boolean>(false);
  const [heroScale, setHeroScale] = useState<boolean>(true);
  const [dragMode, setDragMode] = useState<'orbit' | 'pan'>('orbit');
  const [activeCamPreset, setActiveCamPreset] = useState<'cinema' | 'funnel' | 'top' | 'closeup'>('cinema');
  const dragModeRef = useRef<'orbit' | 'pan'>('orbit');
  dragModeRef.current = dragMode;

  // Mutable refs for 60 FPS loop access without recreating Three.js scene
  const bodiesRef = useRef<CelestialBodyData[]>(bodies);
  bodiesRef.current = bodies;

  const selectedIdRef = useRef<string | null>(selectedBodyId);
  selectedIdRef.current = selectedBodyId;

  const showTrajRef = useRef<boolean>(showTrajectories);
  showTrajRef.current = showTrajectories;

  const showGridRef = useRef<boolean>(showSpacetimeGrid);
  showGridRef.current = showSpacetimeGrid;

  const showVelRef = useRef<boolean>(showVelocityVectors);
  showVelRef.current = showVelocityVectors;

  const isSlingshotRef = useRef<boolean>(isSlingshotActive);
  isSlingshotRef.current = isSlingshotActive;

  const cameraFollowRef = useRef<boolean>(cameraFollow);
  cameraFollowRef.current = cameraFollow;

  const heroScaleRef = useRef<boolean>(heroScale);
  heroScaleRef.current = heroScale;

  const autoOrbitRef = useRef<boolean>(autoOrbit);
  autoOrbitRef.current = autoOrbit;

  const hideHudLabelsRef = useRef<boolean>(hideHudLabels);
  hideHudLabelsRef.current = hideHudLabels;

  const showHzRef = useRef<boolean>(showHabitableZone);
  showHzRef.current = showHabitableZone;

  const showRocheRef = useRef<boolean>(showRocheOverlay);
  showRocheRef.current = showRocheOverlay;

  const isSolarRef = useRef<boolean>(isSolarSystem);
  isSolarRef.current = isSolarSystem;

  const isLowerHalfCoveredRef = useRef<boolean>(isLowerHalfCovered);
  isLowerHalfCoveredRef.current = isLowerHalfCovered;
  const viewShiftRef = useRef<number>(0);

  // 3D Spherical Orbit Camera State
  const camSphericalRef = useRef({
    yaw: -0.55, // Horizontal angle (radians)
    pitch: 0.62, // Vertical elevation angle (radians: ~35 deg)
    distance: 235.0, // Distance from target
    target: new THREE.Vector3(0, 0, 0),
    desiredYaw: -0.55,
    desiredPitch: 0.62,
    desiredDistance: 235.0,
    desiredTarget: new THREE.Vector3(0, 0, 0),
  });

  // Mouse / Touch Pointer interaction state
  const pointerStateRef = useRef({
    isOrbiting: false,
    isPanning: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    movedDist: 0,
    slingshotStartWorld: null as Vector2D | null,
    slingshotCurrWorld: null as Vector2D | null,
    hoverWorld: null as Vector2D | null,
  });
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchDistRef = useRef<number | null>(null);

  // Three.js core object refs
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const spawnedExplosionIdsRef = useRef<Set<string>>(new Set());
  const activeExplosionsRef = useRef<ActiveExplosion3D[]>([]);
  const activeImpactsRef = useRef<ActiveImpact[]>([]);

  // Compute visual radius so planets look detailed and 3D in Hero Scale mode
  const getVisualRadius = useCallback((b: CelestialBodyData, isHero: boolean): number => {
    if (!isHero) return Math.max(0.5, b.radius);
    switch (b.type) {
      case 'star':
      case 'red_dwarf':
      case 'hypergiant':
        return b.radius * 1.3;
      case 'black_hole':
        return b.radius * 1.8;
      case 'gas_giant':
        return b.radius * 2.3;
      case 'terrestrial':
        return b.radius * 2.8;
      case 'spacecraft':
        return Math.max(1.25, b.radius * 2.4);
      case 'moon':
      case 'dwarf_planet':
      case 'comet':
      case 'asteroid':
        return Math.max(1.1, b.radius * 3.2);
      case 'white_dwarf':
      case 'pulsar':
        return Math.max(1.8, b.radius * 2.2);
      default:
        return b.radius * 2.0;
    }
  }, []);

  // Planets are drawn larger than their physics radius, which would swallow close moons.
  // Push a moon's drawn position out to just above the drawn surface; physics is untouched.
  const getVisualPosition = useCallback(
    (b: CelestialBodyData, all: CelestialBodyData[], isHero: boolean): { x: number; y: number } => {
      if (b.type !== 'moon') return b.position;
      const moonRadius = getVisualRadius(b, isHero);
      for (const p of all) {
        if (p.isDestroyed || p.type === 'moon' || p.mass <= b.mass) continue;
        const dx = b.position.x - p.position.x;
        const dy = b.position.y - p.position.y;
        const dist = Math.hypot(dx, dy);
        const minDist = (getVisualRadius(p, isHero) + moonRadius) * 1.15;
        if (dist > 1e-6 && dist < minDist) {
          const k = minDist / dist;
          return { x: p.position.x + dx * k, y: p.position.y + dy * k };
        }
      }
      return b.position;
    },
    [getVisualRadius]
  );

  /** Moves in close on a body, from its sunlit side. */
  const frameCloseUp = useCallback((b: CelestialBodyData) => {
    const cam = camSphericalRef.current;
    const radius = getVisualRadius(b, heroScaleRef.current);
    const portrait = window.innerHeight > window.innerWidth;
    cam.desiredDistance = Math.max(portrait ? 26 : 18, radius * (portrait ? 11 : 6.5));
    cam.desiredPitch = 0.42;
    const star = bodiesRef.current.find((o) => !o.isDestroyed && isShiningStar(o));
    if (!star || star.id === b.id) return;
    const sunward = Math.atan2(star.position.x - b.position.x, star.position.y - b.position.y) + 0.75;
    // Turn the short way round
    const turn = sunward - cam.desiredYaw;
    cam.desiredYaw += Math.atan2(Math.sin(turn), Math.cos(turn));
  }, [getVisualRadius]);

  // Camera Preset Switcher
  const applyCameraPreset = useCallback((preset: 'cinema' | 'funnel' | 'top' | 'closeup') => {
    setActiveCamPreset(preset);
    onGravityView?.(preset === 'funnel');
    // Narrow screens need to stand further back to fit the same orbits
    const portrait = window.innerHeight > window.innerWidth;
    const solarDistance = portrait ? 420 : 300;
    const cam = camSphericalRef.current;
    if (preset === 'cinema') {
      setCameraFollow(false);
      cam.desiredPitch = 0.62; // ~35 deg 3D angle
      cam.desiredYaw = -0.55;
      cam.desiredDistance = isSolarRef.current ? solarDistance : 235;
      cam.desiredTarget.set(0, 0, 0);
    } else if (preset === 'funnel') {
      setCameraFollow(false);
      cam.desiredPitch = 0.22; // Low side profile (~12.5 deg) to inspect 3D gravity funnel depth
      cam.desiredYaw = -0.35;
      cam.desiredDistance = 210;
      cam.desiredTarget.set(0, -10, 0);
    } else if (preset === 'top') {
      setCameraFollow(false);
      cam.desiredPitch = 1.52; // ~87 deg overhead map view
      cam.desiredYaw = 0;
      cam.desiredDistance = isSolarRef.current ? solarDistance * 1.6 : 310;
      cam.desiredTarget.set(0, 0, 0);
    } else if (preset === 'closeup') {
      setCameraFollow(true);
      const sel =
        bodiesRef.current.find((b) => b.id === selectedIdRef.current) ||
        bodiesRef.current[3] ||
        bodiesRef.current[0];
      if (sel) frameCloseUp(sel);
    }
  }, [frameCloseUp, onGravityView]);

  const watchArrivalFrom = useCallback(
    (angle: number) => {
      applyCameraPreset('cinema');
      const cam = camSphericalRef.current;
      cam.desiredYaw = Math.atan2(-Math.cos(angle), -Math.sin(angle));
      cam.desiredDistance *= 1.1;
      cam.desiredTarget.set(Math.cos(angle) * 60, 0, Math.sin(angle) * 60);
    },
    [applyCameraPreset]
  );

  useEffect(() => {
    applyCameraPreset('cinema');
  }, [isSolarSystem, applyCameraPreset]);

  // Draw composite frame (WebGL 3D + optional HUD + cinematic caption / watermark) onto a 2D canvas
  const drawCompositeFrame = useCallback(
    (
      targetCanvas: HTMLCanvasElement,
      options?: CaptureCompositeOptions
    ): boolean => {
      const renderer = rendererRef.current;
      const scene = sceneRef.current;
      const camera = cameraRef.current;
      const hudCanvas = hudCanvasRef.current;
      if (!renderer || !scene || !camera) return false;

      // Force synchronous render so WebGL buffer is completely fresh
      renderer.render(scene, camera);

      const glCanvas = renderer.domElement;
      const width = glCanvas.width || window.innerWidth;
      const height = glCanvas.height || window.innerHeight;
      if (targetCanvas.width !== width) targetCanvas.width = width;
      if (targetCanvas.height !== height) targetCanvas.height = height;

      const ctx = targetCanvas.getContext('2d');
      if (!ctx) return false;

      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(glCanvas, 0, 0, width, height);

      if (options?.includeHud !== false && hudCanvas && hudCanvas.width > 0 && hudCanvas.height > 0) {
        ctx.drawImage(hudCanvas, 0, 0, width, height);
      }

      // Optional Director Mode Lower-Third Caption Banner
      if (options?.caption && options.caption.trim()) {
        const text = options.caption.trim();
        ctx.save();
        const barH = Math.max(44, Math.round(height * 0.055));
        const padX = Math.max(24, Math.round(width * 0.025));
        const y = height - barH - Math.max(24, Math.round(height * 0.035));

        const grad = ctx.createLinearGradient(0, y, width * 0.65, y);
        grad.addColorStop(0, 'rgba(2, 6, 23, 0.86)');
        grad.addColorStop(0.75, 'rgba(15, 23, 42, 0.72)');
        grad.addColorStop(1, 'rgba(2, 6, 23, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, y, width * 0.7, barH);

        // Cyan accent bar
        ctx.fillStyle = '#00f0ff';
        ctx.fillRect(padX, y + 8, 4, barH - 16);

        ctx.font = `700 ${Math.max(16, Math.round(barH * 0.42))}px "Space Grotesk", "Noto Sans Devanagari", sans-serif`;
        ctx.fillStyle = '#f8fafc';
        ctx.fillText(text, padX + 16, y + Math.round(barH * 0.64));
        ctx.restore();
      }

      // Optional Snapshot Telemetry Summary Footer
      if (options?.telemetrySummary) {
        ctx.save();
        ctx.font = '600 13px "JetBrains Mono", "Noto Sans Devanagari", monospace';
        const metricsW = ctx.measureText(options.telemetrySummary).width + 28;
        ctx.fillStyle = 'rgba(2, 6, 23, 0.78)';
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(24, 24, metricsW, 30, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#bae6fd';
        ctx.fillText(options.telemetrySummary, 38, 44);
        ctx.restore();
      }

      // Subtle Brand Watermark
      if (options?.showWatermark !== false) {
        ctx.save();
        const badgeText = 'CosmoForge • N-Body Spacetime Lab';
        ctx.font = '600 13px "JetBrains Mono", "Noto Sans Devanagari", monospace';
        const tw = ctx.measureText(badgeText).width + 24;
        const bx = width - tw - 22;
        const by = height - 48;
        ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
        ctx.strokeStyle = 'rgba(0, 240, 255, 0.35)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(bx, by, tw, 28, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#00f0ff';
        ctx.fillText(badgeText, bx + 12, by + 18);
        ctx.restore();
      }

      return true;
    },
    []
  );

  useImperativeHandle(
    ref,
    () => ({
      captureCompositeDataUrl: (options?: CaptureCompositeOptions) => {
        const offscreen = document.createElement('canvas');
        const ok = drawCompositeFrame(offscreen, options);
        if (!ok) return null;
        return offscreen.toDataURL('image/png');
      },
      startCompositeRecording: (fps = 30, options?: CaptureCompositeOptions) => {
        const offscreen = document.createElement('canvas');
        const ok = drawCompositeFrame(offscreen, options);
        if (!ok || typeof offscreen.captureStream !== 'function') return null;

        let active = true;
        let rafId = 0;
        const pump = () => {
          if (!active) return;
          drawCompositeFrame(offscreen, options);
          rafId = requestAnimationFrame(pump);
        };
        rafId = requestAnimationFrame(pump);

        const stream = offscreen.captureStream(fps);
        return {
          stream,
          stop: () => {
            active = false;
            cancelAnimationFrame(rafId);
            stream.getTracks().forEach((t) => t.stop());
          },
        };
      },
      applyCameraPreset,
      watchArrivalFrom,
    }),
    [applyCameraPreset, watchArrivalFrom, drawCompositeFrame]
  );

  // Raycast screen pixel (clientX, clientY) onto the horizontal 3D orbital plane (Y = 0)
  const raycastToOrbitalPlane = useCallback((clientX: number, clientY: number): Vector2D | null => {
    const mount = mountRef.current;
    const camera = cameraRef.current;
    if (!mount || !camera) return null;

    const rect = mount.getBoundingClientRect();
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;

    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);

    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const intersectPt = new THREE.Vector3();
    const hit = raycaster.ray.intersectPlane(plane, intersectPt);
    if (!hit) return null;

    return { x: intersectPt.x, y: intersectPt.z };
  }, []);

  // Spawn 3D Particle Explosion when `explosions` prop updates
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    for (const exp of explosions) {
      if (spawnedExplosionIdsRef.current.has(exp.id)) continue;
      spawnedExplosionIdsRef.current.add(exp.id);

      if (exp.impact) {
        const { primary, secondary, angle, heat } = exp.impact;
        const impactorRadius = getVisualRadius(secondary, heroScaleRef.current);
        const effect = createImpactEffect({
          angle,
          heat,
          bodyRadius: getVisualRadius(primary, heroScaleRef.current),
          impactorRadius,
          impactorColor: secondary.color,
          isSwallowed: primary.type === 'black_hole',
          isMobile: window.innerWidth < 1024,
          glowTexture: getGlowSpriteTexture(),
        });
        effect.group.position.set(exp.x, 0, exp.y);
        scene.add(effect.group);
        activeImpactsRef.current.push({ effect, primaryId: primary.id, flashReach: impactorRadius });
        continue;
      }

      const group = new THREE.Group();
      group.position.set(exp.x, 0, exp.y);

      // 1. 140 3D Flying Debris / Plasma Particles
      const count = 140;
      const positions = new Float32Array(count * 3);
      const colors = new Float32Array(count * 3);
      const velocities = new Float32Array(count * 3);

      const baseCol = new THREE.Color(exp.color || '#f59e0b');
      const hotCol = new THREE.Color('#ffffff');
      const secCol = new THREE.Color(exp.type === 'roche' ? '#38bdf8' : '#ef4444');

      for (let i = 0; i < count; i++) {
        positions[i * 3] = (Math.random() - 0.5) * exp.radius;
        positions[i * 3 + 1] = (Math.random() - 0.5) * exp.radius * 0.5;
        positions[i * 3 + 2] = (Math.random() - 0.5) * exp.radius;

        const theta = Math.random() * Math.PI * 2;
        const phi = (Math.random() - 0.5) * Math.PI * (exp.type === 'roche' ? 0.25 : 0.85);
        const speed = (8 + Math.random() * 28) * (exp.type === 'supernova' ? 1.8 : 1.0);

        velocities[i * 3] = Math.cos(theta) * Math.cos(phi) * speed;
        velocities[i * 3 + 1] = Math.sin(phi) * speed;
        velocities[i * 3 + 2] = Math.sin(theta) * Math.cos(phi) * speed;

        const c = Math.random() > 0.6 ? hotCol : Math.random() > 0.3 ? baseCol : secCol;
        colors[i * 3] = c.r;
        colors[i * 3 + 1] = c.g;
        colors[i * 3 + 2] = c.b;
      }

      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      pGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

      const pMat = new THREE.PointsMaterial({
        size: 3.5,
        vertexColors: true,
        transparent: true,
        opacity: 1.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      const points = new THREE.Points(pGeo, pMat);
      group.add(points);

      // 2. Expanding 3D Shockwave Ring
      const ringGeo = new THREE.RingGeometry(0.8, 1.35, window.innerWidth < 1024 ? 28 : 48);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: exp.type === 'roche' ? 0x00f0ff : 0xfbbf24,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const shockwave = new THREE.Mesh(ringGeo, ringMat);
      group.add(shockwave);

      scene.add(group);
      activeExplosionsRef.current.push({
        id: exp.id,
        group,
        points,
        velocities,
        shockwave,
        age: 0,
        maxAge: 2.2,
      });
    }
  }, [explosions, getVisualRadius]);

  // Master Three.js Lifecycle & Render Loop
  useEffect(() => {
    const mount = mountRef.current;
    const hudCanvas = hudCanvasRef.current;
    if (!mount || !hudCanvas) return;

    const width = window.innerWidth;
    const height = window.innerHeight;

    // 1. Initialize Scene, Camera, and WebGLRenderer
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#02040a');
    scene.fog = new THREE.FogExp2('#02040a', 0.00055);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.5, 4000);
    cameraRef.current = camera;

    const isMobileViewport = width < 1024;
    const renderer = new THREE.WebGLRenderer({
      antialias: !isMobileViewport,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    rendererRef.current = renderer;
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobileViewport ? 1.25 : 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    // 2. Cosmic Ambient & Hemisphere Lighting
    const ambientLight = new THREE.AmbientLight(0xbfd0ff, 0.22);
    scene.add(ambientLight);

    // Distant sunlight for scenes without a star of their own (puzzles, missions, empty sandbox)
    const distantSun = new THREE.DirectionalLight(0xfff4e2, 0);
    distantSun.position.set(-0.75, 0.35, 0.55).normalize();
    scene.add(distantSun);

    // One shared light for every flash: adding lights later would recompile all planet shaders mid-crash
    const flashLight = new THREE.PointLight(0xffd9a8, 0, 0, 1);
    scene.add(flashLight);

    // 3. Star backdrop + Milky Way, kept centred on the camera so it reads as infinitely far
    const starField = createStarfield(isMobileViewport ? 2200 : 6000, renderer.getPixelRatio());
    scene.add(starField);
    const milkyWay = createMilkyWay(getMilkyWayTexture());
    scene.add(milkyWay);
    const shaderTime = { value: 0 };

    // 4. True 3D Deformed Spacetime Curvature Funnel Grid
    const gridExtent = 620;
    const gridSegs = isMobileViewport ? 32 : 84;
    const gridGeo = new THREE.PlaneGeometry(gridExtent, gridExtent, gridSegs, gridSegs);
    gridGeo.rotateX(-Math.PI / 2); // Lay flat in XZ plane

    const vertCount = gridGeo.attributes.position.count;
    const gridColors = new Float32Array(vertCount * 3);
    gridGeo.setAttribute('color', new THREE.BufferAttribute(gridColors, 3));

    // Translucent energy membrane + glowing wireframe funnel
    const gridSurfaceMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.09,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const gridWireMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      wireframe: true,
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const spacetimeSurfaceMesh = new THREE.Mesh(gridGeo, gridSurfaceMat);
    const spacetimeWireMesh = new THREE.Mesh(gridGeo, gridWireMat);
    const spacetimeGroup = new THREE.Group();
    spacetimeGroup.add(spacetimeSurfaceMesh);
    spacetimeGroup.add(spacetimeWireMesh);
    scene.add(spacetimeGroup);

    // 5. Forward Predicted Trajectory 3D Line & Slingshot Preview 3D Line (pre-allocated)
    const MAX_TRAIL = 120;
    const MAX_GHOST_STEPS = 400;
    const MAX_SLING_STEPS = 320;

    const ghostPositions = new Float32Array(MAX_GHOST_STEPS * 3);
    const ghostPosAttr = new THREE.BufferAttribute(ghostPositions, 3);
    ghostPosAttr.setUsage(THREE.DynamicDrawUsage);
    const ghostGeo = new THREE.BufferGeometry();
    ghostGeo.setAttribute('position', ghostPosAttr);
    ghostGeo.setDrawRange(0, 0);
    const ghostMat = new THREE.LineBasicMaterial({
      color: 0x00f0ff,
      transparent: true,
      opacity: 0.85,
    });
    const ghostLine = new THREE.Line(ghostGeo, ghostMat);
    ghostLine.frustumCulled = false;
    scene.add(ghostLine);

    // Whole-orbit lines for the Solar System, one per planet
    const ORBIT_POINTS = 181;
    const orbitLines = new Map<string, { line: THREE.Line; attr: THREE.BufferAttribute; arr: Float32Array }>();
    const updateOrbitLines = (all: CelestialBodyData[], selectedId: string | null, refresh: boolean) => {
      const shown = isSolarRef.current && showTrajRef.current;
      // Normally the Sun; whatever swallowed it afterwards
      const center =
        all[0] && all[0].isDestroyed
          ? all.reduce((best, b) => (!b.isDestroyed && (best.isDestroyed || b.mass > best.mass) ? b : best))
          : all[0];
      const live = new Set<string>();
      if (shown && center) {
        for (let n = 1; n < all.length; n++) {
          const b = all[n];
          if (b.isDestroyed || b === center || b.type === 'moon' || b.type === 'black_hole') continue;
          live.add(b.id);
          let rec = orbitLines.get(b.id);
          if (!rec) {
            const arr = new Float32Array(ORBIT_POINTS * 3);
            const attr = new THREE.BufferAttribute(arr, 3);
            attr.setUsage(THREE.DynamicDrawUsage);
            const geo = new THREE.BufferGeometry();
            geo.setAttribute('position', attr);
            const line = new THREE.Line(
              geo,
              new THREE.LineBasicMaterial({ color: new THREE.Color(b.color), transparent: true, depthWrite: false })
            );
            line.frustumCulled = false;
            scene.add(line);
            rec = { line, attr, arr };
            orbitLines.set(b.id, rec);
          } else if (!refresh) continue;

          (rec.line.material as THREE.LineBasicMaterial).opacity = b.id === selectedId ? 0.85 : 0.34;
          const rx = b.position.x - center.position.x;
          const ry = b.position.y - center.position.y;
          const vx = b.velocity.x - center.velocity.x;
          const vy = b.velocity.y - center.velocity.y;
          const mu = engine.G * (center.mass + b.mass);
          const r = Math.hypot(rx, ry);
          const v2 = vx * vx + vy * vy;
          const a = 1 / (2 / r - v2 / mu);
          const rv = rx * vx + ry * vy;
          const ex = ((v2 - mu / r) * rx - rv * vx) / mu;
          const ey = ((v2 - mu / r) * ry - rv * vy) / mu;
          const e = Math.hypot(ex, ey);
          // Escaping bodies have no closed orbit to draw
          rec.line.visible = Number.isFinite(a) && a > 0 && a < 2000 && e < 0.98;
          if (!rec.line.visible) continue;
          const ux = e > 1e-6 ? ex / e : 1;
          const uy = e > 1e-6 ? ey / e : 0;
          const minor = a * Math.sqrt(1 - e * e);
          for (let i = 0; i < ORBIT_POINTS; i++) {
            const angle = (i / (ORBIT_POINTS - 1)) * Math.PI * 2;
            const along = a * (Math.cos(angle) - e);
            const across = minor * Math.sin(angle);
            rec.arr[i * 3] = center.position.x + ux * along - uy * across;
            rec.arr[i * 3 + 2] = center.position.y + uy * along + ux * across;
          }
          rec.attr.needsUpdate = true;
        }
      }
      for (const [id, rec] of orbitLines) {
        if (live.has(id)) continue;
        scene.remove(rec.line);
        disposeObjectResources(rec.line);
        orbitLines.delete(id);
      }
    };

    const slingPositions = new Float32Array(MAX_SLING_STEPS * 3);
    const slingPosAttr = new THREE.BufferAttribute(slingPositions, 3);
    slingPosAttr.setUsage(THREE.DynamicDrawUsage);
    const slingGeo = new THREE.BufferGeometry();
    slingGeo.setAttribute('position', slingPosAttr);
    slingGeo.setDrawRange(0, 0);
    const slingMat = new THREE.LineBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.9,
    });
    const slingLine = new THREE.Line(slingGeo, slingMat);
    slingLine.frustumCulled = false;
    scene.add(slingLine);

    // Dictionary of active 3D Celestial Body Meshes & Overlay Rings
    const bodyMeshes = new Map<string, BodyMeshRecord>();
    const hzMeshes = new Map<string, { group: THREE.Group; inner: number; outer: number }>();
    const ringSegs = isMobileViewport ? 64 : 128;
    const hzRingSegs = isMobileViewport ? 48 : 84;
    const rocheRingGeo = new THREE.RingGeometry(0.97, 1.03, isMobileViewport ? 36 : 72);
    rocheRingGeo.rotateX(-Math.PI / 2);
    const rocheRingMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const rocheRingMesh = new THREE.Mesh(rocheRingGeo, rocheRingMat);
    rocheRingMesh.visible = false;
    scene.add(rocheRingMesh);
    const sphereGeo = isMobileViewport
      ? new THREE.SphereGeometry(1, 40, 28)
      : new THREE.SphereGeometry(1, 72, 48);
    const asteroidGeo = createAsteroidGeometry(isMobileViewport ? 20 : 32);
    const glowTex = getGlowSpriteTexture();
    const ringTex = getPlanetaryRingTexture();

    // Dispose unique geometries & materials without touching shared sphereGeo or cached textures
    const disposeObjectResources = (obj: THREE.Object3D, skipGeo?: THREE.BufferGeometry) => {
      const disposedGeos = new Set<THREE.BufferGeometry>();
      const disposedMats = new Set<THREE.Material>();
      obj.traverse((child) => {
        const meshLike = child as THREE.Mesh | THREE.Line | THREE.Points | THREE.Sprite;
        const geo = (meshLike as THREE.Mesh).geometry;
        if (geo && geo !== skipGeo && !disposedGeos.has(geo)) {
          disposedGeos.add(geo);
          geo.dispose();
        }
        const mat = (meshLike as THREE.Mesh).material;
        if (!mat) return;
        if (Array.isArray(mat)) {
          for (const m of mat) {
            if (!disposedMats.has(m)) {
              disposedMats.add(m);
              m.dispose();
            }
          }
        } else if (!disposedMats.has(mat)) {
          disposedMats.add(mat);
          mat.dispose();
        }
      });
    };

    // Helper to build a 3D mesh hierarchy for a CelestialBodyData
    const createBodyMesh = (b: CelestialBodyData): BodyMeshRecord => {
      const group = new THREE.Group();
      const texBundle = getPlanetTextures(b.id, b.type, b.color);

      const sunDir = new THREE.Vector3(1, 0, 0);
      const sunUniform = { value: sunDir };
      const heat = createHeatUniforms(b.type !== 'gas_giant');
      let sphereMat: THREE.Material;
      let clouds: THREE.Mesh | undefined;
      let atmosphere: THREE.Mesh | undefined;
      let airColor: THREE.Color | undefined;
      let accretionDisk: THREE.Mesh | undefined;
      let pulsarCone1: THREE.Mesh | undefined;
      let pulsarCone2: THREE.Mesh | undefined;
      let coronaSprite: THREE.Sprite | undefined;
      let pointLight: THREE.PointLight | undefined;

      if (isShiningStar(b)) {
        const look = STAR_LOOKS[starHue(b.type, b.color)];
        sphereMat = createStarMaterial(texBundle.map, shaderTime, new THREE.Color(...look.edge), heat);

        // Glowing Solar Corona Sprite
        const spriteMat = new THREE.SpriteMaterial({
          map: getCoronaTexture(),
          color: look.corona,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        coronaSprite = new THREE.Sprite(spriteMat);
        coronaSprite.scale.set(5.0, 5.0, 1.0);
        group.add(coronaSprite);

        // Real 3D PointLight illuminating all planets in the system
        pointLight = new THREE.PointLight(
          look.light,
          look.power,
          0,
          0 // Zero decay so outer planets receive crisp directional sunlight
        );
        group.add(pointLight);
      } else if (b.type === 'black_hole') {
        // Pure Schwarzschild Event Horizon
        sphereMat = new THREE.MeshBasicMaterial({ color: 0x000000 });

        // Tilted Relativistic Accretion Disk
        accretionDisk = new THREE.Mesh(
          createRadialRingGeometry(1.45, 4.4, ringSegs),
          createAccretionDiskMaterial(shaderTime)
        );
        accretionDisk.rotation.z = 0.16;
        group.add(accretionDisk);

        // Gravitational Lensing Photon Ring Halo
        const lensMat = new THREE.SpriteMaterial({
          map: getLensHaloTexture(),
          transparent: true,
          opacity: 1.0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        coronaSprite = new THREE.Sprite(lensMat);
        coronaSprite.scale.set(4.0, 4.0, 1);
        group.add(coronaSprite);

        pointLight = new THREE.PointLight(0xffc48a, 2.8, 0, 0);
        group.add(pointLight);
      } else if (b.type === 'pulsar') {
        sphereMat = createStarMaterial(texBundle.map, shaderTime, new THREE.Color(...STAR_LOOKS.blue.edge), heat);

        // Bipolar Relativistic Synchrotron Radiation Cones
        const coneGeo = new THREE.ConeGeometry(0.9, 10.0, 24, 1, true);
        const coneMat = createBeamMaterial(new THREE.Color(0.25, 0.75, 1.0));
        pulsarCone1 = new THREE.Mesh(coneGeo, coneMat);
        pulsarCone1.position.y = 5.0;
        pulsarCone1.rotation.z = Math.PI;

        pulsarCone2 = new THREE.Mesh(coneGeo, coneMat);
        pulsarCone2.position.y = -5.0;

        const beamPivot = new THREE.Group();
        beamPivot.rotation.z = 0.45;
        beamPivot.add(pulsarCone1);
        beamPivot.add(pulsarCone2);
        group.add(beamPivot);

        const pGlowMat = new THREE.SpriteMaterial({
          map: glowTex,
          color: 0x6fc8ff,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        coronaSprite = new THREE.Sprite(pGlowMat);
        coronaSprite.scale.set(4.0, 4.0, 1);
        group.add(coronaSprite);
      } else if (b.type === 'spacecraft') {
        // Realistic 3D Orbital Spacecraft (Gold MLI Bus + Twin Solar Arrays + High-Gain Dish + Ion Plume)
        sphereMat = new THREE.MeshStandardMaterial({
          color: 0xfbbf24,
          metalness: 0.85,
          roughness: 0.25,
          emissive: 0x78350f,
          emissiveIntensity: 0.35,
        });

        // Twin Photovoltaic Solar Wings
        const wingGeo = new THREE.BoxGeometry(4.2, 0.08, 1.05);
        const wingMat = new THREE.MeshStandardMaterial({
          color: 0x1d4ed8,
          metalness: 0.65,
          roughness: 0.22,
          emissive: 0x0ea5e9,
          emissiveIntensity: 0.28,
        });
        const wings = new THREE.Mesh(wingGeo, wingMat);
        group.add(wings);

        // High-Gain Parabolic Dish Antenna (pointing forward/+Z)
        const dishGeo = new THREE.ConeGeometry(0.65, 0.35, 18, 1, true);
        dishGeo.rotateX(-Math.PI / 2);
        const dishMat = new THREE.MeshStandardMaterial({
          color: 0xf1f5f9,
          metalness: 0.4,
          roughness: 0.35,
          side: THREE.DoubleSide,
        });
        const dish = new THREE.Mesh(dishGeo, dishMat);
        dish.position.set(0, 0.25, 0.72);
        group.add(dish);

        // Cyan Ion / Thruster Plume Cone at Rear (-Z)
        const plumeGeo = new THREE.ConeGeometry(0.32, 1.4, 14);
        plumeGeo.rotateX(Math.PI / 2);
        const plumeMat = new THREE.MeshBasicMaterial({
          color: 0x00f0ff,
          transparent: true,
          opacity: 0.75,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const plume = new THREE.Mesh(plumeGeo, plumeMat);
        plume.position.set(0, 0, -1.25);
        group.add(plume);

        // Subtle Beacon Glow Sprite
        const craftGlowMat = new THREE.SpriteMaterial({
          map: glowTex,
          color: new THREE.Color(b.color || '#00f0ff'),
          transparent: true,
          opacity: 0.65,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        coronaSprite = new THREE.Sprite(craftGlowMat);
        coronaSprite.scale.set(2.8, 2.8, 1);
        group.add(coronaSprite);
      } else {
        // Realistic PBR Terrestrial Planet, Gas Giant, Moon, or Asteroid
        const air = getAtmosphere(b);
        const bodyMat = new THREE.MeshStandardMaterial({
          map: texBundle.map,
          bumpMap: texBundle.bumpMap ?? null,
          bumpScale: air ? 1.4 : 3.2,
          roughnessMap: texBundle.roughnessMap ?? null,
          roughness: 1,
          metalness: 0,
          emissive: texBundle.emissiveMap ? 0xffffff : 0x000000,
          emissiveMap: texBundle.emissiveMap ?? null,
          emissiveIntensity: 0.9,
        });
        applyPlanetShading(bodyMat, air ? air.color.clone().multiplyScalar(air.strength * 0.55) : null, heat);
        sphereMat = bodyMat;

        // Rotating 3D Cloud Layer for Earth-like worlds
        if (texBundle.cloudsMap) {
          const cloudMat = new THREE.MeshStandardMaterial({
            map: texBundle.cloudsMap,
            transparent: true,
            roughness: 1,
            depthWrite: false,
          });
          clouds = new THREE.Mesh(sphereGeo, cloudMat);
          clouds.scale.setScalar(1.02);
          group.add(clouds);
        }

        // Thin sunlit halo of scattered light around the limb
        if (air) {
          const glow = air.color.clone().multiplyScalar(air.strength);
          airColor = glow.clone();
          atmosphere = new THREE.Mesh(sphereGeo, createAtmosphereMaterial(glow, air.shell, sunUniform));
          atmosphere.scale.setScalar(air.shell);
          group.add(atmosphere);
        }
      }

      const sphere = new THREE.Mesh(b.type === 'asteroid' || b.type === 'comet' ? asteroidGeo : sphereGeo, sphereMat);
      // Tilt is applied after spin, so the axis stays fixed in space while the planet turns
      sphere.rotation.order = 'ZYX';
      sphere.rotation.z = getAxialTilt(b);
      if (clouds) {
        clouds.rotation.order = 'ZYX';
        clouds.rotation.z = sphere.rotation.z;
      }
      group.add(sphere);

      let cometTails: CometTails | undefined;
      if (b.type === 'comet') {
        cometTails = createCometTails();
        group.add(cometTails.group);
        // Coma: the hazy cloud around the icy core
        coronaSprite = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: glowTex,
            color: 0xa8e6ff,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        group.add(coronaSprite);
      }

      // Orbit Trail 3D Line (pre-allocated Float32Array)
      const trailPositions = new Float32Array(MAX_TRAIL * 3);
      const trailPosAttr = new THREE.BufferAttribute(trailPositions, 3);
      trailPosAttr.setUsage(THREE.DynamicDrawUsage);
      const trailGeo = new THREE.BufferGeometry();
      trailGeo.setAttribute('position', trailPosAttr);
      trailGeo.setDrawRange(0, 0);
      const trailMat = new THREE.LineBasicMaterial({
        color: new THREE.Color(b.color),
        transparent: true,
        opacity: 0.38,
      });
      const trailLine = new THREE.Line(trailGeo, trailMat);
      trailLine.frustumCulled = false;
      scene.add(trailLine);

      // Vertical Plumb Line connecting planet down to its 3D spacetime gravity well (pre-allocated)
      const plumbPositions = new Float32Array(6);
      const plumbPosAttr = new THREE.BufferAttribute(plumbPositions, 3);
      plumbPosAttr.setUsage(THREE.DynamicDrawUsage);
      const plumbGeo = new THREE.BufferGeometry();
      plumbGeo.setAttribute('position', plumbPosAttr);
      const plumbMat = new THREE.LineBasicMaterial({
        color: new THREE.Color(b.color),
        transparent: true,
        opacity: 0.16,
      });
      const plumbLine = new THREE.Line(plumbGeo, plumbMat);
      plumbLine.frustumCulled = false;
      scene.add(plumbLine);

      scene.add(group);

      return {
        sunDir,
        group,
        sphere,
        heat,
        clouds,
        atmosphere,
        airColor,
        accretionDisk,
        pulsarCone1,
        pulsarCone2,
        coronaSprite,
        cometTails,
        pointLight,
        trailLine,
        trailPositions,
        trailPosAttr,
        plumbLine,
        plumbPositions,
        plumbPosAttr,
        lastRingState: false,
        bodyType: b.type,
      };
    };

    // Handle Window Resize
    const handleResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      hudCanvas.width = w;
      hudCanvas.height = h;
    };
    handleResize();
    window.addEventListener('resize', handleResize);

    // Cache 2D HUD context & scratch projection objects once outside animate()
    const hudCtx = hudCanvas.getContext('2d');
    const tmpProjVec = new THREE.Vector3();
    const tmpProjOut = { x: 0, y: 0, visible: false };
    const labelWidthCache = new Map<string, number>();
    const drawnLabels: { x: number; y: number; w: number }[] = [];

    // Scratch arrays & throttle state for spacetime grid & trajectory prediction
    let frameCounter = 0;
    const gridBodyX: number[] = [];
    const gridBodyZ: number[] = [];
    const gridBodyInvWSq: number[] = [];
    const gridBodyStrength: number[] = [];
    let lastGridHash = NaN;
    let lastGhostBodyId: string | null = null;
    let lastGhostHash = NaN;
    let lastGhostCount = 0;
    let lastSlingCount = 0;
    let lastPeriX = 0;
    let lastPeriZ = 0;
    let lastPeriDist = 0;
    let lastApoX = 0;
    let lastApoZ = 0;
    let lastApoDist = 0;
    let lastHasApsides = false;
    const ghostSteps = isMobileViewport ? 220 : 360;
    const ghostThrottle = isMobileViewport ? 3 : 2;
    const slingSteps = isMobileViewport ? 200 : 300;
    const gridPosArr = gridGeo.attributes.position.array as Float32Array;
    const gridColArr = gridGeo.attributes.color.array as Float32Array;
    const gridVertCount = gridGeo.attributes.position.count;

    const tailAway = new THREE.Vector3();
    const tailMotion = new THREE.Vector3();

    /** Shows how hot a body still is from its last impact: molten surface, halo, burnt-off clouds. */
    const syncImpactHeat = (rec: BodyMeshRecord, b: CelestialBodyData) => {
      const heat = b.impactHeat ?? 0;
      if (heat === 0 && rec.heat.uHeat.value === 0) return;
      rec.heat.uHeat.value = heat;
      // Undo the tilt and spin at the time of impact, so the scar turns with the surface
      const angle = b.impactAngle ?? 0;
      rec.heat.uImpactDir.value
        .set(Math.cos(angle), 0, Math.sin(angle))
        .applyAxisAngle(AXIS_Z, -rec.sphere.rotation.z)
        .applyAxisAngle(AXIS_Y, -(b.impactSpin ?? 0));

      // Only a serious impact changes the air of the whole planet
      const airHeat = THREE.MathUtils.smoothstep(heat, 0.12, 0.45);
      if (rec.clouds) {
        (rec.clouds.material as THREE.MeshStandardMaterial).opacity = 1 - airHeat;
      }
      if (rec.atmosphere && rec.airColor) {
        (rec.atmosphere.material as THREE.ShaderMaterial).uniforms.uColor.value
          .copy(rec.airColor)
          .lerp(HOT_AIR, airHeat);
      }
      if (isShiningStar(b) || b.type === 'pulsar') return;
      if (!rec.heatGlow) {
        rec.heatGlow = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: glowTex,
            color: 0xff5a1c,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        rec.group.add(rec.heatGlow);
      }
      rec.heatGlow.scale.setScalar(3 + 1.4 * heat);
      (rec.heatGlow.material as THREE.SpriteMaterial).opacity = airHeat * heat * 0.75;
    };

    // Main 60 FPS Animation & Render Loop
    let animId: number;
    let lastTick = performance.now();

    const animate = (now: number) => {
      const dt = Math.min(0.05, (now - lastTick) / 1000);
      lastTick = now;
      frameCounter++;

      const currentBodies = bodiesRef.current;
      const isHero = heroScaleRef.current;
      const selectedId = selectedIdRef.current;

      // Precompute active body gravity-well constants once per frame (zero cbrt inside vertex loop)
      let activeWellCount = 0;
      let gridStateHash = 0;
      for (let k = 0; k < currentBodies.length; k++) {
        const b = currentBodies[k];
        if (b.isDestroyed) continue;
        const w = Math.max(12.0, b.radius * 3.8);
        const s = Math.min(58.0, Math.cbrt(b.mass) * 2.4);
        gridBodyX[activeWellCount] = b.position.x;
        gridBodyZ[activeWellCount] = b.position.y;
        gridBodyInvWSq[activeWellCount] = 1.0 / (w * w);
        gridBodyStrength[activeWellCount] = s;
        gridStateHash += (b.position.x * 1.13 + b.position.y * 1.71 + s * 0.37) * (activeWellCount + 1);
        activeWellCount++;
      }
      gridStateHash += activeWellCount * 100003;

      shaderTime.value = (now / 1000) % 1000;
      starField.position.copy(camera.position);
      milkyWay.position.copy(camera.position);

      // Heaviest luminous body lights the scene; otherwise fall back to a distant sun
      let lightSource: CelestialBodyData | null = null;
      for (const b of currentBodies) {
        if (b.isDestroyed || (!isShiningStar(b) && b.type !== 'black_hole')) continue;
        if (!lightSource || b.mass > lightSource.mass) lightSource = b;
      }
      distantSun.intensity = lightSource ? 0 : 4.5;

      // A. Sync Celestial Body 3D Meshes
      const activeIds = new Set<string>();
      for (const b of currentBodies) {
        if (b.isDestroyed) continue;
        activeIds.add(b.id);

        let rec = bodyMeshes.get(b.id);
        if (!rec) {
          rec = createBodyMesh(b);
          bodyMeshes.set(b.id, rec);
        }

        const vRadius = getVisualRadius(b, isHero);
        const drawPos = getVisualPosition(b, currentBodies, isHero);
        rec.group.position.set(drawPos.x, 0, drawPos.y);
        rec.group.scale.setScalar(vRadius);
        if (lightSource && lightSource !== b) {
          rec.sunDir.set(lightSource.position.x - drawPos.x, 0, lightSource.position.y - drawPos.y).normalize();
        } else {
          rec.sunDir.copy(distantSun.position);
        }

        // Orient spacecraft nose along velocity vector or rotate planets
        if (b.type === 'spacecraft') {
          const speed = Math.hypot(b.velocity.x, b.velocity.y);
          if (speed > 0.01) {
            rec.group.rotation.y = Math.atan2(b.velocity.x, b.velocity.y);
          }
          rec.sphere.rotation.z = 0;
        } else {
          rec.sphere.rotation.y = b.spinAngle;
        }
        if (rec.clouds) {
          rec.clouds.rotation.y = b.spinAngle * 1.35;
        }
        if (rec.pulsarCone1 && rec.pulsarCone1.parent) {
          rec.pulsarCone1.parent.rotation.y = b.spinAngle * 4.0;
        }

        syncImpactHeat(rec, b);

        if (rec.cometTails && rec.coronaSprite) {
          // Ice only starts to boil off near a star; far away the comet is nearly bare
          const activity = 0.06 + 0.94 * THREE.MathUtils.smoothstep(b.temperature, 130, 380);
          tailAway.copy(rec.sunDir).negate();
          tailMotion.set(b.velocity.x, 0, b.velocity.y).normalize();
          rec.cometTails.update(tailAway, tailMotion, activity);
          rec.coronaSprite.scale.setScalar(2.6 + 3.4 * activity);
          (rec.coronaSprite.material as THREE.SpriteMaterial).opacity = 0.3 + 0.5 * activity;
        }

        // Attach or update 3D Planetary Rings (e.g., Saturn or newly Roche-shattered ring!)
        if (b.rings && !rec.lastRingState) {
          rec.lastRingState = true;
          const innerNorm = Math.max(1.25, b.rings.innerRadius / Math.max(0.1, b.radius));
          const outerNorm = Math.max(2.2, b.rings.outerRadius / Math.max(0.1, b.radius));
          rec.ringMesh = new THREE.Mesh(
            createRadialRingGeometry(innerNorm, outerNorm, ringSegs),
            createRingMaterial(
              ringTex,
              new THREE.Color(b.rings.color || '#fef08a').lerp(new THREE.Color(1, 1, 1), 0.75),
              { value: rec.sunDir }
            )
          );
          // Rings lie in the planet's equatorial plane
          rec.ringMesh.rotation.z = rec.sphere.rotation.z;
          rec.group.add(rec.ringMesh);
        }

        // Update 3D Trail Line (in-place, zero allocations)
        if (b.trail && b.trail.length > 1) {
          const count = Math.min(b.trail.length, MAX_TRAIL);
          const startIdx = b.trail.length - count;
          const arr = rec.trailPositions;
          for (let i = 0; i < count; i++) {
            const pt = b.trail[startIdx + i];
            const o = i * 3;
            arr[o] = pt.x;
            arr[o + 1] = 0;
            arr[o + 2] = pt.y;
          }
          rec.trailLine.geometry.setDrawRange(0, count);
          rec.trailPosAttr.needsUpdate = true;
          rec.trailLine.visible = true;
        } else {
          rec.trailLine.visible = false;
        }

        // Update Vertical Gravity Funnel Plumb Line (in-place, using precomputed well constants)
        if (showGridRef.current) {
          let localWell = 0;
          const bx = drawPos.x;
          const bz = drawPos.y;
          for (let k = 0; k < activeWellCount; k++) {
            const dx = bx - gridBodyX[k];
            const dz = bz - gridBodyZ[k];
            localWell += gridBodyStrength[k] / (1.0 + (dx * dx + dz * dz) * gridBodyInvWSq[k]);
          }
          const wellY = -14.0 - localWell;
          const pArr = rec.plumbPositions;
          pArr[0] = bx;
          pArr[1] = 0;
          pArr[2] = bz;
          pArr[3] = bx;
          pArr[4] = wellY;
          pArr[5] = bz;
          rec.plumbPosAttr.needsUpdate = true;
          rec.plumbLine.visible = true;
        } else {
          rec.plumbLine.visible = false;
        }
      }

      // Remove destroyed or cleared body meshes
      for (const [id, rec] of bodyMeshes.entries()) {
        if (!activeIds.has(id)) {
          scene.remove(rec.group);
          scene.remove(rec.trailLine);
          scene.remove(rec.plumbLine);
          disposeObjectResources(rec.group, sphereGeo);
          disposeObjectResources(rec.trailLine);
          disposeObjectResources(rec.plumbLine);
          bodyMeshes.delete(id);
        }
      }

      // B. Deform 3D Spacetime Curvature Funnel Grid with Localized Heatmap Funnels
      spacetimeGroup.visible = showGridRef.current;
      if (showGridRef.current) {
        const shouldUpdateGrid =
          gridStateHash !== lastGridHash &&
          (!isMobileViewport || isNaN(lastGridHash) || frameCounter % 2 === 0);

        if (shouldUpdateGrid) {
          lastGridHash = gridStateHash;
          const posAttr = gridGeo.attributes.position as THREE.BufferAttribute;
          const colAttr = gridGeo.attributes.color as THREE.BufferAttribute;

          for (let i = 0; i < gridVertCount; i++) {
            const o = i * 3;
            const gx = gridPosArr[o];
            const gz = gridPosArr[o + 2];

            let wellDepression = 0;
            for (let k = 0; k < activeWellCount; k++) {
              const dx = gx - gridBodyX[k];
              const dz = gz - gridBodyZ[k];
              wellDepression += gridBodyStrength[k] / (1.0 + (dx * dx + dz * dz) * gridBodyInvWSq[k]);
            }

            // Base grid sits at Y = -14 so it never slices through planets/rings
            gridPosArr[o + 1] = -14.0 - wellDepression;

            // Heatmap intensity (0 = flat space, 1 = deep funnel throat)
            const intensity = wellDepression > 36.0 ? 1.0 : wellDepression * 0.027777778;
            let r: number;
            let g: number;
            let bCol: number;

            if (intensity < 0.35) {
              const t = intensity / 0.35;
              r = 0.04;
              g = 0.32 + t * 0.62;
              bCol = 0.62 + t * 0.38;
            } else if (intensity < 0.7) {
              const t = (intensity - 0.35) / 0.35;
              r = t * 0.58;
              g = 0.94 - t * 0.56;
              bCol = 1.0 - t * 0.04;
            } else {
              const t = (intensity - 0.7) / 0.3;
              r = 0.58 + t * 0.42;
              g = 0.38 + t * 0.32;
              bCol = 0.96 - t * 0.82;
            }

            gridColArr[o] = r;
            gridColArr[o + 1] = g;
            gridColArr[o + 2] = bCol;
          }
          posAttr.needsUpdate = true;
          colAttr.needsUpdate = true;
        }
      }

      // B2. Update 3D Goldilocks Habitable Zone Rings around Active Stars
      const activeStarIds = new Set<string>();
      if (showHzRef.current) {
        for (const b of currentBodies) {
          if (b.isDestroyed || !isShiningStar(b)) continue;
          activeStarIds.add(b.id);
          const { inner, outer } = engine.computeHabitableZone(b);
          const existing = hzMeshes.get(b.id);
          if (
            !existing ||
            Math.abs(existing.inner - inner) > 0.5 ||
            Math.abs(existing.outer - outer) > 0.5
          ) {
            if (existing) {
              scene.remove(existing.group);
              disposeObjectResources(existing.group);
            }
            const hzGroup = new THREE.Group();
            const annulusGeo = new THREE.RingGeometry(inner, outer, hzRingSegs);
            annulusGeo.rotateX(-Math.PI / 2);
            const annulusMat = new THREE.MeshBasicMaterial({
              color: 0x10b981,
              side: THREE.DoubleSide,
              transparent: true,
              opacity: 0.14,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            });
            hzGroup.add(new THREE.Mesh(annulusGeo, annulusMat));

            const innerBorderGeo = new THREE.RingGeometry(inner - 0.35, inner + 0.35, hzRingSegs);
            innerBorderGeo.rotateX(-Math.PI / 2);
            const innerBorderMat = new THREE.MeshBasicMaterial({
              color: 0xf59e0b,
              side: THREE.DoubleSide,
              transparent: true,
              opacity: 0.45,
              depthWrite: false,
            });
            hzGroup.add(new THREE.Mesh(innerBorderGeo, innerBorderMat));

            const outerBorderGeo = new THREE.RingGeometry(outer - 0.35, outer + 0.35, hzRingSegs);
            outerBorderGeo.rotateX(-Math.PI / 2);
            const outerBorderMat = new THREE.MeshBasicMaterial({
              color: 0x34d399,
              side: THREE.DoubleSide,
              transparent: true,
              opacity: 0.55,
              depthWrite: false,
            });
            hzGroup.add(new THREE.Mesh(outerBorderGeo, outerBorderMat));

            scene.add(hzGroup);
            hzMeshes.set(b.id, { group: hzGroup, inner, outer });
          }
          const recHz = hzMeshes.get(b.id)!;
          recHz.group.position.set(b.position.x, 0.08, b.position.y);
          recHz.group.visible = true;
        }
      }
      for (const [starId, hzRec] of hzMeshes.entries()) {
        if (!activeStarIds.has(starId)) {
          scene.remove(hzRec.group);
          disposeObjectResources(hzRec.group);
          hzMeshes.delete(starId);
        }
      }

      // B3. Update 3D Roche Limit Danger Ring (when Roche Lab active or Moon/Asteroid selected)
      let shownRoche = false;
      const targetMoon =
        (selectedId &&
          currentBodies.find(
            (b) => !b.isDestroyed && b.id === selectedId && (b.type === 'moon' || b.type === 'asteroid')
          )) ||
        (showRocheRef.current
          ? currentBodies.find((b) => !b.isDestroyed && (b.type === 'moon' || b.type === 'asteroid'))
          : undefined);
      if (targetMoon) {
        const primary = currentBodies.find(
          (p) =>
            !p.isDestroyed &&
            p.id !== targetMoon.id &&
            p.mass > targetMoon.mass &&
            (p.type === 'gas_giant' || p.type === 'terrestrial')
        );
        if (primary) {
          const dRoche = engine.calculateRocheLimit(primary, targetMoon);
          if (dRoche > primary.radius) {
            rocheRingMesh.position.set(primary.position.x, 0.14, primary.position.y);
            rocheRingMesh.scale.setScalar(dRoche);
            rocheRingMesh.visible = true;
            shownRoche = true;
          }
        }
      }
      if (!shownRoche) {
        rocheRingMesh.visible = false;
      }

      // C. Update impacts, supernovae & tidal break-ups
      flashLight.intensity = 0;
      for (let i = activeImpactsRef.current.length - 1; i >= 0; i--) {
        const { effect, primaryId, flashReach } = activeImpactsRef.current[i];
        if (!effect.update(dt)) {
          scene.remove(effect.group);
          disposeObjectResources(effect.group);
          activeImpactsRef.current.splice(i, 1);
          continue;
        }
        // Debris shares the motion of the body it came from
        const struck = bodyMeshes.get(primaryId);
        if (struck) effect.group.position.copy(struck.group.position);
        const intensity = effect.flash * flashReach * 14;
        if (intensity > flashLight.intensity) {
          flashLight.intensity = intensity;
          flashLight.position.copy(effect.group.position).add(effect.flashOffset);
        }
      }
      for (let i = activeExplosionsRef.current.length - 1; i >= 0; i--) {
        const exp = activeExplosionsRef.current[i];
        exp.age += dt;
        const progress = exp.age / exp.maxAge;

        if (progress >= 1.0) {
          scene.remove(exp.group);
          disposeObjectResources(exp.group);
          activeExplosionsRef.current.splice(i, 1);
          continue;
        }

        const pPos = exp.points.geometry.attributes.position as THREE.BufferAttribute;
        for (let p = 0; p < pPos.count; p++) {
          pPos.setXYZ(
            p,
            pPos.getX(p) + exp.velocities[p * 3] * dt,
            pPos.getY(p) + exp.velocities[p * 3 + 1] * dt,
            pPos.getZ(p) + exp.velocities[p * 3 + 2] * dt
          );
        }
        pPos.needsUpdate = true;
        (exp.points.material as THREE.PointsMaterial).opacity = 1.0 - progress;

        const ringScale = 1.0 + progress * 38.0;
        exp.shockwave.scale.setScalar(ringScale);
        (exp.shockwave.material as THREE.MeshBasicMaterial).opacity = (1.0 - progress) * 0.9;
        const flash = Math.max(0, 1.0 - progress * 2.0) * 60.0;
        if (flash > flashLight.intensity) {
          flashLight.intensity = flash;
          flashLight.position.copy(exp.group.position);
        }
      }

      updateOrbitLines(currentBodies, selectedId, frameCounter % 6 === 0);

      // D. Update Forward Predicted Trajectory 3D Curve (zero-allocation, throttled & cached)
      const selectedBody =
        currentBodies.find((b) => b.id === selectedId) || currentBodies[3] || currentBodies[1] || currentBodies[0];

      if (showTrajRef.current && selectedBody && !selectedBody.isDestroyed && currentBodies.length > 0) {
        const ghostHash =
          gridStateHash +
          selectedBody.velocity.x * 3.17 +
          selectedBody.velocity.y * 5.03;
        const bodyChanged = selectedBody.id !== lastGhostBodyId;
        const shouldRecomputeGhost =
          bodyChanged ||
          isNaN(lastGhostHash) ||
          (ghostHash !== lastGhostHash && frameCounter % ghostThrottle === 0);

        if (shouldRecomputeGhost) {
          lastGhostBodyId = selectedBody.id;
          lastGhostHash = ghostHash;
          lastGhostCount = engine.predictForwardTrajectoryInto(
            selectedBody,
            currentBodies,
            ghostPositions,
            ghostSteps,
            0.045,
            0.2,
            0
          );
          if (lastGhostCount > 1) {
            ghostGeo.setDrawRange(0, lastGhostCount);
            ghostPosAttr.needsUpdate = true;
            ghostLine.visible = true;
          } else {
            ghostLine.visible = false;
          }

          if (
            lastGhostCount > 2 &&
            currentBodies.length > 1 &&
            currentBodies[0].id !== selectedBody.id
          ) {
            const primX = currentBodies[0].position.x;
            const primZ = currentBodies[0].position.y;
            let minDistSq = Infinity;
            let maxDistSq = -Infinity;
            let pX = ghostPositions[0];
            let pZ = ghostPositions[2];
            let aX = ghostPositions[0];
            let aZ = ghostPositions[2];
            for (let i = 0; i < lastGhostCount; i++) {
              const o = i * 3;
              const px = ghostPositions[o];
              const pz = ghostPositions[o + 2];
              const dx = px - primX;
              const dz = pz - primZ;
              const dSq = dx * dx + dz * dz;
              if (dSq < minDistSq) {
                minDistSq = dSq;
                pX = px;
                pZ = pz;
              }
              if (dSq > maxDistSq) {
                maxDistSq = dSq;
                aX = px;
                aZ = pz;
              }
            }
            lastPeriX = pX;
            lastPeriZ = pZ;
            lastPeriDist = Math.sqrt(minDistSq);
            lastApoX = aX;
            lastApoZ = aZ;
            lastApoDist = Math.sqrt(maxDistSq);
            lastHasApsides = true;
          } else {
            lastHasApsides = false;
          }
        } else {
          ghostLine.visible = lastGhostCount > 1;
        }
      } else {
        lastGhostCount = 0;
        lastHasApsides = false;
        lastGhostBodyId = null;
        ghostLine.visible = false;
      }

      // E. Update Slingshot Live Predicted Trajectory in 3D (in-place, zero allocations)
      const pState = pointerStateRef.current;
      if (isSlingshotRef.current && pState.slingshotStartWorld && pState.slingshotCurrWorld) {
        const start = pState.slingshotStartWorld;
        const curr = pState.slingshotCurrWorld;
        const vel: Vector2D = {
          x: (start.x - curr.x) * 0.35,
          y: (start.y - curr.y) * 0.35,
        };
        const tempBody: CelestialBodyData = {
          id: '__preview__',
          name: 'Preview',
          type: 'terrestrial',
          mass: 1.0,
          radius: 1.2,
          position: { x: start.x, y: start.y },
          velocity: vel,
          color: '#00f0ff',
          trail: [],
          temperature: 288,
          coreFuel: 0,
          spinAngle: 0,
          spinSpeed: 0,
          isDestroyed: false,
        };
        slingPositions[0] = start.x;
        slingPositions[1] = 0.4;
        slingPositions[2] = start.y;
        lastSlingCount = engine.predictForwardTrajectoryInto(
          tempBody,
          currentBodies,
          slingPositions,
          slingSteps,
          0.045,
          0.4,
          1
        );
        slingGeo.setDrawRange(0, lastSlingCount);
        slingPosAttr.needsUpdate = true;
        slingLine.visible = lastSlingCount > 1;
      } else {
        slingLine.visible = false;
      }

      // F. Update 3D Camera Position & Smooth Follow Target
      const camState = camSphericalRef.current;
      if (autoOrbitRef.current && !pointerStateRef.current.isOrbiting) {
        camState.desiredYaw += dt * 0.16;
      }
      if (cameraFollowRef.current && selectedBody && !selectedBody.isDestroyed) {
        camState.desiredTarget.set(selectedBody.position.x, 0, selectedBody.position.y);
      }
      // Never let the camera end up inside the body it is looking at
      for (const b of currentBodies) {
        if (b.isDestroyed) continue;
        const bodyRadius = getVisualRadius(b, heroScaleRef.current);
        const dx = b.position.x - camState.desiredTarget.x;
        const dz = b.position.y - camState.desiredTarget.z;
        if (dx * dx + dz * dz < bodyRadius * bodyRadius) {
          camState.desiredDistance = Math.max(camState.desiredDistance, bodyRadius * 2.2);
        }
      }

      // Smooth damping interpolation
      // Time-based, so slow phones reach the target just as quickly
      const lerpFactor = 1 - Math.exp(-dt * 7.5);
      camState.yaw += (camState.desiredYaw - camState.yaw) * lerpFactor;
      camState.pitch += (camState.desiredPitch - camState.pitch) * lerpFactor;
      camState.distance += (camState.desiredDistance - camState.distance) * lerpFactor;
      camState.target.lerp(camState.desiredTarget, lerpFactor);

      const cosPitch = Math.cos(camState.pitch);
      const sinPitch = Math.sin(camState.pitch);
      const camX = camState.target.x + camState.distance * cosPitch * Math.sin(camState.yaw);
      const camY = camState.target.y + camState.distance * sinPitch;
      const camZ = camState.target.z + camState.distance * cosPitch * Math.cos(camState.yaw);

      camera.position.set(camX, camY, camZ);
      camera.lookAt(camState.target);

      const shiftGoal = isLowerHalfCoveredRef.current ? 0.15 : 0;
      if (Math.abs(shiftGoal - viewShiftRef.current) > 0.0005 || shiftGoal > 0) {
        viewShiftRef.current += (shiftGoal - viewShiftRef.current) * lerpFactor;
        const { clientWidth: vw, clientHeight: vh } = renderer.domElement;
        camera.setViewOffset(vw, vh, 0, viewShiftRef.current * vh, vw, vh);
      } else if (viewShiftRef.current !== 0) {
        viewShiftRef.current = 0;
        camera.clearViewOffset();
      }

      // Render 3D WebGL Scene
      renderer.render(scene, camera);

      // G. Render Projected 2D Tactical HUD Overlay (cached context & scratch vector)
      const ctx = hudCtx;
      if (ctx) {
        const w = hudCanvas.width;
        const h = hudCanvas.height;
        ctx.clearRect(0, 0, w, h);

        if (hideHudLabelsRef.current) {
          animId = requestAnimationFrame(animate);
          return;
        }

        // Project 3D world point to 2D screen pixel using scratch vector
        const project3D = (wx: number, wy: number, wz: number) => {
          tmpProjVec.set(wx, wy, wz);
          tmpProjVec.project(camera);
          tmpProjOut.x = (tmpProjVec.x * 0.5 + 0.5) * w;
          tmpProjOut.y = (-(tmpProjVec.y * 0.5) + 0.5) * h;
          tmpProjOut.visible = tmpProjVec.z < 1.0;
          return tmpProjOut;
        };

        // 1. Periapsis (Pe) & Apoapsis (Ap) Markers along Forward Trajectory (using cached values)
        // A nearly round orbit has no meaningful closest or farthest point
        const isOval = lastApoDist - lastPeriDist > (lastApoDist + lastPeriDist) * 0.03;
        if (showTrajRef.current && lastHasApsides && isOval) {
          const distanceText = (d: number) => (isSolarRef.current ? '' : ` (${d.toFixed(0)} AU)`);
          const pScr = project3D(lastPeriX, 0, lastPeriZ);
          if (pScr.visible) {
            ctx.fillStyle = '#22c55e';
            ctx.beginPath();
            ctx.arc(pScr.x, pScr.y, 4.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.font = 'bold 11px "Space Grotesk", "Noto Sans Devanagari", sans-serif';
            ctx.fillText(t('Closest') + distanceText(lastPeriDist), pScr.x + 7, pScr.y + 3);
          }

          const aScr = project3D(lastApoX, 0, lastApoZ);
          if (aScr.visible) {
            ctx.fillStyle = '#f43f5e';
            ctx.beginPath();
            ctx.arc(aScr.x, aScr.y, 4.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.font = 'bold 11px "Space Grotesk", "Noto Sans Devanagari", sans-serif';
            ctx.fillText(t('Farthest') + distanceText(lastApoDist), aScr.x + 7, aScr.y + 3);
          }
        }

        drawnLabels.length = 0;
        // 2. Planet Labels, Selection Reticles & Velocity Vectors
        for (let bIdx = 0; bIdx < currentBodies.length; bIdx++) {
          const b = currentBodies[bIdx];
          if (b.isDestroyed) continue;
          const vRad = getVisualRadius(b, isHero);
          const drawPos = getVisualPosition(b, currentBodies, isHero);
          const scr = project3D(drawPos.x, vRad * 1.15, drawPos.y);
          if (!scr.visible) continue;
          const scrX = scr.x;
          const scrY = scr.y;

          const centerScr = project3D(drawPos.x, 0, drawPos.y);
          if (!centerScr.visible) continue;
          const centerX = centerScr.x;
          const centerY = centerScr.y;

          // Velocity Vector Arrow
          if (showVelRef.current) {
            const vEnd = project3D(
              drawPos.x + b.velocity.x * 2.2,
              0,
              drawPos.y + b.velocity.y * 2.2
            );
            if (vEnd.visible) {
              ctx.strokeStyle = '#22c55e';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.moveTo(centerX, centerY);
              ctx.lineTo(vEnd.x, vEnd.y);
              ctx.stroke();
            }
          }

          // Selected Body Animated Target Reticle
          const isSel = b.id === selectedId;
          if (isSel) {
            ctx.save();
            ctx.strokeStyle = '#00f0ff';
            ctx.lineWidth = 1.8;
            ctx.setLineDash([5, 4]);
            ctx.beginPath();
            ctx.arc(centerX, centerY, 24, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }

          // Crisp Floating Pill Label (cached measureText width)
          const labelText = bodyName(b.name);
          ctx.font = isSel ? 'bold 12px "Space Grotesk", "Noto Sans Devanagari", sans-serif' : '500 11px "Space Grotesk", "Noto Sans Devanagari", sans-serif';
          const cacheKey = isSel ? `b:${labelText}` : `n:${labelText}`;
          let textW = labelWidthCache.get(cacheKey);
          if (textW === undefined) {
            textW = ctx.measureText(labelText).width;
            if (labelWidthCache.size > 128) labelWidthCache.clear();
            labelWidthCache.set(cacheKey, textW);
          }
          const pillX = scrX - textW / 2 - 8;
          const pillY = scrY - 22;
          // Skip a label that would cover another one, such as the Moon's beside Earth
          const covers = drawnLabels.some(
            (l) => pillX < l.x + l.w + 2 && l.x < pillX + textW! + 24 && Math.abs(pillY - l.y) < 19
          );
          if (covers && !isSel) continue;
          drawnLabels.push({ x: pillX, y: pillY, w: textW + 22 });

          ctx.fillStyle = isSel ? 'rgba(8, 51, 68, 0.88)' : 'rgba(2, 6, 23, 0.72)';
          ctx.strokeStyle = isSel ? '#00f0ff' : 'rgba(148, 163, 184, 0.3)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(pillX, pillY, textW + 22, 18, 6);
          ctx.fill();
          ctx.stroke();

          // Colored planet indicator dot
          ctx.fillStyle = b.color;
          ctx.beginPath();
          ctx.arc(pillX + 8, pillY + 9, 3.2, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = isSel ? '#ffffff' : '#e2e8f0';
          ctx.fillText(labelText, pillX + 15, pillY + 13);
        }

        // 3. Slingshot Aim Vector HUD
        if (isSlingshotRef.current && pState.slingshotStartWorld && pState.slingshotCurrWorld) {
          const sStart = project3D(pState.slingshotStartWorld.x, 0, pState.slingshotStartWorld.y);
          const sStartX = sStart.x;
          const sStartY = sStart.y;
          const sStartVis = sStart.visible;
          const sCurr = project3D(pState.slingshotCurrWorld.x, 0, pState.slingshotCurrWorld.y);

          if (sStartVis && sCurr.visible) {
            // Pull-back line
            ctx.strokeStyle = '#f43f5e';
            ctx.lineWidth = 2.2;
            ctx.setLineDash([5, 4]);
            ctx.beginPath();
            ctx.moveTo(sStartX, sStartY);
            ctx.lineTo(sCurr.x, sCurr.y);
            ctx.stroke();
            ctx.setLineDash([]);

            // Launch direction arrow
            const launchX = sStartX + (sStartX - sCurr.x);
            const launchY = sStartY + (sStartY - sCurr.y);
            ctx.strokeStyle = '#00f0ff';
            ctx.lineWidth = 2.8;
            ctx.beginPath();
            ctx.moveTo(sStartX, sStartY);
            ctx.lineTo(launchX, launchY);
            ctx.stroke();

            // Launch speed readout badge
            const speedVal =
              Math.hypot(
                pState.slingshotStartWorld.x - pState.slingshotCurrWorld.x,
                pState.slingshotStartWorld.y - pState.slingshotCurrWorld.y
              ) * 0.35;
            ctx.fillStyle = 'rgba(2, 6, 23, 0.9)';
            ctx.strokeStyle = '#00f0ff';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.roundRect(sStartX + 12, sStartY - 28, 118, 22, 6);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#00f0ff';
            ctx.font = 'bold 11px JetBrains Mono';
            ctx.fillText(`v = ${speedVal.toFixed(1)} km/s`, sStartX + 20, sStartY - 13);
          }
        }
      }

      animId = requestAnimationFrame(animate);
    };

    animId = requestAnimationFrame(animate);

    return () => {
      window.removeEventListener('resize', handleResize);
      cancelAnimationFrame(animId);

      for (const rec of bodyMeshes.values()) {
        disposeObjectResources(rec.group, sphereGeo);
        disposeObjectResources(rec.trailLine);
        disposeObjectResources(rec.plumbLine);
      }
      bodyMeshes.clear();
      for (const rec of orbitLines.values()) disposeObjectResources(rec.line);
      orbitLines.clear();

      for (const hzRec of hzMeshes.values()) {
        disposeObjectResources(hzRec.group);
      }
      hzMeshes.clear();

      for (const exp of activeExplosionsRef.current) {
        scene.remove(exp.group);
        disposeObjectResources(exp.group);
      }
      activeExplosionsRef.current = [];
      for (const { effect } of activeImpactsRef.current) {
        scene.remove(effect.group);
        disposeObjectResources(effect.group);
      }
      activeImpactsRef.current = [];

      disposeObjectResources(starField);
      disposeObjectResources(milkyWay);
      asteroidGeo.dispose();
      gridGeo.dispose();
      gridSurfaceMat.dispose();
      gridWireMat.dispose();
      ghostGeo.dispose();
      ghostMat.dispose();
      slingGeo.dispose();
      slingMat.dispose();
      rocheRingGeo.dispose();
      rocheRingMat.dispose();
      sphereGeo.dispose();

      renderer.dispose();
    };
  }, [engine, getVisualRadius, getVisualPosition]);

  // Pointer Down: Slingshot, 3D Orbit / Pan, or Multi-Touch Pinch
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const pointers = activePointersRef.current;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture is unavailable
    }

    const pState = pointerStateRef.current;

    // Two-finger pinch/pan mode on touch screens
    if (pointers.size === 2) {
      const pts = Array.from(pointers.values());
      pinchDistRef.current = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pState.lastX = (pts[0].x + pts[1].x) / 2;
      pState.lastY = (pts[0].y + pts[1].y) / 2;
      pState.isOrbiting = false;
      pState.isPanning = true;
      pState.slingshotStartWorld = null;
      pState.slingshotCurrWorld = null;
      return;
    }

    pinchDistRef.current = null;
    pState.startX = e.clientX;
    pState.startY = e.clientY;
    pState.lastX = e.clientX;
    pState.lastY = e.clientY;
    pState.movedDist = 0;

    if (isSlingshotActive && (e.pointerType === 'touch' || e.button === 0)) {
      const worldPt = raycastToOrbitalPlane(e.clientX, e.clientY);
      if (worldPt) {
        pState.slingshotStartWorld = worldPt;
        pState.slingshotCurrWorld = worldPt;
      }
      return;
    }

    if (e.button === 2 || e.button === 1 || e.shiftKey || dragModeRef.current === 'pan') {
      pState.isPanning = true;
    } else if (e.pointerType === 'touch' || e.button === 0) {
      pState.isOrbiting = true;
    }
  };

  // Pointer Move: Rotate 3D Camera, Pan, Pinch-Zoom, or Update Slingshot Vector
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const pointers = activePointersRef.current;
    if (pointers.has(e.pointerId)) {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    const pState = pointerStateRef.current;
    const cam = camSphericalRef.current;

    // Two-finger pinch-to-zoom & pan
    if (pointers.size === 2) {
      const pts = Array.from(pointers.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;

      if (pinchDistRef.current && dist > 0) {
        const scale = pinchDistRef.current / dist;
        cam.desiredDistance = Math.max(10.0, Math.min(1200.0, cam.desiredDistance * scale));
      }
      pinchDistRef.current = dist;

      const dx = midX - pState.lastX;
      const dy = midY - pState.lastY;
      pState.lastX = midX;
      pState.lastY = midY;
      if (cameraFollowRef.current) setCameraFollow(false);
      const panScale = cam.distance * 0.0015;
      const forwardX = -Math.sin(cam.yaw);
      const forwardZ = -Math.cos(cam.yaw);
      const rightX = Math.cos(cam.yaw);
      const rightZ = -Math.sin(cam.yaw);
      cam.desiredTarget.x -= (rightX * dx - forwardX * dy) * panScale;
      cam.desiredTarget.z -= (rightZ * dx - forwardZ * dy) * panScale;
      return;
    }

    const dx = e.clientX - pState.lastX;
    const dy = e.clientY - pState.lastY;
    pState.lastX = e.clientX;
    pState.lastY = e.clientY;
    pState.movedDist += Math.hypot(dx, dy);

    if (isSlingshotActive && pState.slingshotStartWorld) {
      const worldPt = raycastToOrbitalPlane(e.clientX, e.clientY);
      if (worldPt) {
        pState.slingshotCurrWorld = worldPt;
      }
      return;
    }

    if (pState.isOrbiting) {
      cam.desiredYaw -= dx * 0.0065;
      cam.desiredPitch = Math.max(0.08, Math.min(1.53, cam.desiredPitch + dy * 0.0065));
    } else if (pState.isPanning) {
      if (cameraFollowRef.current) setCameraFollow(false);
      const panScale = cam.distance * 0.0018;
      const forwardX = -Math.sin(cam.yaw);
      const forwardZ = -Math.cos(cam.yaw);
      const rightX = Math.cos(cam.yaw);
      const rightZ = -Math.sin(cam.yaw);

      cam.desiredTarget.x -= (rightX * dx - forwardX * dy) * panScale;
      cam.desiredTarget.z -= (rightZ * dx - forwardZ * dy) * panScale;
    }
  };

  // Pointer Up / Cancel: Launch Slingshot or Select Tapped/Clicked 3D Planet
  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const pointers = activePointersRef.current;
    pointers.delete(e.pointerId);
    if (pointers.size < 2) {
      pinchDistRef.current = null;
    }

    const pState = pointerStateRef.current;

    if (isSlingshotActive && pState.slingshotStartWorld && pState.slingshotCurrWorld) {
      const start = pState.slingshotStartWorld;
      const curr = pState.slingshotCurrWorld;
      const vel: Vector2D = {
        x: (start.x - curr.x) * 0.35,
        y: (start.y - curr.y) * 0.35,
      };
      onSlingshotLaunch(start, vel);
      pState.slingshotStartWorld = null;
      pState.slingshotCurrWorld = null;
      pState.isOrbiting = false;
      pState.isPanning = false;
      return;
    }

    // If user tapped/clicked without dragging, check if they hit a planet in 3D screen space
    if (
      pState.movedDist < 10 &&
      (e.pointerType === 'touch' || e.button === 0) &&
      cameraRef.current &&
      hudCanvasRef.current
    ) {
      const rect = hudCanvasRef.current.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const w = rect.width;
      const h = rect.height;

      let closestId: string | null = null;
      let minScreenDist = e.pointerType === 'touch' ? 42 : 34; // Slightly wider tap tolerance on touch

      for (const b of bodies) {
        if (b.isDestroyed) continue;
        const drawPos = getVisualPosition(b, bodies, heroScale);
        const v = new THREE.Vector3(drawPos.x, 0, drawPos.y);
        v.project(cameraRef.current);
        if (v.z >= 1.0) continue;
        const bx = (v.x * 0.5 + 0.5) * w;
        const by = (-(v.y * 0.5) + 0.5) * h;
        const d = Math.hypot(bx - sx, by - sy);
        if (d < minScreenDist) {
          minScreenDist = d;
          closestId = b.id;
        }
      }

      if (closestId) {
        onSelectBody(closestId);
      }
    }

    pState.isOrbiting = false;
    pState.isPanning = false;
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(e.pointerId);
    pinchDistRef.current = null;
    const pState = pointerStateRef.current;
    pState.isOrbiting = false;
    pState.isPanning = false;
    pState.slingshotStartWorld = null;
    pState.slingshotCurrWorld = null;
  };

  // Double-Click Planet: Smoothly Focus & Follow in 3D Close-Up
  const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!cameraRef.current || !hudCanvasRef.current) return;
    const rect = hudCanvasRef.current.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const w = hudCanvasRef.current.width;
    const h = hudCanvasRef.current.height;

    for (const b of bodies) {
      if (b.isDestroyed) continue;
      const drawPos = getVisualPosition(b, bodies, heroScale);
      const v = new THREE.Vector3(drawPos.x, 0, drawPos.y);
      v.project(cameraRef.current);
      if (v.z >= 1.0) continue;
      const bx = (v.x * 0.5 + 0.5) * w;
      const by = (-(v.y * 0.5) + 0.5) * h;
      if (Math.hypot(bx - sx, by - sy) < 38) {
        onSelectBody(b.id);
        setCameraFollow(true);
        setActiveCamPreset('closeup');
        frameCloseUp(b);
        break;
      }
    }
  };

  // Wheel Zoom
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const factor = e.deltaY > 0 ? 1.14 : 0.88;
    const cam = camSphericalRef.current;
    cam.desiredDistance = Math.max(10.0, Math.min(1200.0, cam.desiredDistance * factor));
  };

  return (
    <div
      data-tour="canvas-area"
      className={`relative w-full h-full overflow-hidden select-none touch-none ${
        isSlingshotActive ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
      }`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onDoubleClick={handleDoubleClick}
      onWheel={handleWheel}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* 1. Three.js WebGL 3D Viewport */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* 2. Projected 2D Tactical HUD Overlay Canvas */}
      <canvas
        ref={hudCanvasRef}
        className="absolute inset-0 w-full h-full pointer-events-none"
      />

      {/* 3. Slingshot Active Banner */}
      {isSlingshotActive && !hideBottomDock && (
        <div className="absolute bottom-[8.25rem] lg:bottom-auto lg:top-20 left-2 right-16 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-auto max-w-md mx-auto z-20 pointer-events-none flex items-center justify-center gap-2 px-3 py-1.5 sm:py-2 rounded-2xl sm:rounded-full bg-cyan-950/95 border border-cyan-400/60 shadow-[0_0_25px_rgba(0,240,255,0.35)] lg:backdrop-blur-md">
          <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-cyan-300 animate-spin shrink-0" aria-hidden="true" />
          <span className="text-[11px] sm:text-xs font-semibold text-cyan-100 text-center">
            {t('Slingshot is on: pull back, then let go to launch!')}
          </span>
        </div>
      )}

      {/* 3b. Floating Right-Side Touch Zoom & Pan Controls (Easy 1-Thumb Mobile Control) */}
      {!hideBottomDock && (
        <div
          data-tour="zoom-pan"
          className="absolute right-2.5 bottom-44 sm:bottom-36 lg:bottom-24 z-20 flex flex-col gap-1.5 bg-slate-950/85 border border-slate-800/90 p-1.5 rounded-2xl shadow-xl"
          onMouseDown={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => {
              const cam = camSphericalRef.current;
              cam.desiredDistance = Math.max(10.0, cam.desiredDistance * 0.72);
            }}
            aria-label={t('Zoom In')}
            className="p-2 rounded-xl bg-slate-900/90 text-cyan-300 hover:bg-slate-800 active:scale-95 transition"
            title={t('Zoom In')}
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              const cam = camSphericalRef.current;
              cam.desiredDistance = Math.min(1200.0, cam.desiredDistance * 1.38);
            }}
            aria-label={t('Zoom Out')}
            className="p-2 rounded-xl bg-slate-900/90 text-cyan-300 hover:bg-slate-800 active:scale-95 transition"
            title={t('Zoom Out')}
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setDragMode((prev) => (prev === 'orbit' ? 'pan' : 'orbit'))}
            aria-label={t('Toggle Pan Mode')}
            className={`p-2 rounded-xl active:scale-95 transition ${
              dragMode === 'pan'
                ? 'bg-cyan-500 text-slate-950 font-bold shadow-md shadow-cyan-500/30'
                : 'bg-slate-900/90 text-slate-300 hover:bg-slate-800'
            }`}
            title={dragMode === 'pan' ? t('1-Finger Pan Active (Tap for Orbit)') : t('Switch to 1-Finger Pan')}
          >
            <Hand className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 4. Bottom-Center 3D Camera & Quick Planet Follow Dock */}
      {!hideBottomDock && (
      <div
        className="absolute bottom-2 left-2 right-2 lg:left-1/2 lg:right-auto lg:-translate-x-1/2 lg:w-auto lg:max-w-[calc(100vw-35rem)] z-20 flex flex-col items-center gap-1.5 sm:gap-2 safe-bottom-inset"
        onMouseDown={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {/* Quick Planet Selector & Camera Lock Strip */}
        {bodies.length > 0 && (
          <div
            data-tour="bodies-strip"
            role="region"
            aria-label={t('Celestial bodies quick selector')}
            tabIndex={0}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-slate-950/95 lg:bg-slate-950/88 lg:backdrop-blur-md border border-slate-800/90 rounded-2xl shadow-2xl overflow-x-auto touch-pan-x no-scrollbar w-full lg:w-auto max-w-full"
          >
            <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 mr-0.5 flex items-center gap-1 shrink-0">
              <Focus className="w-3 h-3 text-cyan-400" aria-hidden="true" /> {t('Bodies:')}
            </span>
            {bodies
              .filter((b) => !b.isDestroyed)
              .slice(0, 12)
              .map((b) => {
                const isSel = b.id === selectedBodyId;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      onSelectBody(b.id);
                      camSphericalRef.current.desiredTarget.set(b.position.x, 0, b.position.y);
                      if (cameraFollow) frameCloseUp(b);
                    }}
                    onDoubleClick={() => {
                      onSelectBody(b.id);
                      setCameraFollow(true);
                      setActiveCamPreset('closeup');
                      frameCloseUp(b);
                    }}
                    className={`shrink-0 flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-medium transition-all ${
                      isSel
                        ? 'bg-cyan-500/25 text-white border border-cyan-400 shadow-[0_0_12px_rgba(0,240,255,0.3)]'
                        : 'bg-slate-900/80 text-slate-300 border border-slate-800 hover:border-slate-600 hover:text-white'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: b.color }}
                    />
                    <span className="truncate max-w-[80px]">{bodyName(b.name)}</span>
                  </button>
                );
              })}
          </div>
        )}

        {/* 3D Camera Angles & Scale Controls */}
        <div
          data-tour="camera-presets"
          className="flex flex-wrap items-center justify-center gap-1 px-2 sm:px-3 py-1.5 bg-slate-950/95 lg:bg-slate-950/88 lg:backdrop-blur-md border border-slate-800/90 rounded-2xl shadow-2xl text-[11px] sm:text-xs w-full lg:w-auto"
        >
          <span className="hidden sm:flex text-[10px] font-mono uppercase tracking-wider text-slate-400 mr-1 items-center gap-1 shrink-0">
            <Camera className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" /> {t('3D View:')}
          </span>

          <button
            type="button"
            onClick={() => applyCameraPreset('cinema')}
            className={`px-2 sm:px-2.5 py-1 rounded-xl font-medium transition flex items-center gap-1 whitespace-nowrap ${
              activeCamPreset === 'cinema' && !cameraFollow
                ? 'bg-cyan-500 text-slate-950 font-bold shadow-md shadow-cyan-500/30'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
            title={t('See everything at once')}
          >
            <Move3d className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="sm:hidden">{t('All')}</span>
            <span className="hidden sm:inline">{t('Overview')}</span>
          </button>

          <button
            type="button"
            onClick={() => applyCameraPreset('funnel')}
            className={`px-2 sm:px-2.5 py-1 rounded-xl font-medium transition flex items-center gap-1 whitespace-nowrap ${
              activeCamPreset === 'funnel' && !cameraFollow
                ? 'bg-cyan-500 text-slate-950 font-bold shadow-md shadow-cyan-500/30'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
            title={t('See from the side how heavy objects bend space')}
          >
            <Layers className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="sm:hidden">{t('Gravity')}</span>
            <span className="hidden sm:inline">{t('See Gravity')}</span>
          </button>

          <button
            type="button"
            onClick={() => applyCameraPreset('top')}
            className={`px-2 sm:px-2.5 py-1 rounded-xl font-medium transition flex items-center gap-1 whitespace-nowrap ${
              activeCamPreset === 'top' && !cameraFollow
                ? 'bg-cyan-500 text-slate-950 font-bold shadow-md shadow-cyan-500/30'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
            title={t('Look straight down, like a map')}
          >
            <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="sm:hidden">{t('Top')}</span>
            <span className="hidden sm:inline">{t('Top Map')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !cameraFollow;
              setCameraFollow(next);
              if (next) {
                setActiveCamPreset('closeup');
                const sel =
                  bodies.find((b) => b.id === selectedBodyId) || bodies[3] || bodies[0];
                if (sel) frameCloseUp(sel);
              }
            }}
            className={`px-2 sm:px-2.5 py-1 rounded-xl font-medium transition flex items-center gap-1 whitespace-nowrap ${
              cameraFollow
                ? 'bg-fuchsia-500 text-white font-bold shadow-md shadow-fuchsia-500/30'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
            title={t('Lock 3D camera onto selected planet and zoom in close')}
          >
            <Eye className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="sm:hidden">{cameraFollow ? t('Following') : t('Follow')}</span>
            <span className="hidden sm:inline">{cameraFollow ? t('Following Planet') : t('Follow Selected')}</span>
          </button>

          <div className="hidden sm:block w-[1px] h-4 bg-slate-800 mx-0.5" />

          <button
            type="button"
            onClick={() => setHeroScale((prev) => !prev)}
            className={`px-2 sm:px-2.5 py-1 rounded-xl font-mono text-[11px] transition flex items-center gap-1 whitespace-nowrap ${
              heroScale
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                : 'bg-slate-900 text-slate-400 border border-slate-800'
            }`}
            title={t('Draw planets bigger so they are easy to see, or smaller')}
          >
            <Maximize2 className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span className="sm:hidden">{heroScale ? t('Big') : t('Small')}</span>
            <span className="hidden sm:inline">{heroScale ? t('Planets: Big') : t('Planets: Small')}</span>
          </button>
        </div>
      </div>
      )}
    </div>
  );
}));

SpacetimeCanvas.displayName = 'SpacetimeCanvas';
