import test from 'node:test'
import assert from 'node:assert/strict'
import { formulaFeedback } from '../src/formulaFeedback.ts'
import { matchesFormula } from '../src/latex.ts'

const tex = String.raw
const goal = tex`\frac{\sqrt{r^2 + h_{12}}}{\sin(x_0)}`

test('accept redundant grouping around the sine argument without erasing meaningful groups', () => {
  const answer = tex`\frac{\sqrt{r^2+h_{12}}}{\sin{(x_0)}}`
  assert.ok(matchesFormula(answer, goal))
  assert.ok(matchesFormula(goal, answer))
  assert.ok(!matchesFormula(answer.replace('sin','cos'), goal))
  assert.ok(!matchesFormula(answer.replace('_{12}', '_12'), goal))
  assert.ok(!matchesFormula(tex`\sin{(x)}^2`, tex`\sin(x)^2`))
})

test('localize numerator and denominator, including missing grouping', () => {
  assert.match(formulaFeedback(goal.replace('sin','cos'), goal), /分子正确，检查分母.*把「\\cos」改为「\\sin」/)
  assert.match(formulaFeedback(goal.replace('_{12}','_12'), goal), /检查分子.*把「12」改为「\{12\}」/)
  assert.match(formulaFeedback(tex`\frac{b}{a}`,tex`\frac{a}{b}`), /写反/)
  assert.match(formulaFeedback('x_2','x_0'), /第 3 个字符.*「2」改为「0」/)
})

test('explain syntax errors rather than showing the lesson answer', () => {
  assert.match(formulaFeedback('x_{12', 'x_{12}'), /第 3 个字符.*没有配对/)
  assert.match(formulaFeedback('x_0}', 'x_0'), /第 4 个字符.*多了/)
  assert.match(formulaFeedback(tex`\sn(x)`,tex`\sin(x)`), /不认识命令 \\sn/)
  assert.match(formulaFeedback('x_1_2','x_{12}'), /重复使用/)
})
