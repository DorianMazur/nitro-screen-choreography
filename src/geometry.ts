import type {
  ElementFrame,
  ScreenRole,
  TransitionDirection,
  TransitionPhase,
  TransitionSession,
} from './types.js';

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function lerp(from: number, to: number, progress: number): number {
  return from + (to - from) * progress;
}

/**
 * Linearly interpolates window frames between two endpoints.
 */
export function interpolateFrame(
  from: ElementFrame,
  to: ElementFrame,
  progress: number
): ElementFrame {
  return {
    x: lerp(from.x, to.x, progress),
    y: lerp(from.y, to.y, progress),
    width: Math.max(0, lerp(from.width, to.width, progress)),
    height: Math.max(0, lerp(from.height, to.height, progress)),
  };
}

export interface FrameTransform {
  readonly translateX: number;
  readonly translateY: number;
  readonly scaleX: number;
  readonly scaleY: number;
}

/**
 * Computes center-anchored translation + scale that maps `base` onto `current`.
 * Suitable for NitroUI's `view.setTranslation(...)` and `view.setScale(...)`.
 */
export function deriveTransformFromFrames(
  base: ElementFrame,
  current: ElementFrame
): FrameTransform {
  const baseCenterX = base.x + base.width / 2;
  const baseCenterY = base.y + base.height / 2;
  const currentCenterX = current.x + current.width / 2;
  const currentCenterY = current.y + current.height / 2;

  return {
    translateX: currentCenterX - baseCenterX,
    translateY: currentCenterY - baseCenterY,
    scaleX: base.width > 0 ? current.width / base.width : 1,
    scaleY: base.height > 0 ? current.height / base.height : 1,
  };
}

export interface ScreenFadeConfig {
  readonly during: readonly [number, number];
}

export function getScreenRole(
  session: TransitionSession | null,
  screenId: string
): ScreenRole {
  if (!session) return 'inactive';
  if (session.sourceScreenId === screenId) return 'source';
  if (session.targetScreenId === screenId) return 'target';
  return 'inactive';
}

/**
 * Direction-agnostic screen opacity derivation matching screen-choreography's
 * collapsed (0) <-> expanded (1) progress semantics.
 */
export function deriveScreenOpacity(
  direction: TransitionDirection,
  role: ScreenRole,
  phase: TransitionPhase,
  progress: number,
  screenFade?: ScreenFadeConfig
): number {
  if (
    role === 'inactive' ||
    phase === 'idle' ||
    phase === 'completing' ||
    phase === 'cancelling'
  ) {
    return 1;
  }

  if (phase === 'preparing') {
    if (role === 'target') {
      return direction === 'backward' ? 1 : 0;
    }
    return 1;
  }

  const isExpandedScreen =
    direction === 'forward' ? role === 'target' : role === 'source';
  const [start, end] = screenFade?.during ?? [0, 0.4];
  const expandedOpacity = clamp((progress - start) / (end - start), 0, 1);
  return isExpandedScreen ? expandedOpacity : 1 - expandedOpacity;
}
