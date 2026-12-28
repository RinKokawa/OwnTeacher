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
import { desktop, openResource, openMaterial, playVideo, videoProgress, videoRatings, rateVideo, searchMaterials } from '../api'
import { findMaterials, initialTerm, libraryVersion } from '../materials'
import type { Link } from '../resources'
import { progressLabel, ratingKey } from '../playback'
import { readWithTools } from '../reader'
import VideoRing from './VideoRing.vue'
import { autoPlatform, searchShortcuts, type Platform } from '../resources'
import { discover, lookup, recommended, maxLinks, type Mode } from '../discovery'
import type { Workspace } from '../workspace'
const { w } = defineProps<{ w: Workspace }>()
const automatic = autoPlatform(Intl.DateTimeFormat().resolvedOptions().timeZone, navigator.language)
const channel = computed(() => (w.platform === 'auto' ? automatic : w.platform))
const saved = computed(() => w.unit?.recommendations?.[channel.value])
const ratings = computed(() => videoRatings(w.unitKey))
const hidden = computed(() => Object.entries(ratings.value).filter(([, entry]) => entry.rating === 'skip'))
const excluded = (link: Link) => ratings.value[ratingKey(link.url)]?.rating === 'skip'
const links = computed(() => recommended(w.course!.title, w.unit!, channel.value).filter(link => !excluded(link)))
const references = computed(() => links.value.map(link => {
  const video = link.kind === '哔哩哔哩' || link.kind === 'YouTube'
  const progress = video ? videoProgress(w.unitKey, link.url) : undefined
  const hint = progress ? (progress.complete ? '已看完' : '内置播放') + ' · ' + progressLabel(progress) : ''
  return { ...link, video, progress, helpful: ratings.value[ratingKey(link.url)]?.rating === 'helpful', hint: hint || (video ? '内置播放' : '在阅读窗口打开 · ' + link.url) }
}))
const shortcuts = computed(() => searchShortcuts(w.course!.title, w.unit!, channel.value))
const busy = ref<Mode | null>(null)
const status = ref('')
const keyword = ref('')
const assist = computed({
  get: () => w.screenMaterials,
  set: (value: boolean) => w.setScreenMaterials(value),
})
const external = ref<Link>()
const dialog = ref<HTMLDialogElement>()
const site = (link: Link) => new URL(link.url).hostname
watch(() => w.unitKey, () => {
  keyword.value = w.unit ? initialTerm(w.unit) : ''
  dialog.value?.close()
  external.value = undefined
}, { immediate: true })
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
  if (desktop && !keyword.value.trim()) { status.value = '请先填写公开关键词。'; return }
  const selected = channel.value
  const job = new AbortController()
  request = job
  busy.value = mode
  status.value = ''
  try {
    const index = w.chapter
    const result = desktop
      ? await findMaterials(item.title, unit, selected, links.value, mode, job.signal, {
          search: searchMaterials, wiki: lookup, exclude: excluded,
          rank: assist.value && w.connected
            ? context => w.rankMaterials(item.id, index, context, job.signal)
            : undefined,
          progress: message => { if (!job.signal.aborted) status.value = message },
        }, keyword.value)
      : await discover(item.title, unit, selected, links.value, mode, job.signal)
    if (job.signal.aborted || w.unit !== unit || selected !== channel.value || item.deletedAt)
      return
    status.value = result.message
    if (!result.batch) return
    unit.recommendations = { ...unit.recommendations, [selected]: result.batch }
    if (!await w.commit(item)) status.value = '资料未保存，请先重试保存。'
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
function visitLink(link: Link & { video: boolean }) {
  if (!link.source || !desktop) return visit(link.url, link.video)
  external.value = link
  dialog.value?.showModal()
}
async function confirmVisit(browser = false) {
  const link = external.value
  dialog.value?.close()
  if (!link || !w.course || !links.value.some(x => x.url === link.url)) return
  if (!browser) return visit(link.url, link.kind === '哔哩哔哩' || link.kind === 'YouTube')
  try { await openMaterial(w.course.id, w.chapter, link.url) }
  catch (e) { w.toast(String(e)) }
}
async function visit(url: string, video?: boolean) {
  try {
    if (video) await playVideo(url, w.unitKey, links.value.find(link => link.url === url)?.title || url)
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
          title="查找新资料，有合适结果时替换原列表"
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
              : '保留已有资料，检索新的网页、视频和资源库条目'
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
    <details v-if="desktop" class="material-options">
      <summary>检索设置 · 网页{{ channel === 'bili' ? '、B 站' : '' }}、Library{{ assist && w.connected ? ' · 助教筛选' : '' }}</summary>
      <label>公开关键词<input v-model="keyword" :disabled="!!busy" maxlength="70" placeholder="输入要搜索的主题" /></label>
      <label><input v-model="assist" type="checkbox" :disabled="!!busy || !w.connected" />助教筛选{{ w.connected ? '' : '（未连接）' }}</label>
      <p>点击查找后，向 360 搜索{{ channel === 'bili' ? '、B 站' : '' }}发送关键词及其变体，必要时查询维基百科。使用本地 Library {{ libraryVersion }} 索引。筛选时助教仅收到课程及本节目标、水平、候选标题和来源，不读取正文。</p>
      <p v-if="saved?.queries?.length">上次检索：{{ saved.queries.join(' → ') }}</p>
    </details>
    <template v-for="link in references" :key="w.unitKey + link.url">
    <button
      class="reference"
      :title="link.hint"
      @click="visitLink(link)"
    >
      <VideoRing v-if="link.video" :progress="link.progress" />
      <BookOpen v-else :size="17" />
      <span
        ><small>{{ link.kind }}{{ link.source ? ' · ' + site(link) : '' }}</small
        >{{ link.title }}<span v-if="link.reason" class="material-reason">{{ link.reason }}</span></span
      >
      <PanelRightOpen v-if="!link.video" :size="15" />
    </button>
    <div v-if="link.video" class="video-rating">
      <button :aria-pressed="link.helpful" @click="rateVideo(w.unitKey, ratingKey(link.url), link.helpful ? 'clear' : 'helpful', link.title)">
        {{ link.helpful ? '✓ 有帮助' : '有帮助' }}
      </button>
      <button title="本节不再推荐这集" @click="rateVideo(w.unitKey, ratingKey(link.url), 'skip', link.title)">不合适</button>
    </div>
    </template>
    <details v-if="hidden.length" class="material-options">
      <summary>本节不再推荐的视频（{{ hidden.length }}）</summary>
      <div v-for="[key, entry] in hidden" :key="key">
        {{ entry.title }}
        <button class="mini" @click="rateVideo(w.unitKey, key, 'clear', entry.title)">撤销</button>
      </div>
    </details>
    <p v-if="busy || status" class="guide-status" role="status">
      {{ status || '正在查找本节资料…' }}
      <button v-if="busy" class="mini" @click="cancel">停止</button>
    </p>
    <dialog ref="dialog" class="material-dialog">
      <template v-if="external">
        <strong>前往外部网站 · {{ site(external) }}</strong>
        <p>{{ external.url }}</p>
        <button class="outline" @click="dialog?.close()">取消</button>
        <button class="outline" @click="confirmVisit(true)">用浏览器打开</button>
        <button class="primary" @click="confirmVisit()">在应用内打开</button>
      </template>
    </dialog>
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
<style scoped>
.material-options, .material-reason { font-size: 12px; color: var(--dim); line-height: 1.7; }
.material-options { margin-bottom: 10px; }
.material-options summary { cursor: pointer; }
.material-options label { display: flex; align-items: center; gap: 8px; margin: 8px 0; }
.material-options input:not([type]) { flex: 1; border: 1px solid var(--border); border-radius: 7px; padding: 6px; color: var(--ink); }
.material-reason { display: block; }
.reference small { white-space: normal; }
.video-rating { display: flex; gap: 12px; margin: 0 0 8px 30px; }
.video-rating button { font-size: 12px; color: var(--dim); padding: 4px; }
.video-rating button:hover, .video-rating button[aria-pressed=true] { color: var(--text); text-decoration: underline; }
.material-dialog { color: var(--text); background: var(--canvas); width: min(480px,90vw); padding: 24px; border-radius: 14px; border: 1px solid var(--rule); overflow-wrap:anywhere; }
.material-dialog::backdrop { background:var(--veil); }
.material-dialog p { margin: 16px 0; color: var(--secondary); }
.material-dialog button { margin-right: 10px; }
</style>
