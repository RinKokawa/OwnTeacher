import type { Engine, Goal, Lesson, Response, Selection, Task } from '../model.ts'
import type { Link } from '../resources.ts'

export type UpdateReport = {
  source: 'GitHub' | 'Gitee'
  release: { tag: string; notes: string } | null
  error: string | null
  newer: boolean
}

export type EngineStatus = { name: Engine; available: boolean }

export type WorkspaceState = {
  root: string
  lessons: Lesson[]
  engines: EngineStatus[]
}

export type AskRequest = Selection & {
  id: string
  task: Task
  context?: string
  revision?: string
  handwriting?: boolean
  drill?: number
  unit?: number
  responses?: Response[]
} & Partial<Goal>

// 一个 Bridge 就是前端之后的所有后端能力：桌面版走 Tauri IPC，网页版走 HTTP，浏览器预览走 localStorage。
export interface Bridge {
  readonly kind: 'tauri' | 'http' | 'local'
  /** Tauri 桌面外壳：自绘标题栏的窗口按钮、更新检查、数据目录提示只在这时为真。 */
  readonly native: boolean
  /** iOS / Android 上的 Tauri 外壳：能登录第三方平台和对话，但没有桌面窗口功能。 */
  readonly mobile: boolean
  /** 能真正请求 AI 助教（本机 CLI 或云端服务）；浏览器本地预览为 false。 */
  readonly assistant: boolean

  loadWorkspace(): Promise<WorkspaceState>
  saveLesson(lesson: Lesson): Promise<void>
  setTrashed(item: Lesson, deletedAt: number | null): Promise<void>
  readNote(id: string): Promise<string>
  writeNote(id: string, body: string): Promise<void>

  ask(request: AskRequest): Promise<string>
  cancel(id: string): Promise<void>
  modelList(provider: Engine): Promise<string[]>
  /** 登录第三方平台（目前只有 MiniMax 国内站）：平台确认 Key 可用后才保存，返回最新助教列表 */
  connectProvider(provider: Engine, apiKey: string): Promise<EngineStatus[]>
  disconnectProvider(provider: Engine): Promise<EngineStatus[]>

  windowAction(action: string): Promise<boolean>
  checkUpdates(): Promise<UpdateReport[]>
  openRelease(source: UpdateReport['source'], tag: string): Promise<void>

  searchMaterials(term: string, video: boolean): Promise<Link[]>
  openMaterial(id: string, unit: number, url: string): Promise<void>
  openResource(url: string): Promise<void>
}
