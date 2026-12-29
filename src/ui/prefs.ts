import { CREW_SIZES, type CrewSize } from '../core/rules';
import { safeStorage } from './safeStorage';

export const CREW_KEY = 'ss_pfl_crew';

/** The crew size picked last time, or the full table. */
export function savedCrewSize(): CrewSize {
  const n = Number(safeStorage.getItem(CREW_KEY));
  return (CREW_SIZES as readonly number[]).includes(n) ? (n as CrewSize) : 8;
}

/** Whether the Cold Open should play on boot (skipped via ?intro=0, ?preview=..., or ?seed=...). */
export function shouldShowColdOpen(): boolean {
  const q = new URLSearchParams(location.search);
  return !(q.get('intro') === '0' || q.has('preview') || q.has('seed'));
}

/**
 * Background-tab-safe next-frame yield: uses `requestAnimationFrame` while visible so heavy
 * startup preprocessing never freezes a 60 fps canvas, and falls back to `setTimeout(0)` when
 * the tab is hidden (since rAF is throttled/paused in background tabs).
 */
export function yieldFrame(cb: () => void): () => void {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
    const id = setTimeout(cb, 0);
    return () => clearTimeout(id);
  }
  if (typeof requestAnimationFrame === 'function') {
    let done = false;
    const rafId = requestAnimationFrame(() => {
      if (done) return;
      done = true;
      clearTimeout(fallbackId);
      cb();
    });
    // Safety fallback in case the tab becomes hidden while a rAF is pending.
    const fallbackId = setTimeout(() => {
      if (done) return;
      done = true;
      cancelAnimationFrame(rafId);
      cb();
    }, 100);
    return () => {
      done = true;
      cancelAnimationFrame(rafId);
      clearTimeout(fallbackId);
    };
  }
  const id = setTimeout(cb, 0);
  return () => clearTimeout(id);
}

/**
 * Time-sliced work queue that runs queued tasks in bursts up to `budgetMs` per frame and yields
 * only when the current frame budget is exceeded. Supports clean cancellation via `dispose()`.
 */
export class FrameTaskQueue {
  private tasks: Array<() => void> = [];
  private scheduled = false;
  private cancelYield: (() => void) | null = null;
  private disposed = false;

  constructor(private readonly budgetMs = 6) {}

  public enqueue(task: () => void): void {
    if (this.disposed) return;
    this.tasks.push(task);
    this.schedule();
  }

  public get pending(): number {
    return this.tasks.length;
  }

  private schedule(): void {
    if (this.scheduled || this.disposed || this.tasks.length === 0) return;
    this.scheduled = true;
    this.cancelYield = yieldFrame(() => {
      this.scheduled = false;
      this.cancelYield = null;
      this.drain();
    });
  }

  private drain(): void {
    if (this.disposed) return;
    const start = performance.now();
    while (this.tasks.length > 0 && !this.disposed) {
      const task = this.tasks.shift()!;
      task();
      if (performance.now() - start >= this.budgetMs) break;
    }
    if (this.tasks.length > 0 && !this.disposed) {
      this.schedule();
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.tasks.length = 0;
    this.scheduled = false;
    this.cancelYield?.();
    this.cancelYield = null;
  }
}
