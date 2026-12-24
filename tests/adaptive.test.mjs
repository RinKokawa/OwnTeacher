import test from 'node:test'
import assert from 'node:assert/strict'
import { parseInterview, profileOf, learnerContext, skills, suggestion, decide } from '../src/adaptive.ts'
import { record } from '../src/schedule.ts'
import { migrate } from '../src/model.ts'

function oldCourse() {
  const card = { title: '索引', options: ['零', '一', '二'], correct: 0 }
  return migrate({ current: 0, progress: [0], messages: [{ unit: 0, text: '私密对话' }],
    units: [{ learning: { cards: [card] }, material: '私密摘录' }] }, '')
}

test('访谈校验、去空和档案隔离', () => {
  for (const questions of [[], ['a'], ['a',' a '], [null,'b'], ['a','b','c','d','e']]) {
    assert.throws(() => parseInterview(JSON.stringify({ questions })))
  }
  const draft = parseInterview('```json\n{"questions":["用途？","偏好？"]}\n```')
  draft[1].answer = '  喜欢图示 '
  const profile = profileOf(draft)
  draft[1].answer = '其他'
  assert.equal(learnerContext(profile), '偏好？：喜欢图示')
  assert.equal(learnerContext(undefined, oldCourse()), '')
})

test('旧课知识点独立统计，重载保留错误分布，掌握后答错降级', () => {
  const course = oldCourse()
  const card = skills(course)[0].card
  assert.equal(skills(course)[0].state, '未练习')
  for (const option of [2, 1, 2, 0, 0, 0]) card.memory = record(card, option)
  const [point] = skills(JSON.parse(JSON.stringify(course)))
  assert.equal(point.state, '已掌握')
  assert.equal(point.mistake, '二（2 次）')
  assert.equal(suggestion(course), undefined)
  card.memory = record(card, 2)
  assert.equal(skills(course)[0].state, '薄弱')
  assert.match(learnerContext(undefined, course), /易误选：二（3 次）/)
  assert.doesNotMatch(learnerContext(undefined, course), /私密/)
})

for (const accept of [true, false]) test(`补课需明确决定且不可重复：${accept}`, () => {
  const course = oldCourse()
  const card = skills(course)[0].card
  card.memory = record(card, 1)
  assert.equal(decide(course, card, accept), false)
  card.memory = record(card, 1)
  assert.equal(suggestion(course).card, card)
  assert.equal(course.units.length, 1)
  assert.equal(decide(course, card, accept), true)
  assert.equal(decide(course, card, true), false)
  assert.equal(course.units.length, accept ? 2 : 1)
  assert.equal(course.current, 0)
  assert.deepEqual(course.progress, [0])
  assert.equal(course.messages[0].unit, 0)
  assert.equal(suggestion(JSON.parse(JSON.stringify(course))), undefined)
})
