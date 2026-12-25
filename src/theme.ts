import { computed, ref, watchEffect } from 'vue'

export const themes = { system: '跟随系统', light: '浅色', dark: '深色' } as const
type Theme = keyof typeof themes
export const accents = { blue: '蓝色', green: '绿色', purple: '紫色', orange: '橙色', rose: '玫红' } as const
type Accent = keyof typeof accents
const stored = document.documentElement.dataset.accent
export const accent = ref<Accent>(stored && Object.hasOwn(accents, stored) ? stored as Accent : 'blue')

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
  document.documentElement.dataset.accent = accent.value
  document.documentElement.dataset.preference = theme.value
  document.documentElement.dataset.theme = dark.value ? 'dark' : 'light'
})

export function setTheme(value: Theme) {
  theme.value = value
  remember(key, value)
}

export function setAccent(value: Accent) {
  accent.value = value
  remember('ot.accent', value)
}

function remember(name: string, value: string) {
  try {
    localStorage.setItem(name, value)
  } catch {
    // Keep the current window usable even when persistent storage is disabled.
  }
}
