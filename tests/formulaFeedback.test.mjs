import test from 'node:test'
import assert from 'node:assert/strict'
import { formulaFeedback } from '../src/formulaFeedback.ts'
import { formulaKey, matchesFormula, normalizeFunctionGroups } from '../src/latex.ts'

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

test('logarithm review: accept the original answer and localize real errors', () => {
  const answer = tex`\frac{\log_{10}{(N)}}{M_{total}}`
  const target = answer.replace('{(N)}', '(N)')
  assert.ok(matchesFormula(answer, target))
  assert.ok(matchesFormula(target, answer))
  assert.equal(formulaKey(answer), formulaKey(target))
  assert.equal(normalizeFunctionGroups(answer), target)
  assert.match(formulaFeedback(answer.replace('N', 'R'), target), /第 18 个字符.*把「R」改为「N」/)
  assert.match(formulaFeedback(answer.replace('total', 'totel'), target), /分子正确，检查分母/)
  for (const bad of ['_10', '_2', '^{10}', '_{1O}']) {
    assert.ok(!matchesFormula(answer.replace('_{10}', bad), target))
  }
})

test('nested function and script groups are not arbitrary removable braces', () => {
  for (const [a, b] of [
    [tex`\log_{b_{12}}{{(\sin^2{(x_i)})}}`, tex`\log_{b_{12}}(\sin^2(x_i))`],
    [tex`\sqrt{\frac{\log_{10}{(R)}}{w_{avg}^2}}`, tex`\sqrt{\frac{\log_{10}(R)}{w_{avg}^2}}`],
    [tex`\cos^{2} { (\frac{1}{2}) }`, tex`\cos^2(\frac{1}{2})`],
    [tex`\log_2{(n)}+\ln{(x)}`, tex`\log_2(n)+\ln(x)`],
  ]) assert.ok(matchesFormula(a, b), a)
  assert.ok(!matchesFormula(tex`\frac\sin{(x)}`, tex`\frac\sin(x)`))
  for (const suffix of ['^2',' _i',"'"]) {
    assert.ok(!matchesFormula(tex`\log_{10}{(N)}` + suffix, tex`\log_{10}(N)` + suffix))
  }
  for (const s of [tex`\sin{(x)+(y)}`,tex`\log_{10}{(N)`,tex`\log_10{(N)}`,tex`\sinus{(N)}`])
    assert.equal(normalizeFunctionGroups(s), s)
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
