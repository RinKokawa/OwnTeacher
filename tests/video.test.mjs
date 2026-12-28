import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const script = readFileSync(new URL('../src-tauri/src/video.js', import.meta.url), 'utf8')

async function loginPage(target, results) {
  let retry, button
  const redirects = []
  const window = { addEventListener() {} }
  window.top = window
  const location = new URL('https://passport.bilibili.com/login')
  location.searchParams.set('gourl', target)
  location.replace = url => redirects.push(url)
  runInNewContext(script, {
    window, location, URL, URLSearchParams, AbortSignal,
    document: {
      createElement: () => ({ style: {} }),
      body: { append(node) { button = node } },
    },
    fetch: async () => ({ json: async () => results.shift() }),
    setTimeout(fn) { retry = fn }, clearTimeout() { retry = undefined },
  })
  await new Promise(resolve => setImmediate(resolve))
  return { redirects, button, poll: () => retry() }
}

test('扫码后登录页未跳转时，等待确认再自动返回原分集，且只返回一次', async () => {
  const target = 'https://www.bilibili.com/video/BV1yb41187WA/?p=2&autoplay=0'
  const page = await loginPage(target, [{ code: -101 }, { code: -500 }, { code: 0, data: { isLogin: true } }])
  await page.poll()
  assert.deepEqual(page.redirects, [])
  await page.poll()
  page.button.onclick()
  assert.deepEqual(page.redirects, [target])
})

test('允许手动回到原视频重新检查登录，拒绝跳到其他站点', async () => {
  const target = 'https://www.bilibili.com/video/BV1yb41187WA/'
  const page = await loginPage(target, [{ code: -101 }])
  page.button.onclick()
  assert.deepEqual(page.redirects, [target])
  const invalid = await loginPage('https://www.bilibili.com.example.org/video/BV1/', [])
  assert.equal(invalid.button, undefined)
  assert.deepEqual(invalid.redirects, [])
})

async function player(url, positions, result = { code: 0, data: { isLogin: true } }) {
  let tick, poll, dialog, destination
  let now = 0
  const attributes = new Set()
  const events = {}
  class HTMLMediaElement {
    duration = 120
    currentTime = 0
    paused = true
    async play() { this.paused = false }
    pause() { this.paused = true }
  }
  const media = new HTMLMediaElement()
  const window = { addEventListener() {}, ytcfg: { get: () => true } }
  window.top = window
  const location = new URL(url)
  location.assign = target => { destination = target }
  runInNewContext(script, {
    window, URL, URLSearchParams, location, HTMLMediaElement, DOMException, AbortSignal,
    performance: { timeOrigin: 10000, now: () => now },
    history: { pushState() {}, replaceState() {} },
    fetch: async () => ({ json: async () => result }),
    setInterval(callback, delay) {
      if (delay === 1000) tick = callback
      if (delay === 100) poll = callback
    },
    document: {
      documentElement: {
        toggleAttribute(name, enabled) { enabled ? attributes.add(name) : attributes.delete(name) },
      },
      head: { append() {} },
      body: { append(node) { dialog = node } },
      createElement: () => ({
        style: {}, children: [], showModal() {}, remove() {},
        append(...nodes) { this.children.push(...nodes) },
      }),
      addEventListener(type, fn) { events[type] = fn },
      removeEventListener(type) { delete events[type] },
      querySelector: selector => selector.includes('video') ? media : null,
    },
    localStorage: {
      getItem: key => positions.get(key),
      setItem: (key, value) => positions.set(key, value),
      removeItem: key => positions.delete(key),
    },
  })
  await assert.rejects(media.play(), { name: 'NotAllowedError' })
  await new Promise(resolve => setImmediate(resolve))
  tick()
  return { media, tick, advance(ms) { now += ms; poll() },
    get idle() { return attributes.has('data-ot-idle') },
    get dialog() { return dialog }, events, sample: window.__otPlayback, destination: () => destination }
}

test('未登录禁止试看和写入进度，告知本机保存，登录后返回原分集', async () => {
  const url = 'https://www.bilibili.com/video/BV1yb41187WA/?p=2'
  const positions = new Map()
  const page = await player(url, positions, { code: -101 })
  await assert.rejects(page.media.play(), { name: 'NotAllowedError' })
  page.media.paused = false
  page.events.play({ target: page.media })
  assert.equal(page.media.paused, true)
  page.media.currentTime = 20
  page.tick()
  assert.equal(positions.size, 0)
  const [, message, actions] = page.dialog.children
  assert.match(message.textContent, /30 秒.*保存在本机/)
  actions.children[1].onclick()
  assert.equal(page.destination().hostname, 'passport.bilibili.com')
  assert.equal(page.destination().searchParams.get('gourl'), url)
})

test('B 站播放时静止两秒隐藏，移动、暂停和片尾立即恢复，不接管 YouTube', async () => {
  const page = await player('https://www.bilibili.com/video/BV1yb41187WA/', new Map())
  page.advance(1900)
  assert.equal(page.idle, false)
  page.events.pointermove()
  page.advance(100)
  assert.equal(page.idle, false)
  page.advance(1900)
  assert.equal(page.idle, true)
  page.events.pointermove()
  assert.equal(page.idle, false)
  page.advance(2000)
  page.media.pause()
  page.events.pause({ target: page.media })
  assert.equal(page.idle, false)
  page.advance(3000)
  assert.equal(page.idle, false)
  await page.media.play()
  page.advance(2000)
  assert.equal(page.idle, true)
  page.events.ended({ target: page.media, stopImmediatePropagation() {} })
  assert.equal(page.idle, false)
  const yt = await player('https://www.youtube.com/watch?v=GUymRdqBglo', new Map())
  yt.advance(3000)
  assert.equal(yt.idle, false)
})

test('登录状态未知时不播放，提供重试', async () => {
  const page = await player('https://www.bilibili.com/video/BV1yb41187WA/', new Map(), { code: -500 })
  assert.equal(page.media.paused, true)
  assert.equal(page.dialog.children[2].children[1].textContent, '重试')
})

test('播放窗口自动播放、按分集续播，播完清除位置', async () => {
  const positions = new Map()
  const url = 'https://www.bilibili.com/video/BV1yb41187WA/'
  const first = await player(url, positions)
  assert.equal(first.media.paused, false)
  first.media.currentTime = 43.5
  first.tick()
  assert.equal((await player(url + '?p=2', positions)).media.currentTime, 0)
  const resumed = await player(url + '?p=1', positions)
  assert.equal(resumed.media.currentTime, 43)
  resumed.media.currentTime = 120
  resumed.tick()
  assert.equal(positions.size, 0)
})

test('片尾拦截连播，重播与返回学习都保留原分集完成标记', async () => {
  const page = await player('https://www.bilibili.com/video/BV1yb41187WA/?p=2', new Map())
  const end = () => {
    let stopped = false
    page.events.ended({ target: page.media, stopImmediatePropagation() { stopped = true } })
    assert.equal(stopped, true)
    assert.equal(page.media.paused, true)
    assert.equal(page.sample().completed, true)
    assert.equal(page.sample().part, 2)
    assert.equal(page.sample().position, 120)
  }
  end()
  await assert.rejects(page.media.play())
  const [helpful, skip] = page.dialog.children[3].children
  skip.onclick()
  assert.equal(page.sample().rating, 'skip')
  assert.equal(page.sample().rating, undefined)
  skip.onclick()
  assert.equal(page.sample().rating, 'clear')
  helpful.onclick()
  assert.match(page.dialog.children[0].src, /^data:image\/svg\+xml/)
  page.dialog.children.find(node => node.textContent === '再看一遍').onclick()
  assert.equal(page.media.paused, false)
  assert.equal(page.sample().rating, 'helpful')
  assert.equal(page.sample().position, 0)
  assert.equal(page.sample().completed, true)
  end()
  page.dialog.children.find(node => node.textContent === '返回学习').onclick()
  page.dialog.children[3].children[1].onclick()
  const last = page.sample()
  assert.equal(last.leave, true)
  assert.equal(last.rating, 'skip')
})

test('YouTube 续播按视频 ID 区分，与自动播放参数无关', async () => {
  const positions = new Map()
  const url = 'https://www.youtube.com/watch?v=GUymRdqBglo'
  const first = await player(url, positions)
  first.media.currentTime = 30
  first.tick()
  assert.equal((await player(url + '&autoplay=1', positions)).media.currentTime, 30)
  assert.equal((await player('https://www.youtube.com/watch?v=V4simApUbuI', positions)).media.currentTime, 0)
})
