import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { HttpBridge } from '../src/bridge/http.ts'

async function listen(handler) {
  const server = http.createServer(async (req, res) => {
    let raw = ''
    for await (const chunk of req) raw += chunk
    const body = raw ? JSON.parse(raw) : undefined
    const out = await handler({ method: req.method, url: req.url, headers: req.headers, body })
    res.writeHead(out.status ?? 200, { 'Content-Type': 'application/json' })
    res.end(out.body === undefined ? '' : JSON.stringify(out.body))
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  return { server, base: 'http://127.0.0.1:' + server.address().port }
}

test('HttpBridge speaks the remote API protocol', async (t) => {
  const seen = []
  const { server, base } = await listen((req) => {
    seen.push(req)
    if (req.method === 'GET' && req.url === '/api/workspace')
      return { body: { root: 'server-root', lessons: [], engines: [{ name: 'pi', available: true }] } }
    if (req.method === 'GET' && req.url === '/api/notes/c-1') return { body: { body: '# 笔记' } }
    if (req.method === 'GET' && req.url === '/api/notes/empty') return { body: {} }
    if (req.method === 'GET' && req.url === '/api/updates') return { body: [{ source: 'GitHub', release: null, error: null, newer: false }] }
    if (req.method === 'POST' && req.url === '/api/ask') {
      if (req.body.task === 'plan' && req.body.id === 'bad') return { status: 400, body: { error: '请先完成本次基础小测' } }
      return { body: { text: '回答：' + req.body.task } }
    }
    if (req.method === 'POST' && req.url === '/api/models') return { body: { models: ['pi/small'] } }
    if (req.method === 'POST' && req.url === '/api/materials/search') return { body: [{ title: '资料', url: 'https://www.bilibili.com/video/BV1', kind: '视频' }] }
    return { body: {} }
  })
  t.after(() => { server.closeAllConnections(); server.close() })
  const opened = []
  const bridge = new HttpBridge({ baseUrl: base + '/api/', token: () => 'secret', open: (url) => opened.push(url) })

  assert.equal(bridge.kind, 'http')
  assert.equal(bridge.native, false)
  assert.equal(bridge.assistant, true)

  assert.deepEqual(await bridge.loadWorkspace(), {
    root: 'server-root',
    lessons: [],
    engines: [{ name: 'pi', available: true }],
  })
  assert.equal(seen.at(-1).headers.authorization, 'Bearer secret')

  await bridge.saveLesson({ id: 'a/b', title: '课程' })
  assert.equal(seen.at(-1).method, 'PUT')
  assert.equal(seen.at(-1).url, '/api/lessons/a%2Fb')
  assert.deepEqual(seen.at(-1).body, { id: 'a/b', title: '课程' })

  await bridge.setTrashed({ id: 'c-1' }, 123)
  assert.equal(seen.at(-1).url, '/api/lessons/c-1/trash')
  assert.deepEqual(seen.at(-1).body, { deletedAt: 123 })

  assert.equal(await bridge.readNote('c-1'), '# 笔记')
  assert.equal(await bridge.readNote('empty'), '')
  await bridge.writeNote('c-1', '新的笔记')
  assert.equal(seen.at(-1).method, 'PUT')
  assert.equal(seen.at(-1).url, '/api/notes/c-1')
  assert.deepEqual(seen.at(-1).body, { body: '新的笔记' })

  assert.equal(await bridge.ask({ id: 'c-1', provider: 'pi', model: '', task: 'teach' }), '回答：teach')
  await assert.rejects(bridge.ask({ id: 'bad', provider: 'pi', model: '', task: 'plan' }), /请先完成本次基础小测/)

  await bridge.cancel('c-1')
  assert.equal(seen.at(-1).url, '/api/cancel')
  assert.deepEqual(seen.at(-1).body, { id: 'c-1' })

  assert.deepEqual(await bridge.modelList('pi'), ['pi/small'])
  assert.equal((await bridge.checkUpdates())[0].source, 'GitHub')
  assert.deepEqual(await bridge.searchMaterials('微服务', true), [
    { title: '资料', url: 'https://www.bilibili.com/video/BV1', kind: '视频' },
  ])
  assert.deepEqual(seen.at(-1).body, { term: '微服务', video: true })

  assert.equal(await bridge.windowAction('close'), false)
  await assert.rejects(bridge.connectProvider('minimax', 'sk-x'), /暂不支持/)

  await bridge.openRelease('GitHub', 'v0.7.0')
  await bridge.openRelease('Gitee', '0.7.0')
  await assert.rejects(bridge.openRelease('GitHub', 'latest'), /版本号无效/)
  await bridge.openResource('https://zh.wikipedia.org/?curid=1')
  await bridge.openMaterial('c-1', 0, 'https://www.bilibili.com/video/BV1')
  assert.deepEqual(opened, [
    'https://github.com/RinKokawa/OwnTeacher/releases/tag/v0.7.0',
    'https://gitee.com/rinkokawa/own-teacher/releases/0.7.0',
    'https://zh.wikipedia.org/?curid=1',
    'https://www.bilibili.com/video/BV1',
  ])
})

test('HttpBridge reports server and transport errors as readable messages', async (t) => {
  const { server, base } = await listen(() => ({ status: 503, body: { error: '云端助教暂时不可用' } }))
  t.after(() => { server.closeAllConnections(); server.close() })
  const bridge = new HttpBridge({ baseUrl: base })
  await assert.rejects(bridge.loadWorkspace(), /云端助教暂时不可用/)

  const plain = await listen(() => ({ status: 500, body: undefined }))
  t.after(() => { plain.server.closeAllConnections(); plain.server.close() })
  await assert.rejects(new HttpBridge({ baseUrl: plain.base }).loadWorkspace(), /助教服务请求失败（500）/)
})

test('HttpBridge rejects an ask response without text', async (t) => {
  const { server, base } = await listen(() => ({ body: { ok: true } }))
  t.after(() => { server.closeAllConnections(); server.close() })
  await assert.rejects(new HttpBridge({ baseUrl: base }).ask({ id: 'x', provider: 'pi', model: '', task: 'chat' }), /没有返回内容/)
})
