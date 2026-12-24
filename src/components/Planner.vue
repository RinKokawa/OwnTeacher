<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Clock3,
  LoaderCircle,
  Play,
  Settings2,
  Square,
  BookOpen,
  RotateCcw,
} from 'lucide-vue-next'
import { cancel } from '../api'
import { engineNames } from '../model'
import type { Workspace } from '../workspace'
import ProviderIcon from './ProviderIcon.vue'
const props = defineProps<{ w: Workspace }>()
defineEmits<{ settings: [] }>()
const w = props.w
const input = ref<HTMLTextAreaElement>()
const questionCount = computed(() => w.questionList.length)
const last = computed(() => w.questionIndex === questionCount.value - 1)
const total = computed(() => w.plan.units.reduce((sum, u) => sum + u.minutes, 0))
const answerText = computed({
  get: () => w.activeQuestion?.answer ?? '',
  set: (value: string) => {
    w.activeQuestion.answer = value
    w.planError = ''
  },
})
watch(
  () => w.questionIndex,
  () => nextTick(() => input.value?.focus()),
)
function back() {
  w.planError = ''
  if (w.course) w.screen = 'study'
  else w.screen = 'setup'
}
function submit() {
  if (w.screen === 'goal') void w.beginAssessment()
  else void w.answer()
}
</script>
<template>
  <section class="planner" :class="w.screen">
    <template v-if="w.screen === 'plan'">
      <div class="route-heading">
        <span>你的课程计划</span>
        <h1>{{ w.plan.title }}</h1>
        <div class="summary">
          <span><BookOpen :size="15" />{{ w.plan.units.length }} 节课</span
          ><span><CalendarDays :size="15" />{{ w.plan.units.at(-1)?.day }} 天</span
          ><span><Clock3 :size="15" />约 {{ total }} 分钟</span>
        </div>
      </div>
      <div class="insight">
        <strong>你的学习起点</strong>
        <p>{{ w.plan.level }}</p>
      </div>
      <ol class="timetable">
        <li v-for="(unit, i) in w.plan.units" :key="i">
          <span class="day">第 {{ unit.day }} 天</span>
          <div>
            <strong>{{ unit.title }}</strong>
            <p>{{ unit.objective }}</p>
          </div>
          <small>{{ unit.minutes }} 分钟</small>
        </li>
      </ol>
      <div class="start-course">
        <button class="primary" :disabled="w.starting" @click="w.start">
          <Play :size="15" fill="currentColor" />开始学习
        </button>
      </div>
    </template>
    <form v-else @submit.prevent="submit">
      <template v-if="w.screen === 'goal'">
        <img class="illustration small" src="/reading.svg" alt="" />
        <h1>你想学什么？</h1>
        <p class="lead">可以先聊聊学习需求，也可以直接开始小测。</p>
        <textarea
          v-model="w.draft.goal"
          autofocus
          maxlength="1500"
          aria-label="学习目标"
          :disabled="w.planning"
          placeholder="我想学会…"
          @keydown.ctrl.enter.prevent="submit"
          @input="w.resetInterview"
        />
        <div v-if="w.interview.length" class="interview">
          <strong>学习访谈 · 选填</strong>
          <p>回答会保存在本课档案，随教学请求发送给助教。请勿填写敏感信息。</p>
          <label v-for="q in w.interview" :key="q.question">
            {{ q.question }}
            <textarea v-model="q.answer" maxlength="240" :disabled="w.planning" placeholder="可以留空" />
          </label>
        </div>
      </template>
      <template v-else-if="w.activeQuestion">
        <div class="question-top">
          <span class="subject" :title="w.draft.goal">{{ w.draft.goal }}</span>
          <span>第 {{ w.questionIndex + 1 }} / {{ questionCount }} 题</span>
        </div>
        <div class="segments" aria-hidden="true">
          <i v-for="n in questionCount" :key="n" :class="{ done: n <= w.questionIndex + 1 }" />
        </div>
        <div class="reveal" :key="w.questionIndex">
          <h1 aria-live="polite">{{ w.activeQuestion.question }}</h1>
          <template v-if="w.activeQuestion.options"
            ><p class="lead">单选 · 选择最合适的答案</p>
            <div class="pick-list">
              <button
                type="button"
                v-for="(opt, i) in w.activeQuestion.options"
                :key="opt"
                :aria-pressed="answerText === opt"
                :disabled="w.planning"
                @click="answerText = opt"
              >
                <b>{{ String.fromCharCode(65 + i) }}</b><span>{{ opt }}</span>
              </button>
            </div></template
          ><template v-else>
            <p class="lead">
              {{
                w.activeQuestion.extra
                  ? '换个例子，再看看这个知识点。'
                  : '简答 · 用自己的话说说看。'
              }}
            </p>
            <textarea
              :key="w.questionIndex"
              ref="input"
              v-model="answerText"
              autofocus
              maxlength="1200"
              aria-label="我的回答"
              :disabled="w.planning"
              :placeholder="
                w.activeQuestion.answer === null
                  ? '已标记为「还不知道」，也可以在这里补充回答。'
                  : '写下你的想法…'
              "
              @keydown.ctrl.enter.prevent="submit"
            />
          </template></div
      ></template>
      <div v-if="w.screen === 'goal' || w.planError" class="plan-tools">
        <button
          type="button"
          class="engine-display"
          :disabled="w.planning"
          @click="$emit('settings')"
        >
          <ProviderIcon :name="w.selection.provider" /><span
            >{{ engineNames[w.selection.provider] }} · {{ w.selection.model || '默认模型' }}</span
          ><Settings2 :size="14" />
        </button>
      </div>
      <p class="error" role="alert" v-if="w.planError">{{ w.planError }}</p>
      <p class="helper" v-else-if="!w.connected">请在桌面版连接已登录的助教后开始小测。</p>
      <div v-if="w.planning" class="working" role="status">
        <LoaderCircle class="spin" :size="17" />{{
          w.interviewing ? '正在准备访谈…' : w.screen === 'goal' ? '正在根据目标准备小测…' : '正在分析回答，安排课程…'
        }}
        <button type="button" @click="cancel(w.draftId)">
          <Square :size="11" fill="currentColor" />停止
        </button>
      </div>
      <div v-else-if="w.screen === 'goal'" class="row actions">
        <button class="outline" type="button" @click="back"><ArrowLeft :size="16" />返回</button>
        <button v-if="!w.interview.length" type="button" class="outline"
          :disabled="!w.connected || !w.draft.goal.trim()" @click="w.beginInterview">先聊聊需求</button>
        <button class="primary" :disabled="!w.connected || !w.draft.goal.trim()">
          开始小测<ArrowRight :size="16" />
        </button>
      </div>
      <div v-else class="question-actions">
        <button type="button" class="previous" @click="w.previousQuestion">
          <ArrowLeft :size="15" />{{ w.questionIndex ? '上一题' : '返回' }}
        </button>
        <button
          type="button"
          class="outline unsure"
          v-if="
            (!answerText.trim() || w.activeQuestion.options) && w.activeQuestion.answer !== null
          "
          @click="w.answer(true)"
        >
          还不知道
        </button>
        <button
          class="primary"
          :disabled="!w.connected || (!answerText.trim() && w.activeQuestion.answer !== null)"
        >
          <template v-if="w.planError"><RotateCcw :size="14" />重试</template>
          <template v-else>{{ last ? '完成小测' : '下一题' }}<ArrowRight :size="15" /></template>
        </button>
      </div>
    </form>
  </section>
</template>
<style scoped>
.interview { margin: 18px 0; text-align: left; font-size: 14px; line-height: 1.6; }
.interview p { color: #696963; font-size: 13px; }
.interview label { display: block; margin-top: 12px; }
.interview textarea { height: 64px; margin-top: 5px; padding: 8px 12px; }
</style>
