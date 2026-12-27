<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import { dark, setTheme } from '../theme'
import { Minus, Square, Copy, X, Check, Sun, Moon } from 'lucide-vue-next'
import { desktop, windowAction } from '../api'
const props = defineProps<{ step: number; busy: boolean }>()
const logo = import.meta.env.DEV ? new URL('../assets/book-dev.png', import.meta.url).href : '/book.svg'
const max = ref(false)
const steps = ['选择助教', '学习目标', '基础小测', '课程计划']
async function win(name: string) {
  if (name === 'close' && props.busy) return
  try {
    max.value = await windowAction(name)
  } catch (e) {
    console.warn(e)
  }
}
function state() {
  void win('state')
}
function drag(e: MouseEvent) {
  if (e.button !== 0 || (e.target as Element).closest('button,input,select,textarea')) return
  if (e.detail === 2) void win('toggle')
  else void win('drag')
}
onMounted(() => {
  state()
  window.addEventListener('resize', state)
})
onUnmounted(() => window.removeEventListener('resize', state))
</script>
<template>
  <header class="titlebar" @mousedown="drag">
    <div class="brand"><img :src="logo" alt="" />OwnTeacher</div>
    <div v-if="step < 4" class="stepper">
      <template v-for="(label, i) in steps" :key="label">
        <i v-if="i"></i>
        <span :class="{ now: i === step, past: i < step }"
          ><b
            ><Check v-if="i < step" :size="12" /><template v-else>{{ i + 1 }}</template></b
          >{{ label }}</span
        >
      </template>
    </div>
    <slot v-else />
    <button class="icon theme-switch" :title="dark ? '切换到浅色模式' : '切换到深色模式'"
      :aria-label="dark ? '切换到浅色模式' : '切换到深色模式'" @click="setTheme(dark ? 'light' : 'dark')">
      <Sun v-if="dark" :size="17" /><Moon v-else :size="17" />
    </button>
    <div class="window-actions" v-if="desktop">
      <button title="最小化" @click="win('minimize')"><Minus :size="15" /></button>
      <button :title="max ? '还原' : '最大化'" @click="win('toggle')">
        <Copy v-if="max" :size="13" /><Square v-else :size="12" />
      </button>
      <button class="close" :disabled="busy" title="关闭" @click="win('close')">
        <X :size="16" />
      </button>
    </div>
  </header>
</template>
