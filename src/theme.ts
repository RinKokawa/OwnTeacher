import { computed, ref, watchEffect } from 'vue'

export const themes = { system: '跟随系统', light: '浅色', dark: '深色' } as const
type Theme = keyof typeof themes
const key = 'ot.theme'
const preference = window.matchMedia('(prefers-color-scheme: dark)')
const systemDark = ref(preference.matches)
const saved = document.documentElement.dataset.preference
export const theme = ref<Theme>(saved === 'dark' || saved === 'light' ? saved : 'system')
export const dark = computed(() => theme.value === 'system' ? systemDark.value : theme.value === 'dark')

function syncSystem(event: MediaQueryListEvent) {
  systemDark.value = event.matches
}
preference.addEventListener('change', syncSystem)
if (import.meta.hot) import.meta.hot.dispose(() => preference.removeEventListener('change', syncSystem))

watchEffect(() => {
  document.documentElement.dataset.preference = theme.value
  document.documentElement.dataset.theme = dark.value ? 'dark' : 'light'
})

export function setTheme(value: Theme) {
  theme.value = value
  try {
    localStorage.setItem(key, value)
  } catch {
    // Keep the current window usable even when persistent storage is disabled.
  }
}
