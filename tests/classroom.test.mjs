import test from 'node:test'
import assert from 'node:assert/strict'
import {
  completed,
  createCourse,
  migrate,
  parseAnswer,
  parsePlan,
  parseQuestions,
} from '../src/model.ts'
const g = { goal: '摄影' }
const raw = {
  title: '建筑摄影',
  level: '能识别光线方向，需要练习透视。',
  units: [
    { day: 1, minutes: 12, title: '透视', objective: '确定消失点', body: 'ignore' },
    { day: 3, minutes: 30, title: '街拍', objective: '能构图' },
  ],
}
test('topic-specific questions are all required before planning; an explicit unknown is valid', () => {
  const questions = [
    '光从哪里来？',
    '怎么判断透视？',
    '什么是逆光？',
    '如何测光？',
    '怎样对焦？',
  ].map((question, i) =>
    i < 3 ? { question, options: ['一', '二', '三'], correct: i, probe: '补充' + i } : { question },
  )
  const responses = parseQuestions(JSON.stringify({ questions }))
  assert.equal(completed([]), false)
  assert.equal(completed(responses), false)
  responses.forEach((r) => (r.answer = null))
  assert.equal(completed(responses), true)
  responses[1].answer = '   '
  assert.equal(completed(responses), false)
  responses[1].answer = '比较线条'
  assert.equal(completed(responses), true)
})
test('reject malformed, missing, duplicated or empty questions', () => {
  for (const questions of [[], ['x', 'y', 'z'], ['x', 'y', 'z', 'x '], ['x', 'y', 'z', ' ']]) {
    assert.throws(() => parseQuestions(JSON.stringify({ questions })))
  }
})
test('the assessed starting point and per-lesson schedule survive course creation', () => {
  const p = parsePlan('计划\n```json\n' + JSON.stringify(raw) + '\n```')
  const a = createCourse('a', p, g),
    b = createCourse('b', p, g)
  assert.equal(a.level, raw.level)
  assert.equal(a.goal, g.goal)
  assert.deepEqual(
    a.units.map((u) => [u.day, u.minutes, u.body]),
    [
      [1, 12, ''],
      [3, 30, ''],
    ],
  )
  a.units[0].body = '讲义'
  assert.equal(b.units[0].body, '')
  assert.equal('responses' in a, false)
})
test('structured diagnoses remain compatible with saved course text', () => {
  const level = { strengths: '辨别光线', gaps: '透视', strategy: '先练构图' }
  const parsed = parsePlan(JSON.stringify({ ...raw, level }))
  assert.equal(createCourse('a', parsed, g).level, '已有基础：辨别光线\n需要加强：透视\n教学策略：先练构图')
  assert.throws(() => parsePlan(JSON.stringify({ ...raw, level: { ...level, gaps: '' } })))
})
test('invalid plans cannot silently turn into default lessons', () => {
  for (const data of [
    {},
    { ...raw, level: '' },
    { ...raw, units: [] },
    { ...raw, units: [{ ...raw.units[0], minutes: 0 }] },
    { ...raw, units: [raw.units[0], raw.units[0]] },
  ]) {
    assert.throws(() => parsePlan(JSON.stringify(data)))
  }
})

test('unused seed content is hidden while personal work is preserved', () => {
  const old = {
    title: '斜抛运动',
    kind: 'flight',
    id: 'a',
    messages: [],
    progress: [],
    favorite: false,
  }
  assert.equal(migrate(old, ''), null)
  assert.equal(migrate(old, '# personal').id, 'a')
  assert.equal(migrate({ ...old, kind: 'custom' }, '').id, 'a')
  assert.equal(
    migrate({ ...old, messages: [{ role: 'user', text: 'why' }] }, '').messages[0].text,
    'why',
  )
  assert.equal(migrate({ ...old, title: 'renamed' }, '').title, 'renamed')
})
test('HTML is separate from normal messages and never launched on parsing', () => {
  const code = '<html><body>run</body></html>'
  const raw = '说明\n```html\r\n' + code + '\r\n```'
  assert.equal(parseAnswer(raw, false).html, undefined)
  assert.equal(parseAnswer(raw, true).html, code)
  assert.equal(parseAnswer(raw, true).text, '说明')
  assert.equal(parseAnswer(code, true).html, code)
  assert.equal(parseAnswer('不完整 <html>', true).html, undefined)
})
