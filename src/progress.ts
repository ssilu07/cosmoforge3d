// ============================================================================
// CosmoForge Web: Saved progress (best puzzle stars and the sandbox universe)
// Storage can be full or blocked, so every access fails quietly.
// ============================================================================

const STARS_KEY = 'cosmoforge_puzzle_stars_v1';
const SANDBOX_KEY = 'cosmoforge_sandbox_v1';

export type PuzzleStars = Record<string, number>;

export function loadPuzzleStars(): PuzzleStars {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STARS_KEY) ?? '{}');
    if (!parsed || typeof parsed !== 'object') return {};
    return Object.fromEntries(
      Object.entries(parsed).filter(([, v]) => Number.isInteger(v) && v >= 1 && v <= 3)
    );
  } catch {
    return {};
  }
}

/** Keeps the better of the old and new result and returns the updated record. */
export function savePuzzleStars(puzzleId: string, stars: number): PuzzleStars {
  const all = loadPuzzleStars();
  if (stars > (all[puzzleId] ?? 0)) {
    all[puzzleId] = stars;
    try {
      localStorage.setItem(STARS_KEY, JSON.stringify(all));
    } catch {
      // ignore storage errors
    }
  }
  return all;
}

export function loadSandboxToken(): string | null {
  try {
    return localStorage.getItem(SANDBOX_KEY);
  } catch {
    return null;
  }
}

/** Pass null to forget the saved sandbox. */
export function saveSandboxToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(SANDBOX_KEY, token);
    else localStorage.removeItem(SANDBOX_KEY);
  } catch {
    // ignore storage errors
  }
}
