const KEY = 'jstet.preferences.v1'

export const DEFAULT_PREFERENCES = Object.freeze({
  theme: 'arcade',
  design: 'original',
  showHelp: true,
  hardDrop: false,
  soundEnabled: true,
  musicEnabled: true,
  visualFxEnabled: false,
  smoothMovement: false,
  touchControlsMode: 'gestures',
  touchFxEnabled: true,
  showTouchHints: true,
  touchHintGamesSeen: 0,
  singleBlock: true
})

export const normalizePreferences = value => {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {}
  return {
    theme: ['arcade', 'prism'].includes(source.theme) ? source.theme : DEFAULT_PREFERENCES.theme,
    design: ['original', 'polished', 'minimal', 'retro'].includes(source.design) ? source.design : DEFAULT_PREFERENCES.design,
    showHelp: typeof source.showHelp === 'boolean' ? source.showHelp : DEFAULT_PREFERENCES.showHelp,
    hardDrop: typeof source.hardDrop === 'boolean' ? source.hardDrop : DEFAULT_PREFERENCES.hardDrop,
    soundEnabled: typeof source.soundEnabled === 'boolean' ? source.soundEnabled : DEFAULT_PREFERENCES.soundEnabled,
    // Preserve the old master mute when a saved preference has no music switch yet.
    musicEnabled: typeof source.musicEnabled === 'boolean' ? source.musicEnabled
      : (typeof source.soundEnabled === 'boolean' ? source.soundEnabled : DEFAULT_PREFERENCES.musicEnabled),
    visualFxEnabled: typeof source.visualFxEnabled === 'boolean' ? source.visualFxEnabled : DEFAULT_PREFERENCES.visualFxEnabled,
    smoothMovement: typeof source.smoothMovement === 'boolean' ? source.smoothMovement : DEFAULT_PREFERENCES.smoothMovement,
    touchControlsMode: ['gestures', 'buttons'].includes(source.touchControlsMode)
      ? source.touchControlsMode
      : DEFAULT_PREFERENCES.touchControlsMode,
    touchFxEnabled: typeof source.touchFxEnabled === 'boolean' ? source.touchFxEnabled : DEFAULT_PREFERENCES.touchFxEnabled,
    showTouchHints: typeof source.showTouchHints === 'boolean' ? source.showTouchHints : DEFAULT_PREFERENCES.showTouchHints,
    touchHintGamesSeen: Number.isInteger(source.touchHintGamesSeen)
      ? Math.max(0, Math.min(3, source.touchHintGamesSeen))
      : DEFAULT_PREFERENCES.touchHintGamesSeen,
    singleBlock: typeof source.singleBlock === 'boolean' ? source.singleBlock : DEFAULT_PREFERENCES.singleBlock
  }
}

// Preferences are stored only on explicit changes, never during the game loop.
const availableStorage = () => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch (_) {
    return null
  }
}

export function loadPreferences(storage = availableStorage()) {
  if (!storage) return normalizePreferences(null)
  try {
    const raw = storage.getItem(KEY)
    const saved = JSON.parse(raw || 'null')
    return saved && saved.version === 1 ? normalizePreferences(saved.preferences) : normalizePreferences(null)
  } catch (_) {
    return normalizePreferences(null)
  }
}

export function savePreferences(preferences, storage = availableStorage()) {
  if (!storage) return false
  try {
    storage.setItem(KEY, JSON.stringify({ version: 1, preferences: normalizePreferences(preferences) }))
    return true
  } catch (_) {
    return false
  }
}
