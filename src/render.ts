import MarkdownIt from 'markdown-it'
import { tex } from '@mdit/plugin-tex'
import katex from 'katex'

const md = new MarkdownIt({ html: false, linkify: false, breaks: true })
md.disable(['image', 'link', 'autolink'])

function formula(source: string, displayMode: boolean) {
  const value = source.trim()
  const escaped = md.utils.escapeHtml(value)
  try {
    if (!value || value.length > 5000) throw Error('Invalid math length')
    const html = katex.renderToString(value, {
      displayMode, trust: false, throwOnError: true, strict: 'ignore',
      maxExpand: 500, maxSize: 20, output: 'htmlAndMathml',
    })
    const cls = displayMode ? 'math-display' : 'math-inline'
    return '<span class="' + cls + '" title="' + escaped + '">' + html + '</span>'
  } catch {
    return '<code class="math-fallback" title="公式无法排版，显示原文">' + escaped + '</code>'
  }
}

md.use(tex, { delimiters: 'all', mathFence: true, render: formula })

// Display delimiters can also occur inside a sentence or a quiz option.
md.inline.ruler.before('math_inline_bracket', 'embedded_display', (state, silent) => {
  const start = state.pos
  const open = state.src.slice(start, start + 2)
  if (open !== '$$' && open !== '\\[') return false
  const close = open === '$$' ? '$$' : '\\]'
  const end = state.src.indexOf(close, start + 2)
  if (end <= start + 2 || end + 2 > state.posMax) return false
  if (!silent) state.push('math_block', 'math', 0).content = state.src.slice(start + 2, end)
  state.pos = end + 2
  return true
})

// Keep literal examples. A preview in an assessment could reveal the answer.
const codeInline = md.renderer.rules.code_inline!
md.renderer.rules.code_inline = (tokens, i, options, env, renderer) => {
  const code = codeInline(tokens, i, options, env, renderer)
  if (!env?.previewMath) return code
  const match = tokens[i].content.match(/^(?:\$\$([^$]+)\$\$|\$([^$]+)\$|\\\((.+)\\\)|\\\[(.+)\\\])$/)
  if (!match) return code
  const result = formula(match[1] || match[2] || match[3] || match[4], false)
  return result.startsWith('<code') ? code : code + '<span class="math-example"> → ' + result + '</span>'
}

export const markdown = (source: string) => md.render(source, { previewMath: true })
export const inlineMarkdown = (source: string) => md.renderInline(source, { previewMath: false })

// Older assessments may omit Markdown code spans around source choices.
export function assessmentOption(question: string, option: string) {
  const source = option.trim()
  if (/(?:哪段|哪个|哪一段|哪项|哪一项|哪种|选择|选出)[^？?\n]{0,24}(?:源码|源代码|代码片段|LaTeX\s*写法)/i.test(question)
    && /^(?:\$\$[^$]+\$\$|\$[^$]+\$|\\\(.+\\\)|\\\[.+\\\])$/.test(source)) {
    return '<code>' + md.utils.escapeHtml(source) + '</code>'
  }
  return inlineMarkdown(option)
}

// A separate opaque-origin document. No bridge, file access, storage, forms or downloads.
export function sandboxPage(html: string) {
  const csp =
    "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none'; worker-src 'none'"
  return (
    '<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="' +
    csp +
    '"><meta name="referrer" content="no-referrer"><style>body{font-family:system-ui,sans-serif;margin:16px}canvas,svg,img{max-width:100%}</style>' +
    html
  )
}
