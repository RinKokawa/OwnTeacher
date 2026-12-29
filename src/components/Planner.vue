<script setup lang="ts">
import { assessmentOption, inlineMarkdown } from '../render'
import { computed, nextTick, ref, watch } from 'vue'
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Clock3,
  LoaderCircle,
  Play,
  SlidersHorizontal,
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
const scrollArea = ref<HTMLElement>()
const editor = ref<HTMLDialogElement>()
const note = ref('')
const revised = ref(false)
const presets = ['降低难度', '提高难度', '增加练习', '缩短周期', '放慢节奏', '偏重实战']
const diagnosis = computed(() => w.plan.level.split('\n').map(line => {
  const match = line.match(/^(已有基础|需要加强|教学策略)：(.+)$/)
  return match ? { label: match[1], body: match[2] } : { label: '', body: line }
}))
async function revise() {
  if (w.planning || !w.connected) return
  await w.generatePlan(note.value)
  if (!w.planError) {
    editor.value?.close()
    note.value = ''
    scrollArea.value?.scrollTo(0, 0)
    revised.value = true
  }
}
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
function randomTopic() {
  const candidates = w.topics.filter(topic => topic !== w.confirmedGoal)
  w.chooseTopic(candidates[Math.floor(Math.random() * candidates.length)])
}
function back() {
  if (w.topics.length) {
    w.resetInterview()
    return
  }
  w.planError = ''
  if (!w.course) w.screen = 'setup'
  else if (!w.requireReview()) w.screen = 'study'
}
function submit() {
  if (w.screen === 'goal') void w.beginAssessment()
  else void w.answer()
}
</script>
<template>
  <section class="planner" :class="w.screen">
    <template v-if="w.screen === 'plan'">
      <div class="plan-scroll" ref="scrollArea" tabindex="0" aria-label="课程计划详情">
        <div class="plan-content">
          <div class="route-heading">
            <span role="status">{{ revised ? '课程计划已更新' : '你的课程计划' }}</span>
            <h1>{{ w.plan.title }}</h1>
            <div class="summary">
              <span><BookOpen :size="15" />{{ w.plan.units.length }} 节课</span
              ><span><CalendarDays :size="15" />{{ w.plan.units.at(-1)?.day }} 天</span
              ><span><Clock3 :size="15" />约 {{ total }} 分钟</span>
            </div>
          </div>
          <div class="insight">
            <strong>你的学习起点</strong>
            <p v-for="(line, i) in diagnosis" :key="i">
              <b v-if="line.label">{{ line.label }}</b><span>{{ line.body }}</span>
            </p>
          </div>
          <ol class="timetable">
            <li v-for="(unit, i) in w.plan.units" :key="i">
              <span class="day">第 {{ unit.day }} 天</span>
              <div>
                <strong v-html="inlineMarkdown(unit.title)" />
                <p v-html="inlineMarkdown(unit.objective)" />
              </div>
              <small>{{ unit.minutes }} 分钟</small>
            </li>
          </ol>
        </div>
      </div>
      <footer class="plan-footer">
        <div class="start-course">
          <button class="previous" :disabled="w.starting" @click="w.screen = 'assess'">
            <ArrowLeft :size="15" />返回修改小测
          </button>
          <button class="outline" :disabled="w.starting" @click="editor?.showModal()">
            <SlidersHorizontal :size="15" />调整计划
          </button>
          <button class="primary" :disabled="w.starting || w.planning" @click="w.start">
            <Play :size="15" fill="currentColor" />开始学习
          </button>
        </div>
      </footer>
      <dialog ref="editor" class="dialog plan-editor" aria-label="调整课程计划"
        @cancel="w.planning && $event.preventDefault()" @close="w.planError = ''">
        <form @submit.prevent="revise">
          <h2>希望怎样调整课程？</h2>
          <div class="presets">
            <button v-for="item in presets" :key="item" type="button" :disabled="w.planning || note.includes(item) || note.length > 590"
              @click="note = note.trim() ? note.trim() + '，' + item : item">{{ item }}</button>
          </div>
          <textarea v-model="note" maxlength="600" autofocus :disabled="w.planning" aria-label="调整要求"
            placeholder="例如：我已学过五十音，请从职场对话开始，每天安排 20 分钟。" />
          <p class="helper">沿用访谈和小测回答。留空可重新规划，生成成功后替换当前计划。</p>
          <p v-if="w.planError" class="error" role="alert">原计划已保留。{{ w.planError }}</p>
          <div class="row" v-if="w.planning">
            <LoaderCircle class="spin" :size="16" />正在调整计划…
            <button type="button" class="outline" @click="cancel(w.draftId)">停止</button>
          </div>
          <div class="row" v-else>
            <button type="button" class="outline" @click="editor?.close()">取消</button>
            <button class="primary" :disabled="!w.connected">重新生成计划</button>
          </div>
        </form>
      </dialog>
    </template>
    <form v-else @submit.prevent="submit">
      <template v-if="w.screen === 'goal'">
        <template v-if="w.topics.length">
          <h1>哪个问题让你好奇？</h1>
          <p class="lead">选一个方向，不计分。也可以在下方自己写。</p>
          <div class="topics" role="group" aria-label="学习方向">
            <label v-for="topic in w.topics" :key="topic">
              <input type="radio" name="topic" :checked="w.confirmedGoal === topic"
                :disabled="w.planning" @change="w.chooseTopic(topic)" />
              {{ topic }}
            </label>
            <button type="button" class="outline" :disabled="w.planning" @click="randomTopic">帮我随机选一个</button>
          </div>
        </template>
        <template v-else>
          <img class="illustration small" src="/reading.svg" alt="" />
          <h1>你想学什么？</h1>
          <p class="lead">还没想好？试试输入“随便学点什么”，让助教给你几个方向。</p>
        </template>
        <textarea
          v-model="w.draft.goal"
          :class="{ compact: w.topics.length }"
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
          <h1 aria-live="polite" v-html="inlineMarkdown(w.activeQuestion.question)" />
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
                <b>{{ String.fromCharCode(65 + i) }}</b><span v-html="assessmentOption(w.activeQuestion.question, opt)" />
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
          w.interviewing ? '正在了解你的学习需求…' : w.screen === 'goal' ? '正在根据目标准备小测…' : '正在分析回答，安排课程…'
        }}
        <button type="button" @click="cancel(w.draftId)">
          <Square :size="11" fill="currentColor" />停止
        </button>
      </div>
      <div v-else-if="w.screen === 'goal'" class="row actions">
        <button class="outline" type="button" @click="back"><ArrowLeft :size="16" />返回</button>
        <button v-if="!w.interview.length && !w.topics.length" type="button" class="outline"
          :disabled="!w.connected || !w.draft.goal.trim()" @click="w.beginInterview">先聊聊需求</button>
        <button class="primary" :disabled="!w.connected || !w.draft.goal.trim() || (!!w.topics.length && !w.confirmedGoal)">
          {{ w.confirmedGoal ? '开始小测' : '继续' }}<ArrowRight :size="16" />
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
.topics { display: grid; gap: 7px; margin-bottom: 12px; }
.topics label { display: flex; align-items: center; gap: 10px; text-align: left; font-size: 14px; line-height: 1.5; padding: 10px 12px; border: 1px solid var(--border); border-radius: 10px; cursor: pointer; }
.topics label:has(:checked), .topics label:hover { border-color: currentColor; }
.topics input { width: 16px; height: 16px; flex: none; margin: 0; accent-color: currentColor; }
.topics button { justify-self: center; }
.planner textarea.compact { height: 68px; padding: 9px 12px; }
.interview { margin: 18px 0; text-align: left; font-size: 14px; line-height: 1.6; }
.interview p { color: var(--secondary); font-size: 13px; }
.interview label { display: block; margin-top: 12px; }
.interview textarea { height: 64px; margin-top: 5px; padding: 8px 12px; }
</style>
