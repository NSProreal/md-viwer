import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FileResult, MarkdownDocument } from '@shared/types'

function fromFile(file: FileResult): MarkdownDocument {
  return {
    id: crypto.randomUUID(),
    name: file.name,
    path: file.path,
    content: file.content,
    savedContent: file.content
  }
}

function createUntitled(): MarkdownDocument {
  return { id: crypto.randomUUID(), name: 'Untitled.md', path: null, content: '', savedContent: '' }
}

export function useDocuments() {
  const [documents, setDocuments] = useState<MarkdownDocument[]>([createUntitled()])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [recentFiles, setRecentFiles] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [initialized, setInitialized] = useState(false)

  const activeDocument = useMemo(
    () => documents.find((document) => document.id === activeId) ?? documents[0] ?? null,
    [activeId, documents]
  )
  const dirtyCount = documents.filter((document) => document.content !== document.savedContent).length

  const acceptFiles = useCallback((files: FileResult[]) => {
    if (!files.length) return
    setDocuments((current) => {
      const next = [...current]
      let replacementActiveId: string | null = null
      files.forEach((file) => {
        const existing = next.find((document) => document.path?.toLowerCase() === file.path.toLowerCase())
        if (existing) {
          replacementActiveId = existing.id
          return
        }
        const document = fromFile(file)
        next.push(document)
        replacementActiveId = document.id
      })
      if (next.length > 1 && next[0]?.path === null && next[0].content === '') next.shift()
      if (replacementActiveId) setActiveId(replacementActiveId)
      return next
    })
    Promise.all(files.map((file) => window.markdownStudio.files.addRecent(file.path)))
      .then(() => window.markdownStudio.files.getRecent())
      .then(setRecentFiles)
      .catch((reason: unknown) => setError(getErrorMessage(reason)))
  }, [])

  const runFileOperation = useCallback(
    async (operation: () => Promise<FileResult[]>) => {
      try {
        setError(null)
        acceptFiles(await operation())
      } catch (reason) {
        setError(getErrorMessage(reason))
      }
    },
    [acceptFiles]
  )

  const openFiles = useCallback(() => runFileOperation(() => window.markdownStudio.files.open(true)), [
    runFileOperation
  ])
  const openDroppedFiles = useCallback(
    (files: File[]) => runFileOperation(() => window.markdownStudio.files.openDropped(files)),
    [runFileOperation]
  )
  const openRecent = useCallback(
    async (filePath: string) => {
      try {
        setError(null)
        acceptFiles([await window.markdownStudio.files.openRecent(filePath)])
      } catch (reason) {
        setError(getErrorMessage(reason))
        const refreshed = await window.markdownStudio.files.getRecent()
        setRecentFiles(refreshed)
      }
    },
    [acceptFiles]
  )

  const updateContent = useCallback((id: string, content: string) => {
    setDocuments((current) =>
      current.map((document) => (document.id === id ? { ...document, content } : document))
    )
  }, [])

  const saveDocument = useCallback(
    async (document: MarkdownDocument, saveAs = false) => {
      try {
        setError(null)
        if (saveAs || !document.path) {
          const saved = await window.markdownStudio.files.saveAs(document.name, document.content)
          if (!saved) return
          setDocuments((current) =>
            current.map((item) =>
              item.id === document.id
                ? {
                    ...item,
                    path: saved.path,
                    name: saved.name,
                    savedContent: saved.content
                  }
                : item
            )
          )
          await window.markdownStudio.files.addRecent(saved.path)
        } else {
          await window.markdownStudio.files.save(document.path, document.content)
          setDocuments((current) =>
            current.map((item) =>
              item.id === document.id ? { ...item, savedContent: item.content } : item
            )
          )
        }
        setRecentFiles(await window.markdownStudio.files.getRecent())
      } catch (reason) {
        setError(getErrorMessage(reason))
      }
    },
    []
  )

  const closeDocument = useCallback(
    async (id: string) => {
      const document = documents.find((item) => item.id === id)
      if (!document) return
      const isDirty = document.content !== document.savedContent
      if (isDirty && !(await window.markdownStudio.files.confirmClose(1))) return
      setDocuments((current) => {
        const next = current.filter((item) => item.id !== id)
        if (!next.length) next.push(createUntitled())
        if (activeId === id) setActiveId(next.at(-1)?.id ?? null)
        return next
      })
    },
    [activeId, documents]
  )

  useEffect(() => {
    let cancelled = false
    void Promise.all([window.markdownStudio.files.getRecent(), window.markdownStudio.session.get()])
      .then(([recent, restored]) => {
        if (cancelled) return
        setRecentFiles(recent)
        acceptFiles(restored)
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(getErrorMessage(reason))
      })
      .finally(() => {
        if (!cancelled) setInitialized(true)
      })
    return () => {
      cancelled = true
    }
  }, [acceptFiles])

  useEffect(() => {
    void window.markdownStudio.app.setDirtyCount(dirtyCount)
  }, [dirtyCount])

  useEffect(() => {
    if (!initialized) return
    const paths = documents.flatMap((document) => (document.path ? [document.path] : []))
    void window.markdownStudio.session.set(paths).catch((reason: unknown) =>
      setError(getErrorMessage(reason))
    )
  }, [documents, initialized])

  return {
    documents,
    activeDocument,
    activeId: activeDocument?.id ?? null,
    setActiveId,
    recentFiles,
    error,
    dismissError: () => setError(null),
    openFiles,
    openDroppedFiles,
    openRecent,
    updateContent,
    saveDocument,
    closeDocument
  }
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'The operation could not be completed.'
}
