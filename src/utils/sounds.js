// Music and sound effects share one Web Audio context.
export function attachSounds(bus, {
  enabled = true,
  musicEnabled = enabled,
  effectsEnabled = enabled,
  basePath = import.meta.env?.BASE_URL || './',
  createAudioContext = () => {
    const Constructor = globalThis.AudioContext || globalThis.webkitAudioContext
    return Constructor ? new Constructor() : null
  },
  loadBuffer = async(context, url) => {
    const response = await fetch(url)
    if (!response.ok) throw new Error('Failed to load sound: ' + url)
    return context.decodeAudioData(await response.arrayBuffer())
  }
} = {}) {
  const clips = {
    hum: { file: 'buzz.mp3', volume: 0.12, loop: true },
    click: { file: 'click.mp3', volume: 0.3 },
    drop: { file: 'drop.mp3', volume: 0.45 },
    clear: { file: 'line2.mp3', volume: 0.55 }
  }
  const buffers = new Map()
  const failedBuffers = new Set()
  const activeEffects = new Set()
  const handlers = []
  let context = null
  let contextAttempted = false
  let hum = null
  let running = false
  let disposed = false
  let musicOn = !!musicEnabled
  let effectsOn = !!effectsEnabled
  let effectEpoch = 0
  let audioSession = null
  let previousSessionType = null

  const hidden = () => typeof document !== 'undefined' && document.hidden
  const audible = () => running && !hidden() && !disposed
  const wantsHum = () => audible() && musicOn

  const setAmbientSession = () => {
    try {
      audioSession = typeof navigator === 'undefined' ? null : navigator.audioSession
      if (!audioSession) return
      previousSessionType = audioSession.type
      audioSession.type = 'ambient'
    } catch (_) {
      audioSession = null
    }
  }
  const ensureContext = () => {
    if (contextAttempted || disposed || (!musicOn && !effectsOn)) return context
    contextAttempted = true
    try { context = createAudioContext() } catch (_) { context = null }
    if (!context) return null
    setAmbientSession()
    for (const [name, clip] of Object.entries(clips)) {
      Promise.resolve()
        .then(() => loadBuffer(context, basePath + 'sounds/' + clip.file))
        .then(buffer => {
          if (disposed) return
          buffers.set(name, buffer)
          if (name === 'hum') syncHum()
        })
        .catch(() => {
          if (!disposed) failedBuffers.add(name)
        })
    }
    return context
  }
  const tryResume = () => {
    if (!context || !audible() || (!musicOn && !effectsOn) || context.state === 'running') return
    try {
      const promise = context.resume()
      if (promise && typeof promise.catch === 'function') promise.catch(() => {})
    } catch (_) {
      // Autoplay restrictions may require the next user gesture.
    }
  }
  const suspendWhenIdle = () => {
    if (!context || context.state !== 'running' || hum || activeEffects.size) return
    try {
      const promise = context.suspend()
      if (promise && typeof promise.catch === 'function') promise.catch(() => {})
    } catch (_) {}
  }
  const stopNode = node => {
    if (!node) return
    node.source.onended = null
    try { node.source.stop() } catch (_) {}
    try { node.source.disconnect() } catch (_) {}
    try { node.gain.disconnect() } catch (_) {}
  }
  const startNode = name => {
    if (!context || !buffers.has(name)) return null
    const clip = clips[name]
    try {
      const source = context.createBufferSource()
      const gain = context.createGain()
      source.buffer = buffers.get(name)
      source.loop = !!clip.loop
      gain.gain.value = clip.volume
      source.connect(gain)
      gain.connect(context.destination)
      const node = { source, gain }
      source.onended = () => {
        if (name === 'hum') {
          if (hum === node) hum = null
        } else {
          activeEffects.delete(node)
        }
        try { source.disconnect() } catch (_) {}
        try { gain.disconnect() } catch (_) {}
        suspendWhenIdle()
      }
      source.start()
      return node
    } catch (_) {
      return null
    }
  }
  const stopHum = () => {
    const node = hum
    hum = null
    stopNode(node)
    suspendWhenIdle()
  }
  const stopEffects = () => {
    effectEpoch++
    for (const node of activeEffects) stopNode(node)
    activeEffects.clear()
    suspendWhenIdle()
  }
  const stop = () => {
    stopHum()
    stopEffects()
    suspendWhenIdle()
  }
  const syncHum = () => {
    if (!wantsHum()) {
      if (hum) stopHum()
      return
    }
    ensureContext()
    if (!hum && buffers.has('hum')) hum = startNode('hum')
    tryResume()
  }
  const playEffect = name => {
    if (!audible() || !effectsOn) return
    ensureContext()
    if (!context || failedBuffers.has(name) || !buffers.has(name)) return
    const epoch = effectEpoch
    const play = () => {
      if (!audible() || !effectsOn || epoch !== effectEpoch) return
      const node = startNode(name)
      if (node) activeEffects.add(node)
    }
    if (context.state === 'running') {
      play()
    } else {
      try {
        const promise = context.resume()
        if (promise && typeof promise.then === 'function') promise.then(play).catch(() => {})
        else play()
      } catch (_) {}
    }
  }
  const on = (name, handler) => {
    bus.on(name, handler)
    handlers.push([name, handler])
  }
  const wake = () => {
    if (!audible()) return
    syncHum()
    tryResume()
  }
  on('status', status => {
    running = status === 'running'
    if (!running) stop()
    else {
      ensureContext()
      syncHum()
    }
  })
  // Movement and drop may unlock browser audio; only rotation makes a click.
  for (const name of ['left:start', 'right:start', 'down:start', 'drop']) on(name, wake)
  on('rotate:start', () => {
    wake()
    playEffect('click')
  })
  on('sound:drop', () => playEffect('drop'))
  on('sound:clear', () => playEffect('clear'))

  const onVisibilityChange = () => {
    if (hidden()) stop()
    else syncHum()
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
      else if (audible()) ensureContext()
    },
    setEnabled(value) {
      this.setMusicEnabled(value)
      this.setEffectsEnabled(value)
    },
    dispose() {
      disposed = true
      for (const [name, handler] of handlers) bus.off(name, handler)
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
