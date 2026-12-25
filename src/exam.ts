import type { Lesson } from './model'
import { matchesFormula } from './latex.ts'

export function nextChapter(course: Lesson, current: number) {
  const open = (i: number) => !course.progress.includes(i)
  const ahead = course.units.findIndex((_, i) => i > current && open(i))
  return ahead >= 0 ? ahead : course.units.findIndex((_, i) => open(i))
}

export type ExamQuestion = {
  unit: number
  index: number
  prompt: string
  target?: string
  options: string[]
  correct: number
  explanation: string
  answer: string | number | null
}
export type Exam = { questions: ExamQuestion[]; cursor: number; submitted: boolean }

// Snapshot only test content, never prior responses, assistance flags or scheduling data.
export function makeExam(course: Lesson): Exam | undefined {
  if (!course.units.length || nextChapter(course, course.current) !== -1) return
  const questions: ExamQuestion[] = []
  for (const [unit, chapter] of course.units.entries()) {
    const cards = chapter.learning?.cards
    if (!cards?.length) return
    const previous = course.exam?.questions[unit]?.index
    const index = previous === undefined ? cards.length - 1 : (previous + 1) % cards.length
    const card = cards[index]
    questions.push({ unit, index, prompt: card.formula?.prompt ?? card.question,
      target: card.formula?.target, options: card.formula ? [] : [...card.options],
      correct: card.correct, explanation: card.formula?.explanation ?? card.explanation, answer: null })
  }
  return { questions, cursor: 0, submitted: false }
}

export function answered(q: ExamQuestion) {
  return q.target ? typeof q.answer === 'string' && !!q.answer.trim()
    : typeof q.answer === 'number' && !!q.options[q.answer]
}
export function passed(q: ExamQuestion) {
  return answered(q) && (q.target ? matchesFormula(String(q.answer), q.target) : q.answer === q.correct)
}
