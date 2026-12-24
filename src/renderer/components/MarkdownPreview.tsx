import { useEffect, useMemo, useRef, useState } from 'react'
import DOMPurify from 'dompurify'
import type { Theme } from '@shared/types'
import { renderMarkdown } from '../markdown/render'

interface MarkdownPreviewProps {
  source: string
  zoom: number
  theme: Theme
}

export function MarkdownPreview({ source, zoom, theme }: MarkdownPreviewProps) {
  const containerRef = useRef<HTMLElement>(null)
  const [renderedSource, setRenderedSource] = useState(source)
  const html = useMemo(() => renderMarkdown(renderedSource), [renderedSource])

  useEffect(() => {
    const timeout = window.setTimeout(() => setRenderedSource(source), source.length > 250_000 ? 300 : 120)
    return () => window.clearTimeout(timeout)
  }, [source])

  useEffect(() => {
    let cancelled = false
    const nodes = containerRef.current?.querySelectorAll<HTMLElement>('code.language-mermaid') ?? []
    if (!nodes.length) return

    void import('mermaid').then(async ({ default: mermaid }) => {
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        theme: theme === 'light' ? 'default' : 'dark',
        suppressErrorRendering: true
      })
      for (const [index, node] of Array.from(nodes).entries()) {
        const parent = document.createElement('div')
        parent.className = 'mermaid-diagram'
        try {
          const result = await mermaid.render(`mermaid-${Date.now()}-${index}`, node.textContent ?? '')
          if (!cancelled) {
            parent.innerHTML = DOMPurify.sanitize(result.svg, {
              USE_PROFILES: { svg: true, svgFilters: true, html: true }
            })
            node.parentElement?.replaceWith(parent)
          }
        } catch (error) {
          parent.textContent = error instanceof Error ? `Diagram error: ${error.message}` : 'Invalid diagram'
          if (!cancelled) node.parentElement?.replaceWith(parent)
        }
      }
    })
    return () => {
      cancelled = true
    }
  }, [html, theme])

  return (
    <article
      ref={containerRef}
      className="markdown-preview mx-auto max-w-5xl px-10 py-8"
      style={{ zoom: `${zoom}%` }}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
}
