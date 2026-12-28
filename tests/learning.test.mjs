import test from 'node:test'
import assert from 'node:assert/strict'
import { diagnostic, parseQuestions, parseCards, completed } from '../src/model.ts'
import { mastery, suggestion } from '../src/adaptive.ts'
import { markMastered, restoreReview, schedule, nextTopic, record, reviewProgress } from '../src/schedule.ts'
import { resources, autoPlatform, searchShortcuts } from '../src/resources.ts'
const questions = Array.from({ length: 6 }, (_, i) =>
  i === 4
    ? { question: '解释' }
    : { question: '判断' + i, options: ['甲', '乙', '丙'], correct: 1, probe: '追问' + i },
)
const fixture = (i) => ({
  title: '主题' + i,
  body: '例子' + i,
  question: '应用' + i,
  options: ['甲', '乙', '丙'],
  correct: 1,
  explanation: '原因',
})
const pack = () => parseCards(JSON.stringify({ cards: [fixture(1), fixture(2), fixture(3)] }))
test('add and retract only relevant probes, changing previous answers keeps unrelated work', () => {
  const list = parseQuestions(JSON.stringify({ questions }))
  list.forEach((q) => (q.answer = q.expected || '理解'))
  assert.equal(diagnostic(list).length, 6)
  list[0].answer = null
  list[2].answer = '丙'
  const expanded = diagnostic(list)
  assert.deepEqual(
    expanded.slice(6).map((q) => q.question),
    ['追问0', '追问2'],
  )
  assert.equal(completed(expanded), false)
  expanded[7].answer = '已填'
  expanded[0].answer = '乙'
  const revised = diagnostic(expanded)
  assert.equal(revised.length, 7)
  assert.equal(revised.at(-1).answer, '已填')
  assert.equal(completed(revised), true)
  revised.forEach((q) => (q.answer = null))
  assert.equal(diagnostic(revised).length, 9)
})
test('do not accept a quiz with no explanation, duplicate options, invalid key or very long body', () => {
  for (const diff of [
    { explanation: '' },
    { correct: 3 },
    { correct: -1 },
    { correct: 1.2 },
    { options: ['甲', '乙', '乙'] },
    { body: '长'.repeat(421) },
  ]) {
    assert.throws(() =>
      parseCards(JSON.stringify({ cards: [{ ...fixture(1), ...diff }, fixture(2)] })),
    )
  }
  assert.throws(() =>
    parseQuestions(JSON.stringify({ questions: questions.filter((q) => q.options) })),
  )
})
test('a miss resets the interval and an early retry starts a new streak', () => {
  const card = fixture(1)
  const now = Date.now(),
    day = 86400000
  card.memory = record(card, 1, now)
  assert.equal(card.memory.due, now + day)
  card.memory = record(card, 1, now + day)
  assert.equal(card.memory.due, now + 4 * day)
  card.memory = record(card, 2, now + 4 * day)
  assert.equal(card.memory.due, now + 4 * day + 600000)
  card.memory = record(card, 1, card.memory.due)
  assert.equal(card.memory.due, now + 5 * day + 600000)
  assert.equal(card.memory.attempts, 4)
  assert.equal(card.memory.first, now)
  assert.equal(card.memory.errors, 1)
})
test('review backlog covers all courses, starts with trouble spots and reduces new work', () => {
  const make = (id) => ({
    id,
    current: 0,
    progress: [],
    units: [{ learning: pack() }, { title: '新节' }],
  })
  const a = make('a'),
    b = make('b'),
    now = Date.now()
  const first = a.units[0].learning.cards[0]
  first.memory = record(first, 1, now - 86400000)
  for (const c of b.units[0].learning.cards.slice(0, 2)) c.memory = record(c, 0, now - 600000)
  assert.equal(schedule([a, b], now - 1).due.length, 0)
  const s = schedule(JSON.parse(JSON.stringify([a, b])), now)
  assert.equal(s.due.length, 3)
  assert.equal(s.due[0].item.id, 'b')
  assert.equal(s.quota, 1)
  assert.equal(nextTopic([a, b], b).item, b)
  b.progress = [0]
  assert.equal(nextTopic([a, b], b).unit, 1)
})
test('manual mastery persists, keeps answers intact and only retires the chosen card', () => {
  const now = new Date(2026, 5, 15, 12).getTime()
  const course = { id: 'a', units: [{ learning: pack() }] }
  const [one, two, fresh] = course.units[0].learning.cards
  one.memory = record(one, 0, now - 2000000)
  one.memory = record(one, 0, now - 1000000)
  two.memory = record(two, 1, now - 86400000)
  const old = { ...one.memory }
  markMastered(one, true, now)
  markMastered(fresh, false, now)
  assert.equal(fresh.memory.attempts, 0)
  const copy = JSON.parse(JSON.stringify(course))
  const queue = schedule([copy], now)
  assert.equal(mastery(copy.units[0].learning.cards[0].memory), '完全掌握')
  assert.equal(suggestion(copy), undefined)
  assert.deepEqual(queue.due.map(x => x.offset), [1])
  assert.equal(queue.upcoming.length + queue.weak.length, 0)
  assert.deepEqual(reviewProgress(queue, 'a', now), {done:1,total:2,left:1,courseDone:1,courseLeft:1})
  assert.equal(schedule([copy], now + 365 * 86400000).due.length, 1)
  restoreReview(one)
  assert.deepEqual(one.memory, old)
  assert.equal(schedule([course], now).due.length, 2)
})

test('review progress survives reload, excludes first attempts and counts repeat due cards only once', () => {
  const now = new Date(2026, 5, 15, 12).getTime()
  const day = 86400000
  const a = { id: 'a', units: [{ learning: pack() }] }
  const b = { id: 'b', units: [{ learning: pack() }] }
  const [one, two, fresh] = a.units[0].learning.cards
  const other = b.units[0].learning.cards[0]
  for (const c of [one, two, other]) c.memory = record(c, 1, now - day)
  fresh.memory = record(fresh, 1, now)
  const read = (at = now) => reviewProgress(schedule(JSON.parse(JSON.stringify([a,b])), at), 'a', at)
  assert.deepEqual(read(), {done:0, total:3, left:3, courseDone:0, courseLeft:2})
  one.memory = record(one, 1, now)
  two.memory = record(two, 0, now)
  assert.deepEqual(read(), {done:2, total:3, left:1, courseDone:2, courseLeft:0})
  const later = now + 600000
  assert.deepEqual(read(later), {done:1, total:3, left:2, courseDone:1, courseLeft:1})
  two.memory = record(two, 1, later)
  other.memory = record(other, 1, later)
  assert.deepEqual(read(later), {done:3, total:3, left:0, courseDone:2, courseLeft:0})
  assert.equal(read(now + day).done, 0)
})
test('video choice, safe search terms, reference guide and independent platform override', () => {
  assert.equal(autoPlatform('Asia/Shanghai', 'en'), 'bili')
  assert.equal(autoPlatform('Europe/Berlin', 'zh-CN'), 'youtube')
  const unit = { title: '助词', keyword: 'は & が' }
  for (const platform of ['bili', 'youtube']) {
    const links = resources('初学日语', unit, platform)
    assert.ok(links[0].url.includes(platform === 'bili' ? 'bilibili' : 'youtube'))
    assert.ok(links.some((l) => l.url.startsWith('https://wordrabbit.jp/grammar/')))
    assert.ok(links.every((link) => !link.kind.includes('搜索')))
    const shortcuts = searchShortcuts('初学日语', unit, platform)
    assert.equal(shortcuts.length, 2)
    assert.equal([...new URL(shortcuts[0].url).searchParams.values()][0], unit.keyword)
  }
  assert.ok(resources('课程', { title: '个人信息与隐私' }, 'bili')[0].url.includes('/video/'))
})
