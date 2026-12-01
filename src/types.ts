export interface ElementFrame {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Minimal structural contract matching NitroUI's native `View` hybrid object.
 * Decoupled so core logic works with any NitroUI view or test double.
 */
export interface NitroViewLike {
  getFrameInWindow(): ElementFrame;
  setHidden?(hidden: boolean): void;
  setFrame?(frame: ElementFrame): void;
  setTranslation?(x: number, y: number, z: number): void;
  setScale?(x: number, y: number, z: number): void;
  opacity?: number;
}

export interface ElementPresentation {
  readonly zIndex?: number;
  readonly cornerRadius?: number;
  readonly metadata?: unknown;
}

export interface RegisteredElement {
  readonly id: string;
  readonly groupId: string;
  readonly screenId: string;
  readonly getView: () => NitroViewLike | null;
  readonly getPresentation: () => ElementPresentation;
}

export interface FrozenEndpoint {
  readonly screenId: string;
  readonly frame: ElementFrame;
  readonly presentation: ElementPresentation;
}

export interface MatchedPair {
  readonly id: string;
  readonly groupId: string;
  readonly zIndex: number;
  readonly source: FrozenEndpoint;
  readonly target: FrozenEndpoint;
}

export type TransitionDirection = 'forward' | 'backward';

export type TransitionPhase =
  | 'idle'
  | 'preparing'
  | 'active'
  | 'completing'
  | 'cancelling';

export type ScreenRole = 'source' | 'target' | 'inactive';

export interface TransitionSession {
  readonly id: string;
  readonly groupId: string;
  readonly direction: TransitionDirection;
  readonly phase: TransitionPhase;
  readonly sourceScreenId: string;
  readonly targetScreenId: string;
  readonly pairs: readonly MatchedPair[];
}

export interface TimingOptions {
  /** Duration in milliseconds. Defaults to 320. */
  durationMs?: number;
  /** Custom easing curve mapping [0, 1] -> [0, 1]. */
  easing?: (t: number) => number;
}

export interface SpringOptions {
  /** Spring stiffness. Defaults to 260. */
  stiffness?: number;
  /** Spring damping. Defaults to 28. */
  damping?: number;
  /** Spring mass. Defaults to 1. */
  mass?: number;
  /** Initial velocity in progress units per second. Defaults to 0. */
  initialVelocity?: number;
  /** Rest displacement threshold. Defaults to 0.001. */
  restDisplacementThreshold?: number;
  /** Rest speed threshold. Defaults to 0.001. */
  restSpeedThreshold?: number;
}

export type ProgressListener = (progress: number) => void;
