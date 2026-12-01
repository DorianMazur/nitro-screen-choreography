# nitro-screen-choreography

Choreographed multi-element shared transitions for [NitroUI](https://github.com/margelo/nitro-ui).

> **Early Alpha (`0.0.1-alpha.0`)** — Core registration, group-scoped pair matching, synchronous window-frame measurement, frame interpolation, and a main-thread progress clock are implemented. Native overlay window hosting and `nitro-ui-navigation` stack integration are under active development.

## Why NitroUI?

Because NitroUI runs Hermes and React synchronously on the native UI thread and exposes direct `View.getFrameInWindow()` measurement and native view mutations, multi-element choreography does not need Fabric shadow-tree observers, JS-to-UI bridges, or worklet serialization.

## Included in this alpha

- `ChoreographyRegistry` — compound `(screenId, groupId, id)` registration, group-scoped pair discovery, and synchronous frame capture via `view.getFrameInWindow()`.
- `ProgressClock` — interruptible `0 -> 1` progress clock driven by `requestAnimationFrame` with spring and eased timing curves, plus manual scrubbing (`setProgress`).
- Geometry & visibility helpers — `interpolateFrame`, `deriveTransformFromFrames`, and direction-agnostic `deriveScreenOpacity`.
- React primitives — `ChoreographyProvider`, `useChoreography`, `useChoreographyProgress`, and `useSharedElement`.

## License

MIT
