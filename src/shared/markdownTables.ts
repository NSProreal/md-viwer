import type MarkdownIt from 'markdown-it'

export interface MarkdownTable {
  index: number
  headers: string[]
  alignments: Array<'left' | 'center' | 'right' | null>
  rows: string[][]
}

export function extractMarkdownTables(source: string, parser: MarkdownIt): MarkdownTable[] {
  const tokens = parser.parse(source, {})
  const tables: MarkdownTable[] = []
  for (let index = 0; index < tokens.length; index += 1) {
    if (tokens[index]?.type !== 'table_open') continue
    const table: MarkdownTable = {
      index: tables.length + 1,
      headers: [],
      alignments: [],
      rows: []
    }
    let inHeader = false
    let inRow: string[] | null = null
    for (let cursor = index + 1; cursor < tokens.length; cursor += 1) {
      const token = tokens[cursor]
      if (!token || token.type === 'table_close') {
        index = cursor
        break
      }
      if (token.type === 'thead_open') inHeader = true
      if (token.type === 'thead_close') inHeader = false
      if (token.type === 'tr_open') inRow = []
      if ((token.type === 'th_open' || token.type === 'td_open') && inRow !== null && inHeader) {
        table.alignments.push(readAlignment(token.attrGet('style')))
      }
      if (token.type === 'inline' && inRow) inRow.push(token.content)
      if (token.type === 'tr_close' && inRow) {
        if (inHeader) table.headers = inRow
        else if (inRow.length) table.rows.push(inRow)
        inRow = null
      }
    }
    tables.push(table)
  }
  return tables
}

function readAlignment(style: string | null): 'left' | 'center' | 'right' | null {
  if (style?.includes('right')) return 'right'
  if (style?.includes('center')) return 'center'
  if (style?.includes('left')) return 'left'
  return null
}
