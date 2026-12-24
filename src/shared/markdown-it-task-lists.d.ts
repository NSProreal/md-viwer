declare module 'markdown-it-task-lists' {
  import type MarkdownIt from 'markdown-it'
  const taskLists: (markdown: MarkdownIt, options?: Record<string, unknown>) => void
  export default taskLists
}
