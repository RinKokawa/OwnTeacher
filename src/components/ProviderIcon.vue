<script setup lang="ts">
import type { Engine } from '../model'
defineProps<{ name: Engine }>()
</script>
<template>
  <svg
    viewBox="0 0 32 32"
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
    <path
      v-else-if="name === 'qwen'"
      fill="#6754bd"
      fill-rule="evenodd"
      d="M16 2a14 14 0 1 0 7 26l6 3 1-4-4-3A14 14 0 0 0 16 2Zm0 5a9 9 0 1 0 .1 0Z"
    />
    <path
      v-else-if="name === 'agy'"
      fill="#4776ce"
      d="M2 26 13 5q3-5 6 0l11 21h-6l-8-16-8 16Zm10 0 4-8 4 8Z"
    />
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
