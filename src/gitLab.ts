// Local data only. No shell, filesystem, network, or evaluation of user input.
type Tree = Map<string, string>
type Commit = { id: string; message: string; files: Tree }
export function repository() {
  return {
    initialized: false, branch: 'main', branches: new Map<string, Commit[]>([['main', []]]),
    work: new Map<string, string>(), index: new Map<string, string>(), seen: new Set<string>(), serial: 0,
  }
}
type Repo = ReturnType<typeof repository>
const history = (r: Repo) => r.branches.get(r.branch)!
const head = (r: Repo): Tree => history(r).at(-1)?.files ?? new Map()
function changes(before: Tree, after: Tree) {
  return [...new Set([...before.keys(), ...after.keys()])].filter(k => before.get(k) !== after.get(k))
}
export function status(r: Repo) {
  const staged = changes(head(r), r.index)
  const modified = changes(r.index, r.work).filter(k => r.index.has(k))
  const untracked = [...r.work.keys()].filter(k => !r.index.has(k))
  return { staged, modified, untracked, clean: !staged.length && !modified.length && !untracked.length }
}
export const commandGroups = [
  { title: '仓库与提交', rows: [
    ['git init', '初始化仓库'],
    ['git status [-s]', '查看状态，-s 显示简洁版'],
    ['git add 文件', '暂存指定文件，. 表示全部'],
    ['git commit -m "说明"', '提交已暂存的改动'],
    ['git log [--oneline]', '查看提交历史'],
  ] },
  { title: '差异与撤销', rows: [
    ['git diff', '查看未暂存的差异'],
    ['git diff --staged', '查看已暂存的差异'],
    ['git restore 文件', '丢弃未暂存的修改'],
    ['git restore --staged 文件', '取消暂存，保留文件修改'],
  ] },
  { title: '分支', rows: [
    ['git branch', '列出分支，* 表示当前分支'],
    ['git branch 名称', '新建分支'],
    ['git switch [-c] 分支', '切换分支，-c 同时新建'],
    ['git checkout [-b] 分支', '切换分支，-b 同时新建'],
    ['git merge 分支', '合并分支，仅支持快进'],
  ] },
  { title: '文件与终端', rows: [
    ['pwd', '显示当前位置'],
    ['ls [-a]', '列出文件，-a 包含隐藏文件'],
    ['touch 文件', '创建空文件'],
    ['cat 文件', '读取文件内容'],
    ['echo "内容" > 文件', '覆盖写入，>> 表示追加'],
    ['clear', '清空屏幕，保留仓库'],
    ['help', '打开命令速查'],
  ] },
]
const help = commandGroups.map(group =>
  [group.title, ...group.rows.map(([syntax, note]) => `${syntax}  ${note}`)].join('\n'),
).join('\n\n')
const valid = (name: string) => !!name && name.length <= 100 && !/^[-.]$|^(-|\.git$|\.\.$)|[\/\\\x00-\x1f]/i.test(name)
const usage = '此模拟终端不支持该用法。输入 help 查看命令。'
function tokens(line: string) {
  const parts = line.match(/(?:"[^"]*"|'[^']*'|[^\s"'<>;&|`])+|>>?|[\s]+|./gu) ?? []
  if (parts.some(t => /^["';&|`]$/.test(t))) return []
  return parts.filter(t => t.trim()).map(t => t.replace(/"([^"]*)"|'([^']*)'/g, (_, a, b) => a ?? b))
}
export function execute(r: Repo, line: string): string {
  if (line.length > 300 || /[\r\n]/.test(line)) return usage
  const [program, cmd, ...args] = tokens(line.trim())
  const n = args.length, [a, b] = args
  if (program === 'help') return help
  if (program === 'pwd') return '/practice'
  if (program === 'ls' && !n && (!cmd || /^-[al]+$/.test(cmd))) {
    const all = cmd?.includes('a')
    const names = [...r.work.keys()].filter(k => all || !k.startsWith('.'))
    if (all && r.initialized) {
      r.seen.add('metadata')
      names.unshift('.git/')
    }
    return names.join('  ')
  }
  if (program === 'touch' && !n && valid(cmd)) {
    if (!r.work.has(cmd)) r.work.set(cmd, '')
    return ''
  }
  if (program === 'cat' && !n && valid(cmd)) return r.work.get(cmd) ?? `cat: ${cmd}: No such file`
  if (program === 'echo' && cmd != null && n === 2 && ['>', '>>'].includes(a) && valid(b)) {
    r.work.set(b, (a === '>>' ? r.work.get(b) ?? '' : '') + cmd + '\n')
    return ''
  }
  if (program !== 'git') return usage
  if (cmd === 'init' && !n) {
    const message = r.initialized ? 'Reinitialized existing' : 'Initialized empty'
    r.initialized = true
    return `${message} Git repository in /practice/.git/`
  }
  if (!r.initialized) return 'fatal: not a git repository (or any of the parent directories): .git'
  const log = history(r), { staged, modified, untracked, clean } = status(r)
  if (cmd === 'status' && (!n || (n === 1 && ['-s', '--short'].includes(a)))) {
    r.seen.add('status')
    if (!n && clean && !log.length) r.seen.add('empty')
    if (clean && log.length) r.seen.add('clean')
    if (n) return [...new Set([...staged, ...modified])].map(k =>
      `${staged.includes(k) ? head(r).has(k) ? 'M' : 'A' : ' '}${modified.includes(k) ? 'M' : ' '} ${k}`)
      .concat(untracked.map(k => `?? ${k}`)).join('\n')
    return [`On branch ${r.branch}`, !log.length && 'No commits yet',
      staged.length > 0 && 'Changes to be committed:\n' + staged.map(k => `  ${head(r).has(k) ? 'modified' : 'new file'}: ${k}`).join('\n'),
      modified.length > 0 && 'Changes not staged for commit:\n  modified: ' + modified.join('\n  modified: '),
      untracked.length > 0 && 'Untracked files:\n  ' + untracked.join('\n  '),
      clean && (log.length ? 'nothing to commit, working tree clean' : 'nothing to commit (create/copy files and use "git add" to track)')].filter(Boolean).join('\n')
  }
  if (cmd === 'add' && n) {
    const files = n === 1 && ['.', '-A', '--all'].includes(a) ? [...r.work.keys()] : args.map(k => k.replace(/^\.\//, ''))
    const missing = files.find(k => !r.work.has(k))
    if (missing !== undefined) return `fatal: pathspec '${missing}' did not match any files`
    for (const k of files) r.index.set(k, r.work.get(k)!)
    return ''
  }
  if (cmd === 'commit' && n === 2 && ['-m', '--message'].includes(a) && b.trim()) {
    if (!staged.length) return 'nothing added to commit · 暂存区没有新改动'
    const id = (++r.serial).toString(16).padStart(7, '0')
    r.seen.clear()
    log.push({ id, message: b, files: new Map(r.index) })
    return `[${r.branch} ${id}] ${b}\n ${staged.length} file(s) changed`
  }
  if (cmd === 'log' && args.every(x => ['--oneline', '--graph', '--decorate'].includes(x))) {
    if (!log.length) return `fatal: your current branch '${r.branch}' does not have any commits yet`
    r.seen.add('log')
    r.seen.add('log:' + r.branch)
    return log.slice().reverse().map(c => `${args.includes('--graph') ? '* ' : ''}${c.id} ${c.message}`).join('\n')
  }
  if (cmd === 'diff' && (!n || (n === 1 && ['--cached', '--staged'].includes(a)))) {
    const before = n ? head(r) : r.index, after = n ? r.index : r.work
    const files = n ? staged : modified
    if (n && files.length) r.seen.add('cachedOnly')
    if (files.length && (!n || r.seen.has('diff'))) r.seen.add(n ? 'cached' : 'diff')
    return files.map(k => `diff --git a/${k} b/${k}\n-${(before.get(k) ?? '').trimEnd()}\n+${after.get(k)!.trimEnd()}`).join('\n')
  }
  if (cmd === 'restore' && (n === 1 || (n === 2 && a === '--staged'))) {
    const k = n === 2 ? b : a
    if (!r.index.has(k)) return `error: pathspec '${k}' did not match any files known to git`
    if (n === 1) r.work.set(k, r.index.get(k)!)
    else if (!log.length) return 'fatal: could not resolve HEAD'
    else if (head(r).has(k)) r.index.set(k, head(r).get(k)!)
    else r.index.delete(k)
    return ''
  }
  if (cmd === 'branch' && (!n || (n === 1 && a === '--show-current'))) {
    r.seen.add('branch')
    return n ? r.branch : [...r.branches.keys()].map(k => (k === r.branch ? '* ' : '  ') + k).join('\n')
  }
  const switching = cmd === 'switch' || cmd === 'checkout'
  const create = switching && n === 2 && a === (cmd === 'switch' ? '-c' : '-b')
  if ((cmd === 'branch' && n === 1) || create || (switching && n === 1)) {
    const name = create ? b : a
    if (!log.length || !clean) return '请先提交当前工作区的改动，再在模拟仓库中操作分支。'
    if (create || !switching) {
      if (!/^[\w][\w/-]*$/.test(name) || r.branches.has(name)) return 'fatal: invalid or existing branch'
      r.branches.set(name, log.slice())
      if (!switching) return ''
    }
    const dest = r.branches.get(name)
    if (!dest) return `fatal: invalid reference: ${name}`
    r.branch = name
    r.work = new Map(head(r)); r.index = new Map(head(r))
    return `Switched to branch '${name}'`
  }
  if (cmd === 'merge' && n === 1) {
    const target = r.branches.get(a)
    if (!target || !clean || !log.every((c, i) => target[i] === c)) return '仅支持干净工作区中的快进合并。'
    if (log.length === target.length) return 'Already up to date.'
    r.branches.set(r.branch, target.slice())
    r.work = new Map(head(r)); r.index = new Map(head(r))
    return 'Fast-forward'
  }
  return usage
}
