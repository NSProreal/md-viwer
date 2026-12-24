import katex from 'katex'
import MarkdownIt from 'markdown-it'
import taskLists from 'markdown-it-task-lists'

export function createMarkdownParser(): MarkdownIt {
  const markdown = new MarkdownIt({
    html: false,
    linkify: true,
    typographer: true,
    breaks: false
  })

  markdown.use(taskLists, { enabled: true, label: true, labelAfter: true })

  markdown.block.ruler.before('fence', 'math_block', (state, startLine, endLine, silent) => {
    const start = state.bMarks[startLine] + state.tShift[startLine]
    const maximum = state.eMarks[startLine]
    if (state.src.slice(start, maximum).trim() !== '$$') return false

    let nextLine = startLine + 1
    while (nextLine < endLine) {
      const lineStart = state.bMarks[nextLine] + state.tShift[nextLine]
      const lineEnd = state.eMarks[nextLine]
      if (state.src.slice(lineStart, lineEnd).trim() === '$$') break
      nextLine += 1
    }
    if (nextLine >= endLine) return false
    if (silent) return true

    const token = state.push('math_block', 'math', 0)
    token.block = true
    token.map = [startLine, nextLine + 1]
    token.markup = '$$'
    token.content = state.getLines(startLine + 1, nextLine, state.tShift[startLine], false)
    state.line = nextLine + 1
    return true
  })

  markdown.inline.ruler.after('escape', 'math_inline', (state, silent) => {
    if (state.src[state.pos] !== '$' || state.src[state.pos + 1] === '$') return false
    const start = state.pos + 1
    let end = state.src.indexOf('$', start)
    while (end >= 0 && state.src[end - 1] === '\\') end = state.src.indexOf('$', end + 1)
    if (end < 0 || end === start) return false
    if (silent) return true
    const token = state.push('math_inline', 'math', 0)
    token.markup = '$'
    token.content = state.src.slice(start, end)
    state.pos = end + 1
    return true
  })

  markdown.renderer.rules.math_inline = (tokens, index) =>
    katex.renderToString(tokens[index]?.content ?? '', {
      throwOnError: false,
      strict: 'ignore',
      output: 'htmlAndMathml'
    })

  markdown.renderer.rules.math_block = (tokens, index) =>
    `<div class="math-block">${katex.renderToString(tokens[index]?.content ?? '', {
      displayMode: true,
      throwOnError: false,
      strict: 'ignore',
      output: 'htmlAndMathml'
    })}</div>`

  return markdown
}
