import { extensions, labFor, tasks, type GitTask } from './gitTasks.ts'
import { formulaKey } from './latex.ts'
import type { Card, Learning, Lesson, Response, Unit } from './model'

// Preserve objective evidence, not the learner's free-form answers. The planner's
// strengths/gaps summary carries the assessment of open-ended responses.
export function placement(responses: Response[]) {
  return responses.map(({ question, answer, expected }) => ({
    question,
    result: answer == null || !answer.trim() ? '不会' : !expected ? '简答见诊断' : answer.trim() === expected ? '正确' : '错误',
    ...(expected ? { expected } : {}),
  }))
}

const key = (s: string) => s.normalize('NFKC').replace(/[\s`，。？！,?!]/g, '').replace(/\.$/, '')
const command = /\bgit\s+(init|status|add|commit|log|branch|switch|merge|diff|restore)\b/gi
function commands(s: string) {
  return Array.from(s.matchAll(command), match => match[1].toLowerCase() as GitTask)
}
function familiar(course: Lesson) {
  const known = new Set<GitTask>(), gaps = new Set<GitTask>()
  const strengths = course.level?.match(/^已有基础[：:](.*)$/m)?.[1] ?? ''
  for (const clause of strengths.split(/[，,。；;]/)) {
    if (/不会|不熟|未掌握|尚未|不足|不确定|不清楚|不能/.test(clause)) continue
    for (const id of commands(clause)) known.add(id)
    if (/初始化仓库|仓库初始化/.test(clause)) known.add('init')
    if (/查看.*状态/.test(clause)) known.add('status')
    if (/暂存/.test(clause)) known.add('add')
    if (/创建提交|完成提交|首次提交/.test(clause)) known.add('commit')
  }
  for (const evidence of course.profile?.placement ?? []) {
    const answer = commands(evidence.expected ?? '')
    const ids = new Set(answer.length ? answer : commands(evidence.question))
    if (ids.size !== 1 || evidence.result === '简答见诊断') continue
    for (const id of ids) (evidence.result === '正确' ? known : gaps).add(id)
  }
  if (known.has('init') && known.has('status')) known.add('inspect')
  for (const id of gaps) known.delete(id)
  return known
}

export function gitCatalog(course: Lesson, target: Unit) {
  const excluded = familiar(course)
  for (const unit of course.units) {
    if (unit === target) continue
    for (const card of unit.learning?.cards ?? []) {
      const id = labFor(course, unit, card)
      if (id && !card.readingOnly) excluded.add(id)
    }
  }
  const available = (Object.keys(tasks) as GitTask[]).filter(id => !excluded.has(id))
  return '可用实操清单（标识：任务）：\n' + available.map(id => id + '：' + tasks[id].prompt).join('\n')
}

function signature(card: Card, lab?: GitTask) {
  if (lab) return 'git:' + lab
  if (card.formula) return 'formula:' + (formulaKey(card.formula.target) || card.formula.target)
  return 'question:' + key(card.question)
}

// Reserve practiced cards first, including lessons taken out of order. Never move
// an existing card offset: review records and chapter progress depend on it.
export function adaptPractice(course: Lesson, fresh?: { unit: Unit; learning: Learning }) {
  const known = familiar(course)
  const used = new Set((course.profile?.placement ?? []).map(p => 'question:' + key(p.question)))
  const pending: { unit: Unit; card: Card }[] = []
  for (const unit of course.units) {
    const learn = unit.learning
    if (!learn || unit === fresh?.unit) continue
    learn.cards.forEach((card, i) => {
      if (card.readingOnly) return
      if (fresh || card.memory || learn.phase === 'done' || i < learn.cursor || (i === learn.cursor && learn.phase === 'feedback')) {
        const lab = labFor(course, unit, card)
        used.add(signature(card, lab))
      } else pending.push({ unit, card })
    })
  }
  if (fresh) for (const card of fresh.learning.cards) pending.push({ unit: fresh.unit, card })
  for (const { unit, card } of pending) {
    let lab = labFor(course, unit, card)
    if (lab && (known.has(lab) || used.has('git:' + lab))) {
      const alternatives = Object.hasOwn(extensions, lab) ? extensions[lab as keyof typeof extensions] : []
      const next = alternatives.find(id => !used.has('git:' + id))
      if (!next) { card.readingOnly = true; continue }
      lab = next
      card.gitTask = next
      delete card.gitAssisted
      if (!card.options.length) {
        card.question = tasks[next].prompt
        card.explanation = tasks[next].why
      }
    }
    const id = signature(card, lab)
    if (used.has(id)) card.readingOnly = true
    else used.add(id)
  }
  if (fresh) {
    // Newly generated cards have no external references yet.
    fresh.learning.cards = fresh.learning.cards.filter(card => !card.readingOnly)
    return fresh.learning.cards.length > 0
  }
  for (const { unit, card } of pending) {
    const learn = unit.learning!
    if (card.readingOnly && learn.phase === 'quiz' && learn.cards[learn.cursor] === card) learn.phase = 'read'
  }
  return true
}
