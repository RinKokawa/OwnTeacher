import type { Engine, Lesson } from './model'
import { createBridge } from './bridge/index.ts'
import type { AskRequest, UpdateReport } from './bridge/index.ts'

export type { AskRequest, UpdateReport } from './bridge/index.ts'

// 所有界面对后端的调用都走这里：桌面版是 Tauri IPC，网页/移动端是 HTTP，本地预览是 localStorage。
export const bridge = createBridge()
/** 是否是 Tauri 桌面外壳（决定窗口按钮、更新检查、数据目录提示是否出现）。 */
export const desktop = bridge.native
/** 是否是 iOS / Android 上的 Tauri 外壳（显示 MiniMax 登录，隐藏本机 CLI 选项）。 */
export const mobile = bridge.mobile
/** 是否有可用的助教通道（本机 CLI 或部署的后端）；浏览器本地预览为 false。 */
export const assistant = bridge.assistant

export const checkUpdates = () => bridge.checkUpdates()
export const openRelease = (source: UpdateReport['source'], tag: string) =>
  bridge.openRelease(source, tag)

export const loadWorkspace = () => bridge.loadWorkspace()
export const saveLesson = (lesson: Lesson) => bridge.saveLesson(lesson)
export const setTrashed = (item: Lesson, deletedAt: number | null) =>
  bridge.setTrashed(item, deletedAt)
export const readNote = (id: string) => bridge.readNote(id)
export const writeNote = (id: string, body: string) => bridge.writeNote(id, body)

export const ask = (request: AskRequest) => bridge.ask(request)
export const modelList = (provider: Engine) => bridge.modelList(provider)
export const connectProvider = (provider: Engine, apiKey: string) =>
  bridge.connectProvider(provider, apiKey)
export const disconnectProvider = (provider: Engine) => bridge.disconnectProvider(provider)
export const windowAction = (action: string) => bridge.windowAction(action)
export const searchMaterials = (term: string, video: boolean) =>
  bridge.searchMaterials(term, video)
export const openMaterial = (id: string, unit: number, url: string) =>
  bridge.openMaterial(id, unit, url)
export const openResource = (url: string) => bridge.openResource(url)
export const cancel = (id: string) => bridge.cancel(id)
