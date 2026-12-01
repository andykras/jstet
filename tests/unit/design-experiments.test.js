import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DEFAULT_PREFERENCES, normalizePreferences, savePreferences, loadPreferences } from '../../src/utils/preferences.js'

const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8')

test('Polished Arcade is the default and explicit design choices persist independently of theme', () => {
  assert.equal(DEFAULT_PREFERENCES.design, 'polished')
  assert.equal(normalizePreferences({}).design, 'polished')
  assert.equal(normalizePreferences({ theme: 'prism' }).design, 'polished')
  assert.equal(normalizePreferences({ design: 'unknown' }).design, 'polished')
  let raw
  const storage = { getItem: () => raw, setItem: (key, value) => { raw = value } }
  for (const design of ['original', 'polished', 'minimal', 'retro']) {
    assert.equal(savePreferences({ design, theme: 'prism' }, storage), true)
    assert.equal(loadPreferences(storage).design, design)
    assert.equal(loadPreferences(storage).theme, 'prism')
  }
})

test('the design selector updates the root class without starting a game', () => {
  const app = read('src/App.vue')
  assert.ok(app.includes("'design-' + (naiveImplementation ? 'original' : preferences.design)"))
  assert.match(app, /v-model="preferences\.design"\s+@change="persistDesign"/)
  assert.match(app, /persistDesign\(\) \{\n\s+savePreferences\(this\.preferences\)\n\s+\}/)
  for (const design of ['original', 'polished', 'minimal', 'retro']) {
    assert.ok(app.includes('<option value="' + design + '">'))
  }
})

test('experimental styles are isolated and do not override board cell scaling', () => {
  const app = read('src/App.vue')
  const shared = read('src/styles/designs/shared.styl')
  assert.doesNotMatch(shared, /\.design-original/)
  for (const design of ['polished', 'minimal', 'retro']) {
    const css = read('src/styles/designs/' + design + '.styl')
    assert.ok(app.includes("@import './styles/designs/" + design + ".styl'"))
    assert.ok(css.includes('.jstet-app.design-' + design))
    assert.doesNotMatch(css + shared, /--jstet-cell-size|--jstet-preview-cell-size|--board-columns|--board-rows/)
  }
})

test('Polished Arcade has square well corners without changing cell geometry', () => {
  const css = read('src/styles/designs/polished.styl')
  assert.match(css, /\.board-panel__well \.tetcolor-board\n\s+border-radius 0\n/)
  assert.doesNotMatch(css, /--jstet-cell-size|--board-columns|--board-rows/)
})
