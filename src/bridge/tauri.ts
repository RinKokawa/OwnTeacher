import { invoke } from '@tauri-apps/api/core'
import type { Engine, Lesson } from '../model.ts'
import type { Link } from '../resources.ts'
import type { AskRequest, Bridge, EngineStatus, UpdateReport, WorkspaceState } from './types.ts'

function call<T>(command: string, params: object = {}) {
  const key = (window as Window & { __OWNTEACHER_KEY__?: string }).__OWNTEACHER_KEY__
  return invoke<T>(command, { key, ...params })
}

// Tauri 外壳（桌面或手机）：桌面用和重构前完全相同的 IPC 命令；手机上 native 为 false，
// 不显示自绘标题栏按钮、更新检查和桌面数据目录提示。
export class TauriBridge implements Bridge {
  readonly kind = 'tauri' as const
  readonly native: boolean
  readonly mobile: boolean
  readonly assistant = true

  constructor(native = true) {
    this.native = native
    this.mobile = !native
  }

  loadWorkspace() {
    return call<WorkspaceState>('load_workspace')
  }
  async saveLesson(lesson: Lesson) {
    await call<void>('save_lesson', { lesson })
  }
  async setTrashed(item: Lesson, deletedAt: number | null) {
    await call<void>('set_trashed', { id: item.id, deletedAt })
  }
  readNote(id: string) {
    return call<string>('read_note', { id })
  }
  async writeNote(id: string, body: string) {
    await call<void>('save_note', { id, body })
  }
  ask(request: AskRequest) {
    return call<string>('ask', { request })
  }
  async cancel(id: string) {
    await call<void>('cancel', { id })
  }
  modelList(provider: Engine) {
    return call<string[]>('list_models', { provider })
  }
  connectProvider(provider: Engine, apiKey: string) {
    return call<EngineStatus[]>('connect_provider', { provider, apiKey })
  }
  disconnectProvider(provider: Engine) {
    return call<EngineStatus[]>('disconnect_provider', { provider })
  }
  windowAction(action: string) {
    if (!this.native) return Promise.resolve(false)
    return call<boolean>('window_action', { action })
  }
  checkUpdates() {
    return call<UpdateReport[]>('check_updates')
  }
  async openRelease(source: UpdateReport['source'], tag: string) {
    await call<void>('open_release', { source, tag })
  }
  searchMaterials(term: string, video: boolean) {
    return call<Link[]>('search_materials', { term, video })
  }
  async openMaterial(id: string, unit: number, url: string) {
    await call<void>('open_material', { id, unit, url })
  }
  async openResource(url: string) {
    await call<void>('open_resource', { url })
  }
}
