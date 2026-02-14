# Receipts Dashboard (MVP)

Local-only Electron app that watches a folder ("Inbox") for PDFs/JPG/PNG receipts/invoices, extracts basic metadata (best-effort), stores it in SQLite, and shows a simple monthly dashboard.

## Features (MVP)

- Select a local **Inbox** folder
- Watches for new/changed files: **PDF / PNG / JPG**
- Best-effort metadata extraction:
  - Always: **filename parsing** fallback
  - Optional (if installed):
    - `tesseract` OCR for images
    - `pdftotext` (Poppler) for PDFs
- Stores metadata in **SQLite** (`receipts.db` in Electron `userData`)
- Dashboard:
  - Monthly totals
  - Receipts grouped by month
  - Top vendors
  - Uncategorized/incomplete count
- **Organize** action: moves receipts into `Inbox/Organized/YYYY-MM/…`
- Optional **AI classify hook (stub)** + config UI for an OpenAI key (no API calls in MVP)

## Dev (macOS)

### Prereqs

- Node.js 20+
- (Optional) OCR/text extraction:

```bash
brew install tesseract poppler
```

### Run

```bash
npm install
npm run dev
```

This starts:
- Vite dev server (renderer)
- esbuild watchers (Electron main + preload)
- Electron app

## Notes on extraction

- If `tesseract` is not installed, image OCR is skipped and the app falls back to parsing the filename.
- If `pdftotext` is not installed, PDF text extraction is skipped and the app falls back to parsing the filename.

### Filename format suggestion

Filename parsing is intentionally simple. A good convention is:

- `2026-02-01_Amazon_12.34_USD.pdf`
- `2026-01-15-uber-19,95-eur.png`

## Tests

```bash
npm test
```

Includes a small unit test for filename/text parsing fallback.

## Organize behavior

The **Organize** button moves files into:

- `Inbox/Organized/YYYY-MM/<original filename>`

Only receipts with a parsed `date` are organized. Others are skipped.

## Project structure

- `electron/` Electron main/preload + SQLite + watcher + extraction
- `src/` React renderer

## Roadmap ideas (post-MVP)

- In-app receipt viewer (PDF/image)
- Better vendor/date/amount extraction (regex improvements + locale support)
- Manual edits + categories
- Packaging via electron-builder
- Implement AI classify behind toggle when a key is present
