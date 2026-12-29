import test from 'node:test'
import assert from 'node:assert/strict'
import { execute, status, repository } from '../src/gitLab.ts'
import { tasks, startLab, labFor, isGitUnit, practiceFeedback } from '../src/gitTasks.ts'
import { parseCards } from '../src/model.ts'
import { recordPractice, schedule } from '../src/schedule.ts'

for (const [id, task] of Object.entries(tasks)) {
  test(`Git ${id}: 必须实际完成操作，重置时隔离`, () => {
    const repo = startLab(id)
    assert.equal(task.done(repo), false)
    for (const command of task.hint.split('\n')) {
      if (!task.done(repo)) assert.ok(practiceFeedback(id, repo))
      execute(repo, command)
    }
    assert.equal(task.done(repo), true)
    assert.equal(practiceFeedback(id, repo), '')
    assert.equal(task.done(startLab(id)), false)
  })
}

test('提前暂存时指出漏看的差异，取消暂存后可继续而不必重置', () => {
  const repo = startLab('diff')
  const check = () => practiceFeedback('diff', repo)
  execute(repo, 'git status')
  assert.match(check(), /具体改了哪些行/)
  execute(repo, 'git add README.md')
  execute(repo, 'git diff --staged')
  const before = structuredClone(repo)
  assert.match(check(), /取消暂存/)
  assert.deepEqual(repo, before)
  execute(repo, 'git restore --staged README.md')
  assert.match(check(), /暂存前/)
  execute(repo, 'git diff')
  assert.match(check(), /下一步是暂存/)
  execute(repo, 'git add README.md')
  assert.match(check(), /暂存区与上次提交/)
  execute(repo, 'git diff --staged')
  assert.equal(check(), '')
  assert.equal(tasks.diff.done(repo), true)
})

test('初始化不提交，重复初始化保留历史；只提交暂存快照', () => {
  const r = repository()
  assert.match(execute(r, 'git status'), /not a git repository/)
  execute(r, 'git init')
  assert.match(execute(r, 'ls -a'), /\.git/)
  assert.match(execute(r, 'git status'), /No commits yet/)
  execute(r, 'echo "version one" > a.txt')
  execute(r, 'git add ./a.txt')
  execute(r, 'echo "two" > a.txt')
  assert.equal(execute(r, 'git status -s'), 'AM a.txt')
  execute(r, `git commit -m 'my first commit'`)
  execute(r, 'git init')
  assert.match(execute(r, 'git log --oneline'), /my first commit/)
  assert.deepEqual(status(r).modified, ['a.txt'])
  assert.match(execute(r, 'git diff'), /-version one\n\+two/)
  execute(r, 'git restore a.txt')
  assert.equal(execute(r, 'cat a.txt'), 'version one\n')
})

test('不同有效命令也能通过；非法命令不改变仓库', () => {
  const r = startLab('switch')
  const original = structuredClone(r)
  for (const line of ['git init && touch real', 'touch ../note', 'git add unknown', 'git commit -m "unfinished', 'cat /tmp/x', 'rm -rf .']) execute(r, line)
  assert.deepEqual(r, original)
  execute(r, 'git branch notes')
  assert.equal(tasks.switch.done(r), false)
  execute(r, 'git checkout notes')
  assert.equal(tasks.switch.done(r), true)
})

test('旧课识别 Git 而不是 GitHub 或其他课，不修改历史；实操独立安排复习', () => {
  const course = { title: 'Git 基础命令实践课' }
  const unit = { title: '初始化仓库并观察状态' }
  const card = { title: '初始化仓库', question: '执行 git init', options: ['A','B'], memory: { choice: 1, streak: 4, attempts: 4, errors: 0 } }
  const copy = structuredClone(card)
  assert.equal(labFor(course, unit, card), 'init')
  assert.deepEqual(card, copy)
  assert.equal(isGitUnit({ title: 'GitHub 入门' }, unit), false)
  assert.equal(labFor({title:'经济学'}, unit, card), undefined)
  card.memory = recordPractice(card, true, 1000)
  assert.equal(card.memory.streak, 1)
  assert.equal(card.memory.attempts, 5)
  assert.equal(card.memory.choice, null)
  const lesson = { ...course, units: [{ ...unit, learning: { cards: [card] } }] }
  assert.equal(schedule([lesson], 1000).upcoming.length, 1)
  card.memory = recordPractice(card, false, 2000)
  assert.equal(schedule([lesson], 602000).due.length, 1)
})

test('新讲义仅接受已实现的终端任务，不要求选择题或执行模型脚本', () => {
  const parse = gitTask => parseCards(JSON.stringify({cards:[{title:'初始化',body:'示例',gitTask:'init'}, {title:'状态',body:'示例',gitTask}]}), false, false, true)
  const card = parse('status').cards[0]
  assert.deepEqual(card.options, [])
  assert.equal(labFor({title: '改过的课程名'}, {title: '第一节'}, card), 'init')
  for (const id of ['init','constructor','__proto__','shell']) assert.throws(() => parse(id))
})
