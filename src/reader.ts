import { effectScope, watchEffect } from 'vue'
import { openReader } from './api'
import type { Workspace } from './workspace'

export type ReaderState = {
  note: string
  title: string
  agent: string
  connected: boolean
  busy: boolean
  error: string
  messages: { role: string; text: string }[]
}

// Only the two local app views share this channel. Keep writes in the main
// workspace so switching chapters never retargets an open reading window.
export async function readWithTools(w: Workspace, url: string) {
  const item = w.course
  if (!item) return
  const index = w.chapter
  const id = crypto.randomUUID()
  const channel = new BroadcastChannel('reader-' + id)
  const scope = effectScope(true)
  const send = () => {
    const state: ReaderState = {
      title: item.units[index].title,
      note: w.notes[item.id] || '',
      agent: w.selection.model || w.selection.provider,
      connected: w.connected && !item.deletedAt,
      busy: !!w.pending[item.id],
      error: w.failures[item.id + '-' + index]?.text || w.saveError,
      messages: item.messages.filter(m => m.unit === index).map(({ role, text }) => ({ role, text })),
    }
    channel.postMessage(state)
  }
  channel.onmessage = async ({ data }) => {
    if (data.type === 'ready') return send()
    if (item.deletedAt) return
    if (data.type === 'note') {
      const ok = await w.editNote(data.text, item.id)
      if (scope.active) channel.postMessage({ saved: ok, version: data.version })
    } else if (data.type === 'ask' && !w.pending[item.id] && w.connected) {
      await w.run('chat', data.text, undefined, { item, index, page: data.page })
    }
  }
  scope.run(() => watchEffect(send))
  try {
    await openReader(url, id, item.id, index)
  } finally {
    scope.stop()
    channel.close()
  }
}
