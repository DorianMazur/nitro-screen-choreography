import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ChoreographyRegistry,
  ProgressClock,
  deriveScreenOpacity,
  deriveTransformFromFrames,
  interpolateFrame,
} from '../dist/index.js';

function createMockView(frame) {
  return {
    getFrameInWindow() {
      return frame;
    },
  };
}

function createManualScheduler() {
  let nowMs = 0;
  let nextHandle = 1;
  const callbacks = new Map();

  return {
    scheduler: {
      now: () => nowMs,
      requestFrame(cb) {
        const handle = nextHandle++;
        callbacks.set(handle, cb);
        return handle;
      },
      cancelFrame(handle) {
        callbacks.delete(handle);
      },
    },
    step(deltaMs) {
      nowMs += deltaMs;
      const pending = Array.from(callbacks.entries());
      callbacks.clear();
      for (const [, cb] of pending) {
        cb(nowMs);
      }
    },
  };
}

describe('ChoreographyRegistry', () => {
  it('registers by compound key and resolves group-scoped pairs sorted by zIndex', () => {
    const registry = new ChoreographyRegistry();

    const unregisterCard = registry.register({
      id: 'card',
      screenId: 'list',
      groupId: 'item-1',
      getView: () => createMockView({ x: 16, y: 80, width: 140, height: 100 }),
      getPresentation: () => ({ zIndex: 1, cornerRadius: 12 }),
    });
    registry.register({
      id: 'avatar',
      screenId: 'list',
      groupId: 'item-1',
      getView: () => createMockView({ x: 24, y: 90, width: 40, height: 40 }),
      getPresentation: () => ({ zIndex: 5 }),
    });
    registry.register({
      id: 'card',
      screenId: 'list',
      groupId: 'item-2',
      getView: () => createMockView({ x: 170, y: 80, width: 140, height: 100 }),
    });

    registry.register({
      id: 'card',
      screenId: 'detail',
      groupId: 'item-1',
      getView: () => createMockView({ x: 0, y: 0, width: 390, height: 320 }),
      getPresentation: () => ({ zIndex: 1, cornerRadius: 0 }),
    });
    registry.register({
      id: 'avatar',
      screenId: 'detail',
      groupId: 'item-1',
      getView: () => createMockView({ x: 20, y: 48, width: 64, height: 64 }),
      getPresentation: () => ({ zIndex: 5 }),
    });

    const pairs = registry.resolvePairs({
      sourceScreenId: 'list',
      targetScreenId: 'detail',
      groupId: 'item-1',
    });

    assert.equal(pairs.length, 2);
    assert.deepEqual(
      pairs.map((p) => p.id),
      ['card', 'avatar']
    );
    assert.equal(pairs[0].source.frame.width, 140);
    assert.equal(pairs[0].target.frame.width, 390);

    unregisterCard();
    const afterUnregister = registry.resolvePairs({
      sourceScreenId: 'list',
      targetScreenId: 'detail',
      groupId: 'item-1',
    });
    assert.deepEqual(
      afterUnregister.map((p) => p.id),
      ['avatar']
    );
  });

  it('uses pre-navigation source capture even after source elements unmount', () => {
    const registry = new ChoreographyRegistry();
    const unregisterSource = registry.register({
      id: 'hero',
      screenId: 'home',
      groupId: 'trip-7',
      getView: () => createMockView({ x: 10, y: 20, width: 100, height: 80 }),
    });

    const capturedSource = registry.captureScreen('home', 'trip-7');
    unregisterSource();

    registry.register({
      id: 'hero',
      screenId: 'detail',
      groupId: 'trip-7',
      getView: () => createMockView({ x: 0, y: 0, width: 400, height: 300 }),
    });

    const pairs = registry.resolvePairs({
      sourceScreenId: 'home',
      targetScreenId: 'detail',
      groupId: 'trip-7',
      capturedSource,
    });

    assert.equal(pairs.length, 1);
    assert.deepEqual(pairs[0].source.frame, { x: 10, y: 20, width: 100, height: 80 });
  });

  it('ignores views with empty or non-finite frames', () => {
    const registry = new ChoreographyRegistry();
    registry.register({
      id: 'empty',
      screenId: 'a',
      getView: () => createMockView({ x: 0, y: 0, width: 0, height: 100 }),
    });
    registry.register({
      id: 'empty',
      screenId: 'b',
      getView: () => createMockView({ x: 0, y: 0, width: 100, height: 100 }),
    });

    const pairs = registry.resolvePairs({ sourceScreenId: 'a', targetScreenId: 'b' });
    assert.equal(pairs.length, 0);
  });
});

describe('geometry and screen opacity', () => {
  it('interpolates frames and derives center-anchored transforms', () => {
    const from = { x: 20, y: 40, width: 100, height: 50 };
    const to = { x: 0, y: 0, width: 200, height: 100 };

    const mid = interpolateFrame(from, to, 0.5);
    assert.deepEqual(mid, { x: 10, y: 20, width: 150, height: 75 });

    const transform = deriveTransformFromFrames(from, to);
    // base center: (70, 65), target center: (100, 50)
    assert.deepEqual(transform, {
      translateX: 30,
      translateY: -15,
      scaleX: 2,
      scaleY: 2,
    });
  });

  it('derives direction-agnostic screen opacity', () => {
    assert.equal(deriveScreenOpacity('forward', 'target', 'preparing', 0), 0);
    assert.equal(deriveScreenOpacity('backward', 'target', 'preparing', 1), 1);
    assert.equal(deriveScreenOpacity('forward', 'target', 'active', 0.2), 0.5);
    assert.equal(deriveScreenOpacity('forward', 'source', 'active', 0.2), 0.5);
    assert.equal(deriveScreenOpacity('backward', 'source', 'active', 0.4), 1);
    assert.equal(deriveScreenOpacity('backward', 'target', 'active', 0.4), 0);
  });
});

describe('ProgressClock', () => {
  it('animates timing curves to completion and supports interruption', () => {
    const { scheduler, step } = createManualScheduler();
    const clock = new ProgressClock(0, scheduler);
    const seen = [];
    clock.subscribe((p) => seen.push(p));

    let completed = false;
    clock.animateTo(1, { durationMs: 200, easing: (t) => t }, (finished) => {
      completed = finished;
    });

    step(100);
    assert.equal(clock.progress, 0.5);
    assert.equal(completed, false);

    step(100);
    assert.equal(clock.progress, 1);
    assert.equal(completed, true);
    assert.ok(seen.length >= 2);
  });

  it('animates spring transitions to rest and supports manual scrubbing', () => {
    const { scheduler, step } = createManualScheduler();
    const clock = new ProgressClock(0, scheduler);
    let finished = false;

    clock.animateSpringTo(1, { stiffness: 300, damping: 30 }, (ok) => {
      finished = ok;
    });

    for (let i = 0; i < 120 && clock.isRunning; i += 1) {
      step(16);
    }

    assert.equal(finished, true);
    assert.equal(clock.progress, 1);

    clock.setProgress(0.35);
    assert.equal(clock.isRunning, false);
    assert.equal(clock.progress, 0.35);
  });
});
