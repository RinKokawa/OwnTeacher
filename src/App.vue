<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch, nextTick } from 'vue'
import {
  X,
  PanelLeft,
  PanelRight,
  Check,
  Search,
  ChevronRight,
  Star,
  CheckCheck,
  Trash2,
  PenLine,
  ContactRound,
  RotateCcw,
} from 'lucide-vue-next'
import { useWorkspace } from './workspace'
import TitleBar from './components/TitleBar.vue'
import Setup from './components/Setup.vue'
import Planner from './components/Planner.vue'
import Study from './components/Study.vue'
import LearnerProfile from './components/LearnerProfile.vue'
import type { Lesson } from './model'
import { desktop } from './api'
import UpdateCheck from './components/UpdateCheck.vue'
import { version } from '../package.json'
const updates = ref<InstanceType<typeof UpdateCheck>>()
const w = useWorkspace()
const step = computed(() =>
  ['setup', 'goal', 'assess', 'plan'].indexOf(w.screen) === -1
    ? 4
    : ['setup', 'goal', 'assess', 'plan'].indexOf(w.screen),
)
const left = ref(true),
  right = ref(true)
const modal = ref(''),
  filter = ref(''),
  side = ref<'chat' | 'notes'>('chat')
const headings: Record<string, string> = {
  review: '今日复习提醒',
  remove: '删除课程？',
  trash: '回收站',
  settings: '设置',
  notes: '我的笔记',
  search: '搜索课程',
  stars: '我的收藏',
  rename: '重命名课程',
  profile: '学习档案',
}
const results = computed(() =>
  w.sorted.filter((item) => {
    if (modal.value === 'notes' && !w.notes[item.id]?.trim()) return false
    if (modal.value === 'stars' && !item.favorite) return false
    return (
      item.title +
      ' ' +
      item.goal +
      ' ' +
      item.units.map((u) => u.title).join(' ') +
      ' ' +
      (modal.value === 'notes' ? w.notes[item.id] : item.messages.map((m) => m.text).join(' '))
    )
      .toLowerCase()
      .includes(filter.value.trim().toLowerCase())
  }),
)
const target = ref<Lesson>()
const actionPosition = ref({ left: '0px', top: '0px' })
const moveError = ref('')
const reviewDay = computed(() => new Date(w.now).toDateString())
const reminderKey = () => 'ot.reviewReminder.' + w.root
watch(
  () => [w.screen, w.overview, w.review, w.daily.due.length, reviewDay.value, modal.value],
  () => {
    if (w.screen !== 'study' || !w.overview || w.review || !w.daily.due.length) {
      if (modal.value === 'review') modal.value = ''
      return
    }
    if (!modal.value && localStorage.getItem(reminderKey()) !== reviewDay.value) show('review')
  },
)
function dismiss() {
  if (w.moving) return
  if (modal.value === 'review') localStorage.setItem(reminderKey(), reviewDay.value)
  modal.value = ''
}
function show(name: string, item?: Lesson, source?: MouseEvent) {
  if (w.moving) return
  target.value = item ?? w.course
  moveError.value = ''
  if (source) {
    const el = source.currentTarget as HTMLElement
    const box = el.getBoundingClientRect()
    const x = source.type === 'contextmenu' ? source.clientX : box.left
    const y = source.type === 'contextmenu' ? source.clientY : box.bottom
    actionPosition.value = {
      left: Math.max(8, Math.min(x, window.innerWidth - 192)) + 'px',
      top: Math.max(55, Math.min(y, window.innerHeight - 128)) + 'px',
    }
  }
  modal.value = name
  filter.value = name === 'rename' ? target.value!.title : ''
  nextTick(() =>
    document
      .querySelector<HTMLElement>(
        '.start-review, .dialog input, .dialog .profile textarea, .course-actions button, .cancel-delete, .restore-course',
      )
      ?.focus(),
  )
}
async function move(item: Lesson, remove: boolean) {
  moveError.value = ''
  try {
    if (await w.moveCourse(item, remove)) modal.value = ''
  } catch (e) {
    moveError.value = e instanceof Error ? e.message : String(e)
  }
}
function rename() {
  if (!filter.value.trim() || !target.value) return
  target.value.title = filter.value.trim()
  void w.commit(target.value)
  modal.value = ''
}
function openCourse(item: Lesson) {
  if (modal.value === 'notes') {
    side.value = 'notes'
    right.value = true
  }
  w.select(item)
  modal.value = ''
}
function star() {
  if (w.course) {
    w.course.favorite = !w.course.favorite
    void w.commit(w.course)
  }
}
function shortcuts(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    dismiss()
    return
  }
  if (w.screen !== 'study' || modal.value || (!e.ctrlKey && !e.metaKey)) return
  if (e.key === 'n') {
    e.preventDefault()
    w.newCourse()
  }
  if (e.key === 'k') {
    e.preventDefault()
    show('search')
  }
}
watch(
  () => w.screen,
  () => {
    side.value = 'chat'
    nextTick(() => document.querySelector('.wizard')?.scrollTo(0, 0))
  },
)
onMounted(() => {
  void w.init()
  window.addEventListener('keydown', shortcuts)
})
onUnmounted(() => window.removeEventListener('keydown', shortcuts))
</script>
<template>
  <div
    class="shell"
    :class="{ studying: w.screen === 'study', navleft: w.screen === 'study' && left }"
  >
    <TitleBar :step="step" :busy="!!w.busy" :inert="!!modal">
      <template v-if="w.screen === 'study' && w.course">
        <div class="tools">
          <button class="icon" title="切换侧栏" @click="left = !left">
            <PanelLeft :size="17" />
          </button>
          <span v-if="w.overview" class="crumb">学习概览</span>
          <template v-else>
            <button @click="w.showOverview" title="返回学习概览">学习概览</button
            ><ChevronRight :size="14" />
            <button class="crumb" @click="show('rename')">{{ w.course.title }}</button>
          </template>
        </div>
        <div class="tools right-tools">
          <span class="save"><CheckCheck :size="14" />{{ w.busy ? '保存中' : '已保存' }}</span>
          <button v-if="!w.overview" class="icon" title="收藏课程" @click="star">
            <Star
              :size="17"
              :class="{ fav: w.course.favorite }"
              :fill="w.course.favorite ? 'currentColor' : 'none'"
            />
          </button>
          <button v-if="!w.overview" class="icon" title="切换助教面板" @click="right = !right">
            <PanelRight :size="17" />
          </button>
        </div>
      </template>
    </TitleBar>
    <div v-if="w.screen === 'loading'" class="loading">{{ w.fatal || '正在打开 OwnTeacher…' }}</div>
    <main v-else-if="w.screen !== 'study'" class="wizard" :class="{ 'plan-page': w.screen === 'plan' }" :key="w.screen" :inert="!!modal">
      <Setup v-if="w.screen === 'setup'" :w="w" />
      <Planner v-else :w="w" @settings="show('settings')" />
      <button
        v-if="w.trash.length && !w.course && (w.screen === 'setup' || w.screen === 'goal')"
        class="wizard-trash"
        :disabled="w.planning"
        @click="show('trash')"
      >
        <Trash2 :size="15" />回收站 · {{ w.trash.length }}
      </button>
    </main>
    <Study
      v-else-if="w.course"
      :w="w"
      :left="left"
      :right="right"
      @coach="right = true; side = 'chat'"
      v-model:side="side"
      :inert="!!modal"
      @show="show"
    />
    <div
      v-if="modal === 'actions' && target"
      class="actions-layer"
      @click.self="dismiss"
      @contextmenu.prevent="dismiss"
    >
      <div class="course-actions" :style="actionPosition" role="menu" aria-label="课程操作">
        <button role="menuitem" @click="show('profile', target)">
          <ContactRound :size="15" />学习档案
        </button>
        <button role="menuitem" @click="show('rename', target)">
          <PenLine :size="15" />重命名
        </button>
        <button role="menuitem" class="remove-course" @click="show('remove', target)">
          <Trash2 :size="15" />删除课程
        </button>
      </div>
    </div>
    <div v-else-if="modal" class="overlay" @click.self="dismiss">
      <section class="dialog" role="dialog" aria-modal="true" :aria-label="headings[modal]">
        <div class="dialog-head">
          <h2>{{ headings[modal] }}</h2>
          <button class="icon" title="关闭对话框" :disabled="w.moving" @click="dismiss">
            <X :size="18" />
          </button>
        </div>
        <LearnerProfile v-if="modal === 'profile' && target" :key="target.id" :course="target" :w="w" open />
        <template v-else-if="modal === 'review'">
          <div class="review-reminder">
            <img src="/reading.svg" alt="" width="112" />
            <div>
              <strong aria-live="polite">有 {{ w.daily.due.length }} 道题待复习</strong>
              <p>先巩固学过的内容，再接着上次的进度学。</p>
            </div>
          </div>
          <div class="delete-actions">
            <button class="outline" @click="dismiss">今天不再提醒</button>
            <button class="primary start-review" @click="dismiss(); w.continueToday()">
              <RotateCcw :size="16" />开始复习
            </button>
          </div>
        </template>
        <template v-else-if="modal === 'settings'">
          <div v-if="desktop" class="update-settings">
            <span>OwnTeacher v{{ version }}</span>
            <button class="outline" :disabled="updates?.checking" @click="updates?.check()">
              {{ updates?.checking ? '正在检查…' : '检查更新' }}
            </button>
          </div>
          <Setup :w="w" settings @done="modal = ''" />
          <p class="helper">
            课堂会话独立保存，agy
            使用课程专属目录。学习目标、小测回答、大纲、本节讲义和近期对话会发送给所选服务。
          </p>
          <small class="root"
            >数据位置　{{ w.root
            }}<template v-if="w.course && desktop"
              ><br />课程笔记　notes/{{ w.currentId }}.md</template
            ></small
          >
        </template>
        <template v-else-if="modal === 'remove' && target">
          <p class="trash-description">
            「{{
              target.title
            }}」将移至回收站并暂停复习。讲义、笔记、对话和学习进度都会保留，可以随时恢复。
          </p>
          <p class="helper" v-if="w.pending[target.id]">请先停止生成，或等待本课生成完成。</p>
          <p class="helper" v-else-if="w.saveError">请先重试保存。</p>
          <div class="delete-actions">
            <button class="outline cancel-delete" :disabled="w.moving" @click="dismiss">
              取消
            </button>
            <button
              class="primary confirm-delete"
              :disabled="!!w.busy || !!w.saveError || !!w.pending[target.id]"
              @click="move(target, true)"
            >
              {{ w.moving ? '正在移入…' : '移入回收站' }}
            </button>
          </div>
        </template>
        <template v-else-if="modal === 'trash'">
          <p v-if="!w.trash.length" class="helper">回收站是空的。</p>
          <div class="trash-row" v-for="item in w.trash" :key="item.id">
            <span
              >{{ item.title
              }}<small
                >{{ new Date(item.deletedAt!).toLocaleDateString() }} 移入 · 已学
                {{ item.progress.length }} / {{ item.units.length }} 节</small
              ></span
            >
            <button class="outline restore-course" :disabled="!!w.busy" @click="move(item, false)">
              <RotateCcw :size="14" />恢复
            </button>
          </div>
        </template>
        <form v-else-if="modal === 'rename'" @submit.prevent="rename">
          <input v-model="filter" class="field" maxlength="100" placeholder="课程名称" />
          <button class="primary wide" :disabled="!filter.trim()">保存</button>
        </form>
        <template v-else>
          <label class="searchbox"
            ><Search :size="17" /><input placeholder="搜索..." v-model="filter"
          /></label>
          <div class="result-list">
            <button v-for="l in results" :key="l.id" @click="openCourse(l)">
              <span
                >{{ l.title }}<small>{{ modal === 'notes' ? w.notes[l.id] : l.goal }}</small></span
              ><ChevronRight :size="15" />
            </button>
            <p class="helper" v-if="!results.length">{{ filter ? '没有搜索结果' : '暂无内容' }}</p>
          </div>
        </template>
        <p v-if="moveError" class="error" role="alert">{{ moveError }}</p>
      </section>
    </div>
    <UpdateCheck v-if="desktop" ref="updates" :blocked="!!modal || w.screen === 'loading' || !!w.busy || !!w.review" />
    <button class="toast" v-if="w.saveError" @click="w.retrySave">{{ w.saveError }} · 重试</button>
    <span v-else-if="w.notice" class="toast"><Check :size="15" />{{ w.notice }}</span>
  </div>
</template>
