<script setup lang="ts">
import { computed } from 'vue'
import { decide, profileOf, skills, suggestion } from '../adaptive'
import type { Lesson } from '../model'
import type { Workspace } from '../workspace'
const { course, w } = defineProps<{ course: Lesson; w: Workspace; open: boolean }>()
const points = computed(() => skills(course))
const proposal = computed(() => suggestion(course))
function editPreference(event: Event) {
  course.profile ??= profileOf([])
  course.profile.preference = (event.target as HTMLTextAreaElement).value
  void w.commit(course)
}
function adjust(accept: boolean) {
  const point = proposal.value
  if (!point || !decide(course, point.card, accept)) return
  void w.commit(course)
  w.toast(accept ? '已追加至课程目录末尾' : '已保留原计划')
}
</script>
<template>
  <div v-if="open || proposal" class="profile">
    <section v-if="open">
      <strong>{{ course.title }}</strong>
      <p>{{ points.filter(p => p.state === '已掌握' || p.state === '完全掌握').length }} 已掌握 · {{ points.filter(p => p.state === '薄弱').length }} 薄弱</p>
      <p><b>目标</b>　{{ course.goal }}</p>
      <p style="white-space: pre-line"><b>起点</b>　{{ course.level }}</p>
      <p v-for="q in course.profile?.interview" :key="q.question"><b>{{ q.question }}</b><br />{{ q.answer }}</p>
      <label>当前时间安排与教学偏好
        <textarea :value="course.profile?.preference" maxlength="300" placeholder="例如：每天 20 分钟，先看例子再讲原理" @input="editPreference" />
      </label>
      <small>生成讲义时参考小测题目和答题结果。访谈、偏好和最多 8 个知识点的练习摘要会随教学请求发给助教。</small>
      <p><b>知识点</b> · 连续答对 3 次记为已掌握，答错后转为薄弱。已斩的题不再复习。</p>
      <div v-for="p in points" :key="`${p.chapter}:${p.offset}`" class="point">
        <span>第 {{ p.chapter + 1 }} 节 · {{ p.card.title }}</span><b>{{ p.state }}</b>
        <small v-if="p.card.memory?.masteredAt != null">
          已斩 · {{ p.card.formula?.target ?? p.card.question }}
          <button class="mini" @click="w.restore(course, p.card)">恢复复习</button>
        </small>
        <small v-else-if="p.card.memory">连对 {{ p.card.memory.streak }} 次 · 累计错 {{ p.card.memory.errors }} 次 {{ p.mistake ? ' · 易误选：' + p.mistake : '' }}</small>
      </div>
      <small v-if="!points.length">开始分段学习后，这里会显示各知识点的练习记录。</small>
    </section>
    <aside v-if="proposal" :key="`${proposal.chapter}:${proposal.offset}`">
      第 {{ proposal.chapter + 1 }} 节的「{{ proposal.card.title }}」已答错 {{ proposal.card.memory?.errors }} 次，建议在课程末尾追加 10 分钟补充练习，不改变当前进度。
      <div>
        <button class="outline" @click="adjust(true)">追加补课</button>
        <button class="mini" @click="adjust(false)">保持原计划</button>
      </div>
    </aside>
  </div>
</template>
<style scoped>
.profile { margin: 12px 0 20px; font-size: 14px; line-height: 1.65; overflow-wrap: anywhere; }
section > strong { color: var(--accent-text); font-weight: 600; }
section p { margin: 10px 0; }
section, aside { margin-top: 12px; padding: 14px 18px; background: var(--highlight); border-radius: 12px; }
textarea { margin-top: 6px; display: block; width: 100%; min-height: 65px; border: 1px solid var(--border); padding: 10px; border-radius: 8px; }
.point { display: grid; grid-template-columns: 1fr auto; border-top: 1px solid var(--border); padding: 8px 0; }
small { grid-column: 1 / -1; color: var(--secondary); }
aside div { display: flex; gap: 14px; margin-top: 10px; }
</style>
