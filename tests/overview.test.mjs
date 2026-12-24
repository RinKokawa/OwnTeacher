import test from 'node:test'
import assert from 'node:assert/strict'
import { schedule, record } from '../src/schedule.ts'
import { weekActivity, reviewGroups } from '../src/overview.ts'

const local = (day, hour = 0, minute = 0) => new Date(2026, 11, day, hour, minute).getTime()
const now = local(31, 12)
const lesson = (...cards) => ({ units: [{ learning: { cards } }] })
const make = (title, first, due, streak = 1) => ({
  title,
  options: ['甲', '乙'],
  correct: 1,
  memory: { first, due, streak, last: first, attempts: 1, choice: 1, errors: 0 },
})

test('a rolling week includes six full local days and today, with new answers counted once across courses', () => {
  const active = make('yesterday', local(30, 23, 59), now - 20)
  const lessons = [
    lesson(make('old', local(25) - 1, now), make('first', local(25), now + 100), active),
    lesson(
      { title: 'unanswered' },
      make('late', now, now + 10),
      make('early', local(31, 1), now + 60),
      make('future clock', now + 1, now + 120),
    ),
  ]
  const daily = schedule(lessons, now)
  const week = weekActivity(daily, now)
  assert.equal(week.total, 4)
  assert.equal(week.peak, 2)
  assert.equal(daily.learned, 2)
  assert.deepEqual(
    week.days.map((x) => x.entries.length),
    [1, 0, 0, 0, 0, 1, 2],
  )
  assert.deepEqual(
    week.days.at(-1).entries.map((x) => x.card.title),
    ['early', 'late'],
  )
  active.memory = record(active, 1, now)
  const after = schedule(lessons, now)
  assert.equal(after.learned, 2)
  assert.deepEqual(
    weekActivity(after, now).days.map((x) => x.entries.length),
    [1, 0, 0, 0, 0, 1, 2],
  )
  const later = local(32)
  assert.deepEqual(
    weekActivity(schedule(lessons, later), later).days.map((x) => x.entries.length),
    [0, 0, 0, 0, 1, 3, 0],
  )
})

test('due group keeps the review queue order and future groups use calendar days across new year', () => {
  const lessons = [
    lesson(
      make('morning', local(24), now - 200, 2),
      make('weak', local(29), now, 0),
      make('next year', local(30), local(32, 23)),
      make('today', local(30), local(31, 23, 59)),
      make('midnight', local(30), local(32)),
      make('later', local(30), local(33)),
    ),
  ]
  const groups = reviewGroups(schedule(lessons, now), now)
  assert.deepEqual(
    groups.map((x) => x.label),
    ['现在', '今天稍后', '明天', '1月2日'],
  )
  assert.deepEqual(
    groups.map((x) => x.entries.map((e) => e.card.title)),
    [['weak', 'morning'], ['today'], ['midnight', 'next year'], ['later']],
  )
  const tomorrow = local(32)
  assert.deepEqual(
    reviewGroups(schedule(lessons, tomorrow), tomorrow).map((g) => g.entries.length),
    [4, 1, 1],
  )
})

test('an unstarted course has no scheduled reviews or invented activity', () => {
  const daily = schedule([lesson({ title: 'untouched' })], now)
  const week = weekActivity(daily, now)
  assert.equal(week.total, 0)
  assert.ok(week.peak > 0)
  assert.equal(week.days.length, 7)
  assert.deepEqual(reviewGroups(daily, now), [])
})
