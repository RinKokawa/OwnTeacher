import type { Lesson } from '../model.ts'
import type { Bridge, UpdateReport, WorkspaceState } from './types.ts'

function open(url: string) {
  window.open(url, '_blank', 'noopener,noreferrer')
}

// 浏览器本地预览：没有任何后端，数据放 localStorage，不提供助教。
export class LocalBridge implements Bridge {
  readonly kind = 'local' as const
  readonly native = false
  readonly mobile = false
  readonly assistant = false

  async loadWorkspace(): Promise<WorkspaceState> {
    const lessons = Object.keys(localStorage)
      .filter((k) => k.startsWith('ot.course.'))
      .map((k) => JSON.parse(localStorage.getItem(k)!))
    return { root: '浏览器预览 · 数据仅保存在当前浏览器', lessons, engines: [] }
  }
  async saveLesson(lesson: Lesson) {
    localStorage.setItem('ot.course.' + lesson.id, JSON.stringify(lesson))
  }
  setTrashed(item: Lesson, deletedAt: number | null) {
    return this.saveLesson({ ...item, deletedAt })
  }
  async readNote(id: string) {
    return localStorage.getItem('ot.note.' + id) || ''
  }
  async writeNote(id: string, body: string) {
    localStorage.setItem('ot.note.' + id, body)
  }
  ask(): Promise<string> {
    return Promise.reject(new Error('浏览器预览没有连接助教服务'))
  }
  async cancel() {}
  async modelList() {
    return []
  }
  connectProvider(): Promise<never> {
    return Promise.reject(new Error('浏览器预览不支持登录第三方平台'))
  }
  disconnectProvider(): Promise<never> {
    return Promise.reject(new Error('浏览器预览不支持登录第三方平台'))
  }
  async windowAction() {
    return false
  }
  checkUpdates(): Promise<UpdateReport[]> {
    return Promise.reject(new Error('浏览器预览不支持检查更新'))
  }
  async openRelease() {
    throw new Error('浏览器预览不支持检查更新')
  }
  searchMaterials(): Promise<never> {
    return Promise.reject(new Error('浏览器预览不支持检索资料'))
  }
  async openMaterial(_id: string, _unit: number, url: string) {
    open(url)
  }
  async openResource(url: string) {
    open(url)
  }
}
