<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { answered, makeExam, passed } from '../exam'
import type { Lesson } from '../model'
import { typeset } from '../latex'
import { formulaFeedback } from '../formulaFeedback'
import { inlineMarkdown } from '../render'

const { course } = defineProps<{ course: Lesson }>()
const emit = defineEmits<{ save: []; top: [] }>()
const exam = computed(() => course.exam)
const question = computed(() => exam.value?.questions[exam.value.cursor])
const open = ref(false)
const results = computed(() => exam.value?.submitted ? exam.value.questions.map(passed) : [])
const score = computed(() => results.value.filter(Boolean).length)
function update() {
  emit('save')
  nextTick(() => emit('top'))
}
function start(retry = false) {
  if (!exam.value || retry || exam.value.questions.length !== course.units.length) course.exam = makeExam(course)
  open.value = true
  update()
}
function move(delta: number) {
  const test = exam.value
  if (!test || test.submitted || !question.value) return
  if (delta > 0 && !answered(question.value)) return
  if (test.cursor + delta === test.questions.length) {
    const missing = test.questions.findIndex(q => !answered(q))
    if (missing < 0) test.submitted = true
    else test.cursor = missing
  } else test.cursor = Math.max(0, test.cursor + delta)
  update()
}
</script>

<template>
  <section class="exam">
    <template v-if="!open">
      <div class="finish-title">全部 {{ course.units.length }} 节已学完</div>
      <h1>{{ course.title }}</h1>
      <p class="focus">综合测试 · 每节抽取 1 道已学练习，共 {{ course.units.length }} 题。交卷后统一评分，不影响复习计划。</p>
      <template v-if="course.units.every(u => u.learning?.cards.length)">
        <p v-if="exam && exam.questions.length === course.units.length">
          {{ exam.submitted ? `上次答对 ${score} / ${exam.questions.length} 题` : `已作答 ${exam.questions.filter(answered).length} / ${exam.questions.length} 题` }}
        </p>
        <button class="primary study-cta" @click="start()">{{ !exam || exam.questions.length !== course.units.length ? '开始综合测试' : exam.submitted ? '查看测试结果' : '继续综合测试' }}</button>
      </template>
      <p v-else>部分旧章节还没有练习题，请先在这些章节生成练习。</p>
    </template>
    <template v-else-if="exam && question">
      <template v-if="!exam.submitted">
        <div class="chapter-label">综合测试 · 第 {{ exam.cursor + 1 }} / {{ exam.questions.length }} 题 · {{ course.units[question.unit].title }}</div>
        <h2 class="prompt" v-html="inlineMarkdown(question.prompt)" />
        <div v-if="question.target" :key="exam.cursor">
          <div class="pair">
            <div>目标公式<div v-html="typeset(question.target)" /></div>
            <div>实时预览<div v-html="typeset(String(question.answer ?? ''))" /></div>
          </div>
          <input v-model="question.answer" placeholder="输入 LaTeX 源码" aria-label="综合测试公式" maxlength="300" spellcheck="false" autocomplete="off" @change="emit('save')" />
        </div>
        <div v-else class="pick-list exercise">
          <button v-for="(opt, i) in question.options" :key="i" :aria-pressed="question.answer === i" @click="question.answer = i; emit('save')">
            <b>{{ String.fromCharCode(65 + i) }}</b><span v-html="inlineMarkdown(opt)" />
          </button>
        </div>
        <div class="study-actions">
          <button class="outline" v-if="exam.cursor" @click="move(-1)">上一题</button>
          <button class="primary" :disabled="!answered(question)" @click="move(1)">{{ exam.cursor + 1 === exam.questions.length ? '交卷并查看结果' : '下一题' }}</button>
          <button class="mini" @click="open = false; update()">保存并退出</button>
        </div>
      </template>
      <template v-else>
        <div class="chapter-label">综合测试 · {{ course.title }}</div>
        <h1>答对 {{ score }} / {{ results.length }} 题 · {{ Math.round(100 * score / results.length) }} 分</h1>
        <p>{{ score === results.length ? '本次全部答对。' : '已展开错题，可对照解析复习对应章节。' }}</p>
        <details v-for="(q, i) in exam.questions" :key="i" class="fold" :open="!results[i]">
          <summary>{{ results[i] ? '✓ 正确' : '需复习' }} · 第 {{ q.unit + 1 }} 节 {{ course.units[q.unit].title }}</summary>
          <div class="prose">
            <p v-html="inlineMarkdown(q.prompt)" />
            <p>你的答案：{{ q.target ? q.answer : q.options[Number(q.answer)] }}</p>
            <p v-if="q.target && !results[i]">{{ formulaFeedback(String(q.answer), q.target) }}</p>
            <p>参考答案：{{ q.target ?? q.options[q.correct] }}</p>
            <p v-html="inlineMarkdown(q.explanation)" />
          </div>
        </details>
        <div class="study-actions">
          <button class="primary" @click="start(true)">换一组题重测</button>
          <small>重测将替换本次成绩</small>
          <button class="outline" @click="open = false; emit('top')">返回课程</button>
        </div>
      </template>
    </template>
  </section>
</template>
<style scoped>
.pair {display:grid; grid-template-columns:repeat(auto-fit,minmax(min(190px,100%),1fr)); gap:12px; margin:20px 0}
.pair > div {padding:14px; background:var(--soft); border-radius:12px; font-size:14px; overflow:auto}
.pair :deep(.katex-display) {width:max-content; min-width:100%}
input {width:100%; border:1px solid var(--rule); border-radius:9px; padding:14px; font:16px Consolas,monospace}
input:focus, button[aria-pressed=true] {border-color:var(--ink); background:var(--soft)}
.exam {overflow-wrap:anywhere}
.study-actions {margin-top:20px; flex-wrap:wrap}
</style>
