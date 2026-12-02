<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import HomeScreen from './components/HomeScreen.vue'
import SettingsScreen from './components/SettingsScreen.vue'
import SetupScreen from './components/SetupScreen.vue'
import Snow from './components/Snow.vue'
import {
  applyLayout,
  checkForUpdate,
  getPaydayInfo,
  loadLanguage,
  loadSeasonalTheme,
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
import type { Language, LayoutMode, PaydayInfo, Schedule, UpdateStatus } from './types'

type Screen = 'loading' | 'setup' | 'home' | 'settings' | 'error'

const screen = ref<Screen>('loading')
const schedule = ref<Schedule | null>(null)
const info = ref<PaydayInfo | null>(null)
const layout = ref<LayoutMode>('full')
const feedbackError = ref(false)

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

// Update check: the newest version found on GitHub (null = none), what Settings shows,
// and whether the home banner was closed for this session.
const updateVersion = ref<string | null>(null)
const updateStatus = ref<UpdateStatus>('idle')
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
  if (Date.now() - lastUpdateCheck < UPDATE_EVERY_MS) return
  lastUpdateCheck = Date.now()
  try {
    const result = await checkForUpdate()
    updateVersion.value = result.available ? result.latestVersion : null
  } catch (err) {
    lastUpdateCheck = Date.now() - (UPDATE_EVERY_MS - UPDATE_RETRY_MS)
    console.debug('Update check skipped:', err)
  }
}

// The Settings button: always checks now and shows the result.
async function onCheckUpdate() {
  if (updateStatus.value === 'checking') return
  updateStatus.value = 'checking'
  try {
    const result = await checkForUpdate()
    lastUpdateCheck = Date.now()
    updateVersion.value = result.available ? result.latestVersion : null
    updateDismissed.value = false
    updateStatus.value = result.available ? 'available' : 'upToDate'
  } catch (err) {
    console.error(err)
    updateStatus.value = 'failed'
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
  feedbackError.value = false
  if (updateStatus.value !== 'checking') updateStatus.value = 'idle'
  screen.value = schedule.value && info.value ? 'home' : 'setup'
}

async function init() {
  screen.value = 'loading'
  await Promise.all([initLayout(), initLanguage(), initTheme()])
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

onMounted(() => {
  init()
  timer = setInterval(refresh, 60_000)
  document.addEventListener('visibilitychange', refresh)
})

onBeforeUnmount(() => {
  if (timer) clearInterval(timer)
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
      :season="season"
      @edit="screen = 'setup'"
      @settings="screen = 'settings'"
      @download="onDownload"
      @dismiss-update="updateDismissed = true"
    />

    <SettingsScreen
      v-else-if="screen === 'settings'"
      :layout="layout"
      :language="language"
      :feedback-error="feedbackError"
      :theme-on="themeOn"
      :update-status="updateStatus"
      :update-version="updateVersion"
      @layout="onLayoutChange"
      @language="onLanguageChange"
      @feedback="onFeedback"
      @theme="onThemeChange"
      @check-update="onCheckUpdate"
      @download="onDownload"
      @back="onSettingsBack"
    />

    <div v-else class="error" role="alert">
      <p class="error__message">{{ copy.error.message }}</p>
      <button type="button" class="btn btn--primary" @click="init">{{ copy.error.retry }}</button>
    </div>
  </main>
</template>
