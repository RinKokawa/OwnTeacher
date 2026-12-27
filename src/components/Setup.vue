<script setup lang="ts">
import { ref, watch, computed, nextTick } from 'vue'
import {
  ArrowRight,
  Check,
  Box,
  ChevronDown,
  Search,
  LoaderCircle,
  RefreshCw,
  PenLine,
} from 'lucide-vue-next'
import { assistant, desktop, mobile, modelList, connectProvider, disconnectProvider } from '../api'
import { engines, engineNames, type Engine } from '../model'
import type { Workspace } from '../workspace'
import ProviderIcon from './ProviderIcon.vue'
import { theme, themes, setTheme, accent, accents, setAccent, customColor, setCustomColor } from '../theme'
import { parseAccent } from '../accent'
const props = defineProps<{ w: Workspace; settings?: boolean }>()
const emit = defineEmits<{ done: [] }>()
const hex = ref(customColor.value.toUpperCase())
function pickColor(value: string) {
  if (setCustomColor(value)) hex.value = customColor.value.toUpperCase()
}
function finishHex() {
  if (parseAccent(hex.value)) pickColor(hex.value)
  else hex.value = customColor.value.toUpperCase()
}
const selected = ref(mobile ? 'minimax' : props.w.selection.provider)
const picks = ref<Record<Engine, string>>({
  qwen: '',
  agy: '',
  pi: '',
  codex: '',
  claude: '',
  minimax: '',
  [props.w.selection.provider]: props.w.selection.model,
})
// 第三方平台（目前只有 MiniMax 国内站）在桌面版和手机版里用 API Key 登录，不依赖本机 CLI。
const thirdParty = computed(() => (desktop || mobile) && selected.value === 'minimax')
const key = ref('')
const connecting = ref(false)
const keyError = ref('')
function blocked(name: Engine) {
  if (!assistant) return false
  if ((desktop || mobile) && name === 'minimax') return false
  return !props.w.available.includes(name)
}
async function connect() {
  if (connecting.value || !key.value.trim()) return
  connecting.value = true
  keyError.value = ''
  try {
    props.w.applyEngines(await connectProvider('minimax', key.value.trim()))
    key.value = ''
    picks.value.minimax = ''
    await refresh()
  } catch (e) {
    keyError.value = String(e)
  } finally {
    connecting.value = false
  }
}
async function disconnect() {
  if (connecting.value) return
  connecting.value = true
  keyError.value = ''
  try {
    props.w.applyEngines(await disconnectProvider('minimax'))
  } catch (e) {
    keyError.value = String(e)
  } finally {
    connecting.value = false
  }
}
const models = ref<string[]>([]),
  open = ref(false),
  loading = ref(false),
  problem = ref('')
const filter = ref(''),
  search = ref<HTMLInputElement>()
const choices = computed(() =>
  models.value.filter((m) => m.toLowerCase().includes(filter.value.trim().toLowerCase())),
)
const custom = computed(
  () =>
    filter.value.trim() &&
    !choices.value.includes(filter.value.trim()) &&
    /^[^-\s]\S*$/.test(filter.value.trim()),
)
let serial = 0
async function refresh() {
  const seq = ++serial
  models.value = []
  loading.value = true
  problem.value = ''
  keyError.value = ''
  if (selected.value === 'minimax' && (desktop || mobile) && !props.w.available.includes('minimax')) {
    loading.value = false
    return
  }
  try {
    const data = await modelList(selected.value)
    if (serial === seq) models.value = [...new Set(data)]
  } catch (e) {
    if (serial === seq) problem.value = String(e)
  } finally {
    if (serial === seq) loading.value = false
  }
}
watch(selected, refresh, { immediate: true })
function pick(name: string) {
  picks.value[selected.value] = name
  open.value = false
}
function menu() {
  filter.value = ''
  open.value = !open.value
  if (open.value)
    nextTick(() => {
      search.value?.focus()
      search.value?.scrollIntoView({ block: 'nearest' })
    })
}
function confirm() {
  props.w.choose({ provider: selected.value, model: picks.value[selected.value] })
  emit('done')
}
</script>
<template>
  <div class="setup" :class="{ compact: settings }" @keydown.esc.stop="open = false">
    <template v-if="!settings">
      <img class="illustration" src="/reading.svg" alt="" />
      <h1>选择你的 AI 助教</h1>
      <p class="lead">{{ mobile ? '用 MiniMax 开放平台的 API Key 登录后即可开始，之后可以在设置中更改。' : desktop ? '选择本机的 Harness 和模型，之后可以在设置中更改。' : assistant ? '选择云端助教和模型，之后可以在设置中更改。' : '选择 AI 助教和模型，之后可以在设置中更改。' }}</p>
    </template>
    <div v-if="settings" class="appearance">
      <strong>外观</strong>
      <div role="group" aria-label="外观模式">
        <button v-for="(label, value) in themes" :key="value" :aria-pressed="theme === value"
          @click="setTheme(value)">{{ label }}</button>
      </div>
    </div>
    <div v-if="settings" class="accent-picker">
      <strong>主题色</strong>
      <div role="group" aria-label="主题色">
        <small>{{ accent === 'custom' ? '自定义' : accents[accent] }}</small>
        <button v-for="(label, value) in accents" :key="value" :title="label" :aria-label="label"
          :data-accent="value" :aria-pressed="accent === value" @click="setAccent(value)">
          <Check v-if="accent === value" :size="15" :stroke-width="3" />
        </button>
      </div>
    </div>
    <div v-if="settings" class="custom-accent">
      <button :aria-pressed="accent === 'custom'" @click="pickColor(customColor)">
        <Check v-if="accent === 'custom'" :size="14" />自定义颜色
      </button>
      <input type="color" aria-label="选择自定义颜色" title="打开取色器" :value="customColor"
        @input="pickColor(($event.target as HTMLInputElement).value)" />
      <input class="hex" aria-label="HEX 色值" placeholder="#38BDF8" maxlength="7" spellcheck="false"
        :value="hex" :aria-invalid="!parseAccent(hex)"
        @input="hex = ($event.target as HTMLInputElement).value; if (parseAccent(hex)) setCustomColor(hex)"
        @change="finishHex" @keydown.enter.prevent="finishHex" />
    </div>
    <div v-if="!mobile" class="labels">
      <strong>{{ desktop ? 'Harness' : '助教' }}</strong
      ><small>{{
        !assistant
          ? '浏览器预览'
          : desktop
            ? w.available.length
              ? '已检测到 ' + w.available.length + ' 个本地工具'
              : '未检测到本地工具'
            : w.available.length
              ? '云端已连接 ' + w.available.length + ' 个助教'
              : '云端助教暂不可用'
      }}</small>
    </div>
    <div v-if="!mobile" class="providers">
      <button
        v-for="name in engines.slice(0, 3)"
        :key="name"
        :class="{ chosen: selected === name }"
        :aria-pressed="selected === name"
        :disabled="blocked(name)"
        @click="selected = name"
        :title="
          blocked(name)
            ? desktop ? '请先安装 CLI 并重启应用' : '当前服务未提供该助教'
            : engineNames[name]
        "
      >
        <ProviderIcon :name="name" /><span>{{ engineNames[name] }}</span
        ><i v-if="selected === name"><Check :size="11" :stroke-width="3" /></i>
      </button>
    </div>
    <label v-if="!mobile" class="more-tools" :class="{ chosen: engines.slice(3).includes(selected) }">
      <ProviderIcon v-if="engines.slice(3).includes(selected)" :name="selected" />
      <select
        aria-label="更多 Harness"
        :value="engines.slice(3).includes(selected) ? selected : ''"
        @change="selected = ($event.target as HTMLSelectElement).value as Engine"
      >
        <option disabled value="">更多 Harness</option>
        <option
          v-for="name in engines.slice(3)"
          :key="name"
          :value="name"
          :disabled="blocked(name)"
        >
          {{ engineNames[name] }}{{ blocked(name) ? (desktop ? ' · 未安装' : ' · 不可用') : '' }}
        </option></select
      ><ChevronDown :size="15" />
    </label>
    <div v-if="thirdParty" class="third-party">
      <div class="labels">
        <strong>MiniMax（国内站）</strong
        ><small>{{ w.available.includes('minimax') ? '已登录' : '使用 API Key 登录' }}</small>
      </div>
      <div v-if="w.available.includes('minimax')" class="third-party-row">
        <span class="key-state">已连接，密钥只保存在这台设备</span>
        <button class="outline" :disabled="connecting" @click="disconnect">退出登录</button>
      </div>
      <template v-else>
        <div class="key-row">
          <input
            v-model="key"
            class="field"
            type="password"
            aria-label="MiniMax API Key"
            placeholder="粘贴 MiniMax API Key"
            autocomplete="off"
            spellcheck="false"
            maxlength="512"
            @keydown.enter.prevent="connect"
          />
          <button class="primary" :disabled="connecting || !key.trim()" @click="connect">
            {{ connecting ? '正在连接…' : '登录' }}
          </button>
        </div>
        <p class="muted helper">
          在 platform.minimax.cn 的「接口密钥」创建 API Key（M Plan 用订阅 Key）。登录时只向 MiniMax
          发送一次模型列表请求来确认密钥可用。
        </p>
      </template>
      <p v-if="keyError" class="error" role="alert">{{ keyError }}</p>
    </div>
    <div class="labels"><strong>模型</strong></div>
    <div class="model-select">
      <button class="model-row" @click="menu" aria-haspopup="listbox" :aria-expanded="open">
        <Box :size="18" /><span>{{ picks[selected] || engineNames[selected] + ' 默认模型' }}</span>
        <LoaderCircle v-if="loading" class="spin" :size="15" /><ChevronDown :size="16" />
      </button>
      <div v-if="open" class="catch-click" @click="open = false"></div>
      <div v-if="open" class="model-menu" role="listbox">
        <label class="searchbox"
          ><Search :size="16" /><input
            ref="search"
            v-model="filter"
            maxlength="100"
            placeholder="搜索或输入模型 ID"
            @keydown.enter="pick(choices[0] ?? (custom ? filter.trim() : ''))" /><button
            title="刷新模型"
            @click="refresh"
          >
            <RefreshCw :size="15" /></button
        ></label>
        <div class="options">
          <button v-if="!filter" @click="pick('')">
            {{ engineNames[selected] }} 默认模型 <Check v-if="!picks[selected]" :size="15" />
          </button>
          <button v-for="model in choices" :key="model" @click="pick(model)">
            <span>{{ model }}</span><Check v-if="picks[selected] === model" :size="15" />
          </button>
          <button v-if="custom" class="custom" @click="pick(filter.trim())">
            <PenLine :size="14" />使用「{{ filter.trim() }}」
          </button>
          <small v-if="problem">{{ problem }}，可手动填写模型 ID。</small>
          <small v-else-if="!models.length && !filter">{{
            loading ? '正在读取…' : selected === 'qwen'
              ? '当前认证方式未配置模型，可在 Qwen Code 中配置后刷新，或输入模型 ID'
              : '可在上方输入自定义模型 ID'
          }}</small>
        </div>
      </div>
    </div>
    <p v-if="!assistant || (!w.available.length && !(mobile && thirdParty))" class="muted helper">
      {{
        desktop
          ? '生成小测和课程需要桌面版。请先安装并登录对应的 CLI，随后重启应用。'
          : assistant
            ? '云端助教暂时不可用，请稍后再试。'
            : '生成小测和课程需要连接助教服务，或使用桌面版。'
      }}
    </p>
    <button class="primary wide" @click="confirm">
      {{ settings ? '保存设置' : '继续' }}<ArrowRight v-if="!settings" :size="17" />
    </button>
  </div>
</template>
<style scoped>
.third-party { margin: -2px 0 16px; }
.key-row { display: flex; gap: 8px; align-items: center; }
.key-row .field { flex: 1; min-width: 0; height: 42px; }
.key-row .primary { white-space: nowrap; height: 42px; padding: 0 18px; }
.third-party-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.third-party-row .key-state { font-size: 13px; color: var(--secondary); }
.third-party-row .outline { white-space: nowrap; }
.third-party .helper { margin: 8px 0 0; }
.third-party .error { margin: 8px 0 0; }
.accent-picker div { display: flex; align-items: center; gap: 11px; padding-right: 4px; }
.accent-picker button {
  width: 26px; height: 26px; border-radius: 50%;
  background: var(--accent-light); color: var(--canvas);
}
:global(html[data-theme="dark"] .accent-picker button) { background: var(--accent-dark); }
.accent-picker button[data-accent=blue] { color: #102d40; }
.custom-accent { display: flex; gap: 10px; align-items: center; justify-content: flex-end; margin: -6px 0 20px; }
.custom-accent button { font-size: 13px; color: var(--secondary); }
.custom-accent button[aria-pressed=true] { color: var(--accent-text); }
.custom-accent input { height: 32px; border: 1px solid var(--border); border-radius: 7px; }
.custom-accent input[type=color] { width: 40px; padding: 2px; cursor: pointer; }
.custom-accent input[type=color]::-webkit-color-swatch-wrapper { padding: 1px; }
.custom-accent input[type=color]::-webkit-color-swatch { border: none; border-radius: 4px; }
.custom-accent .hex { width: 98px; padding: 0 10px; font: 14px Consolas, monospace; }
.custom-accent input:focus-visible { border-color: var(--accent-text); }
.custom-accent input[aria-invalid=true] { border-color: var(--danger); }
.accent-picker button[aria-pressed=true] { outline: 2px solid var(--accent); outline-offset: 2px; }
.accent-picker button:focus-visible { box-shadow: 0 0 0 5px var(--border-hover); }
.accent-picker, .appearance { display: flex; align-items: center; justify-content: space-between; margin: 4px 0 20px; }
.appearance div { padding: 3px; background: var(--muted-bg); border-radius: 9px; }
.appearance button { border-radius: 7px; padding: 7px 12px; font-size: 13px; color: var(--secondary); }
.appearance button[aria-pressed=true] { color: var(--ink); background: var(--canvas); box-shadow: 0 1px 3px #0002; }
</style>
