// Music and effects are independent. Web Audio keeps effects as short ambient cues
// instead of asking the browser to play each cue as exclusive media playback.
export function attachSounds(bus, {
  enabled = true,
  musicEnabled = enabled,
  effectsEnabled = enabled,
  basePath = import.meta.env?.BASE_URL || './',
  createAudio = path => new Audio(path),
  createAudioContext = () => {
    const Constructor = globalThis.AudioContext || globalThis.webkitAudioContext
    return Constructor ? new Constructor() : null
  },
  loadBuffer = async (context, url) => {
    const response = await fetch(url)
    if (!response.ok) throw new Error('Failed to load sound: ' + url)
    return context.decodeAudioData(await response.arrayBuffer())
  }
} = {}) {
  const effects = {
    click: { file: 'click.mp3', volume: 0.3, voices: 3 },
    drop: { file: 'drop.mp3', volume: 0.45, voices: 2 },
    clear: { file: 'line2.mp3', volume: 0.55, voices: 2 }
  }
  const makeVoices = (file, volume, count = 1) =>
    Array.from({ length: count }, () => {
      const audio = createAudio(basePath + 'sounds/' + file)
      audio.volume = volume
      audio.preload = 'auto'
      return audio
    })

  const hum = makeVoices('buzz.mp3', 0.12)[0]
  hum.loop = true
  const fallback = Object.fromEntries(
    Object.entries(effects).map(([name, effect]) =>
      [name, makeVoices(effect.file, effect.volume, effect.voices)])
  )
  const positions = new Map()
  const buffers = new Map()
  const failedBuffers = new Set()
  const activeSources = new Set()
  const handlers = []
  let context = null
  let contextAttempted = false
  let running = false
  let disposed = false
  let musicOn = !!musicEnabled
  let effectsOn = !!effectsEnabled

  // iOS Safari can mix ambient cues with another app's music. Android support
  // varies, so this is a best effort rather than a guarantee of audio focus.
  let audioSession = null
  let previousSessionType = null
  try {
    audioSession = typeof navigator === 'undefined' ? null : navigator.audioSession
    if (audioSession) {
      previousSessionType = audioSession.type
      audioSession.type = 'ambient'
    }
  } catch (_) {
    audioSession = null
  }

  const hidden = () => typeof document !== 'undefined' && document.hidden
  const tryPlay = audio => {
    try {
      const promise = audio.play()
      if (promise && typeof promise.catch === 'function') promise.catch(() => {})
    } catch (_) {
      // Playback may require the first keyboard or touch gesture.
    }
  }
  const pause = audio => {
    audio.pause()
    try {
      audio.currentTime = 0
    } catch (_) {
      // Seeking can fail while an audio file has not loaded.
    }
  }
  const stopFallback = () => {
    for (const voices of Object.values(fallback)) for (const audio of voices) pause(audio)
  }
  const stopEffects = () => {
    for (const source of activeSources) {
      try { source.stop() } catch (_) {}
    }
    activeSources.clear()
    stopFallback()
    if (context && context.state === 'running') {
      try {
        const promise = context.suspend()
        if (promise && typeof promise.catch === 'function') promise.catch(() => {})
      } catch (_) {}
    }
  }
  const stop = () => {
    pause(hum)
    stopEffects()
  }
  const syncHum = () => {
    if (!musicOn || !running || hidden() || disposed) {
      hum.pause()
    } else if (hum.paused) {
      tryPlay(hum)
    }
  }
  const initializeEffects = () => {
    if (!effectsOn || contextAttempted || disposed) return
    contextAttempted = true
    try { context = createAudioContext() } catch (_) { context = null }
    if (!context) return

    for (const [name, effect] of Object.entries(effects)) {
      Promise.resolve()
        .then(() => loadBuffer(context, basePath + 'sounds/' + effect.file))
        .then(buffer => {
          if (!disposed) buffers.set(name, buffer)
        })
        .catch(() => {
          // A failed decode should not remove sound from older browsers.
          if (!disposed) failedBuffers.add(name)
        })
    }
  }
  const playFallback = name => {
    const voices = fallback[name]
    const index = positions.get(name) || 0
    positions.set(name, (index + 1) % voices.length)
    const audio = voices[index]
    try { audio.currentTime = 0 } catch (_) {}
    tryPlay(audio)
  }
  const playEffect = name => {
    if (!running || !effectsOn || hidden() || disposed) return
    initializeEffects()
    if (!context || failedBuffers.has(name)) {
      playFallback(name)
      return
    }
    const buffer = buffers.get(name)
    if (!buffer) return // Loading: avoid HTML media taking exclusive audio focus.

    const start = () => {
      if (!running || !effectsOn || hidden() || disposed) return
      try {
        const source = context.createBufferSource()
        const gain = context.createGain()
        source.buffer = buffer
        gain.gain.value = effects[name].volume
        source.connect(gain)
        gain.connect(context.destination)
        source.onended = () => {
          activeSources.delete(source)
          source.disconnect()
          gain.disconnect()
          // Release the audio session when the last short effect finishes.
          if (!activeSources.size && context.state === 'running') {
            try {
              const promise = context.suspend()
              if (promise && typeof promise.catch === 'function') promise.catch(() => {})
            } catch (_) {}
          }
        }
        activeSources.add(source)
        source.start()
      } catch (_) {
        // Do not switch to exclusive HTML playback if the Web Audio context fails.
      }
    }
    if (context.state !== 'running' && typeof context.resume === 'function') {
      try {
        const promise = context.resume()
        if (promise && typeof promise.then === 'function') promise.then(start).catch(() => {})
        else start()
      } catch (_) {}
    } else {
      start()
    }
  }
  const on = (type, handler) => {
    bus.on(type, handler)
    handlers.push([type, handler])
  }
  const input = () => {
    if (!running || hidden() || disposed) return
    syncHum()
    playEffect('click')
  }

  on('status', status => {
    running = status === 'running'
    if (!running) stop()
    else {
      syncHum()
      initializeEffects()
    }
  })
  for (const type of ['left:start', 'right:start', 'rotate:start', 'down:start', 'drop']) on(type, input)
  on('sound:drop', () => playEffect('drop'))
  on('sound:clear', () => playEffect('clear'))

  const onVisibilityChange = () => {
    if (hidden()) stop()
    else {
      syncHum()
      if (running) initializeEffects()
    }
  }
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibilityChange)

  return {
    setMusicEnabled(value) {
      musicOn = !!value
      syncHum()
    },
    setEffectsEnabled(value) {
      effectsOn = !!value
      if (!effectsOn) stopEffects()
      else if (running) initializeEffects()
    },
    // Backward-compatible API for callers that still use one master mute.
    setEnabled(value) {
      this.setMusicEnabled(value)
      this.setEffectsEnabled(value)
    },
    dispose() {
      disposed = true
      for (const [type, handler] of handlers) bus.off(type, handler)
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibilityChange)
      stop()
      if (context) {
        try {
          const promise = context.close()
          if (promise && typeof promise.catch === 'function') promise.catch(() => {})
        } catch (_) {}
      }
      if (audioSession && audioSession.type === 'ambient') {
        try { audioSession.type = previousSessionType } catch (_) {}
      }
    }
  }
}
