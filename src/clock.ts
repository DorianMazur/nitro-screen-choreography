import type { ProgressListener, SpringOptions, TimingOptions } from './types.js';

export interface FrameScheduler {
  now(): number;
  requestFrame(cb: (timestampMs: number) => void): number;
  cancelFrame(handle: number): void;
}

function getDefaultScheduler(): FrameScheduler {
  const g = globalThis as unknown as {
    performance?: { now(): number };
    requestAnimationFrame?: (cb: (ts: number) => void) => number;
    cancelAnimationFrame?: (id: number) => void;
    setTimeout: (cb: () => void, ms: number) => unknown;
    clearTimeout: (id: unknown) => void;
  };

  const now = () => (g.performance ? g.performance.now() : Date.now());

  if (typeof g.requestAnimationFrame === 'function' && typeof g.cancelAnimationFrame === 'function') {
    const raf = g.requestAnimationFrame.bind(g);
    const caf = g.cancelAnimationFrame.bind(g);
    return {
      now,
      requestFrame: (cb) => raf(cb),
      cancelFrame: (id) => caf(id),
    };
  }

  return {
    now,
    requestFrame: (cb) =>
      Number(g.setTimeout(() => cb(now()), 16)),
    cancelFrame: (id) => g.clearTimeout(id),
  };
}

export function easeOutCubic(t: number): number {
  const inv = 1 - Math.min(1, Math.max(0, t));
  return 1 - inv * inv * inv;
}

/**
 * Synchronous main-thread progress clock (`0` = collapsed, `1` = expanded).
 * Designed for NitroUI where Hermes runs directly on the UI thread, enabling
 * interruptible timing/spring choreography and manual gesture scrubbing.
 */
export class ProgressClock {
  private value: number;
  private velocity = 0;
  private activeHandle: number | null = null;
  private readonly listeners = new Set<ProgressListener>();
  private readonly scheduler: FrameScheduler;

  constructor(initialValue = 0, scheduler?: FrameScheduler) {
    this.value = initialValue;
    this.scheduler = scheduler ?? getDefaultScheduler();
  }

  get progress(): number {
    return this.value;
  }

  get isRunning(): boolean {
    return this.activeHandle !== null;
  }

  subscribe(listener: ProgressListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  setProgress(nextValue: number): void {
    this.stop();
    this.velocity = 0;
    this.emit(nextValue);
  }

  stop(): void {
    if (this.activeHandle !== null) {
      this.scheduler.cancelFrame(this.activeHandle);
      this.activeHandle = null;
    }
  }

  animateTo(
    target: number,
    options: TimingOptions = {},
    onComplete?: (finished: boolean) => void
  ): void {
    this.stop();
    const durationMs = options.durationMs ?? 320;
    const easing = options.easing ?? easeOutCubic;
    const startValue = this.value;

    if (durationMs <= 0 || Math.abs(target - startValue) === 0) {
      this.velocity = 0;
      this.emit(target);
      onComplete?.(true);
      return;
    }

    const startTime = this.scheduler.now();

    const step = (timestamp: number) => {
      const elapsed = Math.max(0, timestamp - startTime);
      const rawT = Math.min(1, elapsed / durationMs);
      const eased = easing(rawT);
      const next = startValue + (target - startValue) * eased;
      this.emit(next);

      if (rawT >= 1) {
        this.activeHandle = null;
        this.velocity = 0;
        this.emit(target);
        onComplete?.(true);
        return;
      }

      this.activeHandle = this.scheduler.requestFrame(step);
    };

    this.activeHandle = this.scheduler.requestFrame(step);
  }

  animateSpringTo(
    target: number,
    options: SpringOptions = {},
    onComplete?: (finished: boolean) => void
  ): void {
    this.stop();
    const stiffness = options.stiffness ?? 260;
    const damping = options.damping ?? 28;
    const mass = options.mass ?? 1;
    const restDisplacement = options.restDisplacementThreshold ?? 0.001;
    const restSpeed = options.restSpeedThreshold ?? 0.001;

    if (options.initialVelocity !== undefined) {
      this.velocity = options.initialVelocity;
    }

    let lastTime = this.scheduler.now();

    const step = (timestamp: number) => {
      // Cap dt at 32ms to keep integration stable across dropped frames.
      const dt = Math.min(0.032, Math.max(0.001, (timestamp - lastTime) / 1000));
      lastTime = timestamp;

      const displacement = this.value - target;
      const springForce = -stiffness * displacement;
      const dampingForce = -damping * this.velocity;
      const acceleration = (springForce + dampingForce) / mass;

      this.velocity += acceleration * dt;
      const next = this.value + this.velocity * dt;
      this.emit(next);

      if (
        Math.abs(target - next) <= restDisplacement &&
        Math.abs(this.velocity) <= restSpeed
      ) {
        this.activeHandle = null;
        this.velocity = 0;
        this.emit(target);
        onComplete?.(true);
        return;
      }

      this.activeHandle = this.scheduler.requestFrame(step);
    };

    this.activeHandle = this.scheduler.requestFrame(step);
  }

  private emit(nextValue: number): void {
    this.value = nextValue;
    for (const listener of this.listeners) {
      listener(nextValue);
    }
  }
}
