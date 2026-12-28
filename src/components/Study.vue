<script setup lang="ts">
import { computed, ref, reactive, nextTick, watch, onMounted, onUnmounted } from 'vue'
import {
  Plus,
  LayoutDashboard,
  ArrowRight,
  ArrowUp,
  ChevronRight,
  CheckCircle2,
  Circle,
  NotebookPen,
  Search,
  Star,
  BookOpen,
  Settings2,
  LoaderCircle,
  Square,
  Copy,
  FileCode2,
  X,
  Play,
  PenLine,
  FlaskConical,
  MessageSquare,
  ArrowUpRight,
  RotateCcw,
  ChevronsUpDown,
  Ellipsis,
  Trash2,
} from 'lucide-vue-next'
import QuickDrill from './QuickDrill.vue'
import { engineNames, type Lesson, type Message } from '../model'
import type { Workspace } from '../workspace'
import { cancel } from '../api'
import { markdown, sandboxPage } from '../render'
import Learning from './Learning.vue'
import Dashboard from './Dashboard.vue'
import ProviderIcon from './ProviderIcon.vue'
const props = defineProps<{ w: Workspace; left: boolean; right: boolean }>()
const w = props.w
const side = defineModel<'chat' | 'notes'>('side', { required: true })
defineEmits<{ coach: []; show: [name: string, item?: Lesson, source?: MouseEvent] }>()
const c = computed(() => w.course!)
// Disclosure is local to the sidebar. Selecting a lesson would also end a due review.
const expanded = reactive(new Set<string>(w.overview ? [] : [w.currentId]))
watch([() => w.currentId, () => w.overview], ([id, home]) => {
  if (!home) expanded.add(id)
})
function toggleCourse(id: string) {
  if (expanded.has(id)) expanded.delete(id)
  else expanded.add(id)
}
function openCourse(item: Lesson) {
  if (!w.overview && item.id === w.currentId) toggleCourse(item.id)
  else w.select(item)
}
const u = computed(() => w.unit!)
const practicing = computed(() => !!w.review || u.value.learning?.phase === 'quiz' || u.value.learning?.phase === 'feedback')
const pending = computed(() => w.pending[c.value.id])
const failure = computed(() => w.failures[w.unitKey])
const messages = computed(() => c.value.messages.filter((m) => m.unit === w.chapter))
function answerDrill(message: Message, value?: number | string) {
  if (!message.drill) return
  message.drill.answer = value
  void w.commit(c.value)
}
const last = computed(() => messages.value.at(-1))
const files = computed(() => messages.value.filter((m) => m.html))
const drafts = reactive<Record<string, string>>({})
const modes = reactive<Record<string, boolean>>({})
const editing = ref(true)
const viewer = ref<HTMLDivElement>(),
  discussion = ref<HTMLDivElement>()
const popup = ref<'import' | 'view' | ''>(''),
  source = ref(''),
  running = ref(false),
  reload = ref(0)
function close() {
  popup.value = ''
  running.value = false
}
function view(text: string) {
  source.value = text
  running.value = false
  popup.value = 'view'
}
function add() {
  if (!source.value.trim()) return
  w.importLab(source.value)
  view(source.value)
}
function beginImport() {
  source.value = ''
  popup.value = 'import'
}
function escape(e: KeyboardEvent) {
  if (e.key === 'Escape') close()
}
onMounted(() => window.addEventListener('keydown', escape))
onUnmounted(() => window.removeEventListener('keydown', escape))
function labQuestion() {
  modes[w.unitKey] = true
  drafts[w.unitKey] = '为本节设计一个可调参数、带动画的互动实验。'
}
function send() {
  const key = w.unitKey
  const q = drafts[key]?.trim()
  if (!q || !w.connected || pending.value) return
  drafts[key] = ''
  void w.run(modes[key] ? 'lab' : 'chat', q)
  modes[key] = false
}
function keydown(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault()
    send()
  }
}
async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    w.toast('已复制')
  } catch {
    w.toast('请手动复制')
  }
}
function scrollEnd() {
  nextTick(() => {
    if (discussion.value) discussion.value.scrollTop = discussion.value.scrollHeight
  })
}
watch(
  () => w.unitKey,
  () => {
    close()
    viewer.value?.scrollTo(0, 0)
    editing.value = true
    scrollEnd()
  },
)
const chatPending = computed(() => w.generating[c.value.id] ? undefined : pending.value)
watch([() => messages.value.length, chatPending, side, () => props.right], scrollEnd, {
  immediate: true,
})
function goto(index: number) {
  w.select(c.value, index)
}
function write(e: Event) {
  void w.editNote((e.target as HTMLTextAreaElement).value)
}
</script>
<template>
  <div class="workspace">
    <aside v-if="left" class="sidebar">
      <nav>
        <button :aria-current="w.overview ? 'page' : undefined" @click="w.showOverview">
          <LayoutDashboard />学习概览
        </button>
        <button @click="w.newCourse"><PenLine />新建课程<kbd>Ctrl N</kbd></button>
        <button @click="$emit('show', 'search')"><Search />搜索<kbd>Ctrl K</kbd></button>
        <button @click="$emit('show', 'notes')"><NotebookPen />我的笔记</button>
        <button @click="$emit('show', 'stars')"><Star />我的收藏</button>
      </nav>
      <div class="library">
        <p>我的课程</p>
        <div v-for="item in w.sorted" :key="item.id">
          <div
            class="course-row"
            :class="{ active: !w.overview && item.id === w.currentId }"
            @contextmenu.prevent="$emit('show', 'actions', item, $event)"
          >
            <button
              class="course-title"
              :title="item.title"
              :aria-expanded="
                !w.overview && item.id === w.currentId ? expanded.has(item.id) : undefined
              "
              @click="openCourse(item)"
            >
              <LoaderCircle v-if="w.pending[item.id]" class="spin" /><BookOpen v-else />
              <span>{{ item.title }}</span>
            </button>
            <button
              class="course-more"
              title="课程操作"
              :aria-label="'课程操作 · ' + item.title"
              aria-haspopup="menu"
              @click="$emit('show', 'actions', item, $event)"
            >
              <Ellipsis />
            </button>
            <button
              class="course-toggle"
              :aria-label="(expanded.has(item.id) ? '收起章节 · ' : '展开章节 · ') + item.title"
              :aria-expanded="expanded.has(item.id)"
              :aria-controls="'chapters-' + item.id"
              @click="toggleCourse(item.id)"
            >
              <ChevronRight />
            </button>
          </div>
          <div class="chapters" :id="'chapters-' + item.id" v-show="expanded.has(item.id)">
            <button
              v-for="(chapter, i) in item.units"
              :key="i"
              :class="{ current: !w.overview && item.id === w.currentId && i === w.chapter }"
              @click="w.select(item, i)"
              :title="chapter.title"
            >
              <CheckCircle2 v-if="item.progress.includes(i)" /><Circle v-else /><span>{{
                chapter.title
              }}</span>
              <small v-if="chapter.learning && !item.progress.includes(i)">
                {{ chapter.learning.cards.filter(card => card.memory).length }}/{{ chapter.learning.cards.length }}
              </small>
            </button>
          </div>
        </div>
      </div>
      <button @click="$emit('show', 'trash')">
        <Trash2 />回收站<kbd v-if="w.trash.length">{{ w.trash.length }}</kbd>
      </button>
      <button class="settings" @click="$emit('show', 'settings')"><Settings2 />设置</button>
    </aside>
    <Dashboard v-if="w.overview" :w="w" @search="$emit('show', 'search')" />
    <main v-show="!w.overview" class="viewer" ref="viewer">
      <article>
        <Learning :w="w" @coach="modes[w.unitKey] = false; $emit('coach')" @settings="$emit('show', 'settings')" @top="viewer?.scrollTo(0, 0)" />
        <div v-if="!practicing && files.length" class="experiments">
          <h3>交互实验</h3>
          <button class="outline" v-for="(m, i) in files" :key="i" @click="view(m.html!)">
            <FlaskConical :size="16" />实验 {{ i + 1 }}<ArrowUpRight :size="14" />
          </button>
        </div>
        <div v-if="!practicing" class="article-tools">
          <button
            v-if="u.body"
            @click="w.collect('## ' + u.title + '\n\n' + u.body)"
          >
            <NotebookPen :size="15" />整节保存到笔记
          </button>
          <button :disabled="!!pending" @click="beginImport">
            <FileCode2 :size="15" />导入 HTML
          </button>
        </div>
        <footer v-if="!practicing" class="article-footer">
          <button class="outline" v-if="w.chapter > 0" @click="goto(w.chapter - 1)">上一节</button>
          <span />
          <button
            v-if="
              !w.review &&
              !u.learning &&
              c.progress.includes(w.chapter) &&
              w.chapter < c.units.length - 1
            "
            class="outline"
            @click="goto(w.chapter + 1)"
          >
            下一节<ArrowRight :size="15" />
          </button>
          <span v-else class="muted">已学完 {{ c.progress.length }} / {{ c.units.length }} 节</span>
        </footer>
      </article>
    </main>
    <aside v-if="right" v-show="!w.overview" class="assistant">
      <div class="tabs">
        <button @click="side = 'chat'" :class="{ on: side === 'chat' }">
          <MessageSquare :size="15" />助教
        </button>
        <button @click="side = 'notes'" :class="{ on: side === 'notes' }">
          <NotebookPen :size="15" />笔记
        </button>
      </div>
      <template v-if="side === 'chat'">
        <div class="discussion" ref="discussion">
          <div class="chat-empty" v-if="!messages.length">
            <img src="/reading.svg" width="120" alt="" />
            <h3>关于这一节</h3>
            <p v-if="w.connected">哪里还不明白？可以继续提问，也可以让助教把概念做成交互实验。</p>
            <p v-else>在桌面版配置助教后，即可提问和生成实验。现在可以切换到笔记。</p>
            <button
              v-if="w.connected"
              @click="drafts[w.unitKey] = '请用具体例子解释本节最重要的概念。'"
            >
              用例子讲解<ArrowUpRight :size="14" />
            </button>
            <button v-if="w.connected" @click="labQuestion">
              设计交互实验<ArrowUpRight :size="14" />
            </button>
          </div>
          <div v-for="(m, i) in messages" :key="w.unitKey + '-' + i" class="message" :class="{ 'user-message': m.role === 'user' }">
            <template v-if="m.role === 'assistant'">
              <h4>
                <ProviderIcon v-if="m.provider && engineNames[m.provider]" :name="m.provider" />{{
                  (m.provider && engineNames[m.provider]) || '助教'
                }}
              </h4>
              <div v-if="m.text" class="prose" v-html="markdown(m.text)" />
              <QuickDrill v-if="m.drill" :drill="m.drill" @answer="answerDrill(m, $event)" />
              <div class="mini">
                <button v-if="m.text" class="icon" title="复制" @click="copy(m.text)"><Copy :size="14" /></button
                ><button v-if="m.text" class="icon" title="加入笔记" @click="w.collect(m.text)">
                  <NotebookPen :size="14" />
                </button>
                <button v-if="!m.html && !m.drill" class="mini" :disabled="!!pending || !w.connected"
                  @click="w.run('chat', '', m)">
                  <LoaderCircle v-if="w.generating[c.id] === m" class="spin" :size="14" />
                  {{ w.generating[c.id] === m ? '正在出题…' : '出一道题' }}
                </button>
              </div>
            </template>
            <div v-else>{{ m.text }}</div>
            <button class="outline open-file" v-if="m.html" @click="view(m.html)">
              <Play :size="13" />查看实验
            </button>
          </div>
          <p v-if="chatPending && chatPending !== 'exam' && chatPending !== 'materials'" class="status">
            <LoaderCircle class="spin" :size="14" />{{
              pending === 'lab'
                ? '正在设计实验…'
                : pending === 'teach'
                  ? '正在准备讲义…'
                  : '正在思考…'
            }}
          </p>
          <p class="error" v-else-if="failure && failure.task !== 'teach'">
            {{ failure.text }} <button @click="w.retry">重试</button>
          </p>
          <p class="error" v-else-if="last?.role === 'user' && !last.html && w.connected">
            上次对话尚未完成。<button @click="w.run('chat')">重新提问</button>
          </p>
        </div>
        <div class="compose">
          <textarea
            rows="3"
            :placeholder="
              !w.connected
                ? '请在桌面版配置助教'
                : modes[w.unitKey]
                  ? '描述想要的交互实验…'
                  : '向助教提问…'
            "
            maxlength="6000"
            v-model="drafts[w.unitKey]"
            @keydown="keydown"
            :disabled="!w.connected"
          />
          <div class="row">
            <button
              :title="w.selection.model || '默认模型'"
              class="agent-button"
              @click="$emit('show', 'settings')"
            >
              <ProviderIcon :name="w.selection.provider" /><span>{{
                w.selection.model || engineNames[w.selection.provider]
              }}</span
              ><ChevronsUpDown :size="13" />
            </button>
            <button
              class="experiment-mode"
              title="生成交互实验"
              :class="{ on: modes[w.unitKey] }"
              @click="modes[w.unitKey] = !modes[w.unitKey]"
            >
              <FlaskConical :size="15" />实验
            </button>
            <button v-if="pending" class="send" title="停止" @click="cancel(c.id)">
              <Square :size="13" fill="currentColor" />
            </button>
            <button
              v-else
              class="send"
              title="发送"
              :disabled="!w.connected || !drafts[w.unitKey]?.trim()"
              @click="send"
            >
              <ArrowUp :size="18" />
            </button>
          </div>
        </div>
      </template>
      <div v-else class="notepad">
        <div class="row">
          <span>Markdown</span
          ><button @click="editing = !editing">{{ editing ? '预览' : '编辑' }}</button
          ><button title="复制笔记" @click="copy(w.notes[c.id])"><Copy :size="14" /></button>
        </div>
        <textarea
          v-if="editing"
          :value="w.notes[c.id]"
          @input="write"
          placeholder="记下这门课的重点…"
        />
        <div v-else class="prose" v-html="markdown(w.notes[c.id] || '还没有笔记。')" />
      </div>
    </aside>
    <div class="overlay" v-if="popup" @click.self="close">
      <section class="dialog lab-dialog">
        <div class="dialog-head">
          <h2>{{ popup === 'view' ? '交互实验' : '导入 HTML' }}</h2>
          <button class="icon" title="关闭实验" @click="close"><X :size="18" /></button>
        </div>
        <template v-if="popup === 'view'">
          <div class="row lab-tools">
            <button class="outline" @click="copy(source)"><Copy :size="14" />复制源码</button>
            <button class="outline" v-if="running" @click="reload++">
              <RotateCcw :size="14" />重置
            </button>
            <button class="primary" v-if="running" @click="running = false">停止</button>
            <button class="primary" v-else @click="running = true">
              <Play :size="14" />运行实验
            </button>
          </div>
          <iframe
            v-if="running"
            :key="reload"
            title="实验"
            sandbox="allow-scripts"
            referrerpolicy="no-referrer"
            :srcdoc="sandboxPage(source)"
          />
          <template v-else
            ><p class="helper">实验将在独立沙盒中运行。请先检查源码，仅运行可信内容。</p>
            <pre>{{ source }}</pre>
          </template>
        </template>
        <template v-else>
          <textarea
            class="field"
            v-model="source"
            placeholder="粘贴自包含 HTML…"
            maxlength="500000"
          /><button class="primary wide" @click="add" :disabled="!source.trim()">
            加入本节
          </button></template
        >
      </section>
    </div>
  </div>
</template>
