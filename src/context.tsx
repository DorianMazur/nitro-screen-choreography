import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type RefObject,
} from 'react';
import { ProgressClock } from './clock.js';
import { ChoreographyRegistry, DEFAULT_GROUP_ID } from './registry.js';
import type {
  ElementPresentation,
  NitroViewLike,
  TransitionDirection,
  TransitionSession,
} from './types.js';

export interface ChoreographyActions {
  readonly registry: ChoreographyRegistry;
  readonly clock: ProgressClock;
  startSession(options: {
    sourceScreenId: string;
    targetScreenId: string;
    direction: TransitionDirection;
    groupId?: string;
  }): TransitionSession | null;
  endSession(): void;
}

const ChoreographyActionsContext = createContext<ChoreographyActions | null>(null);
const ChoreographySessionContext = createContext<TransitionSession | null>(null);

export interface ChoreographyProviderProps {
  children: ReactNode;
}

export function ChoreographyProvider({ children }: ChoreographyProviderProps) {
  const registryRef = useRef<ChoreographyRegistry | null>(null);
  if (!registryRef.current) {
    registryRef.current = new ChoreographyRegistry();
  }

  const clockRef = useRef<ProgressClock | null>(null);
  if (!clockRef.current) {
    clockRef.current = new ProgressClock(0);
  }

  const sessionCounterRef = useRef(0);
  const [session, setSession] = useState<TransitionSession | null>(null);

  const actions = useMemo<ChoreographyActions>(() => {
    const registry = registryRef.current!;
    const clock = clockRef.current!;

    return {
      registry,
      clock,
      startSession({ sourceScreenId, targetScreenId, direction, groupId }) {
        const resolvedGroup = groupId ?? DEFAULT_GROUP_ID;
        const pairs = registry.resolvePairs({
          sourceScreenId,
          targetScreenId,
          groupId: resolvedGroup,
        });
        if (pairs.length === 0) {
          return null;
        }
        sessionCounterRef.current += 1;
        const nextSession: TransitionSession = {
          id: `session-${sessionCounterRef.current}`,
          groupId: resolvedGroup,
          direction,
          phase: 'active',
          sourceScreenId,
          targetScreenId,
          pairs,
        };
        setSession(nextSession);
        return nextSession;
      },
      endSession() {
        clock.stop();
        setSession(null);
      },
    };
  }, []);

  useEffect(() => {
    const clock = clockRef.current!;
    const registry = registryRef.current!;
    return () => {
      clock.stop();
      registry.clear();
    };
  }, []);

  return (
    <ChoreographyActionsContext.Provider value={actions}>
      <ChoreographySessionContext.Provider value={session}>
        {children}
      </ChoreographySessionContext.Provider>
    </ChoreographyActionsContext.Provider>
  );
}

export function useChoreographyActions(): ChoreographyActions {
  const actions = useContext(ChoreographyActionsContext);
  if (!actions) {
    throw new Error('useChoreographyActions must be used inside a ChoreographyProvider.');
  }
  return actions;
}

export function useChoreographySession(): TransitionSession | null {
  return useContext(ChoreographySessionContext);
}

/**
 * Subscribes to the provider's shared `0 -> 1` transition progress.
 */
export function useChoreographyProgress(): number {
  const { clock } = useChoreographyActions();
  return useSyncExternalStore(
    (onStoreChange) => clock.subscribe(onStoreChange),
    () => clock.progress,
    () => 0
  );
}

export interface UseSharedElementOptions {
  id: string;
  screenId: string;
  groupId?: string;
  ref: RefObject<NitroViewLike | null>;
  presentation?: ElementPresentation;
}

/**
 * Registers a NitroUI view ref stably by `(screenId, groupId, id)`.
 * Presentation updates are read through a ref so registration never churns on re-render.
 */
export function useSharedElement({
  id,
  screenId,
  groupId = DEFAULT_GROUP_ID,
  ref,
  presentation,
}: UseSharedElementOptions): void {
  const { registry } = useChoreographyActions();
  const presentationRef = useRef<ElementPresentation>(presentation ?? {});
  presentationRef.current = presentation ?? {};

  useEffect(() => {
    return registry.register({
      id,
      screenId,
      groupId,
      getView: () => ref.current,
      getPresentation: () => presentationRef.current,
    });
  }, [registry, id, screenId, groupId, ref]);
}
