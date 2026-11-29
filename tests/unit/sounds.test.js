import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { attachSounds } from '../../src/utils/sounds.js'
import { normalizePreferences } from '../../src/utils/preferences.js'

const fixture = (enabled = true, overrides = {}) => {
  const bus = new EventEmitter()
  const audios = []
  const createAudio = src => {
    const audio = {
      src,
      paused: true,
      plays: 0,
      pauses: 0,
      currentTime: 0,
      play() {
        this.plays++
        this.paused = false
        return Promise.resolve()
      },
      pause() {
        this.pauses++
        this.paused = true
      }
    }
    audios.push(audio)
    return audio
  }
  const sounds = attachSounds(bus, { enabled, basePath: '/arcade/', createAudio, ...overrides })
  const clips = name => audios.filter(audio => audio.src.endsWith('/' + name + '.mp3'))
  const count = name => clips(name).reduce((total, audio) => total + audio.plays, 0)
  return { bus, audios, sounds, clips, count }
}

test('audio tracks game status and plays input, lock and match cues', () => {
  const { bus, sounds, clips, count } = fixture()
  assert.equal(clips('buzz')[0].src, '/arcade/sounds/buzz.mp3')
  assert.equal(clips('buzz')[0].loop, true)
  bus.emit('left:start')
  assert.equal(count('click'), 0)

  bus.emit('status', 'running')
  assert.equal(count('buzz'), 1)
  bus.emit('left:start')
  bus.emit('right:start')
  bus.emit('down:start')
  bus.emit('drop', true)
  assert.equal(count('click'), 0)
  bus.emit('rotate:start')
  bus.emit('sound:drop')
  bus.emit('sound:clear')

  assert.equal(count('click'), 1)
  assert.equal(count('drop'), 1)
  assert.equal(count('line2'), 1)
  bus.emit('status', 'paused')
  assert.ok(clips('buzz')[0].paused)
  bus.emit('rotate:start')
  assert.equal(count('click'), 1)

  bus.emit('status', 'running')
  assert.equal(count('buzz'), 2)
  bus.emit('rotate:start')
  assert.equal(count('click'), 2)
  sounds.dispose()
  for (const type of ['status', 'rotate:start', 'sound:drop', 'sound:clear']) assert.equal(bus.listenerCount(type), 0)
  assert.ok(clips('buzz')[0].paused)
})

test('sound preference mutes and unmutes both ambient and effects', () => {
  const { bus, sounds, clips, count } = fixture(false)
  bus.emit('status', 'running')
  bus.emit('down:start')
  assert.equal(count('buzz'), 0)
  assert.equal(count('click'), 0)

  sounds.setEnabled(true)
  assert.equal(count('buzz'), 1)
  bus.emit('down:start')
  assert.equal(count('click'), 0)
  bus.emit('rotate:start')
  assert.equal(count('click'), 1)
  sounds.setEnabled(false)
  assert.ok(clips('buzz')[0].paused)
  bus.emit('sound:clear')
  assert.equal(count('line2'), 0)
  sounds.dispose()
})

test('sound preference defaults to enabled for older saved settings', () => {
  assert.equal(normalizePreferences(null).soundEnabled, true)
  assert.equal(normalizePreferences({ theme: 'prism' }).soundEnabled, true)
  assert.equal(normalizePreferences({ soundEnabled: false }).soundEnabled, false)
})

test('music and effects can be switched independently during a running game', () => {
  const { bus, sounds, clips, count } = fixture(true, {
    musicEnabled: false,
    effectsEnabled: true
  })
  bus.emit('status', 'running')
  assert.equal(count('buzz'), 0)
  bus.emit('left:start')
  bus.emit('right:start')
  bus.emit('down:start')
  bus.emit('drop', true)
  assert.equal(count('click'), 0)
  bus.emit('rotate:start')
  bus.emit('sound:clear')
  assert.equal(count('click'), 1)
  assert.equal(count('line2'), 1)
  assert.equal(count('buzz'), 0)

  sounds.setEffectsEnabled(false)
  bus.emit('right:start')
  bus.emit('sound:clear')
  assert.equal(count('click'), 1)
  assert.equal(count('line2'), 1)

  sounds.setMusicEnabled(true)
  assert.equal(count('buzz'), 1)
  sounds.setEffectsEnabled(true)
  bus.emit('sound:drop')
  assert.equal(count('drop'), 1)
  sounds.setMusicEnabled(false)
  assert.ok(clips('buzz')[0].paused)
  bus.emit('sound:drop')
  assert.equal(count('drop'), 2)
  sounds.dispose()
})

test('old master mute migrates to both switches and saves independent choices', () => {
  assert.equal(normalizePreferences({ soundEnabled: false }).musicEnabled, false)
  assert.equal(normalizePreferences({ soundEnabled: true }).musicEnabled, true)
  assert.equal(normalizePreferences(null).musicEnabled, true)
  const prefs = normalizePreferences({ soundEnabled: false, musicEnabled: true })
  assert.equal(prefs.soundEnabled, false)
  assert.equal(prefs.musicEnabled, true)
})

test('Web Audio effects do not play through HTML media and stop when muted', async () => {
  const sources = []
  const context = {
    state: 'suspended',
    destination: {},
    resumes: 0,
    closes: 0,
    resume() {
      this.resumes++
      this.state = 'running'
      return Promise.resolve()
    },
    suspend() {
      this.state = 'suspended'
      return Promise.resolve()
    },
    close() {
      this.closes++
      return Promise.resolve()
    },
    createBufferSource() {
      const source = {
        starts: 0,
        stops: 0,
        buffer: null,
        connect() {},
        disconnect() {},
        start() { this.starts++ },
        stop() { this.stops++ }
      }
      sources.push(source)
      return source
    },
    createGain() {
      return { gain: { value: 0 }, connect() {}, disconnect() {} }
    }
  }
  const { bus, sounds, count } = fixture(true, {
    musicEnabled: false,
    effectsEnabled: true,
    createAudioContext: () => context,
    loadBuffer: async (_context, url) => ({ url })
  })

  bus.emit('status', 'running')
  await new Promise(resolve => setImmediate(resolve))
  bus.emit('sound:clear')
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(sources.length, 1)
  assert.equal(sources[0].starts, 1)
  assert.equal(sources[0].buffer.url, '/arcade/sounds/line2.mp3')
  assert.equal(count('buzz'), 0)
  assert.equal(count('line2'), 0)
  assert.equal(context.resumes, 1)

  sounds.setEffectsEnabled(false)
  assert.equal(sources[0].stops, 1)
  bus.emit('sound:drop')
  assert.equal(sources.length, 1)

  sounds.setEffectsEnabled(true)
  bus.emit('sound:drop')
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(sources.length, 2)
  assert.equal(sources[1].starts, 1)

  bus.emit('status', 'paused')
  assert.equal(sources[1].stops, 1)
  sounds.dispose()
  assert.equal(context.closes, 1)
})

test('effects queued behind browser audio permission never start after disposal', async () => {
  let allowResume
  const sources = []
  const context = {
    state: 'suspended',
    destination: {},
    resume: () => new Promise(resolve => { allowResume = resolve }),
    suspend: () => Promise.resolve(),
    close: () => Promise.resolve(),
    createBufferSource() {
      const source = {
        connect() {}, disconnect() {}, start() { sources.push('start') }, stop() {}
      }
      return source
    },
    createGain() { return { gain: {}, connect() {}, disconnect() {} } }
  }
  const { bus, sounds } = fixture(true, {
    musicEnabled: false,
    effectsEnabled: true,
    createAudioContext: () => context,
    loadBuffer: async () => ({})
  })
  bus.emit('status', 'running')
  await new Promise(resolve => setImmediate(resolve))
  bus.emit('rotate:start')
  sounds.dispose()
  allowResume()
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(sources.length, 0)
})
