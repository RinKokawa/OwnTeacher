import type { Engine, Lesson } from '../model.ts'
import type { Link } from '../resources.ts'
import type { AskRequest, Bridge, UpdateReport, WorkspaceState } from './types.ts'

export type HttpBridgeOptions = {
  /** 后端地址，例如 https://api.example.com 或同源的 /api */
  baseUrl: string
  /** 返回登录令牌，有值时以 Authorization: Bearer 发送 */
  token?: () => string | null
  /** 测试时可替换 */
  fetch?: typeof fetch
  /** 打开外部链接，默认新标签页 */
  open?: (url: string) => void
}

async function failure(response: Response) {
  let message = ''
  try {
    const data = (await response.json()) as { error?: unknown }
    if (typeof data?.error === 'string') message = data.error
  } catch {
    // 不是 JSON，用状态码兜底
  }
  if (!message) message = `助教服务请求失败（${response.status}）`
  return new Error(message)
}

const RELEASES = {
  GitHub: 'https://github.com/RinKokawa/OwnTeacher/releases/tag/',
  Gitee: 'https://gitee.com/rinkokawa/own-teacher/releases/',
} as const

// 网页版 / 移动端：所有能力经 HTTP 调用部署好的后端，协议见 docs/remote-api.md。
export class HttpBridge implements Bridge {
  readonly kind = 'http' as const
  readonly native = false
  readonly mobile = false
  readonly assistant = true
  private readonly base: string
  private readonly doFetch: typeof fetch
  private readonly token?: () => string | null
  private readonly open: (url: string) => void

  constructor(options: HttpBridgeOptions) {
    this.base = options.baseUrl.replace(/\/+$/, '')
    this.doFetch = options.fetch ?? globalThis.fetch.bind(globalThis)
    this.token = options.token
    this.open = options.open ?? ((url) => window.open(url, '_blank', 'noopener,noreferrer'))
  }

  private async send<T>(method: string, path: string, body?: unknown): Promise<T> {
    const headers: Record<string, string> = {}
    if (body !== undefined) headers['Content-Type'] = 'application/json'
    const token = this.token?.()
    if (token) headers.Authorization = 'Bearer ' + token
    const response = await this.doFetch(this.base + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    if (!response.ok) throw await failure(response)
    const text = await response.text()
    return (text ? JSON.parse(text) : undefined) as T
  }

  private id(value: string) {
    return encodeURIComponent(value)
  }

  loadWorkspace() {
    return this.send<WorkspaceState>('GET', '/workspace')
  }
  async saveLesson(lesson: Lesson) {
    await this.send('PUT', '/lessons/' + this.id(lesson.id), lesson)
  }
  async setTrashed(item: Lesson, deletedAt: number | null) {
    await this.send('POST', '/lessons/' + this.id(item.id) + '/trash', { deletedAt })
  }
  async readNote(id: string) {
    const data = await this.send<{ body?: string }>('GET', '/notes/' + this.id(id))
    return data?.body ?? ''
  }
  async writeNote(id: string, body: string) {
    await this.send('PUT', '/notes/' + this.id(id), { body })
  }
  async ask(request: AskRequest) {
    const data = await this.send<{ text?: string }>('POST', '/ask', request)
    if (typeof data?.text !== 'string') throw new Error('助教服务没有返回内容')
    return data.text
  }
  async cancel(id: string) {
    await this.send('POST', '/cancel', { id })
  }
  async modelList(provider: Engine) {
    const data = await this.send<{ models?: string[] }>('POST', '/models', { provider })
    return Array.isArray(data?.models) ? data.models : []
  }
  connectProvider(): Promise<never> {
    return Promise.reject(new Error('当前服务暂不支持在网页端登录第三方平台'))
  }
  disconnectProvider(): Promise<never> {
    return Promise.reject(new Error('当前服务暂不支持在网页端登录第三方平台'))
  }
  async windowAction() {
    return false
  }
  checkUpdates() {
    return this.send<UpdateReport[]>('GET', '/updates')
  }
  async openRelease(source: UpdateReport['source'], tag: string) {
    const base = RELEASES[source]
    if (!base || !/^v?\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(tag)) throw new Error('版本号无效')
    this.open(base + encodeURIComponent(tag))
  }
  searchMaterials(term: string, video: boolean) {
    return this.send<Link[]>('POST', '/materials/search', { term, video })
  }
  async openMaterial(_id: string, _unit: number, url: string) {
    this.open(url)
  }
  async openResource(url: string) {
    this.open(url)
  }
}
