<template>
  <div class="jstet-app"
       :class="[
         'theme-' + preferences.theme,
         'design-' + (naiveImplementation ? 'original' : preferences.design),
         'touch-mode-' + preferences.touchControlsMode,
         {
           'fx-enabled': preferences.visualFxEnabled && !naiveImplementation,
           'is-running': status === 'running' && !naiveImplementation,
           'is-paused': status === 'paused',
           'is-gameover': status === 'gameOver',
           'is-lab': naiveImplementation
         }
       ]">
    <div v-if="updateReady && status === 'gameOver' && !leaderboardOpen"
         class="app-update-notice"
         role="status">
      <span>New game version ready. Reload to update the leaderboard.</span>
      <button type="button"
              class="app-update-notice__button"
              @click="reloadUpdatedApp">Reload</button>
    </div>
    <div class="arcade-console">
      <header class="arcade-header">
        <div class="arcade-brand"
             aria-label="JSTET">
          <span class="arcade-brand__mark"
                aria-hidden="true"><i></i><i></i><i></i><i></i></span>
          <span class="arcade-brand__name">JSTET</span>
        </div>

        <div class="mode-switch"
             role="group"
             aria-label="Game mode">
          <button ref="modeTetcolor"
                  type="button"
                  class="mode-switch__button"
                  :aria-pressed="!naiveImplementation && mode === 'tetcolor'"
                  @click="requestMode('tetcolor')">
            TetColor
          </button>
          <button ref="modeClassic"
                  type="button"
                  class="mode-switch__button"
                  :aria-pressed="!naiveImplementation && mode === 'classic'"
                  @click="requestMode('classic')">
            Classic
          </button>
          <button ref="modeLegacy"
                  type="button"
                  class="mode-switch__button mode-switch__button--legacy"
                  :aria-pressed="naiveImplementation"
                  @click="requestMode('legacy')">
            Legacy
          </button>
        </div>

        <div v-if="!naiveImplementation"
             class="header-actions">
          <button type="button"
                  class="arcade-button arcade-button--primary"
                  aria-label="New game"
                  title="New Game (N)"
                  @click="createStakan">
            <span class="header-action__label">New Game (N)</span>
            <svg class="header-action__icon"
                 viewBox="0 0 24 24"
                 fill="none"
                 stroke="currentColor"
                 stroke-width="2.2"
                 stroke-linecap="round"
                 stroke-linejoin="round"
                 aria-hidden="true">
              <path d="M3 11a9 9 0 1 1 2.7 6.4" />
              <path d="M3 4v7h7" />
            </svg>
          </button>
          <button type="button"
                  class="arcade-button"
                  :disabled="status !== 'running' && status !== 'paused'"
                  :aria-label="status === 'paused' ? 'Resume game' : 'Pause game'"
                  :title="status === 'paused' ? 'Resume (P)' : 'Pause (P)'"
                  @click="togglePause">
            <span class="header-action__label">{{ status === 'paused' ? 'Resume (P)' : 'Pause (P)' }}</span>
            <svg class="header-action__icon"
                 viewBox="0 0 24 24"
                 fill="currentColor"
                 aria-hidden="true">
              <path v-if="status === 'paused'"
                    d="M7 4.5v15l12-7.5z" />
              <path v-else
                    d="M6 4h4v16H6zm8 0h4v16h-4z" />
            </svg>
          </button>
          <button ref="leaderboardTrigger"
                  type="button"
                  class="arcade-button"
                  aria-label="Leaderboard (L)"
                  title="Leaderboard (L)"
                  @click="openLeaderboard">
            <span class="header-action__label">Leaderboard (L)</span>
            <svg class="header-action__icon"
                 viewBox="0 0 24 24"
                 fill="none"
                 stroke="currentColor"
                 stroke-width="2"
                 stroke-linecap="round"
                 stroke-linejoin="round"
                 aria-hidden="true">
              <path d="M8 4h8v6a4 4 0 0 1-8 0V4zM8 6H4v2a4 4 0 0 0 4 4M16 6h4v2a4 4 0 0 1-4 4M12 14v5m-5 2h10" />
            </svg>
          </button>
          <button ref="settingsTrigger"
                  type="button"
                  class="arcade-button"
                  aria-label="Settings"
                  title="Settings (S)"
                  @click="openSettings">
            <span class="header-action__label">Settings (S)</span>
            <svg class="header-action__icon"
                 viewBox="0 0 24 24"
                 fill="none"
                 stroke="currentColor"
                 stroke-width="2"
                 stroke-linecap="round"
                 stroke-linejoin="round"
                 aria-hidden="true">
              <path
                d="M12 2.5l1.8 2.3 2.9-.1.9 2.8 2.6 1.3-.7 2.8 1.3 2.5-2.2 1.9-.5 2.9-2.9.4-2 2.1-2.5-1.4
                   -2.8.7-1.3-2.6-2.8-.9.1-2.9L2.5 12l2.3-1.8-.1-2.9 2.8-.9 1.3-2.6 2.8.7z" />
              <circle cx="12"
                      cy="12"
                      r="3.2" />
            </svg>
          </button>
        </div>
      </header>

      <main v-if="!naiveImplementation"
            class="game-layout"
            :class="'game-layout--' + mode"
            :aria-label="modeTitle + ' game'"
            :style="boardGeometry">
        <aside class="dashboard-column"
               aria-label="Level and next piece">
          <CityscapeArt class="cityscape-column"
                        aria-hidden="true" />
          <GameHud class="stats-column stats-column--left"
                   :mode="mode"
                   section="left" />
          <NextPiece class="preview-column" />
        </aside>

        <section class="board-panel"
                 :class="'board-panel--' + mode"
                 aria-label="Playing field">
          <div ref="wellContainer"
               class="board-panel__well">
            <tetcolor :visual-fx="preferences.visualFxEnabled"
                      :smooth-movement="preferences.smoothMovement" />
          </div>
          <MobileTouchSurface v-if="preferences.touchControlsMode === 'gestures'"
                              ref="mobileTouchSurface"
                              :status="status"
                              :hard="hard"
                              :touch-fx-enabled="preferences.touchFxEnabled"
                              :show-hints="preferences.showTouchHints"
                              :hint-games-seen="preferences.touchHintGamesSeen"
                              @hint-game-start="countTouchHintGame" />
          <Transition name="state-overlay">
            <div v-if="(status === 'paused' || status === 'gameOver') && !settingsOpen && !leaderboardOpen"
                 class="game-state-overlay"
                 role="dialog"
                 aria-modal="false"
                 aria-labelledby="game-state-heading">
              <div class="game-state-overlay__body">
                <p class="game-state-overlay__eyebrow">{{ status === 'paused' ? 'SESSION ON HOLD' : 'RUN COMPLETE' }}</p>
                <h2 id="game-state-heading">{{ status === 'paused' ? 'PAUSED' : 'GAME OVER' }}</h2>
                <p v-if="status === 'gameOver'"
                   class="game-state-overlay__summary">Final score <strong>{{ $store.state.score.toLocaleString('en-US') }}</strong></p>
                <p v-if="status === 'gameOver' && newPersonalBest"
                   class="game-state-overlay__record">NEW PERSONAL BEST</p>
                <p v-if="status === 'gameOver' && scoreSubmission.status === 'queued'"
                   class="game-state-overlay__summary"
                   role="status">Score saved on this device · waiting to sync.</p>
                <p v-if="status === 'gameOver' && scoreSubmission.status === 'sent'"
                   class="game-state-overlay__summary"
                   role="status">Score published to the leaderboard.</p>
                <p v-if="status === 'gameOver' && scoreSubmission.status === 'error'"
                   class="game-state-overlay__summary"
                   role="status">Could not publish. Open Leaderboard to retry.</p>
                <p v-if="status === 'paused'"
                   class="game-state-overlay__summary">Your board is ready whenever you are.</p>
                <div class="game-state-overlay__actions">
                  <button ref="statePrimary"
                          type="button"
                          class="arcade-button arcade-button--primary"
                          @click="status === 'paused' ? togglePause() : createStakan()">
                    {{ status === 'paused' ? 'Resume (P)' : 'New Game (N)' }}
                  </button>
                  <button v-if="status === 'paused'"
                          type="button"
                          class="arcade-button"
                          @click="createStakan">New Game (N)</button>
                  <button v-if="status === 'gameOver'"
                          type="button"
                          class="arcade-button"
                          @click="openLeaderboard">
                    {{ rankableLastRun && (scoreSubmission.status === 'idle' || scoreSubmission.status === 'error')
                      ? 'Publish score' : 'Leaderboard (L)' }}</button>
                </div>
              </div>
            </div>
          </Transition>
        </section>

        <TouchControls :status="status"
                       :hard="hard" />
        <aside class="right-column"
               aria-label="Score, blocks and bonus">
          <GameHud class="stats-column stats-column--right"
                   :mode="mode"
                   :hard="hard"
                   :single-block="preferences.singleBlock"
                   section="right" />
        </aside>

      </main>

      <main v-else
            class="lab-layout"
            aria-label="Legacy game laboratory">
        <stakan />
      </main>

      <span class="build-badge"
            aria-hidden="true">{{ buildId }}</span>

    </div>

    <Leaderboard v-if="leaderboardOpen"
                 :default-mode="mode"
                 :pending-run="lastRun"
                 :submission="scoreSubmission"
                 :pending-count="queuedScores"
                 :online="online"
                 @queued="onScoreQueued"
                 @sync="syncQueuedScores"
                 @profile-forgotten="onLeaderboardProfileForgotten"
                 @close="closeLeaderboard" />

    <div v-if="settingsOpen"
         class="settings-backdrop"
         @click.self="closeSettings">
      <section ref="dialog"
               class="arcade-dialog"
               role="dialog"
               aria-modal="true"
               aria-labelledby="settings-heading"
               tabindex="-1">
        <div class="dialog-header">
          <h2 id="settings-heading">Settings</h2>
          <button type="button"
                  class="dialog-close"
                  aria-label="Close settings"
                  @click="closeSettings">×</button>
        </div>
        <fieldset class="settings-group">
          <legend>Appearance</legend>
          <label class="settings-field">
            <span>Experimental design</span>
            <select v-model="preferences.design"
                    @change="persistDesign">
              <option value="original">Original</option>
              <option value="polished">A — Polished Arcade</option>
              <option value="minimal">B — Premium Minimal</option>
              <option value="retro">C — Hard Retro</option>
            </select>
          </label>
          <label class="settings-field">
            <span>Theme</span>
            <select v-model="preferences.theme"
                    @change="persistPreferences">
              <option value="arcade">Arcade</option>
              <option value="prism">Prism</option>
            </select>
          </label>
          <label class="settings-check">
            <input type="checkbox"
                   v-model="preferences.visualFxEnabled"
                   @change="persistPreferences">
            Visual effects
          </label>
          <label class="settings-check">
            <input type="checkbox"
                   v-model="preferences.smoothMovement"
                   @change="persistPreferences">
            Smooth movement
          </label>
          <p class="settings-hint">Smooth movement affects automatic falling only.</p>
        </fieldset>

        <fieldset class="settings-group">
          <legend>Audio</legend>
          <label class="settings-check">
            <input type="checkbox"
                   v-model="preferences.musicEnabled"
                   @change="persistPreferences">
            Music / ambience
          </label>
          <label class="settings-check">
            <input type="checkbox"
                   v-model="preferences.soundEnabled"
                   @change="persistPreferences">
            Sound effects
          </label>
          <p class="settings-hint">Effects can play over other apps' music on supported devices.</p>
        </fieldset>

        <fieldset class="settings-group">
          <legend>Controls</legend>
          <label class="settings-check">
            <input type="checkbox"
                   v-model="hard"
                   @change="persistPreferences">
            Hard drop (Space / swipe)
          </label>
          <label class="settings-field">
            <span>Mobile controls</span>
            <select v-model="preferences.touchControlsMode"
                    @change="persistPreferences">
              <option value="gestures">Touch zones</option>
              <option value="buttons">Buttons</option>
            </select>
          </label>
          <label class="settings-check">
            <input type="checkbox"
                   v-model="preferences.touchFxEnabled"
                   @change="persistPreferences">
            Touch warp effect
          </label>
          <label class="settings-check">
            <input type="checkbox"
                   v-model="preferences.showTouchHints"
                   @change="onTouchHintsToggle">
            Show touch hints (first 3 games)
          </label>
          <button type="button"
                  class="arcade-button settings-replay"
                  :disabled="preferences.touchControlsMode !== 'gestures' || !preferences.showTouchHints"
                  @click="replayTouchHints">
            Show touch hints again
          </button>
        </fieldset>

        <fieldset class="settings-group">
          <legend>Game rules</legend>
          <label class="settings-field">
            <span>{{ mode === 'classic' ? 'Clear lines' : 'Clear matches' }}</span>
            <select v-model="preferences.singleBlock"
                    @change="onClearModeChange">
              <option :value="true">One at a time</option>
              <option :value="false">All at once</option>
            </select>
          </label>
          <p class="settings-hint">Saved for future games. Changing it now starts a new game.</p>
        </fieldset>

        <div class="dialog-actions">
          <button type="button"
                  class="arcade-button arcade-button--primary"
                  @click="closeSettings">Done</button>
        </div>
      </section>
    </div>

  </div>
</template>

<script>
import { mapMutations } from 'vuex'
import GameHud from '@/components/GameHud.vue'
import CityscapeArt from '@/components/CityscapeArt.vue'
import NextPiece from '@/components/NextPiece.vue'
import TouchControls from '@/components/TouchControls.vue'
import MobileTouchSurface from '@/components/MobileTouchSurface.vue'
import Leaderboard from '@/components/Leaderboard.vue'
import { readPersonalBest, recordPersonalBest } from '@/utils/personalBest.js'
import { canRankRun, completedRun } from '@/utils/leaderboardRules.js'
import { detectRunPlatform } from '@/utils/runPlatform.js'
import {
  leaderboardConfigured, leaderboardOnline, readLeaderboardPlayer, isLeaderboardAutoPublishEnabled, publishLeaderboardRun
} from '@/utils/leaderboardClient.js'
import {
  queuedLeaderboardRuns, pendingLeaderboardCount, queueLeaderboardRun, removeQueuedLeaderboardRun
} from '@/utils/leaderboardOutbox.js'
import { createGameBoard, createGamePieces } from '@/game/modes.js'
import { loadPreferences, normalizePreferences, savePreferences } from '@/utils/preferences.js'
import { setup, game } from '@/utils/game.js'
import { gameBus } from '@/utils/gameBus.js'
import { shouldIgnoreGameInput } from '@/utils/keyboard.js'
import { attachSounds } from '@/utils/sounds.js'
import options, { resolveRunOptions } from '@/game/options.js'

export default {
  name: 'JstetApp',
  components: { GameHud, NextPiece, CityscapeArt, TouchControls, MobileTouchSurface, Leaderboard },
  data() {
    const preferences = loadPreferences()
    return {
      naive: false,
      mode: 'tetcolor',
      hard: preferences.hardDrop,
      preferences,
      settingsOpen: false,
      leaderboardOpen: false,
      runId: null,
      lastRun: null,
      localBest: readPersonalBest('tetcolor'),
      newPersonalBest: false,
      scoreSubmission: { status: 'idle', error: '' },
      updateReady: false,
      queuedScores: pendingLeaderboardCount(),
      online: leaderboardOnline(),
      leaderboardSyncBusy: false,
      leaderboardSyncClosed: false,
      leaderboardRetryDelay: 15000,
      autoPaused: false,
      modernDispose: null,
      modernHandlers: [],
      sounds: null,
      previewCellSize: null
    }
  },

  computed: {
    naiveImplementation() {
      return this.naive
    },
    boardGeometry() {
      const { width, height } = this.$store.getters.getDimensions
      return {
        '--board-columns': Math.max(1, (width || 9) - 2),
        '--board-rows': Math.max(1, (height || 19) - 1),
        '--jstet-preview-cell-size': this.previewCellSize ? this.previewCellSize + 'px' : '30px'
      }
    },
    status() {
      return this.$store.state.status
    },
    modeTitle() {
      return this.mode === 'classic' ? 'Classic' : 'TetColor'
    },
    rankableLastRun() {
      return leaderboardConfigured && canRankRun(this.lastRun)
    },
    buildId() {
      return import.meta.env.VITE_BUILD_ID || 'dev'
    }
  },

  watch: {
    naive(value) {
      if (value) this.stopModern()
      else this.startModern()
      // v-if replaces the well element when leaving Legacy. Observe the new
      // element rather than keeping a stale reference to the detached board.
      this.$nextTick(() => this.observeWell())
    },
    status(value) {
      if (value === 'gameOver') this.autoPaused = false
      if (value !== 'paused' && value !== 'gameOver') return
      this.$nextTick(() => {
        if (!this.settingsOpen && !this.leaderboardOpen && !this.naive && this.$refs.statePrimary) {
          this.$refs.statePrimary.focus()
        }
      })
    }
  },

  created() {
    this.setOptions(resolveRunOptions(options))
    this.startModern()
  },
  mounted() {
    if (typeof ResizeObserver !== 'undefined') {
      this.wellResizeObserver = new ResizeObserver(() => this.syncPreviewCellSize())
    }
    this.$nextTick(() => this.observeWell())
    window.addEventListener('resize', this.syncPreviewCellSize)
    window.addEventListener('online', this.onLeaderboardOnline)
    window.addEventListener('offline', this.onLeaderboardOffline)
    window.addEventListener('jstet:update-available', this.onAppUpdateAvailable)
    // Network maintenance is scheduled after the game is already running.
    this.$nextTick(() => this.syncQueuedScores())
  },
  beforeUnmount() {
    this.leaderboardSyncClosed = true
    window.removeEventListener('resize', this.syncPreviewCellSize)
    window.removeEventListener('online', this.onLeaderboardOnline)
    window.removeEventListener('offline', this.onLeaderboardOffline)
    window.removeEventListener('jstet:update-available', this.onAppUpdateAvailable)
    clearTimeout(this.leaderboardSyncTimer)
    if (this.wellResizeObserver) this.wellResizeObserver.disconnect()
  },
  unmounted() {
    this.stopModern()
  },

  methods: {
    ...mapMutations(['setCells', 'setPieces', 'setPieceState', 'setLines', 'setScore', 'setBonus', 'setLevel', 'setOptions', 'setStatus']),

    observeWell() {
      if (this.wellResizeObserver) {
        this.wellResizeObserver.disconnect()
        if (this.$refs.wellContainer) this.wellResizeObserver.observe(this.$refs.wellContainer)
      }
      this.syncPreviewCellSize()
    },

    syncPreviewCellSize() {
      const cell = this.$refs.wellContainer?.querySelector('.tetcolor-board .game-cell')
      if (!cell) return
      const size = cell.getBoundingClientRect().width
      if (size > 0 && Math.abs(size - (this.previewCellSize || 0)) > 0.25) {
        this.previewCellSize = size
      }
    },

    togglePause() {
      this.autoPaused = false
      gameBus.emit('pause')
    },

    persistDesign() {
      savePreferences(this.preferences)
    },

    persistPreferences() {
      this.preferences = normalizePreferences({ ...this.preferences, hardDrop: this.hard })
      savePreferences(this.preferences)
      if (!this.preferences.visualFxEnabled) gameBus.emit('fx:reset')
      if (this.sounds) {
        this.sounds.setMusicEnabled(this.preferences.musicEnabled)
        this.sounds.setEffectsEnabled(this.preferences.soundEnabled)
      }
    },

    // Clearing order is a run-level rule, so applying it starts a fresh
    // session instead of leaving the choice queued behind the current game.
    onClearModeChange() {
      this.persistPreferences()
      this.createStakan()
      this.closeSettings()
    },

    countTouchHintGame() {
      if (!this.preferences.showTouchHints || this.preferences.touchHintGamesSeen >= 3) return
      this.preferences.touchHintGamesSeen++
      this.persistPreferences()
    },

    onTouchHintsToggle() {
      if (this.preferences.showTouchHints) this.preferences.touchHintGamesSeen = 0
      this.persistPreferences()
      if (this.preferences.showTouchHints) this.replayTouchHints()
    },

    replayTouchHints() {
      if (this.$refs.mobileTouchSurface) this.$refs.mobileTouchSurface.replayHints()
    },

    pauseForDialog() {
      if (this.status === 'running') this.togglePause()
      game.releaseControls()
    },

    focusDialog() {
      this.$nextTick(() => {
        if (this.$refs.dialog) this.$refs.dialog.focus()
      })
    },

    openSettings() {
      if (this.naiveImplementation || this.settingsOpen || this.leaderboardOpen) return
      this.pauseForDialog()
      this.settingsOpen = true
      this.focusDialog()
    },

    closeSettings() {
      if (!this.settingsOpen) return
      this.settingsOpen = false
      // Closing settings leaves an active session paused until the player resumes.
      this.$nextTick(() => {
        const target = this.$refs.statePrimary || this.$refs.settingsTrigger
        if (target) target.focus()
      })
    },

    requestMode(mode) {
      if (this.settingsOpen || this.leaderboardOpen || (mode === 'legacy' && this.naiveImplementation)) return
      if (mode === 'legacy') {
        this.naive = true
        return
      }
      if (!this.naiveImplementation && this.mode === mode) return
      this.mode = mode
      if (this.naiveImplementation) {
        // The watcher mounts a fresh modern session with this selected mode.
        this.naive = false
      } else {
        this.createStakan()
      }
    },

    openLeaderboard() {
      if (this.naiveImplementation || this.settingsOpen || this.leaderboardOpen) return
      this.pauseForDialog()
      this.leaderboardOpen = true
    },

    closeLeaderboard() {
      this.leaderboardOpen = false
      // Like Settings, closing an overlay does not unexpectedly resume a run.
      this.$nextTick(() => {
        const target = this.$refs.statePrimary || this.$refs.leaderboardTrigger
        if (target) target.focus()
      })
    },

    onScoreQueued(runId) {
      this.queuedScores = pendingLeaderboardCount()
      if (this.lastRun?.runId === runId) this.scoreSubmission = { status: 'queued', error: '' }
      this.syncQueuedScores()
    },

    onLeaderboardProfileForgotten() {
      this.queuedScores = pendingLeaderboardCount()
      this.scoreSubmission = { status: 'idle', error: '' }
    },

    onAppUpdateAvailable() {
      this.updateReady = true
    },

    reloadUpdatedApp() {
      // A reload is opt-in and is never triggered in the middle of a game.
      window.location.reload()
    },

    onLeaderboardOnline() {
      this.online = true
      this.syncQueuedScores()
    },

    onLeaderboardOffline() {
      this.online = false
      clearTimeout(this.leaderboardSyncTimer)
    },

    queueCompletedRun(run) {
      try {
        queueLeaderboardRun(run)
        this.onScoreQueued(run.runId)
      } catch (error) {
        if (this.lastRun?.runId === run.runId) this.scoreSubmission = { status: 'error', error: error.message }
      }
    },

    scheduleLeaderboardSync(delayMs) {
      clearTimeout(this.leaderboardSyncTimer)
      if (this.online && this.queuedScores && !this.leaderboardSyncClosed) {
        this.leaderboardSyncTimer = setTimeout(() => this.syncQueuedScores(), delayMs)
      }
    },

    async syncQueuedScores() {
      if (!leaderboardConfigured || !this.online || this.leaderboardSyncBusy || this.leaderboardSyncClosed) return
      const player = readLeaderboardPlayer()
      const run = queuedLeaderboardRuns(player)[0]
      this.queuedScores = pendingLeaderboardCount(player)
      if (!player || !run) return

      this.leaderboardSyncBusy = true
      try {
        await publishLeaderboardRun(run, player)
        removeQueuedLeaderboardRun(run.runId, player)
        this.queuedScores = pendingLeaderboardCount()
        this.leaderboardRetryDelay = 15000
        if (this.lastRun?.runId === run.runId && readLeaderboardPlayer()?.id === player.id) {
          this.scoreSubmission = { status: 'sent', error: '' }
        }
        // The PHP endpoint has a 10-second per-player publish interval.
        if (this.queuedScores) this.scheduleLeaderboardSync(11000)
      } catch (error) {
        // Preserve the run and its identifier on every failure for a safe retry.
        if (this.lastRun?.runId === run.runId) {
          this.scoreSubmission = { status: 'queued', error: error.message }
        }
        if (error.status === 429) this.scheduleLeaderboardSync(11000)
        else if (!error.status || error.status >= 500) {
          // Transient failures retry with bounded backoff while the page remains open.
          this.scheduleLeaderboardSync(this.leaderboardRetryDelay)
          this.leaderboardRetryDelay = Math.min(this.leaderboardRetryDelay * 2, 300000)
        }
      } finally {
        this.leaderboardSyncBusy = false
      }
    },

    onRunComplete() {
      if (!this.runId || this.naiveImplementation) return
      const run = completedRun({
        runId: this.runId,
        mode: this.mode,
        score: this.$store.state.score,
        lines: this.$store.state.lines,
        level: this.$store.state.level,
        durationMs: Math.max(0, Math.floor(performance.now() - game.startedTime)),
        completedAtMs: Date.now(),
        hardDrop: this.hard,
        singleBlock: this.preferences.singleBlock,
        platform: detectRunPlatform()
      })
      this.lastRun = run
      const personal = recordPersonalBest(run)
      this.localBest = personal.score
      this.newPersonalBest = personal.improved
      this.scoreSubmission = { status: 'idle', error: '' }
      // Completing a run saves the local record before any optional network work.
      if (leaderboardConfigured && canRankRun(run)) {
        if (isLeaderboardAutoPublishEnabled()) this.queueCompletedRun(run)
        else if (!readLeaderboardPlayer() && this.online) this.openLeaderboard()
      }
    },

    trapDialogFocus(e) {
      const dialog = this.$refs.dialog
      if (!dialog) return
      const focusable = Array.from(dialog.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled)'))
      if (!focusable.length) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (e.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && (document.activeElement === last || document.activeElement === dialog)) {
        e.preventDefault()
        first.focus()
      }
    },

    startModern() {
      if (this.modernDispose) return
      this.sounds = attachSounds(gameBus, {
        musicEnabled: this.preferences.musicEnabled,
        effectsEnabled: this.preferences.soundEnabled
      })
      this.modernDispose = setup(gameBus)

      const on = (type, listener) => {
        gameBus.on(type, listener)
        this.modernHandlers.push([type, listener])
      }
      on('update', state => this.setPieceState(state))
      on('status', status => this.setStatus(status))
      on('lines', value => this.setLines(value))
      on('score', value => this.setScore(value))
      on('bonus', value => this.setBonus(value))
      on('level', value => this.setLevel(value))
      on('done', () => this.onRunComplete())

      window.addEventListener('keydown', this.onKeyDown)
      window.addEventListener('keyup', this.onKeyUp)
      window.addEventListener('blur', this.onFocusLost)
      window.addEventListener('focus', this.onFocusGain)
      window.addEventListener('focusin', this.onFocusIn)
      document.addEventListener('visibilitychange', this.onVisibilityChange)
      this.createStakan()
    },

    stopModern() {
      if (!this.modernDispose) return
      window.removeEventListener('keydown', this.onKeyDown)
      window.removeEventListener('keyup', this.onKeyUp)
      window.removeEventListener('blur', this.onFocusLost)
      window.removeEventListener('focus', this.onFocusGain)
      window.removeEventListener('focusin', this.onFocusIn)
      document.removeEventListener('visibilitychange', this.onVisibilityChange)
      this.modernDispose()
      this.modernDispose = null
      this.sounds.dispose()
      this.sounds = null
      for (const [type, listener] of this.modernHandlers) gameBus.off(type, listener)
      this.modernHandlers = []
    },

    createStakan() {
      if (!this.modernDispose) return
      this.runId = crypto.randomUUID()
      this.lastRun = null
      this.localBest = readPersonalBest(this.mode)
      this.newPersonalBest = false
      this.scoreSubmission = { status: 'idle', error: '' }
      const rules = resolveRunOptions({
        ...this.$store.state.options,
        tetcolor: this.mode === 'tetcolor',
        singleBlock: this.preferences.singleBlock
      })
      this.setOptions(rules)
      this.setPieces(createGamePieces(this.mode))
      this.setCells(createGameBoard(this.mode))
      this.autoPaused = false
      gameBus.emit('start', rules)
      this.$nextTick(() => this.syncPreviewCellSize())
    },

    onFocusLost() {
      game.releaseControls()
      this.autoPauseForFocus()
    },
    onFocusIn(e) {
      if (shouldIgnoreGameInput(e.target)) this.onFocusLost()
    },
    // The run holds itself while the window or tab is away from the player,
    // and continues from the same point when they come back.
    autoPauseForFocus() {
      if (this.naiveImplementation || this.status !== 'running') return
      this.autoPaused = true
      gameBus.emit('pause')
    },
    onFocusGain() {
      if (!this.autoPaused || this.settingsOpen || this.leaderboardOpen || this.status !== 'paused') return
      this.autoPaused = false
      gameBus.emit('pause')
    },
    onVisibilityChange() {
      if (document.hidden) this.autoPauseForFocus()
      else this.onFocusGain()
    },

    onKeyDown(e) {
      if (this.leaderboardOpen) return
      if (this.settingsOpen) {
        if (e.code === 'Escape') {
          e.preventDefault()
          this.closeSettings()
        } else if (e.code === 'Tab') {
          this.trapDialogFocus(e)
        }
        return
      }
      // Space/Enter on a focused touch button should activate that button, not also drop a piece.
      if (e.target && e.target.closest && e.target.closest('.touch-pad') &&
        (e.code === 'Space' || e.code === 'Enter')) return
      if (!this.modernDispose || e.repeat || e.altKey || e.ctrlKey || e.metaKey || shouldIgnoreGameInput(e.target)) return
      const actions = {
        ArrowDown: () => gameBus.emit('down:start'),
        ArrowUp: () => gameBus.emit('rotate:start'),
        ArrowLeft: () => gameBus.emit('left:start'),
        ArrowRight: () => gameBus.emit('right:start'),
        KeyN: () => this.createStakan(),
        KeyP: () => gameBus.emit('pause'),
        KeyL: () => this.openLeaderboard(),
        KeyS: () => this.openSettings(),
        Space: () => gameBus.emit('drop', this.hard)
      }
      const action = actions[e.code]
      if (!action) return
      e.preventDefault()
      action()
    },

    onKeyUp(e) {
      if (!this.modernDispose) return
      const actions = {
        ArrowDown: 'down:stop',
        ArrowUp: 'rotate:stop',
        ArrowLeft: 'left:stop',
        ArrowRight: 'right:stop'
      }
      const type = actions[e.code]
      if (!type) return
      if (!shouldIgnoreGameInput(e.target)) e.preventDefault()
      gameBus.emit(type)
    }
  }
}
</script>

<style lang="stylus">
@import './styles/arcade-shell.styl'
@import './styles/arcade-stage4.styl'
@import './styles/arcade-stage5.styl'
@import './styles/arcade-responsive.styl'
@import './styles/arcade-mobile.styl'
@import './styles/arcade-rails.styl'
@import './styles/arcade-mobile-maxfit.styl'
@import './styles/tetcolor-visual-fx.styl'
@import './styles/tetcolor-motion-fx.styl'
@import './styles/tetcolor-clear-fx.styl'
@import './styles/tetcolor-bonus-fx.styl'
@import './styles/arcade-touch-surface.styl'
@import './styles/leaderboard.styl'
@import './styles/designs/shared.styl'
@import './styles/designs/polished.styl'
@import './styles/designs/minimal.styl'
@import './styles/designs/retro.styl'

// Service-worker updates are opt-in and never interrupt a live game.
.app-update-notice
  position fixed
  z-index 130
  top unquote('max(12px, env(safe-area-inset-top, 0px))')
  left 50%
  transform translateX(-50%)
  display flex
  align-items center
  justify-content center
  flex-wrap wrap
  gap 10px
  width unquote('min(92vw, 520px)')
  padding 11px 14px
  border 1px solid rgba(247, 196, 118, .58)
  border-radius 12px
  background rgba(18, 18, 39, .96)
  box-shadow 0 12px 32px rgba(0, 0, 0, .42)
  color #f1e8dc
  font-size 12px
  line-height 1.45
  text-align center

.app-update-notice__button
  min-height 33px
  padding 6px 12px
  border 1px solid rgba(255, 211, 135, .72)
  border-radius 8px
  background rgba(253, 194, 98, .18)
  color #ffe4b3
  font inherit
  font-weight 800
  cursor pointer

  &:focus-visible
    outline 2px solid var(--arcade-orange)
    outline-offset 2px

// Discreet build marker: which commit is deployed, without stealing attention.
.build-badge
  // Relative to the cabinet, not the viewport: stay inside its bottom border.
  position absolute
  right clamp(20px, 2vw, 30px)
  bottom clamp(19px, 1.9vw, 28px)
  z-index 1
  pointer-events none
  user-select none
  font-family ui-monospace, 'SFMono-Regular', Consolas, monospace
  font-size 9px
  line-height 1
  letter-spacing .04em
  color rgba(255, 255, 255, .26)

@media (max-width: 920px)
  .build-badge
    // Stay above the thumb pad, inset from the right-hand cabinet rail.
    bottom 64px
    right 13px
    font-size 8px
</style>
