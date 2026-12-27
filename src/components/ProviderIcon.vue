<script setup lang="ts">
import type { Engine } from '../model'
defineProps<{ name: Engine }>()
</script>
<template>
  <svg
    :viewBox="name === 'qwen' ? '17.5 27.7 135.6 135.6' : '0 0 32 32'"
    width="28"
    height="28"
    fill="currentColor"
    aria-hidden="true"
    class="provider-mark"
  >
    <path
      v-if="name === 'pi'"
      d="M3 5h26v5h-4v13h4v5h-7v-2h-2V10h-7v13h-2v3H9v2H3v-5h3v-3h2V10H3Z"
    />
    <g
      v-else-if="name === 'codex'"
      fill="none"
      stroke="currentColor"
      stroke-width="2.7"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path d="M7 26C-1 23 0 11 7 10c1-7 12-10 17-3 8-1 9 15 2 18-2 4-8 4-12 2-3 1-5 1-7-1Z" />
      <path d="m10 13 4 3.5-4 3.5m8 0h5" />
    </g>
    <!-- QwenLM/qwen-code: packages/desktop/bootstrap/qwen-code-logo.svg -->
    <g v-else-if="name === 'qwen'" fill="#082DFF">
      <path d="M130.06,43.66h-33.37c0-1.42-.37-2.84-1.1-4.11l-4.47-7.74c-1.47-2.54-4.18-4.11-7.12-4.11h-8.93c-2.94,0-5.65,1.57-7.12,4.11l-13.68,23.69c-1.47,2.54-1.47,5.67,0,8.22l4.47,7.74c1.47,2.54,4.18,4.11,7.12,4.11h64.19c2.94,0,5.65-1.57,7.12-4.11l4.47-7.74c1.47-2.54,1.47-5.67,0-8.22l-4.47-7.74c-1.47-2.54-4.18-4.11-7.12-4.11Z" />
      <path d="M19.75,83.66l16.68,28.9c-1.23.71-2.27,1.74-3.01,3.01l-4.47,7.74c-1.47,2.54-1.47,5.67,0,8.22l4.47,7.74c1.47,2.54,4.18,4.11,7.12,4.11h27.35c2.94,0,5.65-1.57,7.12-4.11l4.47-7.74c1.47-2.54,1.47-5.67,0-8.22l-32.1-55.59c-1.47-2.54-4.18-4.11-7.12-4.11h-8.93c-2.94,0-5.65,1.57-7.12,4.11l-4.47,7.74c-1.47,2.54-1.47,5.67,0,8.22Z" />
      <path d="M109.55,159.19l16.68-28.9c1.23.71,2.64,1.1,4.11,1.1h8.93c2.94,0,5.65-1.57,7.12-4.11l4.47-7.74c1.47-2.54,1.47-5.67,0-8.22l-13.68-23.69c-1.47-2.54-4.18-4.11-7.12-4.11h-8.93c-2.94,0-5.65,1.57-7.12,4.11l-32.1,55.59c-1.47,2.54-1.47,5.67,0,8.22l4.47,7.74c1.47,2.54,4.18,4.11,7.12,4.11h8.93c2.94,0,5.65-1.57,7.12-4.11Z" />
    </g>
    <path
      v-else-if="name === 'agy'"
      fill="#4776ce"
      d="M2 26 13 5q3-5 6 0l11 21h-6l-8-16-8 16Zm10 0 4-8 4 8Z"
    />
    <g
      v-else-if="name === 'minimax'"
      fill="none"
      stroke="currentColor"
      stroke-width="3"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path d="M4 24V8l8 9 8-9v16" />
    </g>
    <g v-else fill="#d77653">
      <path
        v-for="i in 12"
        :key="i"
        :transform="'rotate(' + (i * 30 + 9) + ' 16 16)'"
        d="m14 16 1-15 3 1-1 14Z"
      />
    </g>
  </svg>
</template>
