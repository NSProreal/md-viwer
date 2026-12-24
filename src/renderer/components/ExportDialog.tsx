import { useEffect, useMemo, useState } from 'react'
import {
  Check,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  LoaderCircle,
  Table2,
  X
} from 'lucide-react'
import type { ExportFormat, MarkdownDocument, PageOrientation, PdfPageSize } from '@shared/types'
import { extractTables } from '../markdown/tables'

interface ExportDialogProps {
  document: MarkdownDocument
  selectedText: string
  onClose(): void
}

const formatLabels: Record<ExportFormat, { name: string; extension: string; description: string }> = {
  pdf: { name: 'PDF', extension: '.pdf', description: 'Print-ready professional document' },
  docx: { name: 'Word', extension: '.docx', description: 'Editable Microsoft Word document' },
  xlsx: { name: 'Excel', extension: '.xlsx', description: 'Markdown tables in worksheets' },
  csv: { name: 'CSV', extension: '.csv', description: 'One or more UTF-8 table files' }
}

export function ExportDialog({ document, selectedText, onClose }: ExportDialogProps) {
  const [format, setFormat] = useState<ExportFormat>('pdf')
  const [scope, setScope] = useState<'document' | 'selection'>('document')
  const [fileName, setFileName] = useState(document.name.replace(/\.md$/i, ''))
  const [destination, setDestination] = useState<string | null>(null)
  const [pageSize, setPageSize] = useState<PdfPageSize>('A4')
  const [orientation, setOrientation] = useState<PageOrientation>('portrait')
  const [margin, setMargin] = useState(18)
  const [pageNumbers, setPageNumbers] = useState(true)
  const [title, setTitle] = useState(document.name.replace(/\.md$/i, ''))
  const [includeDate, setIncludeDate] = useState(true)
  const [wordFont, setWordFont] = useState('Aptos')
  const [openAfterExport, setOpenAfterExport] = useState(true)
  const [selectedTables, setSelectedTables] = useState<number[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [exportedPaths, setExportedPaths] = useState<string[]>([])
  const markdown = scope === 'selection' ? selectedText : document.content
  const tables = useMemo(() => extractTables(markdown), [markdown])
  const canExport = destination !== null && !busy && (scope !== 'selection' || selectedText.length > 0)

  useEffect(() => {
    setDestination(null)
    setExportedPaths([])
  }, [format])

  useEffect(() => {
    setSelectedTables(tables.map((table) => table.index))
  }, [tables])

  useEffect(() => {
    void window.markdownStudio.settings.get().then((settings) => {
      setPageSize(settings.defaultPdfPageSize)
      setWordFont(settings.defaultWordFont)
    })
  }, [])

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/80 p-6 backdrop-blur-sm">
      <section className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-700 bg-slate-900 shadow-2xl">
        <header className="flex items-center border-b border-slate-800 px-6 py-4">
          <div>
            <h2 className="font-semibold text-slate-50">Export document</h2>
            <p className="mt-0.5 text-xs text-slate-400">Generate a genuine, editable output file</p>
          </div>
          <button className="icon-button ml-auto" onClick={onClose} disabled={busy} aria-label="Close export dialog">
            <X size={17} />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-6">
          <div className="grid grid-cols-4 gap-2">
            {(Object.keys(formatLabels) as ExportFormat[]).map((value) => {
              const item = formatLabels[value]
              return (
                <button
                  key={value}
                  className={`rounded-lg border p-3 text-left transition-colors ${
                    format === value
                      ? 'border-blue-500 bg-blue-500/10'
                      : 'border-slate-700 bg-slate-950/40 hover:border-slate-600'
                  }`}
                  onClick={() => setFormat(value)}
                >
                  <div className="flex items-center gap-2 font-semibold text-slate-100">
                    {format === 'xlsx' ? <FileSpreadsheet size={17} /> : <FileText size={17} />}
                    {item.name}
                  </div>
                  <p className="mt-1 text-[11px] leading-4 text-slate-500">{item.description}</p>
                </button>
              )
            })}
          </div>

          <div className="mt-6 grid grid-cols-[160px_minmax(0,1fr)] gap-x-5 gap-y-4 text-sm">
            <label className="pt-2 text-slate-400" htmlFor="export-name">Filename</label>
            <div className="flex">
              <input
                id="export-name"
                className="form-input rounded-r-none"
                value={fileName}
                onChange={(event) => setFileName(event.target.value)}
              />
              <span className="inline-flex items-center rounded-r-md border border-l-0 border-slate-700 bg-slate-800 px-3 text-slate-400">
                {formatLabels[format].extension}
              </span>
            </div>

            <span className="pt-2 text-slate-400">Content</span>
            <div className="flex gap-4">
              <Radio label="Current document" checked={scope === 'document'} onChange={() => setScope('document')} />
              <Radio
                label="Selected content"
                checked={scope === 'selection'}
                disabled={!selectedText}
                onChange={() => setScope('selection')}
              />
            </div>

            <span className="pt-2 text-slate-400">Destination</span>
            <div className="flex min-w-0 items-center gap-2">
              <div className="min-w-0 flex-1 truncate rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-400">
                {destination ?? 'Choose a destination with the Windows Save As dialog'}
              </div>
              <button
                className="secondary-button"
                onClick={() =>
                  void window.markdownStudio.exports
                    .chooseDestination(format, fileName)
                    .then(setDestination)
                    .catch((reason: unknown) => setError(getErrorMessage(reason)))
                }
              >
                <FolderOpen size={15} />Browse
              </button>
            </div>

            {format === 'pdf' && (
              <>
                <span className="pt-2 text-slate-400">Document title</span>
                <input className="form-input" value={title} onChange={(event) => setTitle(event.target.value)} />
                <span className="pt-2 text-slate-400">Page</span>
                <div className="grid grid-cols-3 gap-2">
                  <select className="form-input" value={pageSize} onChange={(event) => setPageSize(event.target.value as PdfPageSize)}>
                    <option>A4</option><option>Letter</option><option>Legal</option>
                  </select>
                  <select className="form-input" value={orientation} onChange={(event) => setOrientation(event.target.value as PageOrientation)}>
                    <option value="portrait">Portrait</option><option value="landscape">Landscape</option>
                  </select>
                  <label className="form-input flex items-center gap-2">
                    <span>Margin</span>
                    <input className="min-w-0 flex-1 bg-transparent text-right outline-none" type="number" min={5} max={40} value={margin} onChange={(event) => setMargin(Number(event.target.value))} />
                    <span>mm</span>
                  </label>
                </div>
                <span className="text-slate-400">PDF options</span>
                <div className="flex gap-5">
                  <Checkbox label="Page numbers" checked={pageNumbers} onChange={setPageNumbers} />
                  <Checkbox label="Include date" checked={includeDate} onChange={setIncludeDate} />
                </div>
              </>
            )}

            {format === 'docx' && (
              <>
                <label className="pt-2 text-slate-400" htmlFor="word-font">Word font</label>
                <input id="word-font" className="form-input" value={wordFont} onChange={(event) => setWordFont(event.target.value)} />
              </>
            )}
          </div>

          {(format === 'xlsx' || format === 'csv') && (
            <section className="mt-6 rounded-lg border border-slate-700 bg-slate-950/40 p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-medium text-slate-200">
                  <Table2 size={16} />Markdown tables
                </div>
                <span className="text-xs text-slate-500">{tables.length} found</span>
              </div>
              {tables.length === 0 ? (
                <p className="mt-3 text-xs leading-5 text-slate-500">
                  No tables found. Export will use a structured list of headings and list items.
                </p>
              ) : (
                <div className="mt-3 grid max-h-56 gap-3 overflow-y-auto pr-1">
                  {tables.map((table) => {
                    const checked = selectedTables.includes(table.index)
                    return (
                      <label key={table.index} className="rounded-md border border-slate-800 bg-slate-900 p-3">
                        <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
                          <input
                            type="checkbox"
                            checked={checked}
                            className="accent-blue-500"
                            onChange={() =>
                              setSelectedTables((current) =>
                                checked
                                  ? current.filter((index) => index !== table.index)
                                  : [...current, table.index]
                              )
                            }
                          />
                          Table {table.index}
                          <span className="font-normal text-slate-500">
                            {table.rows.length} rows · {table.headers.length} columns
                          </span>
                        </div>
                        <div className="mt-2 overflow-hidden rounded border border-slate-800">
                          <table className="w-full table-fixed text-[11px]">
                            <thead className="bg-slate-800 text-slate-300">
                              <tr>{table.headers.map((header, index) => <th key={index} className="truncate border-r border-slate-700 px-2 py-1 text-left last:border-r-0">{header}</th>)}</tr>
                            </thead>
                          </table>
                        </div>
                      </label>
                    )
                  })}
                </div>
              )}
            </section>
          )}

          <label className="mt-5 flex items-center gap-2 text-sm text-slate-400">
            <input type="checkbox" className="accent-blue-500" checked={openAfterExport} onChange={(event) => setOpenAfterExport(event.target.checked)} />
            Open exported file after successful export
          </label>

          {error && <p className="mt-4 rounded-md border border-red-500/30 bg-red-950/50 px-3 py-2 text-sm text-red-200">{error}</p>}
          {exportedPaths.length > 0 && (
            <div className="mt-4 rounded-md border border-emerald-500/30 bg-emerald-950/40 p-3 text-sm text-emerald-200">
              <div className="flex items-center gap-2 font-medium"><Check size={15} />Export complete</div>
              {exportedPaths.map((path) => <p key={path} className="mt-1 truncate text-xs text-emerald-300/70" title={path}>{path}</p>)}
            </div>
          )}
        </div>

        <footer className="flex items-center justify-end gap-2 border-t border-slate-800 px-6 py-4">
          <button className="secondary-button" onClick={onClose} disabled={busy}>Close</button>
          <button
            className="primary-button"
            disabled={!canExport || ((format === 'xlsx' || format === 'csv') && tables.length > 0 && selectedTables.length === 0)}
            onClick={async () => {
              if (!destination) return
              setBusy(true)
              setError(null)
              setExportedPaths([])
              try {
                const result = await window.markdownStudio.exports.run({
                  format,
                  markdown,
                  documentName: document.name,
                  documentPath: document.path,
                  destination,
                  selectedTables,
                  pdf: { pageSize, orientation, margin, pageNumbers, title, includeDate },
                  wordFont,
                  openAfterExport
                })
                setExportedPaths(result.paths)
              } catch (reason) {
                setError(getErrorMessage(reason))
              } finally {
                setBusy(false)
              }
            }}
          >
            {busy ? <LoaderCircle className="animate-spin" size={16} /> : <FileText size={16} />}
            {busy ? 'Exporting…' : `Export ${formatLabels[format].name}`}
          </button>
        </footer>
      </section>
    </div>
  )
}

function Radio({ label, checked, disabled, onChange }: { label: string; checked: boolean; disabled?: boolean; onChange(): void }) {
  return <label className={`flex items-center gap-2 ${disabled ? 'text-slate-600' : 'text-slate-300'}`}><input type="radio" checked={checked} disabled={disabled} onChange={onChange} className="accent-blue-500" />{label}</label>
}

function Checkbox({ label, checked, onChange }: { label: string; checked: boolean; onChange(value: boolean): void }) {
  return <label className="flex items-center gap-2 text-slate-300"><input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="accent-blue-500" />{label}</label>
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'The export could not be completed.'
}
