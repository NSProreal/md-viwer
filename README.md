# Markdown Studio

Markup Studio V1 is the first release of Markdown Studio, a desktop Markdown editor, viewer, and exporter built with Electron. Write Markdown alongside a live preview, work with multiple files, and export documents or tables to common formats.

## Download and install

The current release is [Markup Studio V1.0.1](https://github.com/NSProreal/md-viwer/releases/tag/v1.0.1).

1. Download `Markdown-Studio-1.0.1-Setup.exe` from the release page.
2. Run the installer on 64-bit Windows and follow the setup prompts.
3. Open **Markdown Studio** from the Start menu or desktop shortcut.

The provided installer targets Windows x64. Other operating systems are not currently packaged by the project's distribution scripts.

## Features

- **Edit and preview:** Switch between editor, split, and preview views; resize the split pane and adjust the preview zoom.
- **Work with documents:** Open multiple `.md` files, drag and drop files, switch between documents, and reopen recent files. Unsaved changes are marked, and the app prompts before discarding them.
- **Navigate and edit:** Use the heading outline, editor syntax highlighting, line numbers, search, undo and redo. The status bar shows word, character, and line counts.
- **Render Markdown:** Preview headings, lists, task lists, tables, links, code blocks, KaTeX math, and Mermaid diagrams.
- **Export:** Create PDF and Word documents, or export Markdown tables to Excel and CSV.
- **Customize:** Choose a light or dark appearance, editor font size, export defaults, auto-save, and session restoration.

## Getting started

1. Launch the app and start typing in the untitled document, or select **Open** to choose existing Markdown files.
2. Use **Editor**, **Split**, or **Preview** to change the workspace view. In split view, drag the divider to resize the panes.
3. Select a heading in **Document outline** to jump to it in the editor.
4. Select **Save** to save changes. For a new document, choose a filename and location. Use **Save As** to save a copy.
5. Select **Export** when you want to create a PDF, Word document, Excel workbook, or CSV file.

The app opens UTF-8 `.md` files up to 25 MB. You can drop up to 50 files at once. The recent-files list and session restoration refer to files on disk; save your work before closing.

### Keyboard shortcuts

| Action | Windows shortcut |
| --- | --- |
| Open files | `Ctrl+O` |
| Save | `Ctrl+S` |
| Save As | `Ctrl+Shift+S` |
| Find in editor | `Ctrl+F` |
| Undo / redo in editor | `Ctrl+Z` / `Ctrl+Shift+Z` |

## Markdown support

The preview supports standard Markdown, including tables and task lists, plus inline and display math through KaTeX. Display math uses `$$` on separate lines:

````markdown
# Project notes

- [x] Draft complete
- [ ] Review

| Item | Status |
| --- | --- |
| Documentation | In progress |

Inline math: $E = mc^2$

$$
\sum_{i=1}^{n} i = \frac{n(n+1)}{2}
$$

```mermaid
flowchart LR
  Write --> Preview --> Export
```
````

Mermaid code blocks are rendered as diagrams in the preview. Raw HTML is disabled in the Markdown parser. Preview rendering and export rendering are different, so check the output when document fidelity matters, especially for diagrams and complex formatting.

## Exporting

Select **Export**, choose a format and either the current document or text selected in the editor, then use **Browse** to choose a destination. The dialog can open the exported file after a successful export.

| Format | Output and options |
| --- | --- |
| PDF (`.pdf`) | Rendered document with a title, optional date and page numbers, A4/Letter/Legal page size, orientation, and margins. |
| Word (`.docx`) | Editable Word document with a configurable font. |
| Excel (`.xlsx`) | Selected Markdown tables, each in a worksheet. |
| CSV (`.csv`) | Selected Markdown tables as UTF-8 CSV files; multiple tables produce separate files. |

For Excel and CSV, select the tables to include in the export dialog. If no tables are found, the export uses a structured list of headings and list items instead. For PDF and Word, supported local images are resolved relative to the saved Markdown file; support and formatting vary by format.

## Settings

Open **Settings** to configure:

| Setting | Default | Description |
| --- | --- | --- |
| Appearance | Dark | Choose dark or light appearance. |
| Editor font size | 14 px | Set the editor font size from 10 to 28 px. |
| Default PDF page size | A4 | Choose A4, Letter, or Legal. |
| Default Word font | Aptos | Set the font used for Word exports. |
| Default export folder | Windows Documents folder | Choose the starting folder for the export save dialog. |
| Auto-save | Off | Save the active document after 1.5 seconds of inactivity, only if it already has a file path. |
| Restore previous session | On | Reopen available files from the previous session. Unsaved document contents are not restored. |

Settings, recent file paths, and session file paths are stored locally in `markdown-studio-state.json` under Electron's application user-data directory.

## Development

### Prerequisites

- Node.js and npm; Node.js 22 is recommended.
- Windows x64 for building the configured Windows installer.

### Run locally

```powershell
git clone https://github.com/NSProreal/md-viwer.git
Set-Location md-viwer
npm ci
npm run dev
```

### Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Electron development app. |
| `npm run build` | Build the Electron main, preload, and renderer bundles. |
| `npm run preview` | Preview the built Electron app. |
| `npm run typecheck` | Run TypeScript checks for the app and tooling configuration. |
| `npm test` | Run the Vitest suite once. |
| `npm run test:watch` | Run Vitest in watch mode. |
| `npm run dist` | Build and package the Windows x64 NSIS installer in `dist`. |
| `npm run dist:dir` | Build an unpacked Windows distribution in `dist`. |

### Project structure

```text
src/
  main/       Electron window, file operations, storage, and exports
  preload/    Renderer-to-main API bridge
  renderer/   React interface, editor, preview, and document state
  shared/     Shared types and Markdown parsing
tests/        Vitest tests
```

The interface uses React, TypeScript, CodeMirror, and Tailwind CSS. Markdown rendering uses markdown-it, KaTeX, and Mermaid; exports use Electron's PDF printing, `docx`, and ExcelJS.

## Privacy and security

Documents are opened and saved on your computer. The app stores settings and recent/session paths locally; exported files are written to destinations you choose. Raw HTML is disabled, preview HTML is sanitized, and the Electron renderer runs with context isolation and sandboxing.

## License

This project is licensed under the [MIT License](LICENSE).
