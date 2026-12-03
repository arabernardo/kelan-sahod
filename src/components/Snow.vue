<script setup lang="ts">
import type { Season } from '../types'

// CSS-only falling decoration for the seasonal themes (snow, sparkles, hearts). The pieces are
// computed once (no randomness on re-render) and the whole layer is hidden for people who
// prefer reduced motion.
const props = defineProps<{ season: Season }>()

const GLYPHS: Record<Season, string> = {
  christmas: '❄',
  newYear: '❄',
  chineseNewYear: '✦',
  valentines: '♥',
}
const glyph = GLYPHS[props.season]
const COUNT = 26

const flakes = Array.from({ length: COUNT }, (_, i) => ({
  style: {
    left: `${(i * 37) % 100}%`,
    fontSize: `${10 + ((i * 7) % 12)}px`,
    '--drift': `${(i % 2 === 0 ? 1 : -1) * (12 + ((i * 5) % 28))}px`,
    animationDuration: `${9 + ((i * 3) % 9)}s`,
    animationDelay: `-${(i * 11) % 14}s`,
    opacity: 0.45 + ((i * 13) % 5) / 10,
  },
}))
</script>

<template>
  <div class="snow" aria-hidden="true">
    <span v-for="(flake, i) in flakes" :key="i" class="snow__flake" :style="flake.style">{{ glyph }}</span>
  </div>
</template>
