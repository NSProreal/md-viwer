import { app } from 'electron'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { AppSettings } from '../shared/types'

interface PersistedState {
  recentFiles: string[]
  sessionFiles: string[]
  settings: AppSettings
}

export const defaultSettings: AppSettings = {
  theme: 'dark',
  editorFontSize: 14,
  autoSave: false,
  defaultExportDirectory: null,
  defaultPdfPageSize: 'A4',
  defaultWordFont: 'Aptos',
  restoreSession: true
}

let state: PersistedState | null = null
let stateLoading: Promise<PersistedState> | null = null
let persistenceQueue: Promise<void> = Promise.resolve()

function statePath(): string {
  return path.join(app.getPath('userData'), 'markdown-studio-state.json')
}

async function load(): Promise<PersistedState> {
  if (state) return state

  if (!stateLoading) {
    stateLoading = (async () => {
      try {
        const parsed = JSON.parse(await fs.readFile(statePath(), 'utf8')) as Partial<PersistedState>
        state = {
          recentFiles: Array.isArray(parsed.recentFiles) ? parsed.recentFiles.filter(isString) : [],
          sessionFiles: Array.isArray(parsed.sessionFiles) ? parsed.sessionFiles.filter(isString) : [],
          settings: validateSettings(parsed.settings)
        }
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
          console.error('Could not read application state:', error)
        }
        state = { recentFiles: [], sessionFiles: [], settings: { ...defaultSettings } }
      }
      return state
    })()
  }

  try {
    return await stateLoading
  } finally {
    stateLoading = null
  }
}

function isString(value: unknown): value is string {
  return typeof value === 'string'
}

function validateSettings(value: Partial<AppSettings> | undefined): AppSettings {
  const candidate = value ?? {}
  return {
    theme: candidate.theme === 'light' ? 'light' : 'dark',
    editorFontSize:
      typeof candidate.editorFontSize === 'number'
        ? Math.min(28, Math.max(10, Math.round(candidate.editorFontSize)))
        : defaultSettings.editorFontSize,
    autoSave: candidate.autoSave === true,
    defaultExportDirectory:
      typeof candidate.defaultExportDirectory === 'string' ? candidate.defaultExportDirectory : null,
    defaultPdfPageSize:
      candidate.defaultPdfPageSize === 'Letter' || candidate.defaultPdfPageSize === 'Legal'
        ? candidate.defaultPdfPageSize
        : 'A4',
    defaultWordFont:
      typeof candidate.defaultWordFont === 'string' && candidate.defaultWordFont.length <= 80
        ? candidate.defaultWordFont
        : defaultSettings.defaultWordFont,
    restoreSession: candidate.restoreSession !== false
  }
}

function persist(): Promise<void> {
  const write = async (): Promise<void> => {
    const current = await load()
    await fs.mkdir(path.dirname(statePath()), { recursive: true })
    const temporaryPath = `${statePath()}.tmp`
    await fs.writeFile(temporaryPath, JSON.stringify(current, null, 2), 'utf8')
    await fs.rename(temporaryPath, statePath())
  }
  const pendingWrite = persistenceQueue.then(write)
  persistenceQueue = pendingWrite.catch(() => {})
  return pendingWrite
}

export async function getSettings(): Promise<AppSettings> {
  return { ...(await load()).settings }
}

export async function updateSettings(update: Partial<AppSettings>): Promise<void> {
  const current = await load()
  current.settings = validateSettings({ ...current.settings, ...update })
  await persist()
}

export async function getRecentFiles(): Promise<string[]> {
  return [...(await load()).recentFiles]
}

export async function addRecentFile(filePath: string): Promise<void> {
  const current = await load()
  current.recentFiles = [filePath, ...current.recentFiles.filter((item) => item !== filePath)].slice(0, 12)
  await persist()
}

export async function getSessionFiles(): Promise<string[]> {
  const current = await load()
  return current.settings.restoreSession ? [...current.sessionFiles] : []
}

export async function setSessionFiles(paths: string[]): Promise<void> {
  const current = await load()
  current.sessionFiles = paths.slice(0, 100)
  await persist()
}
