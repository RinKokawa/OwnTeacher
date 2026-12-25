import test from 'node:test'
import assert from 'node:assert/strict'
import { parseAnswer } from '../src/model.ts'

function reply(fields) {
  return '讲解\r\n\r\n```practice\r\n' + JSON.stringify({ question: '试一试', explanation: '先写分子', ...fields }) + '\r\n```'
}

test('inline formula drills keep the answer separate from chat text', () => {
  const target = '\\frac{S_2}{S_1}'
  const { text, drill } = parseAnswer(reply({target,answer:target}), false)
  assert.equal(text, '讲解')
  assert.equal(drill.target, target)
  assert.equal(drill.answer, undefined)
})

test('inline choices validate indexes, preserve ordinary Markdown and isolate labs', () => {
  const options = ['分子', '分母', '分数线']
  const raw = reply({options, correct:0})
  assert.deepEqual(parseAnswer(raw,false).drill.options, options)
  assert.equal(parseAnswer(raw,true).drill, undefined)
  const code = '```json\n{"question":"代码示例"}\n```'
  assert.deepEqual(parseAnswer(code,false), {text:code})
  assert.deepEqual(parseAnswer(reply({options,correct:3}),false), {text:'讲解'})
})

test('invalid or truncated cards do not expose answer keys', () => {
  const bad = reply({target:'\\frac{'})
  for (const raw of [bad, bad.slice(0,-3), reply({target:'\\includegraphics{https://example.com/a}'})]) {
    assert.deepEqual(parseAnswer(raw,false), {text:'讲解'})
  }
})
