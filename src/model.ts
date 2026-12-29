import { tasks, type GitTask } from './gitTasks.ts'
import { makeTask, type FormulaTask } from './latex.ts'

export const engines = ['pi', 'codex', 'claude', 'qwen', 'agy'] as const
export type Engine = (typeof engines)[number]
export const engineNames = {
  pi: 'pi',
  codex: 'Codex',
  claude: 'Claude Code',
  qwen: 'Qwen Code',
  agy: 'agy',
}
export type Selection = { provider: Engine; model: string }
export type StudyTask = 'teach' | 'chat' | 'lab'
export type Task = 'materials' | 'exam' | 'explore' | 'interview' | 'assess' | 'plan' | StudyTask
export type Response = {
  question: string
  answer: string | null
  options?: string[]
  expected?: string
  probe?: string
  extra?: boolean
}
export type Memory = {
  masteredAt?: number
  masteredInReview?: boolean
  mistakes?: number[]
  due: number
  last: number
  streak: number
  attempts: number
  errors: number
  choice: number | null
  first: number
}
export type Card = {
  title: string
  body: string
  question: string
  options: string[]
  correct: number
  explanation: string
  memory?: Memory
  formula?: FormulaTask
  gitTask?: GitTask
  gitAssisted?: boolean
  readingOnly?: boolean
  adjustment?: 'added' | 'declined'
}
export type Learning = {
  cards: Card[]
  cursor: number
  phase: 'read' | 'quiz' | 'feedback' | 'done'
  legacy: boolean
}

export type Drill = { question: string; explanation: string; answer?: string | number } & (
  | { target: string; options?: never; correct?: never }
  | { options: string[]; correct: number; target?: never }
)
export type Message = {
  drill?: Drill
  role: 'user' | 'assistant'
  text: string
  html?: string | null
  provider?: Engine | null
  model?: string | null
  unit: number
}
export type Unit = {
  recommendations?: import('./discovery').Recommendations | null
  material?: string
  learning?: Learning | null
  keyword?: string
  focus?: string
  day?: number
  title: string
  objective: string
  minutes: number
  body: string
}
export type Outline = { title: string; level: string; units: Unit[] }
export type Goal = { goal: string }
export type Lesson = Outline & {
  exam?: import('./exam').Exam
  profile?: import('./adaptive').Profile
  id: string
  subject: string
  kind: string
  updated: number
  deletedAt?: number | null
  favorite: boolean
  goal: string
  current: number
  progress: number[]
  messages: Message[]
}

export const newGoal = (): Goal => ({ goal: '' })
export const blankUnit = (minutes: number): Unit => ({
  title: '',
  objective: '',
  minutes,
  body: '',
})
export function createCourse(id: string, p: Outline, g: Goal): Lesson {
  return {
    id,
    title: p.title.trim(),
    subject: '自主学习',
    kind: 'course',
    updated: Date.now(),
    goal: g.goal.trim(),
    level: p.level,
    current: 0,
    progress: [],
    favorite: false,
    messages: [],
    units: p.units.map((u) => ({ ...u, title: u.title.trim(), objective: u.objective.trim() })),
  }
}

// Do not display unused examples from 0.1. Never erase the user's original SQLite rows.
export function migrate(item: Lesson, note: string): Lesson | null {
  if (item.units?.length) return item
  const old: Record<string, string> = {
    flight: '斜抛运动',
    circle: '单位圆与三角函数',
    sort: '冒泡排序',
  }
  if (
    old[item.kind] === item.title &&
    !item.favorite &&
    !item.messages.length &&
    !item.progress.length &&
    !note.trim()
  )
    return null
  return {
    ...item,
    goal: item.title,
    level: '自定',
    kind: 'course',
    current: 0,
    progress: [],
    units: [{ ...blankUnit(20), title: item.title, objective: '继续学习' }],
    messages: item.messages.map((m) => ({ ...m, unit: 0 })),
  }
}
function readObject(raw: string, error: Error) {
  try {
    return JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1))
  } catch {
    throw error
  }
}
function text(value: unknown, limit: number, error: Error): string {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > limit) throw error
  return value.trim()
}
function choice(q: { options: unknown; correct: unknown }, err: Error) {
  if (!Array.isArray(q.options) || q.options.length < 3 || q.options.length > 4) throw err
  const options = q.options.map((o) => text(o, 300, err))
  if (
    new Set(options).size !== options.length ||
    typeof q.correct !== 'number' ||
    !Number.isInteger(q.correct) ||
    !options[q.correct]
  )
    throw err
  return { options, correct: q.correct }
}
export function parseQuestions(raw: string): Response[] {
  const err = new Error('小测题型或答案不完整，请重新出题。')
  const items = readObject(raw, err)?.questions
  if (!Array.isArray(items) || items.length < 5 || items.length > 8) throw err
  const questions: Response[] = items.map((q) => {
    const question = text(q?.question, 500, err)
    if (!q.options) return { question, answer: '' }
    const { options, correct } = choice(q, err)
    return {
      question,
      options,
      expected: options[correct],
      probe: text(q.probe, 500, err),
      answer: '',
    }
  })
  const choices = questions.filter((q) => q.options)
  if (
    choices.length < 3 ||
    choices.length === questions.length ||
    new Set(questions.map((q) => q.question)).size !== questions.length
  )
    throw err
  return questions
}
// Probe only gaps. Reuse already entered answers when going back.
export function diagnostic(pool: Response[]): Response[] {
  const core = pool.filter((q) => !q.extra)
  const used = new Set(core.map((q) => q.question))
  const extra: Response[] = []
  for (const q of core) {
    if (q.probe && q.answer !== '' && q.answer !== q.expected && !used.has(q.probe)) {
      extra.push(
        pool.find((p) => p.extra && p.question === q.probe) ?? {
          question: q.probe,
          extra: true,
          answer: '',
        },
      )
      used.add(q.probe)
      if (extra.length === 3) break
    }
  }
  return [...core, ...extra]
}
export function completed(responses: Response[]) {
  return (
    responses.length >= 5 &&
    responses.length <= 11 &&
    responses.every((r) => r.answer === null || !!r.answer.trim())
  )
}
export function parseCards(raw: string, legacy = false, handwriting = false, git = false): Learning {
  const err = new Error('短讲义或配套练习不完整，请重试。')
  const list = readObject(raw, err)?.cards
  if (!Array.isArray(list) || list.length < (git ? 1 : 2) || list.length > (legacy ? 10 : 5)) throw err
  const cards: Card[] = list.map((q) => {
    if (git) {
      const id = q?.gitTask as GitTask
      if (typeof id !== 'string' || !Object.hasOwn(tasks, id)) throw err
      return { title: text(q.title, 100, err), body: text(q.body, 420, err), gitTask: id,
        question: tasks[id].prompt, explanation: tasks[id].why, options: [], correct: -1 }
    }
    return {
      title: text(q?.title, 100, err),
      body: text(q?.body, 420, err),
      question: text(q?.question, 450, err),
      ...(handwriting ? {
        formula: makeTask(text(q.target, 300, err), text(q.question, 450, err), text(q.explanation, 650, err)),
        options: [], correct: -1,
      } : choice(q, err)),
      explanation: text(q.explanation, 650, err),
    }
  })
  if (new Set(cards.map((q) => q.formula?.target ?? q.question)).size !== cards.length) throw err
  return { cards, cursor: 0, phase: 'read', legacy }
}
export function parsePlan(raw: string): Outline {
  const err = new Error('课程安排不完整。小测回答已保留，请重试。')
  const p = readObject(raw, err)
  if (!Array.isArray(p?.units) || !p.units.length || p.units.length > 12) throw err
  let previous = 0
  const units = p.units.map((u: Unit) => {
    const day = Number(u?.day),
      minutes = Number(u?.minutes)
    if (
      !Number.isInteger(day) ||
      day <= previous ||
      day > 90 ||
      (!previous && day !== 1) ||
      !Number.isInteger(minutes) ||
      minutes < 5 ||
      minutes > 90
    )
      throw err
    previous = day
    return {
      day,
      title: text(u.title, 100, err),
      keyword: u.keyword ? text(u.keyword, 70, err) : undefined,
      focus: u.focus ? text(u.focus, 180, err) : undefined,
      objective: text(u.objective, 400, err),
      minutes,
      body: '',
    }
  })
  // Keep the stored course compatible with existing string-based diagnoses.
  const level = typeof p.level === 'string' ? text(p.level, 600, err) : [
    '已有基础：' + text(p.level?.strengths, 180, err),
    '需要加强：' + text(p.level?.gaps, 180, err),
    '教学策略：' + text(p.level?.strategy, 180, err),
  ].join('\n')
  return { title: text(p.title, 100, err), level, units }
}

export function parseAnswer(raw: string, lab: boolean): Pick<Message, 'text' | 'html' | 'drill'> {
  if (!lab) {
    const block = /(?:^|\n)[ \t]*`{3}practice[ \t]*\r?\n([\s\S]*?)\s*`{3}\s*$/i.exec(raw)
    const marker = raw.search(/^[ \t]*`{3}practice[ \t]*\r?$/im)
    if (marker < 0) return { text: raw }
    const intro = raw.slice(0, marker).trim()
    const fallback = { text: intro || '练习格式不完整，请点击「出一道题」重试。' }
    if (!block) return fallback
    try {
      const q = JSON.parse(block[1])
      const err = new Error('练习格式错误')
      const question = text(q.question, 450, err)
      const explanation = text(q.explanation, 650, err)
      const exercise = q.target !== undefined
        ? { target: makeTask(text(q.target, 300, err), question, explanation).target }
        : choice(q, err)
      return { text: intro, drill: { question, explanation, ...exercise } }
    } catch {
      return fallback
    }
  }
  const block = raw.match(/`{3}(?:html|htm)\s*\n([\s\S]+?)\n\s*`{3}/i)
  const doc = block?.[1] ?? raw.match(/(?:<!doctype\s+html\s*>\s*)?<html\b[\s\S]*?<\/html>/i)?.[0]
  if (!doc) return { text: raw + '\n\n未收到完整的 HTML 实验，可以补充要求后重新生成。' }
  return {
    text: raw.replace(block?.[0] ?? doc, '').trim() || '实验已生成，可以打开运行。',
    html: doc.trim(),
  }
}
