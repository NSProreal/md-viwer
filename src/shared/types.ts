export type Theme = 'light' | 'dark'
export type ViewMode = 'editor' | 'split' | 'preview'
export type ExportFormat = 'pdf' | 'docx' | 'xlsx' | 'csv'
export type PdfPageSize = 'A4' | 'Letter' | 'Legal'
export type PageOrientation = 'portrait' | 'landscape'

export interface MarkdownDocument {
  id: string
  name: string
  path: string | null
  content: string
  savedContent: string
}

export interface FileResult {
  path: string
  name: string
  content: string
}

export interface AppSettings {
  theme: Theme
  editorFontSize: number
  autoSave: boolean
  defaultExportDirectory: string | null
  defaultPdfPageSize: PdfPageSize
  defaultWordFont: string
  restoreSession: boolean
}

export interface RendererApi {
  app: {
    getVersion(): Promise<string>
    setDirtyCount(count: number): Promise<void>
  }
  files: {
    open(pickMultiple: boolean): Promise<FileResult[]>
    openDropped(files: File[]): Promise<FileResult[]>
    openRecent(path: string): Promise<FileResult>
    save(path: string, content: string): Promise<void>
    saveAs(name: string, content: string): Promise<FileResult | null>
    confirmClose(count: number): Promise<boolean>
    getRecent(): Promise<string[]>
    addRecent(path: string): Promise<void>
  }
  settings: {
    get(): Promise<AppSettings>
    set(settings: Partial<AppSettings>): Promise<void>
    chooseExportDirectory(): Promise<string | null>
  }
  session: {
    get(): Promise<FileResult[]>
    set(paths: string[]): Promise<void>
  }
  exports: {
    chooseDestination(format: ExportFormat, suggestedName: string): Promise<string | null>
    run(request: ExportRequest): Promise<ExportResult>
    open(path: string): Promise<void>
  }
}

export interface ExportRequest {
  format: ExportFormat
  markdown: string
  documentName: string
  documentPath: string | null
  destination: string
  selectedTables: number[]
  pdf: {
    pageSize: PdfPageSize
    orientation: PageOrientation
    margin: number
    pageNumbers: boolean
    title: string
    includeDate: boolean
  }
  wordFont: string
  openAfterExport: boolean
}

export interface ExportResult {
  paths: string[]
}

declare global {
  interface Window {
    markdownStudio: RendererApi
  }
}
