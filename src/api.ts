import { reactive } from 'vue'
import { watchedSeconds, nextProgress, type Sample, type Progress } from './playback'
import { Channel, invoke, isTauri } from '@tauri-apps/api/core'
import type { Engine, Lesson, Selection, Task, Goal, Response } from './model'
export const desktop = isTauri()
type Workspace = {
  root: string
  lessons: Lesson[]
  engines: { name: Engine; available: boolean }[]
}
function call<T>(command: string, params: object = {}) {
  const key = (window as Window & { __OWNTEACHER_KEY__?: string }).__OWNTEACHER_KEY__
  return invoke<T>(command, { key, ...params })
}
export type UpdateReport = {
  source: 'GitHub' | 'Gitee'
  release: { tag: string; notes: string } | null
  error: string | null
  newer: boolean
}
export const checkUpdates = () => call<UpdateReport[]>('check_updates')
export const openRelease = (source: UpdateReport['source'], tag: string) =>
  call<void>('open_release', { source, tag })

export async function loadWorkspace(): Promise<Workspace> {
  if (desktop) return call('load_workspace')
  const lessons = Object.keys(localStorage)
    .filter((k) => k.startsWith('ot.course.'))
    .map((k) => JSON.parse(localStorage.getItem(k)!))
  return { root: '浏览器预览 · 数据仅保存在当前浏览器', lessons, engines: [] }
}
export async function saveLesson(lesson: Lesson) {
  if (desktop) return call<void>('save_lesson', { lesson })
  localStorage.setItem('ot.course.' + lesson.id, JSON.stringify(lesson))
}
export async function setTrashed(item: Lesson, deletedAt: number | null) {
  if (desktop) return call<void>('set_trashed', { id: item.id, deletedAt })
  return saveLesson({ ...item, deletedAt })
}
export async function readNote(id: string) {
  return desktop ? call<string>('read_note', { id }) : localStorage.getItem('ot.note.' + id) || ''
}
export async function writeNote(id: string, body: string) {
  if (desktop) return call<void>('save_note', { id, body })
  localStorage.setItem('ot.note.' + id, body)
}
export const ask = (
  request: Selection & {
    id: string
    task: Task
    context?: string
    revision?: string
    handwriting?: boolean
    drill?: number
    page?: string
    unit?: number
    responses?: Response[]
  } & Partial<Goal>,
) => call<string>('ask', { request })
export const modelList = (provider: Engine) =>
  desktop ? call<string[]>('list_models', { provider }) : Promise.resolve<string[]>([])
export const windowAction = (action: string) =>
  desktop ? call<boolean>('window_action', { action }) : Promise.resolve(false)
export const searchMaterials = (term: string, video: boolean) =>
  call<import('./resources').Link[]>('search_materials', { term, video })
export const openMaterial = (id: string, unit: number, url: string) =>
  call<void>('open_material', { id, unit, url })
const records = reactive<Record<string, Progress>>({})
const videoKey = (unit: string, url: string) => 'ot.video.' + unit + ':' + url
function record(key: string): Progress | undefined {
  if (records[key]) return records[key]
  try {
    const saved = localStorage.getItem(key)
    if (saved) return (records[key] = JSON.parse(saved))
  } catch { /* Storage may be unavailable. */ }
}
export function videoProgress(unit: string, url: string) {
  return record(videoKey(unit, url))
}
export async function playVideo(url: string, unit: string) {
  if (!desktop) throw new Error('请在 OwnTeacher 桌面端播放视频')
  const key = videoKey(unit, url)
  const progress = new Channel<Sample>()
  const requestedPart = Number(new URL(url).searchParams.get('p')) || 1
  let previous: Sample | undefined
  progress.onmessage = sample => {
    const { position, duration, part } = sample
    if (position < 0 || duration <= 0 || position > duration || part !== requestedPart) return
    const added = watchedSeconds(previous, sample)
    previous = sample
    const old = record(key)
    if (!added && (!sample.completed || old?.complete) && old?.position === position && old.part === part && old.duration === duration) return
    const saved = nextProgress(old, sample, added)
    records[key] = saved
    try {
      localStorage.setItem(key, JSON.stringify(saved))
    } catch { /* Keep live progress visible when storage is full. */ }
  }
  return call<void>('play_video', { url, progress })
}
export async function openReader(url: string, id: string, course: string, unit: number) {
  if (!desktop) throw new Error('请在 OwnTeacher 桌面端打开阅读资料')
  return call<void>('open_reader', { url, id, course, unit })
}
export async function openResource(url: string) {
  if (desktop) return call<void>('open_resource', { url })
  window.open(url, '_blank', 'noopener,noreferrer')
}
export const cancel = (id: string) => call<void>('cancel', { id })
