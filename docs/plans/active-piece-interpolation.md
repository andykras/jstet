# Continuous Level-Based Gravity — Visual Prototype

> Status: **IMPLEMENTED FOR MANUAL EVALUATION — DRAFT**
> Scope: modern TetColor / Classic, gravity only. Legacy unchanged.
> Related: PR #23 (10 ms Soft Drop), Visual FX 2077.

## Goal

Replace the visually discrete ordinary gravity (one cell per level-dependent
interval) with a smooth descent at **the same effective speed**. Do not
change simulation, collision, lock, input timing, clears or scoring.

This is NOT interpolation for Soft Drop or horizontal controls. Soft Drop
keeps the existing 10 ms setting; Hard Drop stays instant. The feature is
**opt-in**: Appearance → Smooth movement, default OFF, persisted in existing
v1 preferences. With it OFF, the original one-grid renderer and cell classes
are used and no presentation RAF loop runs.

## Implementation

- `src/utils/game.js` exposes `game.visualGravityProgress(now)`. It reads
  the existing gravity counter and speed, yielding the normalized fraction
  of the *upcoming* cell interval. No game state is advanced for rendering.
- It returns zero during pause, bonus hold, pending lock scheduling, Soft
  Drop and blocked single-cell clears. Before returning a positive fraction,
  it performs a **read-only collision check against the next gravity row**
  using the same occupancy conditions as the engine's `set()` logic.
- `src/components/themes/tetcolor.vue` paints the active piece in a
  separate, non-interactive layer. The base grid draws settled cells only;
  active cells are rendered once, with original colors and **border ownership**.
  The original filled-cell `left` and `bottom` classes are effectively
  always true, so those borders are removed; the adjacent empty/settled grid
  cells draw them on their right/top edges. The moving layer cannot depend
  on grid empty neighbors, so `getFloatingPieceGeometry()` emits only the
  left/bottom edges that are truly exposed, at their neighboring cell's
  position. If the neighbor is a settled tile, its existing right/top border
  remains the only border at the seam (no double-thickness contact).
  Empty background cells behind an active tile do not draw redundant right/
  top borders against adjacent settled cells. Where an exposed left edge meets
  an exposed bottom edge, the bottom edge extends left by 1 CSS pixel to close
  the otherwise missing corner; this does not extend the seam where there is
  an adjacent active or settled tile.
  Above-rim spawn cells remain in the overlay during immediate rotations;
  the layer intentionally allows overflow until they enter the playable
  area. Spawn Y and physics are unchanged.
- The wrapper's integer X/Y position is anchored by CSS `left` and
  `bottom` using exactly the same `--jstet-cell-size` geometry as the
  settled grid. A presentation-only RAF applies **only the fractional
  downward offset** with `translate3d(0, dy, 0)`, derived from the
  existing gravity clock. The offset is quantized in screen-space device
  pixels (`devicePixelRatio`) **relative to the grid origin**, so it is
  exactly zero at each integer step and preserves the same subpixel raster
  phase as settled tiles. Transforming the entire X/Y position instead
  caused faint border fringes and differences on landing.
  No per-frame Vuex mutations, bus events or board cloning are introduced.
- Pause, reduced motion (either in Settings or at OS level), hidden tabs and
  blocked downward motion snap to the integer position. Element measurements
  are refreshed on resize. Reduced motion takes precedence over Smooth movement.
- Empty and ragged cells are filtered with `color > 0`; a formerly used
  `color <= 0` guard unintentionally let `undefined` through and generated
  grey `Nundefined` blocks around some rotated shapes.
- Legacy `stakan.vue` is unchanged.

## Why predictive interpolation

An ordinary post-step CSS transition would animate the piece only **after**
a logical row change and could leave its display trailing the engine by
one row. This prototype instead visually traverses the next row during the
already-existing interval, arriving at its logical destination as the
engine performs the next discrete step.

## Manual preview / known trade-offs

- Experimental: visual prediction may snap to a logical row when the player
  moves horizontally over a new obstacle, during a collision, when a pause
  starts, or when a clear/bonus interrupts gravity. No predicted position is
  ever used for collision, locking, bonus or scoring.
- Normal gravity should look continuous at low levels and retain its
  level-based cadence. Soft Drop should feel as it does on master.
- Compare TetColor and Classic on desktop and phone, with Visual FX OFF
  and Reduced Motion OFF. Toggle Smooth movement OFF/ON mid-session and after
  reloading to confirm persistence and exact baseline fallback. Check
  pause/resume, walls, floor, turning, large ragged pieces, fast sideways
  input, fresh spawns, clears, level changes and Game Over.
- Check Reduced Motion ON (including the OS setting): no fractional
  movement should be rendered.
- The full regression/test/QA cycle has intentionally not been run;
  this branch is a temporary visual experiment, not a production release.

## Deployment

Deploy the exact PR branch commit, **without merging**, using the existing
versioned/rollback-capable deployment flow. A production build is necessary;
skip tests/lint as requested for this manual evaluation. Do not change
leaderboard backend, API or data. Restore the previous release if needed.
