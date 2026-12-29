<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Plus,
  RotateCcw,
  Search,
  Star,
  X,
} from 'lucide-vue-next'
import type { Workspace } from '../workspace'
import { reviewGroups, weekActivity } from '../overview'
import { nextTopic, dateLabel, type Review } from '../schedule'
import PracticeRecap from './PracticeRecap.vue'
import { inlineMarkdown } from '../render'

// Use the rendered heading for the tooltip when the card clamps long titles.
const vHeadingTitle = (el: HTMLElement) => { el.title = el.innerText }

const { w } = defineProps<{ w: Workspace }>()
defineEmits<{ search: [] }>()
function dayLabel(date: number) {
  const d = new Date(date)
  return (
    d.toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' }) +
    ' · ' +
    d.toLocaleDateString('zh-CN', { weekday: 'long' })
  )
}
const clock = (date: number) =>
  new Date(date).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
const week = computed(() => weekActivity(w.daily, w.now))
const groups = computed(() => reviewGroups(w.daily, w.now))
const selectedDay = ref<number>()
const history = computed(() =>
  week.value.days.find((day) => day.date === selectedDay.value && day.entries.length),
)
const expanded = ref('')
const recap = ref<Review>()
const courses = computed(() =>
  w.sorted.map((item) => {
    const step = nextTopic([item])
    return { item, index: step?.unit ?? item.current, done: !step }
  }),
)
const focus = computed(() => {
  const first = w.daily.due[0]
  if (w.reviewCard || first) {
    const title = w.reviewCard?.title ?? first.card.title
    return {
      kind: 'review',
      context: w.review?.catchUp ? 'LaTeX 手写补练' : w.review?.answered
        ? '间隔复习 · 答题解析'
        : '先复习，再学新内容 · 剩 ' + w.daily.due.length + ' 题',
      title,
      detail: w.review ? w.course!.title : first.item.title,
      action: w.review?.answered ? '查看解析' : w.review ? '继续复习' : '开始复习',
    }
  }
  if (w.next) {
    const { item, unit } = w.next
    const part = item.units[unit]
    const learning = part.learning
    const stage = learning?.phase
    return {
      kind: 'study',
      context: item.title,
      title: learning?.cards[learning.cursor]?.title ?? part.title,
      detail:
        '第 ' +
        (unit + 1) +
        ' / ' +
        item.units.length +
        ' 节' +
        (learning
          ? '　·　第 ' + (learning.cursor + 1) + ' / ' + learning.cards.length + ' 段'
          : '　·　约 ' + part.minutes + ' 分钟'),
      action: stage === 'feedback' ? '查看解析' : stage === 'quiz' ? '继续练习' : '继续学习',
    }
  }
  const upcoming = w.daily.upcoming[0]
  return {
    kind: 'done',
    context: '课程已学完',
    title: '所有章节都学完了',
    detail: upcoming ? '下次复习　' + dateLabel(upcoming.memory.due) : '目前没有待复习的题目',
    action: '回顾课程',
  }
})
function continueLearning() {
  if (focus.value.kind === 'done') w.select(w.course!)
  else w.continueToday()
}
function selectDay(date: number) {
  selectedDay.value = selectedDay.value === date ? undefined : date
}
</script>
<template>
  <main class="dashboard" aria-label="学习概览">
    <div class="dash-content">
      <header class="dash-header">
        <div>
          <h1>今日学习</h1>
          <span>{{ dayLabel(w.now) }}</span>
        </div>
        <button class="outline" @click="w.newCourse"><Plus :size="15" />新建课程</button>
      </header>
      <div class="dash-grid">
        <section class="dash-focus reveal">
          <div class="dash-kicker">
            <RotateCcw v-if="focus.kind === 'review'" :size="16" />
            <CheckCircle2 v-else-if="focus.kind === 'done'" :size="16" />
            <BookOpen v-else :size="16" />
            <span :title="focus.context">{{ focus.context }}</span>
          </div>
          <h2 v-heading-title v-html="inlineMarkdown(focus.title)" />
          <p :title="focus.detail">{{ focus.detail }}</p>
          <div class="dash-cta">
            <button class="primary" @click="continueLearning">
              {{ focus.action }}<ArrowRight :size="16" />
            </button>
            <img src="/reading.svg" alt="" />
          </div>
        </section>
        <section class="dash-week reveal" aria-label="近 7 天新学知识点">
          <div class="dash-subhead">
            <h2>近 7 天新学</h2>
            <span title="按首次答题日期统计，复习不重复计入">{{ week.total }} 个知识点</span>
          </div>
          <div class="dash-bars">
            <p v-if="!week.total">近 7 天还没有新学记录</p>
            <button
              v-for="(day, i) in week.days"
              :key="day.date"
              :disabled="!day.entries.length"
              :aria-label="dayLabel(day.date) + '，新学 ' + day.entries.length + ' 个知识点'"
              :title="dayLabel(day.date) + ' · 新学 ' + day.entries.length + ' 个知识点'"
              :aria-pressed="day.date === selectedDay"
              :class="{ today: i === 6 }"
              @click="selectDay(day.date)"
            >
              <span class="dash-column">
                <b v-if="day.entries.length">{{ day.entries.length }}</b>
                <i
                  :style="{
                    height: (day.entries.length / week.peak) * 78 + '%',
                    animationDelay: i * 45 + 'ms',
                  }"
                ></i>
              </span>
              <span>{{
                i === 6 ? '今天' : '周' + '日一二三四五六'[new Date(day.date).getDay()]
              }}</span>
            </button>
          </div>
          <div class="dash-summary">
            <span
              >今天已学 <b>{{ w.daily.learned }}</b> / {{ w.daily.quota }} 段</span
            >
            <span v-if="w.next && w.daily.remaining">建议再学 {{ w.daily.remaining }} 段</span>
            <span v-else class="goal-met"
              ><CheckCircle2 :size="14" />{{ w.next ? '新学目标已完成' : '课程已学完' }}</span
            >
          </div>
        </section>
        <section class="dash-courses reveal">
          <div class="dash-subhead">
            <h2>
              课程进度 <span>{{ courses.length }}</span>
            </h2>
            <button class="icon" title="搜索课程" aria-label="搜索课程" @click="$emit('search')">
              <Search :size="16" />
            </button>
          </div>
          <div class="dash-list" role="region" aria-label="课程列表" tabindex="0">
            <button
              v-for="{ item, index, done } in courses"
              :key="item.id"
              class="dash-course"
              :title="item.title"
              @click="w.select(item, index)"
            >
              <span class="dash-book"
                ><CheckCircle2 v-if="done" :size="19" /><BookOpen v-else :size="19"
              /></span>
              <span class="dash-course-data">
                <strong
                  ><span>{{ item.title }}</span
                  ><Star v-if="item.favorite" class="fav" fill="currentColor" :size="13"
                /></strong>
                <span class="dash-chapter" v-if="done">已学完全部章节</span>
                <span class="dash-chapter" v-else>第 {{ index + 1 }} 节　<span v-html="inlineMarkdown(item.units[index].title)" /></span>
                <span class="dash-progress">
                  <span class="dash-track"
                    ><i :style="{ width: (item.progress.length / item.units.length) * 100 + '%' }"></i
                  ></span>
                  <span>{{ item.progress.length }} / {{ item.units.length }} 节</span>
                </span>
              </span>
              <ChevronRight :size="16" />
            </button>
          </div>
        </section>
        <div class="dash-side reveal">
          <section v-if="history" class="dash-history reveal" aria-live="polite">
            <div class="dash-subhead">
              <h2>{{ dayLabel(history.date) }}</h2>
              <button class="icon" title="关闭学习记录" @click="selectedDay = undefined">
                <X :size="15" />
              </button>
            </div>
            <div class="dash-details">
              <button
                v-for="entry in history.entries"
                type="button" title="回看题目" aria-haspopup="dialog"
                @click="recap = entry"
                :key="entry.item.id + '-' + entry.unit + '-' + entry.offset"
                class="dash-entry"
              >
                <span><span v-html="inlineMarkdown(entry.card.title)" /><small>{{ entry.item.title }}</small></span>
                <time>{{ clock(entry.memory.first) }}</time>
              </button>
            </div>
          </section>
          <section>
            <div class="dash-subhead">
              <h2>复习安排</h2>
              <span>{{
                w.daily.due.length ? '待复习 ' + w.daily.due.length + ' 题' : '暂无到期题目'
              }}</span>
            </div>
            <p v-if="w.daily.weak.length" class="helper">
              需要巩固 ·
              <template v-for="(entry, i) in w.daily.weak.slice(0, 3)" :key="i">
                {{ i ? '、' : '' }}<span v-html="inlineMarkdown(entry.card.title)" />
              </template>
            </p>
            <div v-if="!groups.length" class="dash-empty">
              <RotateCcw :size="16" />完成随堂练习后，这里会显示下次复习时间。
            </div>
            <div
              v-for="group in groups"
              :key="group.key"
              class="dash-schedule"
              :class="{ ready: group.key === 'due' }"
            >
              <button
                class="dash-when"
                :aria-expanded="expanded === group.key"
                @click="expanded = expanded === group.key ? '' : group.key"
              >
                <i></i><strong>{{ group.label }}</strong>
                <time v-if="group.key !== 'due'"
                  >{{ clock(group.entries[0].memory.due)
                  }}{{ group.entries.length > 1 ? ' 起' : '' }}</time
                >
                <span>{{ group.entries.length }} 题</span>
                <ChevronDown :size="14" />
              </button>
              <div v-if="expanded === group.key" class="dash-details reveal">
                <button
                  v-for="entry in group.entries"
                  type="button" title="回看题目" aria-haspopup="dialog"
                  @click="recap = entry"
                  :key="entry.item.id + '-' + entry.unit + '-' + entry.offset"
                  class="dash-entry"
                >
                  <span><span v-html="inlineMarkdown(entry.card.title)" /><small>{{ entry.item.title }}</small></span>
                  <time v-if="group.key !== 'due'">{{ clock(entry.memory.due) }}</time>
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
    <PracticeRecap v-if="recap" :entry="recap" @close="recap = undefined" />
  </main>
</template>
<style scoped src="./dashboard.css"></style>
