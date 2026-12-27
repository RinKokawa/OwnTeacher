import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const script = readFileSync(new URL('../src-tauri/src/reader.js', import.meta.url), 'utf8')
function article(text, storage = new Map()) {
  const window = {}
  const events = {}
  const highlights = new Map()
  const body = { innerText: '导航与评论', childNodes: [] }
  const node = { parentNode: body }
  body.childNodes.push(node)
  function createRange() {
    return {
      setStart(n, i) { this.startContainer = n; this.startOffset = i },
      setEnd(n, i) { this.endContainer = n; this.endOffset = i },
      cloneRange() { return { ...this } },
      toString() { return text.slice(this.startOffset, this.endOffset) },
    }
  }
  let range
  runInNewContext(script, {
    window, self: window, top: window, location: { pathname: '/lesson', search: '' },
    CSS: { highlights }, Highlight: class extends Array {},
    getSelection: () => ({
      rangeCount: range ? 1 : 0, toString: () => range.toString(),
      getRangeAt: () => range, removeAllRanges() { range = null },
    }),
    localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
    document: {
      body, title: '阅读', hasFocus: () => true, head: { append() {} },
      addEventListener(name, handler) { events[name] = handler },
      createElement: () => ({}), createRange,
      querySelector: sel => sel === 'article' ? { innerText: text } : null,
    },
  })
  events.DOMContentLoaded()
  return {
    read: window.__otRead, highlights,
    select(from, to) {
      range = createRange()
      range.setStart(node, from)
      range.setEnd(node, to)
      events.selectionchange()
    },
  }
}

test('提问只附选区或有长度上限的正文，不包含导航与评论', () => {
  const page = article('动词与助词。' + '字'.repeat(20000))
  assert.equal(page.read('context').split('\n').at(-1).length, 11500)
  page.select(3, 5)
  assert.equal(page.read('selection'), '助词')
  assert.equal(page.read('context'), '阅读\n选中段落：\n助词')
})

test('两类标记能恢复与撤销，原文变化时不标错文字', () => {
  const storage = new Map()
  const page = article('动词与助词', storage)
  assert.match(page.read('highlight'), /选中/)
  page.select(0, 2)
  page.read('highlight')
  page.select(3, 5)
  page.read('underline')
  const restored = article('动词与助词', storage)
  assert.equal(restored.highlights.get('ot-highlight')[0].toString(), '动词')
  assert.equal(restored.highlights.get('ot-underline')[0].toString(), '助词')
  restored.read('undo')
  assert.equal(restored.highlights.get('ot-underline').length, 0)
  assert.equal(article('名词与助词', storage).highlights.get('ot-highlight').length, 0)
})
