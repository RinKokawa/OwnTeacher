import type { Unit } from './model'
import { isPublicDataLesson, resources, type Link, type Platform } from './resources.ts'

export type Channel = Exclude<Platform, 'auto'>
export type Batch = { links: Link[]; seen: string[]; queries?: string[] }
export type Recommendations = Partial<Record<Channel, Batch>>
export type Mode = 'replace' | 'append'
export const maxLinks = 18

export function catalog(course: string, unit: Unit, channel: Channel) {
  const links: Link[] = []
  const topic = unit.title + ' ' + (unit.keyword || '')
  const context = course + ' ' + topic
  const read = (title: string, url: string) => links.push({ title, url, kind: '阅读' })
  const video = (title: string, id: string) =>
    links.push({ title, url: 'https://www.bilibili.com/video/' + id + '/', kind: '哔哩哔哩' })
  const cac = (title: string, path: string) =>
    read('网信办 · ' + title, 'https://www.cac.gov.cn/' + path + '.htm')
  const court = (title: string, id: string) =>
    read('最高法 · ' + title, 'https://www.court.gov.cn/shenpan/xiangqing/' + id + '.html')
  if (isPublicDataLesson(course, unit)) {
    read(
      '最高检 · 网络爬虫的侵权边界',
      'https://www.spp.gov.cn/spp/zdgz/202111/t20211101_534081.shtml',
    )
    read(
      '最高法 · 公开信息被再次传播的网络侵权纠纷',
      'https://www.court.gov.cn/zixun/xiangqing/471161.html',
    )
    if (channel === 'bili') video('网站明确禁止抓取时，如何判断法律责任？', 'BV1TKiUBgEmk')
    read(
      '最高法 · 爬虫越界，无法逾越法律底线',
      'https://www.court.gov.cn/zixun/xiangqing/459621.html',
    )
    court('指导性案例 194 号 · 侵犯公民个人信息案', '384431')
    cac('网络数据安全管理条例', '2024-09/30/c_1729384452307680')
    return links
  }
  if (/应用权限|个人信息收集|过度索权|APP权限|必要个人信息|应用程序权限/i.test(topic)) {
    if (channel === 'bili') video('手机 App 权限与隐私', 'av976397804')
    cac('常见 App 必要个人信息范围规定', '2021-03/22/c_1617990997054277')
    court('指导性案例 265 号 · 登录时强制填写用户画像信息', '474481')
    if (channel === 'bili') video('新华网评 · 105 款 App 违规收集信息被通报', 'BV1m5411u7mC')
    cac('App 违法违规收集使用个人信息行为认定方法', '2019-12/27/c_1578986455686625')
    cac('关于必要个人信息范围的答记者问', '2021-04/28/c_1621189343818638')
    cac('移动互联网应用程序信息服务管理规定', '2022-06/14/c_1656821626455324')
  }
  if (/个人信息|隐私|人格权|数据保护|网络安全法|数字安全/.test(topic)) {
    court('指导性案例 265 号 · 隐私权与个人信息保护纠纷', '474481')
    cac('个人信息保护政策法规问答', '2026-04/29/c_1779200509387274')
    cac('网络数据安全管理条例', '2024-09/30/c_1729384452307680')
    court('指导性案例 194 号 · 侵犯公民个人信息案', '384431')
    cac('个人信息保护合规审计管理办法', '2025-02/14/c_1741233507681519')
    court('指导性案例 193 号 · 侵犯公民个人信息案', '384421')
  }
  if (/日语|日語|日本語|日本语|Japanese|JLPT/i.test(context)) {
    const grammar = (label: string, path: string) =>
      read('wordrabbit · ' + label, 'https://wordrabbit.jp/grammar/' + path)
    if (/助词|助詞|は|が/.test(topic)) {
      if (channel === 'bili') video('音速日語 · 「か」和「や」的用法', 'BV1pt421G77Z')
      grammar('助词的分类与用法', 'postpositional_particle')
    }
    if (/動詞|动词|活用/.test(topic)) grammar('动词分类与活用', 'verb')
    if (/形容/.test(topic)) grammar('形容词的辨别与用法', 'adjective')
    if (/假名|五十音|入门|招呼|会话/.test(topic)) {
      read(
        '国际交流基金 · 初次接触日语（PDF）',
        'https://www.irodori.jpf.go.jp/assets/data/starter/pdf/X_L01.pdf',
      )
    }
    grammar('日语语法索引', '')
    grammar('主语和谓语的关系', 'subject')
    grammar('谓语与例句', 'predicate')
    read('国际交流基金 · 日常日语教材《彩》', 'https://www.irodori.jpf.go.jp/about.html')
    grammar('动词分类与活用', 'verb')
    grammar('形容词的辨别与用法', 'adjective')
  }
  if (/javascript|前端|html|css|web 开发/i.test(context)) {
    const mdn = (title: string, path: string) =>
      read(
        'MDN · ' + title,
        'https://developer.mozilla.org/zh-CN/docs/Learn_web_development' + path,
      )
    if (/javascript|脚本|前端/i.test(context)) {
      mdn('JavaScript 初体验', '/Core/Scripting/A_first_splash')
      mdn('给网站添加交互', '/Getting_started/Your_first_website/Adding_interactivity')
      mdn('JavaScript 核心模块', '/Core/Scripting')
    }
    mdn('Web 开发入门', '/Getting_started')
    mdn('学习 Web 开发', '')
  }
  if (/python/i.test(context)) {
    read('Python · 课前甜点', 'https://docs.python.org/zh-cn/3/tutorial/appetite.html')
    read('Python · 文档目录', 'https://docs.python.org/zh-cn/3/contents.html')
  }
  return links
}

// Only use the public search term or the chapter title. Never send excerpts, answers or notes.
export function topicFor(unit: Unit) {
  const text = (unit.keyword?.trim() || unit.title)
    .replace(/https?:\/\/\S+|\S+@\S+|\d{7,}/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 70)
  if (/应用权限|个人信息收集|必要个人信息/.test(text)) return '个人信息保护法'
  if (/个人信息与隐私/.test(text)) return '隐私权'
  if (/网络爬虫|網路爬蟲|網絡爬蟲/.test(text)) return '网络爬虫'
  return text
}
export async function lookup(term: string, signal: AbortSignal): Promise<Link[]> {
  if (!term) return []
  const host = /[\u3040-\u30ff\u3400-\u9fff]/.test(term) ? 'zh.wikipedia.org' : 'en.wikipedia.org'
  const endpoint = new URL('https://' + host + '/w/api.php')
  endpoint.search = new URLSearchParams({
    action: 'query',
    list: 'search',
    srsearch: term,
    srlimit: '12',
    srnamespace: '0',
    srprop: '',
    format: 'json',
    origin: '*',
  }).toString()
  const response = await fetch(endpoint, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    redirect: 'error',
  })
  if (!response.ok) throw new Error('未能连接资料站点')
  const data = await response.json()
  const rows = data?.query?.search
  if (!Array.isArray(rows)) throw new Error('没有可用结果')
  // Ignore remote URLs, mark-up and snippets. Build article URLs from numeric IDs only.
  return rows
    .slice(0, 12)
    .filter(
      (hit) =>
        typeof hit?.title === 'string' &&
        hit.title.trim() &&
        hit.title.length <= 180 &&
        Number.isSafeInteger(hit.pageid) &&
        hit.pageid > 0,
    )
    .map((hit) => ({
      title: hit.title.trim(),
      kind: '维基百科',
      url: 'https://' + host + '/?curid=' + hit.pageid,
    }))
}

// A saved URL may differ only in tracking parameters or the publishing channel.
function addressKey(value: string) {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return ''
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return ''
  const host = url.hostname
  const path = url.pathname.replace(/\/+$/, '')
  if (
    host === 'search.bilibili.com' ||
    host === 'www.bing.com' ||
    path === '/results' ||
    /\/search$/i.test(path)
  )
    return ''
  if (host === 'www.youtube.com' && path === '/watch') {
    const video = url.searchParams.get('v')
    return video ? 'youtube:' + video : ''
  }
  if (host === 'www.bilibili.com' && path.startsWith('/video/')) return 'bili:' + path.split('/')[2]
  if (host === 'www.court.gov.cn') {
    const id = path.match(/\/xiangqing\/(\d+)\.html$/)?.[1]
    if (id) return 'court:' + id
  }
  if (host.endsWith('.wikipedia.org') && url.searchParams.has('curid'))
    return host + ':' + url.searchParams.get('curid')
  url.hash = ''
  url.pathname = path
  for (const param of [...url.searchParams.keys()]) {
    if (
      /^(utm_.*|spm.*|share_source|share_medium|feature|si|from|ref|fbclid|gclid|vd_source|t)$/i.test(
        param,
      )
    )
      url.searchParams.delete(param)
  }
  url.searchParams.sort()
  return url.href
}

function fold(text: string) {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/網[路絡]/g, '网络')
    .replace(/爬蟲/g, '爬虫')
    .replace(/隱私權/g, '隐私权')
    .replace(/個人(?:信息|資料)/g, '个人信息')
    .replace(/[\s\p{P}·]+/gu, '')
}
function titleKey(title: string) {
  const cleaned = title.replace(/^(最高法|最高检|网信办|wordrabbit|维基百科|MDN)\s*[·:：-]\s*/i, '')
  const label = fold(cleaned)
  return label ? 'title:' + label : ''
}

// Treat the article title as evidence of relevance, not just a mention in the page text.
export function matchesTopic(unit: Unit, title: string) {
  const target = fold(title)
  if (!target) return false
  const term = topicFor(unit).normalize('NFKC').toLowerCase()
  const chunks = term.split(/[\s、,，。:：/()（）和与的及]+/u)
  const vague =
    /^(入门|课程|进阶|教学|基础|学习|讲解|教程|实践|概述|应用|信息|数据|介绍|分析|案例|原理|常见|intro|introduction|to|and|for|the|in|of|basics|course|guide|tutorial)$/
  const words = chunks
    .map((word) =>
      word.replace(
        /^(认识|了解|掌握|理解|学习|初识)|(?:入门|基础|简介|教程|详解|解析|讲解|概述)$/g,
        '',
      ),
    )
    .filter((word) => word.length >= 2 && !vague.test(word))
  if (fold(term) === target) return true
  return words.some((word) => {
    if (/^[a-z0-9]+$/.test(word))
      return title
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .includes(word)
    const part = fold(word)
    return (
      part.length >= 2 && (target.includes(part) || (target.length >= 3 && part.includes(target)))
    )
  })
}
export function relevant(unit: Unit, link: Link) {
  if (
    !link ||
    typeof link.title !== 'string' ||
    !link.title.trim() ||
    typeof link.url !== 'string' ||
    typeof link.kind !== 'string'
  )
    return false
  if (link.kind.includes('搜索') || link.title.startsWith('搜索网页') || !addressKey(link.url))
    return false
  return (
    !(link.kind === '维基百科' || /\.wikipedia\.org\//i.test(link.url)) ||
    matchesTopic(unit, link.title)
  )
}
function keys(item: Link) {
  return [addressKey(item.url), titleKey(item.title)].filter(Boolean)
}
// Old batches store raw URLs only. New ones remember normalized URLs and titles across requests.
export function history(previous: string[], current: Link[]) {
  const seen = new Set<string>()
  for (const value of previous) {
    if (typeof value !== 'string') continue
    const key = value.startsWith('https://') ? addressKey(value) : value
    if (key) seen.add(key)
  }
  for (const item of current) for (const key of keys(item)) seen.add(key)
  return seen
}
export function uniqueLinks(items: Link[], exclude: string[] = []) {
  const seen = history(exclude, [])
  return items.filter((item) => {
    const url = addressKey(item.url)
    const title = titleKey(item.title)
    if (!url || !title || seen.has(url) || seen.has(title)) return false
    seen.add(url)
    seen.add(title)
    return true
  })
}

export function recommended(course: string, unit: Unit, channel: Channel) {
  const stored = unit.recommendations?.[channel]?.links
  const cleaned = uniqueLinks((stored ?? []).filter((link) => relevant(unit, link)))
  if (cleaned.length) return cleaned.slice(0, maxLinks)
  // Existing 0.4.3 lists containing only search links or off-topic matches recover immediately.
  return uniqueLinks(resources(course, unit, channel))
}

export async function discover(
  course: string,
  unit: Unit,
  channel: Channel,
  current: Link[],
  mode: Mode,
  signal: AbortSignal,
  online: typeof lookup = lookup,
): Promise<{ batch?: Batch; message: string }> {
  if (signal.aborted) return { message: '' }
  const saved = unit.recommendations?.[channel]
  const valid = uniqueLinks(current.filter((link) => relevant(unit, link)))
  const seen = history(saved?.seen ?? [], valid)
  const keep = mode === 'append' ? valid : []
  const limit = Math.min(3, maxLinks - keep.length)
  if (limit <= 0) return { message: '当前资料已满，可以换一批。' }
  let hits = uniqueLinks(catalog(course, unit, channel), [...seen])
  const term = topicFor(unit)
  let offline = false
  if (hits.length < Math.min(2, limit) && term) {
    try {
      const found = await online(term, signal)
      hits = uniqueLinks([...hits, ...found.filter((link) => relevant(unit, link))], [...seen])
    } catch {
      offline = true
    }
  }
  if (signal.aborted) return { message: '' }
  const add = hits.slice(0, limit)
  if (!add.length) {
    const message = offline ? '在线检索暂时不可用。' : '没有找到新的相关资料。'
    return { message: message + (valid.length ? '已保留原列表。' : '可以使用下方的搜索入口。') }
  }
  return { batch: { links: [...keep, ...add], seen: [...history([...seen], add)] }, message: '' }
}
