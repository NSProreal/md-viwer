import { useEffect, useRef } from 'react'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { markdown } from '@codemirror/lang-markdown'
import { bracketMatching, HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { highlightSelectionMatches, search, searchKeymap } from '@codemirror/search'
import { Compartment, EditorState } from '@codemirror/state'
import { tags } from '@lezer/highlight'
import {
  EditorView,
  drawSelection,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers
} from '@codemirror/view'

interface MarkdownEditorProps {
  value: string
  fontSize: number
  scrollToLine?: { line: number; requestId: number }
  onChange(value: string): void
  onSelectionChange?(value: string): void
}

const fontSizeCompartment = new Compartment()
const theme = EditorView.theme(
  {
    '&': { height: '100%', backgroundColor: '#020617', color: '#e2e8f0' },
    '.cm-scroller': { fontFamily: '"Cascadia Code", Consolas, monospace', overflow: 'auto' },
    '.cm-content': { caretColor: '#60a5fa', padding: '18px 0' },
    '.cm-line': { padding: '0 18px' },
    '.cm-gutters': {
      backgroundColor: '#020617',
      color: '#475569',
      borderRight: '1px solid #1e293b',
      paddingLeft: '8px'
    },
    '.cm-activeLine': { backgroundColor: '#0f172a' },
    '.cm-activeLineGutter': { color: '#cbd5e1', backgroundColor: '#0f172a' },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground': { backgroundColor: '#1d4ed8aa' },
    '.cm-search': { background: '#0f172a', color: '#e2e8f0' }
  },
  { dark: true }
)

const highlight = syntaxHighlighting(
  HighlightStyle.define([
    { tag: tags.heading1, color: '#93c5fd', fontWeight: '700' },
    { tag: [tags.heading2, tags.heading3, tags.heading4], color: '#bfdbfe', fontWeight: '600' },
    { tag: tags.strong, color: '#f8fafc', fontWeight: '700' },
    { tag: tags.emphasis, color: '#e2e8f0', fontStyle: 'italic' },
    { tag: [tags.link, tags.url], color: '#38bdf8', textDecoration: 'underline' },
    { tag: tags.quote, color: '#94a3b8', fontStyle: 'italic' },
    { tag: tags.monospace, color: '#c4b5fd' },
    { tag: tags.processingInstruction, color: '#64748b' }
  ])
)

export function MarkdownEditor({ value, fontSize, scrollToLine, onChange, onSelectionChange }: MarkdownEditorProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const editorRef = useRef<EditorView | null>(null)
  const changeRef = useRef(onChange)
  const selectionRef = useRef(onSelectionChange)
  changeRef.current = onChange
  selectionRef.current = onSelectionChange

  useEffect(() => {
    if (!containerRef.current) return
    const view = new EditorView({
      state: EditorState.create({
        doc: value,
        extensions: [
          lineNumbers(),
          highlightActiveLineGutter(),
          history(),
          drawSelection(),
          bracketMatching(),
          highlightActiveLine(),
          highlightSelectionMatches(),
          search(),
          markdown(),
          highlight,
          theme,
          EditorView.lineWrapping,
          keymap.of([...defaultKeymap, ...historyKeymap, ...searchKeymap, indentWithTab]),
          fontSizeCompartment.of(EditorView.theme({ '&': { fontSize: `${fontSize}px` } })),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) changeRef.current(update.state.doc.toString())
            if (update.selectionSet || update.docChanged) {
              const { from, to } = update.state.selection.main
              selectionRef.current?.(from === to ? '' : update.state.sliceDoc(from, to))
            }
          })
        ]
      }),
      parent: containerRef.current
    })
    editorRef.current = view
    return () => view.destroy()
    // The document is synchronized below; recreating on each edit would discard selections and history.
  }, [])

  useEffect(() => {
    const view = editorRef.current
    if (!view || view.state.doc.toString() === value) return
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value } })
  }, [value])

  useEffect(() => {
    editorRef.current?.dispatch({
      effects: fontSizeCompartment.reconfigure(EditorView.theme({ '&': { fontSize: `${fontSize}px` } }))
    })
  }, [fontSize])

  useEffect(() => {
    const view = editorRef.current
    if (!view || !scrollToLine) return
    const line = view.state.doc.line(Math.min(view.state.doc.lines, scrollToLine.line + 1))
    view.dispatch({
      selection: { anchor: line.from },
      effects: EditorView.scrollIntoView(line.from, { y: 'center' }),
      scrollIntoView: true
    })
    view.focus()
  }, [scrollToLine])

  return <div ref={containerRef} className="h-full min-h-0 overflow-hidden" aria-label="Markdown editor" />
}
