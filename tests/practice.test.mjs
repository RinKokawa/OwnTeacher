import test from 'node:test'
import assert from 'node:assert/strict'
import { adaptPractice, gitCatalog, placement } from '../src/practice.ts'
import { tasks, labFor } from '../src/gitTasks.ts'
import { parseCards } from '../src/model.ts'

const make = (...ids) => parseCards(JSON.stringify({cards: ids.map(gitTask => ({gitTask, title: gitTask, body: '本节示例'}))}), false, false, true)
const course = () => ({ title: 'Git 基础命令实践课', level: '', units: [
  { title: '初始化仓库并观察状态' }, { title: '暂存与提交' },
] })

test('小测保留逐题结果但不保存自由回答；会的技能直接进阶，答错和不会的保留入门练习', () => {
  const lesson = course()
  lesson.profile = { placement: placement([
    { question: '怎么初始化？', expected: 'git init', answer: 'git init' },
    { question: 'git status 有什么用？', expected: '查看状态', answer: '查看状态' },
    { question: '暂存？', expected: 'git add', answer: 'git commit' },
    { question: '提交？', expected: 'git commit', answer: null },
    { question: '如何解决冲突？', answer: '不应保存的简答原文' },
  ]) }
  assert.ok(!JSON.stringify(lesson.profile).includes('不应保存'))
  const unit = lesson.units[0]
  const catalog = gitCatalog(lesson, unit)
  assert.doesNotMatch(catalog, /^(init|status|inspect)：/m)
  assert.match(catalog, /^add：/m)
  const learning = make('init', 'status', 'add', 'commit')
  assert.ok(adaptPractice(lesson, { unit, learning }))
  assert.deepEqual(learning.cards.map(c => c.gitTask), ['bootstrap','partial','add','commit'])
  assert.equal(learning.cards[0].question, tasks.bootstrap.prompt)
})

test('旧课只用已有基础而非薄弱项判断起点，调整未答卡片且重启不漂移', () => {
  const lesson = course()
  lesson.level = '已有基础：掌握 git init 和 git status\n需要加强：git add\n教学策略：练习 git commit'
  const [a,b] = lesson.units
  a.learning = make('init','add')
  b.learning = make('init','status','commit')
  const answered = a.learning.cards[0]
  answered.memory = { attempts: 3, errors: 1, streak: 1, due: 123 }
  a.learning.cursor = 1
  const frozen = structuredClone(answered)
  adaptPractice(lesson)
  assert.deepEqual(answered, frozen)
  assert.deepEqual(a.learning.cards.map(c => c.gitTask), ['init','add'])
  assert.deepEqual(b.learning.cards.map(c => c.gitTask), ['bootstrap','partial','commit'])
  const copy = JSON.parse(JSON.stringify(lesson))
  adaptPractice(copy)
  assert.deepEqual(copy, lesson)
})

test('跨节与旧选择题映射按实操判重，与讲义标题无关，乱序完成也保留历史', () => {
  const lesson = course()
  const [a,b] = lesson.units
  a.learning = { cursor: 0, phase: 'quiz', cards: [
    { title: '观察仓库状态', question: '看哪个命令？', options: ['a','b'] },
    { title: '查看状态', question: '不同题面', options: ['a','b'] },
  ] }
  b.learning = make('status')
  b.learning.cards[0].memory = { masteredAt: 10 }
  adaptPractice(lesson)
  const ids = lesson.units.flatMap(u => u.learning.cards.map(c => labFor(lesson, u, c)))
  assert.equal(new Set(ids).size, 3)
  assert.equal(ids[2], 'status')
  assert.doesNotMatch(gitCatalog(lesson, {title:'第三节'}), /^status：/m)
})

test('普通课程与公式题拒绝跨节重复，过滤小测原题但不清空现有课程', () => {
  const a = { learning: { cards: [{question:'读出 `x` 的值？'}, {question:'写公式', formula:{target:'x^2'}}] } }
  const b = {}, lesson = { title:'数学', units:[a,b], profile:{placement:placement([{question:'有几个根？', answer:null}])} }
  const learning = { cards: [{question:'读出x的值?'}, {question:'另一句', formula:{target:'x^2'}}, {question:'有几个根'}, {question:'换个场景应用'}] }
  assert.ok(adaptPractice(lesson, {unit:b, learning}))
  assert.deepEqual(learning.cards, [{question:'换个场景应用'}])
  assert.equal(adaptPractice(lesson, {unit:b, learning:{cards:[{question:'有几个根？'}]}}), false)
  assert.equal(a.learning.cards.length, 2)
})

test('没有诊断的零基础课程不拔高；已用尽相关变式的旧题仅保留讲义', () => {
  const lesson = course()
  const [a,b] = lesson.units
  a.learning = make('init','bootstrap','publish','audit')
  b.learning = make('init')
  b.learning.phase = 'quiz'
  adaptPractice(lesson)
  assert.equal(a.learning.cards[0].gitTask, 'init')
  assert.equal(b.learning.cards[0].readingOnly, true)
  assert.equal(b.learning.phase, 'read')
})
