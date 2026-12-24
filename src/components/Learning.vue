<script setup lang="ts">
import { computed, watch, nextTick, ref, onMounted, onUnmounted } from 'vue'
import {
  ArrowRight,
  Clock3,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  LoaderCircle,
  BookOpen,
  RotateCcw,
  NotebookPen,
} from 'lucide-vue-next'
import { markdown } from '../render'
import { cancel } from '../api'
import { dateLabel } from '../schedule'
import type { Workspace } from '../workspace'
import Guide from './Guide.vue'
const { w } = defineProps<{ w: Workspace }>()
const emit = defineEmits<{ settings: []; top: [] }>()
const c = computed(() => w.course!)
const u = computed(() => w.unit!)
const pending = computed(() => w.pending[c.value.id])
const failure = computed(() => w.failures[w.unitKey])
const learn = computed(() => u.value.learning)
const card = computed(() => w.reviewCard ?? learn.value?.cards[learn.value.cursor])
const phase = computed(() =>
  w.review ? (w.review.answered ? 'feedback' : 'quiz') : (learn.value?.phase ?? 'guide'),
)
const order = computed(
  () => card.value?.options.map((_, i, all) => (i + (w.review?.rotation ?? 0)) % all.length) ?? [],
)
const feedback = computed(() => phase.value === 'feedback')
const isLast = computed(() => learn.value && learn.value.cursor === learn.value.cards.length - 1)
const agenda = ref(false)
const explanation = ref<HTMLElement>()
const rest = ref(false)
const nextLabel = computed(() => {
  if (w.daily.due.length) return '继续复习'
  if (w.review) return w.next ? '回到新课' : '结束复习'
  if (isLast.value) return '完成本节'
  return !w.daily.remaining ? '查看今日进度' : '下一段'
})
const viewKey = computed(() =>
  [
    w.unitKey,
    learn.value?.cursor,
    phase.value === 'feedback' ? 'quiz' : phase.value,
    w.review?.offset,
    rest.value,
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
watch([() => w.unitKey, () => w.overview], () => {
  rest.value = false
  agenda.value = false
})
watch(viewKey, () => {
  agenda.value = false
  emit('top')
})
watch(feedback, async (yes) => {
  if (yes) {
    await nextTick()
    explanation.value?.scrollIntoView({ block: 'nearest' })
  }
})
function addMaterial(e: Event) {
  u.value.material = (e.target as HTMLTextAreaElement).value
  void w.commit(c.value)
}
function forward() {
  const pause = !w.daily.remaining && !w.daily.due.length && !w.review && !isLast.value
  w.advance()
  rest.value = pause
}
function today() {
  agenda.value = false
  rest.value = false
  w.resumeDay()
}
</script>
<template>
  <section class="learning">
    <button class="day-bar" :aria-expanded="agenda" @click="agenda = !agenda">
      <CalendarDays :size="15" />今日学习 <span>{{ w.daily.due.length }} 待复习</span><i />
      <span>已学 {{ w.daily.learned }} / {{ Math.max(w.daily.quota, w.daily.learned) }} 段</span>
      <ChevronDown :class="{ flipped: agenda }" :size="14" />
    </button>
    <section v-if="agenda" class="agenda reveal">
      <strong>{{ w.daily.due.length ? '先复习，再学新内容' : '今日安排' }}</strong>
      <p v-if="w.daily.weak.length">
        需要巩固 ·
        {{
          w.daily.weak
            .slice(0, 3)
            .map((x) => x.card.title)
            .join('、')
        }}
      </p>
      <p v-if="w.daily.due.length">
        到期复习 ·
        {{
          w.daily.due
            .slice(0, 3)
            .map((x) => x.card.title)
            .join('、')
        }}
      </p>
      <p v-if="w.next">
        {{ w.daily.remaining ? '建议再学 ' + w.daily.remaining + ' 段' : '今天的新课目标已达到' }} ·
        接下来是「{{ w.next.title }}」
      </p>
      <p v-if="w.daily.upcoming.length">
        下次复习 · {{ dateLabel(w.daily.upcoming[0].memory.due) }}　{{
          w.daily.upcoming[0].card.title
        }}
      </p>
      <button class="outline" v-if="!w.review && (w.daily.due.length || w.next)" @click="today">
        {{ w.daily.due.length ? '开始复习' : '继续学习' }}<ArrowRight :size="14" />
      </button>
    </section>
    <div v-else-if="w.daily.due.length && !w.review && !feedback" class="due-call">
      <button @click="today">
        <RotateCcw :size="14" />有 {{ w.daily.due.length }} 道题可以复习了 <ArrowRight :size="13" />
      </button>
    </div>
    <section class="reveal" :key="viewKey">
      <template v-if="phase === 'guide'">
        <div class="eyebrow">
          <template v-if="u.day">第 {{ u.day }} 天 <i /></template>第 {{ w.chapter + 1 }} /
          {{ c.units.length }} 节 <i /> <Clock3 :size="14" />{{ u.minutes }} 分钟
        </div>
        <h1>{{ u.title }}</h1>
        <p class="objective">{{ u.objective }}</p>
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
          {{ u.body ? '用原讲义分段学习' : '看完资料，开始分段学习' }}<ArrowRight :size="16" />
        </button>
        <button v-else class="outline study-cta" @click="emit('settings')">
          连接助教，准备练习
        </button>
      </template>
      <template v-else-if="learn && card">
        <template v-if="!w.review && (phase === 'done' || rest)">
          <div class="finish-title">
            <CheckCircle2 :size="25" />{{ rest ? '今天的目标完成了' : '学完了这一节' }}
          </div>
          <h1>{{ u.title }}</h1>
          <p class="focus">
            已练习
            {{ learn.cards.filter((x) => x.memory).length }}
            个知识点。下次回来会优先复习到期的题目。
          </p>
          <div v-for="x in learn.cards.filter((x) => x.memory)" :key="x.question" class="recap">
            <Check v-if="x.memory?.streak" :size="15" /><RotateCcw v-else :size="15" />
            <span>{{ x.title }}</span><small>{{ dateLabel(x.memory!.due) }} 复习</small>
          </div>
          <button class="primary study-cta" v-if="w.daily.due.length || w.next" @click="today">
            {{ w.daily.due.length ? '开始复习' : rest ? '再学一段' : '进入下一节' }}
            <ArrowRight :size="15" />
          </button>
        </template>
        <template v-else>
          <div class="chapter-label">{{ u.title }}</div>
          <div class="study-meta">
            <strong v-if="w.review"><RotateCcw :size="14" />间隔复习</strong>
            <strong v-else
              >{{ phase === 'read' ? '短讲义' : '随堂练习' }} · {{ learn.cursor + 1 }} /
              {{ learn.cards.length }}</strong
            >
            <span v-if="w.review">已练 {{ card.memory?.attempts }} 次</span>
            <div v-else class="track">
              <i
                :style="{
                  width: ((learn.cursor + (feedback ? 1 : 0.5)) / learn.cards.length) * 100 + '%',
                }"
              />
            </div>
          </div>
          <template v-if="phase === 'read'">
            <h1>{{ card.title }}</h1>
            <div class="prose bite" v-html="markdown(card.body)" />
            <div class="study-actions">
              <button class="primary" @click="w.practice">
                看完讲义，立即练习<ArrowRight :size="16" />
              </button>
              <button class="mini" @click="w.collect('## ' + card.title + '\n\n' + card.body)">
                <NotebookPen :size="15" />记下这段
              </button>
            </div>
          </template>
          <template v-else>
            <h2 class="prompt">{{ card.question }}</h2>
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
                <b>{{ String.fromCharCode(65 + slot) }}</b><span>{{ card.options[i] }}</span>
                <Check v-if="feedback && card.correct === i" :size="16" />
              </button>
            </div>
            <div
              v-if="feedback && card.memory"
              ref="explanation"
              class="explanation reveal"
              aria-live="polite"
            >
              <strong
                >{{
                  card.memory.choice === card.correct
                    ? '答对了'
                    : '正确答案是 ' + String.fromCharCode(65 + order.indexOf(card.correct))
                }}
                · 解析</strong
              >
              <div class="prose" v-html="markdown(card.explanation)" />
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
              <button class="primary" @click="forward">
                {{ nextLabel }}<ArrowRight :size="16" />
              </button>
            </div>
          </template>
        </template>
        <details v-if="phase !== 'quiz'" class="fold">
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
