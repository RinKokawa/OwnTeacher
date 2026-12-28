import { execute, repository, status } from './gitLab.ts'
import type { Card, Lesson, Unit } from './model'

type Repo = ReturnType<typeof repository>
const file = 'README.md'
const init = ['git init']
const draft = [...init, 'echo "notes" > README.md']
const staged = [...draft, 'git add README.md']
const saved = [...staged, 'git commit -m "first notes"']
const edited = [...saved, 'echo "updated" > README.md']
const count = (r: Repo) => r.branches.get(r.branch)!.length
const task = (prompt: string, seed: string[], hint: string, why: string, done: (r: Repo) => boolean) =>
  ({ prompt, seed, hint, why, done })
export const tasks = {
  init: task('当前目录为空。把它初始化成 Git 仓库，保持空白，不创建提交。', [], 'git init', '初始化只创建仓库元数据，不会自动提交。用 ls -a 可以看到 .git/。', r => r.initialized && !r.serial && !r.work.size),
  inspect: task('这是一个刚初始化的空仓库。列出隐藏文件，确认仓库目录存在，再查看当前提交状态。', init, 'ls -a\ngit status', '隐藏的 .git 目录存放仓库元数据。No commits yet 表示还没有任何提交。', r => r.seen.has('metadata') && r.seen.has('empty') && !r.serial && !r.work.size),
  status: task('仓库中有一个未跟踪的 README.md。查看工作区状态，先不要暂存。', draft, 'git status', '未跟踪表示文件存在于工作区，尚未进入暂存区。', r => r.seen.has('status') && status(r).untracked.includes(file)),
  add: task('把工作区里的 README.md 加入暂存区，先不提交。', draft, 'git add README.md', '暂存区保存的是执行 add 时的文件快照。', r => !r.serial && r.index.get(file) === 'notes\n'),
  commit: task('README.md 已暂存。写一条非空的提交说明，完成首次提交，保持工作区干净。', staged, 'git commit -m "记录笔记"', 'commit 将暂存区保存为一个版本，而不是直接保存工作区。', r => count(r) === 1 && status(r).clean && r.index.get(file) === 'notes\n'),
  log: task('仓库已有两次提交。查看当前分支的提交历史，找出最近一次提交。', [...edited, 'git add .', 'git commit -m "update notes"'], 'git log --oneline', '日志按从新到旧的顺序列出提交。', r => r.seen.has('log')),
  branch: task('当前仓库已有一次提交。列出本地分支或查看当前分支名。', saved, 'git branch --show-current', '列出分支时，星号标记当前分支。', r => r.seen.has('branch')),
  switch: task('从当前 main 分支新建并切换到名为 notes 的分支。', saved, 'git switch -c notes', '创建分支和切换分支是两个动作，也可以分两条命令完成。', r => r.branch === 'notes' && count(r) === 1),
  merge: task('当前在 main，notes 比它多一次提交。将 notes 快进合并到 main。', [...saved, 'git switch -c notes', 'echo "updated" > README.md', 'git add .', 'git commit -m update', 'git switch main'], 'git merge notes', '快进合并把当前分支推进到目标提交，不额外生成合并提交。', r => r.branch === 'main' && r.branches.get('main')!.at(-1) === r.branches.get('notes')!.at(-1)),
  diff: task('README.md 已修改。先查看未暂存的差异，然后暂存，再查看即将提交的差异。', edited, 'git diff\ngit add README.md\ngit diff --staged', '默认 diff 对比工作区与暂存区；--staged 对比暂存区与上次提交。', r => r.seen.has('diff') && r.seen.has('cached') && r.index.get(file) === 'updated\n'),
  restore: task('README.md 的修改已暂存。取消暂存，保留工作区的新内容。', [...edited, 'git add .'], 'git restore --staged README.md', '取消暂存不等于丢弃工作区改动。', r => r.index.get(file) === 'notes\n' && r.work.get(file) === 'updated\n'),
  workflow: task('从空目录开始：初始化仓库，创建非空的 notes.txt，暂存并提交它，最后检查工作区是否干净。', [], 'git init\necho "my notes" > notes.txt\ngit add notes.txt\ngit commit -m "first notes"\ngit status', '先编辑，再暂存，再提交。最后确认工作区与提交快照一致。', r => !!count(r) && !!r.index.get('notes.txt')?.trim() && status(r).clean && r.seen.has('clean')),
}
export type GitTask = keyof typeof tasks
export function startLab(id: GitTask) {
  const r = repository()
  for (const line of tasks[id].seed) execute(r, line)
  return r
}
export function isGitUnit(course: Lesson, unit: Unit) {
  return /\bgit\b/i.test(`${course.title} ${unit.title} ${unit.keyword ?? ''}`) ||
    (/\bgit\b/i.test(course.goal) && /仓库|提交|分支|暂存|版本控制/.test(unit.title))
}
// Earlier lessons stored only a multiple-choice prompt. Derive a lab without replacing its history.
export function labFor(course: Lesson, unit: Unit, card: Card): GitTask | undefined {
  if (card.formula) return
  if (card.gitTask && Object.hasOwn(tasks, card.gitTask)) return card.gitTask
  if (!isGitUnit(course, unit)) return
  function match(s: string): GitTask | undefined {
    if (/完整流程|完整提交|独立完成|综合实战|学习笔记|从零到提交/.test(s)) return 'workflow'
    if (/合并|\bmerge\b/i.test(s)) return 'merge'
    if (/切换|创建分支|新建分支|\b(switch|checkout)\b/i.test(s)) return 'switch'
    if (/取消暂存|撤销暂存|restore --staged/.test(s)) return 'restore'
    if (/隐藏目录|隐藏文件|仓库元数据|\.git\b|No commits yet/i.test(s)) return 'inspect'
    if (/差异|\bdiff\b|工作区.*暂存区/.test(s)) return 'diff'
    if (/提交历史|提交记录|日志|\blog\b/i.test(s)) return 'log'
    if (/\binit\b/i.test(s)) return 'init'
    if (/\bstatus\b|未跟踪/i.test(s)) return 'status'
    if (/初始化|空仓库/.test(s)) return 'init'
    if (/状态/.test(s)) return 'status'
    if (/分支|\bbranch\b/i.test(s)) return 'branch'
    if (/\bcommit\b|提交说明|首次提交|第一次提交/i.test(s)) return 'commit'
    if (/暂存|\badd\b/i.test(s)) return 'add'
    if (/提交/.test(s)) return 'commit'
  }
  return match(card.title) ?? match(card.question) ?? match(unit.title) ?? 'workflow'
}
