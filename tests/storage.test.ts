import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

let directory: string
let storage: typeof import('../src/main/storage')

beforeEach(async () => {
  directory = await fs.mkdtemp(path.join(os.tmpdir(), 'markdown-studio-storage-'))
  vi.resetModules()
  vi.doMock('electron', () => ({ app: { getPath: () => directory } }))
  storage = await import('../src/main/storage')
})

afterEach(async () => {
  vi.doUnmock('electron')
  vi.resetModules()
  await fs.rm(directory, { recursive: true, force: true })
})

describe('application state persistence', () => {
  it('serializes concurrent state updates without losing the state file', async () => {
    await Promise.all(
      Array.from({ length: 20 }, (_, index) =>
        Promise.all([
          storage.setSessionFiles([`document-${index}.md`]),
          storage.updateSettings({ editorFontSize: 10 + (index % 19) })
        ])
      )
    )

    const savedState = JSON.parse(
      await fs.readFile(path.join(directory, 'markdown-studio-state.json'), 'utf8')
    )
    expect(savedState.sessionFiles).toHaveLength(1)
    expect(savedState.sessionFiles[0]).toMatch(/^document-\d+\.md$/)
    expect(savedState.settings.editorFontSize).toBeGreaterThanOrEqual(10)
    expect(savedState.settings.editorFontSize).toBeLessThanOrEqual(28)
  })
})
