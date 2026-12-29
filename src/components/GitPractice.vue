<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, triggerRef, watch } from 'vue'
import { RotateCcw, BookOpen, X } from 'lucide-vue-next'
import { commandGroups, execute, type repository } from '../gitLab'
import { practiceFeedback, startLab, tasks, type GitTask } from '../gitTasks'

const props = defineProps<{ task: GitTask; feedback: boolean; assisted?: boolean }>()
const emit = defineEmits<{ complete: [repo: ReturnType<typeof repository>]; hint: [] }>()
const lab = tasks[props.task]
const repo = shallowRef(startLab(props.task))
const ready = computed(() => lab.done(repo.value))
const branch = computed(() => {
  if (!repo.value.initialized) return ''
  const name = repo.value.branch
  return name.length > 14 ? name.slice(0, 11) + '...' : name
})
const indent = computed(() => `/practice${branch.value ? ` (${branch.value})` : ''} $ `.length + 'ch')
const input = ref<HTMLTextAreaElement>()
const pane = ref<HTMLElement>()
const line = ref('')
const checked = ref(false)
const message = computed(() => checked.value ? practiceFeedback(props.task, repo.value) : '')
function submitPractice() {
  if (props.feedback || composing.value) return
  if (ready.value) {
    emit('complete', repo.value)
    return
  }
  checked.value = true
  showingHelp.value = false
  input.value?.focus({ preventScroll: true })
}
const composing = ref(false)
const cursor = ref(0)
const hasSelection = ref(false)
function scrollToPrompt() {
  if (pane.value) pane.value.scrollTop = pane.value.scrollHeight
}
function focusTerminal(event: MouseEvent) {
  if (props.feedback || (event.target as Element).closest('textarea, button')) return
  // Let a drag selection in the transcript survive the click for copying.
  const selection = window.getSelection()
  if (selection && !selection.isCollapsed && (event.currentTarget as Element).contains(selection.anchorNode)) return
  input.value?.focus({ preventScroll: true })
  scrollToPrompt()
}
function syncCaret() {
  const el = input.value
  if (!el) return
  hasSelection.value = el.selectionStart !== el.selectionEnd
  cursor.value = el.selectionStart
}
watch(line, async () => {
  syncCaret()
  await nextTick()
  scrollToPrompt()
}, { flush: 'post' })
function onKey(event: KeyboardEvent) {
  if (event.isComposing || composing.value || event.keyCode === 229) return
  if (event.key === 'Enter') {
    event.preventDefault()
    void run()
  } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
    event.preventDefault()
    recall(event.key === 'ArrowUp' ? -1 : 1)
  } else if (event.ctrlKey && event.key === 'l') {
    event.preventDefault()
    output.value = []
  } else if (event.ctrlKey && event.key === 'c' && !hasSelection.value && !window.getSelection()?.toString()) {
    event.preventDefault()
    append(line.value + '^C', '')
    line.value = ''
    position = history.length
    void nextTick(scrollToPrompt)
  }
}
const output = ref<{ command: string; result: string; branch: string }[]>([])
function append(command: string, result: string, at = branch.value) {
  output.value = [...output.value.slice(-99), { command, result, branch: at }]
}
const showingHelp = ref(false)
const group = ref(0)
const history: string[] = []
let position = 0
let draft = ''
function recall(direction: number) {
  if (position === history.length) draft = line.value
  position = Math.max(0, Math.min(history.length, position + direction))
  line.value = history[position] ?? draft
}
function toggleHelp() {
  showingHelp.value = !showingHelp.value
  input.value?.focus()
}
async function run() {
  const command = line.value.trim()
  if (props.feedback || composing.value) return
  if (command) {
    history.push(command)
    if (history.length > 100) history.shift()
  }
  position = history.length
  draft = ''
  showingHelp.value = command === 'help'
  if (command === 'clear') output.value = []
  else {
    // Snapshot the prompt before init/switch changes it.
    const at = branch.value
    const result = !command || showingHelp.value ? '' : execute(repo.value, command)
    triggerRef(repo)
    append(command, result.replace(/\n$/, ''), at)
  }
  line.value = ''
  await nextTick()
  scrollToPrompt()
}
function reset() {
  repo.value = startLab(props.task)
  checked.value = false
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
    <div v-if="!feedback || output.length" class="console" @keydown.esc.stop="showingHelp = false">
      <div class="screen" :class="{ editable: !feedback }" ref="pane" @click="focusTerminal">
        <div role="log" aria-label="模拟终端输出">
          <div v-for="(entry, i) in output" :key="i">
            <div class="command"><span class="shell-prompt">/practice<span v-if="entry.branch"> ({{ entry.branch }})</span> $</span> {{ entry.command }}</div>
            <div v-if="entry.result" class="result">{{ entry.result }}</div>
          </div>
        </div>
        <div v-if="!feedback" class="live">
          <span class="shell-prompt" aria-hidden="true">/practice<span v-if="branch"> ({{ branch }})</span> $</span>
          <div class="editor" :style="{ '--indent': indent }" :class="{ composing }">
            <textarea v-model="line" ref="input" rows="1" autocomplete="off" autocapitalize="off" :spellcheck="false"
              maxlength="300" aria-label="输入模拟命令，按 Enter 运行" dir="ltr" enterkeyhint="send"
              @keydown="onKey" @focus="syncCaret" @selectionchange="syncCaret"
              @compositionstart="composing = true" @compositionend="composing = false; syncCaret()" />
            <!-- Same wrapping as the native editor; keep selection and IME handling native. -->
            <div class="mirror" aria-hidden="true">{{ line.slice(0, cursor) }}<span v-if="!composing && !hasSelection" :key="cursor" class="caret"></span>{{ line.slice(cursor) }}&#8203;</div>
          </div>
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
    </div>
    <template v-if="!feedback">
      <div class="controls">
        <button class="mini" type="button" :aria-expanded="showingHelp" @click="toggleHelp">
          <X v-if="showingHelp" :size="14" /><BookOpen v-else :size="14" />{{ showingHelp ? '收起速查' : '命令速查' }}
        </button>
        <button class="mini" type="button" @click="reset"><RotateCcw :size="13" />重置</button>
        <button v-if="!assisted && !ready" class="mini" @click="emit('hint')">查看参考命令</button>
        <button type="button" class="primary" @click="submitPractice">提交练习</button>
      </div>
      <div role="status" aria-live="polite">
        <p v-if="message" class="check-note">尚未完成 · {{ message }}</p>
        <p v-else-if="ready" class="check-note">任务已完成，可以提交练习。</p>
      </div>
      <pre v-if="assisted">{{ lab.hint }}</pre>
      <small>模拟终端 · Enter 运行，↑ ↓ 调取历史。{{ assisted ? '已查看参考，完成后会安排再练。' : '查看参考后会安排再练。' }}</small>
    </template>
  </section>
</template>
<style scoped>
.git-lab { margin: 18px 0; container-type: inline-size; }
.console {
  --mono: Consolas, 'Cascadia Mono', monospace;
  margin: 18px 0 10px;
  overflow: hidden;
  border-radius: 9px;
  background: #10151c;
  color: #e2e8f0;
  font-size: 13px;
  line-height: 1.5;
}
.screen, dl { overflow-y: auto; scrollbar-color: #455467 transparent; }
.screen {
  padding: 15px 17px;
  height: clamp(230px, 37vh, 400px);
  font: 14px/22px var(--mono);
  font-variant-ligatures: none;
  overflow-wrap: anywhere;
}
.screen.editable { cursor: text; }
.screen:not(.editable) { height: auto; max-height: 37vh; }
.shell-prompt { color: #80c6ff; }
.shell-prompt span { color: #93dea9; }
.command, .result, pre { white-space: pre-wrap; }
.result { color: #c6cfdb; }
.live { position: relative; }
.live .shell-prompt { position: absolute; pointer-events: none; }
.editor { position: relative; margin-right: 1ch; }
.editor textarea, .mirror {
  width: 100%;
  padding: 0;
  margin: 0;
  font: inherit;
  font-variant-ligatures: none;
  text-indent: var(--indent);
  word-break: break-all;
  white-space: break-spaces;
}
.editor textarea { position: absolute; inset: 0; height: 100%; overflow: hidden; color: inherit; }
.editor:not(.composing) textarea { caret-color: transparent; }
.mirror { min-height: 22px; pointer-events: none; user-select: none; color: transparent; }
.caret { position: relative; }
.caret::after { content: ''; position: absolute; left: 0; top: 0; width: 1ch; height: 1.2em; border: 1px solid #93dea9; }
textarea:focus + .mirror .caret::after { background: #93dea9; opacity: .78; }
@media (prefers-reduced-motion: no-preference) {
  textarea:focus + .mirror .caret::after { animation: blink 1.1s steps(1, end) infinite; }
}
@keyframes blink { 55% { opacity: 0; } }
@media (forced-colors: active) {
  .editor:not(.composing) textarea { caret-color: auto; }
  .caret { display: none; }
}
nav, .controls { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; }
.reference { border-top: 1px solid #2e3947; }
nav { gap: 4px; padding: 10px 12px 6px; color: #acbbcf; }
nav button { padding: 5px 7px; border-radius: 6px; color: inherit; font-size: 12px; }
nav button:hover, nav button[aria-pressed=true] { background: #344354; color: #fff; }
dl { margin: 0; padding: 0 18px; max-height: clamp(165px, 30vh, 285px); }
.row-help { display: grid; grid-template-columns: 52% 1fr; gap: 12px; padding: 9px 0; align-items: baseline; }
.row-help + .row-help { border-top: 1px solid #ffffff0d; }
dt { font: 14px/1.5 var(--mono); color: #93e5c6; }
dd { margin: 0; color: #d1dae5; }
.legend { padding: 7px 18px 12px; font-size: 12px; color: #a6b5c8; }
.controls { min-height: 40px; }
.controls .primary { margin-left: auto; }
.check-note { margin: 8px 0; padding: 9px 12px; background: var(--highlight); color: var(--accent-text); border-radius: 8px; font-size: 14px; line-height: 1.6; }
small { display: block; margin-top: 6px; color: var(--secondary); }
pre { padding: 12px; border-radius: 8px; background: var(--soft); }
@container (max-width: 470px) {
  .row-help { grid-template-columns: 1fr; gap: 2px; }
  dd { font-size: 12px; }
  nav { padding-inline: 9px; }
  nav button { padding-inline: 5px; }
}
</style>
