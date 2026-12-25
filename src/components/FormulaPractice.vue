<script setup lang="ts">
import { computed, ref } from 'vue'
import { formulaFeedback } from '../formulaFeedback'
import { matchesFormula, typeset, type FormulaTask } from '../latex'
const { task } = defineProps<{ task: FormulaTask }>()
const emit = defineEmits<{ answer: [input: string]; assist: [] }>()
const input = ref('')
const preview = computed(() => typeset(input.value))
const error = ref('')
const reveal = ref(false)
function check() {
  if (!input.value.trim()) return
  if (matchesFormula(input.value, task.target)) {
    emit('answer', input.value.trim())
    return
  }
  emit('assist')
  error.value = formulaFeedback(input.value, task.target)
}
</script>
<template>
  <form class="handwriting" @submit.prevent="check">
    <h2 class="prompt">{{ task.prompt }}</h2>
    <div class="pair">
      <section><small>目标公式</small><div v-html="typeset(task.target)" /></section>
      <section><small>实时预览</small><div v-if="preview" v-html="preview" />
        <p v-else>{{ input.trim() ? '检查命令与括号' : '输入后在这里显示' }}</p>
      </section>
    </div>
    <label>手写 LaTeX 源码
      <input v-model="input" placeholder="直接输入公式，不必加 $" autocomplete="off" spellcheck="false"
        maxlength="300" @input="error = ''" />
    </label>
    <p role="status" v-if="error">{{ error }}</p>
    <p v-if="reveal">参考写法：<code>{{ task.target }}</code>　请亲自输入后再检查。</p>
    <div class="buttons">
      <button class="primary" :disabled="!input.trim()">检查公式</button>
      <button v-if="!reveal" type="button" class="mini" @click="emit('assist'); reveal = true">查看参考写法</button>
    </div>
    <small>按公式结构检查，不做代数化简。{{ task.assisted ? '订正完成后，10 分钟再练。' : '看答案或提交错误后需订正，再安排复习。' }}</small>
  </form>
</template>
<style scoped>
.handwriting { margin: 20px 0; }
.pair { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(180px,100%),1fr)); gap: 10px; margin: 16px 0; }
.pair section { background: var(--soft); border-radius: 12px; padding: 12px; min-width: 0; }
.pair section div { overflow-x: auto; font-size: 18px; }
.pair :deep(.katex-display) { min-width: 100%; width: max-content; padding: 4px; }
.pair p { text-align: center; color: var(--dim); margin: 24px 0; }
input { margin: 8px 0 14px; display: block; width: 100%; padding: 14px; border-radius: 9px; border: 1px solid var(--border-hover); font: 16px Consolas, monospace; }
input:focus { border-color: var(--ink); }
p { line-height: 1.7; margin-bottom: 10px; }
[role=status] { color: var(--danger); }
.buttons { display:flex; gap:16px; flex-wrap:wrap; margin-bottom:12px; }
small { color: var(--dim); }
</style>
