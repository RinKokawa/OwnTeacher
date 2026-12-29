<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { X } from 'lucide-vue-next'
import { dateLabel, type Review } from '../schedule'
import { labFor, tasks } from '../gitTasks'
import { typeset } from '../latex'
import { inlineMarkdown, markdown } from '../render'

// This view deliberately has no workspace actions: looking back is not a review attempt.
const { entry } = defineProps<{ entry: Review }>()
const emit = defineEmits<{ close: [] }>()
const dialog = ref<HTMLDialogElement>()
const { item, card, memory } = entry
const unit = item.units[entry.unit]
// Older Git/LaTeX lessons may have a choice recorded before conversion to practical tasks.
const choice = typeof memory.choice === 'number' && card.options[memory.choice] !== undefined
const id = !choice && labFor(item, unit, card)
const git = id ? tasks[id] : undefined
const formula = choice ? undefined : card.formula
function closeRecap() {
  dialog.value?.close()
  emit('close')
}
onMounted(() => dialog.value?.showModal())
</script>

<template>
  <dialog ref="dialog" class="dialog recap-dialog" aria-labelledby="recap-title" @keydown.stop @cancel.prevent="closeRecap"
    @click.self="closeRecap">
    <div class="recap-content">
      <div class="dialog-head">
        <span>题目回看 · 第 {{ entry.unit + 1 }} 节 · 第 {{ entry.offset + 1 }} 题</span>
        <button type="button" class="icon" aria-label="关闭回看" @click="closeRecap"><X :size="18" /></button>
      </div>
      <h2 id="recap-title" v-html="inlineMarkdown(card.title)" />
      <small>{{ item.title }} · <span v-html="inlineMarkdown(unit.title)" /></small>
      <div class="question" v-html="inlineMarkdown(git?.prompt ?? formula?.prompt ?? card.question)" />
      <div v-if="formula" class="math-display" v-html="typeset(formula.target)" />
      <ol v-else-if="!git" type="A">
        <li v-for="(option, i) in card.options" :key="i">
          <span v-html="inlineMarkdown(option)" /><b v-if="memory.choice === i">上次选择</b>
        </li>
      </ol>
      <details>
        <summary>答案与解析</summary>
        <pre v-if="git">{{ git.hint }}</pre>
        <template v-else-if="formula">
          <p v-if="formula.last">上次写法：<code>{{ formula.last }}</code></p>
          <p>参考写法：<code>{{ formula.target }}</code></p>
        </template>
        <p v-else>正确答案：<span v-html="inlineMarkdown(card.options[card.correct])" /></p>
        <div class="prose" v-html="markdown(git?.why ?? formula?.explanation ?? card.explanation)" />
      </details>
      <details>
        <summary>查看讲义</summary>
        <div class="prose" v-html="markdown(card.body)" />
      </details>
      <small>回看不计入练习次数 · {{ memory.masteredAt != null ? '已斩，不再复习' : '原定复习时间 ' + dateLabel(memory.due) }}</small>
    </div>
  </dialog>
</template>

<style scoped>
.recap-dialog { width: min(92vw, 620px); padding: 0; margin: auto; color: var(--text); border: 0; }
.recap-dialog::backdrop { background: var(--veil); }
.recap-content { padding: 22px 26px; overflow-wrap: anywhere; line-height: 1.65; }
.dialog-head { margin-bottom: 12px; color: var(--secondary); font-size: 13px; }
h2 { font-size: 21px; }
small { color: var(--secondary); display: block; font-size: 13px; }
.question { margin: 20px 0; font-weight: 600; font-size: 16px; }
li { padding: 4px 0; }
li b { margin-left: 10px; color: var(--accent-text); font-size: 12px; }
details { border-top: 1px solid var(--rule); }
summary { cursor: pointer; padding: 12px 0; font-weight: 600; }
pre { background: var(--soft); border-radius: 8px; padding: 12px; white-space: pre-wrap; margin: 0 0 10px; }
.prose { margin-bottom: 16px; }
details + small { margin-top: 10px; }
</style>
