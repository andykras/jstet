// Engine coordinates are zero-based array indices: x=0 and x=width-1 are walls,
// y=0 is the floor. The displayed board runs from y=height-1 at top to y=1 at bottom.
// This mapping does not depend on the current viewport or CSS cell size.
export function toVisualFxCell(x, y, { width, height } = {}) {
  if (![x, y, width, height].every(Number.isInteger) || width < 3 || height < 2) return null
  if (x < 1 || x >= width - 1 || y < 1 || y >= height) return null
  return Object.freeze({ column: x - 1, row: height - 1 - y })
}

// The renderer's one-based template coordinates are the same coordinates used
// by getWellValue(). Check the actual falling piece, not a color or cell value:
// settled blocks can have exactly the same color as the active piece.
export function isActivePieceCell(x, y, pieces, item) {
  if (!item || !pieces) return false
  const piece = pieces[item.T]
  if (!piece) return false
  const px = x - item.X - 1
  const py = y - item.Y - 1
  if (px < 0 || py < 0 || px >= piece.size || py >= piece.size) return false
  return piece.get(px, py, item.R) > 0
}

// Build visual-only cells and exterior edges for the interpolated piece.
// In the original one-grid renderer *filled* cells never own their left or
// bottom borders: the neighboring empty/settled cells paint those edges.
// Reusing the filled-cell border with left/bottom restored moves its outline
// inward by 1px and doubles seams when the piece touches settled tiles.
// The floating layer has no rendered empty neighbors, so it must draw just
// the genuinely exposed exterior edges at those neighbors' coordinates.
export function getFloatingPieceGeometry(shape, item, settled, fx = false) {
  if (!shape || !item || !settled) return { blocks: [], edges: [] }
  const blocks = []
  const edges = []
  for (let y = 0; y < shape.size; y++) {
    for (let x = 0; x < shape.size; x++) {
      const color = shape.get(x, y, item.R)
      if (!(color > 0)) continue
      blocks.push({
        key: x + ':' + y, x, y,
        classes: {
          ['N' + color]: true,
          item: true,
          left: true, // original filled tiles omit left and bottom
          bottom: true,
          'fx-active': fx
        }
      })

      const worldX = item.X + x
      const worldY = item.Y + y
      const left = settled[worldY]?.[worldX - 1]
      const below = settled[worldY - 1]?.[worldX]
      const pieceLeft = shape.get(x - 1, y, item.R) > 0
      const pieceBelow = shape.get(x, y - 1, item.R) > 0

      // No exterior duplicate when another tile (moving or settled) already
      // owns the seam. The invisible wall and floor are excluded from the well
      // and the frame provides their outer boundary.
      const exposedLeft = worldX > 1 && !pieceLeft && (left == null || left === 0)
      if (exposedLeft) {
        edges.push({ key: 'left:' + x + ':' + y, x, y, side: 'left' })
      }
      if (worldY > 1 && !pieceBelow && (below == null || below === 0)) {
        // Close the 1px corner where the separately painted left/bottom edges
        // meet. Without this, the bottom edge starts just to the right of
        // the exposed left edge, leaving a tiny missing square.
        edges.push({ key: 'bottom:' + x + ':' + y, x, y, side: 'bottom', joinLeft: exposedLeft })
      }
    }
  }
  return { blocks, edges }
}

// Snapshot just the occupied cells of one piece for transient visuals.
// Never hand the FX layer a mutable reference to live piece/board arrays.
export function getPieceFxCells(item, pieces, dimensions) {
  if (!item || !pieces || !dimensions) return Object.freeze([])
  const piece = pieces[item.T]
  if (!piece) return Object.freeze([])

  const cells = []
  for (let y = 0; y < piece.size; y++) {
    for (let x = 0; x < piece.size; x++) {
      const color = piece.get(x, y, item.R)
      if (!Number.isInteger(color) || color <= 0) continue
      const position = toVisualFxCell(item.X + x, item.Y + y, dimensions)
      if (position) cells.push(Object.freeze({ ...position, color }))
    }
  }
  return Object.freeze(cells)
}

// Capture only positive playable values before the engine marks matches as -2.
// Called at discrete detection boundaries, never on every animation frame.
export function captureClearCandidates(cells) {
  if (!cells) return []
  const candidates = []
  for (let y = 1; y < cells.height; y++) {
    for (let x = 1; x < cells.width - 1; x++) {
      const color = cells[y][x]
      if (color > 0) candidates.push({ x, y, color })
    }
  }
  return candidates
}

// Keep the original color and position of every cell the engine will remove.
// The detected group is the authority: the TetColor detector never marks the
// top visible row as -2 even though the removal compaction deletes it there.
// Callers without a group predicate keep the historical -2-mark behavior.
export function markedClearFxCells(candidates, cells, isDetected = null) {
  if (!cells || !candidates?.length) return Object.freeze([])
  const marked = []
  for (const { x, y, color } of candidates) {
    const detected = isDetected ? isDetected(x, y) : cells[y][x] === -2
    if (!detected) continue
    const position = toVisualFxCell(x, y, cells)
    if (position) marked.push(Object.freeze({ ...position, color }))
  }
  return Object.freeze(marked)
}

// Batch mode allows another lock while an earlier clear group is still
// pending; accumulate both groups so the first one keeps its charge and
// release effects. Cells are disjoint within one clearing lifecycle.
export function mergeClearFxCells(current, fresh) {
  if (!Array.isArray(fresh) || !fresh.length) return Array.isArray(current) ? current : Object.freeze([])
  if (!Array.isArray(current) || !current.length) return fresh
  const seen = new Set(current.map(cell => cell.column + ':' + cell.row))
  const merged = current.slice()
  for (const cell of fresh) {
    const key = cell.column + ':' + cell.row
    if (!seen.has(key)) {
      seen.add(key)
      merged.push(cell)
    }
  }
  return Object.freeze(merged)
}

// Single-step clearing removes exactly one TetColor cell or one Classic row.
// The row/column filter is based on the original detection snapshot, even if
// the underlying board cells have since shifted under gravity.
export function clearStepFxCells(cells, mode, x, y, dimensions) {
  const position = toVisualFxCell(x, y, dimensions)
  if (!position || !cells?.length) return Object.freeze([])
  return Object.freeze(cells.filter(cell =>
    cell.row === position.row && (mode === 'classic' || cell.column === position.column)))
}

// Keep celebration labels near the actual awarded match, rather than
// positioning by the HUD or the next active piece.
export function getFxAnchor(cells) {
  if (!Array.isArray(cells) || !cells.length) return null
  let column = 0
  let row = 0
  let count = 0
  for (const cell of cells) {
    if (!Number.isFinite(cell.column) || !Number.isFinite(cell.row)) continue
    column += cell.column
    row += cell.row
    count++
  }
  if (!count) return null
  return Object.freeze({ column: column / count, row: row / count })
}

// A large Classic clear can contain 40+ blocks. Show a representative,
// evenly spaced subset instead of allocating then discarding excess overlays.
// Never mutate the original (frozen) engine snapshot.
export function sampleFxCells(cells, limit) {
  if (!Array.isArray(cells) || !Number.isInteger(limit) || limit <= 0) return []
  if (cells.length <= limit) return cells
  const selected = []
  for (let i = 0; i < limit; i++) {
    const index = Math.floor(i * cells.length / limit)
    selected.push(cells[index])
  }
  return selected
}
