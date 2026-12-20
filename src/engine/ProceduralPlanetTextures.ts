// ============================================================================
// CosmoForge Web: Procedural 3D Planet & Star Texture Generator
// Generates Equirectangular Albedo, Bump, Cloud, and Ring Textures for Three.js
// ============================================================================

import * as THREE from 'three';
import { BodyType } from '../types';

export interface PlanetTextureBundle {
  map: THREE.CanvasTexture;
  bumpMap?: THREE.CanvasTexture;
  cloudsMap?: THREE.CanvasTexture;
  emissiveMap?: THREE.CanvasTexture;
}

const textureCache = new Map<string, PlanetTextureBundle>();
let ringTextureCache: THREE.CanvasTexture | null = null;
let glowSpriteTextureCache: THREE.CanvasTexture | null = null;

function isMobileViewport(): boolean {
  return typeof window !== 'undefined' && window.innerWidth < 1024;
}

// Fast deterministic integer/bitwise hash (Wang-style) — zero Math.sin() overhead
function hash2D(x: number, y: number, seed: number = 42): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) * 2.3283064365386963e-10; // divide by 2^32
}

function smoothNoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3.0 - 2.0 * fx);
  const uy = fy * fy * (3.0 - 2.0 * fy);

  const a = hash2D(ix, iy, seed);
  const b = hash2D(ix + 1, iy, seed);
  const c = hash2D(ix, iy + 1, seed);
  const d = hash2D(ix + 1, iy + 1, seed);

  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number, octaves: number = 4, seed: number = 42): number {
  let value = 0.0;
  let amplitude = 0.5;
  let frequency = 1.0;
  for (let i = 0; i < octaves; i++) {
    value += amplitude * smoothNoise(x * frequency, y * frequency, seed + i * 19);
    frequency *= 2.03;
    amplitude *= 0.5;
  }
  return value;
}

/**
 * Generates or retrieves cached 3D procedural textures for a celestial body.
 */
export function getPlanetTextures(
  id: string,
  type: BodyType,
  baseColor: string
): PlanetTextureBundle {
  const lowerId = id.toLowerCase();
  const mobile = isMobileViewport();
  const isSmallBody = type === 'moon' || type === 'asteroid';
  const useLowRes = mobile || isSmallBody;
  const resTag = useLowRes ? 'lo' : 'hi';

  const isEarth = type === 'terrestrial' && (lowerId.includes('earth') || baseColor === '#38bdf8');
  const isMars = !isEarth && (lowerId.includes('mars') || baseColor === '#ef4444');
  const isVenus = !isEarth && !isMars && lowerId.includes('venus');
  const isSaturn = type === 'gas_giant' && (lowerId.includes('saturn') || baseColor === '#fde047');
  const isBlueStar = (type === 'star' || type === 'hypergiant') && (type === 'hypergiant' || baseColor === '#3b82f6');

  // Cache by archetype + color/resolution so switching modes reuses textures instantly
  let key: string;
  if (type === 'spacecraft') {
    key = `spacecraft_${baseColor}`;
  } else if (isEarth) {
    key = `earth_${resTag}`;
  } else if (isMars) {
    key = `mars_${resTag}`;
  } else if (isVenus) {
    key = `venus_${resTag}`;
  } else if (type === 'gas_giant') {
    key = isSaturn ? `saturn_${resTag}` : `jupiter_${baseColor}_${resTag}`;
  } else if (type === 'star' || type === 'hypergiant') {
    key = `star_${isBlueStar ? 'blue' : 'yellow'}_${resTag}`;
  } else {
    key = `rocky_${type}_${baseColor}_${resTag}`;
  }

  const cached = textureCache.get(key);
  if (cached) {
    return cached;
  }

  const width = useLowRes ? 256 : 512;
  const height = useLowRes ? 128 : 256;

  // 0. SPACECRAFT (uses metallic 3D geometry materials, no equirectangular FBM needed)
  if (type === 'spacecraft') {
    const canvas = document.createElement('canvas');
    canvas.width = 4;
    canvas.height = 4;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = baseColor || '#fbbf24';
    ctx.fillRect(0, 0, 4, 4);
    const map = new THREE.CanvasTexture(canvas);
    map.needsUpdate = true;
    const bundle: PlanetTextureBundle = { map };
    textureCache.set(key, bundle);
    return bundle;
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  let bumpMap: THREE.CanvasTexture | undefined;
  let cloudsMap: THREE.CanvasTexture | undefined;
  let emissiveMap: THREE.CanvasTexture | undefined;

  // 1. EARTH-LIKE / TERRESTRIAL PLANET
  if (isEarth) {
    const imgData = ctx.createImageData(width, height);
    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = width;
    bumpCanvas.height = height;
    const bumpCtx = bumpCanvas.getContext('2d')!;
    const bumpData = bumpCtx.createImageData(width, height);

    const emissiveCanvas = document.createElement('canvas');
    emissiveCanvas.width = width;
    emissiveCanvas.height = height;
    const emissiveCtx = emissiveCanvas.getContext('2d')!;
    const emissiveImg = emissiveCtx.createImageData(width, height);

    const elevOctaves = useLowRes ? 4 : 6;
    const moistureOctaves = useLowRes ? 3 : 4;
    const cloudOctaves = useLowRes ? 3 : 5;

    for (let y = 0; y < height; y++) {
      const v = y / height;
      const lat = Math.abs(v - 0.5) * 2.0; // 0 at equator, 1 at poles

      for (let x = 0; x < width; x++) {
        const u = x / width;
        const idx = (y * width + x) * 4;

        // Seamless horizontal wrapping approximation
        const angle = u * Math.PI * 2;
        const nx = Math.cos(angle) * 2.2 + 3.0;
        const ny = Math.sin(angle) * 2.2 + v * 4.5;
        const elev = fbm(nx, ny, elevOctaves, 101);

        // Polar ice caps
        if (lat > 0.82 - elev * 0.12) {
          imgData.data[idx] = 240;
          imgData.data[idx + 1] = 248;
          imgData.data[idx + 2] = 255;
          imgData.data[idx + 3] = 255;
          bumpData.data[idx] = bumpData.data[idx + 1] = bumpData.data[idx + 2] = 180;
          bumpData.data[idx + 3] = 255;
        } else if (elev < 0.49) {
          // Deep & Shallow Oceans
          const depth = elev / 0.49;
          imgData.data[idx] = Math.floor(8 + depth * 28);
          imgData.data[idx + 1] = Math.floor(45 + depth * 110);
          imgData.data[idx + 2] = Math.floor(115 + depth * 125);
          imgData.data[idx + 3] = 255;
          bumpData.data[idx] = bumpData.data[idx + 1] = bumpData.data[idx + 2] = 40;
          bumpData.data[idx + 3] = 255;
        } else {
          // Continents: Forests, Savannas, Mountains
          const landH = (elev - 0.49) / 0.51;
          const moisture = fbm(nx * 2.0, ny * 2.0, moistureOctaves, 303);

          let r = 34;
          let g = 125;
          let b = 55;

          if (landH > 0.58) {
            // High Alpine Mountains
            r = 145 + landH * 90;
            g = 140 + landH * 90;
            b = 135 + landH * 95;
          } else if (moisture < 0.42 && lat < 0.55) {
            // Deserts / Sahara tones
            r = 198;
            g = 162;
            b = 98;
          } else {
            // Lush Forests & Plains
            r = 28 + landH * 60;
            g = 115 + moisture * 55;
            b = 42 + landH * 30;
          }

          imgData.data[idx] = Math.min(255, Math.floor(r));
          imgData.data[idx + 1] = Math.min(255, Math.floor(g));
          imgData.data[idx + 2] = Math.min(255, Math.floor(b));
          imgData.data[idx + 3] = 255;

          const bumpVal = Math.min(255, Math.floor(100 + landH * 155));
          bumpData.data[idx] = bumpData.data[idx + 1] = bumpData.data[idx + 2] = bumpVal;
          bumpData.data[idx + 3] = 255;

          // City lights cluster on coastal/lowland areas
          const cityNoise = hash2D(x >> 1, y >> 1, 777);
          if (landH < 0.25 && cityNoise > 0.91 && lat < 0.65) {
            emissiveImg.data[idx] = 255;
            emissiveImg.data[idx + 1] = 200;
            emissiveImg.data[idx + 2] = 110;
            emissiveImg.data[idx + 3] = 255;
          }
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
    bumpCtx.putImageData(bumpData, 0, 0);
    emissiveCtx.putImageData(emissiveImg, 0, 0);

    bumpMap = new THREE.CanvasTexture(bumpCanvas);
    bumpMap.wrapS = THREE.RepeatWrapping;
    bumpMap.wrapT = THREE.ClampToEdgeWrapping;
    bumpMap.needsUpdate = true;

    emissiveMap = new THREE.CanvasTexture(emissiveCanvas);
    emissiveMap.needsUpdate = true;

    // Generate Cloud Layer Texture
    const cloudCanvas = document.createElement('canvas');
    cloudCanvas.width = width;
    cloudCanvas.height = height;
    const cloudCtx = cloudCanvas.getContext('2d')!;
    const cloudImg = cloudCtx.createImageData(width, height);

    for (let y = 0; y < height; y++) {
      const v = y / height;
      for (let x = 0; x < width; x++) {
        const u = x / width;
        const idx = (y * width + x) * 4;
        const angle = u * Math.PI * 2;
        const nx = Math.cos(angle) * 3.0 + 7.0;
        const ny = Math.sin(angle) * 3.0 + v * 6.0;
        const cVal = fbm(nx, ny, cloudOctaves, 509);
        const alpha = cVal > 0.52 ? Math.min(230, Math.floor(((cVal - 0.52) / 0.48) * 255)) : 0;
        cloudImg.data[idx] = 255;
        cloudImg.data[idx + 1] = 255;
        cloudImg.data[idx + 2] = 255;
        cloudImg.data[idx + 3] = alpha;
      }
    }
    cloudCtx.putImageData(cloudImg, 0, 0);
    cloudsMap = new THREE.CanvasTexture(cloudCanvas);
    cloudsMap.needsUpdate = true;
  }
  // 2. MARS (Red Rusty Planet with Canyons & Polar Caps)
  else if (isMars) {
    const imgData = ctx.createImageData(width, height);
    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = width;
    bumpCanvas.height = height;
    const bumpCtx = bumpCanvas.getContext('2d')!;
    const bumpData = bumpCtx.createImageData(width, height);
    const octaves = useLowRes ? 3 : 5;

    for (let y = 0; y < height; y++) {
      const v = y / height;
      const lat = Math.abs(v - 0.5) * 2.0;
      for (let x = 0; x < width; x++) {
        const u = x / width;
        const idx = (y * width + x) * 4;
        const n = fbm(u * 6.0, v * 4.0, octaves, 202);

        if (lat > 0.88 - n * 0.08) {
          imgData.data[idx] = 245;
          imgData.data[idx + 1] = 235;
          imgData.data[idx + 2] = 230;
          imgData.data[idx + 3] = 255;
        } else {
          imgData.data[idx] = Math.floor(155 + n * 85);
          imgData.data[idx + 1] = Math.floor(52 + n * 58);
          imgData.data[idx + 2] = Math.floor(28 + n * 35);
          imgData.data[idx + 3] = 255;
        }
        const bVal = Math.floor(n * 255);
        bumpData.data[idx] = bumpData.data[idx + 1] = bumpData.data[idx + 2] = bVal;
        bumpData.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(imgData, 0, 0);
    bumpCtx.putImageData(bumpData, 0, 0);
    bumpMap = new THREE.CanvasTexture(bumpCanvas);
    bumpMap.wrapS = THREE.RepeatWrapping;
    bumpMap.wrapT = THREE.ClampToEdgeWrapping;
    bumpMap.needsUpdate = true;
  }
  // 3. VENUS (Dense Golden Sulfuric Cloud Bands)
  else if (isVenus) {
    const imgData = ctx.createImageData(width, height);
    const octaves = useLowRes ? 3 : 5;
    for (let y = 0; y < height; y++) {
      const v = y / height;
      const vSwirl = Math.sin(v * 6.0) * 0.5;
      for (let x = 0; x < width; x++) {
        const u = x / width;
        const idx = (y * width + x) * 4;
        const swirl = fbm(u * 4.0 + vSwirl, v * 8.0, octaves, 808);
        imgData.data[idx] = Math.floor(215 + swirl * 38);
        imgData.data[idx + 1] = Math.floor(175 + swirl * 50);
        imgData.data[idx + 2] = Math.floor(105 + swirl * 45);
        imgData.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(imgData, 0, 0);
  }
  // 4. GAS GIANTS (Jupiter & Saturn Zonal Bands + Great Red Spot)
  else if (type === 'gas_giant') {
    const imgData = ctx.createImageData(width, height);
    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = width;
    bumpCanvas.height = height;
    const bumpCtx = bumpCanvas.getContext('2d')!;
    const bumpData = bumpCtx.createImageData(width, height);
    const octaves = useLowRes ? 3 : 4;

    for (let y = 0; y < height; y++) {
      const v = y / height;
      for (let x = 0; x < width; x++) {
        const u = x / width;
        const idx = (y * width + x) * 4;

        const turbulence = fbm(u * 8.0, v * 16.0, octaves, isSaturn ? 412 : 312) * 0.06;
        const bandPhase = Math.sin((v + turbulence) * Math.PI * (isSaturn ? 14.0 : 22.0));
        const secondaryBand = Math.cos((v - turbulence * 0.5) * Math.PI * 9.0);

        let r: number, g: number, b: number;
        if (isSaturn) {
          r = 225 + bandPhase * 22 + secondaryBand * 10;
          g = 195 + bandPhase * 25 + secondaryBand * 12;
          b = 130 + bandPhase * 20;
        } else {
          // Jupiter rich bands (cream, orange, rust, brown)
          r = 205 + bandPhase * 42 + secondaryBand * 15;
          g = 145 + bandPhase * 45 + secondaryBand * 20;
          b = 95 + bandPhase * 35;

          // Great Red Spot at (u=0.62, v=0.64)
          const dx = (u - 0.62) * 2.5;
          const dy = (v - 0.64) * 6.5;
          const spotDistSq = dx * dx + dy * dy;
          if (spotDistSq < 0.0484) {
            const blend = 1.0 - Math.sqrt(spotDistSq) / 0.22;
            r = r * (1 - blend) + 225 * blend;
            g = g * (1 - blend) + 72 * blend;
            b = b * (1 - blend) + 45 * blend;
          }
        }

        imgData.data[idx] = Math.min(255, Math.max(0, Math.floor(r)));
        imgData.data[idx + 1] = Math.min(255, Math.max(0, Math.floor(g)));
        imgData.data[idx + 2] = Math.min(255, Math.max(0, Math.floor(b)));
        imgData.data[idx + 3] = 255;

        const bVal = Math.floor(128 + bandPhase * 40);
        bumpData.data[idx] = bumpData.data[idx + 1] = bumpData.data[idx + 2] = bVal;
        bumpData.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(imgData, 0, 0);
    bumpCtx.putImageData(bumpData, 0, 0);
    bumpMap = new THREE.CanvasTexture(bumpCanvas);
    bumpMap.wrapS = THREE.RepeatWrapping;
    bumpMap.wrapT = THREE.ClampToEdgeWrapping;
    bumpMap.needsUpdate = true;
  }
  // 5. STARS & HYPERGIANTS (Solar Granulation & Glowing Plasma)
  else if (type === 'star' || type === 'hypergiant') {
    const imgData = ctx.createImageData(width, height);
    const octaves = useLowRes ? 3 : 5;

    for (let y = 0; y < height; y++) {
      const v = y / height;
      for (let x = 0; x < width; x++) {
        const u = x / width;
        const idx = (y * width + x) * 4;
        const plasma = fbm(u * 12.0, v * 8.0, octaves, 999);
        const cells = Math.abs(Math.sin(plasma * Math.PI * 4.0));

        if (isBlueStar) {
          imgData.data[idx] = Math.floor(90 + cells * 165);
          imgData.data[idx + 1] = Math.floor(170 + cells * 85);
          imgData.data[idx + 2] = 255;
        } else {
          imgData.data[idx] = 255;
          imgData.data[idx + 1] = Math.floor(140 + cells * 115);
          imgData.data[idx + 2] = Math.floor(20 + cells * 160);
        }
        imgData.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(imgData, 0, 0);
  }
  // 6. ROCKY MOONS, MERCURY & ASTEROIDS (Cratered Regolith)
  else {
    const imgData = ctx.createImageData(width, height);
    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = width;
    bumpCanvas.height = height;
    const bumpCtx = bumpCanvas.getContext('2d')!;
    const bumpData = bumpCtx.createImageData(width, height);
    const octaves = useLowRes ? 3 : 5;

    // Generate deterministic craters
    const craterCount = useLowRes ? 28 : 45;
    const craters: { u: number; v: number; r: number; rSq: number }[] = [];
    for (let c = 0; c < craterCount; c++) {
      const r = 0.02 + hash2D(c, 3, 55) * 0.06;
      craters.push({
        u: hash2D(c, 1, 55),
        v: 0.1 + hash2D(c, 2, 55) * 0.8,
        r,
        rSq: r * r,
      });
    }

    for (let y = 0; y < height; y++) {
      const v = y / height;
      for (let x = 0; x < width; x++) {
        const u = x / width;
        const idx = (y * width + x) * 4;
        let n = fbm(u * 8.0, v * 6.0, octaves, 606);

        // Superimpose crater bowls and raised rims
        for (let c = 0; c < craterCount; c++) {
          const cr = craters[c];
          const dv = (v - cr.v) * 0.6;
          if (Math.abs(dv) >= cr.r) continue;
          const absDu = Math.abs(u - cr.u);
          const du = absDu < 0.5 ? absDu : 1.0 - absDu;
          if (du >= cr.r) continue;
          const dSq = du * du + dv * dv;
          if (dSq < cr.rSq) {
            const norm = Math.sqrt(dSq) / cr.r;
            if (norm > 0.78) {
              n += 0.18 * (1.0 - (norm - 0.78) / 0.22); // Raised crater rim
            } else {
              n -= 0.22 * (1.0 - norm / 0.78); // Depressed crater floor
            }
          }
        }

        const shade = Math.min(245, Math.max(35, Math.floor(95 + n * 135)));
        imgData.data[idx] = shade;
        imgData.data[idx + 1] = shade + 3;
        imgData.data[idx + 2] = shade + 8;
        imgData.data[idx + 3] = 255;

        bumpData.data[idx] = bumpData.data[idx + 1] = bumpData.data[idx + 2] = shade;
        bumpData.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(imgData, 0, 0);
    bumpCtx.putImageData(bumpData, 0, 0);
    bumpMap = new THREE.CanvasTexture(bumpCanvas);
    bumpMap.wrapS = THREE.RepeatWrapping;
    bumpMap.wrapT = THREE.ClampToEdgeWrapping;
    bumpMap.needsUpdate = true;
  }

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.needsUpdate = true;

  const bundle: PlanetTextureBundle = { map, bumpMap, cloudsMap, emissiveMap };
  textureCache.set(key, bundle);
  return bundle;
}

/**
 * Generates radial concentric ring texture with Cassini Division for Saturn / Roche rings.
 */
export function getPlanetaryRingTexture(): THREE.CanvasTexture {
  if (ringTextureCache) return ringTextureCache;

  const size = isMobileViewport() ? 256 : 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = size / 2;

  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const rNorm = Math.sqrt(dx * dx + dy * dy) / maxR;
      const idx = (y * size + x) * 4;

      if (rNorm < 0.42 || rNorm > 0.98) {
        img.data[idx + 3] = 0;
        continue;
      }

      const t = (rNorm - 0.42) / 0.56; // 0 (inner) to 1 (outer)
      // Cassini division gap around t = 0.65..0.71
      const cassiniGap = t > 0.64 && t < 0.71 ? 0.12 : 1.0;
      const enckeGap = t > 0.87 && t < 0.89 ? 0.25 : 1.0;
      const fineBands = 0.65 + 0.35 * Math.sin(t * 95.0) * Math.cos(t * 37.0);

      const alpha = Math.floor(215 * cassiniGap * enckeGap * fineBands * Math.sin(t * Math.PI));
      img.data[idx] = Math.floor(245 - t * 35);
      img.data[idx + 1] = Math.floor(220 - t * 40);
      img.data[idx + 2] = Math.floor(165 - t * 30);
      img.data[idx + 3] = Math.max(0, Math.min(255, alpha));
    }
  }
  ctx.putImageData(img, 0, 0);

  ringTextureCache = new THREE.CanvasTexture(canvas);
  ringTextureCache.needsUpdate = true;
  return ringTextureCache;
}

/**
 * Soft radial glow sprite texture for stellar coronas, flares, and accretion bloom.
 */
export function getGlowSpriteTexture(): THREE.CanvasTexture {
  if (glowSpriteTextureCache) return glowSpriteTextureCache;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.2, 'rgba(255, 240, 200, 0.85)');
  grad.addColorStop(0.5, 'rgba(255, 180, 80, 0.35)');
  grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  glowSpriteTextureCache = new THREE.CanvasTexture(canvas);
  glowSpriteTextureCache.needsUpdate = true;
  return glowSpriteTextureCache;
}
