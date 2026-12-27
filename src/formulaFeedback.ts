import { matchesFormula, normalizeFunctionGroups, typeset, unbox } from './latex.ts'

// Locate the two arguments without mistaking nested groups for the fraction bar.
function fraction(s: string) {
  const start = /^\\[dt]?frac\s*/.exec(s)
  if (!start) return
  const args = []
  let i = start[0].length
  for (let n = 0; n < 2; n++) {
    while (/\s/.test(s[i] ?? '')) i++
    if (s[i] !== '{') return
    const from = ++i
    let depth = 1
    while (i < s.length && depth) {
      if (s[i] === '\\') i++
      else if (s[i] === '{') depth++
      else if (s[i] === '}') depth--
      i++
    }
    if (depth) return
    args.push({ value: s.slice(from, i - 1), from })
  }
  if (i === s.length) return args
}

function syntax(s: string, error: unknown) {
  const e = error as { position?: number; message?: string }
  const pos = e.position ?? s.length
  const where = pos < s.length ? `第 ${pos + 1} 个字符附近` : '公式末尾'
  const message = e.message ?? ''
  if (message.includes('Undefined control sequence'))
    return `${where}：不认识命令 ${s.slice(pos).match(/^\\[a-zA-Z]+/)?.[0] ?? s[pos]}，请检查拼写。`
  if (message.includes('Double subscript') || message.includes('Double superscript'))
    return `${where}：同一底数重复使用了 ${s[pos]}。多字符请用 { } 分组，嵌套时把内层写进分组。`
  const opens: number[] = []
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\') i++
    else if (s[i] === '{') opens.push(i)
    else if (s[i] === '}' && opens.pop() === undefined) return `第 ${i + 1} 个字符：多了一个右花括号 }。`
  }
  if (opens.length) return `第 ${opens.at(-1)! + 1} 个字符的 { 没有配对，请在这组内容结束处补上 }。`
  if (message.includes('Expected group after')) return `${where}：${s[pos]} 后缺少内容，请写上标或下标。`
  if (message.includes('end of input') && /\\[dt]?frac\b/.test(s))
    return `${where}：检查分数是否缺少参数，分子和分母各需要一组内容。`
  return `${where}：无法解析「${s.slice(Math.max(0, pos - 6), pos + 8)}」，请检查命令及其参数。`
}

function tokens(s: string) {
  return [...s.matchAll(/\\(?:[a-zA-Z]+|.)|\S/gu)]
}

// Only call a change a fix if it passes the actual grader. Otherwise show a local clue.
export function formulaFeedback(input: string, target: string) {
  const source = unbox(input), goal = unbox(target)
  let problem = ''
  if (!typeset(source, 'html', e => { problem = syntax(source, e) }))
    return problem || '公式无法预览，请检查是否为空或包含不支持的命令。'
  const a = fraction(source), b = fraction(goal)
  let actual = source, expected = goal, label = '', offset = 0
  if (a && b) {
    const top = matchesFormula(a[0].value, b[0].value)
    const bottom = matchesFormula(a[1].value, b[1].value)
    if (!top && !bottom && matchesFormula(a[0].value, b[1].value) && matchesFormula(a[1].value, b[0].value))
      return '分子和分母写反了。把分数命令后的两组内容互换，第一组在上，第二组在下。'
    if (!top || !bottom) {
      const i = top ? 1 : 0
      label = top ? '分子正确，检查分母。' : bottom ? '分母正确，检查分子。' : '分子和分母都有差异，先看分子。'
      actual = a[i].value
      offset = a[i].from
      expected = b[i].value
    }
  }
  // Ignore redundant braces in the diff, but point to the original typed characters.
  const x = tokens(normalizeFunctionGroups(actual, true))
  const y = tokens(normalizeFunctionGroups(expected, true))
  let left = 0, end = x.length, goalEnd = y.length
  while (left < end && x[left][0] === y[left]?.[0]) left++
  while (end > left && goalEnd > left && x[end - 1][0] === y[goalEnd - 1][0]) { end--; goalEnd-- }
  const start = x[left]?.index ?? actual.length
  const stop = end === left ? start : x[end - 1].index! + x[end - 1][0].length
  const found = actual.slice(start, stop)
  const wanted = goalEnd === left ? '' : expected.slice(y[left].index, y[goalEnd - 1].index! + y[goalEnd - 1][0].length)
  const position = offset + start + 1
  const where = position > source.length ? '公式末尾' : `第 ${position} 个字符${found ? '处' : '前'}`
  if (found.length <= 20 && wanted.length <= 20 && (found || wanted) &&
      matchesFormula(source.slice(0, offset + start) + wanted + source.slice(offset + stop), goal)) {
    const fix = !found ? `补上「${wanted}」` : !wanted ? `去掉「${found}」` : `把「${found}」改为「${wanted}」`
    const reason = /[_^]/.test(actual[start - 1] ?? '') && wanted === `{${found}}`
      ? '未分组时只有紧随其后的一个字符属于上下标。' : ''
    return `${label}${where}：${fix}。${reason}`
  }
  if (left === x.length && left === y.length) return `${label}请检查空格是否改变了命令名或文字内容。`
  return `${label}${where}附近，你写的是「${actual.slice(start, start + 12) || '已结束'}」，参考片段是「${expected.slice(y[left]?.index ?? expected.length, (y[left]?.index ?? expected.length) + 12) || '已结束'}」。请对照这部分的分组和符号。`
}
