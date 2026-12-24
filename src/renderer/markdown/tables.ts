import { extractMarkdownTables, type MarkdownTable } from '@shared/markdownTables'
import { markdown } from './render'

export interface OutlineItem {
  depth: number
  text: string
  line: number
}

export function extractTables(source: string): MarkdownTable[] {
  return extractMarkdownTables(source, markdown)
}

export function extractOutline(source: string): OutlineItem[] {
  const lines = source.split(/\r\n|\r|\n/)
  const tokens = markdown.parse(source, {})
  let inlineIndex = 0
  return tokens
    .filter((token) => token.type === 'heading_open' && Boolean(token.map))
    .map((token) => {
      const line = token.map?.[0] ?? 0
      const match = lines[line]?.match(/^ {0,3}#{1,6}\s+(.+?)\s*#*\s*$/)
      const inlineTokenIndex = tokens.findIndex(
        (item, index) => index >= inlineIndex && item.type === 'inline' && item.map?.[0] === line
      )
      const inlineToken = inlineTokenIndex >= 0 ? tokens[inlineTokenIndex] : undefined
      inlineIndex = inlineTokenIndex >= 0 ? inlineTokenIndex + 1 : inlineIndex
      return {
        depth: Number(token.tag.slice(1)),
        text: match?.[1]?.trim() || inlineToken?.content || token.tag,
        line
      }
    })
}

export type { MarkdownTable }
