import { describe, expect, it } from 'vitest'
import { createMarkdownParser } from '../src/shared/markdownParser'
import { extractMarkdownTables } from '../src/shared/markdownTables'
import { renderMarkdown } from '../src/renderer/markdown/render'

describe('Markdown processing', () => {
  it('renders GFM structures, task lists, code, and formulas without raw HTML', () => {
    const html = renderMarkdown(`
# Report

| Name | Amount |
| :--- | ---: |
| Alpha | 12 |

- [x] Complete
- [ ] Pending

\`\`\`ts
const value = 42
\`\`\`

$E = mc^2$

<script>alert('unsafe')</script>
`)

    expect(html).toContain('<table>')
    expect(html).toContain('type="checkbox"')
    expect(html).toContain('language-ts')
    expect(html).toContain('katex')
    expect(html).not.toContain('<script')
  })

  it('extracts multiple tables with different column counts and alignment', () => {
    const parser = createMarkdownParser()
    const tables = extractMarkdownTables(
      `
| A | B |
| :- | -: |
| one | two |

Some text

| X | Y | Z |
| --- | :---: | --- |
| 1 | 2 | 3 |
`,
      parser
    )

    expect(tables).toHaveLength(2)
    expect(tables[0]).toMatchObject({ headers: ['A', 'B'], alignments: ['left', 'right'] })
    expect(tables[1]?.headers).toEqual(['X', 'Y', 'Z'])
    expect(tables[1]?.alignments).toEqual([null, 'center', null])
  })

  it('tolerates empty, malformed, and large Markdown input', () => {
    const parser = createMarkdownParser()
    expect(renderMarkdown('')).toBe('')
    expect(() => renderMarkdown('| header without separator\n***')).not.toThrow()
    const large = `${'# heading\\n'.repeat(100_000)}`
    expect(extractMarkdownTables(large, parser)).toEqual([])
  })
})
