import { isTauri } from '@tauri-apps/api/core'
import { HttpBridge } from './http.ts'
import { LocalBridge } from './local.ts'
import { TauriBridge } from './tauri.ts'
import type { Bridge } from './types.ts'

export type { AskRequest, Bridge, UpdateReport, WorkspaceState } from './types.ts'

declare global {
  interface Window {
    /** 部署的后端可在 index.html 里注入，例如 /api；也可用构建变量 VITE_OWNTEACHER_API */
    __OWNTEACHER_API__?: string
  }
}

/** 网页版连接的后端地址；没有配置时返回 null，走浏览器本地预览。 */
export function configuredApi(): string | null {
  const env = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env ?? {}
  const value =
    env.VITE_OWNTEACHER_API ||
    (typeof window !== 'undefined' ? window.__OWNTEACHER_API__ : '') ||
    ''
  return value.trim() ? value.trim() : null
}

function token(): string | null {
  try {
    return localStorage.getItem('ot.token')
  } catch {
    return null
  }
}

/** iOS / Android（包括 iPad 的桌面模式 UA 也会带 Macintosh，但触屏可识别另外处理）。 */
export function isMobilePlatform(userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : ''): boolean {
  return /iPhone|iPad|iPod|Android/i.test(userAgent)
}

export function createBridge(): Bridge {
  if (isTauri()) return new TauriBridge(!isMobilePlatform())
  const api = configuredApi()
  if (api) return new HttpBridge({ baseUrl: api, token })
  return new LocalBridge()
}
