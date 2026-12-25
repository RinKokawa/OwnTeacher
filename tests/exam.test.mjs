import test from 'node:test'
import assert from 'node:assert/strict'
import { nextChapter, examPlan, examContext, parseExam, answered, passed } from '../src/exam.ts'

function course() {
  const card = (i, errors) => ({title:`技能${i}`, question:`旧题${i}`, options:['甲','乙','丙'], correct:0,
    memory:{errors, streak: errors ? 0 : 3, attempts:4}})
  return {current:1, progress:[0,1], title:'练习', goal:'测试', messages:[], units:[
    { title:'公式', objective:'手写', learning:{cards:[{...card(1,0),formula:{prompt:'手写旧题',target:'x^2',last:'x^2'}}]} },
    { title:'概念', objective:'辨析', learning:{cards:[card(2,0),card(3,2),card(4,0)]} },
  ]}
}
function paper(plan, round = 'A') {
  return plan.map(({type}, i) => ({ slot:i+1, question:`应用${round}${i}`, explanation:'解析',
    ...(type === 'latex' ? {target:`${round}_{${i}}`} : {options:['甲','乙','丙'],correct:0}) }))
}
const raw = questions => JSON.stringify({questions})

test('navigation stays in this course, including out-of-order completion', () => {
  const c = course()
  assert.equal(nextChapter(c,1), -1)
  c.progress = [1]
  assert.equal(nextChapter(c,1), 0)
  const plan = examPlan(c)
  assert.throws(() => parseExam(raw(paper(plan)), c, plan), /学完/)
  c.progress = [0]
  assert.equal(nextChapter(c,0), 1)
})

test('blueprint covers all chapters, prioritizes weak skills and requests integrated new tasks', () => {
  const c = course(), plan = examPlan(c)
  assert.deepEqual(plan.slice(0,2).map(q => q.type), ['latex','choice'])
  assert.equal(plan[2].focus,'技能3')
  assert.deepEqual(plan.slice(-2).map(q => q.section), ['综合实战','综合实战'])
  const data = JSON.parse(examContext(c,plan))
  assert.equal(data.skills[2].errors,2)
  assert.equal(data.slots[0].unit,1)
  assert.equal(data.avoid[0][1],'x^2')
})

test('grade a new paper offline and target last test misses without changing card history', () => {
  const c = course(), before = structuredClone(c.units), plan = examPlan(c)
  const exam = parseExam(raw(paper(plan)),c,plan)
  assert.ok(exam.questions.every(q => !answered(q)))
  for (const q of exam.questions) q.answer = q.target ?? 0
  assert.ok(exam.questions.every(passed))
  exam.questions[0].answer = 'x'
  exam.submitted = true
  c.exam = exam
  assert.equal(examPlan(c)[2].focus, '手写')
  assert.deepEqual(c.units,before)
})

test('incomplete, old, duplicate, wrong-type and malformed papers are rejected without replacement', () => {
  const c = course(), plan = examPlan(c), rows = paper(plan)
  const parse = list => parseExam(raw(list),c,plan)
  assert.throws(() => parse(rows.slice(1)))
  for (const patch of [{target:'x^{2}'},{question:'手写旧题'},{target:'\\frac{'},{target:undefined},{slot:2},{question:rows[1].question}]) {
    assert.throws(() => parse([{...rows[0],...patch},...rows.slice(1)]))
  }
  c.exam = parse(rows)
  c.exam = parse(paper(plan,'B'))
  const saved = structuredClone(c.exam)
  assert.throws(() => parse(rows), /重复/)
  assert.deepEqual(c.exam,saved)
})
