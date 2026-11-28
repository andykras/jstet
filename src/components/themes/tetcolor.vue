<template>
  <div class="tetcolor-board"
       role="img"
       aria-label="Playing field">
    <div v-for="y in getDimensions.height"
         :key="y"
         class="tetcolor-board__row">
      <template v-for="x in getDimensions.width">
        <div v-if="!isBorder(x, y)"
             :key="x"
             class="game-cell"
             :class="getThemeClass(x, y)">
        </div>
      </template>
    </div>
    <!-- Active piece is painted once, independently of the settled grid.
         Its vertical transform is driven by the gravity clock, not Vuex. -->
    <div v-if="activePiece"
         class="gravity-piece-layer"
         aria-hidden="true">
      <div ref="gravityPiece"
           class="gravity-piece"
           :style="{
             left: `calc((${activePiece.X} - 1) * var(--jstet-cell-size))`,
             bottom: `calc((${activePiece.Y} - 1) * var(--jstet-cell-size))`
           }">
        <!-- The FX skin sets .game-cell.item to position:relative, so the
             explicit inline position preserves overlay geometry when FX is on. -->
        <div v-for="cell in activePiece.blocks"
             :key="cell.key"
             class="game-cell gravity-piece__cell"
             :class="cell.classes"
             :style="{
               position: 'absolute',
               left: `calc(${cell.x} * var(--jstet-cell-size))`,
               bottom: `calc(${cell.y} * var(--jstet-cell-size))`
             }"></div>
        <!-- In the legacy grid, the EMPTY cell to the left/below draws these
             edges. The moving piece has no such cells, so draw only exposed
             edges once at the original grid coordinates. -->
        <div v-for="edge in activePiece.edges"
             :key="edge.key"
             class="gravity-piece__edge"
             :class="'gravity-piece__edge--' + edge.side"
             :style="{
               left: `calc(${edge.x} * var(--jstet-cell-size) - ${edge.side === 'left' || edge.joinLeft ? '1px' : '0px'})`,
               bottom: `calc(${edge.y} * var(--jstet-cell-size) - ${edge.side === 'bottom' ? '1px' : '0px'})`,
               width: edge.side === 'bottom' ? `calc(var(--jstet-cell-size) + ${edge.joinLeft ? '1px' : '0px'})` : undefined
             }"></div>
      </div>
    </div>
    <VisualFxOverlay v-if="visualFx"
                     :reduced-motion="reducedMotion" />
    <BonusRewardOverlay />
  </div>
</template>

<script>
import { mapGetters } from 'vuex'
import { isActivePieceCell, getFloatingPieceGeometry } from '@/utils/visualFx.js'
import { game } from '@/utils/game.js'
import VisualFxOverlay from '@/components/VisualFxOverlay.vue'
import BonusRewardOverlay from '@/components/BonusRewardOverlay.vue'

export default {
  name: 'TetcolorBoard',
  components: { VisualFxOverlay, BonusRewardOverlay },
  props: {
    visualFx: { type: Boolean, default: false },
    smoothMovement: { type: Boolean, default: false },
    reducedMotion: { type: Boolean, default: false }
  },
  data() {
    return { cellSize: 0, osReducedMotion: false }
  },
  computed: {
    ...mapGetters(['getWellValue', 'getDimensions']),
    activePiece() {
      if (!this.smoothMovement) return null
      const { item, pieces, cells } = this.$store.state
      if (!item || !pieces || !cells) return null
      const shape = pieces[item.T]
      if (!shape) return null

      // Keep above-rim cells in the layer; the helper also reproduces the
      // original border ownership at contacts with the settled field.
      void this.$store.state.lines
      return { X: item.X, Y: item.Y, ...getFloatingPieceGeometry(shape, item, cells, this.visualFx) }
    }
  },
  watch: {
    smoothMovement(enabled) {
      if (enabled) this.startGravityFrames()
      else this.stopGravityFrames()
    }
  },
  mounted() {
    this.measureCell()
    if (this.smoothMovement) this.startGravityFrames()
    this.onWindowResize = () => this.measureCell()
    window.addEventListener('resize', this.onWindowResize)
    document.addEventListener('visibilitychange', this.onVisibilityChange)
    if (typeof ResizeObserver !== 'undefined') {
      this.cellObserver = new ResizeObserver(this.measureCell)
      this.cellObserver.observe(this.$el)
    }
    if (typeof window.matchMedia === 'function') {
      this.motionMedia = window.matchMedia('(prefers-reduced-motion: reduce)')
      this.osReducedMotion = this.motionMedia.matches
      this.motionChanged = event => { this.osReducedMotion = event.matches }
      if (this.motionMedia.addEventListener) this.motionMedia.addEventListener('change', this.motionChanged)
      else this.motionMedia.addListener(this.motionChanged)
    }
  },
  updated() {
    if (!this.cellSize) this.measureCell()
  },
  beforeUnmount() {
    this.stopGravityFrames()
    window.removeEventListener('resize', this.onWindowResize)
    document.removeEventListener('visibilitychange', this.onVisibilityChange)
    this.cellObserver?.disconnect()
    if (this.motionMedia) {
      if (this.motionMedia.removeEventListener) this.motionMedia.removeEventListener('change', this.motionChanged)
      else this.motionMedia.removeListener(this.motionChanged)
    }
  },
  methods: {
    startGravityFrames() {
      if (this.gravityFrame != null) return
      this.gravityFrame = requestAnimationFrame(this.paintGravity)
    },
    stopGravityFrames() {
      if (this.gravityFrame != null) cancelAnimationFrame(this.gravityFrame)
      this.gravityFrame = null
    },
    measureCell() {
      const cell = this.$el.querySelector('.tetcolor-board__row .game-cell')
      this.cellSize = cell ? cell.getBoundingClientRect().height : 0
    },
    onVisibilityChange() {
      if (document.hidden && this.$refs.gravityPiece) {
        this.$refs.gravityPiece.style.transform = 'translate3d(0, 0, 0)'
      }
    },
    paintGravity() {
      const element = this.$refs.gravityPiece
      const item = this.$store.state.item
      if (element && item && this.cellSize) {
        const motionDisabled = this.reducedMotion || this.osReducedMotion || document.hidden
        const progress = motionDisabled ? 0 : game.visualGravityProgress(performance.now())
        // The integer cell position is anchored by CSS left/bottom using
        // the SAME grid size as the settled cells. Transform only the
        // fractional gravity motion, never the entire X/Y position: moving
        // the whole wrapper in 3D made 1px borders rasterize differently
        // from the original grid (dark antialiasing fringes).
        const layer = element.parentElement
        const layerBottom = layer.getBoundingClientRect().bottom
        const baseBottom = layerBottom - (item.Y - 1) * this.cellSize
        const offset = progress * this.cellSize
        const dpr = window.devicePixelRatio || 1
        // Keep zero offset exactly at the CSS grid origin. Snap the motion
        // in screen-space device pixels RELATIVE to that origin so borders
        // retain the same raster phase as settled tiles at every step.
        const snapped = (Math.round((baseBottom + offset) * dpr) -
          Math.round(baseBottom * dpr)) / dpr
        element.style.transform = `translate3d(0, ${snapped}px, 0)`
      }
      this.gravityFrame = requestAnimationFrame(this.paintGravity)
    },
    getSettledValue(x, y) {
      // Clearing updates the existing board in place. Keep line count as a
      // reactive dependency, just like the original getWellValue getter.
      void this.$store.state.lines
      return this.$store.state.cells?.[y - 1]?.[x - 1] ?? 0
    },
    getThemeClass(x, y) {
      // Preserve the original single-grid renderer when Smooth movement is
      // disabled. With it enabled, paint only settled cells under the overlay.
      const valueAt = this.smoothMovement ? this.getSettledValue : this.getWellValue
      const val = valueAt(x, y)
      const valL = valueAt(x - 1, y)
      const valU = valueAt(x, y + 1)
      const valR = valueAt(x + 1, y)
      const valD = valueAt(x, y - 1)

      // When the active tile is rendered in the floating layer, don't draw
      // the settled-only empty cell's right/top border underneath it: those
      // edges belong to the moving tile, not a second border in the grid.
      const floatingHere = this.smoothMovement && val == 0 &&
        isActivePieceCell(x, y, this.$store.state.pieces, this.$store.state.item)
      return {
        ['N' + val]: val != -1,
        item: val != 0,
        left: (val != 0 && valL != 0) || valL == 0,
        bottom: (val != 0 && valD != 0) || valD == 0,
        empty: val == 0,
        right: !floatingHere && val == 0 && valR != 0,
        top: !floatingHere && val == 0 && valU != 0,
        'fx-active': !this.smoothMovement && this.visualFx && val > 0 &&
          isActivePieceCell(x, y, this.$store.state.pieces, this.$store.state.item)
      }
    },
    isBorder(x, y) {
      const w = this.getDimensions.width
      return y == 1 || x == 1 || x == w
    }
  }
}
</script>

<style lang="stylus" scoped>
.tetcolor-board
  position relative
  display flex
  flex-direction column-reverse
  width max-content
  // Allow reward typography to float beyond the well without clipping.
  overflow visible
  border 1px solid rgba(255, 195, 115, 0.7)
  background #0a1026
  box-shadow 0 0 0 3px rgba(244, 160, 56, 0.14), 0 12px 38px rgba(2, 3, 18, 0.55)

  &__row
    display flex

.gravity-piece-layer
  position absolute
  inset 0
  z-index 1
  pointer-events none
  // Spawned pieces can extend over the rim until their cells enter the well.
  // Clipping here made rotated upper rows appear to disappear.
  overflow visible

.gravity-piece
  position absolute
  width 0
  height 0
  transform translate3d(0, 0, 0)
  will-change transform
  pointer-events none

  &__cell
    position absolute
    pointer-events none

  &__edge
    position absolute
    background var(--cell-empty-edge, rgba(18, 23, 47, 0.8))
    pointer-events none

    &--left
      width 1px
      height var(--jstet-cell-size)

    &--bottom
      height 1px
      width var(--jstet-cell-size)
</style>
