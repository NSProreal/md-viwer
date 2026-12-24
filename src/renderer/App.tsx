import { useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  ChevronRight,
  Code2,
  Columns2,
  Eye,
  FileText,
  FolderOpen,
  History,
  ListTree,
  Minus,
  Plus,
  Save,
  SaveAll,
  Settings,
  Upload,
  X
} from 'lucide-react'
import type { ViewMode } from '@shared/types'
import type { AppSettings } from '@shared/types'
import { MarkdownEditor } from './components/MarkdownEditor'
import { MarkdownPreview } from './components/MarkdownPreview'
import { ExportDialog } from './components/ExportDialog'
import { SettingsDialog } from './components/SettingsDialog'
import { extractOutline } from './markdown/tables'
import { useDocuments } from './state/useDocuments'

export function App() {
  const {
    documents,
    activeDocument,
    activeId,
    setActiveId,
    recentFiles,
    error,
    dismissError,
    openFiles,
    openDroppedFiles,
    openRecent,
    updateContent,
    saveDocument,
    closeDocument
  } = useDocuments()
  const [isDragging, setIsDragging] = useState(false)
  const [viewMode, setViewMode] = useState<ViewMode>('split')
  const [splitPercent, setSplitPercent] = useState(50)
  const [zoom, setZoom] = useState(100)
  const [editorFontSize, setEditorFontSize] = useState(14)
  const [outlineTarget, setOutlineTarget] = useState<{ line: number; requestId: number }>()
  const [selectedText, setSelectedText] = useState('')
  const [exportOpen, setExportOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [appVersion, setAppVersion] = useState('')

  useEffect(() => {
    void window.markdownStudio.app.getVersion().then(setAppVersion)
  }, [])

  useEffect(() => {
    void window.markdownStudio.settings.get().then((saved) => {
      setSettings(saved)
      setEditorFontSize(saved.editorFontSize)
    })
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = settings?.theme ?? 'dark'
  }, [settings?.theme])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return
      if (event.key.toLowerCase() === 's' && activeDocument) {
        event.preventDefault()
        void saveDocument(activeDocument, event.shiftKey)
      }
      if (event.key.toLowerCase() === 'o') {
        event.preventDefault()
        void openFiles()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [activeDocument, openFiles, saveDocument])

  const content = activeDocument?.content ?? ''
  const outline = useMemo(() => extractOutline(content), [content])
  const lineCount = content ? content.split(/\r\n|\r|\n/).length : 1
  const wordCount = content.trim() ? content.trim().split(/\s+/).length : 0
  const isDirty = activeDocument ? activeDocument.content !== activeDocument.savedContent : false

  useEffect(() => {
    if (
      !settings?.autoSave ||
      !activeDocument?.path ||
      activeDocument.content === activeDocument.savedContent
    ) return
    const timeout = window.setTimeout(() => void saveDocument(activeDocument), 1500)
    return () => window.clearTimeout(timeout)
  }, [activeDocument, saveDocument, settings?.autoSave])

  return (
    <div
      className="app-shell flex h-screen flex-col bg-slate-950 text-slate-100"
      onDragEnter={(event) => {
        if (event.dataTransfer.types.includes('Files')) setIsDragging(true)
      }}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsDragging(false)
      }}
      onDrop={(event) => {
        event.preventDefault()
        setIsDragging(false)
        void openDroppedFiles(Array.from(event.dataTransfer.files))
      }}
    >
      <header className="flex h-14 shrink-0 items-center border-b border-slate-800 px-4">
        <div className="flex items-center gap-2 pr-6 font-semibold">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-blue-500 text-white">
            <FileText size={19} />
          </span>
          <span>Markdown Studio</span>
        </div>
        <nav className="flex gap-1">
          <button className="toolbar-button" onClick={() => void openFiles()}>
            <FolderOpen size={16} />Open
          </button>
          <button
            className="toolbar-button"
            disabled={!activeDocument}
            onClick={() => activeDocument && void saveDocument(activeDocument)}
          >
            <Save size={16} />Save
          </button>
          <button className="toolbar-button" disabled={!activeDocument} onClick={() => setExportOpen(true)}>
            <Upload size={16} />Export
          </button>
        </nav>
        <button className="toolbar-button ml-auto" onClick={() => setSettingsOpen(true)}>
          <Settings size={16} />Settings
        </button>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-[240px_minmax(0,1fr)]">
        <aside className="flex min-h-0 flex-col border-r border-slate-800 bg-slate-900/60">
          <section className="min-h-0 flex-1 overflow-y-auto p-3">
            <div className="mb-2 flex items-center justify-between px-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <span>Open documents</span>
              <button className="icon-button" title="Open files" onClick={() => void openFiles()}>
                <Plus size={14} />
              </button>
            </div>
            <div className="space-y-1">
              {documents.map((document) => {
                const selected = document.id === activeId
                const dirty = document.content !== document.savedContent
                return (
                  <div
                    key={document.id}
                    className={`group flex items-center rounded-md border text-sm ${
                      selected
                        ? 'border-blue-500/30 bg-blue-500/10 text-blue-100'
                        : 'border-transparent text-slate-300 hover:bg-slate-800/80'
                    }`}
                  >
                    <button
                      className="flex min-w-0 flex-1 items-center gap-2 px-2 py-2 text-left"
                      onClick={() => setActiveId(document.id)}
                    >
                      <FileText size={14} className="shrink-0" />
                      <span className="truncate">{document.name}</span>
                      {dirty && <span className="ml-auto h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />}
                    </button>
                    <button
                      className="icon-button mr-1 opacity-0 group-hover:opacity-100"
                      title={`Close ${document.name}`}
                      onClick={() => void closeDocument(document.id)}
                    >
                      <X size={13} />
                    </button>
                  </div>
                )
              })}
            </div>
          </section>

          <section className="max-h-72 overflow-y-auto border-t border-slate-800 p-3">
            <div className="mb-2 flex items-center gap-2 px-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <ListTree size={13} />
              Document outline
            </div>
            {outline.length === 0 ? (
              <p className="px-2 pb-3 text-xs text-slate-600">Add headings to build an outline</p>
            ) : (
              <div className="mb-4 space-y-0.5">
                {outline.map((item) => (
                  <button
                    key={`${item.line}-${item.text}`}
                    className="block w-full truncate rounded px-2 py-1 text-left text-xs text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                    style={{ paddingLeft: `${(item.depth - 1) * 10 + 8}px` }}
                    title={item.text}
                    onClick={() => {
                      setViewMode((mode) => (mode === 'preview' ? 'split' : mode))
                      setOutlineTarget({ line: item.line, requestId: Date.now() })
                    }}
                  >
                    {item.text}
                  </button>
                ))}
              </div>
            )}
            <div className="mb-2 flex items-center gap-2 px-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <History size={13} />
              Recent files
            </div>
            <div className="space-y-1">
              {recentFiles.length === 0 ? (
                <p className="px-2 py-2 text-xs text-slate-600">No recent files</p>
              ) : (
                recentFiles.map((filePath) => (
                  <button
                    key={filePath}
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                    title={filePath}
                    onClick={() => void openRecent(filePath)}
                  >
                    <ChevronRight size={12} className="shrink-0" />
                    <span className="truncate">{filePath.split(/[\\/]/).at(-1)}</span>
                  </button>
                ))
              )}
            </div>
          </section>
        </aside>

        <main className="flex min-h-0 min-w-0 flex-col overflow-hidden">
          {activeDocument ? (
            <>
              <div className="flex h-10 shrink-0 items-center border-b border-slate-800 bg-slate-900/40">
                {documents.map((document) => (
                  <button
                    key={document.id}
                    className={`flex h-full max-w-56 items-center gap-2 border-r border-slate-800 px-3 text-xs ${
                      document.id === activeId
                        ? 'border-t-2 border-t-blue-500 bg-slate-950 text-slate-100'
                        : 'bg-slate-900/40 text-slate-400 hover:bg-slate-900'
                    }`}
                    onClick={() => setActiveId(document.id)}
                  >
                    <span className="truncate">{document.name}</span>
                    {document.content !== document.savedContent && (
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                    )}
                  </button>
                ))}
              </div>
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="flex h-11 shrink-0 items-center gap-2 border-b border-slate-800 px-4 text-xs text-slate-500">
                  <div className="flex rounded-md border border-slate-700 bg-slate-900 p-0.5">
                    <ViewButton
                      active={viewMode === 'editor'}
                      label="Editor"
                      icon={<Code2 size={14} />}
                      onClick={() => setViewMode('editor')}
                    />
                    <ViewButton
                      active={viewMode === 'split'}
                      label="Split"
                      icon={<Columns2 size={14} />}
                      onClick={() => setViewMode('split')}
                    />
                    <ViewButton
                      active={viewMode === 'preview'}
                      label="Preview"
                      icon={<Eye size={14} />}
                      onClick={() => setViewMode('preview')}
                    />
                  </div>
                  <div className="flex items-center gap-1 border-l border-slate-800 pl-2">
                    <button className="icon-button" title="Decrease preview zoom" onClick={() => setZoom((value) => Math.max(60, value - 10))}>
                      <Minus size={13} />
                    </button>
                    <span className="w-10 text-center">{zoom}%</span>
                    <button className="icon-button" title="Increase preview zoom" onClick={() => setZoom((value) => Math.min(180, value + 10))}>
                      <Plus size={13} />
                    </button>
                  </div>
                  <div className="flex items-center gap-1 border-l border-slate-800 pl-2" title="Editor font size">
                    <button className="icon-button" onClick={() => setEditorFontSize((value) => Math.max(10, value - 1))}>
                      <Minus size={13} />
                    </button>
                    <span className="w-8 text-center">{editorFontSize}</span>
                    <button className="icon-button" onClick={() => setEditorFontSize((value) => Math.min(28, value + 1))}>
                      <Plus size={13} />
                    </button>
                  </div>
                  <span className="truncate">{activeDocument.path ?? 'New document'}</span>
                  <button
                    className="ml-auto inline-flex items-center gap-1.5 rounded px-2 py-1 hover:bg-slate-800 hover:text-slate-200"
                    onClick={() => void saveDocument(activeDocument, true)}
                  >
                    <SaveAll size={13} />Save As
                  </button>
                </div>
                <div className="flex min-h-0 flex-1">
                  {viewMode !== 'preview' && (
                    <section
                      className="h-full min-h-0 min-w-0 overflow-hidden bg-slate-950"
                      style={{ width: viewMode === 'split' ? `${splitPercent}%` : '100%' }}
                    >
                      <MarkdownEditor
                        value={activeDocument.content}
                        fontSize={editorFontSize}
                        scrollToLine={outlineTarget}
                        onChange={(value) => updateContent(activeDocument.id, value)}
                        onSelectionChange={setSelectedText}
                      />
                    </section>
                  )}
                  {viewMode === 'split' && (
                    <button
                      className="w-1 shrink-0 cursor-col-resize bg-slate-800 transition-colors hover:bg-blue-500"
                      aria-label="Resize editor and preview"
                      onPointerDown={(event) => {
                        event.currentTarget.setPointerCapture(event.pointerId)
                        const container = event.currentTarget.parentElement
                        if (!container) return
                        const resize = (moveEvent: PointerEvent) => {
                          const bounds = container.getBoundingClientRect()
                          setSplitPercent(
                            Math.min(75, Math.max(25, ((moveEvent.clientX - bounds.left) / bounds.width) * 100))
                          )
                        }
                        const stop = () => {
                          window.removeEventListener('pointermove', resize)
                          window.removeEventListener('pointerup', stop)
                        }
                        window.addEventListener('pointermove', resize)
                        window.addEventListener('pointerup', stop)
                      }}
                    />
                  )}
                  {viewMode !== 'editor' && (
                    <section className="workspace-scroll-pane min-h-0 min-w-0 flex-1 overflow-y-scroll bg-slate-950">
                      <MarkdownPreview
                        key={`${activeDocument.id}-${settings?.theme ?? 'dark'}`}
                        source={activeDocument.content}
                        zoom={zoom}
                        theme={settings?.theme ?? 'dark'}
                      />
                    </section>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="grid flex-1 place-items-center text-slate-500">No document open</div>
          )}
        </main>
      </div>

      <footer className="flex h-7 shrink-0 items-center gap-5 border-t border-slate-800 bg-slate-900 px-3 text-xs text-slate-500">
        <span className="max-w-xs truncate">{activeDocument?.name ?? 'No document'}</span>
        <span>{wordCount} words</span>
        <span>{content.length} characters</span>
        <span>{lineCount} lines</span>
        <span className="ml-auto">{isDirty ? 'Unsaved changes' : 'Saved'}</span>
        <span>Markdown</span>
        {appVersion && <span>v{appVersion}</span>}
      </footer>

      {error && (
        <div className="fixed bottom-10 left-1/2 flex max-w-xl -translate-x-1/2 items-center gap-3 rounded-lg border border-red-500/30 bg-red-950 px-4 py-3 text-sm text-red-100 shadow-2xl">
          <AlertCircle size={17} className="shrink-0" />
          <span>{error}</span>
          <button className="ml-2 rounded p-1 hover:bg-red-900" onClick={dismissError} aria-label="Dismiss error">
            <X size={15} />
          </button>
        </div>
      )}

      {exportOpen && activeDocument && (
        <ExportDialog
          document={activeDocument}
          selectedText={selectedText}
          onClose={() => setExportOpen(false)}
        />
      )}

      {settingsOpen && settings && (
        <SettingsDialog
          initialSettings={settings}
          onClose={() => setSettingsOpen(false)}
          onSave={(saved) => {
            setSettings(saved)
            setEditorFontSize(saved.editorFontSize)
            setSettingsOpen(false)
          }}
        />
      )}

      {isDragging && (
        <div className="pointer-events-none fixed inset-3 z-50 grid place-items-center rounded-xl border-2 border-dashed border-blue-400 bg-slate-950/90">
          <div className="text-center">
            <FolderOpen className="mx-auto mb-3 text-blue-400" size={42} />
            <p className="text-lg font-semibold">Drop Markdown files to open</p>
            <p className="mt-1 text-sm text-slate-400">Only .md files up to 25 MB are accepted</p>
          </div>
        </div>
      )}
    </div>
  )
}

function ViewButton({
  active,
  label,
  icon,
  onClick
}: {
  active: boolean
  label: string
  icon: React.ReactNode
  onClick(): void
}) {
  return (
    <button
      className={`inline-flex items-center gap-1.5 rounded px-2 py-1 ${
        active ? 'bg-slate-700 text-white' : 'hover:bg-slate-800 hover:text-slate-200'
      }`}
      onClick={onClick}
      title={`${label} view`}
    >
      {icon}
      {label}
    </button>
  )
}
