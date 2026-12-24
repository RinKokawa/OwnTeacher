import test from 'node:test'
import assert from 'node:assert/strict'
import {
  discover,
  topicFor,
  lookup,
  maxLinks,
  recommended,
  uniqueLinks,
  matchesTopic,
} from '../src/discovery.ts'
import { resources, searchShortcuts } from '../src/resources.ts'
const signal = new AbortController().signal
const denied = async () => {
  throw Error('offline')
}
const urls = (links) => links.map((x) => x.url)

test('permissions lesson: append keeps originals, replace skips previously shown URLs', async () => {
  const unit = {
    title: '应用权限与个人信息收集的合法边界',
    body: '讲义',
    material: '笔记',
    learning: { cursor: 4 },
  }
  const original = resources('法考', unit, 'bili')
  const first = await discover('法考', unit, 'bili', original, 'append', signal, denied)
  assert.deepEqual(first.batch.links.slice(0, original.length), original)
  assert.equal(first.batch.links.length, original.length + 3)
  assert.ok(first.batch.links.some((x) => x.url.includes('www.cac.gov.cn')))
  assert.ok(first.batch.links.some((x) => x.url.includes('www.court.gov.cn')))
  unit.recommendations = { bili: first.batch }
  const second = await discover('法考', unit, 'bili', first.batch.links, 'replace', signal, denied)
  assert.ok(second.batch.links.every((x) => !urls(first.batch.links).includes(x.url)))
  assert.equal(unit.material, '笔记')
  assert.equal(unit.learning.cursor, 4)
  const yt = await discover('法考', unit, 'youtube', [], 'replace', signal, denied)
  assert.ok(yt.batch.links.every((x) => !x.url.includes('bilibili.com')))
  assert.ok(searchShortcuts('法考', unit, 'youtube')[0].url.includes('youtube.com'))
})
test('request contains only the search phrase and untrusted URLs are ignored', async (t) => {
  const unit = { title: '非公开目标', keyword: '火山 学习', material: '个人摘录', body: '课文' }
  const link = { title: '火山', pageid: 1034, url: 'https://example.org/' }
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url.host, 'zh.wikipedia.org')
    assert.equal(url.searchParams.get('srsearch'), '火山 学习')
    assert.equal(options.credentials, 'omit')
    assert.equal(options.referrerPolicy, 'no-referrer')
    return Response.json({
      query: { search: [link, { title: '错误', pageid: -3 }, link, { title: '', pageid: 99 }] },
    })
  })
  const result = await discover('私密', unit, 'bili', [], 'replace', signal, lookup)
  assert.deepEqual(
    result.batch.links.filter((x) => x.kind === '维基百科').map((x) => x.url),
    ['https://zh.wikipedia.org/?curid=1034'],
  )
  assert.equal(topicFor({ title: '物理 abc@example.com 13912345678' }), '物理')
})
test('offline searches never manufacture new links and cancellation never replaces the list', async () => {
  const unit = { title: '函数极限' }
  const result = await discover('', unit, 'youtube', [], 'replace', signal, denied)
  assert.equal(result.batch, undefined)
  assert.match(result.message, /在线检索暂时不可用/)
  const controller = new AbortController()
  const cancel = await discover('', unit, 'bili', [], 'append', controller.signal, async () => {
    controller.abort()
    return []
  })
  assert.equal(cancel.batch, undefined)
  const full = await discover(
    '',
    unit,
    'bili',
    Array.from({ length: maxLinks }, (_, i) => ({
      url: 'https://www.court.gov.cn/zixun/xiangqing/' + i + '.html',
      title: '案例' + i,
      kind: '阅读',
    })),
    'append',
    signal,
    denied,
  )
  assert.equal(full.batch, undefined)
})
test('topic-specific pages remain unique for repeated requests', async () => {
  const unit = { title: '日语助词' }
  let links = resources('日语', unit, 'bili')
  for (let i = 0; i < 3; i++) {
    const { batch } = await discover('日语', unit, 'bili', links, 'append', signal, denied)
    unit.recommendations = { bili: batch }
    assert.ok(batch.links.length > links.length)
    links = batch.links
    assert.equal(new Set(urls(links)).size, links.length)
  }
})

test('0.4.3: old entries are filtered without writing to the original course', async () => {
  const title = '公开信息、网络爬虫与数据传播'
  const course = '法考专项入门'
  const old = [
    ...['', ' 案例解析', ' 入门讲解'].map((extra) => ({
      kind: '哔哩哔哩搜索',
      title: title + extra,
      url: 'https://search.bilibili.com/all?keyword=' + encodeURIComponent(title + extra),
    })),
    { kind: '网页搜索', title, url: 'https://www.bing.com/search?q=' + encodeURIComponent(title) },
    ...['知乎', '豆瓣', '數碼暴龍 LAST EVOLUTION 絆', '互联网档案馆'].map((title, i) => ({
      kind: '维基百科',
      title,
      url: 'https://zh.wikipedia.org/?curid=' + (i + 100),
    })),
  ]
  const unit = {
    title,
    material: '笔记',
    recommendations: { bili: { links: old, seen: urls(old), round: 2 } },
  }
  const snapshot = structuredClone(unit)
  let links = recommended(course, unit, 'bili')
  assert.deepEqual(unit, snapshot)
  assert.equal(links.length, 3)
  assert.ok(links.every((l) => !urls(old).includes(l.url)))
  assert.ok(links.some((l) => l.url.includes('471171')))
  assert.equal(topicFor(unit), '网络爬虫')
  assert.ok(matchesTopic(unit, '網路爬蟲'))
  assert.ok(!matchesTopic(unit, '互联网档案馆'))
  const shown = new Set(urls(links))
  const internet = async () => [
    ...old,
    { kind: '维基百科', title: '網路爬蟲', url: 'https://zh.wikipedia.org/?curid=111' },
  ]
  for (const mode of ['append', 'replace', 'append']) {
    const { batch } = await discover(course, unit, 'bili', links, mode, signal, internet)
    assert.ok(batch)
    const added = mode === 'append' ? batch.links.slice(links.length) : batch.links
    assert.ok(added.length > 0)
    for (const link of added) {
      assert.ok(!shown.has(link.url) && !urls(old).includes(link.url))
      shown.add(link.url)
    }
    unit.recommendations.bili = JSON.parse(JSON.stringify(batch))
    links = recommended(course, unit, 'bili')
    assert.deepEqual(links, batch.links)
  }
  for (const mode of ['replace', 'append']) {
    const result = await discover(course, unit, 'bili', links, mode, signal, internet)
    assert.equal(result.batch, undefined)
    assert.match(result.message, /保留原列表/)
  }
})
test('tracking, fragments, alternate publication paths and equivalent titles do not repeat', () => {
  const examples = [
    { title: '判例', url: 'https://www.court.gov.cn/fabu/xiangqing/100.html' },
    { title: '判例改名', url: 'https://www.court.gov.cn/zixun/xiangqing/100.html?utm_source=foo' },
    { title: '最高法 · 判 例！', url: 'https://www.court.gov.cn/zixun/xiangqing/101.html' },
    { title: '视频', url: 'https://www.bilibili.com/video/BV1ABC/?spm_id_from=123' },
    { title: '视频别名', url: 'https://www.bilibili.com/video/BV1ABC/#x' },
    {
      title: '日语助词',
      url: 'https://wordrabbit.jp/grammar/postpositional_particle/?utm_source=a#top',
    },
    { title: '助词', url: 'https://wordrabbit.jp/grammar/postpositional_particle' },
    { title: '同一主题的独立材料', url: 'https://wordrabbit.jp/grammar/subject' },
  ]
  assert.deepEqual(uniqueLinks(examples), [examples[0], examples[3], examples[5], examples[7]])
})
test('a second batch cannot return a previously replaced article under a new URL', async () => {
  const unit = { title: '火山' }
  const old = { kind: '维基百科', title: '火山分类', url: 'https://zh.wikipedia.org/?curid=4' }
  const next = { kind: '维基百科', title: '火山地貌', url: 'https://zh.wikipedia.org/?curid=9' }
  const first = await discover('地理', unit, 'bili', [old], 'replace', signal, async () => [next])
  unit.recommendations = { bili: first.batch }
  const again = await discover('地理', unit, 'bili', [next], 'append', signal, async () => [
    { ...old, url: 'https://zh.wikipedia.org/?curid=6' },
  ])
  assert.equal(again.batch, undefined)
})
