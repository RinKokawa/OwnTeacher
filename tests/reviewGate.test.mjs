import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

// Exercise the actual navigation methods with the browser storage adapter, never the desktop database.
let vite, useWorkspace
before(async () => {
  globalThis.window = { setTimeout: (fn, ms) => setTimeout(fn, ms).unref() }
  vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true } })
  ;({ useWorkspace } = await vite.ssrLoadModule('/src/workspace.ts'))
})
after(async () => {
  await vite?.close()
  delete globalThis.window
  delete globalThis.localStorage
})

async function start(delays, phase = 'done') {
  const now = Date.now()
  const card = title => ({ title, body: '例子', question: title, options: ['甲', '乙'], correct: 0, explanation: '说明' })
  const lesson = id => ({ id, title: id, goal: '测试', updated: now, current: 0, progress: [], messages: [], units: [
    { title: '上节', learning: { cards: [card('练习一'), card('练习二')], cursor: 0, phase: 'read' } },
    { title: '下节' },
  ] })
  const target = lesson('target'), prior = lesson('prior')
  prior.units[0].learning = { phase, cursor: 0, cards: delays.map((delay, i) => ({
    ...card('旧题' + i), memory: { due: now + delay, first: now - 50000, last: now - 50000, attempts: 1, streak: 1, errors: 0, choice: 0 },
  })) }
  if (phase === 'done') prior.progress = [0]
  globalThis.localStorage = {
    'ot.v2.': JSON.stringify({ current: target.id }),
    'ot.reviewReminder.': new Date().toDateString(),
    'ot.course.target': JSON.stringify(target), 'ot.course.prior': JSON.stringify(prior),
    getItem(k) { return this[k] ?? null }, setItem(k, v) { this[k] = v },
  }
  const w = useWorkspace()
  await w.init()
  assert.equal(w.fatal, '')
  return { w, target: w.sorted.find(x => x.id === target.id), prior: w.sorted.find(x => x.id === prior.id) }
}

test('即使曾关闭提醒也先复习；切换课程保留当前题与解析，清空队列再去指定章节', async () => {
  const { w, target } = await start([-2000, -1000, 600000])
  assert.equal(w.overview, false)
  assert.equal(w.review.offset, 0)
  const current = w.review
  w.showOverview()
  w.select(target, 1)
  assert.equal(w.review, current)
  assert.equal(target.current, 0)
  w.respond(0)
  w.select(target, 1)
  assert.equal(w.review.answered, true)
  w.advance()
  assert.equal(w.review.offset, 1)
  w.respond(0)
  w.advance()
  assert.equal(w.review, null)
  assert.equal(w.chapter, 1)
  assert.equal(w.currentId, target.id)
  assert.equal(w.daily.due.length, 0)
})

test('新建课程必须等到期复习完成；斩后继续新建流程', async () => {
  const { w } = await start([-1000])
  w.showOverview()
  w.newCourse()
  assert.equal(w.screen, 'study')
  assert.equal(w.overview, false)
  w.slash()
  assert.equal(w.screen, 'goal')
  assert.equal(w.review, null)
})

test('未到期不拦截；中途到期不会打断作答，下一段前先复习', async () => {
  const { w, prior, target } = await start([600000])
  assert.equal(w.overview, true)
  w.select(target)
  w.practice()
  prior.units[0].learning.cards[0].memory.due = Date.now() - 1
  w.refreshClock()
  assert.equal(w.review, null)
  w.respond(0)
  assert.equal(w.unit.learning.phase, 'feedback')
  w.advance()
  assert.equal(w.currentId, prior.id)
  w.respond(0)
  w.advance()
  assert.equal(w.currentId, target.id)
  assert.equal(w.unit.learning.cursor, 1)
  assert.equal(w.unit.learning.phase, 'read')
})

test('读讲义时到期，进入练习前先复习；答错的题按原间隔再练', async () => {
  const { w, prior, target } = await start([600000])
  w.select(target)
  prior.units[0].learning.cards[0].memory.due = Date.now() - 1
  w.practice()
  assert.equal(w.review.id, prior.id)
  w.respond(1)
  w.advance()
  assert.equal(w.review, null)
  assert.equal(w.unit.learning.phase, 'read')
  assert.equal(w.daily.upcoming.length, 1)
  w.newCourse()
  assert.equal(w.screen, 'goal')
})
