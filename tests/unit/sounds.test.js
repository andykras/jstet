import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { attachSounds } from '../../src/utils/sounds.js'
import { normalizePreferences } from '../../src/utils/preferences.js'

const fixture = ({ musicEnabled = true, effectsEnabled = true, loadBuffer, createAudioContext } = {}) => {
  const bus = new EventEmitter()
  const sources = []
  const contexts = []
  const context = {
    state: 'suspended',
    destination: {},
    resumes: 0,
    suspends: 0,
    closes: 0,
    resume() {
      this.resumes++
      this.state = 'running'
      return Promise.resolve()
    },
    suspend() {
      this.suspends++
      this.state = 'suspended'
      return Promise.resolve()
    },
    close() {
      this.closes++
      this.state = 'closed'
      return Promise.resolve()
    },
    createBufferSource() {
      const source = {
        buffer: null,
        loop: false,
        starts: 0,
        stops: 0,
        onended: null,
        connect() {},
        disconnect() {},
        start() { this.starts++ },
        stop() { this.stops++ },
        finish() { if (this.onended) this.onended() }
      }
      sources.push(source)
      return source
    },
    createGain() {
      return { gain: { value: 0 }, connect() {}, disconnect() {} }
    }
  }
  const sounds = attachSounds(bus, {
    musicEnabled,
    effectsEnabled,
    basePath: '/arcade/',
    createAudioContext: () => {
      contexts.push(context)
      return createAudioContext ? createAudioContext(context) : context
    },
    loadBuffer: loadBuffer || (async(_context, url) => ({ url }))
  })
  const starts = file => sources.filter(source => source.starts && source.buffer?.url.endsWith('/' + file + '.mp3')).length
  const getSources = file => sources.filter(source => source.buffer?.url.endsWith('/' + file + '.mp3'))
  return { bus, sounds, context, contexts, sources, starts, getSources }
}

const loaded = () => new Promise(resolve => setImmediate(resolve))

test('looping ambience and game cues all use Web Audio', async() => {
  const { bus, sounds, context, contexts, starts, getSources } = fixture()
  assert.equal(contexts.length, 0)
  bus.emit('status', 'running')
  await loaded()
  assert.equal(contexts.length, 1)
  assert.equal(starts('buzz'), 1)
  assert.equal(getSources('buzz')[0].loop, true)
  bus.emit('left:start')
  bus.emit('right:start')
  bus.emit('down:start')
  bus.emit('drop', true)
  assert.equal(starts('click'), 0)

  bus.emit('rotate:start')
  bus.emit('sound:drop')
  bus.emit('sound:clear')
  assert.equal(starts('click'), 1)
  assert.equal(starts('drop'), 1)
  assert.equal(starts('line2'), 1)
  assert.equal(context.resumes >= 1, true)

  bus.emit('status', 'paused')
  assert.equal(getSources('buzz')[0].stops, 1)
  assert.equal(getSources('click')[0].stops, 1)
  bus.emit('rotate:start')
  assert.equal(starts('click'), 1)

  bus.emit('status', 'running')
  assert.equal(starts('buzz'), 2)
  sounds.dispose()
  assert.equal(context.closes, 1)
  for (const name of ['status', 'rotate:start', 'left:start', 'sound:drop', 'sound:clear']) {
    assert.equal(bus.listenerCount(name), 0)
  }
  assert.equal(getSources('buzz')[1].stops, 1)
})

test('music and effects independently toggle without restarting the game', async() => {
  const { bus, sounds, starts, getSources } = fixture({ musicEnabled: false, effectsEnabled: true })
  bus.emit('status', 'running')
  await loaded()
  assert.equal(starts('buzz'), 0)

  bus.emit('rotate:start')
  assert.equal(starts('click'), 1)
  sounds.setEffectsEnabled(false)
  assert.equal(getSources('click')[0].stops, 1)
  bus.emit('rotate:start')
  assert.equal(starts('click'), 1)

  sounds.setMusicEnabled(true)
  assert.equal(starts('buzz'), 1)
  sounds.setEffectsEnabled(true)
  bus.emit('sound:drop')
  assert.equal(starts('drop'), 1)
  sounds.setMusicEnabled(false)
  assert.equal(getSources('buzz')[0].stops, 1)
  bus.emit('sound:clear')
  assert.equal(starts('line2'), 1)
  sounds.dispose()
})

test('music-only mode can start and stop its loop with effects disabled', async() => {
  const { bus, sounds, context, starts, getSources } = fixture({ musicEnabled: true, effectsEnabled: false })
  bus.emit('status', 'running')
  await loaded()
  assert.equal(starts('buzz'), 1)
  bus.emit('rotate:start')
  bus.emit('sound:drop')
  assert.equal(starts('click'), 0)
  assert.equal(starts('drop'), 0)
  sounds.setMusicEnabled(false)
  assert.equal(getSources('buzz')[0].stops, 1)
  assert.equal(context.state, 'suspended')
  sounds.setMusicEnabled(true)
  assert.equal(starts('buzz'), 2)
  sounds.dispose()
})

test('effects-only context suspends after the last effect and wakes on input', async() => {
  const { bus, sounds, context, starts, getSources } = fixture({ musicEnabled: false, effectsEnabled: true })
  bus.emit('status', 'running')
  await loaded()
  bus.emit('rotate:start')
  assert.equal(starts('click'), 1)
  getSources('click')[0].finish()
  assert.equal(context.state, 'suspended')
  bus.emit('left:start')
  assert.equal(context.state, 'running')
  bus.emit('rotate:start')
  assert.equal(starts('click'), 2)
  assert.equal(starts('buzz'), 0)
  sounds.dispose()
})

test('loading after pause or disposal cannot start background audio', async() => {
  let loadHum
  const { bus, sounds, starts, context } = fixture({
    loadBuffer: async(_context, url) => url.endsWith('buzz.mp3')
      ? new Promise(resolve => { loadHum = resolve })
      : { url }
  })
  bus.emit('status', 'running')
  await loaded()
  assert.equal(starts('buzz'), 0)
  bus.emit('status', 'paused')
  loadHum({ url: '/arcade/sounds/buzz.mp3' })
  await loaded()
  assert.equal(starts('buzz'), 0)
  sounds.dispose()
  assert.equal(context.closes, 1)
})

test('no AudioContext leaves the game playable and does not create HTML audio', async() => {
  const { bus, sounds, starts, contexts } = fixture({ createAudioContext: () => null })
  bus.emit('status', 'running')
  await loaded()
  bus.emit('rotate:start')
  bus.emit('sound:drop')
  assert.equal(contexts.length, 1)
  assert.equal(starts('click'), 0)
  assert.equal(starts('buzz'), 0)
  sounds.dispose()
})

test('a late audio-permission resume does not replay a cue after pause', async() => {
  const { bus, sounds, context, starts } = fixture({ musicEnabled: false, effectsEnabled: true })
  bus.emit('status', 'running')
  await loaded()
  const pending = []
  context.state = 'suspended'
  context.resume = () => new Promise(resolve => {
    pending.push(() => {
      context.state = 'running'
      resolve()
    })
  })
  bus.emit('rotate:start')
  assert.equal(pending.length >= 1, true)
  bus.emit('status', 'paused')
  for (const resolve of pending) resolve()
  await loaded()
  assert.equal(starts('click'), 0)
  sounds.dispose()
})

test('stored master mute migrates to both separate switches', () => {
  assert.equal(normalizePreferences(null).musicEnabled, true)
  assert.equal(normalizePreferences({ soundEnabled: false }).musicEnabled, false)
  assert.equal(normalizePreferences({ soundEnabled: true }).musicEnabled, true)
  const prefs = normalizePreferences({ soundEnabled: false, musicEnabled: true })
  assert.equal(prefs.soundEnabled, false)
  assert.equal(prefs.musicEnabled, true)
})
