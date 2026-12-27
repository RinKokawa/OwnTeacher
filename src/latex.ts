import katex from 'katex'
import type { Lesson, Unit } from './model'

export type FormulaTask = {
  target: string
  prompt: string
  explanation: string
  assisted?: boolean
  last?: string
}

export function teachesLatex(course: Pick<Lesson, 'goal' | 'title'>, unit: Unit) {
  const topic = `${course.title} ${course.goal} ${unit.title} ${unit.objective}`
  // Match formula-writing topics without turning document setup into math drills.
  return /latex/i.test(topic) && /公式|上下标|上标|下标|指数|分数|根号|函数|矩阵|数学|方程|花括号|求和|积分|幂次|开方|math|equation|fraction|superscript|subscript|square root/i.test(topic)
    && !/安装环境|文档类|页眉|参考文献|目录生成/.test(unit.title)
}

export function unbox(input: string) {
  const s = input.trim()
  for (const [left, right] of [['$$','$$'], ['$','$'], ['\\(','\\)'], ['\\[','\\]']]) {
    if (s.startsWith(left) && s.endsWith(right)) return s.slice(left.length, -right.length).trim()
  }
  return s
}

// Compare rendered structure, not a string of commands or algebraic equivalence.
// HTML-only previews omit KaTeX's TeX source annotation.
export function typeset(input: string, output: 'mathml' | 'html' = 'html', onError?: (error: unknown) => void) {
  const source = unbox(input)
  if (!source || source.length > 300 || /[\x00-\x1f]/.test(source)) return ''
  try {
    let blocked = false
    const result = katex.renderToString(source, {
      output, displayMode: true, throwOnError: true, maxExpand: 200, maxSize: 10,
      trust: () => { blocked = true; return false },
      strict: 'error',
    })
    if (blocked) return ''
    if (output === 'html') return result
    const body = result.split('<semantics>')[1]?.split('<annotation')[0] ?? ''
    return /<(mi|mn|mo|mtext|mfrac|msqrt|mroot)>/.test(body) ? body : ''
  } catch (error) {
    onError?.(error)
    return ''
  }
}

// Match TeX commands as whole tokens. Only unwrap a complete parenthesized
// argument following a known function, never a script or an arbitrary MathML row.
const mathFunction = /^\\(?:sin|cos|tan|cot|sec|csc|arcsin|arccos|arctan|sinh|cosh|tanh|coth|ln|log|lg|exp)$/
export function normalizeFunctionGroups(input: string, preserveOffsets = false) {
  if (!input.includes('{') || !input.includes('(') || input.includes('%')) return input
  const tokens = [...input.matchAll(/\\(?:[a-zA-Z]+|.)|\S/gu)]
  const pairs = new Map<number, number>()
  const stack: number[] = []
  const value = (i: number) => tokens[i]?.[0]
  for (let i = 0; i < tokens.length; i++) {
    const token = value(i)
    if (token === '{' || token === '(') stack.push(i)
    if (token === '}' || token === ')') {
      const start = stack.pop()
      if (start === undefined || value(start) !== (token === '}' ? '{' : '(')) return input
      pairs.set(start, i)
    }
  }
  if (stack.length) return input

  const chars = input.split('')
  for (let i = 0; i < tokens.length; i++) {
    if (!mathFunction.test(value(i))) continue
    // An unbraced command argument (e.g. \frac\sin{(x)}) can consume the function.
    if (/^\\[A-Za-z]+$/.test(value(i - 1)) || ['_', '^'].includes(value(i - 1))) continue
    let start = i + 1
    // A script consumes one token or one balanced group, not a run of digits.
    while (value(start) === '_' || value(start) === '^') {
      start++
      start = (value(start) === '{' ? pairs.get(start)! : start) + 1
    }
    if (value(start) !== '{') continue
    const end = pairs.get(start)!
    if (['_', '^', "'"].includes(value(end + 1))) continue
    let inner = start + 1
    while (value(inner) === '{' && pairs.get(inner) === end - (inner - start)) inner++
    if (value(inner) !== '(' || pairs.get(inner) !== end - (inner - start)) continue
    for (let j = start; j < inner; j++) {
      chars[tokens[j].index!] = chars[tokens[pairs.get(j)!].index!] = preserveOffsets ? ' ' : ''
    }
  }
  return chars.join('')
}

// Validate before normalizing so an invalid submission cannot become a valid answer.
export function formulaKey(input: string) {
  const raw = typeset(input, 'mathml')
  if (!raw) return ''
  const normalized = normalizeFunctionGroups(input)
  if (normalized === input) return raw
  const candidate = typeset(normalized, 'mathml')
  // Reject rewrites that move anything across a fraction, script or radical.
  const withoutRows = (s: string) => s.replace(/<\/?mrow>/g, '')
  return withoutRows(raw) === withoutRows(candidate) ? candidate : raw
}

export function matchesFormula(input: string, target: string) {
  const actual = formulaKey(input)
  return !!actual && actual === formulaKey(target)
}

export function makeTask(target: string, prompt: string, explanation: string): FormulaTask {
  const value = unbox(target)
  if (!typeset(value, 'mathml') || !typeset(value)) throw Error('手写题的目标公式无效，请重新生成。')
  return { target: value, prompt, explanation }
}

// Existing lessons retain their original questions, notes, and review history.
export function upgradeExercises(course: Lesson) {
  for (const unit of course.units) {
    if (!unit.learning || !teachesLatex(course, unit)) continue
    for (const [i, card] of unit.learning.cards.entries()) {
      if (card.formula) continue
      const topic = card.title
      let target = '', hint = ''
      if (/分数|分母|分子/.test(topic)) {
        target = i ? '\\frac{x_1+x_2}{2}' : '\\frac{a}{b}'
        hint = '分数命令后，先写分子，再写分母，各用一组花括号。'
      } else if (/根号|平方根/.test(topic)) {
        target = '\\sqrt{x^2+y^2}'
        hint = '把整个被开方的表达式放在同一组花括号中。'
      } else if (/函数|对数|正弦/.test(topic)) {
        target = /对数/.test(topic) ? '\\log_{10}x' : '\\sin x'
        hint = '函数名要用命令表示，而不是连续的变量字母。'
      } else if (/嵌套/.test(topic)) {
        target = 'x_{i^2}'
        hint = '这里的平方属于下标中的 i，而不是底数 x。'
      } else if (/同时|组合|同一/.test(topic) && /标/.test(topic)) {
        target = 'a_{12}^{3}'
        hint = '上标和下标都属于同一个底数，分开写两组。'
      } else if (/下标/.test(topic)) {
        target = 'U_{max}'
        hint = '下标有多个字符，用花括号把它们组合成一个整体。'
      } else if (/上标|指数|花括号/.test(topic)) {
        target = '10^{12}'
        hint = '不分组时，^ 只提升紧随其后的一个字符。'
      } else {
        const examples = Array.from(card.body.matchAll(/\$([^$\n]+)\$/g), m => m[1])
        target = examples.reverse().find(s => /[\\_^]/.test(s) && typeset(s, 'mathml')) ?? ''
        hint = '先写外层结构，再逐个补齐内部表达式。'
      }
      if (target && typeset(target, 'mathml') && typeset(target)) {
        card.formula = makeTask(target, '请手写 LaTeX，还原下面的公式。', hint)
      }
    }
  }
}
