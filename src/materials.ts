import index from './library.json' with { type: 'json' }
import type { Unit } from './model'
import type { Link } from './resources'
import { catalog, history, matchesTopic, maxLinks, relevant, topicFor, uniqueLinks, type Batch, type Channel, type Mode } from './discovery.ts'

export const libraryVersion = index.version
const extraAliases: Record<string, string[]> = {
  'system-architect': ['系统架构设计师', '软件架构师'], 'software-designer': ['软件设计师'],
  'information-security': ['信息安全工程师'], 'legal-qualification': ['法律职业资格'],
  'ielts-academic': ['雅思学术'],
}
export function libraryLinks(course: string, unit: Unit): Link[] {
  const term = `${course} ${unit.title} ${topicFor(unit)}`.toLowerCase()
  const plans = index.plans.filter(p => [p.title, ...p.aliases, ...(extraAliases[p.id] ?? [])]
    .some(alias => term.includes(alias.toLowerCase())))
  const links: Link[] = []
  for (const p of plans) {
    links.push({ source: 'library', title: p.title + ' · 学习路线', kind: 'Library · 路线',
      url: `https://github.com/RinKokawa/OwnTeacher-Library/blob/main/guides/${p.id}.md`, reason: '课程级参考，非本节专讲。' })
  }
  for (const [id, source] of Object.entries(index.sources)) {
    const direct = matchesTopic(unit, source.title)
    const related = plans.some(p => p.sources.includes(id))
    if (!direct && !related) continue
    if (!direct && source.type === 'official' && !/考试|大纲|报名|题型|样题|真题|备考|模考/.test(unit.title)) continue
    const kind = source.type === 'community' ? '社区' : source.type === 'official' ? '官方' : '参考'
    links.push({source:'library', kind:`Library · ${kind}`, title:source.title, url:source.url,
      reason: (source.review === 'recheck' ? '待复核 · ' : '') + source.scope})
  }
  return links
}

// A small offline starting set, separate from search results and the Library snapshot.
const cascade = /级联故障|服务雪崩|雪崩效应|cascading fail/i
function guides(term: string, channel: Channel): Link[] {
  if (!cascade.test(term)) return []
  const links: Link[] = [
    {source:'guide', kind:'Microsoft Learn', title:'隔舱模式：共享连接池耗尽如何引发级联故障', url:'https://learn.microsoft.com/zh-cn/azure/architecture/patterns/bulkhead'},
    {source:'guide', kind:'Google SRE', title:'Addressing Cascading Failures · 级联故障', url:'https://sre.google/sre-book/addressing-cascading-failures/'},
  ]
  if (channel === 'bili') links.unshift({source:'guide', kind:'哔哩哔哩', title:'黑马程序员 · SpringCloud 微服务技术栈实战', url:'https://www.bilibili.com/video/BV1kH4y1S7wz/', reason:'在选集中查找「雪崩问题-原因分析」和「雪崩问题-解决方案」。'})
  return links
}

export function publicTerm(text: string) {
  return text.replace(/https?:\/\/\S+|\S+@\S+|\d{7,}/gi, ' ').replace(/\s+/g, ' ').trim().slice(0, 70)
}
export function initialTerm(unit: Unit) {
  const keyword = topicFor(unit)
  return cascade.test(keyword) && /[\u4e00-\u9fff]/.test(keyword) ? '微服务 服务雪崩' : keyword
}
function words(text: string) {
  return text.toLowerCase().match(/[a-z0-9+#.]{2,}|[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]{2,}/gu) ?? []
}
function score(term: string, title: string) {
  const lower = title.toLowerCase()
  if (/服务雪崩|级联故障/.test(term)) {
    if (!/服务雪崩|级联故障|雪崩问题|熔断|sentinel|微服务|cascading fail/i.test(title)) return 0
    if (/游戏|围棋|滑雪|自然灾害/.test(title)) return 0
  }
  let total = 0
  for (const token of new Set(words(term))) {
    if (lower.includes(token)) total += 5
    else if (/\p{Script=Han}/u.test(token) && token.length > 2) {
      for (let i = 1; i < token.length; i++) if (lower.includes(token.slice(i-1, i+1))) total++
    }
  }
  return total
}

// Use only the public query and matching result headings, never the private objective or lesson body.
export function refine(term: string, hits: Link[], round: number) {
  const tokens = words(term).filter(w => !/^(教程|基础|学习|入门|讲解|the|and|for|with)$/.test(w))
  const titles = hits.map(x => x.title).join(' ')
  if (/服务雪崩|级联故障/.test(term)) {
    if (round === 2) return /sentinel|熔断/i.test(titles) ? 'Sentinel熔断降级' : '微服务雪崩问题'
    return '微服务线程池隔离'
  }
  const frequency = (token: string) => hits.filter(x => x.title.toLowerCase().includes(token)).length
  const ranked = tokens.slice().sort((a,b) => frequency(b) - frequency(a))
  const main = (ranked[0] || term).replace(/^(理解|识别|掌握|了解|学习)/,'').split(/[与和及、]/)[0]
  const suffix = /[\u4e00-\u9fff]/.test(term) ? (hits.length ? '案例' : '教程') : (hits.length ? 'examples' : 'tutorial')
  if (round === 2) {
    // Keep matching terms, drop unsupported qualifiers (or broaden a zero-hit query).
    const related = ranked.slice(1).find(t => frequency(t) > 0)
    return publicTerm([main, related, suffix].filter(Boolean).join(' '))
  }
  const rare = ranked.at(-1) || main
  return publicTerm(`${rare} ${/[\u4e00-\u9fff]/.test(term) ? '原理 讲解' : 'explained'}`)
}

type Services = {
  search: (query: string, video: boolean) => Promise<Link[]>
  wiki?: (query: string, signal: AbortSignal) => Promise<Link[]>
  rank?: (context: string) => Promise<string>
  exclude?: (link: Link) => boolean
  progress?: (message: string) => void
}
function selected(raw: string, links: Link[]) {
  const picks = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1))?.picks
  if (!Array.isArray(picks)) throw Error('筛选格式不正确')
  const result: Link[] = []
  for (const p of picks) {
    const link = links[p?.id - 1]
    if (!Number.isInteger(p?.id) || !link || result.some(x => x.url === link.url)) continue
    const reason = typeof p.reason === 'string' && !/https?:|www\./i.test(p.reason) ? p.reason.trim().slice(0,100) : ''
    result.push({...link, reason: [link.reason, reason].filter(Boolean).join(' · ')})
  }
  if (picks.length && !result.length) throw Error('候选编号无效')
  return result
}

export async function findMaterials(course: string, unit: Unit, channel: Channel, current: Link[], mode: Mode,
  signal: AbortSignal, services: Services, term = initialTerm(unit)): Promise<{batch?: Batch; message: string}> {
  const allowed = (link: Link) => !services.exclude?.(link)
  const valid = current.filter(x => allowed(x) && relevant(unit,x))
  const keep = mode === 'append' ? valid : []
  const seen = history(unit.recommendations?.[channel]?.seen ?? [], valid)
  const available = (links: Link[]) => uniqueLinks(links.filter(allowed), [...seen])
  const limit = Math.min(5, maxLinks - keep.length)
  if (limit <= 0) return {message:'当前资料已满，可以换一批。'}
  const base = publicTerm(term)
  const queries: string[] = [], warnings = new Set<string>()
  const web: Link[] = [], videos: Link[] = []
  const local = available([...guides(topicFor(unit), channel), ...catalog(course,unit,channel), ...libraryLinks(course,unit)])
  if (signal.aborted) return {message:''}
  let query = base
  for (let round = 1; round <= 3 && query && !queries.includes(query); round++) {
    if (signal.aborted) return {message:''}
    queries.push(query)
    services.progress?.(`第 ${round} 轮 · ${query}`)
    const jobs = [false, ...(channel === 'bili' ? [true] : [])].filter(video => {
      const label = video ? 'B 站' : '网页'
      return !warnings.has(label) && (round < 3 || available(video ? videos : web).length < 2)
    })
    if (!jobs.length) { queries.pop(); break }
    await Promise.all(jobs.map(async video => {
      try {
        const rows = await services.search(query,video)
        for (const row of rows) {
          if (!allowed(row) || !score(base,row.title) || !relevant(unit,row)) continue
          if (video && !/^https:\/\/www\.bilibili\.com\/video\/BV[\w]{10}\/?$/.test(row.url)) continue
          if (!video && /(^|\.)bilibili\.com$/.test(new URL(row.url).hostname)) continue
          const bucket = video ? videos : web
          bucket.push({...row,source:video ? 'video' : 'web'})
        }
      } catch { warnings.add(video ? 'B 站' : '网页') }
    }))
    if (signal.aborted) return {message:''}
    if (round >= 2 && available(web).length >= 2 && (channel !== 'bili' || available(videos).length >= 2)) break
    query = refine(base, [...web,...videos], round + 1)
  }
  const top = (rows: Link[]) => available(rows).sort((a,b) => score(base,b.title)-score(base,a.title)).slice(0,8)
  const v = top(videos), w = top(web)
  if (!w.length && services.wiki && base && !signal.aborted) {
    try { w.push(...available((await services.wiki(base,signal)).filter(x=>relevant(unit,x)))) }
    catch { warnings.add('维基百科') }
  }
  const pool = available([...local.slice(0,2), ...v.slice(0,1), ...w.slice(0,1), ...local.slice(2), ...v, ...w])
  let add = pool, status = `${queries.length} 轮 · 网页 ${w.length} · 视频 ${v.length} · 本地 ${local.length}`
  if (warnings.size) status += ` · ${[...warnings].join('、')}暂不可用`
  if (pool.length && services.rank && !signal.aborted) {
    services.progress?.('助教正在按本节目标筛选资料…')
    const candidates = pool.slice(0,30).map((x,i) => ({id:i+1, title:x.title.slice(0,150), site:new URL(x.url).hostname, kind:x.kind}))
    try {
      add = selected(await services.rank(JSON.stringify(candidates)), pool.slice(0,30))
      status += ' · 助教已筛选'
    } catch { status += ' · 助教筛选不可用，按本地规则排序' }
  }
  if (signal.aborted) return {message:''}
  add = add.slice(0,limit)
  if (!add.length) return {message:status+'。暂无合适的新资料，可更改关键词。'}
  return {message:status, batch:{links:[...keep,...add], seen:[...history([...seen],add)], queries}}
}
