import type { Review, schedule } from './schedule'

type Daily = ReturnType<typeof schedule>

// Work in calendar days so a clock change never skips or duplicates a column.
function midnight(time: number, offset = 0) {
  const d = new Date(time)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + offset).getTime()
}

export function weekActivity(daily: Daily, now: number) {
  const days = Array.from({ length: 7 }, (_, index) => ({
    date: midnight(now, index - 6),
    entries: [] as Review[],
  }))
  const buckets = new Map(days.map((day) => [day.date, day.entries]))
  for (const entry of [...daily.due, ...daily.upcoming, ...(daily.mastered ?? [])]) {
    const first = entry.memory.first
    if (first >= days[0].date && first <= now) buckets.get(midnight(first))?.push(entry)
  }
  for (const day of days) day.entries.sort((a, b) => a.memory.first - b.memory.first)
  return {
    days,
    total: days.reduce((sum, day) => sum + day.entries.length, 0),
    peak: Math.max(1, ...days.map((day) => day.entries.length)),
  }
}

export function reviewGroups(daily: Daily, now: number) {
  const today = midnight(now)
  const tomorrow = midnight(now, 1)
  const groups: { key: string; label: string; entries: Review[] }[] = []
  if (daily.due.length) groups.push({ key: 'due', label: '现在', entries: daily.due })
  // schedule() already orders future cards by due time. Keep its priority for overdue cards too.
  for (const entry of daily.upcoming) {
    const date = midnight(entry.memory.due)
    const key = String(date)
    let group = groups.at(-1)
    if (group?.key !== key) {
      const label =
        date === today
          ? '今天稍后'
          : date === tomorrow
            ? '明天'
            : new Date(date).toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' })
      group = { key, label, entries: [] }
      groups.push(group)
    }
    group.entries.push(entry)
  }
  return groups
}
