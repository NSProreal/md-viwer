import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import ExcelJS from 'exceljs'
import type { ExportRequest } from '../src/shared/types'

vi.mock('electron', () => {
  class BrowserWindow {
    destroyed = false
    webContents = {
      on: vi.fn(),
      session: { setPermissionRequestHandler: vi.fn() },
      printToPDF: vi.fn(async () => Buffer.from('%PDF-1.7\n%%EOF'))
    }
    async loadURL() {}
    isDestroyed() { return this.destroyed }
    destroy() { this.destroyed = true }
  }
  return {
    app: { getPath: () => os.tmpdir(), getAppPath: () => process.cwd() },
    BrowserWindow,
    dialog: { showOpenDialog: vi.fn(), showSaveDialog: vi.fn() },
    ipcMain: { handle: vi.fn() },
    shell: { openPath: vi.fn() }
  }
})

import { exportDocument } from '../src/main/exports'

let directory: string

beforeEach(async () => {
  directory = await fs.mkdtemp(path.join(os.tmpdir(), 'markdown-studio-test-'))
})

afterEach(async () => {
  await fs.rm(directory, { recursive: true, force: true })
})

describe('document exports', () => {
  const markdown = `
# Quarterly report

Summary with **bold**, *italic*, and [a link](https://example.com).

> An important note.

| Name | Amount |
| --- | ---: |
| Alpha, Inc. | 12 |
| "Beta" | 25 |

| Code | Status |
| --- | --- |
| 1 | Ready |

\`\`\`ts
const usable = true
\`\`\`
`

  it('writes a print PDF output', async () => {
    const destination = path.join(directory, 'report.pdf')
    const result = await exportDocument(request('pdf', destination, markdown))
    expect(result).toEqual([destination])
    expect((await fs.readFile(destination)).subarray(0, 5).toString()).toBe('%PDF-')
  })

  it('writes an editable DOCX package', async () => {
    const destination = path.join(directory, 'report.docx')
    await exportDocument(request('docx', destination, markdown))
    expect((await fs.readFile(destination)).subarray(0, 2).toString('hex')).toBe('504b')
  })

  it('writes selected tables to separate XLSX worksheets', async () => {
    const destination = path.join(directory, 'report.xlsx')
    const exportRequest = request('xlsx', destination, markdown)
    exportRequest.selectedTables = [1, 2]
    await exportDocument(exportRequest)
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.readFile(destination)
    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual(['Table 1', 'Table 2'])
    expect(workbook.getWorksheet('Table 1')?.getCell('A2').value).toBe('Alpha, Inc.')
  })

  it('writes one correctly escaped CSV per selected table', async () => {
    const destination = path.join(directory, 'report.csv')
    const exportRequest = request('csv', destination, markdown)
    exportRequest.selectedTables = [1, 2]
    const paths = await exportDocument(exportRequest)
    expect(paths).toHaveLength(2)
    const first = await fs.readFile(paths[0]!, 'utf8')
    expect(first.startsWith('\uFEFF')).toBe(true)
    expect(first).toContain('"Alpha, Inc.",12')
    expect(first).toContain('"""Beta""",25')
  })

  it('exports structured content when no tables exist', async () => {
    const destination = path.join(directory, 'outline.csv')
    await exportDocument(request('csv', destination, '# Heading\n\n- First\n- Second'))
    const csv = await fs.readFile(destination, 'utf8')
    expect(csv).toContain('Type,Text,Level')
    expect(csv).toContain('Heading,Heading,1')
    expect(csv).toContain('List item,First,1')
  })
})

function request(format: ExportRequest['format'], destination: string, content: string): ExportRequest {
  return {
    format,
    markdown: content,
    documentName: 'report.md',
    documentPath: null,
    destination,
    selectedTables: [],
    pdf: {
      pageSize: 'A4',
      orientation: 'portrait',
      margin: 18,
      pageNumbers: true,
      title: 'Quarterly report',
      includeDate: true
    },
    wordFont: 'Aptos',
    openAfterExport: false
  }
}
