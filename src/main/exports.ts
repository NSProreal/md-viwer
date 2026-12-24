import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import ExcelJS from 'exceljs'
import {
  AlignmentType,
  Document,
  ExternalHyperlink,
  HeadingLevel,
  ImageRun,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType
} from 'docx'
import { promises as fs } from 'node:fs'
import { readFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import type Token from 'markdown-it/lib/token.mjs'
import { createMarkdownParser } from '../shared/markdownParser'
import { extractMarkdownTables, type MarkdownTable } from '../shared/markdownTables'
import type { ExportFormat, ExportRequest } from '../shared/types'
import { getSettings } from './storage'

const formats: Record<ExportFormat, { extension: string; name: string }> = {
  pdf: { extension: 'pdf', name: 'PDF document' },
  docx: { extension: 'docx', name: 'Microsoft Word document' },
  xlsx: { extension: 'xlsx', name: 'Microsoft Excel workbook' },
  csv: { extension: 'csv', name: 'CSV file' }
}
const admittedDestinations = new Set<string>()
const markdown = createMarkdownParser()

export function registerExportHandlers(): void {
  ipcMain.handle('exports:choose-destination', async (_event, format: unknown, suggestedName: unknown) => {
    if (!isFormat(format)) throw new Error('Unsupported export format')
    if (typeof suggestedName !== 'string') throw new Error('Invalid export filename')
    const settings = await getSettings()
    const extension = formats[format].extension
    const safeName = suggestedName.replace(/[<>:"/\\|?*\x00-\x1F]/g, '').replace(/\.[^.]+$/, '')
    const defaultPath = path.join(
      settings.defaultExportDirectory ?? app.getPath('documents'),
      `${safeName || 'document'}.${extension}`
    )
    const result = await dialog.showSaveDialog({
      title: `Export ${formats[format].name}`,
      defaultPath,
      filters: [{ name: formats[format].name, extensions: [extension] }]
    })
    if (result.canceled || !result.filePath) return null
    const destination = normalizeExtension(result.filePath, extension)
    admittedDestinations.add(path.resolve(destination).toLowerCase())
    return destination
  })

  ipcMain.handle('exports:run', async (_event, value: unknown) => {
    const request = assertExportRequest(value)
    assertDestination(request.destination, request.format)
    const paths = await exportDocument(request)
    if (request.openAfterExport && paths[0]) await shell.openPath(paths[0])
    admittedDestinations.delete(path.resolve(request.destination).toLowerCase())
    return { paths }
  })

  ipcMain.handle('exports:open', async (_event, filePath: unknown) => {
    if (typeof filePath !== 'string') throw new Error('Invalid exported file path')
    const error = await shell.openPath(filePath)
    if (error) throw new Error(error)
  })
}

export async function exportDocument(request: ExportRequest): Promise<string[]> {
  switch (request.format) {
    case 'pdf':
      return [await exportPdf(request)]
    case 'docx':
      return [await exportDocx(request)]
    case 'xlsx':
      return [await exportXlsx(request)]
    case 'csv':
      return exportCsv(request)
  }
}

async function exportPdf(request: ExportRequest): Promise<string> {
  const katexCss = await readKatexCss()
  const originalImageRenderer = markdown.renderer.rules.image
  markdown.renderer.rules.image = (tokens, index, options, _environment, self) => {
    const src = tokens[index]?.attrGet('src') ?? ''
    const dataUri = readImageDataUri(src, request.documentPath)
    if (!dataUri) return self.renderToken(tokens, index, options)
    const alt = tokens[index]?.content ?? ''
    return `<img src="${dataUri}" alt="${escapeHtml(alt)}" />`
  }
  const body = markdown.render(request.markdown)
  markdown.renderer.rules.image = originalImageRenderer

  const title = escapeHtml(request.pdf.title || request.documentName.replace(/\.md$/i, ''))
  const date = request.pdf.includeDate
    ? `<div class="meta">${new Intl.DateTimeFormat(undefined, { dateStyle: 'long' }).format(new Date())}</div>`
    : ''
  const footer = request.pdf.pageNumbers
    ? '<div style="font-size:9px;color:#64748b;width:100%;text-align:center;"><span class="pageNumber"></span> / <span class="totalPages"></span></div>'
    : '<span></span>'
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:"><style>${katexCss}${pdfCss}</style></head><body><header><h1>${title}</h1>${date}</header><main>${body}</main></body></html>`
  const pdfWindow = new BrowserWindow({
    show: false,
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      javascript: false
    }
  })
  pdfWindow.webContents.on('will-navigate', (event) => event.preventDefault())
  pdfWindow.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) =>
    callback(false)
  )
  try {
    await pdfWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
    const data = await pdfWindow.webContents.printToPDF({
      pageSize: request.pdf.pageSize,
      landscape: request.pdf.orientation === 'landscape',
      printBackground: true,
      displayHeaderFooter: request.pdf.pageNumbers,
      footerTemplate: footer,
      margins: {
        top: request.pdf.margin / 25.4,
        bottom: request.pdf.margin / 25.4,
        left: request.pdf.margin / 25.4,
        right: request.pdf.margin / 25.4
      }
    })
    await fs.writeFile(request.destination, data)
    return request.destination
  } finally {
    if (!pdfWindow.isDestroyed()) pdfWindow.destroy()
  }
}

async function exportDocx(request: ExportRequest): Promise<string> {
  const blocks = await convertTokensToDocx(markdown.parse(request.markdown, {}), request)
  const doc = new Document({
    creator: 'Markdown Studio',
    title: request.pdf.title || request.documentName,
    styles: {
      default: {
        document: {
          run: { font: request.wordFont || 'Aptos', size: 22 },
          paragraph: { spacing: { after: 140 } }
        }
      }
    },
    numbering: {
      config: [
        {
          reference: 'default-numbering',
          levels: Array.from({ length: 9 }, (_, level) => ({
            level,
            format: 'decimal',
            text: `%${level + 1}.`,
            alignment: AlignmentType.LEFT
          }))
        }
      ]
    },
    sections: [{ properties: {}, children: blocks }]
  })
  await fs.writeFile(request.destination, await Packer.toBuffer(doc))
  return request.destination
}

async function convertTokensToDocx(
  tokens: Token[],
  request: ExportRequest
): Promise<Array<Paragraph | Table>> {
  const blocks: Array<Paragraph | Table> = []
  let listDepth = 0
  let orderedDepth = 0
  let quoteDepth = 0
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]
    if (!token) continue
    if (token.type === 'bullet_list_open') listDepth += 1
    else if (token.type === 'bullet_list_close') listDepth = Math.max(0, listDepth - 1)
    else if (token.type === 'ordered_list_open') orderedDepth += 1
    else if (token.type === 'ordered_list_close') orderedDepth = Math.max(0, orderedDepth - 1)
    else if (token.type === 'blockquote_open') quoteDepth += 1
    else if (token.type === 'blockquote_close') quoteDepth = Math.max(0, quoteDepth - 1)
    else if (token.type === 'heading_open') {
      const level = Math.min(6, Math.max(1, Number(token.tag.slice(1))))
      const headingLevels = [
        HeadingLevel.HEADING_1,
        HeadingLevel.HEADING_2,
        HeadingLevel.HEADING_3,
        HeadingLevel.HEADING_4,
        HeadingLevel.HEADING_5,
        HeadingLevel.HEADING_6
      ]
      blocks.push(
        new Paragraph({
          heading: headingLevels[level - 1],
          children: await inlineToDocx(tokens[index + 1], request)
        })
      )
    } else if (token.type === 'paragraph_open') {
      blocks.push(
        new Paragraph({
          style: quoteDepth ? 'Quote' : undefined,
          bullet: listDepth ? { level: Math.min(8, listDepth - 1) } : undefined,
          numbering:
            !listDepth && orderedDepth
              ? { reference: 'default-numbering', level: Math.min(8, orderedDepth - 1) }
              : undefined,
          children: await inlineToDocx(tokens[index + 1], request)
        })
      )
    } else if (token.type === 'fence' || token.type === 'code_block') {
      blocks.push(
        new Paragraph({
          shading: { fill: 'F1F5F9', type: ShadingType.CLEAR },
          children: [
            new TextRun({
              text: token.content.replace(/\n$/, ''),
              font: 'Consolas',
              size: 19
            })
          ]
        })
      )
    } else if (token.type === 'table_open') {
      const closeIndex = tokens.findIndex((item, cursor) => cursor > index && item.type === 'table_close')
      blocks.push(await tableTokensToDocx(tokens.slice(index + 1, closeIndex)))
      index = closeIndex
    } else if (token.type === 'hr') {
      blocks.push(new Paragraph({ thematicBreak: true }))
    }
  }
  return blocks
}

async function inlineToDocx(token: Token | undefined, request: ExportRequest): Promise<Array<TextRun | ExternalHyperlink | ImageRun>> {
  if (!token?.children) return []
  const runs: Array<TextRun | ExternalHyperlink | ImageRun> = []
  let bold = false
  let italics = false
  let link: string | null = null
  for (const child of token.children) {
    if (child.type === 'strong_open') bold = true
    else if (child.type === 'strong_close') bold = false
    else if (child.type === 'em_open') italics = true
    else if (child.type === 'em_close') italics = false
    else if (child.type === 'link_open') link = child.attrGet('href')
    else if (child.type === 'link_close') link = null
    else if (child.type === 'image') {
      const image = await readImageBuffer(child.attrGet('src') ?? '', request.documentPath)
      if (image)
        runs.push(
          new ImageRun({ data: image.data, transformation: { width: 480, height: 300 }, type: image.mimeType })
        )
      else runs.push(new TextRun({ text: child.content || 'Image', italics: true }))
    } else if (child.type === 'softbreak') runs.push(new TextRun({ break: 1 }))
    else if (child.type === 'hardbreak') runs.push(new TextRun({ break: 1 }))
    else if (child.type === 'code_inline') {
      runs.push(new TextRun({ text: child.content, bold, italics, font: 'Consolas', shading: { fill: 'F1F5F9' } }))
    } else if (child.content && child.type === 'text') {
      const run = new TextRun({ text: child.content, bold, italics })
      runs.push(link && isSafeLink(link) ? new ExternalHyperlink({ link, children: [run] }) : run)
    }
  }
  return runs
}

async function tableTokensToDocx(tokens: Token[]): Promise<Table> {
  const rows: TableRow[] = []
  let cells: TableCell[] = []
  let inHeader = false
  for (const token of tokens) {
    if (token.type === 'thead_open') inHeader = true
    else if (token.type === 'thead_close') inHeader = false
    else if (token.type === 'tr_open') cells = []
    else if (token.type === 'inline') {
      cells.push(
        new TableCell({
          shading: inHeader ? { fill: 'E2E8F0', type: ShadingType.CLEAR } : undefined,
          children: [
            new Paragraph({
              children: [new TextRun({ text: token.content, bold: inHeader })]
            })
          ]
        })
      )
    } else if (token.type === 'tr_close') rows.push(new TableRow({ children: cells }))
  }
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows
  })
}

async function exportXlsx(request: ExportRequest): Promise<string> {
  const tables = selectTables(request)
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'Markdown Studio'
  workbook.created = new Date()
  const data = tables.length
    ? tables.map((table) => ({ name: `Table ${table.index}`, rows: [table.headers, ...table.rows] }))
    : [{ name: 'Markdown structure', rows: structuredRows(request.markdown) }]
  data.forEach(({ name, rows }, index) => {
    const sheet = workbook.addWorksheet(sanitizeSheetName(name, index + 1))
    rows.forEach((row) => sheet.addRow(row))
    const header = sheet.getRow(1)
    header.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D4ED8' } }
    header.alignment = { vertical: 'middle', wrapText: true }
    rows[0]?.forEach((value, columnIndex) => {
      const column = sheet.getColumn(columnIndex + 1)
      const contentLength = rows.reduce((maximum, row) => Math.max(maximum, String(row[columnIndex] ?? '').length), 0)
      column.width = Math.min(60, Math.max(12, Math.max(String(value ?? '').length, contentLength) + 2))
    })
    sheet.views = [{ state: 'frozen', ySplit: 1 }]
  })
  await workbook.xlsx.writeFile(request.destination)
  return request.destination
}

async function exportCsv(request: ExportRequest): Promise<string[]> {
  const tables = selectTables(request)
  const sources = tables.length
    ? tables.map((table) => ({
        suffix: tables.length > 1 ? `-table-${table.index}` : '',
        rows: [table.headers, ...table.rows]
      }))
    : [{ suffix: '', rows: structuredRows(request.markdown) }]
  const paths: string[] = []
  for (const source of sources) {
    const extension = path.extname(request.destination)
    const output = source.suffix
      ? `${request.destination.slice(0, -extension.length)}${source.suffix}${extension}`
      : request.destination
    const content = source.rows.map((row) => row.map(escapeCsv).join(',')).join('\r\n')
    await fs.writeFile(output, `\uFEFF${content}`, 'utf8')
    paths.push(output)
  }
  return paths
}

function selectTables(request: ExportRequest): MarkdownTable[] {
  const tables = extractMarkdownTables(request.markdown, markdown)
  if (!request.selectedTables.length) return tables
  const selected = new Set(request.selectedTables)
  return tables.filter((table) => selected.has(table.index))
}

function structuredRows(source: string): string[][] {
  const tokens = markdown.parse(source, {})
  const rows = [['Type', 'Text', 'Level']]
  let listLevel = 0
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]
    if (token?.type.endsWith('_list_open')) listLevel += 1
    else if (token?.type.endsWith('_list_close')) listLevel = Math.max(0, listLevel - 1)
    else if (token?.type === 'heading_open') {
      rows.push(['Heading', tokens[index + 1]?.content ?? '', token.tag.slice(1)])
    } else if (token?.type === 'list_item_open') {
      const inline = tokens.slice(index + 1).find((item) => item.type === 'inline')
      if (inline) rows.push(['List item', inline.content, String(listLevel)])
    }
  }
  return rows
}

function assertExportRequest(value: unknown): ExportRequest {
  if (typeof value !== 'object' || value === null) throw new Error('Invalid export request')
  const request = value as Partial<ExportRequest>
  if (
    !isFormat(request.format) ||
    typeof request.markdown !== 'string' ||
    request.markdown.length > 25 * 1024 * 1024 ||
    typeof request.documentName !== 'string' ||
    typeof request.destination !== 'string' ||
    !Array.isArray(request.selectedTables) ||
    !request.selectedTables.every((value) => Number.isInteger(value) && value > 0) ||
    !request.pdf ||
    !['A4', 'Letter', 'Legal'].includes(request.pdf.pageSize) ||
    !['portrait', 'landscape'].includes(request.pdf.orientation) ||
    typeof request.pdf.margin !== 'number' ||
    request.pdf.margin < 5 ||
    request.pdf.margin > 40 ||
    typeof request.wordFont !== 'string'
  ) {
    throw new Error('Invalid or unsupported export settings')
  }
  return request as ExportRequest
}

function assertDestination(destination: string, format: ExportFormat): void {
  if (!admittedDestinations.has(path.resolve(destination).toLowerCase())) {
    throw new Error('Choose an export destination through the save dialog')
  }
  if (path.extname(destination).toLowerCase() !== `.${formats[format].extension}`) {
    throw new Error('The export destination has an unsupported extension')
  }
}

function normalizeExtension(filePath: string, extension: string): string {
  return filePath.toLowerCase().endsWith(`.${extension}`) ? filePath : `${filePath}.${extension}`
}

function isFormat(value: unknown): value is ExportFormat {
  return value === 'pdf' || value === 'docx' || value === 'xlsx' || value === 'csv'
}

function escapeCsv(value: unknown): string {
  const text = String(value ?? '')
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function sanitizeSheetName(name: string, fallback: number): string {
  const clean = name.replace(/[:\\/?*[\]]/g, ' ').trim().slice(0, 31)
  return clean || `Sheet ${fallback}`
}

function isSafeLink(link: string): boolean {
  try {
    const parsed = new URL(link)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:'
  } catch {
    return false
  }
}

async function readImageBuffer(
  source: string,
  documentPath: string | null
): Promise<{ data: Buffer; mimeType: 'png' | 'jpg' | 'gif' } | undefined> {
  try {
    if (source.startsWith('data:image/')) {
      const match = source.match(/^data:(image\/(?:png|jpeg|gif));base64,(.+)$/)
      if (!match?.[1] || !match[2]) return undefined
      return {
        data: Buffer.from(match[2], 'base64'),
        mimeType: match[1] === 'image/png' ? 'png' : match[1] === 'image/gif' ? 'gif' : 'jpg'
      }
    }
    if (!documentPath || /^[a-z]+:/i.test(source) || source.startsWith('//')) return undefined
    const base = path.dirname(documentPath)
    const resolved = path.resolve(base, decodeURIComponent(source))
    const relative = path.relative(base, resolved)
    if (relative.startsWith('..') || path.isAbsolute(relative)) return undefined
    const extension = path.extname(resolved).toLowerCase()
    const mimeType =
      extension === '.png'
        ? 'png'
        : extension === '.jpg' || extension === '.jpeg'
          ? 'jpg'
          : extension === '.gif'
            ? 'gif'
            : undefined
    if (!mimeType) return undefined
    const stat = await fs.stat(resolved)
    if (!stat.isFile() || stat.size > 10 * 1024 * 1024) return undefined
    return { data: await fs.readFile(resolved), mimeType }
  } catch {
    return undefined
  }
}

function readImageDataUri(source: string, documentPath: string | null): string | null {
  try {
    if (source.startsWith('data:image/')) return source
    if (!documentPath || /^[a-z]+:/i.test(source) || source.startsWith('//')) return null
    const base = path.dirname(documentPath)
    const resolved = path.resolve(base, decodeURIComponent(source))
    const relative = path.relative(base, resolved)
    if (relative.startsWith('..') || path.isAbsolute(relative) || !existsSync(resolved)) return null
    const stat = readFileSync(resolved)
    if (stat.length > 10 * 1024 * 1024) return null
    const extension = path.extname(resolved).toLowerCase()
    const mime =
      extension === '.png'
        ? 'image/png'
        : extension === '.jpg' || extension === '.jpeg'
          ? 'image/jpeg'
          : extension === '.gif'
            ? 'image/gif'
            : extension === '.svg'
              ? 'image/svg+xml'
              : null
    return mime ? `data:${mime};base64,${stat.toString('base64')}` : null
  } catch {
    return null
  }
}

async function readKatexCss(): Promise<string> {
  try {
    const cssPath = path.join(app.getAppPath(), 'node_modules', 'katex', 'dist', 'katex.min.css')
    let css = await fs.readFile(cssPath, 'utf8')
    const urls = [...css.matchAll(/url\(([^)]+)\)/g)]
    for (const match of urls) {
      const assetPath = match[1]?.replace(/['"]/g, '')
      if (!assetPath) continue
      const resolved = path.resolve(path.dirname(cssPath), assetPath)
      try {
        const extension = path.extname(resolved).slice(1)
        const data = await fs.readFile(resolved)
        css = css.replace(match[0], `url(data:font/${extension};base64,${data.toString('base64')})`)
      } catch {
        css = css.replace(match[0], '')
      }
    }
    return css
  } catch {
    return ''
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

const pdfCss = `
  @page { size: auto; }
  body { margin: 0; color: #1e293b; font-family: Aptos, "Segoe UI", sans-serif; font-size: 11pt; line-height: 1.55; }
  header { margin-bottom: 28px; border-bottom: 1px solid #cbd5e1; padding-bottom: 16px; }
  header h1 { margin: 0; font-size: 24pt; color: #0f172a; }
  .meta { margin-top: 6px; color: #64748b; font-size: 9pt; }
  h1, h2, h3, h4, h5, h6 { break-after: avoid; color: #0f172a; }
  h1 { font-size: 22pt; } h2 { font-size: 17pt; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
  p, li { orphans: 3; widows: 3; } table, pre, blockquote, img, .math-block { break-inside: avoid; }
  a { color: #1d4ed8; } blockquote { margin-left: 0; border-left: 4px solid #94a3b8; padding: 4px 16px; color: #475569; }
  code { border-radius: 3px; background: #f1f5f9; padding: 1px 4px; font-family: Consolas, monospace; }
  pre { overflow-wrap: anywhere; white-space: pre-wrap; border: 1px solid #cbd5e1; border-radius: 5px; background: #f8fafc; padding: 12px; }
  pre code { padding: 0; background: transparent; }
  table { width: 100%; border-collapse: collapse; margin: 16px 0; } th, td { border: 1px solid #cbd5e1; padding: 7px; }
  th { background: #e2e8f0; } img { max-width: 100%; height: auto; } hr { border: 0; border-top: 1px solid #cbd5e1; }
  .task-list-item { list-style: none; } .math-block { overflow: hidden; text-align: center; margin: 16px 0; }
`
