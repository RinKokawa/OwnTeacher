import assert from 'node:assert/strict'
import test from 'node:test'
import config from '../src-tauri/tauri.conf.json' with { type: 'json' }

test('desktop CSP allows KaTeX positioning attributes independently of Tauri style nonces', () => {
  assert.match(typeset('10^{12}'), /style="top:/)
  assert.match(config.app.security.csp, /(?:^|;)\s*style-src-attr\s+'unsafe-inline'\s*(?:;|$)/)
  assert.ok(!matchesFormula('10_{12}', '10^{12}'))
})
import { matchesFormula, teachesLatex, typeset, upgradeExercises } from '../src/latex.ts'
import { parseCards } from '../src/model.ts'
import { recordFormula } from '../src/schedule.ts'

test('formula checks compare grouped structure without leaking target source', () => {
  assert.ok(matchesFormula('$a^2_{12}$', 'a_{12}^{2}'))
  assert.ok(matchesFormula('\\(x^{2}\\)', 'x^2'))
  assert.ok(!matchesFormula('10^12', '10^{12}'))
  assert.ok(!matchesFormula('x_i^2', 'x_{i^2}'))
  assert.ok(!matchesFormula('\\frac{2}{1}', '\\frac{1}{2}'))
  assert.ok(!matchesFormula('\\sqrt{', '\\sqrt{'))
  assert.doesNotMatch(typeset('x^{23}'), /annotation|x\^/)
  assert.equal(typeset('\\includegraphics{https://example.com/a}'), '')
})

test('handwriting lessons reject multiple choice substitutes and malformed targets', () => {
  const cards = ['\\frac{1}{2}', '\\frac{1}{3}'].map(target => ({title:'分数', question:'还原比值', body:'例子', explanation:'先分子', target}))
  const parse = () => parseCards(JSON.stringify({ cards }), false, true)
  assert.equal(parse().cards[0].formula.target, cards[0].target)
  cards[1].target = '\\frac{'
  assert.throws(parse)
  delete cards[1].target
  Object.assign(cards[1], { options:['a','b','c'],correct:1 })
  assert.throws(parse)
})

test('upgrade preserves completed exercises and tracks independent typing separately', () => {
  const card = {title:'省略花括号时的作用范围', body:'上标', options:['a','b','c'],correct:1,
    memory:{choice:1,streak:3,first:1,attempts:3,errors:0}}
  const unit = { title:'上下标练习', objective:'手写公式', learning:{phase:'done',cards:[card]} }
  const course = {title:'LaTeX',goal:'工作需要',units:[unit],progress:[0]}
  assert.equal(teachesLatex({title:'物理',goal:'力学'},unit),false)
  upgradeExercises(course)
  assert.equal(card.formula.target,'10^{12}')
  assert.equal(card.memory.attempts,3)
  assert.deepEqual(course.progress,[0])
  const first = recordFormula(card,true,100)
  assert.equal(first.streak,1)
  assert.equal(first.first,1)
  assert.equal(first.choice,null)
  card.memory = first
  assert.equal(recordFormula(card,false,1000).due,601000)
  assert.equal(recordFormula(card,true,1000).streak,2)
})
