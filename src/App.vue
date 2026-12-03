<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import HomeScreen from './components/HomeScreen.vue'
import SettingsScreen from './components/SettingsScreen.vue'
import SetupScreen from './components/SetupScreen.vue'
import Snow from './components/Snow.vue'
import {
  applyLayout,
  checkForUpdate,
  features,
  getPaydayInfo,
  installUpdate,
  loadLanguage,
  applyWindowTheme,
  getAutostart,
  loadAppearance,
  saveAppearance,
  loadSeasonalTheme,
  onWindowShown,
  setAutostart,
  setTrayLabels,
  loadLayout,
  loadSchedule,
  openFeedbackForm,
  openReleasePage,
  refreshHolidays,
  saveSeasonalTheme,
  saveLanguage,
  saveLayout,
  saveSchedule,
} from './api'
import { copy, language, setLanguage } from './copy'
import type { Update } from './api'
import { resolveMode } from './appearance'
import type { Appearance, Language, LayoutMode, PaydayInfo, Schedule, UpdateStatus } from './types'

type Screen = 'loading' | 'setup' | 'home' | 'settings' | 'error'

const screen = ref<Screen>('loading')
const schedule = ref<Schedule | null>(null)
const info = ref<PaydayInfo | null>(null)
const layout = ref<LayoutMode>('full')
const feedbackError = ref(false)

// Light / dark: the saved choice, or the system's. The CSS reads [data-mode] on the page root.
const appearance = ref<Appearance>('system')
const colorQuery = window.matchMedia('(prefers-color-scheme: dark)')
const systemDark = ref(colorQuery.matches)
const onSystemColorChange = (event: MediaQueryListEvent) => {
  systemDark.value = event.matches
}
colorQuery.addEventListener('change', onSystemColorChange)

watch(
  [appearance, systemDark],
  () => {
    document.documentElement.dataset.mode = resolveMode(appearance.value, systemDark.value)
  },
  { immediate: true },
)

async function initAppearance() {
  try {
    appearance.value = await loadAppearance()
    await applyWindowTheme(appearance.value)
  } catch (err) {
    console.debug('Could not load the appearance setting:', err)
  }
}

async function onAppearanceChange(choice: Appearance) {
  appearance.value = choice
  try {
    await saveAppearance(choice)
    await applyWindowTheme(choice)
  } catch (err) {
    console.error(err)
  }
}

// Launch on startup: the real state comes from the OS startup entry.
const autostartOn = ref(false)
const startupError = ref(false)

async function initAutostart() {
  try {
    autostartOn.value = await getAutostart()
  } catch (err) {
    console.debug('Could not read the startup setting:', err)
  }
}

async function onAutostartChange(on: boolean) {
  startupError.value = false
  try {
    await setAutostart(on)
    autostartOn.value = on
  } catch (err) {
    console.debug('Could not change the startup setting:', err)
    startupError.value = true
    autostartOn.value = await getAutostart().catch(() => !on)
  }
}

// The tray menu texts follow the chosen language.
watch(
  language,
  () => {
    setTrayLabels(copy.tray.open, copy.tray.quit, copy.tray.tooltip).catch((err) =>
      console.debug('Could not set the tray texts:', err),
    )
  },
  { immediate: true },
)

// Seasonal theme: Rust says which one applies today (`info.season`); the user can switch it off.
const themeOn = ref(true)
const season = computed(() => (themeOn.value ? (info.value?.season ?? null) : null))

async function initTheme() {
  try {
    themeOn.value = await loadSeasonalTheme()
  } catch (err) {
    console.error(err)
  }
}

async function onThemeChange(on: boolean) {
  themeOn.value = on
  try {
    await saveSeasonalTheme(on)
  } catch (err) {
    console.error(err)
  }
}

// The theme colors are CSS variables under [data-theme='<season>'] on the page root.
watch(
  season,
  (current) => {
    if (current) document.documentElement.dataset.theme = current
    else delete document.documentElement.dataset.theme
  },
  { immediate: true },
)

// In-app updates (Tauri updater): the update found on GitHub (null = none), what the screens
// show, the download progress, and whether the home banner was closed for this session.
// `shallowRef`: the Update object is a handle owned by the plugin, so Vue must not wrap it.
const pendingUpdate = shallowRef<Update | null>(null)
const updateVersion = computed(() => pendingUpdate.value?.version ?? null)
const updateStatus = ref<UpdateStatus>('idle')
const updatePercent = ref<number | null>(null)
const updateDismissed = ref(false)

// Load the saved layout and make sure the window matches it. Rust already sized the window
// at startup; this is the safety net. A failure here just means the full layout.
async function initLayout() {
  try {
    layout.value = await loadLayout()
    await applyLayout(layout.value)
  } catch (err) {
    console.error(err)
  }
}

// Settings apply immediately: resize the window, then remember the choice.
async function onLayoutChange(mode: LayoutMode) {
  layout.value = mode
  try {
    await applyLayout(mode)
    await saveLayout(mode)
  } catch (err) {
    console.error(err)
  }
}

// Load the saved language. A failure here just means Tagalog.
async function initLanguage() {
  try {
    setLanguage(await loadLanguage())
  } catch (err) {
    console.error(err)
  }
}

// Switching applies immediately everywhere; then remember the choice.
async function onLanguageChange(next: Language) {
  setLanguage(next)
  try {
    await saveLanguage(next)
  } catch (err) {
    console.error(err)
  }
}

// Open the feedback form in the browser; show a short message if that fails.
async function onFeedback() {
  feedbackError.value = false
  try {
    await openFeedbackForm()
  } catch (err) {
    console.error(err)
    feedbackError.value = true
  }
}

// Quiet check at launch, then at most once a day. Failing is fine: nothing is shown.
// After a failure (offline), the next try is allowed after an hour instead of a day.
const UPDATE_EVERY_MS = 24 * 60 * 60 * 1000
const UPDATE_RETRY_MS = 60 * 60 * 1000
let lastUpdateCheck = 0

async function checkUpdateQuietly() {
  if (!features.updates) return
  if (Date.now() - lastUpdateCheck < UPDATE_EVERY_MS) return
  if (updateStatus.value === 'installing') return
  lastUpdateCheck = Date.now()
  try {
    pendingUpdate.value = await checkForUpdate()
  } catch (err) {
    lastUpdateCheck = Date.now() - (UPDATE_EVERY_MS - UPDATE_RETRY_MS)
    console.debug('Update check skipped:', err)
  }
}

// The Settings button: always checks now and shows the result.
async function onCheckUpdate() {
  if (updateStatus.value === 'checking' || updateStatus.value === 'installing') return
  updateStatus.value = 'checking'
  try {
    pendingUpdate.value = await checkForUpdate()
    lastUpdateCheck = Date.now()
    updateDismissed.value = false
    updateStatus.value = pendingUpdate.value ? 'available' : 'upToDate'
  } catch (err) {
    console.error(err)
    updateStatus.value = 'failed'
  }
}

// "Install and restart": download, verify the signature, install, relaunch.
// If anything fails, the screens offer the GitHub page for a manual download instead.
async function onInstall() {
  const update = pendingUpdate.value
  if (!update || updateStatus.value === 'installing') return
  updateStatus.value = 'installing'
  updatePercent.value = null
  try {
    await installUpdate(update, (percent) => {
      updatePercent.value = percent
    })
  } catch (err) {
    console.error(err)
    updateStatus.value = 'installFailed'
  }
}

// Open the releases page in the browser; reuse the same short error as the feedback button.
async function onDownload() {
  feedbackError.value = false
  try {
    await openReleasePage()
  } catch (err) {
    console.error(err)
    feedbackError.value = true
  }
}

// Tell the page (and screen readers) which language the text is in.
watch(
  language,
  (current) => {
    document.documentElement.lang = current === 'tl' ? 'fil' : 'en'
  },
  { immediate: true },
)

function onSettingsBack() {
  startupError.value = false
  feedbackError.value = false
  if (updateStatus.value === 'upToDate' || updateStatus.value === 'failed') updateStatus.value = 'idle'
  screen.value = schedule.value && info.value ? 'home' : 'setup'
}

async function init() {
  screen.value = 'loading'
  await Promise.all([initLayout(), initLanguage(), initTheme(), initAppearance(), initAutostart()])
  try {
    const saved = await loadSchedule()
    if (!saved) {
      screen.value = 'setup'
      return
    }
    schedule.value = saved
    info.value = await getPaydayInfo(saved)
    screen.value = 'home'
    void syncHolidays()
    void checkUpdateQuietly()
  } catch (err) {
    console.error(err)
    screen.value = 'error'
  }
}

async function onSave(next: Schedule) {
  try {
    await saveSchedule(next)
    schedule.value = next
    info.value = await getPaydayInfo(next)
    screen.value = 'home'
    void syncHolidays()
  } catch (err) {
    console.error(err)
    screen.value = 'error'
  }
}

function onCancel() {
  if (schedule.value && info.value) screen.value = 'home'
}

// If the app stays open past midnight, refresh quietly so the countdown never goes stale.
async function refresh() {
  if (screen.value !== 'home' || !schedule.value) return
  try {
    info.value = await getPaydayInfo(schedule.value)
  } catch (err) {
    console.error(err)
  }
  void syncHolidays()
  void checkUpdateQuietly()
}

// Quietly fetch the latest holiday list (at launch, then at most every 6 hours).
// Failing is fine: offline, the cached or built-in list is used and nothing is shown.
const SYNC_EVERY_MS = 6 * 60 * 60 * 1000
let lastSyncAttempt = 0

async function syncHolidays() {
  if (Date.now() - lastSyncAttempt < SYNC_EVERY_MS) return
  lastSyncAttempt = Date.now()
  try {
    if (await refreshHolidays()) await refresh()
  } catch (err) {
    console.debug('Holiday sync skipped:', err)
  }
}

let timer: ReturnType<typeof setInterval> | undefined
let stopListening: (() => void) | undefined

onMounted(() => {
  init()
  // The window may have been hidden in the tray for days: refresh when it comes back.
  onWindowShown(refresh)
    .then((unlisten) => (stopListening = unlisten))
    .catch((err) => console.debug('Could not listen for the window:', err))
  timer = setInterval(refresh, 60_000)
  document.addEventListener('visibilitychange', refresh)
})

onBeforeUnmount(() => {
  if (timer) clearInterval(timer)
  stopListening?.()
  colorQuery.removeEventListener('change', onSystemColorChange)
  document.removeEventListener('visibilitychange', refresh)
})
</script>

<template>
  <main class="shell" :class="`shell--${layout}`">
    <Snow v-if="season" :key="season" :season="season" />

    <p v-if="screen === 'loading'" class="status" role="status">{{ copy.loading }}</p>

    <SetupScreen
      v-else-if="screen === 'setup'"
      :initial="schedule"
      @save="onSave"
      @cancel="onCancel"
    />

    <HomeScreen
      v-else-if="screen === 'home' && info"
      :info="info"
      :compact="layout === 'compact'"
      :update-version="updateDismissed ? null : updateVersion"
      :update-status="updateStatus"
      :update-percent="updatePercent"
      :season="season"
      @edit="screen = 'setup'"
      @settings="screen = 'settings'"
      @install="onInstall"
      @download="onDownload"
      @dismiss-update="updateDismissed = true"
    />

    <SettingsScreen
      v-else-if="screen === 'settings'"
      :layout="layout"
      :language="language"
      :appearance="appearance"
      :feedback-error="feedbackError"
      :theme-on="themeOn"
      :autostart-on="autostartOn"
      :startup-error="startupError"
      :features="features"
      :update-status="updateStatus"
      :update-percent="updatePercent"
      :update-version="updateVersion"
      @layout="onLayoutChange"
      @language="onLanguageChange"
      @appearance="onAppearanceChange"
      @feedback="onFeedback"
      @theme="onThemeChange"
      @autostart="onAutostartChange"
      @check-update="onCheckUpdate"
      @install="onInstall"
      @download="onDownload"
      @back="onSettingsBack"
    />

    <div v-else class="error" role="alert">
      <p class="error__message">{{ copy.error.message }}</p>
      <button type="button" class="btn btn--primary" @click="init">{{ copy.error.retry }}</button>
    </div>
  </main>
</template>
