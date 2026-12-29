/// <reference types="vite/client" />
import { afterEach, describe, expect, it, vi } from 'vitest';
import { safeStorage } from '../src/ui/safeStorage';
import { CREW_KEY, savedCrewSize } from '../src/ui/prefs';

const origDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

function restoreLocalStorage(): void {
  if (origDescriptor) {
    Object.defineProperty(globalThis, 'localStorage', origDescriptor);
  } else {
    delete (globalThis as Record<string, unknown>).localStorage;
  }
}

function setThrowingGetter(err: Error): void {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      throw err;
    },
  });
}

function setMockStorage(impl: Partial<Storage>): void {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    writable: true,
    value: impl,
  });
}

describe('safeStorage and storage-restricted browser resilience', () => {
  afterEach(() => {
    restoreLocalStorage();
    vi.resetModules();
  });

  it('degrades gracefully when localStorage methods throw SecurityError or QuotaExceededError', () => {
    setMockStorage({
      getItem: () => {
        throw new DOMException('Blocked', 'SecurityError');
      },
      setItem: () => {
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      },
      removeItem: () => {
        throw new DOMException('Blocked', 'SecurityError');
      },
    });

    expect(safeStorage.getItem('ss_pfl_muted')).toBeNull();
    expect(safeStorage.setItem('ss_pfl_muted', '1')).toBe(false);
    expect(safeStorage.removeItem('ss_pfl_muted')).toBe(false);
  });

  it('degrades gracefully when accessing window.localStorage getter itself throws SecurityError', () => {
    setThrowingGetter(new DOMException('Access is denied for this document.', 'SecurityError'));

    expect(safeStorage.getItem('ss_pfl_muted')).toBeNull();
    expect(safeStorage.setItem('ss_pfl_stats_v1', '{}')).toBe(false);
    expect(safeStorage.removeItem('ss_pfl_crew')).toBe(false);
  });

  it('reads, writes, and removes cleanly when localStorage is available', () => {
    const store = new Map<string, string>();
    setMockStorage({
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => {
        store.set(k, String(v));
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    });

    expect(safeStorage.setItem('k', 'v')).toBe(true);
    expect(safeStorage.getItem('k')).toBe('v');
    expect(safeStorage.removeItem('k')).toBe(true);
    expect(safeStorage.getItem('k')).toBeNull();
  });

  it('boots src/ui/sound.ts and toggles mute safely when localStorage throws at module eval time', async () => {
    setThrowingGetter(new DOMException('Storage disabled', 'SecurityError'));
    vi.resetModules();

    const sound = await import('../src/ui/sound');
    expect(sound.isMuted()).toBe(false);
    expect(sound.toggleMute()).toBe(true);
    expect(sound.isMuted()).toBe(true);
    expect(sound.toggleMute()).toBe(false);
  });

  it('handles savedCrewSize safely under throwing and valid localStorage', () => {
    setThrowingGetter(new DOMException('Storage disabled', 'SecurityError'));
    expect(savedCrewSize()).toBe(8);

    const store = new Map<string, string>([[CREW_KEY, '6']]);
    setMockStorage({
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    });
    expect(savedCrewSize()).toBe(6);

    store.set(CREW_KEY, '999');
    expect(savedCrewSize()).toBe(8);
  });

  it('has no unguarded direct localStorage access outside src/ui/safeStorage.ts', () => {
    const sources = import.meta.glob<string>('../src/**/*.ts', {
      query: '?raw',
      import: 'default',
      eager: true,
    });
    const directCallSites = Object.entries(sources)
      .filter(([path, content]) => !path.endsWith('/ui/safeStorage.ts') && /\blocalStorage\b/.test(content))
      .map(([path]) => path);
    expect(Object.keys(sources).length).toBeGreaterThan(5);
    expect(directCallSites).toEqual([]);
  });
});
