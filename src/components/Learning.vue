<script setup lang="ts">
import { inlineMarkdown } from '../render'
import { playSlash } from '../slash'
import { computed, watch, nextTick, ref, onMounted, onUnmounted } from 'vue'
import {
  ArrowLeft,
  ArrowRight,
  Clock3,
  Check,
  CheckCircle2,
  LoaderCircle,
  BookOpen,
  RotateCcw,
  NotebookPen,
} from 'lucide-vue-next'
import { markdown } from '../render'
import { cancel } from '../api'
import { dateLabel, reviewProgress } from '../schedule'
import type { Workspace } from '../workspace'
import Guide from './Guide.vue'
import CourseExam from './CourseExam.vue'
import { nextChapter } from '../exam'
import FormulaPractice from './FormulaPractice.vue'
import GitPractice from './GitPractice.vue'
import { isGitUnit, labFor, tasks } from '../gitTasks'
import { normalizeFunctionGroups, teachesLatex, typeset } from '../latex'
import LearnerProfile from './LearnerProfile.vue'
const { w } = defineProps<{ w: Workspace }>()
const emit = defineEmits<{ settings: []; top: []; coach: [] }>()
const c = computed(() => w.course!)
const u = computed(() => w.unit!)
const pending = computed(() => w.pending[c.value.id])
const failure = computed(() => w.failures[w.unitKey])
const learn = computed(() => u.value.learning)
const card = computed(() => w.reviewCard ?? learn.value?.cards[learn.value.cursor])
const git = computed(() => card.value && labFor(c.value, u.value, card.value))
const gitFeedback = computed(() => git.value && card.value?.memory?.choice === null)
function gitHint() {
  if (!card.value) return
  card.value.gitAssisted = true
  void w.commit(c.value)
}
const progress = computed(() => {
  if (!w.review) return null
  if (!w.review.catchUp) return reviewProgress(w.daily, c.value.id, w.now)
  const tasks = learn.value?.cards.filter(x => x.formula && !x.readingOnly) ?? []
  const done = tasks.filter(x => x.formula?.last || x.memory?.masteredAt != null).length
  return { done, total: tasks.length, left: tasks.length - done, courseDone: done, courseLeft: tasks.length - done }
})
const phase = computed(() =>
  w.review ? (w.review.answered ? 'feedback' : 'quiz') : (learn.value?.phase ?? 'guide'),
)
const order = computed(
  () => card.value?.options.map((_, i, all) => (i + (w.review?.rotation ?? 0)) % all.length) ?? [],
)
const feedback = computed(() => phase.value === 'feedback')
const isLast = computed(() => learn.value && learn.value.cursor === learn.value.cards.length - 1)
const rereading = ref(false)
function slash(event: MouseEvent) {
  if (event.detail > 1) return
  // Vue patches the DOM on the next tick, so the outgoing question is still visible.
  w.slash()
  playSlash(event.currentTarget as HTMLElement)
}
function toggleReading() {
  rereading.value = !rereading.value
  nextTick(() => emit('top'))
}
const explanation = ref<HTMLElement>()
const nextUnit = computed(() => nextChapter(c.value, w.chapter))
const completedCourse = computed(() => !w.review && phase.value === 'done' &&
  nextUnit.value === -1 && w.chapter === c.value.units.length - 1)
const handwriting = computed(() => teachesLatex(c.value, u.value))
const backlog = computed(() => {
  if (w.review) return null
  const index = phase.value === 'done' ? w.chapter : w.chapter - 1
  const previous = c.value.units[index]?.learning
  if (previous?.phase !== 'done') return null
  const count = previous.cards.filter(x => !x.readingOnly && x.formula && !x.formula.last && x.memory?.masteredAt == null).length
  return count ? { index, count } : null
})
function assist() {
  const task = card.value?.formula
  if (task && !task.assisted) {
    task.assisted = true
    void w.commit(c.value)
  }
}
const nextLabel = computed(() => {
  if (w.review?.catchUp) return learn.value?.cards.some(x => !x.readingOnly && x.formula && !x.formula.last && x.memory?.masteredAt == null)
    ? '下一道手写' : '完成补练'
  if (w.review) return w.daily.due.length ? '继续复习' : '结束复习'
  if (isLast.value) return c.value.units.every((_, i) => i === w.chapter || c.value.progress.includes(i))
    ? '完成本节，前往综合测试' : '完成本节'
  return learn.value && learn.value.cursor + 2 === learn.value.cards.length ? '学习最后一段' : '下一段'
})
const viewKey = computed(() =>
  [
    w.unitKey,
    learn.value?.cursor,
    phase.value === 'feedback' ? 'quiz' : phase.value,
    w.review?.offset,
  ].join('/'),
)
let timer: number
onMounted(() => {
  timer = window.setInterval(w.refreshClock, 30000)
  window.addEventListener('focus', w.refreshClock)
})
onUnmounted(() => {
  clearInterval(timer)
  window.removeEventListener('focus', w.refreshClock)
})
watch(viewKey, () => {
  rereading.value = false
  emit('top')
})
watch(feedback, async (yes) => {
  if (yes) {
    await nextTick()
    explanation.value?.scrollIntoView({ block: 'nearest' })
  }
})
const explanationDraft = ref('')
watch(card, () => { explanationDraft.value = '' })
function coach(instruction: string) {
  const point = card.value
  if (!point || !w.connected || pending.value) return
  emit('coach')
  const mistake = feedback.value && point.memory && point.memory.choice !== null && point.memory.choice !== point.correct
    ? '我在「' + point.question + '」误选了「' + point.options[point.memory.choice] + '」。' : ''
  void w.run('chat', '关于「' + point.title + '」，' + mistake + instruction)
  explanationDraft.value = ''
}
function addMaterial(e: Event) {
  u.value.material = (e.target as HTMLTextAreaElement).value
  void w.commit(c.value)
}
</script>
<template>
  <section class="learning">
    <LearnerProfile v-if="!w.review && phase !== 'quiz' && !feedback" :key="c.id" :course="c" :w="w" :open="false" />
    <section class="reveal" :key="viewKey">
      <button v-if="backlog && (phase === 'guide' || phase === 'done')" class="outline catch-up"
        @click="w.catchUp(backlog.index)">第 {{ backlog.index + 1 }} 节 · 补做手写（{{ backlog.count }} 题）<ArrowRight :size="14" /></button>
      <template v-if="phase === 'guide'">
        <div class="eyebrow">
          <template v-if="u.day">第 {{ u.day }} 天 <i /></template>第 {{ w.chapter + 1 }} /
          {{ c.units.length }} 节 <i /> <Clock3 :size="14" />{{ u.minutes }} 分钟
        </div>
        <h1 v-html="inlineMarkdown(u.title)" />
        <p class="objective" v-html="inlineMarkdown(u.objective)" />
        <Guide :w="w" />
        <details class="material" :open="!!u.material">
          <summary>带入资料中的例子或摘录 <span>选填</span></summary>
          <textarea
            :value="u.material || ''"
            @input="addMaterial"
            maxlength="1800"
            :disabled="!!pending"
            aria-label="资料摘录"
            placeholder="粘贴例句、视频笔记或一小段原文，助教会结合它出题。"
          ></textarea>
        </details>
        <div v-if="pending === 'teach'" class="skeleton">
          <p>
            <LoaderCircle class="spin" :size="16" />正在拆分知识点，准备随堂练习…<button
              @click="cancel(c.id)"
            >
              停止
            </button>
          </p>
          <i /><i /><i />
        </div>
        <div v-else-if="failure?.task === 'teach'" class="error">
          {{ failure.text }} <button @click="w.retry">重试</button
          ><button @click="emit('settings')">切换模型</button>
        </div>
        <button
          class="primary study-cta"
          v-else-if="w.connected"
          :disabled="!!pending"
          @click="w.run('teach')"
        >
          {{ handwriting ? '生成讲义与手写练习' : isGitUnit(c, u) ? '生成讲义与终端实操' : u.body ? '用原讲义分段学习' : '看完资料，开始分段学习' }}<ArrowRight :size="16" />
        </button>
        <button v-else class="outline study-cta" @click="emit('settings')">
          连接助教，准备练习
        </button>
      </template>
      <template v-else-if="learn && card">
        <CourseExam v-if="completedCourse" :course="c" :w="w" @settings="emit('settings')" @save="w.commit(c)" @top="emit('top')" />
        <template v-else-if="!w.review && phase === 'done'">
          <div class="finish-title">
            <CheckCircle2 :size="25" />第 {{ w.chapter + 1 }} 节已完成 · 全课 {{ c.progress.length }} / {{ c.units.length }} 节
          </div>
          <h1 v-html="inlineMarkdown(u.title)" />
          <p class="focus">
            已练习
            {{ learn.cards.filter((x) => x.memory).length }}
            个知识点。下次回来会优先复习到期的题目。
          </p>
          <div v-for="x in learn.cards.filter((x) => x.memory)" :key="x.question" class="recap">
            <Check v-if="x.memory?.streak || x.memory?.masteredAt != null" :size="15" /><RotateCcw v-else :size="15" />
            <span v-html="inlineMarkdown(x.title)" /><small v-if="x.memory?.masteredAt != null">已斩 · 完全掌握</small>
            <small v-else>{{ dateLabel(x.memory!.due) }} 复习</small>
          </div>
          <button class="primary study-cta" v-if="nextUnit >= 0" @click="w.select(c, nextUnit)">
            继续第 {{ nextUnit + 1 }} 节 · {{ c.units[nextUnit].title }}
            <ArrowRight :size="15" />
          </button>
          <button v-else class="primary study-cta" @click="w.select(c, c.units.length - 1)">
            前往课程综合测试<ArrowRight :size="15" />
          </button>
        </template>
        <template v-else>
          <div class="study-heading">
            <button v-if="phase === 'quiz' && !feedback && !rereading" class="mini back-to-reading" @click="toggleReading">
              <ArrowLeft :size="15" />回看讲义
            </button>
            <div class="chapter-label">第 {{ w.chapter + 1 }} / {{ c.units.length }} 节 · <span v-html="inlineMarkdown(u.title)" /></div>
            <div class="study-meta">
              <strong v-if="w.review?.catchUp">本节手写补练</strong>
              <strong v-else-if="w.review"><RotateCcw :size="14" />间隔复习 · 完成后继续学习</strong>
              <strong v-else
                >{{ phase === 'read' ? '短讲义' : git ? 'Git 终端实操' : card.formula ? '公式手写' : '随堂练习' }} · {{ learn.cursor + 1 }} /
                {{ learn.cards.length }}</strong
              >
              <span v-if="w.review">本题累计练习 {{ card.memory?.attempts ?? 0 }} 次</span>
              <div v-else class="track">
                <i
                  :style="{
                    width: ((learn.cursor + (feedback ? 1 : 0.5)) / learn.cards.length) * 100 + '%',
                  }"
                />
              </div>
            </div>
            <button v-if="w.review && !w.review.catchUp && !rereading" type="button" class="slash"
              title="标为完全掌握，不再复习本题" aria-label="斩，标为完全掌握，不再复习本题"
              @click="slash">斩</button>
          </div>
          <div v-if="progress && w.review" class="review-progress">
            <div class="review-counts" aria-live="polite">
              <strong>{{ w.review.catchUp ? '本节' : '今日' }}已完成 {{ progress.done }} / {{ progress.total }} 题</strong>
              <span v-if="!w.review.catchUp && progress.total !== progress.courseDone + progress.courseLeft">
                本课剩 {{ progress.courseLeft }} 题 · 全部剩 {{ progress.left }} 题
              </span>
              <span v-else>{{ progress.left ? '还剩 ' + progress.left + ' 题' : '已全部完成' }}</span>
            </div>
            <div class="track" role="progressbar" :aria-label="w.review.catchUp ? '本节补练进度' : '今日复习进度'"
              :aria-valuenow="progress.done" :aria-valuemax="progress.total" aria-valuemin="0">
              <i :style="{ width: (progress.done / Math.max(1, progress.total)) * 100 + '%' }" />
            </div>
          </div>
          <template v-if="phase === 'read' || rereading">
            <h1 v-html="inlineMarkdown(card.title)" />
            <div class="prose bite" v-html="markdown(card.body)" />
            <div class="study-actions">
              <button v-if="rereading" class="primary" @click="toggleReading">
                继续练习<ArrowRight :size="16" />
              </button>
              <button v-else class="primary" @click="w.practice">
                {{ card.readingOnly ? '已练过同类题，继续学习' : git ? '进入模拟终端' : card.formula ? '开始手写' : '看完讲义，立即练习' }}<ArrowRight :size="16" />
              </button>
              <button class="mini" @click="w.collect('## ' + card.title + '\n\n' + card.body)">
                <NotebookPen :size="15" />记下这段
              </button>
            </div>
          </template>
          <!-- Keep the exercise mounted so returning to the lesson preserves unsent input. -->
          <div v-if="phase !== 'read'" v-show="!rereading">
            <GitPractice v-if="git && (!feedback || gitFeedback)" :key="git" :task="git" :feedback="feedback"
              :assisted="card.gitAssisted" @complete="w.respond" @hint="gitHint" />
            <template v-else-if="card.formula && (!feedback || card.memory?.choice === null)">
              <FormulaPractice v-if="!feedback" :task="card.formula" @answer="w.respond" @assist="assist" />
              <div v-else class="prose">
                <p>你的写法：<code>{{ card.formula.last }}</code></p>
                <p v-if="card.formula.last && normalizeFunctionGroups(card.formula.last) !== card.formula.last">
                  写法正确。函数的圆括号外不必再加花括号，省略后间距更自然：
                  <code>{{ normalizeFunctionGroups(card.formula.last) }}</code>
                </p>
                <div class="math-display" v-html="typeset(card.formula.target)" />
              </div>
            </template>
            <template v-else>
            <h2 class="prompt" v-html="inlineMarkdown(card.question)" />
            <div class="pick-list exercise">
              <button
                v-for="(i, slot) in order"
                :key="i"
                :disabled="feedback"
                :class="{
                  correct: feedback && card.correct === i,
                  wrong: feedback && card.correct !== i && card.memory?.choice === i,
                }"
                @click="w.respond(i)"
              >
                <b>{{ String.fromCharCode(65 + slot) }}</b><span v-html="inlineMarkdown(card.options[i])" />
                <Check v-if="feedback && card.correct === i" :size="16" />
              </button>
            </div>
            </template>
            <div
              v-if="feedback && card.memory"
              ref="explanation"
              class="explanation reveal"
              aria-live="polite"
            >
              <strong v-if="gitFeedback">{{ card.memory.streak ? '独立完成实操' : '已完成，稍后再独立练习' }}</strong>
              <strong v-else-if="card.formula && card.memory.choice === null">
                {{ card.memory.streak ? '独立手写正确' : '已订正，稍后再独立练习' }}
              </strong>
              <strong v-else
                >{{
                  card.memory.choice === card.correct
                    ? '答对了'
                    : '正确答案是 ' + String.fromCharCode(65 + order.indexOf(card.correct))
                }}
                · 解析</strong
              >
              <div class="prose" v-html="markdown(git && gitFeedback ? tasks[git].why : card.formula && card.memory.choice === null ? card.formula.explanation : card.explanation)" />
              <div class="memory" aria-label="连续答对后的复习间隔">
                <span
                  v-for="(interval, i) in [
                    '10 分',
                    '1 天',
                    '3 天',
                    '7 天',
                    '14 天',
                    '30 天',
                    '60 天',
                  ]"
                  :key="i"
                  :class="{
                    hit: Math.min(card.memory.streak, 6) === i,
                    passed: card.memory.streak > i,
                  }"
                  ><i />{{ interval }}</span
                >
              </div>
              <small
                ><Clock3 :size="13" />{{
                  card.memory.streak
                    ? dateLabel(card.memory.due) + ' 复习'
                    : dateLabel(card.memory.due) + ' 再练一次'
                }}</small
              >
              <button class="primary" @click="w.advance">
                {{ nextLabel }}<ArrowRight :size="16" />
              </button>
            </div>
          </div>
        </template>
        <div v-if="card && (feedback || phase === 'read')" class="coaching">
          <template v-if="w.connected">
            <button class="outline" :disabled="!!pending" @click="coach('没听懂，请换个例子解释，指出可能的误区，再提一个前置知识检查问题。')">换个方式讲</button>
            <button v-if="feedback && !git" class="outline" :disabled="!!pending" @click="coach(card.formula ? '请换一个情境让我手写同类 LaTeX 公式，不要给选项和答案，等我提交源码再点评。' : '请根据这道题换一个情境再出一道类似的题，先不要给答案，等我作答后再评讲：' + card.question)">再出一道类似的题</button>
            <details :key="card.question">
              <summary>让我讲给你听</summary>
              <textarea v-model="explanationDraft" maxlength="1500" placeholder="试着用自己的话解释，举个例子…" />
              <button class="outline" :disabled="!!pending || !explanationDraft.trim()" @click="coach('请点评我的复述，指出正确、遗漏或误解的地方，再追问一个应用问题。我的解释：' + explanationDraft.trim())">请助教点评</button>
            </details>
          </template>
          <button v-else class="mini" @click="emit('settings')">连接助教，换个方式讲解或练习复述</button>
        </div>
        <details v-if="phase !== 'quiz' && !completedCourse" class="fold">
          <summary>学习资料</summary>
          <p v-if="u.material" class="excerpt">{{ u.material }}</p>
          <Guide :w="w" />
        </details>
      </template>
      <details v-if="u.body && phase !== 'quiz'" class="fold">
        <summary>
          <BookOpen :size="15" />{{ learn?.legacy || !learn ? '查看原讲义' : '完整讲义' }}
        </summary>
        <div class="prose article-body" v-html="markdown(u.body)" />
      </details>
    </section>
  </section>
</template>
<style scoped>
.study-heading {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  container-type: inline-size;
  margin-bottom: 17px;
}
.back-to-reading {
  grid-area: 1 / 1 / 3 / 2;
  align-self: center;
  min-height: 44px;
  margin-right: 16px;
  padding: 0 12px;
  border: 1px solid var(--rule);
  border-radius: 9px;
  background: var(--soft);
  white-space: nowrap;
}
.back-to-reading:hover { background: var(--hover); }
.study-heading > .chapter-label,
.study-heading > .study-meta { grid-column: 2; }
.study-heading > .study-meta { margin-bottom: 0; flex-wrap: wrap; row-gap: 2px; }
.slash {
  grid-area: 1 / 3 / 3 / 4;
  align-self: center;
  margin-left: 16px;
  width: 44px;
  height: 44px;
  border-radius: 9px;
  font-size: 20px;
  font-weight: 700;
  color: var(--accent-text);
  background: var(--highlight);
  border: 1px solid currentColor;
}
@container (max-width: 500px) {
  .back-to-reading { padding-inline: 8px; margin-right: 10px; }
  .slash { margin-left: 10px; }
  .study-meta strong { flex-wrap: nowrap; }
}
@media (prefers-reduced-motion: no-preference) {
  .slash { transition: transform 120ms ease-out, color 120ms; }
  .slash:hover { transform: rotate(-8deg) scale(1.12); color: #e1513b; }
  .slash:active { transform: scale(.88); }
}
.catch-up { margin-bottom: 22px; }
.coaching { margin: 16px 0; display: flex; gap: 10px; flex-wrap: wrap; align-items: center; }
.coaching details[open] { width: 100%; }
.coaching summary { cursor: pointer; font-size: 14px; }
.coaching textarea { display: block; width: 100%; min-height: 92px; padding: 10px; margin: 10px 0; border: 1px solid var(--border); border-radius: 10px; }
</style>
