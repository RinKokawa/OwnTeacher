// This runs in the remote article, never in the trusted notes/assistant webview.
;(() => {
  if (self !== top) return
  if (/(^|\.)csdn\.net$/i.test(location.hostname)) {
    document.addEventListener('DOMContentLoaded', () => {
      // Match the floating benefits prompt, not the toolbar or an actual sign-in form.
      function inspect(node) {
        if (node.nodeType === 1) {
          if (node.matches('script, style, article, #content_views')) return
          const texts = document.createTreeWalker(node, NodeFilter.SHOW_TEXT)
          while (texts.nextNode()) inspect(texts.currentNode)
          return
        }
        if (node.nodeType !== 3 || !/登录后您可以享受|立即登录/.test(node.data)) return
        let el = node.parentElement
        if (!el || el.closest('script, style, article, #content_views')) return
        for (; el && el !== document.body; el = el.parentElement) {
          const text = el.textContent.replace(/\s/g, '')
          if (text.length > 250) break
          if (!text.includes('登录后您可以享受以下权益') || !text.includes('立即登录')) continue
          if (getComputedStyle(el).position !== 'fixed' || el.querySelector('form, input, iframe')) continue
          el.style.setProperty('display', 'none', 'important')
          break
        }
      }
      inspect(document.body)
      new MutationObserver(records => {
        for (const record of records) {
          if (record.type === 'characterData') inspect(record.target)
          else record.addedNodes.forEach(inspect)
        }
      }).observe(document.body, { childList: true, subtree: true, characterData: true })
    }, { once: true })
  }
  const key = 'ownteacher:marks:' + location.pathname + location.search
  const marks = []
  let selected
  function selection() {
    const s = getSelection()
    if (s?.rangeCount && !s.isCollapsed && s.toString().trim()) selected = s.getRangeAt(0).cloneRange()
    else if (document.hasFocus()) selected = null
    return selected && !selected.collapsed ? selected : null
  }
  document.addEventListener('selectionchange', selection)
  document.addEventListener('pointerdown', () => { selected = null }, true)
  // Store only text anchors, never serialized HTML or the full document.
  function anchor(node, offset) {
    const path = []
    while (node && node !== document.body) {
      path.unshift(Array.prototype.indexOf.call(node.parentNode.childNodes, node))
      node = node.parentNode
    }
    return { path, offset }
  }
  function point({ path, offset }) {
    return [path.reduce((node, i) => node.childNodes[i], document.body), offset]
  }
  function paint() {
    for (const kind of ['highlight', 'underline']) {
      const ranges = marks.filter(m => m.kind === kind).map(m => m.range)
      CSS.highlights.set('ot-' + kind, new Highlight(...ranges))
    }
  }
  function save() {
    paint()
    try {
      localStorage.setItem(key, JSON.stringify(marks.map(({ kind, range }) => ({
        kind, start: anchor(range.startContainer, range.startOffset),
        end: anchor(range.endContainer, range.endOffset), text: range.toString(),
      }))))
      return ''
    } catch { return '当前页面不允许持久保存标记' }
  }
  function restore() {
    if (!CSS.highlights) return
    const style = document.createElement('style')
    style.textContent = '::highlight(ot-highlight){background:#ffe58d;color:#292310} ::highlight(ot-underline){text-decoration:underline 2px #268767}'
    document.head.append(style)
    try {
      for (const m of JSON.parse(localStorage.getItem(key) || '[]').slice(-200)) {
        try {
          const range = document.createRange()
          range.setStart(...point(m.start))
          range.setEnd(...point(m.end))
          if (range.toString() === m.text) marks.push({ kind: m.kind, range })
        } catch { /* The article has changed. */ }
      }
    } catch { /* Storage disabled. */ }
    paint()
  }
  document.addEventListener('DOMContentLoaded', restore, { once: true })
  window.__otRead = action => {
    if (action === 'back') { history.back(); return '' }
    const range = selection()
    const text = range?.toString().trim() || ''
    if (action === 'selection') return text.slice(0, 5000)
    if (action === 'context') {
      const article = document.querySelector('article') || document.querySelector('main, [role="main"], #content') || document.body
      const content = text || article.innerText.trim()
      return content ? `${document.title.slice(0, 160)}\n${text ? '选中段落' : '网页正文'}：\n${content.slice(0, 11500)}` : ''
    }
    if (!CSS.highlights) return '当前运行环境不支持文字标记'
    if (action === 'undo') {
      if (!marks.pop()) return '还没有标记'
    } else {
      if (!text) return '请先在网页中选中文字'
      if (text.length > 5000) return '请选择较短的段落'
      if (marks.length >= 200) return '本页标记已达上限'
      marks.push({ kind: action, range })
      getSelection().removeAllRanges()
      selected = null
    }
    return save()
  }
})()
