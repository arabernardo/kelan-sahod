<script setup lang="ts">
import { computed } from 'vue'
import { copy } from '../copy'
import type { Appearance, Features, Language, LayoutMode, UpdateStatus } from '../types'

const props = defineProps<{
  layout: LayoutMode
  language: Language
  appearance: Appearance
  feedbackError?: boolean
  themeOn: boolean
  autostartOn: boolean
  startupError?: boolean
  /** What this build can do (the web build hides layout, startup and updates) */
  features: Features
  updateStatus: UpdateStatus
  /** Download progress 0-100 while installing, or null when unknown */
  updatePercent?: number | null
  /** Latest version found on GitHub (set when a newer one exists), without the "v" */
  updateVersion: string | null
}>()
const emit = defineEmits<{
  layout: [mode: LayoutMode]
  language: [language: Language]
  appearance: [choice: Appearance]
  feedback: []
  theme: [on: boolean]
  autostart: [on: boolean]
  checkUpdate: []
  install: []
  download: []
  back: []
}>()

// Computed, so the labels switch language as soon as the language changes.
const layoutOptions = computed<{ id: LayoutMode; label: string; hint: string }[]>(() => [
  { id: 'compact', label: copy.settings.compactLabel, hint: copy.settings.compactHint },
  { id: 'full', label: copy.settings.fullLabel, hint: copy.settings.fullHint },
])

const appearanceOptions = computed<{ id: Appearance; label: string; hint: string }[]>(() => [
  { id: 'system', label: copy.settings.appearanceSystemLabel, hint: copy.settings.appearanceSystemHint },
  { id: 'light', label: copy.settings.appearanceLightLabel, hint: copy.settings.appearanceLightHint },
  { id: 'dark', label: copy.settings.appearanceDarkLabel, hint: copy.settings.appearanceDarkHint },
])

const languageOptions = computed<{ id: Language; label: string; hint: string }[]>(() => [
  { id: 'tl', label: copy.settings.tagalogLabel, hint: copy.settings.tagalogHint },
  { id: 'en', label: copy.settings.englishLabel, hint: copy.settings.englishHint },
])

const version = __APP_VERSION__

// One short line under the button; a newer version found earlier (launch check) always wins.
const installing = computed(() => props.updateStatus === 'installing')
const installFailed = computed(() => props.updateStatus === 'installFailed')

const updateLine = computed(() => {
  if (props.updateVersion && installing.value) return copy.settings.updatesProgress(props.updateVersion, props.updatePercent ?? null)
  if (props.updateVersion && installFailed.value) return copy.settings.updatesInstallFailed
  if (props.updateVersion) return copy.settings.updatesAvailable(props.updateVersion)
  if (props.updateStatus === 'checking') return copy.settings.updatesChecking
  if (props.updateStatus === 'upToDate') return copy.settings.updatesUpToDate(version)
  if (props.updateStatus === 'failed') return copy.settings.updatesFailed
  return ''
})
</script>

<template>
  <section class="settings">
    <h1 class="settings__title">{{ copy.settings.title }}</h1>

    <div class="settings__groups">
      <fieldset v-if="features.layout" class="choices choices--side">
        <legend class="choices__legend">{{ copy.settings.layoutLegend }}</legend>

        <label
          v-for="option in layoutOptions"
          :key="option.id"
          class="choice"
          :class="{ 'choice--on': layout === option.id }"
          :title="option.hint"
        >
          <input
            type="radio"
            name="layout"
            :value="option.id"
            :checked="layout === option.id"
            @change="emit('layout', option.id)"
          />
          <span class="choice__label">{{ option.label }}</span>
          <span class="choice__hint">{{ option.hint }}</span>
        </label>
      </fieldset>

      <div class="setting-row" role="radiogroup" aria-labelledby="appearance-label">
        <span id="appearance-label" class="setting-row__label">{{ copy.settings.appearanceLegend }}</span>
        <div class="segmented">
          <label
            v-for="option in appearanceOptions"
            :key="option.id"
            class="segment"
            :class="{ 'segment--on': appearance === option.id }"
            :title="option.hint"
          >
            <input
              type="radio"
              name="appearance"
              :value="option.id"
              :checked="appearance === option.id"
              @change="emit('appearance', option.id)"
            />
            <span>{{ option.label }}</span>
          </label>
        </div>
      </div>

      <div class="setting-row" role="radiogroup" aria-labelledby="language-label">
        <span id="language-label" class="setting-row__label">{{ copy.settings.languageLegend }}</span>
        <div class="segmented">
          <label
            v-for="option in languageOptions"
            :key="option.id"
            class="segment"
            :class="{ 'segment--on': language === option.id }"
            :title="option.hint"
          >
            <input
              type="radio"
              name="language"
              :value="option.id"
              :checked="language === option.id"
              @change="emit('language', option.id)"
            />
            <span>{{ option.label }}</span>
          </label>
        </div>
      </div>
    </div>

    <section class="feedback" aria-labelledby="theme-title">
      <h2 id="theme-title" class="feedback__title">{{ copy.settings.themeTitle }}</h2>
      <p class="feedback__text">{{ copy.settings.themeHint }}</p>
      <label class="toggle">
        <input
          type="checkbox"
          :checked="themeOn"
          @change="emit('theme', ($event.target as HTMLInputElement).checked)"
        />
        <span>{{ copy.settings.themeToggle }}</span>
      </label>
    </section>

    <section v-if="features.startup" class="feedback" aria-labelledby="startup-title">
      <h2 id="startup-title" class="feedback__title">{{ copy.settings.startupTitle }}</h2>
      <p class="feedback__text">{{ copy.settings.startupHint }}</p>
      <label class="toggle">
        <input
          type="checkbox"
          :checked="autostartOn"
          @change="emit('autostart', ($event.target as HTMLInputElement).checked)"
        />
        <span>{{ copy.settings.startupToggle }}</span>
      </label>
      <p v-if="startupError" class="feedback__error" role="alert">{{ copy.settings.startupError }}</p>
    </section>

    <section class="feedback" aria-labelledby="feedback-title">
      <h2 id="feedback-title" class="feedback__title">{{ copy.settings.feedbackTitle }}</h2>
      <p class="feedback__text">{{ copy.settings.feedbackText }}</p>
      <button type="button" class="btn btn--quiet feedback__button" @click="emit('feedback')">
        {{ copy.settings.feedbackButton }}
      </button>
      <p v-if="feedbackError" class="feedback__error" role="alert">{{ copy.settings.feedbackError }}</p>
    </section>

    <section v-if="features.updates" class="feedback" aria-labelledby="updates-title">
      <h2 id="updates-title" class="feedback__title">{{ copy.settings.updatesTitle }}</h2>
      <p
        v-if="updateLine"
        class="feedback__text"
        :class="{ feedback__error: (updateStatus === 'failed' && !updateVersion) || installFailed }"
        role="status"
      >
        {{ updateLine }}
      </p>
      <button
        v-if="updateVersion && installFailed"
        type="button"
        class="btn btn--primary feedback__button"
        @click="emit('download')"
      >
        {{ copy.settings.updatesManual }}
      </button>
      <button
        v-else-if="updateVersion"
        type="button"
        class="btn btn--primary feedback__button"
        :disabled="installing"
        @click="emit('install')"
      >
        {{ installing ? copy.settings.updatesInstalling : copy.settings.updatesInstall }}
      </button>
      <button
        v-else
        type="button"
        class="btn btn--quiet feedback__button"
        :disabled="updateStatus === 'checking'"
        @click="emit('checkUpdate')"
      >
        {{ copy.settings.updatesButton }}
      </button>
    </section>

    <section class="about" aria-labelledby="about-title">
      <h2 id="about-title" class="about__title">{{ copy.about.title }}</h2>
      <p>{{ copy.about.appLine(version) }}</p>
      <p>{{ copy.about.madeBy(copy.about.author) }}</p>
    </section>

    <button type="button" class="btn btn--primary" @click="emit('back')">{{ copy.settings.back }}</button>
  </section>
</template>
