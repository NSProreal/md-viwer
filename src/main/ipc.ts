import { app, dialog, ipcMain } from 'electron'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { AppSettings, FileResult } from '../shared/types'
import {
  addRecentFile,
  getRecentFiles,
  getSessionFiles,
  getSettings,
  setSessionFiles,
  updateSettings
} from './storage'

const MAX_FILE_BYTES = 25 * 1024 * 1024
const MARKDOWN_EXTENSION = /\.md$/i
const admittedPaths = new Set<string>()

function assertString(value: unknown, field: string): asserts value is string {
  if (typeof value !== 'string') throw new TypeError(`${field} must be a string`)
}

function normalizeFilePath(filePath: string): string {
  return path.resolve(filePath).toLowerCase()
}

async function readMarkdownFile(filePath: unknown): Promise<FileResult> {
  assertString(filePath, 'file path')
  if (!MARKDOWN_EXTENSION.test(filePath)) {
    throw new Error('Only Markdown (.md) files are supported')
  }
  const stat = await fs.stat(filePath)
  if (!stat.isFile() || stat.size > MAX_FILE_BYTES) {
    throw new Error('The selected file is not a supported Markdown file or exceeds 25 MB')
  }
  const resolved = path.resolve(filePath)
  admittedPaths.add(normalizeFilePath(resolved))
  return { path: resolved, name: path.basename(resolved), content: await fs.readFile(resolved, 'utf8') }
}

function assertAdmittedPath(filePath: string): void {
  if (!MARKDOWN_EXTENSION.test(filePath) || !admittedPaths.has(normalizeFilePath(filePath))) {
    throw new Error('The file was not selected through Markdown Studio')
  }
}

async function readStoredFiles(paths: string[]): Promise<FileResult[]> {
  const results = await Promise.allSettled(paths.map(readMarkdownFile))
  return results.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []))
}

let dirtyDocumentCount = 0
let closeWasApproved = false

export function registerIpcHandlers(): void {
  ipcMain.handle('app:version', () => app.getVersion())
  ipcMain.handle('app:set-dirty-count', (_event, count: unknown) => {
    dirtyDocumentCount = typeof count === 'number' ? Math.max(0, Math.min(1000, Math.trunc(count))) : 0
  })

  ipcMain.handle('files:open', async (_event, pickMultiple: unknown) => {
    const result = await dialog.showOpenDialog({
      title: pickMultiple ? 'Open Markdown files' : 'Open Markdown file',
      properties: pickMultiple ? ['openFile', 'multiSelections'] : ['openFile'],
      filters: [{ name: 'Markdown', extensions: ['md'] }]
    })
    return result.canceled ? [] : Promise.all(result.filePaths.map(readMarkdownFile))
  })

  ipcMain.handle('files:open-dropped', async (_event, paths: unknown) => {
    if (!Array.isArray(paths) || paths.length === 0 || paths.length > 50 || !paths.every(isString)) {
      throw new Error('Drop between one and fifty Markdown files')
    }
    return Promise.all(paths.map(readMarkdownFile))
  })

  ipcMain.handle('files:open-recent', async (_event, filePath: unknown) => {
    assertString(filePath, 'file path')
    const recent = await getRecentFiles()
    if (!recent.some((item) => normalizeFilePath(item) === normalizeFilePath(filePath))) {
      throw new Error('The selected file is not in the recent files list')
    }
    return readMarkdownFile(filePath)
  })

  ipcMain.handle('files:save', async (_event, filePath: unknown, content: unknown) => {
    assertString(filePath, 'file path')
    assertString(content, 'content')
    assertAdmittedPath(filePath)
    await fs.writeFile(filePath, content, 'utf8')
  })

  ipcMain.handle('files:save-as', async (_event, name: unknown, content: unknown) => {
    assertString(name, 'name')
    assertString(content, 'content')
    const result = await dialog.showSaveDialog({
      title: 'Save Markdown as',
      defaultPath: path.basename(name).replace(/[<>:"/\\|?*]/g, '') || 'Untitled.md',
      filters: [{ name: 'Markdown', extensions: ['md'] }]
    })
    if (result.canceled || !result.filePath) return null
    const target = MARKDOWN_EXTENSION.test(result.filePath) ? result.filePath : `${result.filePath}.md`
    await fs.writeFile(target, content, 'utf8')
    admittedPaths.add(normalizeFilePath(target))
    return { path: target, name: path.basename(target), content }
  })

  ipcMain.handle('files:confirm-close', async (_event, count: unknown) => confirmClose(count))
  ipcMain.handle('files:recent:get', () => getRecentFiles())
  ipcMain.handle('files:recent:add', async (_event, filePath: unknown) => {
    assertString(filePath, 'file path')
    assertAdmittedPath(filePath)
    await addRecentFile(filePath)
  })
  ipcMain.handle('settings:get', () => getSettings())
  ipcMain.handle('settings:choose-export-directory', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Choose default export directory',
      properties: ['openDirectory', 'createDirectory']
    })
    return result.canceled ? null : (result.filePaths[0] ?? null)
  })
  ipcMain.handle('settings:set', (_event, update: unknown) => {
    if (!isSettingsUpdate(update)) throw new Error('Invalid settings update')
    return updateSettings(update)
  })
  ipcMain.handle('session:get', async () => readStoredFiles(await getSessionFiles()))
  ipcMain.handle('session:set', async (_event, paths: unknown) => {
    if (!Array.isArray(paths) || !paths.every(isString)) throw new Error('Invalid session data')
    paths.forEach(assertAdmittedPath)
    await setSessionFiles(paths)
  })
}

function isString(value: unknown): value is string {
  return typeof value === 'string'
}

function isSettingsUpdate(value: unknown): value is Partial<AppSettings> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function confirmClose(count: unknown): Promise<boolean> {
  const dirtyCount =
    typeof count === 'number' ? Math.max(0, Math.min(1000, Math.trunc(count))) : dirtyDocumentCount
  if (dirtyCount === 0) return true
  const result = await dialog.showMessageBox({
    type: 'warning',
    title: 'Unsaved changes',
    message: `You have ${dirtyCount} unsaved document${dirtyCount === 1 ? '' : 's'}.`,
    detail: 'Closing will discard changes that have not been saved.',
    buttons: ['Keep Editing', 'Discard Changes'],
    defaultId: 0,
    cancelId: 0,
    noLink: true
  })
  return result.response === 1
}

export function installWindowCloseGuard(window: Electron.BrowserWindow): void {
  window.on('close', (event) => {
    if (closeWasApproved || dirtyDocumentCount === 0) return
    event.preventDefault()
    void confirmClose(dirtyDocumentCount).then((approved) => {
      if (!approved || window.isDestroyed()) return
      closeWasApproved = true
      window.close()
    })
  })
}
