// ============================================================================
// CosmoForge Web: URL Universe State Serializer & Validator
// Encodes/Decodes complete N-body simulations into compact shareable URLs.
// Uses standard TextEncoder/TextDecoder + URLSearchParams + deflate-raw compression.
// ============================================================================

import { BodyType, CelestialBodyData, SharedUniverseState, WorkbenchMode } from '../types';

const VALID_BODY_TYPES = new Set<BodyType>([
  'asteroid',
  'comet',
  'moon',
  'dwarf_planet',
  'spacecraft',
  'terrestrial',
  'gas_giant',
  'red_dwarf',
  'star',
  'white_dwarf',
  'hypergiant',
  'pulsar',
  'black_hole',
]);

const VALID_MODES = new Set<WorkbenchMode>(['sandbox', 'solar_system', 'labs', 'missions', 'puzzles']);

interface CompactBody {
  i: string;
  n: string;
  t: BodyType;
  m: number;
  r: number;
  p: [number, number];
  v: [number, number];
  c: string;
  k: number;
  f: number;
  s: number;
  ss: number;
  d?: 1;
  rg?: [number, number, string];
}

interface CompactPayload {
  v: 1;
  m: WorkbenchMode;
  b: CompactBody[];
  sel: string | null;
  ts: number;
  tr: 0 | 1;
  gr: 0 | 1;
  vv: 0 | 1;
  mi?: number;
  pi?: number;
  li?: number;
  hz?: 0 | 1;
  cap?: string;
}

const roundNum = (val: number, decimals = 4): number => {
  if (!Number.isFinite(val)) return 0;
  const factor = 10 ** decimals;
  return Math.round(val * factor) / factor;
};

const toBase64Url = (bytes: Uint8Array): string => {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
};

const fromBase64Url = (token: string): Uint8Array => {
  const padded = token.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((token.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
};

async function deflateBytes(input: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const cs = new CompressionStream('deflate-raw');
    const bufPromise = new Response(cs.readable).arrayBuffer();
    const writer = cs.writable.getWriter();
    writer.write(new Uint8Array(input));
    writer.close();
    const buf = await bufPromise;
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

async function inflateBytes(input: Uint8Array): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const ds = new DecompressionStream('deflate-raw');
    const bufPromise = new Response(ds.readable).arrayBuffer();
    const writer = ds.writable.getWriter();
    writer.write(new Uint8Array(input));
    writer.close();
    const buf = await bufPromise;
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

function packState(state: SharedUniverseState): CompactPayload {
  const bodies: CompactBody[] = state.bodies
    .filter((b) => !b.isDestroyed)
    .slice(0, 64)
    .map((b) => {
      const compact: CompactBody = {
        i: b.id.slice(0, 48),
        n: b.name.slice(0, 48),
        t: b.type,
        m: roundNum(b.mass, 5),
        r: roundNum(b.radius, 4),
        p: [roundNum(b.position.x, 3), roundNum(b.position.y, 3)],
        v: [roundNum(b.velocity.x, 4), roundNum(b.velocity.y, 4)],
        c: b.color,
        k: roundNum(b.temperature, 1),
        f: roundNum(b.coreFuel, 3),
        s: roundNum(b.spinAngle, 3),
        ss: roundNum(b.spinSpeed, 3),
      };
      if (b.rings) {
        compact.rg = [roundNum(b.rings.innerRadius, 2), roundNum(b.rings.outerRadius, 2), b.rings.color];
      }
      return compact;
    });

  return {
    v: 1,
    m: state.mode,
    b: bodies,
    sel: state.selectedBodyId,
    ts: roundNum(state.timeScale, 2),
    tr: state.showTrajectories ? 1 : 0,
    gr: state.showSpacetimeGrid ? 1 : 0,
    vv: state.showVelocityVectors ? 1 : 0,
    ...(state.missionIndex !== undefined ? { mi: state.missionIndex } : {}),
    ...(state.puzzleIndex !== undefined ? { pi: state.puzzleIndex } : {}),
    ...(state.labIndex !== undefined ? { li: state.labIndex } : {}),
    ...(state.showHabitableZone !== undefined ? { hz: state.showHabitableZone ? 1 : 0 } : {}),
    ...(state.caption ? { cap: state.caption.slice(0, 140) } : {}),
  };
}

function unpackState(raw: unknown): SharedUniverseState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<CompactPayload>;
  if (obj.v !== 1 || !obj.m || !VALID_MODES.has(obj.m) || !Array.isArray(obj.b)) {
    return null;
  }

  const bodies: CelestialBodyData[] = [];
  for (const item of obj.b) {
    if (!item || typeof item !== 'object') continue;
    if (
      typeof item.i !== 'string' ||
      typeof item.n !== 'string' ||
      !VALID_BODY_TYPES.has(item.t) ||
      typeof item.m !== 'number' ||
      !Number.isFinite(item.m) ||
      typeof item.r !== 'number' ||
      !Number.isFinite(item.r) ||
      !Array.isArray(item.p) ||
      item.p.length !== 2 ||
      !Number.isFinite(item.p[0]) ||
      !Number.isFinite(item.p[1]) ||
      !Array.isArray(item.v) ||
      item.v.length !== 2 ||
      !Number.isFinite(item.v[0]) ||
      !Number.isFinite(item.v[1])
    ) {
      continue;
    }

    bodies.push({
      id: item.i,
      name: item.n,
      type: item.t,
      mass: Math.max(0.0001, item.m),
      radius: Math.max(0.1, item.r),
      position: { x: item.p[0], y: item.p[1] },
      velocity: { x: item.v[0], y: item.v[1] },
      color: typeof item.c === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(item.c) ? item.c : '#38bdf8',
      trail: [],
      temperature: typeof item.k === 'number' && Number.isFinite(item.k) ? item.k : 288,
      coreFuel: typeof item.f === 'number' && Number.isFinite(item.f) ? item.f : 0,
      spinAngle: typeof item.s === 'number' && Number.isFinite(item.s) ? item.s : 0,
      spinSpeed: typeof item.ss === 'number' && Number.isFinite(item.ss) ? item.ss : 0.35,
      isDestroyed: Boolean(item.d),
      rings:
        Array.isArray(item.rg) &&
        item.rg.length === 3 &&
        Number.isFinite(item.rg[0]) &&
        Number.isFinite(item.rg[1]) &&
        typeof item.rg[2] === 'string'
          ? {
              innerRadius: Math.max(0.2, item.rg[0]),
              outerRadius: Math.max(0.5, item.rg[1]),
              color: item.rg[2],
            }
          : undefined,
    });
  }

  return {
    v: 1,
    mode: obj.m,
    bodies,
    selectedBodyId: typeof obj.sel === 'string' ? obj.sel : null,
    timeScale: typeof obj.ts === 'number' && Number.isFinite(obj.ts) ? obj.ts : 1,
    showTrajectories: obj.tr !== 0,
    showSpacetimeGrid: obj.gr !== 0,
    showVelocityVectors: obj.vv === 1,
    missionIndex: typeof obj.mi === 'number' && Number.isInteger(obj.mi) ? Math.max(0, obj.mi) : undefined,
    puzzleIndex: typeof obj.pi === 'number' && Number.isInteger(obj.pi) ? Math.max(0, obj.pi) : undefined,
    labIndex: typeof obj.li === 'number' && Number.isInteger(obj.li) ? Math.max(0, obj.li) : undefined,
    showHabitableZone: obj.hz === 1 ? true : obj.hz === 0 ? false : undefined,
    caption: typeof obj.cap === 'string' ? obj.cap : undefined,
  };
}

/**
 * Serializes the simulation state into a compact URL-safe token (`z1.` compressed or `j1.` raw).
 */
export async function encodeUniverseState(state: SharedUniverseState): Promise<string> {
  const json = JSON.stringify(packState(state));
  const utf8 = new TextEncoder().encode(json);
  const compressed = await deflateBytes(utf8);

  if (compressed && compressed.length < utf8.length) {
    return `z1.${toBase64Url(compressed)}`;
  }
  return `j1.${toBase64Url(utf8)}`;
}

/**
 * Decodes a shared universe token from `?u=...` safely.
 */
export async function decodeUniverseState(token: string): Promise<SharedUniverseState | null> {
  if (!token || typeof token !== 'string') return null;

  try {
    let bytes: Uint8Array | null = null;
    if (token.startsWith('z1.')) {
      const raw = fromBase64Url(token.slice(3));
      bytes = await inflateBytes(raw);
    } else if (token.startsWith('j1.')) {
      bytes = fromBase64Url(token.slice(3));
    } else {
      return null;
    }

    if (!bytes) return null;
    const json = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    const parsed: unknown = JSON.parse(json);
    return unpackState(parsed);
  } catch {
    return null;
  }
}

/**
 * Public address of the web version, e.g. 'https://example.com/'. Inside the Android app the page
 * runs on a private localhost address, so without this the app shares a universe code instead.
 */
export const PUBLIC_WEB_URL = '';

/**
 * Builds the shareable code for the current simulation state, plus a link when there is an address
 * that other people can open.
 */
export async function buildShareableUniverse(
  state: SharedUniverseState,
  isNativeApp: boolean
): Promise<{ code: string; url: string | null }> {
  const code = await encodeUniverseState(state);
  const base = isNativeApp ? PUBLIC_WEB_URL : window.location.href;
  if (!base) return { code, url: null };
  const url = new URL(base);
  url.searchParams.set('u', code);
  return { code, url: url.toString() };
}

/** Finds a universe code in pasted text: a bare code, a share link, or a whole shared message. */
export function extractUniverseCode(text: string): string | null {
  return text.match(/(?:^|[\s=])((?:z1|j1)\.[A-Za-z0-9_-]+)/)?.[1] ?? null;
}

/**
 * Reads a shared universe token from the current window URL if present.
 */
export async function readSharedUniverseFromLocation(): Promise<SharedUniverseState | null> {
  const params = new URLSearchParams(window.location.search);
  const token = params.get('u');
  if (!token) return null;
  return decodeUniverseState(token);
}
