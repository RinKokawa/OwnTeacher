import type { Card, Lesson, Memory } from './model'

export type Interview = { question: string; answer: string }[]
export type Profile = {
  version: 1
  interview: Interview
  preference: string
  placement?: ReturnType<typeof import('./practice').placement>
}

const generalTopics = [
  '心理学：为什么越想忘记一件事，反而记得越清楚？',
  '物理学：如果地球突然停止自转，会发生什么？',
  '经济学：为什么有些商家宁愿销毁商品也不愿降价？',
  '生物学：为什么人换完牙后通常不能再长出新牙？',
  '计算机科学：计算机怎样用 0 和 1 表示一张照片？',
  '哲学：如果复制出一个拥有你全部记忆的人，那个人还是你吗？',
]

export function parseDirection(raw: string, interview: boolean): { topics: string[]; questions: Interview } {
  const error = Error('助教没有给出有效的学习方向，请重试。')
  let result
  try {
    result = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1))
  } catch { throw error }
  if (result?.general === true) return { topics: [...generalTopics], questions: [] }
  if (Array.isArray(result?.topics)) {
    const topics: string[] = result.topics.map((t: unknown) => typeof t === 'string' ? t.trim() : '')
    if (topics.length < 4 || topics.length > 6 || new Set(topics).size !== topics.length ||
        topics.some(t => !t || t.length > 120)) throw error
    return { topics, questions: [] }
  }
  if (interview) return { topics: [], questions: parseInterview(raw) }
  if (result?.ready !== true || result.topics != null || result.questions != null) throw error
  return { topics: [], questions: [] }
}

export function parseInterview(raw: string): Interview {
  const error = Error('访谈问题不完整，请重试或直接开始小测。')
  let questions: unknown
  try {
    questions = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1))?.questions
  } catch { throw error }
  if (!Array.isArray(questions) || questions.length < 2 || questions.length > 4) throw error
  const seen = new Set<string>()
  return questions.map(q => {
    if (typeof q !== 'string' || !q.trim() || q.length > 120 || seen.has(q.trim())) throw error
    seen.add(q.trim())
    return { question: q.trim(), answer: '' }
  })
}

export function profileOf(answers: Interview): Profile {
  const interview = answers.filter(a => a.answer.trim()).map(a => ({ ...a, answer: a.answer.trim() }))
  return { version: 1, interview, preference: '' }
}

export function mastery(memory?: Memory) {
  if (!memory) return '未练习'
  if (memory.masteredAt != null) return '完全掌握'
  if (!memory.streak) return '薄弱'
  return memory.streak >= 3 ? '已掌握' : '待巩固'
}

export function commonMistake(card: Card) {
  if (card.formula) return ''
  const counts = card.memory?.mistakes
  if (!counts?.length) return ''
  const count = Math.max(...counts)
  return count ? `${card.options[counts.indexOf(count)]}（${count} 次）` : ''
}

// Chapter and card offsets are stable: supplements only append, never reindex.
export function skills(course: Lesson) {
  return course.units.flatMap((unit, chapter) => (unit.learning?.cards ?? []).map((card, offset) => ({
    chapter, offset, card, state: mastery(card.memory), mistake: commonMistake(card),
  })))
}

export function learnerContext(profile?: Profile, course?: Lesson) {
  const points = course ? skills(course).filter(s => s.card.memory && s.card.memory.masteredAt == null)
    .sort((a, b) => (a.card.memory!.streak - b.card.memory!.streak) || b.card.memory!.last - a.card.memory!.last)
    .slice(0, 8).map(({ card, state, mistake }) =>
      `${card.title}：${state}，连对${card.memory!.streak}次，累计错${card.memory!.errors}次${mistake ? '，易误选：' + mistake.slice(0, 60) : ''}`) : []
  return [profile?.preference, ...(profile?.interview ?? []).map(a => `${a.question}：${a.answer}`), ...points]
    .filter(Boolean).join('\n')
}

export function suggestion(course: Lesson) {
  return skills(course).find(({ card, state }) => state === '薄弱' && card.memory!.errors >= 2 && !card.adjustment)
}

export function decide(course: Lesson, card: Card, accept: boolean) {
  if (suggestion(course)?.card !== card) return false
  if (accept) {
    course.units.push({
      title: `补充练习 · ${card.title}`, minutes: 10, body: '',
      objective: `检查「${card.title}」的前置知识，用不同情境解释并验证理解。`,
      focus: card.formula ? `手写 LaTeX 公式，练习「${card.title}」并检查分组。` : `先辨析易错选项「${commonMistake(card)}」，再换一个例子练习。`,
    })
  }
  card.adjustment = accept ? 'added' : 'declined'
  return true
}
