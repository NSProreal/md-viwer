import DOMPurify from 'dompurify'
import { createMarkdownParser } from '@shared/markdownParser'

const markdown = createMarkdownParser()

export function renderMarkdown(source: string): string {
  return DOMPurify.sanitize(markdown.render(source), {
    USE_PROFILES: { html: true, svg: true, mathMl: true },
    ADD_ATTR: ['class', 'align', 'style', 'checked', 'disabled']
  })
}

export { markdown }
