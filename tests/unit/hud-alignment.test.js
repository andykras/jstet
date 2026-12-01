import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8')

test('run rules stay in one bottom-anchored group with the transient bonus', () => {
  const hud = read('src/components/GameHud.vue')
  const start = hud.indexOf('class="hud-footer"')
  const end = hud.indexOf('</section>', start)
  assert.ok(start >= 0 && end > start)
  const footer = hud.slice(start, end)
  assert.ok(footer.includes('<Transition name="bonus-hud">'))
  assert.ok(footer.includes('mode === \'tetcolor\' && displayBonus > 0'))
  assert.ok(footer.includes('class="hud-meta"'))
  assert.ok(footer.indexOf('hud-stat--bonus') < footer.indexOf('class="hud-meta"'))

  // Only the optional bonus card disappears; the footer itself stays anchored.
  assert.match(hud, /@media \(min-width: 921px\)[\s\S]*?\.right-column \.game-hud \.hud-footer\n[\s\S]*?margin-top auto/)
  assert.match(hud, /\.right-column \.game-hud \.hud-footer \.hud-stat--bonus\n\s+margin-top 0/)
  assert.match(hud, /\.right-column \.game-hud \.hud-footer \.hud-meta\n\s+margin-top 0/)
  assert.match(hud, /@media \(max-width: 920px\)[\s\S]*?\.right-column \.game-hud \.hud-meta/)
})

test('build ID stays inside the cabinet rather than the viewport border', () => {
  const app = read('src/App.vue')
  const shell = read('src/styles/arcade-shell.styl')
  const marker = app.slice(app.indexOf('.build-badge\n'))
  assert.ok(marker.includes('position absolute'))
  assert.ok(marker.includes('right clamp(20px, 2vw, 30px)'))
  assert.ok(marker.includes('bottom clamp(19px, 1.9vw, 28px)'))
  assert.ok(marker.includes('bottom 64px'))
  assert.ok(marker.includes('right 13px'))
  assert.doesNotMatch(marker, /position fixed/)
  assert.match(shell, /\.arcade-console\n  position relative/)
})

test('portrait bonus and run rules share a fixed footer without moving the well', () => {
  const mobile = read('src/styles/arcade-mobile-maxfit.styl')
  const portrait = mobile.slice(mobile.indexOf('@media (max-width: 920px) and (orientation: portrait)'))
  assert.match(portrait, /grid-template-rows 56px minmax\(0, 1fr\) 24px auto/)
  assert.match(portrait, /\.game-layout \.right-column \.game-hud \.hud-footer\n\s+grid-area footer/)
  assert.match(portrait, /\.game-layout \.right-column \.game-hud \.hud-meta\n\s+position static/)
  assert.match(portrait, /\.right-column \.game-hud \.hud-stat--bonus\n\s+position static\n\s+order 1/)
  const hud = read('src/components/GameHud.vue')
  assert.match(hud, /<div v-if="section !== 'left'"\n\s+class="hud-footer">/)
  assert.match(hud, /@media \(min-width: 921px\)/)
})

test('portrait mobile HUD is above the well in both touch modes', () => {
  const mobile = read('src/styles/arcade-mobile-maxfit.styl')
  const portrait = mobile.slice(mobile.indexOf('@media (max-width: 920px) and (orientation: portrait)'))
  assert.match(portrait, /grid-template-areas 'level next score progress' 'stage stage stage stage'/)
  assert.match(portrait, /\.jstet-app\.touch-mode-gestures \.arcade-console \.game-layout\n\s+grid-template-areas/)
  assert.match(portrait, /\.board-panel__well\n\s+flex 1 1 0\n\s+height auto\n\s+min-height 0\n\s+width 100%\n\s+max-width 100%\n\s+padding 0/)
  assert.match(portrait, /--mobile-rail: 32px/)
  assert.match(portrait, /\.jstet-app\.touch-mode-gestures \.board-panel__well\n\s+width unquote\('calc\(100% - 2 \* var\(--mobile-rail\)\)'\)/)
  assert.doesNotMatch(portrait, /\.board-panel__well\n\s+transform translateY/)
})

test('portrait cabinet and well shrink within the visible viewport', () => {
  const mobile = read('src/styles/arcade-mobile-maxfit.styl')
  const portrait = mobile.slice(mobile.indexOf('@media (max-width: 920px) and (orientation: portrait)'))
  assert.match(portrait, /\.jstet-app:not\(\.is-lab\)\n\s+height 100dvh\n\s+max-height 100dvh\n\s+min-height 0/)
  assert.match(portrait, /\.arcade-console\n\s+display grid\n\s+grid-template-rows auto minmax\(0, 1fr\)/)
  assert.match(portrait, /\.board-panel\n\s+height auto\n\s+min-height 0\n\s+align-self stretch/)
  assert.match(portrait, /grid-template-rows 56px minmax\(0, 1fr\) 24px\n/)
  assert.match(mobile, /calc\(\(100cqh - 7px\) \/ var\(--board-rows, 18\)\)/)
})
