<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, triggerRef, watch } from 'vue'
import { Terminal, RotateCcw, CornerDownLeft, BookOpen, X, GitBranch } from 'lucide-vue-next'
import { commandGroups, execute, status, type repository } from '../gitLab'
import { startLab, tasks, type GitTask } from '../gitTasks'

const props = defineProps<{ task: GitTask; feedback: boolean; assisted?: boolean }>()
const emit = defineEmits<{ complete: [repo: ReturnType<typeof repository>]; hint: [] }>()
const lab = tasks[props.task]
const repo = shallowRef(startLab(props.task))
const state = computed(() => status(repo.value))
const ready = computed(() => lab.done(repo.value))
const input = ref<HTMLInputElement>()
const pane = ref<HTMLElement>()
const line = ref('')
const composing = ref(false)
const prefix = ref('')
const scrollLeft = ref(0)
const hasSelection = ref(false)
function focusTerminal(event: MouseEvent) {
  if (props.feedback || (event.target as Element).closest('input, button')) return
  // Keep a drag selection in the transcript available for copying.
  const selection = window.getSelection()
  if (selection && !selection.isCollapsed && (event.currentTarget as Element).contains(selection.anchorNode)) return
  input.value?.focus({ preventScroll: true })
}
function syncCaret() {
  const el = input.value
  if (!el) return
  hasSelection.value = el.selectionStart !== el.selectionEnd
  prefix.value = el.value.slice(0, el.selectionStart ?? el.value.length)
  scrollLeft.value = el.scrollLeft
}
// Programmatic edits (history, reset, submit) don't fire native input events.
watch(line, syncCaret, { flush: 'post' })
function onKey(event: KeyboardEvent) {
  if (event.isComposing || composing.value || event.keyCode === 229) return
  if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
    event.preventDefault()
    recall(event.key === 'ArrowUp' ? -1 : 1)
  }
}
const output = ref<{ command: string; result: string }[]>([])
const showingHelp = ref(false)
const group = ref(0)
const history: string[] = []
let position = 0
function recall(direction: number) {
  position = Math.max(0, Math.min(history.length, position + direction))
  line.value = history[position] ?? ''
}
function toggleHelp() {
  showingHelp.value = !showingHelp.value
  input.value?.focus()
}
async function run() {
  const command = line.value.trim()
  if (!command || props.feedback || composing.value) return
  history.push(command)
  if (history.length > 100) history.shift()
  position = history.length
  showingHelp.value = command === 'help'
  if (command === 'clear') output.value = []
  else if (!showingHelp.value) {
    const result = execute(repo.value, command)
    triggerRef(repo)
    output.value = [...output.value.slice(-39), { command, result }]
  }
  line.value = ''
  await nextTick()
  if (!showingHelp.value && pane.value) pane.value.scrollTop = pane.value.scrollHeight
  input.value?.focus()
}
function reset() {
  repo.value = startLab(props.task)
  history.length = 0
  position = 0
  showingHelp.value = false
  output.value = []
  line.value = ''
  input.value?.focus()
}
</script>
<template>
  <section class="git-lab">
    <h2 class="prompt">{{ lab.prompt }}</h2>
    <div v-if="!feedback || output.length" class="console" :class="{ editable: !feedback }" @click="focusTerminal" @keydown.esc.stop="showingHelp = false">
      <header>
        <Terminal :size="16" /><strong>/practice</strong>
        <span class="branch" :class="{ active: repo.initialized }"><GitBranch v-if="repo.initialized" :size="13" />{{ repo.initialized ? repo.branch : '未初始化' }}</span>
        <template v-if="!feedback">
          <button type="button" :aria-expanded="showingHelp" @click="toggleHelp">
            <X v-if="showingHelp" :size="14" /><BookOpen v-else :size="14" />{{ showingHelp ? '收起' : '命令速查' }}
          </button>
          <button type="button" @click="reset"><RotateCcw :size="13" />重置</button>
        </template>
      </header>
      <div v-show="!showingHelp || feedback" class="screen" ref="pane" role="log" aria-label="模拟终端输出">
        <div v-if="!output.length" class="welcome">输入 <b>help</b> 查看命令　 ↑ ↓ 调取历史</div>
        <div v-for="(entry, i) in output" :key="i" class="entry">
          <div class="command"><b>$</b><span>{{ entry.command }}</span></div>
          <div v-if="entry.result" class="result">{{ entry.result }}</div>
        </div>
      </div>
      <section v-if="showingHelp && !feedback" class="reference" aria-label="命令速查">
        <nav aria-label="命令分类">
          <button v-for="(item, i) in commandGroups" :key="item.title" type="button" :aria-pressed="group === i" @click="group = i; input?.focus()">{{ item.title }}</button>
        </nav>
        <dl :key="group">
          <div v-for="[syntax, note] in commandGroups[group].rows" :key="syntax" class="row-help">
            <dt>{{ syntax }}</dt><dd>{{ note }}</dd>
          </div>
        </dl>
        <div class="legend">[ ] 表示可选参数，输入时不用加括号</div>
      </section>
      <form v-if="!feedback" @submit.prevent="run">
        <b>$</b>
        <div class="command-input" :class="{ composing }">
          <input v-model="line" ref="input" autocomplete="off" autocapitalize="off" :spellcheck="false" maxlength="300"
            placeholder="输入命令，按 Enter 运行" aria-label="输入模拟命令" dir="ltr"
            @keydown="onKey" @focus="syncCaret" @selectionchange="syncCaret" @scroll="syncCaret"
            @compositionstart="composing = true" @compositionend="composing = false; syncCaret()" />
          <!-- Mirror the actual text width, including spaces and wide characters. -->
          <span v-if="!composing && !hasSelection" class="caret" aria-hidden="true"
            :key="prefix" :style="{ marginLeft: -scrollLeft + 'px' }">{{ prefix }}</span>
        </div>
        <button type="submit" aria-label="运行命令" :disabled="!line.trim()"><CornerDownLeft :size="16" /></button>
      </form>
      <footer v-if="repo.initialized">
        <span>未跟踪 {{ state.untracked.length }}</span><span>已修改 {{ state.modified.length }}</span>
        <span>已暂存 {{ state.staged.length }}</span><span>提交 {{ repo.branches.get(repo.branch)?.length }}</span>
      </footer>
    </div>
    <template v-if="!feedback">
      <div class="controls">
        <button v-if="!assisted && !ready" class="mini" @click="emit('hint')">查看参考命令</button>
        <button class="primary" :disabled="!ready" @click="emit('complete', repo)">{{ ready ? '提交练习' : '等待完成任务' }}</button>
      </div>
      <pre v-if="assisted">{{ lab.hint }}</pre>
      <small>模拟环境，不影响本地文件。{{ assisted ? '已查看参考，完成后会安排再练。' : '查看参考后会安排再练。' }}</small>
    </template>
  </section>
</template>
<style scoped>
.git-lab { margin: 18px 0; container-type: inline-size; }
.console {
  --mono: Consolas, 'Cascadia Mono', monospace;
  --edge: #2e3947;
  margin: 18px 0 14px;
  overflow: hidden;
  border-radius: 12px;
  background: #151b23;
  color: #e2e8f0;
  font-size: 13px;
  line-height: 1.5;
}
header, footer, form, nav, .controls, .command, .branch { display: flex; align-items: center; gap: 10px; }
header, footer { background: #202934; padding: 8px 14px; color: #bdc9d7; }
header strong { color: #f1f5f9; font: 14px var(--mono); }
.branch { gap: 4px; min-width: 0; margin-right: auto; font-size: 12px; overflow-wrap: anywhere; }
.branch.active, b { color: #84dfbc; }
.console button { padding: 5px 7px; gap: 5px; border-radius: 6px; color: inherit; font-size: 12px; white-space: nowrap; }
.console button:hover:not(:disabled), nav button[aria-pressed=true] { background: #344354; color: #fff; }
.screen, dl { overflow-y: auto; scrollbar-color: #455467 transparent; }
.screen { padding: 16px 18px; min-height: 140px; max-height: clamp(190px, 34vh, 330px); font: 14px/1.6 var(--mono); }
.welcome, .legend { color: #a6b5c8; font: 12px/1.6 'Segoe UI', sans-serif; }
.entry + .entry { margin-top: 12px; }
.command { align-items: baseline; white-space: pre-wrap; color: #f6f8fa; }
.result, pre, .command span { white-space: pre-wrap; overflow-wrap: anywhere; }
.result { color: #becbda; margin: 3px 0 0 18px; }
nav { gap: 4px; padding: 10px 12px 6px; flex-wrap: wrap; color: #acbbcf; }
dl { margin: 0; padding: 0 18px; max-height: clamp(165px, 30vh, 285px); }
.row-help { display: grid; grid-template-columns: 52% 1fr; gap: 12px; padding: 9px 0; align-items: baseline; }
.row-help + .row-help { border-top: 1px solid #ffffff0d; }
dt { font: 14px/1.5 var(--mono); color: #93e5c6; }
dd { margin: 0; color: #d1dae5; }
.legend { padding: 7px 18px 12px; }
form { padding: 8px 18px; border-top: 1px solid var(--edge); background: #19212b; font: 14px var(--mono); }
.console.editable { cursor: text; }
.console:has(input:focus) { box-shadow: 0 0 0 2px #68c8a688; }
.command-input { position: relative; flex: 1; min-width: 0; overflow: hidden; font-variant-ligatures: none; }
.command-input input { display: block; width: calc(100% - 1ch); background: transparent; border: 0; padding: 5px 0; color: #fff; outline: none; font: inherit; }
.command-input input::placeholder { color: #91a1b5; font-size: 13px; }
.command-input input:focus::placeholder { color: transparent; }
.command-input:not(.composing) input { caret-color: transparent; }
.caret { display: none; pointer-events: none; user-select: none; position: absolute; left: 0; top: 50%; transform: translateY(-50%); white-space: pre; color: transparent; }
input:focus + .caret { display: block; }
.caret::after { content: ''; position: absolute; left: 100%; top: 50%; transform: translateY(-50%); width: 1ch; height: 1.2em; background: #84dfbc; opacity: .8; }
@media (prefers-reduced-motion: no-preference) {
  .caret::after { animation: blink 1.1s steps(1, end) infinite; }
}
@keyframes blink { 55% { opacity: 0; } }
@media (forced-colors: active) {
  .command-input:not(.composing) input { caret-color: auto; }
  input:focus + .caret { display: none; }
}
footer { gap: 18px; font-size: 12px; flex-wrap: wrap; }
.controls { flex-wrap: wrap; }
.controls .primary { margin-left: auto; }
small { display: block; margin-top: 8px; color: var(--secondary); }
pre { padding: 12px; border-radius: 8px; background: var(--soft); }
@container (max-width: 470px) {
  .row-help { grid-template-columns: 1fr; gap: 2px; }
  dd { font-size: 12px; }
  header, footer, nav { gap: 4px; padding-inline: 9px; flex-wrap: wrap; }
  .console button { padding-inline: 5px; }
  footer { justify-content: space-between; }
}
</style>
