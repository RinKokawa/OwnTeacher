<script setup lang="ts">
import { ref, nextTick, onUnmounted } from 'vue'
import { invoke } from '@tauri-apps/api/core'
import { ArrowLeft, ArrowUp, Highlighter, Underline, Undo2, PanelRight, MessageSquare, NotebookPen, Quote } from 'lucide-vue-next'
import type { ReaderState } from '../reader'
import { markdown } from '../render'

const props = defineProps<{ reader: string }>()
const bus = new BroadcastChannel('reader-' + props.reader)
const state = ref<ReaderState>()
const closed = ref(false), notes = ref(false), share = ref(true)
const question = ref(''), note = ref(''), notice = ref(''), saving = ref('')
const log = ref<HTMLElement>()
let version = 0
let timer: ReturnType<typeof setTimeout>
function toast(message: string) {
  notice.value = message
  clearTimeout(timer)
  timer = setTimeout(() => { notice.value = '' }, 3500)
}
function scroll() {
  void nextTick(() => { if (log.value) log.value.scrollTop = log.value.scrollHeight })
}
bus.onmessage = ({ data }) => {
  if ('saved' in data) {
    if (data.version === version) saving.value = data.saved ? '已保存' : '保存失败'
    return
  }
  if (saving.value !== '保存中') note.value = data.note
  if (state.value?.messages.length !== data.messages.length) scroll()
  state.value = data
}
bus.postMessage({ type: 'ready' })
onUnmounted(() => { clearTimeout(timer); bus.close() })
async function toggle() {
  try {
    await invoke('reader_layout', { collapsed: !closed.value })
    closed.value = !closed.value
    scroll()
  } catch (e) { toast(String(e)) }
}
function save() {
  saving.value = '保存中'
  bus.postMessage({ type: 'note', text: note.value, version: ++version })
}
const read = (action: string) => invoke<string>('reader_action', { action })
async function tool(action: string) {
  try {
    const result = await read(action)
    if (action === 'selection') {
      if (!result) return toast('请先选中要摘录的文字')
      notes.value = true
      note.value = (note.value.trimEnd() + '\n\n> ' + result.replaceAll('\n', '\n> ')).trimStart() + '\n'
      save()
    } else if (result) toast(result)
  } catch (e) { toast(String(e)) }
}
const sending = ref(false)
async function ask() {
  const text = question.value.trim()
  if (!text || !state.value?.connected || state.value.busy || sending.value) return
  sending.value = true
  try {
    const page = share.value ? await read('context') : ''
    if (share.value && !page) return toast('暂未读取到正文，可取消勾选后仅发送问题')
    bus.postMessage({ type: 'ask', text, page })
    question.value = ''
  } catch (e) { toast(String(e)) }
  finally { sending.value = false }
}
</script>

<template>
  <section class="reader-tools" :class="{ narrow: closed }">
    <header>
      <button title="返回上一页" @click="tool('back')"><ArrowLeft /></button>
      <button title="高亮选中文字" @click="tool('highlight')"><Highlighter /></button>
      <button title="给选中文字加下划线" @click="tool('underline')"><Underline /></button>
      <button title="撤销上一个标记" @click="tool('undo')"><Undo2 /></button>
      <button title="摘录到课程笔记" :disabled="!state" @click="tool('selection')"><Quote /></button>
      <button :title="closed ? '展开侧栏' : '收起侧栏'" @click="toggle"><PanelRight /></button>
    </header>
    <template v-if="!closed && state">
      <nav>
        <button :class="{ active: !notes }" @click="notes = false; scroll()"><MessageSquare />助教</button>
        <button :class="{ active: notes }" @click="notes = true"><NotebookPen />笔记</button>
        <small>{{ notes ? saving || '课程笔记' : state.agent }}</small>
      </nav>
      <p class="hint" role="status">{{ notice || state.error || '选中文字后，可用上方工具标记或摘录。' }}</p>
      <textarea v-if="notes" v-model="note" class="paper" placeholder="写下想法，自动保存到课程笔记…" @input="save" />
      <template v-else>
        <div ref="log" class="thread">
          <div v-if="!state.messages.length" class="intro">
            <img width="88" src="/reading.svg" alt="" />
            <h3>一起读懂这一页</h3>
            <p>{{ state.title }}</p>
            <button @click="question = '请结合本节目标，解释这段内容并举一个例子。'">举例讲解</button>
            <button @click="question = '这页有哪些值得记住的要点？'">提炼要点</button>
          </div>
          <template v-for="(m,i) in state.messages" :key="i">
            <p v-if="m.role === 'user'" class="bubble">{{ m.text }}</p>
            <div v-else class="prose" v-html="markdown(m.text)" />
          </template>
          <small v-if="state.busy">助教正在思考…</small>
        </div>
        <footer>
          <textarea v-model="question" :placeholder="state.connected ? '向助教提问…' : '请先在主窗口连接助教'" @keydown.enter.exact="e => { if (!e.isComposing) { e.preventDefault(); ask() } }" />
          <label><input v-model="share" type="checkbox" />附上选中文字或正文摘录</label>
          <button title="发送" :disabled="!question.trim() || !state.connected || state.busy || sending" @click="ask"><ArrowUp /></button>
        </footer>
      </template>
    </template>
    <p v-else-if="!closed" class="hint">正在连接课堂…</p>
  </section>
</template>

<style scoped>
.reader-tools { position:fixed; inset:0; background:white; border-left:1px solid var(--rule); display:flex; flex-direction:column; }
header, nav, footer { display:flex; align-items:center; gap:5px; }
header { border-bottom:1px solid var(--rule); padding:10px 12px; }
header button:last-child, nav small { margin-left:auto; }
.narrow header { flex-direction:column-reverse; padding:10px 0; border:0; }
.narrow header button:last-child { margin:0 0 10px; }
button { min-width:32px; min-height:32px; border-radius:7px; }
button:hover, .active, .bubble { background:#f1f2ef; }
button svg { width:16px; height:16px; }
nav { padding:14px 15px 6px; }
nav button, .intro button { padding:0 10px; }
small, .hint, label, .intro p { color:#747770; font-size:12px; line-height:1.6; }
small { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.hint { padding:6px 16px 12px; border-bottom:1px solid var(--rule); overflow-wrap:anywhere; }
.paper, .thread { flex:1; min-height:0; overflow:auto; padding:16px; line-height:1.8; overflow-wrap:anywhere; }
.intro { text-align:center; margin:22% auto 0; }
.intro p { margin:7px 0 18px; }
.intro button { margin:3px; border:1px solid var(--rule); }
.bubble { padding:8px 12px; width:fit-content; max-width:90%; margin:15px 0 15px auto; border-radius:12px; white-space:pre-wrap; }
footer { flex-wrap:wrap; margin:12px; border:1px solid #dbddd6; padding:10px; border-radius:16px; }
footer textarea { width:100%; height:72px; }
footer button { margin-left:auto; border-radius:50%; background:var(--ink); color:white; }
label { display:flex; align-items:center; gap:4px; }
input { accent-color:var(--ink); }
</style>
