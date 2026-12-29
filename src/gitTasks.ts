import { execute, repository, status } from './gitLab.ts'
import type { Card, Lesson, Unit } from './model'

type Repo = ReturnType<typeof repository>
const file = 'README.md'
const init = ['git init']
const draft = [...init, 'echo "notes" > README.md']
const staged = [...draft, 'git add README.md']
const saved = [...staged, 'git commit -m "first notes"']
const edited = [...saved, 'echo "updated" > README.md']
const mixed = [...edited, 'echo "private" > local.txt']
const doubleEdit = [...edited, 'git add README.md', 'echo "draft" > README.md']
const feature = [...saved, 'git switch -c notes', 'echo "feature" > README.md', 'git add .', 'git commit -m feature', 'git switch main']
const last = (r: Repo) => r.branches.get(r.branch)!.at(-1)?.files
const count = (r: Repo) => r.branches.get(r.branch)!.length
const task = (prompt: string, seed: string[], hint: string, why: string, done: (r: Repo) => boolean) =>
  ({ prompt, seed, hint, why, done })
const basics = {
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
// A repeated skill should require a different decision, not just a different filename.
const challenges = {
  bootstrap: task('目录已有 README.md 和本地配置 local.txt。初始化仓库，只暂存 README.md，检查状态，先不提交。',
    ['echo "notes" > README.md', 'echo "private" > local.txt'], 'git init\ngit add README.md\ngit status',
    '初始化不会自动跟踪文件。按路径暂存可以避免把本地配置带进仓库。',
    r => !r.serial && r.seen.has('status') && r.index.size === 1 && r.index.get(file) === 'notes\n' && r.work.get('local.txt') === 'private\n'),
  audit: task('接手一个陌生目录。检查隐藏目录、当前状态和提交历史，确认已有仓库和提交，不改变现有文件。',
    mixed, 'ls -a\ngit status\ngit log --oneline', '有 .git 并不表示已经有提交，历史和工作区状态也需要分别检查。',
    r => ['metadata', 'status', 'log'].every(x => r.seen.has(x)) && count(r) === 1 && r.index.get(file) === 'notes\n' && r.work.get(file) === 'updated\n' && r.work.has('local.txt')),
  partial: task('README.md 已修改，另有未跟踪的 local.txt。检查状态，只暂存已跟踪文件的改动，检查将提交的差异。',
    mixed, 'git status\ngit add README.md\ngit diff --staged', '未跟踪文件不出现在默认 diff 中。检查暂存区可以避免误提交。',
    r => r.seen.has('status') && r.seen.has('cachedOnly') && count(r) === 1 && r.index.get(file) === 'updated\n' && status(r).untracked.includes('local.txt')),
  split: task('同一份 README.md 暂存后又被修改。查看状态，分别检查未暂存和已暂存的差异，保留两份改动。',
    doubleEdit, 'git status\ngit diff\ngit diff --staged', '同一文件可以既有已暂存改动，又有未暂存改动。这是两个不同的比较范围。',
    r => ['status', 'diff', 'cached'].every(x => r.seen.has(x)) && r.index.get(file) === 'updated\n' && r.work.get(file) === 'draft\n'),
  unstage: task('两个文件被误一起暂存。只把 local.txt 移出暂存区并保留文件，检查余下的暂存差异。',
    [...mixed, 'git add .'], 'git restore --staged local.txt\ngit diff --cached', '取消暂存应指定路径，不要回退工作区内容。',
    r => r.seen.has('cachedOnly') && count(r) === 1 && r.index.get(file) === 'updated\n' && status(r).untracked.includes('local.txt')),
  snapshot: task('README.md 暂存后又有新改动。只提交已暂存的版本，再检查剩下的工作区差异，不能丢掉草稿。',
    doubleEdit, 'git commit -m "publish notes"\ngit diff', '提交使用暂存区快照。再次 add 会把后续草稿也带入提交。',
    r => count(r) === 2 && last(r)?.get(file) === 'updated\n' && r.work.get(file) === 'draft\n' && r.seen.has('diff')),
  refresh: task('README.md 暂存后又被更新。将最新内容纳入本次提交，保留原历史，最后确认工作区干净。',
    doubleEdit, 'git add README.md\ngit commit -m "latest"\ngit status', '修改已经暂存的文件后，需要重新暂存才会包含最新内容。',
    r => count(r) === 2 && last(r)?.get(file) === 'draft\n' && r.seen.has('clean') && status(r).clean),
  separate: task('目录中有 README.md 和 notes.txt。分别提交它们：先单独提交 README.md，再提交 notes.txt，最后查看历史。',
    [...draft, 'echo "ideas" > notes.txt'], 'git add README.md\ngit commit -m docs\ngit add notes.txt\ngit commit -m ideas\ngit log --oneline',
    '用两次有明确边界的提交，后续可以分别追踪每次变动。',
    r => count(r) === 2 && r.branches.get(r.branch)![0].files.size === 1 && r.branches.get(r.branch)![0].files.has(file) && last(r)!.has('notes.txt') && r.seen.has('log') && status(r).clean),
  compare: task('main 和 notes 的版本不同。切到 notes 查看历史，再回到 main 查看历史，保持两条分支独立。',
    feature, 'git switch notes\ngit log --oneline\ngit switch main\ngit log --oneline', 'log 默认从当前分支开始追溯，不一定包含另一分支的新提交。',
    r => r.branch === 'main' && count(r) === 1 && r.seen.has('log:notes') && r.seen.has('log:main')),
  isolate: task('从 main 创建 notes 分支，只在新分支提交非空的 notes.txt，再切回 main，保持主分支不变。',
    saved, 'git switch -c notes\necho "ideas" > notes.txt\ngit add notes.txt\ngit commit -m ideas\ngit switch main', '切回主分支时，另一个分支独有的已提交文件不应留在工作区。',
    r => r.branch === 'main' && count(r) === 1 && !r.work.has('notes.txt') && !!r.branches.get('notes')?.at(-1)?.files.get('notes.txt')?.trim()),
  integrate: task('当前在 notes 分支，有未提交的 README.md 修改。在这里提交它，再回到 main 合并 notes，最后检查历史。',
    [...saved, 'git switch -c notes', 'echo "feature" > README.md'], 'git add .\ngit commit -m feature\ngit switch main\ngit merge notes\ngit log',
    '先在来源分支完成提交，再切到接收分支合并。',
    r => r.branch === 'main' && last(r)?.get(file) === 'feature\n' && last(r) === r.branches.get('notes')?.at(-1)?.files && r.seen.has('log:main')),
  discard: task('README.md 暂存后又被误改。先看未暂存差异，再仅丢弃最后一次误改，保留暂存版本并检查它。',
    doubleEdit, 'git diff\ngit restore README.md\ngit diff --staged', '不带 --staged 的 restore 用暂存版本恢复工作区，不会取消暂存。',
    r => r.seen.has('cached') && r.work.get(file) === 'updated\n' && status(r).staged.includes(file)),
  publish: task('从空目录开始初始化，创建非空 README.md 和 local.txt。只提交 README.md，保留未跟踪的 local.txt，再检查状态和历史。',
    [], 'git init\necho "docs" > README.md\necho "private" > local.txt\ngit add README.md\ngit commit -m docs\ngit status\ngit log',
    '初次提交也要检查内容边界，不能默认把整个目录都加入仓库。',
    r => count(r) === 1 && !!last(r)?.get(file)?.trim() && last(r)?.size === 1 && !!r.work.get('local.txt')?.trim() && r.seen.has('status') && r.seen.has('log')),
}
export const tasks = { ...basics, ...challenges }
export type GitTask = keyof typeof tasks
export const extensions: Record<keyof typeof basics, (keyof typeof challenges)[]> = {
  init: ['bootstrap', 'publish', 'audit'],
  inspect: ['audit', 'bootstrap', 'split'],
  status: ['partial', 'split', 'audit', 'unstage', 'refresh'],
  add: ['partial', 'unstage', 'refresh', 'separate', 'bootstrap'],
  commit: ['snapshot', 'separate', 'refresh', 'publish', 'integrate'],
  diff: ['split', 'discard', 'partial', 'snapshot'],
  restore: ['unstage', 'discard', 'split'],
  log: ['compare', 'separate', 'audit', 'integrate'],
  branch: ['compare', 'isolate', 'integrate'],
  switch: ['isolate', 'compare', 'integrate'],
  merge: ['integrate', 'compare'],
  workflow: ['publish', 'separate', 'isolate', 'integrate', 'refresh', 'snapshot'],
}
// Explain the first unmet condition without changing the repo or revealing the solution.
export function practiceFeedback(id: GitTask, r: Repo): string {
  if (tasks[id].done(r)) return ''
  if (!r.initialized) return '当前目录还没有初始化为 Git 仓库。'
  const { staged, modified, untracked, clean } = status(r)
  const seen = (key: string) => r.seen.has(key)
  const restart = '当前仓库已偏离题目要求。可以重置本题后再试。'
  switch (id) {
    case 'diff':
      if (count(r) !== 1 || r.work.get(file) !== 'updated\n') return '本题不需要创建提交或改写文件。' + restart
      if (!seen('diff')) {
        if (staged.includes(file)) return 'README.md 已经暂存，但还没查看未暂存的差异。请先取消暂存并保留文件修改，再查看具体改动。'
        return seen('status') ? '状态只说明哪些文件变了。暂存前还要查看 README.md 具体改了哪些行。' : '先查看 README.md 未暂存的差异。'
      }
      if (!staged.includes(file)) return '已查看未暂存的差异。下一步是暂存 README.md。'
      return 'README.md 已暂存。还要查看暂存区与上次提交之间的差异。'
    case 'init': return '仓库需要保持空白，不能有文件或提交。请重置本题后再试。'
    case 'inspect':
    case 'audit':
      if (!seen('metadata')) return '还没有列出隐藏目录。'
      if (id === 'inspect') return !r.serial && !r.work.size ? '还要查看空仓库的完整状态。' : restart
      if (!seen('status')) return '还要查看工作区状态。'
      return !seen('log') ? '还要查看提交历史。' : restart
    case 'status': return untracked.includes(file) ? '还没有查看工作区状态。' : '本题要求 README.md 保持未跟踪，请重置后只查看状态。'
    case 'add': return !r.serial && !staged.includes(file) ? 'README.md 尚未暂存。' : restart
    case 'commit': return !r.serial && staged.includes(file) ? '文件已暂存，还没有创建首次提交。' : restart
    case 'log': return '还没有查看提交历史。'
    case 'branch': return '还没有列出分支或查看当前分支名。'
    case 'switch': return !r.branches.has('notes') ? '还没有创建 notes 分支。' : r.branch !== 'notes' ? '已创建 notes，还需要切换过去。' : restart
    case 'merge': return r.branch !== 'main' ? '请先切回接收合并的 main 分支。' : 'main 还没有合并 notes 的提交。'
    case 'restore': return staged.includes(file) ? 'README.md 仍在暂存区，请保留工作区的修改。' : restart
    case 'bootstrap':
    case 'partial':
    case 'unstage':
      if (!untracked.includes('local.txt')) return 'local.txt 应保留在工作区，但不能加入暂存区。'
      if (id !== 'unstage' && !seen('status')) return '还需要检查工作区状态。'
      if (!staged.includes(file)) return '还需要单独暂存 README.md。'
      return id !== 'bootstrap' && !seen('cachedOnly') ? '还没有检查将提交的差异。' : restart
    case 'split':
    case 'discard':
      if (id === 'split' && !seen('status')) return '还需要查看工作区状态。'
      if (!seen('diff')) return modified.includes(file) ? '还没有查看未暂存的差异。' : restart
      if (id === 'discard' && modified.includes(file)) return '只丢弃最后一次未暂存的误改，保留暂存版本。'
      return !seen('cached') ? '还需要查看已暂存的差异。' : restart
    case 'snapshot': return count(r) === 1 ? '只提交已经暂存的版本，不要再次暂存。' : modified.includes(file) ? '还要检查提交后剩下的工作区差异。' : restart
    case 'refresh':
    case 'workflow':
      if (id === 'workflow' && !r.work.get('notes.txt')?.trim()) return '还需要创建非空的 notes.txt。'
      if (modified.length || untracked.length) return '工作区还有未暂存的文件，请检查最新内容。'
      if (staged.length) return '暂存区还有未提交的改动。'
      return !seen('clean') ? '还要检查提交后的工作区状态。' : restart
    case 'separate': return count(r) < 2 ? '需要两次独立提交：先 README.md，再 notes.txt。' : !seen('log') ? '还要查看两次提交的历史。' : restart
    case 'compare': return !seen('log:notes') ? '还要在 notes 分支查看提交历史。' : '请回到 main 并查看它的提交历史。'
    case 'isolate': return !r.branches.get('notes')?.at(-1)?.files.get('notes.txt')?.trim() ? '需要在 notes 分支提交非空的 notes.txt。' : '请切回 main 并保持主分支不变。'
    case 'integrate':
      if (!clean) return '先在 notes 分支提交未完成的改动。'
      if (r.branch !== 'main') return '请切回接收合并的 main 分支。'
      return last(r)?.get(file) !== 'feature\n' ? '还需要把 notes 合并到 main。' : '请在 main 查看合并后的历史。'
    case 'publish':
      if (!untracked.includes('local.txt')) return '需要创建 local.txt 并保持未跟踪。'
      if (!count(r)) return '还需要单独提交非空的 README.md。'
      if (!seen('status')) return '请检查提交后的工作区状态。'
      return !seen('log') ? '还要查看提交历史。' : restart
  }
}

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
