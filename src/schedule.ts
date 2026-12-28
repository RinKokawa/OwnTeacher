import type { Card, Lesson, Memory } from './model'
const DAY = 86400000
const days = [1, 3, 7, 14, 30, 60]
export function record(card: Card, choice: number, now = Date.now()): Memory {
  if (!Number.isInteger(choice) || !card.options[choice]) throw new Error('选项无效')
  return outcome(card, choice, choice === card.correct, now)
}
export function recordPractice(card: Card, independent: boolean, now = Date.now()): Memory {
  return outcome(card, null, independent, now)
}
export const recordFormula = recordPractice
function outcome(card: Card, choice: number | null, ok: boolean, now: number): Memory {
  const old = card.memory
  const previous = choice === null && old?.choice !== null ? 0 : old?.streak ?? 0
  const streak = ok ? previous + 1 : 0
  const mistakes = card.options.map((_, i) =>
    (old?.mistakes?.[i] ?? (old?.choice === i && i !== card.correct ? 1 : 0)) +
    (!ok && choice === i ? 1 : 0))
  const delay = ok ? days[Math.min(streak - 1, days.length - 1)] * DAY : 600000
  return {
    mistakes,
    choice,
    first: old?.first ?? now,
    last: now,
    attempts: (old?.attempts ?? 0) + 1,
    errors: (old?.errors ?? 0) + (ok ? 0 : 1),
    streak,
    due: now + delay,
  }
}
// Manual mastery is not a submission. Preserve any previous answers and due date.
export function markMastered(card: Card, inReview: boolean, now = Date.now()) {
  card.memory ??= { first: now, last: now, due: now, attempts: 0, errors: 0, streak: 0, choice: null }
  card.memory.masteredAt = now
  card.memory.masteredInReview = inReview
}

export function restoreReview(card: Card) {
  if (!card.memory) return
  delete card.memory.masteredAt
  delete card.memory.masteredInReview
}

export type Review = { item: Lesson; unit: number; offset: number; card: Card; memory: Memory }
export function schedule(lessons: Lesson[], now: number) {
  const all: Review[] = []
  const start = new Date(now).setHours(0, 0, 0, 0)
  let learned = 0
  for (const item of lessons)
    item.units.forEach((unit, index) => {
      unit.learning?.cards.forEach((card, offset) => {
        if (card.memory) {
          if (card.memory.first >= start && card.memory.first <= now) learned++
          all.push({ item, unit: index, offset, card, memory: card.memory })
        }
      })
    })
  const mastered = all.filter(x => x.memory.masteredAt != null)
  const active = all.filter(x => x.memory.masteredAt == null)
  const due = active
    .filter((x) => x.memory.due <= now)
    .sort(
      (a, b) =>
        a.memory.streak - b.memory.streak ||
        a.memory.due - b.memory.due ||
        b.memory.errors - a.memory.errors,
    )
  const upcoming = active.filter((x) => x.memory.due > now).sort((a, b) => a.memory.due - b.memory.due)
  const recent = active
    .filter((x) => x.memory.last >= now - 7 * DAY)
    .sort((a, b) => b.memory.last - a.memory.last)
    .slice(0, 8)
  const weak = recent.filter((x) => !x.memory.streak)
  const quota = due.length >= 6 || weak.length >= 2 ? 1 : weak.length || due.length >= 3 ? 2 : 3
  return { due, upcoming, mastered, weak, learned, quota, remaining: Math.max(0, quota - learned) }
}
// Count distinct cards, not submissions. A card that comes due again moves
// back to pending; rebuilding from memory also works after a restart.
export function reviewProgress(queue: Pick<ReturnType<typeof schedule>, 'due' | 'upcoming' | 'mastered'>, courseId: string, now: number) {
  const start = new Date(now).setHours(0, 0, 0, 0)
  let done = 0, courseDone = 0
  for (const { item, memory } of queue.upcoming) {
    if (memory.attempts < 2 || memory.last < start || memory.last > now) continue
    done++
    if (item.id === courseId) courseDone++
  }
  for (const { item, memory } of queue.mastered) {
    if (!memory.masteredInReview || memory.masteredAt == null || memory.masteredAt < start || memory.masteredAt > now) continue
    done++
    if (item.id === courseId) courseDone++
  }
  const left = queue.due.length
  const courseLeft = queue.due.filter(entry => entry.item.id === courseId).length
  return { done, left, total: done + left, courseDone, courseLeft }
}

export function nextTopic(lessons: Lesson[], active?: Lesson) {
  for (const item of [active, ...lessons]) {
    if (!item) continue
    const unit = item.progress.includes(item.current)
      ? item.units.findIndex((_, i) => !item.progress.includes(i))
      : item.current
    if (unit >= 0) {
      const part = item.units[unit]
      const learn = part.learning
      const offset = learn?.phase === 'feedback' ? learn.cursor + 1 : (learn?.cursor ?? 0)
      return { item, unit, title: learn?.cards[offset]?.title ?? part.title }
    }
  }
}
export function dateLabel(value: number) {
  return new Date(value).toLocaleString('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
}
