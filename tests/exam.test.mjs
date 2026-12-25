import test from 'node:test'
import assert from 'node:assert/strict'
import { nextChapter, makeExam, answered, passed } from '../src/exam.ts'

function course() {
  const choice = { question: '选第一项', options: ['甲', '乙', '丙'], correct: 0, explanation: '解析' }
  const formula = { prompt: '手写公式', target: 'x^2', explanation: '上标', last: 'x^2', assisted: true }
  return { current: 1, progress: [0, 1], units: [
    { learning: { cards: [choice, { ...choice, formula, memory: { attempts: 2 } }] } },
    { learning: { cards: [{ ...choice, correct: 1 }, choice] } },
  ] }
}

test('chapter navigation stays in the course, including out-of-order completion', () => {
  const c = course()
  assert.equal(nextChapter(c, 1), -1)
  c.progress = [1]
  assert.equal(nextChapter(c, 1), 0)
  assert.equal(makeExam(c), undefined)
  c.progress = [0]
  assert.equal(nextChapter(c, 0), 1)
})

test('exam covers every chapter and does not import hints or mutate review history', () => {
  const c = course(), before = structuredClone(c)
  const exam = makeExam(c)
  assert.deepEqual(exam.questions.map(q => q.unit), [0, 1])
  const [a, b] = exam.questions
  assert.equal('last' in a || 'memory' in a || 'assisted' in a, false)
  assert.equal(answered(a), false)
  a.answer = 'x^{2}'
  b.answer = 0
  assert.ok(exam.questions.every(passed))
  a.answer = 'x_2'
  b.answer = 1
  assert.ok(exam.questions.every(q => !passed(q)))
  assert.deepEqual(c, before)
})

test('retake rotates cards and incomplete legacy material never yields a partial score', () => {
  const c = course()
  c.exam = makeExam(c)
  const repeat = makeExam(c)
  assert.ok(repeat.questions.every((q, i) => q.index !== c.exam.questions[i].index && !answered(q)))
  delete c.units[0].learning
  assert.equal(makeExam(c), undefined)
})
