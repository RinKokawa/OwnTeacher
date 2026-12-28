import test from 'node:test'
import assert from 'node:assert/strict'
import { findMaterials, initialTerm, libraryLinks, publicTerm, refine } from '../src/materials.ts'
import { ratingKey } from '../src/playback.ts'
import { recommended } from '../src/discovery.ts'

const course = '高级软件架构师核心容错与权衡实战'
const unit = {title:'识别级联故障与服务雪崩根因',keyword:'软件架构 分布式系统级联故障与服务雪崩', material:'不要发送摘录', body:'不要发送正文', objective:'不要公开目标'}
const video = {title:'微服务 Sentinel 熔断降级',kind:'哔哩哔哩',url:'https://www.bilibili.com/video/BV1br4y1v7Tz/'}
const article = {title:'微服务雪崩问题剖析 Sentinel',kind:'网页',url:'https://example.org/cascade'}
const signal = new AbortController().signal

test('不合适的分集不保留、不参与助教筛选，也不影响其他分集', async () => {
  const key = ratingKey(video.url + '?p=1')
  assert.notEqual(key, ratingKey(video.url + '?p=2'))
  let candidates
  const {batch} = await findMaterials(course,unit,'bili',[video],'append',signal,{
    exclude: link => ratingKey(link.url) === key,
    search: async (_,v) => v ? [video] : [article],
    rank: async data => { candidates = data; return '{"picks":[{"id":1}]}' },
  })
  assert.doesNotMatch(candidates, /熔断降级/)
  assert.ok(batch.links.every(link => link.url !== video.url))
})

test('Library matches the course and separates official exam references from general learning', () => {
  const rows = libraryLinks(course,unit)
  assert.ok(rows.some(l => l.url.endsWith('/guides/system-architect.md')))
  assert.ok(rows.some(l => l.kind.includes('社区')))
  assert.ok(!rows.some(l => l.kind.includes('官方')))
  assert.ok(libraryLinks('JLPT',{title:'考试安排'}).some(l => l.kind.includes('官方')))
  assert.deepEqual(libraryLinks('烹饪',{title:'蒸蛋'}),[])
})

test('refines from actual headings and only sends public terms to search', async () => {
  const calls = []
  const {batch} = await findMaterials(course,unit,'bili',[],'append',signal,{
    search:async(q,v) => {calls.push([q,v]);return v ? [video,{...video,title:'滑雪雪崩游戏',url:'https://www.bilibili.com/video/BV1xw1VBbEbT/'}] : [article]},
    rank:async data => {
      assert.doesNotMatch(data,/不要|滑雪|https:/)
      return JSON.stringify({picks:JSON.parse(data).filter(c=>c.title===video.title || c.title===article.title).map(c=>({id:c.id,reason:'分析传播路径',url:'https://invented.example/'}))})
    },
  })
  assert.equal(initialTerm(unit),'微服务 服务雪崩')
  assert.ok(calls.some(([q,v])=>v && q==='Sentinel熔断降级'))
  assert.ok(calls.length<=6)
  assert.doesNotMatch(JSON.stringify(calls),/不要/)
  assert.deepEqual(batch.links.map(l=>l.url),[video.url,article.url])
  assert.ok(batch.links.every(l=>l.reason==='分析传播路径'))
  assert.equal(publicTerm('资料 https://foo.bar/a foo@mail.test 1234567890'),'资料')
  assert.notEqual(refine('Python asyncio',[],2),refine('Python asyncio',[{title:'asyncio programming'}],2))
})

test('assistant cannot create links, failures preserve local recommendations and dedupe after reload', async () => {
  const fail = async()=>{throw Error('offline')}
  const {batch,message} = await findMaterials(course,unit,'bili',[],'replace',signal,{
    search:fail, wiki:fail, rank:async()=>'{"picks":[{"id":999,"url":"https://fake.example/"}]}',
  })
  assert.match(message,/不可用/)
  assert.ok(batch.links.some(l=>l.source==='library'))
  assert.ok(batch.links.every(l=>!l.url.includes('fake.example')))
  const saved = {...unit,recommendations:{bili:batch}}
  assert.deepEqual(recommended(course,saved,'bili'),batch.links)
  const more = await findMaterials(course,saved,'bili',batch.links,'replace',signal,{search:fail})
  assert.ok(more.batch.links.every(x=>!batch.links.some(y=>x.url===y.url)))
})

test('video preference, cancellation, and empty replacement are respected',async()=>{
  const ac = new AbortController()
  let ranked = false
  const aborted = await findMaterials(course,unit,'youtube',[],'append',ac.signal,{
    search:async(_,v)=>{assert.equal(v,false);ac.abort();return [article]}, rank:async()=>{ranked=true;return '{}'},
  })
  assert.ok(ac.signal.aborted && !ranked && !aborted.batch)
  const empty = await findMaterials('烹饪',{title:'蒸蛋'},'youtube',[article],'replace',signal,{search:async()=>[]})
  assert.equal(empty.batch,undefined)
})
