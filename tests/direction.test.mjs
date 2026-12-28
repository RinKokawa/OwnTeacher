import test from 'node:test'
import assert from 'node:assert/strict'
import { parseDirection } from '../src/adaptive.ts'

test('open goals stop at interest selection, specific goals can advance', () => {
  for (const interview of [true, false]) {
    const { topics, questions } = parseDirection('{"general":true}', interview)
    assert.equal(new Set(topics).size, 6)
    assert.equal(questions.length, 0)
    assert.ok(topics.every(t => t.includes('：') && !t.includes('LaTeX')))
    const choices = ['光', '电', '力', '热']
    assert.deepEqual(parseDirection(JSON.stringify({ topics: choices }), interview).topics, choices)
  }
  assert.deepEqual(parseDirection('{"ready":true}', false), { topics: [], questions: [] })
  assert.equal(parseDirection('{"questions":["用途？","时间？"]}', true).questions.length, 2)
  for (const raw of ['{}', 'bad', '{"topics":["a","a","b","c"]}', '{"topics":[]}', '{"questions":[]}'])
    assert.throws(() => parseDirection(raw, false))
})
