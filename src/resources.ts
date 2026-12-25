import type { Unit } from './model'
export type Platform = 'auto' | 'bili' | 'youtube'
export function autoPlatform(zone: string, lang: string) {
  return /^(Asia\/(Shanghai|Chongqing|Harbin|Urumqi|Chungking)|PRC)$/.test(zone) ||
    (!zone && /^zh-cn/i.test(lang))
    ? 'bili'
    : 'youtube'
}
export type Link = { title: string; url: string; kind: string; reason?: string; source?: 'web' | 'video' | 'library' | 'guide' }

export function isPublicDataLesson(course: string, unit: Unit) {
  const topic = unit.title + ' ' + (unit.keyword || '')
  return (
    /已公开的?个人信息|公开信息|公开的个人信息|爬虫|数据抓取/.test(topic) &&
    /法律|法考|隐私|个人信息|数据传播|合法|合规|侵权/.test(course + ' ' + topic)
  )
}

// Search shortcuts are actions, never part of the recommendation list or its history.
export function searchShortcuts(course: string, unit: Unit, platform: 'bili' | 'youtube') {
  const japanese = /日语|日語|日本語|日本语|Japanese|JLPT/i.test(course + ' ' + unit.title)
  const key = (unit.keyword?.trim() || (japanese ? '日语 ' : '') + unit.title).slice(0, 70)
  const query = encodeURIComponent(key)
  const bili = platform === 'bili'
  return [
    {
      label: bili ? 'B 站' : 'YouTube',
      url:
        (bili
          ? 'https://search.bilibili.com/all?keyword='
          : 'https://www.youtube.com/results?search_query=') + query,
    },
    { label: '网页', url: 'https://www.bing.com/search?q=' + query },
  ]
}

export function resources(title: string, unit: Unit, platform: 'bili' | 'youtube') {
  const bili = platform === 'bili'
  const name = bili ? '哔哩哔哩' : 'YouTube'
  const topic = unit.title + ' ' + (unit.keyword || '')
  const context = title + ' ' + topic
  const jp = /日语|日語|日本語|日本语|Japanese|JLPT/i.test(context)
  const law = /个人信息|隐私|人格权/.test(topic)
  const items: Link[] = []
  const video = (title: string, id: string) =>
    items.push({
      kind: name,
      title,
      url: bili
        ? 'https://www.bilibili.com/video/' + id + '/'
        : 'https://www.youtube.com/watch?v=' + id,
    })
  const site = (title: string, url: string) => items.push({ kind: '阅读', title, url })
  if (isPublicDataLesson(title, unit)) {
    site(
      '最高法 · 已公开的个人信息能随便用吗？',
      'https://www.court.gov.cn/zixun/xiangqing/471171.html',
    )
    if (bili) video('爬虫的法律风险', 'BV1A6xKz6Ebd')
    site(
      '个人信息保护法 · 查阅第 27 条',
      'https://www.samr.gov.cn/wljys/gzzd/art/2023/art_3ef1e889c1e644d4b65b5f5c7f432386.html',
    )
  } else if (jp) {
    if (bili && /か.*や|や.*か/.test(topic))
      video('音速日語 · 「か」和「や」的用法', 'BV1pt421G77Z')
    else if (bili && /入门|入門|基础|初级|助词|助詞|五十音|假名|です|N5/i.test(topic))
      video('井上老師 · 初级日语入门系列', 'BV1yb41187WA')
    else if (!bili && /动词|動詞|verb/i.test(topic))
      video('Japanese Ammo · 初级动词变形', 'V4simApUbuI')
    else if (!bili && /入门|基础|助词|助詞|です|N5/i.test(topic))
      video('Japanese Ammo · X は Y です', 'GUymRdqBglo')
    if (/助詞|助词|は.*が/.test(topic))
      site('wordrabbit · 助词的分类与用法', 'https://wordrabbit.jp/grammar/postpositional_particle')
    else site('wordrabbit · 日语语法索引', 'https://wordrabbit.jp/grammar/')
  } else if (law) {
    if (bili && /隐私/.test(topic))
      video('民法杨烁 · 个人信息权益和隐私权有何区别？', 'BV1iTZNYdEpL')
    site(
      '个人信息保护法 · 对照第 4、28、73 条',
      'https://www.samr.gov.cn/wljys/gzzd/art/2023/art_3ef1e889c1e644d4b65b5f5c7f432386.html',
    )
    if (/隐私|人格权/.test(topic))
      site(
        '民法典 · 查找第 1032 至 1034 条',
        'https://www.court.gov.cn/zixun/xiangqing/233181.html',
      )
  } else if (/javascript|html|css|前端|web 开发/i.test(context))
    site('MDN · 学习 Web 开发', 'https://developer.mozilla.org/zh-CN/docs/Learn_web_development')
  else if (/python/i.test(context))
    site('Python · 官方教程', 'https://docs.python.org/zh-cn/3/tutorial/')
  return items
}
