import MarkdownIt from 'markdown-it'
const md = new MarkdownIt({ html: false, linkify: false, breaks: true })
md.disable(['image', 'link', 'autolink'])
export const markdown = (source: string) => md.render(source)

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
