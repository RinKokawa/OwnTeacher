<script setup lang="ts">
import { computed, ref } from 'vue'
import { formulaFeedback } from '../formulaFeedback'
import { matchesFormula, typeset } from '../latex'
import { inlineMarkdown } from '../render'
import type { Drill } from '../model'

const { drill } = defineProps<{ drill: Drill }>()
const emit = defineEmits<{ answer: [value?: number | string] }>()
const input = ref(typeof drill.answer === 'string' ? drill.answer : '')
const preview = computed(() => typeset(input.value))
const checked = computed(() => drill.answer !== undefined)
const correct = computed(() => drill.target !== undefined
  ? matchesFormula(String(drill.answer ?? ''), drill.target)
  : drill.answer === drill.correct)
function check() {
  if (input.value.trim()) emit('answer', input.value.trim())
}
</script>

<template>
  <section class="quick-drill" aria-label="随手练">
    <header>随手练 <small>{{ drill.target ? 'LaTeX 手写' : '单选' }}</small></header>
    <div v-html="inlineMarkdown(drill.question)" />
    <form v-if="drill.target" @submit.prevent="check">
      <div class="pair">
        <div><small>目标</small><div class="formula" v-html="typeset(drill.target)" /></div>
        <div><small>你的预览</small><div v-if="preview" class="formula" v-html="preview" />
          <small v-else>{{ input.trim() ? '检查语法' : '待输入' }}</small>
        </div>
      </div>
      <input v-model="input" aria-label="LaTeX 源码" autocomplete="off" spellcheck="false" maxlength="300"
        :readonly="checked && correct" placeholder="输入 LaTeX 源码，无需加 $"
        @input="checked && emit('answer')" />
      <button v-if="!checked || !correct" class="primary" :disabled="!input.trim()">检查公式</button>
    </form>
    <div v-else class="answers">
      <button v-for="(option, i) in drill.options" :key="i" :disabled="checked"
        :class="{ right: checked && drill.correct === i, wrong: drill.answer === i && !correct }"
        @click="emit('answer', i)">
        <b>{{ String.fromCharCode(65 + i) }}</b><span v-html="inlineMarkdown(option)" />
      </button>
    </div>
    <div v-if="checked" role="status" class="result">
      <strong>{{ correct ? '答对了' : drill.target ? '还不一致，修改后再检查' : '正确答案是 ' + String.fromCharCode(65 + drill.correct!) }}</strong>
      <div v-if="drill.target && !correct">{{ formulaFeedback(input, drill.target) }}</div>
      <div v-else v-html="inlineMarkdown(drill.explanation)" />
      <button v-if="correct || drill.options" class="mini" @click="input = ''; emit('answer')">再做一次</button>
    </div>
  </section>
</template>

<style scoped>
.quick-drill { margin: 12px 0; padding: 13px; border: 1px solid var(--rule); border-radius: 14px; line-height: 1.65; overflow-wrap: anywhere; }
header { display: flex; justify-content: space-between; align-items: center; font-weight: 600; margin-bottom: 8px; }
small { display: block; font-weight: 400; color: var(--dim); }
.pair { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 6px; margin: 10px 0; text-align: center; }
.pair > div { background: var(--soft); padding: 6px; border-radius: 8px; }
.pair small + small { margin-top: 16px; }
.formula { overflow-x: auto; }
.formula :deep(.katex-display) { width: max-content; min-width: 100%; margin: 8px 0; padding: 3px; }
input, .answers button { width: 100%; padding: 10px; border: 1px solid var(--rule); border-radius: 8px; }
input { font: 14px Consolas, monospace; }
input:focus { border-color: var(--secondary); }
.primary, .answers button, .mini { margin-top: 8px; font-size: 13px; }
.answers button {
  display: grid;
  grid-template-columns: 1em minmax(0, 1fr);
  align-items: baseline;
  gap: 9px;
  white-space: normal;
  text-align: left;
  line-height: 1.55;
}
.answers button > span { overflow-wrap: anywhere; overflow-x: auto; }
.answers button :deep(code) { white-space: pre-wrap; }
.answers button:hover:not(:disabled) { background: var(--soft); }
.answers button.right { color: var(--success); background: var(--success-bg); opacity: 1; }
.answers button.wrong { color: var(--danger); background: var(--danger-bg); opacity: 1; }
.result { margin-top: 12px; border-top: 1px solid var(--rule); padding-top: 10px; font-size: 13px; }
</style>
