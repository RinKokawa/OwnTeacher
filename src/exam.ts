import type { Lesson } from './model'
import { skills } from './adaptive.ts'
import { makeTask, matchesFormula, normalizeFunctionGroups, teachesLatex, typeset, unbox } from './latex.ts'

export function nextChapter(course: Lesson, current: number) {
  const open = (i: number) => !course.progress.includes(i)
  const ahead = course.units.findIndex((_, i) => i > current && open(i))
  return ahead >= 0 ? ahead : course.units.findIndex((_, i) => open(i))
}

type Section = '章节应用' | '针对训练' | '综合实战'
export type ExamQuestion = {
  unit: number
  section?: Section
  focus?: string
  prompt: string
  target?: string
  options: string[]
  correct: number
  explanation: string
  answer: string | number | null
}
type Used = Pick<ExamQuestion, 'prompt' | 'target'>
export type Exam = {
  questions: ExamQuestion[]
  cursor: number
  submitted: boolean
  chapterCount?: number
  previous?: Used[]
}

export function answered(q: ExamQuestion) {
  return q.target ? typeof q.answer === 'string' && !!q.answer.trim()
    : typeof q.answer === 'number' && !!q.options[q.answer]
}
export function passed(q: ExamQuestion) {
  return answered(q) && (q.target ? matchesFormula(String(q.answer), q.target) : q.answer === q.correct)
}

// The app allocates coverage; the tutor writes every question, not the study scheduler.
export function examPlan(course: Lesson) {
  const points = skills(course)
  const misses = course.exam?.submitted ? course.exam.questions.filter(q => !passed(q)) : []
  const slots: { unit: number; section: Section; focus: string; type: string }[] = []
  function add(unit: number, section: Section, focus: string) {
    const chapter = course.units[unit]
    const writing = teachesLatex(course, chapter) || chapter.learning?.cards.some(c => c.formula)
    slots.push({ unit, section, focus, type: writing ? 'latex' : 'choice' })
  }
  course.units.forEach((u, i) => add(i, '章节应用', u.objective || u.title))
  const ranked = points.map(({ card, chapter }) => {
    const m = card.memory
    const risk = !m ? 0 : (!m.streak ? 10 : 0) + (m.errors ? 1 : 0) + 4 * m.errors / Math.max(m.attempts, 1) + 1 / (1 + m.streak)
    return { unit: chapter, focus: card.title, risk }
  }).sort((a, b) => b.risk - a.risk)
  // Cover different struggling chapters before assigning a second task to one of them.
  const struggling = ranked.filter(t => t.risk > 1)
  const distinct = struggling.filter((t, i) => struggling.findIndex(x => x.unit === t.unit) === i)
  const targets = [...misses.map(q => ({ unit: q.unit, focus: q.focus || q.prompt })), ...distinct, ...ranked]
  const seen = new Set<string>()
  for (const { unit, focus } of targets) {
    if (seen.size >= 3) break
    if (!course.units[unit] || seen.has(focus)) continue
    seen.add(focus)
    add(unit, '针对训练', focus)
  }
  const last = course.units.length - 1
  if (last >= 0) {
    const weak = slots.find(s => s.section === '针对训练')?.unit ?? 0
    add(weak, '综合实战', `联系第 ${weak === last ? 1 : last + 1} 节，排查实际工作中的错误并给出正确结果`)
    add(last, '综合实战', '根据学习目标设计新的完整任务，综合运用不同知识点')
  }
  return slots
}

function prior(course: Lesson): Used[] {
  return [...(course.exam?.previous ?? []), ...(course.exam?.questions ?? []).map(({prompt, target}) => ({prompt, target}))]
}
function exercises(course: Lesson): Used[] {
  return skills(course).map(({card}) => ({prompt: card.formula?.prompt ?? card.question, target: card.formula?.target}))
    .concat(course.messages.flatMap(m => m.drill ? [{prompt: m.drill.question, target: m.drill.target}] : []))
}
export function examContext(course: Lesson, plan: ReturnType<typeof examPlan>) {
  return JSON.stringify({
    chapters: course.units.map((u, i) => ({ unit: i + 1, title: u.title, objective: u.objective })),
    skills: skills(course).map(({chapter, card, state, mistake}) => ({
      unit: chapter + 1, name: card.title, state, attempts: card.memory?.attempts,
      errors: card.memory?.errors, streak: card.memory?.streak, mistake: mistake.slice(0, 80),
    })),
    lastTest: course.exam?.submitted ? course.exam.questions.map(q => ({unit: q.unit + 1, focus: q.focus, passed: passed(q)})) : [],
    avoid: [...exercises(course), ...prior(course)].slice(-100).map(q => [q.prompt.slice(0, 120), q.target]),
    slots: plan.map((s, i) => ({...s, slot: i + 1, unit: s.unit + 1})),
  })
}

const key = (s: string) => s.normalize('NFKC').replace(/[\s，。？！,.?!]/g, '')
const formulaKey = (s: string) => typeset(normalizeFunctionGroups(s), 'mathml')
export function parseExam(raw: string, course: Lesson, plan: ReturnType<typeof examPlan>): Exam {
  if (!course.units.length || nextChapter(course, course.current) !== -1) throw Error('请先学完本课所有章节。')
  let rows
  try { rows = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1))?.questions }
  catch { throw Error('助教返回的试卷格式不完整，请重新生成。') }
  if (!Array.isArray(rows) || rows.length !== plan.length) throw Error(`需要 ${plan.length} 题，收到 ${rows?.length ?? 0} 题，请重新生成。`)
  const previous = prior(course)
  const old = [...exercises(course), ...previous]
  // Include historical papers even after they have been replaced.
  const prompts = new Set(old.map(q => key(q.prompt)))
  const formulas = new Set(old.flatMap(q => q.target ? [formulaKey(q.target)] : []))
  const questions = plan.map(({unit, section, focus, type}, i): ExamQuestion => {
    const q = rows[i]
    const invalid = Error(`第 ${i + 1} 题不符合组卷要求，请重新生成。`)
    const duplicate = Error(`第 ${i + 1} 题与已练题或卷内题目重复，请重新生成。`)
    function field(s: unknown, max: number) {
      if (typeof s !== 'string' || !s.trim() || s.length > max) throw invalid
      return s.trim()
    }
    if (q?.slot !== i + 1) throw invalid
    const prompt = field(q.question, 600), explanation = field(q.explanation, 800)
    if (prompts.has(key(prompt))) throw duplicate
    prompts.add(key(prompt))
    const base = { unit, section, focus, prompt, explanation, answer: null }
    if (type === 'latex') {
      const { target } = makeTask(field(q.target, 300), prompt, explanation)
      const signature = formulaKey(target)
      if (formulas.has(signature)) throw duplicate
      if (q.options || (target.includes('\\') && unbox(prompt).includes(target))) throw invalid
      formulas.add(signature)
      return { ...base, target, options: [], correct: -1 }
    }
    if (q.target || !Array.isArray(q.options) || ![3, 4].includes(q.options.length)) throw invalid
    const options: string[] = q.options.map((o: unknown) => field(o, 300))
    if (new Set(options.map(key)).size !== options.length || !Number.isInteger(q.correct) || !options[q.correct]) throw invalid
    return { ...base, options, correct: q.correct }
  })
  return { questions, cursor: 0, submitted: false, chapterCount: course.units.length, previous }
}
