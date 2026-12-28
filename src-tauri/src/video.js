// Runs only in the player. No classroom IPC, account data or page content is needed.
;(() => {
  if (window !== window.top) return
  const passport = location.hostname === 'passport.bilibili.com'
  const bili = passport || location.hostname === 'www.bilibili.com'
  if (passport) {
    // QR confirmation can establish the session without finishing the site's redirect.
    const raw = new URLSearchParams(location.search).get('gourl')
    if (!raw || !URL.canParse(raw)) return
    const target = new URL(raw)
    if (target.origin !== 'https://www.bilibili.com' || target.username || target.password ||
        !/^\/video\/\w+\/?$/.test(target.pathname)) return

    let stopped = false
    let timer
    function stop() {
      stopped = true
      clearTimeout(timer)
    }
    function resume() {
      if (stopped) return
      stop()
      // The video page checks again before it permits playback.
      location.replace(target.href)
    }
    const deadline = Date.now() + 5 * 60000
    async function poll() {
      try {
        if (await signedIn()) return resume()
      } catch {
        // Temporary network errors do not establish a session.
      }
      if (!stopped && Date.now() < deadline) timer = setTimeout(poll, 2500)
    }
    function start() {
      const button = document.createElement('button')
      button.textContent = '已确认，返回视频'
      button.style.cssText = 'position:fixed;right:24px;bottom:24px;z-index:2147483647;border:none;border-radius:9px;background:#222;color:white;padding:12px 18px;font:14px system-ui;cursor:pointer'
      button.onclick = resume
      document.body.append(button)
      poll()
    }
    window.addEventListener('pagehide', stop, { once: true })
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true })
    else start()
    return
  }
  if (!bili && location.hostname !== 'www.youtube.com') return

  function progressKey(url = location) {
    const params = new URLSearchParams(url.search)
    const id = bili
      ? url.pathname.match(/^\/video\/(\w+)/)?.[1]
      : url.pathname === '/watch' && params.get('v')
    return id && `ownteacher:resume:${id}:${bili ? params.get('p') || '1' : '1'}`
  }

  const lesson = progressKey()
  if (!lesson) return
  const originalUrl = location.href
  const part = Number(lesson.split(':')[3])
  let finished = false, completed = false, leave = false
  let finalSample, rating, pendingRating
  // Keep native controls, subtitles and danmaku. Do not move the site's player
  // out of its component tree (that would reset playback on a re-render).
  let lastInput = performance.now()
  let idle = false
  function setIdle(value) {
    if (!bili || idle === value) return
    idle = value
    document.documentElement.toggleAttribute('data-ot-idle', value)
  }
  function wake() {
    lastInput = performance.now()
    setIdle(false)
  }
  if (bili) {
    for (const type of ['pointermove', 'pointerdown', 'pointerup', 'keydown', 'wheel'])
      document.addEventListener(type, wake, { capture: true, passive: true })
    document.addEventListener('pause', event => {
      if (event.target === active) wake()
    }, true)
  }

  function focusPlayer() {
    const root = bili ? '.bpx-player-container' : '#movie_player'
    const style = document.createElement('style')
    style.textContent = `
      html, body { background:#101110 !important; overflow:hidden !important; margin:0 !important; }
      body:has(${root}) :is(div,header,footer,nav,aside,section,main,ytd-masthead,ytd-comments):not(:has(${root})):not(${root}, ${root} *, dialog, dialog *) {
        display:none !important;
      }
      body :has(${root}) { transform:none !important; contain:none !important; overflow:visible !important; }
      ${root} {
        position:fixed !important; inset:0 !important; z-index:2147483600 !important;
        width:100vw !important; height:100vh !important; max-width:none !important; max-height:none !important;
        margin:0 !important; padding:0 !important; border-radius:0 !important; background:#000 !important;
      }
      /* Keep the site's visibility anchor in view. A fixed child alone leaves
         a collapsed, off-screen slot and can trigger the draggable mini player. */
      #playerWrap:has(.bpx-player-container), #bilibili-player:has(.bpx-player-container) {
        position:fixed !important; inset:0 !important; margin:0 !important;
        width:100vw !important; height:100vh !important; max-width:none !important;
      }
      .bpx-player-container, .bpx-player-container :is(.bpx-player-video-area,
        .bpx-player-video-wrap, video, bwp-video, .bpx-player-dm-wrap, canvas) {
        cursor:default !important;
      }
      .bpx-player-container[data-screen="mini"] :is([class*="-mini-"], [class*="-miniplayer-"]) {
        cursor:default !important;
      }
      html[data-ot-idle] .bpx-player-container:not(:has(.bpx-player-control-wrap:hover, :active, :focus-visible)) {
        &, & * { cursor:none !important; }
        & :is(.bpx-player-state-play, .bpx-player-state-pause, .bpx-player-control-wrap,
          .bpx-player-mini-mask, .bpx-player-mini-control, .bpx-player-mini-warp,
          .bpx-player-mini-wrap, .bpx-player-miniplayer) {
          opacity:0 !important;
        }
      }
      .bpx-player-ctrl-next, .bpx-player-ending, .bpx-player-ending-panel,
      .bpx-player-ctrl-playlist, .bpx-player-ctrl-prev, .bpx-player-top-wrap,
      .bpx-player-video-popup-follow, .bpx-player-video-popup-triple,
      .ytp-next-button, .ytp-prev-button, .ytp-autonav-toggle-button-container,
      .ytp-endscreen-content, .ytp-ce-element, .ytp-pause-overlay, .ytp-upnext {
        display:none !important;
      }
      @keyframes ot-arrive { from {opacity:0; transform:translateY(10px)} to {opacity:1; transform:none} }
      @media (prefers-reduced-motion:no-preference) {
        dialog.ot-end strong { animation:ot-arrive .5s .7s both; }
        dialog.ot-end button { animation:ot-arrive .5s .82s both; }
      }
      dialog.ot-end::backdrop { background:rgba(10,12,11,.68); backdrop-filter:blur(6px); }
    `
    document.head.append(style)
  }

  function endLesson(media) {
    if (!ready || finished || !media || !Number.isFinite(media.duration) || media.duration <= 0) return
    setIdle(false)
    finished = completed = true
    finalSample = { ...snapshot(media), position: media.duration, playing: false }
    media.pause()
    localStorage.removeItem(lesson)
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    const dialog = document.createElement('dialog')
    dialog.className = 'ot-end'
    dialog.style.cssText = 'position:fixed;inset:0;margin:auto;border:0;border-radius:18px;padding:30px;background:#fff;color:#232422;text-align:center;font:15px/1.5 system-ui;box-shadow:0 16px 60px #0003'
    const title = document.createElement('strong')
    title.style.cssText = 'display:block;font-size:19px;margin-bottom:22px'
    title.textContent = '本集已看完'
    const mark = document.createElement('img')
    mark.alt = ''
    mark.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent("__OT_SUCCESS_SVG__")
    mark.style.cssText = 'display:block;width:144px;height:144px;margin:-18px auto -4px'
    dialog.append(mark)
    dialog.append(title)
    const prompt = document.createElement('p')
    prompt.style.cssText = 'margin:0 0 8px;color:#565955;font:14px system-ui'
    const choices = document.createElement('div')
    choices.style.cssText = 'display:flex;justify-content:center;gap:8px;margin-bottom:22px'
    const options = [['helpful', '有帮助'], ['skip', '不合适']]
    function updateRating() {
      prompt.textContent = rating === 'skip' ? '本节将不再推荐这集' :
        rating === 'helpful' ? '谢谢反馈！' : '这集对你有帮助吗？'
      options.forEach(([value, label], index) => {
        const button = choices.children[index]
        button.textContent = (rating === value ? '✓ ' : '') + label
        button.style.cssText = 'font:14px system-ui;border:1px solid #ddd;border-radius:18px;padding:6px 14px;cursor:pointer;color:#232422;background:' +
          (rating === value ? '#e4f3e9' : '#fff')
      })
    }
    for (const [value] of options) {
      const button = document.createElement('button')
      button.onclick = () => {
        rating = rating === value ? undefined : value
        pendingRating = rating || 'clear'
        updateRating()
      }
      choices.append(button)
    }
    updateRating()
    dialog.append(prompt, choices)
    for (const label of ['再看一遍', '返回学习']) {
      const button = document.createElement('button')
      button.textContent = label
      button.style.cssText = 'border:0;padding:10px 19px;border-radius:9px;margin:0 5px;cursor:pointer;font:inherit;' +
        (label === '返回学习' ? 'background:#222;color:white' : 'background:#f1f2ef;color:#222')
      button.onclick = () => {
        if (label === '返回学习') {
          leave = true // The native window closes after delivering the final sample.
          return
        }
        if (progressKey() !== lesson || media !== playerMedia()) return location.replace(originalUrl)
        dialog.remove()
        media.currentTime = 0
        finished = false
        media.play().catch(() => {})
      }
      dialog.append(button)
    }
    dialog.oncancel = event => event.preventDefault()
    document.body.append(dialog)
    dialog.showModal()
  }

  function captureEnd(event) {
    if (!ready || event.target !== playerMedia()) return
    event.stopImmediatePropagation()
    endLesson(event.target)
  }
  document.addEventListener('ended', captureEnd, true)
  // Single-page playlist changes don't necessarily reach Tauri's navigation handler.
  for (const method of ['pushState', 'replaceState']) {
    const original = history[method]
    history[method] = function (state, title, url) {
      if (url != null) {
        const next = new URL(url, location.href)
        if (progressKey(next) !== lesson) return
      }
      return original.apply(this, arguments)
    }
  }
  let active, key, source
  let ready = false
  const mediaType = HTMLMediaElement.prototype
  const play = mediaType.play
  // Install before the platform's scripts, including while sign-in is being checked.
  mediaType.play = function (...args) {
    if (!ready || finished) return Promise.reject(new DOMException('请先登录', 'NotAllowedError'))
    return play.apply(this, args)
  }
  function stopPreview(event) {
    if ((!ready || finished) && typeof event.target.pause === 'function') event.target.pause()
  }
  document.addEventListener('play', stopPreview, true)
  document.addEventListener('playing', stopPreview, true)

  async function signedIn() {
    if (bili) {
      const response = await fetch('https://api.bilibili.com/x/web-interface/nav', {
        credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(8000),
      })
      const result = await response.json()
      if (result.code === -101) return false
      if (result.code === 0 && typeof result.data?.isLogin === 'boolean') return result.data.isLogin
      throw new Error('登录状态未知')
    }
    for (let i = 0; i < 40; i++) {
      const status = window.ytcfg?.get?.('LOGGED_IN')
      if (typeof status === 'boolean') return status
      if (document.querySelector('ytd-masthead #avatar-btn img')) return true
      if (document.querySelector('ytd-masthead a[href*="accounts.google.com"]')) return false
      await new Promise(resolve => setTimeout(resolve, 250))
    }
    throw new Error('登录状态未知')
  }

  function signIn() {
    const target = bili
      ? new URL('https://passport.bilibili.com/login')
      : new URL('https://accounts.google.com/ServiceLogin?service=youtube')
    target.searchParams.set(bili ? 'gourl' : 'continue', location.href)
    location.assign(target)
  }

  function showPrompt(failed) {
    const dialog = document.createElement('dialog')
    dialog.style.cssText = 'position:fixed;inset:0;margin:auto;width:360px;max-width:85vw;border:0;border-radius:16px;padding:26px;background:#fff;color:#222;box-shadow:0 10px 60px #0003;font:15px/1.7 system-ui'
    const title = document.createElement('strong')
    title.style.fontSize = '19px'
    title.textContent = failed ? '暂时无法确认登录状态' : '请先登录' + (bili ? '哔哩哔哩' : ' YouTube')
    const body = document.createElement('p')
    body.style.cssText = 'margin:12px 0 22px;color:#555'
    body.textContent = failed ? '视频已暂停，请检查网络后重试。' :
      (bili ? '未登录时，部分视频只能试看 30 秒。' : '') +
      '登录后，OwnTeacher 会将登录状态保存在本机，下次播放时自动复用，直到你退出登录或登录过期。'
    const actions = document.createElement('div')
    actions.style.cssText = 'display:flex;justify-content:flex-end;gap:10px'
    dialog.append(title, body, actions)
    for (const [label, action] of [['取消', () => window.close()], [failed ? '重试' : '去登录', failed ? check : signIn]]) {
      const button = document.createElement('button')
      button.style.cssText = 'border:none;padding:9px 18px;border-radius:8px;cursor:pointer;font:inherit;' +
        (label === '取消' ? 'background:#eee;color:#222' : 'background:#222;color:white')
      button.textContent = label
      button.onclick = () => {
        if (label !== '取消') dialog.remove()
        action()
      }
      actions.append(button)
    }
    dialog.oncancel = event => { event.preventDefault(); window.close() }
    document.body.append(dialog)
    dialog.showModal()
  }

  async function check() {
    focusPlayer()
    let loggedIn
    try {
      loggedIn = await signedIn()
    } catch {
      showPrompt(true)
      return
    }
    if (!loggedIn) return showPrompt(false)
    ready = true
    update()
  }

  function playerMedia() {
    return document.querySelector(bili
      ? '.bpx-player-video-wrap bwp-video, .bpx-player-video-wrap video, #bilibili-player video, #bilibili-player bwp-video, bwp-video, video'
      : '#movie_player:not(.ad-showing) video.html5-main-video')
  }
  window.__otPlayback = () => {
    if (finished) return withRating({ ...finalSample, leave })
    if (!ready || progressKey() !== lesson) return null
    const media = playerMedia()
    if (!media || !Number.isFinite(media.duration) || media.duration <= 0) return null
    return withRating(snapshot(media))
  }

  function withRating(sample) {
    if (pendingRating) {
      sample.rating = pendingRating
      pendingRating = undefined
    }
    return sample
  }

  function snapshot(media) {
    return {
      position: media.currentTime, duration: media.duration, rate: media.playbackRate || 1,
      playing: !media.paused && !media.seeking && !media.ended,
      part, completed, leave,
      timestamp: performance.timeOrigin + performance.now(),
    }
  }

  function update() {
    if (!ready || finished || !document.body) return
    const current = progressKey()
    const media = playerMedia()
    if (current !== lesson || !media || !Number.isFinite(media.duration) || media.duration <= 0) return
    if (media.ended) return endLesson(media)
    if (media !== active || current !== key || source !== media.currentSrc) {
      if (active !== media) {
        active?.removeEventListener?.('ended', captureEnd, true)
        media.addEventListener?.('ended', captureEnd, true)
      }
      active = media
      key = current
      source = media.currentSrc
      const time = Number(localStorage.getItem(key))
      if (time > 0 && time < media.duration - 5) media.currentTime = time
      if (media.paused && !media.ended) media.play().catch(() => {})
      return
    }
    if (media.seeking) return
    if (media.duration - media.currentTime <= 5) localStorage.removeItem(key)
    else if (media.currentTime > 1) localStorage.setItem(key, String(Math.floor(media.currentTime)))
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', check, { once: true })
  else check()
  setInterval(update, 1000)
  // Some custom video elements don't propagate 'ended'. Stop just before
  // the playlist controller can replace the source.
  setInterval(() => {
    const playing = !finished && active && !active.paused && !active.seeking && active === playerMedia()
    if (bili) setIdle(!!playing && performance.now() - lastInput >= 2000)
    if (!playing) return
    if (active.duration - active.currentTime <= 0.15 * (active.playbackRate || 1)) endLesson(active)
  }, 100)
  window.addEventListener('pagehide', () => {
    if (active && key === progressKey()) update()
  })
})()
