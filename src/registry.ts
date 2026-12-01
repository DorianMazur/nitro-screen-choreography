import type {
  ElementFrame,
  ElementPresentation,
  FrozenEndpoint,
  MatchedPair,
  NitroViewLike,
  RegisteredElement,
} from './types.js';

export const DEFAULT_GROUP_ID = 'default';

export function makeElementKey(
  screenId: string,
  groupId: string,
  id: string
): string {
  return `${screenId}::${groupId}::${id}`;
}

export function isValidFrame(frame: ElementFrame | null | undefined): frame is ElementFrame {
  if (!frame) return false;
  return (
    Number.isFinite(frame.x) &&
    Number.isFinite(frame.y) &&
    Number.isFinite(frame.width) &&
    Number.isFinite(frame.height) &&
    frame.width > 0 &&
    frame.height > 0
  );
}

/**
 * Measures a NitroUI view synchronously in window coordinates.
 */
export function measureNitroView(view: NitroViewLike | null): ElementFrame | null {
  if (!view) return null;
  const frame = view.getFrameInWindow();
  if (!isValidFrame(frame)) return null;
  return {
    x: frame.x,
    y: frame.y,
    width: frame.width,
    height: frame.height,
  };
}

export interface RegisterElementInput {
  id: string;
  screenId: string;
  groupId?: string;
  getView: () => NitroViewLike | null;
  getPresentation?: () => ElementPresentation;
}

/**
 * Compound-keyed registry for NitroUI shared elements.
 * Registrations are keyed by `(screenId, groupId, id)` and pair discovery is
 * scoped to the requested group.
 */
export class ChoreographyRegistry {
  private readonly elements = new Map<string, RegisteredElement>();

  register(input: RegisterElementInput): () => void {
    const groupId = input.groupId ?? DEFAULT_GROUP_ID;
    const key = makeElementKey(input.screenId, groupId, input.id);
    const entry: RegisteredElement = {
      id: input.id,
      groupId,
      screenId: input.screenId,
      getView: input.getView,
      getPresentation: input.getPresentation ?? (() => ({})),
    };
    this.elements.set(key, entry);

    return () => {
      if (this.elements.get(key) === entry) {
        this.elements.delete(key);
      }
    };
  }

  get(
    screenId: string,
    id: string,
    groupId: string = DEFAULT_GROUP_ID
  ): RegisteredElement | undefined {
    return this.elements.get(makeElementKey(screenId, groupId, id));
  }

  getScreenElements(screenId: string, groupId?: string): RegisteredElement[] {
    const result: RegisteredElement[] = [];
    for (const element of this.elements.values()) {
      if (element.screenId !== screenId) continue;
      if (groupId !== undefined && element.groupId !== groupId) continue;
      result.push(element);
    }
    return result;
  }

  /**
   * Captures a frozen snapshot of all valid element frames for a screen/group.
   * Useful before navigation if the source screen may detach or move.
   */
  captureScreen(
    screenId: string,
    groupId: string = DEFAULT_GROUP_ID
  ): Map<string, FrozenEndpoint> {
    const captured = new Map<string, FrozenEndpoint>();
    for (const element of this.getScreenElements(screenId, groupId)) {
      const frame = measureNitroView(element.getView());
      if (!frame) continue;
      captured.set(element.id, {
        screenId,
        frame,
        presentation: element.getPresentation(),
      });
    }
    return captured;
  }

  /**
   * Resolves matching pairs between `sourceScreenId` and `targetScreenId` within `groupId`.
   * Accepts an optional pre-navigation source snapshot.
   */
  resolvePairs(options: {
    sourceScreenId: string;
    targetScreenId: string;
    groupId?: string;
    capturedSource?: ReadonlyMap<string, FrozenEndpoint>;
  }): MatchedPair[] {
    const groupId = options.groupId ?? DEFAULT_GROUP_ID;
    const sourceEndpoints =
      options.capturedSource ?? this.captureScreen(options.sourceScreenId, groupId);
    const targetEndpoints = this.captureScreen(options.targetScreenId, groupId);

    const pairs: MatchedPair[] = [];
    for (const [id, source] of sourceEndpoints.entries()) {
      const target = targetEndpoints.get(id);
      if (!target) continue;
      const zIndex = target.presentation.zIndex ?? source.presentation.zIndex ?? 0;
      pairs.push({
        id,
        groupId,
        zIndex,
        source,
        target,
      });
    }

    pairs.sort((a, b) => a.zIndex - b.zIndex);
    return pairs;
  }

  clear(): void {
    this.elements.clear();
  }

  get size(): number {
    return this.elements.size;
  }
}
