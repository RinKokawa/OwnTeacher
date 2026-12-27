<script setup lang="ts">
import { inlineMarkdown } from '../render'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import {
  ArrowUpRight,
  PanelRightOpen,
  BookOpen,
  Search,
  ChevronDown,
  RefreshCw,
  Plus,
  Undo2,
  LoaderCircle,
} from 'lucide-vue-next'
import { openResource, playVideo, videoProgress } from '../api'
import { progressLabel } from '../playback'
import { readWithTools } from '../reader'
import VideoRing from './VideoRing.vue'
import { autoPlatform, searchShortcuts, type Platform } from '../resources'
import { discover, recommended, maxLinks, type Mode } from '../discovery'
import type { Workspace } from '../workspace'
const { w } = defineProps<{ w: Workspace }>()
const automatic = autoPlatform(Intl.DateTimeFormat().resolvedOptions().timeZone, navigator.language)
const channel = computed(() => (w.platform === 'auto' ? automatic : w.platform))
const saved = computed(() => w.unit?.recommendations?.[channel.value])
const links = computed(() => recommended(w.course!.title, w.unit!, channel.value))
const references = computed(() => links.value.map(link => {
  const video = link.kind === '哔哩哔哩' || link.kind === 'YouTube'
  const progress = video ? videoProgress(w.unitKey, link.url) : undefined
  const hint = progress ? (progress.complete ? '已看完' : '内置播放') + ' · ' + progressLabel(progress) : ''
  return { ...link, video, progress, hint: hint || (video ? '内置播放' : '在阅读窗口打开 · ' + link.url) }
}))
const shortcuts = computed(() => searchShortcuts(w.course!.title, w.unit!, channel.value))
const busy = ref<Mode | null>(null)
const status = ref('')
let request: AbortController | undefined
function cancel() {
  request?.abort()
  request = undefined
  busy.value = null
  status.value = ''
}
watch([() => w.unitKey, channel], cancel, { flush: 'sync' })
onBeforeUnmount(cancel)
async function find(mode: Mode) {
  const item = w.course
  const unit = w.unit
  if (!item || !unit || busy.value) return
  const selected = channel.value
  const job = new AbortController()
  request = job
  busy.value = mode
  status.value = ''
  try {
    const result = await discover(item.title, unit, selected, links.value, mode, job.signal)
    if (job.signal.aborted || w.unit !== unit || selected !== channel.value || item.deletedAt)
      return
    status.value = result.message
    if (!result.batch) return
    unit.recommendations = { ...unit.recommendations, [selected]: result.batch }
    await w.commit(item)
  } catch {
    if (!job.signal.aborted) status.value = '暂时找不到资料，请稍后重试。'
  } finally {
    if (request === job) {
      busy.value = null
      request = undefined
    }
  }
}
function reset() {
  if (!w.unit?.recommendations || !w.course || busy.value) return
  delete w.unit.recommendations[channel.value]
  status.value = ''
  void w.commit(w.course)
}
async function visit(url: string, video?: boolean) {
  try {
    if (video) await playVideo(url, w.unitKey)
    else if (video === false) await readWithTools(w, url)
    else await openResource(url)
  } catch (e) {
    w.toast(String(e))
  }
}
</script>
<template>
  <section class="guide">
    <div class="guide-head">
      <strong>学习资料</strong>
      <div class="guide-actions">
        <button
          v-if="saved"
          :disabled="!!busy"
          title="恢复最初的资料"
          aria-label="恢复最初的资料"
          @click="reset"
        >
          <Undo2 :size="14" />
        </button>
        <button
          v-if="links.length"
          :disabled="!!busy"
          @click="find('replace')"
          title="重新推荐本节资料，不足时用本节关键词检索维基百科"
        >
          <LoaderCircle v-if="busy === 'replace'" class="spin" :size="14" /><RefreshCw
            v-else
            :size="14"
          />换一批
        </button>
        <button
          :disabled="!!busy || links.length >= maxLinks"
          @click="find('append')"
          :title="
            links.length >= maxLinks
              ? '当前资料已满，可以换一批'
              : '保留已有资料，再找更多，不足时用本节关键词检索维基百科'
          "
        >
          <LoaderCircle v-if="busy === 'append'" class="spin" :size="14" /><Plus
            v-else
            :size="15"
          />{{ links.length ? '找更多' : '查找资料' }}
        </button>
        <label class="source-setting">
          <select
            aria-label="视频平台"
            :value="w.platform"
            @change="w.setPlatform(($event.target as HTMLSelectElement).value as Platform)"
          >
            <option value="auto">自动 · {{ automatic === 'bili' ? 'B 站' : 'YouTube' }}</option>
            <option value="bili">哔哩哔哩</option>
            <option value="youtube">YouTube</option></select
          ><ChevronDown :size="14"
        /></label>
      </div>
    </div>
    <p v-if="w.unit?.focus" class="focus" v-html="inlineMarkdown(w.unit.focus)" />
    <p v-else class="focus">先看一个例子，试着用自己的话解释「{{ w.unit?.title }}」。</p>
    <button
      class="reference"
      v-for="link in references"
      :key="w.unitKey + link.url"
      :title="link.hint"
      @click="visit(link.url, link.video)"
    >
      <VideoRing v-if="link.video" :progress="link.progress" />
      <BookOpen v-else :size="17" />
      <span><small>{{ link.kind }}</small>{{ link.title }}</span>
      <PanelRightOpen v-if="!link.video" :size="15" />
    </button>
    <p v-if="busy || status" class="guide-status" role="status">
      {{ busy ? '正在查找本节资料…' : status }}
    </p>
    <div class="source-search" role="group" aria-label="搜索本节主题">
      <Search :size="14" />搜索本节
      <button
        v-for="shortcut in shortcuts"
        :key="shortcut.url"
        :title="shortcut.url"
        @click="visit(shortcut.url)"
      >
        {{ shortcut.label }}<ArrowUpRight :size="13" />
      </button>
    </div>
  </section>
</template>
