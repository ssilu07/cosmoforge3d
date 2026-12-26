import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadPuzzleStars, loadSandboxToken, savePuzzleStars, saveSandboxToken } from '../progress';

describe('progress', () => {
  let store: Map<string, string>;

  beforeEach(() => {
    store = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
  });

  it('keeps the best result for each puzzle', () => {
    savePuzzleStars('p1', 2);
    savePuzzleStars('p1', 1);
    savePuzzleStars('p2', 3);
    expect(loadPuzzleStars()).toEqual({ p1: 2, p2: 3 });
  });

  it('ignores damaged data', () => {
    store.set('cosmoforge_puzzle_stars_v1', '{"p1":99,"p2":"x","p3":1}');
    expect(loadPuzzleStars()).toEqual({ p3: 1 });
    store.set('cosmoforge_puzzle_stars_v1', 'not json');
    expect(loadPuzzleStars()).toEqual({});
  });

  it('stores and clears the sandbox', () => {
    saveSandboxToken('j1.abc');
    expect(loadSandboxToken()).toBe('j1.abc');
    saveSandboxToken(null);
    expect(loadSandboxToken()).toBeNull();
  });

  it('survives blocked storage', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(loadPuzzleStars()).toEqual({});
    expect(savePuzzleStars('p1', 2)).toEqual({ p1: 2 });
    expect(loadSandboxToken()).toBeNull();
  });
});
