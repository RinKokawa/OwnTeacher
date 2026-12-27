<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { progressLabel, type Progress } from '../playback'
import success from '../assets/success-check.svg?raw'

const props = defineProps<{ progress?: Progress }>()
const done = computed(() => !!props.progress?.complete)
// Only animate a new completion, never a saved one when reopening a lesson.
const celebrate = ref(false)
watch(done, value => { celebrate.value = value })
const fraction = computed(() => {
  const p = props.progress
  return p?.duration ? Math.min(0.99, Math.max(0, p.position / p.duration)) : 0
})
const label = computed(() => {
  const p = props.progress
  if (!p) return '内置播放'
  return (done.value ? '已看完' : `内置播放 ${Math.floor(fraction.value * 100)}%`) + ' · ' + progressLabel(p)
})
</script>

<template>
  <i class="video-ring" role="img" :aria-label="label" :title="label">
    <!-- Static SVG bundled with the app, never content from the video site. -->
    <i v-if="celebrate" class="burst" aria-hidden="true" v-html="success" />
    <svg v-else-if="done" viewBox="-48 -48 96 96" aria-hidden="true">
      <circle r="42.5" fill="#16a34a" />
      <path d="M-17 1 -5 13 18 -11" fill="none" stroke="white" stroke-width="6" />
    </svg>
    <svg v-else viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="10" :stroke="fraction ? '#e1e5e1' : 'currentColor'" stroke-width="1.7" />
      <circle v-if="fraction" class="arc" cx="12" cy="12" r="10" pathLength="1" transform="rotate(-90 12 12)"
        stroke="currentColor" stroke-width="2.4" stroke-dasharray="1" :stroke-dashoffset="1 - fraction" />
      <path d="M10 8.4 15.6 12 10 15.6Z" fill="currentColor" stroke="currentColor" />
    </svg>
  </i>
</template>

<style scoped>
.video-ring {
  position: relative;
  flex: none;
  width: 19px;
  height: 19px;
  color: #656661;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.video-ring :deep(svg) { display: block; width: 100%; height: 100%; }
.burst { position: absolute; inset: -25%; pointer-events: none; }
@media (prefers-reduced-motion: no-preference) {
  .arc { transition: stroke-dashoffset 480ms ease-out; }
}
</style>
