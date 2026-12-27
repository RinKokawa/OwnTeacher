import test from 'node:test'
import assert from 'node:assert/strict'
import { assessmentOption, markdown, inlineMarkdown } from '../src/render.ts'

test('讲义中区分单字符上标和分组，保留源码与 Markdown 强调', () => {
  const html = markdown('**上标** `$10^12$` 和 $10^{12}$、$a_{12}$')
  assert.match(html, /<strong>上标<\/strong>/)
  assert.match(html, /<code>\$10\^12\$<\/code>/)
  assert.match(html, /<msup><mn>10<\/mn><mn>1<\/mn><\/msup><mn>2<\/mn>/)
  assert.match(html, /<msup><mn>10<\/mn><mn>12<\/mn><\/msup>/)
  assert.match(html, /<msub>/)
})
test('普通公式和独立公式支持四种分隔符与 math 围栏', () => {
  for (const input of ['$x^2$', '\\(x^2\\)']) assert.match(inlineMarkdown(input), /<msup>/)
  for (const input of ['$$\nx^2\n$$', '\\[x^2\\]', '```math\nx^2\n```', '结果：$$x^2$$。']) {
    assert.match(markdown(input), /katex-display/)
  }
  assert.match(inlineMarkdown('\\[x^2\\]'), /katex-display/)
})
test('测验不预览源码，保留普通代码、转义美元与价格', () => {
  assert.equal(inlineMarkdown('`$2^10$`'), '<code>$2^10$</code>')
  assert.doesNotMatch(markdown('`^` 和 `_`、\\$10 与 $20\n\n```latex\n$x^2$\n```'), /katex/)
  assert.match(markdown('|值|\n|---|\n|$x$|'), /<td>.*katex/)
})
test('源码选择题保留定界符，普通数学题仍排版', () => {
  const q = '下列哪段 LaTeX 源码能够显示行内公式 x²+y²？'
  for (const opt of ['$x^2+y^2$', '$$x^2+y^2$$', '\\(x^2\\)', '\\[x^2\\]']) {
    assert.equal(assessmentOption(q, opt), '<code>' + opt + '</code>')
    assert.equal(assessmentOption(q, '`' + opt + '`'), '<code>' + opt + '</code>')
  }
  assert.equal(assessmentOption(q, '$x<y$'), '<code>$x&lt;y$</code>')
  assert.match(assessmentOption('以下哪个公式正确？', '$x^2$'), /<msup>/)
})

test('错误公式不阻塞后续渲染，HTML、链接及受信任扩展保持禁用', () => {
  const html = markdown('$\\unknown{x}$ 后面 $x^2$')
  assert.match(html, /math-fallback/)
  assert.match(html, /<msup>/)
  for (const render of [markdown, inlineMarkdown]) {
    assert.doesNotMatch(render('<script>x</script> [x](https://example.com) $\\href{https://example.com}{x}$ $\\includegraphics{x}$'), /<(script|a |img)/)
  }
})
