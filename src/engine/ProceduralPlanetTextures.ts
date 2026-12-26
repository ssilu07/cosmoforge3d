// ============================================================================
// CosmoForge Web: Procedural 3D Planet & Star Texture Generator
// Seamless equirectangular surfaces sampled from 3D noise on the unit sphere
// ============================================================================

import * as THREE from 'three';
import { BodyType } from '../types';
import { CITIES, createLandSampler, DESERTS, MOUNTAINS } from './earthMap';

export interface PlanetTextureBundle {
  map: THREE.CanvasTexture;
  bumpMap?: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
  cloudsMap?: THREE.CanvasTexture;
  emissiveMap?: THREE.CanvasTexture;
}

type RGB = [number, number, number];
type Surface = 'earth' | 'ocean_world' | 'mars' | 'venus' | 'jupiter' | 'saturn' | 'uranus' | 'neptune' | 'star' | 'moon' | 'mercury' | 'dwarf' | 'ice' | 'rock';

const textureCache = new Map<string, PlanetTextureBundle>();
const singleCache = new Map<string, THREE.CanvasTexture>();

function isMobileViewport(): boolean {
  return typeof window !== 'undefined' && window.innerWidth < 1024;
}

// --- Noise -------------------------------------------------------------------

function hash(n: number, seed: number): number {
  let h = (Math.imul(n | 0, 374761393) + Math.imul(seed | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Precomputed random lattice: 3D noise becomes eight array reads per octave
const LATTICE = (() => {
  const values = new Float32Array(32 * 32 * 32);
  for (let i = 0; i < values.length; i++) values[i] = hash(i, 42);
  return values;
})();

function noise3(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  let fx = x - ix;
  let fy = y - iy;
  let fz = z - iz;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  fz = fz * fz * (3 - 2 * fz);
  const x0 = ix & 31;
  const x1 = (ix + 1) & 31;
  const y0 = (iy & 31) << 5;
  const y1 = ((iy + 1) & 31) << 5;
  const z0 = (iz & 31) << 10;
  const z1 = ((iz + 1) & 31) << 10;
  const a = LATTICE[z0 + y0 + x0] + (LATTICE[z0 + y0 + x1] - LATTICE[z0 + y0 + x0]) * fx;
  const b = LATTICE[z0 + y1 + x0] + (LATTICE[z0 + y1 + x1] - LATTICE[z0 + y1 + x0]) * fx;
  const c = LATTICE[z1 + y0 + x0] + (LATTICE[z1 + y0 + x1] - LATTICE[z1 + y0 + x0]) * fx;
  const d = LATTICE[z1 + y1 + x0] + (LATTICE[z1 + y1 + x1] - LATTICE[z1 + y1 + x0]) * fx;
  const e = a + (b - a) * fy;
  return e + (c + (d - c) * fy - e) * fz;
}

/** Fractal noise, normalised to roughly 0..1 with a mean of 0.5. */
function fbm(x: number, y: number, z: number, octaves: number): number {
  let sum = 0;
  let amp = 0.5;
  let total = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise3(x, y, z);
    total += amp;
    amp *= 0.5;
    x = x * 2.03 + 11.3;
    y = y * 2.03 + 7.9;
    z = z * 2.03 + 3.7;
  }
  return sum / total;
}

// --- Helpers -----------------------------------------------------------------

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const smoothstep = (a: number, b: number, v: number): number => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const blend = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

/** Strength (0..1) of the strongest soft ellipse covering a point. */
function regionWeight(regions: number[][], lon: number, lat: number): number {
  let best = 0;
  for (const [cLon, cLat, rLon, rLat] of regions) {
    const dx = (lon - cLon) / rLon;
    const dy = (lat - cLat) / rLat;
    const d = dx * dx + dy * dy;
    if (d < 4) best = Math.max(best, Math.exp(-d));
  }
  return best;
}

/** Pixel layer that uploads as a wrapping sphere texture. */
class Layer {
  private readonly canvas = document.createElement('canvas');
  private readonly ctx: CanvasRenderingContext2D;
  private readonly image: ImageData;
  private texture: THREE.CanvasTexture | null = null;

  /** `placeholder` is what the texture shows until its pixels have been painted. */
  constructor(width: number, height: number, placeholder?: string) {
    this.canvas.width = width;
    this.canvas.height = height;
    this.ctx = this.canvas.getContext('2d')!;
    this.image = this.ctx.createImageData(width, height);
    if (placeholder) {
      this.ctx.fillStyle = placeholder;
      this.ctx.fillRect(0, 0, width, height);
    }
  }

  set(i: number, r: number, g: number, b: number, alpha = 255): void {
    const d = this.image.data;
    d[i * 4] = r;
    d[i * 4 + 1] = g;
    d[i * 4 + 2] = b;
    d[i * 4 + 3] = alpha;
  }

  grey(i: number, value01: number): void {
    const v = value01 * 255;
    this.set(i, v, v, v);
  }

  /** Colour layers are sRGB; bump and roughness layers are plain data. */
  toTexture(isColor: boolean): THREE.CanvasTexture {
    const tex = new THREE.CanvasTexture(this.canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    this.texture = tex;
    return tex;
  }

  /** Publishes the painted pixels, re-uploading the texture if it is already in use. */
  commit(): void {
    this.ctx.putImageData(this.image, 0, 0);
    if (this.texture) this.texture.needsUpdate = true;
  }
}

// Painting every planet at once would freeze the app on launch, so rows are painted in short
// slices between frames and each texture appears when it is complete.
const SLICE_MS = 8;
const paintQueue: { nextRow: (row: number) => void; row: number; rows: number; layers: Layer[] }[] = [];
let paintScheduled = false;

function runPaintSlice(): void {
  paintScheduled = false;
  const deadline = performance.now() + SLICE_MS;
  while (paintQueue.length > 0 && performance.now() < deadline) {
    const job = paintQueue[0];
    job.nextRow(job.row++);
    if (job.row >= job.rows) {
      job.layers.forEach((layer) => layer.commit());
      paintQueue.shift();
    }
  }
  schedulePaint();
}

function schedulePaint(): void {
  if (paintScheduled || paintQueue.length === 0) return;
  paintScheduled = true;
  setTimeout(runPaintSlice, 0);
}

/**
 * Queues painting of `layers`: `visit` receives every texel's index, unit-sphere position,
 * longitude and latitude (degrees).
 */
function paintSphere(
  width: number,
  height: number,
  layers: Layer[],
  visit: (i: number, x: number, y: number, z: number, lon: number, lat: number) => void
): void {
  const cos = new Float32Array(width);
  const sin = new Float32Array(width);
  for (let px = 0; px < width; px++) {
    const phi = ((px + 0.5) / width) * Math.PI * 2;
    cos[px] = Math.cos(phi);
    sin[px] = Math.sin(phi);
  }
  const nextRow = (py: number) => {
    const v = (py + 0.5) / height;
    const y = Math.cos(v * Math.PI);
    const ring = Math.sin(v * Math.PI);
    for (let px = 0; px < width; px++) {
      visit(py * width + px, cos[px] * ring, y, sin[px] * ring, ((px + 0.5) / width) * 360 - 180, 90 - v * 180);
    }
  };
  paintQueue.push({ nextRow, row: 0, rows: height, layers });
  schedulePaint();
}

// --- Surfaces ----------------------------------------------------------------

function paintEarth(w: number, h: number, real: boolean, detail: number): PlanetTextureBundle {
  const color = new Layer(w, h, '#1c3f63');
  const bump = new Layer(w, h, '#808080');
  const rough = new Layer(w, h, '#fff');
  const night = new Layer(w, h, '#000');
  const clouds = new Layer(w, h);
  const landAt = real ? createLandSampler() : null;

  paintSphere(w, h, [color, bump, rough, night, clouds], (i, x, y, z, lon, lat) => {
    const absLat = Math.abs(lat);
    const coast = fbm(x * 9 + 5, y * 9 + 5, z * 9 + 5, detail);
    const land = landAt
      ? landAt(lon, lat) + (coast - 0.5) * 0.7
      : 0.5 + (fbm(x * 1.7 + 9, y * 1.7 + 4, z * 1.7 + 2, detail + 1) - 0.52) * 5;
    const texture = fbm(x * 22 + 1, y * 22 + 8, z * 22 + 3, 3);

    let rgb: RGB;
    let height = 0.25;
    let roughness = 0.42;
    if (land < 0.5) {
      // Shallow shelves are lighter; open ocean is a deep navy
      rgb = blend([5, 22, 58], [18, 74, 104], smoothstep(0.12, 0.5, land));
      rgb = blend(rgb, [9, 34, 78], coast * 0.4);
    } else {
      const moisture = fbm(x * 3 + 21, y * 3 + 2, z * 3 + 13, 3);
      const dry = landAt
        ? regionWeight(DESERTS, lon, lat) * 1.5
        : smoothstep(0.52, 0.4, moisture) * smoothstep(48, 25, absLat);
      const high = landAt
        ? regionWeight(MOUNTAINS, lon, lat) * (0.45 + texture)
        : smoothstep(0.6, 0.78, coast);
      const forest = blend([30, 62, 24], [74, 92, 42], moisture * 0.7 + texture * 0.5 - 0.1);
      const northern = blend([58, 74, 44], [112, 104, 78], texture);
      rgb = blend(forest, northern, smoothstep(42, 66, absLat));
      rgb = blend(rgb, blend([184, 148, 98], [212, 182, 132], texture), clamp01(dry));
      rgb = blend(rgb, blend([104, 88, 70], [150, 138, 122], texture), clamp01(high * 0.9));
      rgb = blend(rgb, [236, 240, 244], smoothstep(0.75, 1.15, high + (absLat / 90) * 0.4));
      height = 0.42 + texture * 0.22 + clamp01(high) * 0.3;
      roughness = 0.95;

      if (real) {
        const urban = regionWeight(CITIES, lon, lat);
        const speck = noise3(x * w * 0.09, y * w * 0.09, z * w * 0.09);
        const glow = smoothstep(0.86 - urban * 0.42, 1.02 - urban * 0.2, speck + (texture - 0.5) * 0.35);
        if (glow > 0 && urban > 0.02) night.set(i, 255 * glow, 188 * glow, 104 * glow);
        else night.set(i, 0, 0, 0);
      }
    }
    if (!real || land < 0.5) night.set(i, 0, 0, 0);

    // Greenland, Antarctica, sea ice and tundra snow
    const greenland = real && lat > 59 && lon > -75 && lon < -10 && land >= 0.5 ? 1 : 0;
    const polar = lat < 0 ? smoothstep(62, 69, absLat + (coast - 0.5) * 10) : smoothstep(74, 82, absLat + (coast - 0.5) * 16);
    const ice = Math.max(greenland * smoothstep(0.52, 0.7, land), polar);
    if (ice > 0) {
      rgb = blend(rgb, [232, 240, 247], ice);
      roughness = roughness + (0.8 - roughness) * ice;
      height = Math.max(height, 0.5 * ice);
    }

    color.set(i, rgb[0], rgb[1], rgb[2]);
    bump.grey(i, height);
    rough.grey(i, roughness);

    // Swirled weather systems: wetter at the equator and mid-latitudes, clear over deserts
    const warp = fbm(x * 2.2 + 31, y * 2.2 + 5, z * 2.2 + 17, 3) - 0.5;
    const cx = x * 3.1 + warp * 3.2;
    const cy = y * 6.4 + warp * 2.1;
    const cz = z * 3.1 - warp * 3.2;
    const cover = fbm(cx + 40, cy + 12, cz + 26, detail + 1);
    const climate = 0.045 * Math.cos((absLat / 90) * Math.PI * 3.6);
    const alpha = smoothstep(0.5, 0.74, cover + climate);
    clouds.set(i, 255, 255, 255, alpha * 238);
  });

  return {
    map: color.toTexture(true),
    bumpMap: bump.toTexture(false),
    roughnessMap: rough.toTexture(false),
    emissiveMap: real ? night.toTexture(true) : undefined,
    cloudsMap: clouds.toTexture(true),
  };
}

function paintMars(w: number, h: number, detail: number): PlanetTextureBundle {
  const color = new Layer(w, h, '#a0603c');
  const bump = new Layer(w, h, '#808080');
  paintSphere(w, h, [color, bump], (i, x, y, z, lon, lat) => {
    const broad = fbm(x * 1.8 + 3, y * 1.8 + 9, z * 1.8 + 6, detail);
    const fine = fbm(x * 11 + 2, y * 11 + 4, z * 11 + 7, detail);
    let rgb = blend([150, 82, 48], [202, 132, 84], fine * 0.7 + 0.15);
    // Dark basalt plains, mostly in the south
    rgb = blend(rgb, [84, 50, 38], smoothstep(0.5, 0.66, broad - lat * 0.0016) * 0.85);
    // Valles Marineris
    const canyonLat = -8 + Math.sin(lon * 0.09) * 3 + (fine - 0.5) * 9;
    const canyon = smoothstep(3.4, 0.6, Math.abs(lat - canyonLat)) * smoothstep(-95, -84, lon) * smoothstep(-38, -52, lon);
    rgb = blend(rgb, [70, 34, 24], canyon * 0.85);
    // Olympus Mons and the Tharsis volcanoes
    let peak = 0;
    for (const [vLon, vLat, size] of [[-134, 18, 7], [-113, 1, 4], [-121, -9, 4], [-104, 11, 4]]) {
      const d = Math.hypot((lon - vLon) * Math.cos((lat * Math.PI) / 180), lat - vLat) / size;
      if (d < 1) peak = Math.max(peak, d < 0.18 ? 0.55 : 1 - d);
    }
    rgb = blend(rgb, [214, 158, 116], peak * 0.55);
    const cap = lat > 0 ? smoothstep(78, 83, lat + (fine - 0.5) * 12) : smoothstep(81, 86, -lat + (fine - 0.5) * 12);
    rgb = blend(rgb, [240, 236, 230], cap);
    color.set(i, rgb[0], rgb[1], rgb[2]);
    bump.grey(i, clamp01(0.3 + fine * 0.4 + peak * 0.35 - canyon * 0.4));
  });
  return { map: color.toTexture(true), bumpMap: bump.toTexture(false) };
}

function paintVenus(w: number, h: number, detail: number): PlanetTextureBundle {
  const color = new Layer(w, h, '#d8b67c');
  paintSphere(w, h, [color], (i, x, y, z, lon, lat) => {
    // Clouds sweep into a sideways "V" away from the equator
    const shear = ((Math.abs(lat) / 90) * 1.6 * Math.PI) / 2;
    const c = Math.cos(shear);
    const s = Math.sin(shear);
    const sx = x * c - z * s;
    const sz = x * s + z * c;
    const warp = fbm(sx * 2 + 5, y * 4 + 5, sz * 2 + 5, 3) - 0.5;
    const n = fbm(sx * 1.6 + warp * 1.6 + 8, y * 7 + warp * 2, sz * 1.6 + 8, detail);
    const rgb = blend([190, 146, 88], [240, 218, 172], smoothstep(0.28, 0.72, n));
    color.set(i, rgb[0], rgb[1], rgb[2]);
  });
  return { map: color.toTexture(true) };
}

const JUPITER_BANDS: [number, RGB][] = [
  [-90, [112, 98, 92]], [-62, [138, 120, 108]], [-50, [186, 166, 146]], [-40, [150, 118, 96]], [-32, [214, 198, 174]],
  [-22, [168, 116, 82]], [-9, [142, 84, 54]], [-5, [226, 212, 188]], [5, [232, 220, 198]], [9, [150, 88, 52]],
  [18, [178, 122, 84]], [23, [222, 206, 180]], [32, [172, 138, 110]], [38, [208, 190, 164]], [48, [156, 134, 118]],
  [62, [140, 124, 114]], [90, [108, 98, 96]],
];
const SATURN_BANDS: [number, RGB][] = [
  [-90, [138, 120, 88]], [-60, [176, 152, 110]], [-42, [204, 180, 134]], [-28, [190, 162, 114]], [-14, [218, 194, 146]],
  [0, [234, 214, 168]], [12, [214, 188, 140]], [26, [198, 170, 122]], [40, [208, 184, 138]], [58, [172, 152, 114]],
  [74, [150, 136, 108]], [90, [124, 118, 104]],
];

function bandColor(bands: [number, RGB][], lat: number): RGB {
  let k = 1;
  while (k < bands.length - 1 && bands[k][0] < lat) k++;
  const [latA, a] = bands[k - 1];
  const [latB, b] = bands[k];
  return blend(a, b, smoothstep(latA, latB, lat));
}

function paintGasGiant(w: number, h: number, saturn: boolean, detail: number): PlanetTextureBundle {
  const color = new Layer(w, h, saturn ? '#cfb486' : '#b8977a');
  const bands = saturn ? SATURN_BANDS : JUPITER_BANDS;
  paintSphere(w, h, [color], (i, x, y, z, lon, lat) => {
    let sampleLat = lat;
    let spot = 0;
    let collar = 0;
    if (!saturn) {
      // Great Red Spot: neighbouring bands are pushed around it
      const dx = (lon - 60) / 15;
      const dy = (lat + 22) / 8;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < 2) {
        spot = smoothstep(1, 0.72, d);
        collar = smoothstep(1.35, 1.05, d) * (1 - spot);
        sampleLat += (dy >= 0 ? 1 : -1) * 6 * smoothstep(2, 0.9, d);
      }
    }
    // Long, sheared eddies that stretch along the wind direction
    const warp = fbm(x * 3 + 4, y * 13 + 4, z * 3 + 4, 3) - 0.5;
    const eddy = fbm(x * 5 + warp * 5 + 9, y * 26 + warp * 6, z * 5 - warp * 5 + 9, detail);
    const turbulence = (saturn ? 3 : 13) * Math.cos((lat * Math.PI) / 200);
    let rgb = bandColor(bands, sampleLat + (eddy - 0.5) * turbulence + warp * turbulence * 0.5);
    const shade = 1 + (eddy - 0.5) * (saturn ? 0.12 : 0.42);
    rgb = [rgb[0] * shade, rgb[1] * shade, rgb[2] * shade];
    if (collar > 0) rgb = blend(rgb, [236, 224, 204], collar * 0.75);
    if (spot > 0) rgb = blend(rgb, blend([188, 84, 52], [150, 56, 36], eddy), spot * 0.92);
    color.set(i, rgb[0], rgb[1], rgb[2]);
  });
  return { map: color.toTexture(true) };
}

/** Uranus and Neptune: calm, hazy methane skies with only faint bands. */
function paintIceGiant(w: number, h: number, neptune: boolean, detail: number): PlanetTextureBundle {
  const color = new Layer(w, h, neptune ? '#4a78c8' : '#9fd6da');
  paintSphere(w, h, [color], (i, x, y, z, lon, lat) => {
    const warp = fbm(x * 2 + 3, y * 6 + 3, z * 2 + 3, 3) - 0.5;
    const band = 0.5 + 0.5 * Math.sin((lat + warp * 14) * (neptune ? 0.16 : 0.11));
    const haze = smoothstep(35, 85, Math.abs(lat));
    let rgb: RGB = neptune
      ? blend([58, 104, 190], [96, 146, 218], band)
      : blend([104, 176, 190], [128, 194, 202], band);
    rgb = blend(rgb, neptune ? [48, 84, 160] : [158, 204, 208], haze * (neptune ? 0.6 : 0.7));
    if (neptune) {
      const dx = (lon - 40) / 13;
      const dy = (lat + 20) / 6;
      rgb = blend(rgb, [34, 62, 128], smoothstep(1.1, 0.5, Math.sqrt(dx * dx + dy * dy)) * 0.7);
      // Thin bright methane clouds, stretched by the wind
      const wisp = fbm(x * 4 + 21, y * 34 + 21, z * 4 + 21, detail);
      rgb = blend(rgb, [226, 238, 250], smoothstep(0.66, 0.8, wisp) * smoothstep(65, 30, Math.abs(lat)) * 0.7);
    }
    color.set(i, rgb[0], rgb[1], rgb[2]);
  });
  return { map: color.toTexture(true) };
}

export type StarHue = 'yellow' | 'blue' | 'red' | 'white';

export function starHue(type: BodyType, baseColor: string): StarHue {
  if (type === 'red_dwarf') return 'red';
  if (type === 'white_dwarf') return 'white';
  return type === 'hypergiant' || baseColor === '#3b82f6' ? 'blue' : 'yellow';
}

/** Dark, middle and bright surface colours. */
const STAR_RAMPS: Record<StarHue, [RGB, RGB, RGB]> = {
  yellow: [[150, 38, 4], [246, 128, 22], [255, 226, 138]],
  blue: [[36, 76, 190], [110, 168, 255], [226, 240, 255]],
  red: [[84, 10, 2], [206, 52, 14], [255, 138, 62]],
  white: [[150, 186, 240], [208, 226, 255], [255, 255, 255]],
};

function paintStar(w: number, h: number, hue: StarHue, detail: number): PlanetTextureBundle {
  const [dark, middle, bright] = STAR_RAMPS[hue];
  const color = new Layer(w, h, `rgb(${middle.join(',')})`);
  paintSphere(w, h, [color], (i, x, y, z, _lon, lat) => {
    const cells = fbm(x * 26 + 3, y * 26 + 6, z * 26 + 9, 3);
    const broad = fbm(x * 3 + 13, y * 3 + 1, z * 3 + 7, detail);
    const filament = 1 - Math.abs(fbm(x * 6 + 2, y * 6 + 2, z * 6 + 2, detail) - 0.5) * 2;
    let heat = clamp01(0.32 + (cells - 0.5) * 0.9 + (broad - 0.5) * 1.1 + (filament - 0.85) * 0.9 + 0.2);
    // Sunspot groups live in two mid-latitude belts
    const belt = smoothstep(22, 8, Math.abs(Math.abs(lat) - 18));
    const spot = smoothstep(0.7, 0.8, fbm(x * 8 + 50, y * 8 + 50, z * 8 + 50, 3)) * belt;
    if (hue !== 'white') heat *= 1 - spot * 0.85;
    const rgb: RGB = heat < 0.5 ? blend(dark, middle, heat * 2) : blend(middle, bright, heat * 2 - 1);
    color.set(i, rgb[0], rgb[1], rgb[2]);
  });
  return { map: color.toTexture(true) };
}

const LUNAR_MARIA = [
  [-18, 33, 17, 13], [18, 28, 10, 9], [30, 8, 13, 9], [58, 17, 7, 6], [50, -5, 9, 11], [34, -15, 6, 6],
  [-40, 10, 16, 20], [-24, -10, 12, 9], [-38, -24, 6, 6], [-15, -21, 10, 7], [0, 56, 32, 4],
];

function paintCratered(w: number, h: number, kind: 'moon' | 'mercury' | 'rock' | 'dwarf', tint: RGB, detail: number): PlanetTextureBundle {
  const color = new Layer(w, h, '#8a857c');
  const bump = new Layer(w, h, '#808080');

  // Many small craters, few large ones; a handful are young with bright rays
  const count = kind === 'rock' ? 36 : w >= 512 ? 170 : 90;
  const craters = Array.from({ length: count }, (_, c) => {
    const cy = hash(c, 2) * 2 - 1;
    const phi = hash(c, 1) * Math.PI * 2;
    const ring = Math.sqrt(1 - cy * cy);
    const radius = 0.022 + Math.pow(hash(c, 3), 5) * (kind === 'rock' ? 0.4 : 0.2);
    return { x: Math.cos(phi) * ring, y: cy, z: Math.sin(phi) * ring, radius, rays: kind !== 'rock' && c % 24 === 5 };
  });

  paintSphere(w, h, [color, bump], (i, x, y, z, lon, lat) => {
    const rough = fbm(x * 7 + 6, y * 7 + 6, z * 7 + 6, detail);
    let height = 0.5 + (rough - 0.5) * 0.35;
    let albedo = 0.62 + (rough - 0.5) * 0.45;
    if (kind === 'moon') {
      const mare = smoothstep(0.28, 0.6, regionWeight(LUNAR_MARIA, lon, lat) + (rough - 0.5) * 0.7);
      albedo -= mare * 0.27;
      height -= mare * 0.08;
    }
    for (const c of craters) {
      const dot = x * c.x + y * c.y + z * c.z;
      if (dot < (c.rays ? 0.86 : 0.9)) continue;
      const d = Math.sqrt(Math.max(0, 2 - 2 * dot)) / c.radius;
      if (d < 1.25) {
        const rim = Math.exp(-((d - 1) * (d - 1)) / 0.018);
        const bowl = d < 1 ? (1 - d * d) * 0.24 : 0;
        height += rim * 0.13 - bowl;
        albedo += rim * 0.1 - bowl * 0.45;
      }
      if (c.rays && d > 1) {
        const streak = noise3(x * 30 + c.x * 9, y * 30, z * 30 + c.z * 9);
        albedo += Math.max(0, 0.2 * (1 - Math.sqrt(2 - 2 * dot) / 0.52)) * smoothstep(0.35, 0.8, streak);
      }
    }
    let rgb: RGB = tint;
    if (kind === 'dwarf') {
      // Reddish tar near the equator and a bright, smooth nitrogen plain, as on Pluto
      rgb = blend(rgb, [150, 84, 58], smoothstep(0.42, 0.62, fbm(x * 2 + 9, y * 5 + 9, z * 2 + 9, 3)) * smoothstep(50, 12, Math.abs(lat)));
      const dx = (lon - 20) / 34;
      const dy = (lat - 12) / 26;
      const plain = smoothstep(1.1, 0.8, Math.hypot(dx, dy - Math.abs(dx) * 0.55) + (rough - 0.5) * 0.3);
      rgb = blend(rgb, [255, 246, 228], plain);
      albedo += (0.92 - albedo) * plain;
      height += (0.45 - height) * plain;
    }
    const shade = clamp01(albedo);
    color.set(i, rgb[0] * shade, rgb[1] * shade, rgb[2] * shade);
    bump.grey(i, clamp01(height));
  });
  return { map: color.toTexture(true), bumpMap: bump.toTexture(false) };
}

// --- Public API --------------------------------------------------------------

function classify(id: string, type: BodyType, baseColor: string): Surface {
  if (type === 'star' || type === 'hypergiant' || type === 'red_dwarf' || type === 'white_dwarf') return 'star';
  if (type === 'dwarf_planet') return 'dwarf';
  if (type === 'comet') return 'ice';
  if (type === 'gas_giant' && id === 'uranus') return 'uranus';
  if (type === 'gas_giant' && id === 'neptune') return 'neptune';
  if (type === 'gas_giant') return id.includes('saturn') || baseColor === '#fde047' ? 'saturn' : 'jupiter';
  if (type === 'moon') return 'moon';
  if (type === 'terrestrial') {
    if (id.includes('earth')) return 'earth';
    if (id.includes('mars') || baseColor === '#ef4444') return 'mars';
    if (id.includes('venus')) return 'venus';
    if (id.includes('mercury')) return 'mercury';
    if (baseColor === '#38bdf8') return 'ocean_world';
  }
  return 'rock';
}

/** Generates or retrieves cached textures for a celestial body. */
export function getPlanetTextures(id: string, type: BodyType, baseColor: string): PlanetTextureBundle {
  const mobile = isMobileViewport();
  const surface = classify(id.toLowerCase(), type, baseColor);
  const hue = starHue(type, baseColor);
  const key = `${type === 'spacecraft' ? `craft_${baseColor}` : surface}_${hue}_${mobile}`;

  const cached = textureCache.get(key);
  if (cached) return cached;

  let bundle: PlanetTextureBundle;
  if (type === 'spacecraft' || type === 'black_hole' || type === 'pulsar') {
    // These use dedicated materials and never sample a surface map
    const blank = new Layer(1, 1);
    blank.set(0, 255, 255, 255);
    blank.commit();
    bundle = { map: blank.toTexture(true) };
  } else {
    const hero = surface === 'earth' || surface === 'ocean_world' || surface === 'jupiter' || surface === 'saturn';
    const w = mobile ? (hero ? 512 : 256) : hero ? 1024 : 512;
    const h = w / 2;
    const detail = mobile ? 4 : 5;
    switch (surface) {
      case 'earth':
      case 'ocean_world':
        bundle = paintEarth(w, h, surface === 'earth', detail);
        break;
      case 'mars':
        bundle = paintMars(w, h, detail);
        break;
      case 'venus':
        bundle = paintVenus(w, h, detail);
        break;
      case 'jupiter':
      case 'saturn':
        bundle = paintGasGiant(w, h, surface === 'saturn', detail);
        break;
      case 'uranus':
      case 'neptune':
        bundle = paintIceGiant(w, h, surface === 'neptune', detail);
        break;
      case 'star':
        bundle = paintStar(w, h, hue, detail);
        break;
      case 'moon':
        bundle = paintCratered(w, h, 'moon', [232, 228, 220], detail);
        break;
      case 'mercury':
        bundle = paintCratered(w, h, 'mercury', [206, 188, 168], detail);
        break;
      case 'dwarf':
        bundle = paintCratered(w, h, 'dwarf', [226, 196, 164], detail);
        break;
      case 'ice':
        bundle = paintCratered(w, h, 'rock', [176, 200, 212], detail);
        break;
      default:
        bundle = paintCratered(w, h, 'rock', [164, 146, 126], detail);
    }
  }
  textureCache.set(key, bundle);
  return bundle;
}

function cachedCanvas(key: string, w: number, h: number, draw: (layer: Layer) => void): THREE.CanvasTexture {
  let tex = singleCache.get(key);
  if (!tex) {
    const layer = new Layer(w, h);
    draw(layer);
    layer.commit();
    tex = layer.toTexture(true);
    singleCache.set(key, tex);
  }
  return tex;
}

/** Radial ring profile (left = inner edge): faint C ring, bright B ring, Cassini Division, A ring. */
export function getPlanetaryRingTexture(): THREE.CanvasTexture {
  return cachedCanvas('ring', 1024, 1, (layer) => {
    for (let i = 0; i < 1024; i++) {
      const t = i / 1023;
      const grain = fbm(t * 60, 3, 3, 4);
      let alpha: number;
      if (t < 0.26) alpha = 0.12 + t * 0.7;
      else if (t < 0.66) alpha = 0.92;
      else if (t < 0.73) alpha = 0.07;
      else alpha = t > 0.925 && t < 0.935 ? 0.08 : 0.68;
      alpha *= 0.55 + grain * 0.85;
      alpha *= smoothstep(0, 0.02, t) * smoothstep(1, 0.985, t);
      const shade = 0.72 + grain * 0.5;
      layer.set(i, 226 * shade, 204 * shade, 168 * shade, clamp01(alpha) * 255);
    }
  });
}

/** Solar corona: soft glow from the star's edge with uneven streamers. */
export function getCoronaTexture(): THREE.CanvasTexture {
  const size = 256;
  return cachedCanvas('corona', size, size, (layer) => {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = (x + 0.5) / size - 0.5;
        const dy = (y + 0.5) / size - 0.5;
        const r = Math.hypot(dx, dy) * 2;
        const ax = dx / (r + 1e-4);
        const ay = dy / (r + 1e-4);
        const streamer = 0.45 + 1.1 * fbm(ax * 9 + 9, ay * 9 + 9, r * 0.8, 3);
        const fall = Math.exp(-Math.max(0, r - 0.4) * 8.5) * streamer + Math.exp(-Math.max(0, r - 0.4) * 4) * 0.22;
        const v = clamp01(fall) * smoothstep(1, 0.7, r) * 255;
        layer.set(y * size + x, v, v, v);
      }
    }
  });
}

/** Light bent around a black hole: a thin photon ring plus the lensed far side of the disk. */
export function getLensHaloTexture(): THREE.CanvasTexture {
  const size = 256;
  return cachedCanvas('lens', size, size, (layer) => {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = (x + 0.5) / size - 0.5;
        const dy = 0.5 - (y + 0.5) / size;
        // Sprite is 4 body radii wide, so r is measured in body radii
        const r = Math.hypot(dx, dy) * 4;
        const photon = Math.exp(-Math.pow((r - 1.06) / 0.035, 2));
        const top = 0.45 + 0.55 * smoothstep(-0.12, 0.12, dy);
        const arc = r > 1.05 ? Math.exp(-(r - 1.05) * 4.2) * top * (0.6 + 0.6 * fbm(dx * 7 + 9, dy * 7 + 9, r * 9, 3)) : 0;
        const v = clamp01(photon + arc * 0.9) * smoothstep(2, 1.6, r);
        layer.set(y * size + x, 255 * v, 206 * v * (0.75 + photon * 0.25), 150 * v * (0.55 + photon * 0.45));
      }
    }
  });
}

/** Milky Way band with dust lanes, brightest towards the galactic centre. */
export function getMilkyWayTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  return cachedCanvas('milkyway', w, h, (layer) => {
    paintSphere(w, h, [layer], (i, x, y, z, lon, lat) => {
      const cloud = fbm(x * 4 + 3, y * 9 + 3, z * 4 + 3, 5);
      const dust = smoothstep(0.42, 0.62, fbm(x * 5 + 20, y * 14 + 20, z * 5 + 20, 5));
      const core = 0.55 + 0.75 * Math.exp(-(lon * lon) / 2600);
      const band = Math.exp(-Math.pow(lat / 13, 2)) * core * (0.35 + cloud);
      const lane = 1 - dust * 0.75 * Math.exp(-Math.pow(lat / 5, 2));
      const v = band * lane;
      layer.set(i, 2 + 104 * v, 4 + 96 * v, 10 + 106 * v);
    });
  });
}

/** Soft radial glow sprite for beacons, pulsars and flares. */
export function getGlowSpriteTexture(): THREE.CanvasTexture {
  const size = 128;
  return cachedCanvas('glow', size, size, (layer) => {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const r = Math.hypot((x + 0.5) / size - 0.5, (y + 0.5) / size - 0.5) * 2;
        const v = Math.pow(clamp01(1 - r), 2.4) * 255;
        layer.set(y * size + x, v, v, v);
      }
    }
  });
}
