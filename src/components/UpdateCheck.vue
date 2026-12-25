<script setup lang="ts">
import { computed, ref, watch, onMounted } from 'vue'
import { ExternalLink, X } from 'lucide-vue-next'
import { checkUpdates, openRelease, type UpdateReport } from '../api'
import { version } from '../../package.json'

const props = defineProps<{ blocked: boolean }>()
const dialog = ref<HTMLDialogElement>()
const checking = ref(false)
const pending = ref(false)
const reports = ref<UpdateReport[]>([])
const error = ref('')
const latest = computed(() => reports.value.find(r => r.newer)?.release)
const sources = computed(() => reports.value.filter(r => r.newer && r.release &&
  r.release.tag.replace(/^v/, '') === latest.value?.tag.replace(/^v/, '')))
const title = computed(() => {
  if (latest.value) return `发现新版本 ${latest.value.tag}`
  if (reports.value.every(r => r.error)) return '检查更新失败'
  if (reports.value.some(r => r.error)) return '可用来源未发现新版本'
  if (reports.value.every(r => !r.release)) return '暂无正式版本信息'
  return '当前已是最新版本'
})
async function check(manual = true) {
  if (checking.value) return
  checking.value = true
  error.value = ''
  pending.value = false
  try {
    reports.value = await checkUpdates()
  } catch {
    reports.value = []
    error.value = '无法连接更新服务，请稍后重试。'
  } finally {
    checking.value = false
  }
  if (manual) dialog.value?.showModal()
  else pending.value = !!latest.value
}
watch(() => pending.value && !props.blocked, ready => {
  if (!ready) return
  pending.value = false
  dialog.value?.showModal()
}, { flush: 'post' })
onMounted(() => void check(false))
async function download(row: UpdateReport) {
  if (!row.release) return
  try {
    await openRelease(row.source, row.release.tag)
    error.value = ''
  } catch {
    error.value = '无法打开浏览器，请重试或更换来源。'
  }
}
defineExpose({ check, checking })
</script>
<template>
  <dialog ref="dialog" class="dialog update-dialog" aria-labelledby="update-heading" @keydown.stop>
    <div class="dialog-head">
      <h2 id="update-heading">{{ title }}</h2>
      <button class="icon" title="关闭更新提示" @click="dialog?.close()"><X :size="18" /></button>
    </div>
    <strong>OwnTeacher · 当前版本 v{{ version }}</strong>
    <div class="versions">
      <span v-for="r in reports" :key="r.source">{{ r.source }} · {{ r.error || r.release?.tag || '暂无正式版' }}</span>
    </div>
    <div v-if="latest?.notes" class="release-notes">{{ latest.notes }}</div>
    <p v-if="latest" class="helper">在浏览器中打开发布页，下载对应版本。安装前请先保存并关闭 OwnTeacher。</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <div class="delete-actions">
      <button class="outline" @click="dialog?.close()">{{ latest ? '稍后再说' : '关闭' }}</button>
      <button v-for="(r,i) in sources" :key="r.source" :class="i ? 'outline' : 'primary'" @click="download(r)">
        {{ r.source }} 更新 <ExternalLink :size="14" />
      </button>
    </div>
  </dialog>
</template>
<style scoped>
.update-dialog { margin: auto; border: 0; color: var(--text); font-size: 14px; }
.update-dialog::backdrop { background: var(--veil); backdrop-filter: blur(2px); }
.versions { display: flex; gap: 14px; flex-wrap: wrap; color: var(--secondary); margin: 10px 0; }
.release-notes { padding: 14px; border-radius: 10px; background: var(--soft); max-height: 34vh; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.65; }
.delete-actions { flex-wrap: wrap; }
</style>
