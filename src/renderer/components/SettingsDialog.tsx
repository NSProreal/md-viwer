import { useState } from 'react'
import { FolderOpen, X } from 'lucide-react'
import type { AppSettings } from '@shared/types'

interface SettingsDialogProps {
  initialSettings: AppSettings
  onClose(): void
  onSave(settings: AppSettings): void
}

export function SettingsDialog({ initialSettings, onClose, onSave }: SettingsDialogProps) {
  const [settings, setSettings] = useState(initialSettings)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/80 p-6 backdrop-blur-sm">
      <section className="w-full max-w-xl overflow-hidden rounded-xl border border-slate-700 bg-slate-900 shadow-2xl">
        <header className="flex items-center border-b border-slate-800 px-6 py-4">
          <div>
            <h2 className="font-semibold text-slate-50">Application settings</h2>
            <p className="mt-0.5 text-xs text-slate-400">Defaults are stored locally on this computer</p>
          </div>
          <button className="icon-button ml-auto" onClick={onClose} aria-label="Close settings"><X size={17} /></button>
        </header>

        <div className="space-y-5 p-6">
          <SettingsRow label="Appearance">
            <select className="form-input" value={settings.theme} onChange={(event) => setSettings({ ...settings, theme: event.target.value as AppSettings['theme'] })}>
              <option value="dark">Dark</option>
              <option value="light">Light</option>
            </select>
          </SettingsRow>
          <SettingsRow label="Editor font size">
            <div className="flex items-center gap-3">
              <input className="min-w-0 flex-1 accent-blue-500" type="range" min={10} max={28} value={settings.editorFontSize} onChange={(event) => setSettings({ ...settings, editorFontSize: Number(event.target.value) })} />
              <span className="w-12 text-right text-sm text-slate-300">{settings.editorFontSize}px</span>
            </div>
          </SettingsRow>
          <SettingsRow label="Default PDF page size">
            <select className="form-input" value={settings.defaultPdfPageSize} onChange={(event) => setSettings({ ...settings, defaultPdfPageSize: event.target.value as AppSettings['defaultPdfPageSize'] })}>
              <option>A4</option><option>Letter</option><option>Legal</option>
            </select>
          </SettingsRow>
          <SettingsRow label="Default Word font">
            <input className="form-input" value={settings.defaultWordFont} onChange={(event) => setSettings({ ...settings, defaultWordFont: event.target.value })} />
          </SettingsRow>
          <SettingsRow label="Default export folder">
            <div className="flex gap-2">
              <div className="min-w-0 flex-1 truncate rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-400">
                {settings.defaultExportDirectory ?? 'Windows Documents folder'}
              </div>
              <button className="secondary-button" onClick={() => void window.markdownStudio.settings.chooseExportDirectory().then((directory) => directory && setSettings({ ...settings, defaultExportDirectory: directory }))}>
                <FolderOpen size={14} />Choose
              </button>
              {settings.defaultExportDirectory && <button className="secondary-button" onClick={() => setSettings({ ...settings, defaultExportDirectory: null })}>Clear</button>}
            </div>
          </SettingsRow>
          <div className="grid gap-3 border-t border-slate-800 pt-5">
            <SettingToggle label="Auto-save documents after 1.5 seconds" description="Only files with an existing path are auto-saved." checked={settings.autoSave} onChange={(autoSave) => setSettings({ ...settings, autoSave })} />
            <SettingToggle label="Restore previous session" description="Reopen files that were open when Markdown Studio starts." checked={settings.restoreSession} onChange={(restoreSession) => setSettings({ ...settings, restoreSession })} />
          </div>
          {error && <p className="rounded-md border border-red-500/30 bg-red-950/50 px-3 py-2 text-sm text-red-200">{error}</p>}
        </div>

        <footer className="flex justify-end gap-2 border-t border-slate-800 px-6 py-4">
          <button className="secondary-button" onClick={onClose}>Cancel</button>
          <button
            className="primary-button"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              setError(null)
              try {
                await window.markdownStudio.settings.set(settings)
                onSave(settings)
              } catch (reason) {
                setError(reason instanceof Error ? reason.message : 'Settings could not be saved.')
                setBusy(false)
              }
            }}
          >
            Save settings
          </button>
        </footer>
      </section>
    </div>
  )
}

function SettingsRow({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="grid grid-cols-[180px_minmax(0,1fr)] items-center gap-4"><span className="text-sm text-slate-400">{label}</span>{children}</div>
}

function SettingToggle({ label, description, checked, onChange }: { label: string; description: string; checked: boolean; onChange(value: boolean): void }) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <input type="checkbox" checked={checked} className="mt-1 accent-blue-500" onChange={(event) => onChange(event.target.checked)} />
      <span>
        <span className="block text-sm text-slate-200">{label}</span>
        <span className="block text-xs text-slate-500">{description}</span>
      </span>
    </label>
  )
}
