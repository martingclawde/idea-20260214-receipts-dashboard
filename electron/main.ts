import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import path from 'node:path';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import chokidar, { FSWatcher } from 'chokidar';
import Database from 'better-sqlite3';
import { extractMetadataBestEffort } from './metadata/extract';
import { ensureDb, insertOrUpdateReceipt, listReceipts, getStats } from './store/db';
import { organizeByMonth } from './store/organize';

let mainWindow: BrowserWindow | null = null;
let watcher: FSWatcher | null = null;
let inboxPath: string | null = null;

function isDev() {
  return !app.isPackaged;
}

function getPreloadPath() {
  return path.join(app.getAppPath(), 'electron', 'preload.js');
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: getPreloadPath(),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  if (isDev()) {
    mainWindow.loadURL('http://localhost:5173');
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  } else {
    const indexHtml = path.join(app.getAppPath(), 'dist', 'index.html');
    mainWindow.loadFile(indexHtml);
  }
}

function getDbPath() {
  return path.join(app.getPath('userData'), 'receipts.db');
}

function openDb() {
  const db = new Database(getDbPath());
  ensureDb(db);
  return db;
}

async function setInbox(db: Database.Database, newPath: string | null) {
  inboxPath = newPath;

  if (watcher) {
    await watcher.close();
    watcher = null;
  }

  if (!newPath) return;

  watcher = chokidar.watch(newPath, {
    ignoreInitial: false,
    depth: 0,
    awaitWriteFinish: {
      stabilityThreshold: 500,
      pollInterval: 100,
    },
  });

  const isSupported = (p: string) => {
    const ext = path.extname(p).toLowerCase();
    return ['.pdf', '.png', '.jpg', '.jpeg'].includes(ext);
  };

  const upsert = async (filePath: string) => {
    if (!isSupported(filePath)) return;

    try {
      const meta = await extractMetadataBestEffort(filePath);
      insertOrUpdateReceipt(db, {
        path: filePath,
        filename: path.basename(filePath),
        vendor: meta.vendor,
        date: meta.date,
        amount: meta.amount,
        currency: meta.currency,
        notes: meta.notes,
        aiCategory: null,
      });

      mainWindow?.webContents.send('receipts:updated');
    } catch (e: any) {
      console.warn('Failed to process file', filePath, e?.message ?? e);
    }
  };

  watcher.on('add', upsert);
  watcher.on('change', upsert);
}

app.whenReady().then(() => {
  const db = openDb();
  createWindow();

  ipcMain.handle('inbox:select', async () => {
    const result = await dialog.showOpenDialog({
      properties: ['openDirectory'],
      title: 'Select your receipts Inbox folder',
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    const p = result.filePaths[0];
    await setInbox(db, p);
    return p;
  });

  ipcMain.handle('inbox:get', async () => inboxPath);

  ipcMain.handle('receipts:list', async () => {
    return listReceipts(db);
  });

  ipcMain.handle('receipts:stats', async () => {
    return getStats(db);
  });

  ipcMain.handle('receipts:organize', async (_evt, args: { mode: 'move' | 'copy'; baseDir?: string }) => {
    if (!inboxPath) throw new Error('Inbox not set');
    const mode = args?.mode ?? 'move';
    const baseDir = args?.baseDir ?? path.join(inboxPath, 'Organized');

    await fs.mkdir(baseDir, { recursive: true });
    const rows = listReceipts(db);
    const result = await organizeByMonth(rows, { mode, baseDir });
    // Update DB paths if moved
    if (mode === 'move') {
      for (const m of result.moved) {
        insertOrUpdateReceipt(db, { ...m.row, path: m.newPath, filename: path.basename(m.newPath) });
      }
    }
    mainWindow?.webContents.send('receipts:updated');
    return result;
  });

  ipcMain.handle('ai:setKey', async (_evt, key: string | null) => {
    const cfgPath = path.join(app.getPath('userData'), 'config.json');
    await fs.writeFile(cfgPath, JSON.stringify({ openaiApiKey: key ?? null }, null, 2), 'utf-8');
    return true;
  });

  ipcMain.handle('ai:getKey', async () => {
    const cfgPath = path.join(app.getPath('userData'), 'config.json');
    if (!existsSync(cfgPath)) return null;
    const raw = await fs.readFile(cfgPath, 'utf-8');
    try {
      return JSON.parse(raw).openaiApiKey ?? null;
    } catch {
      return null;
    }
  });

  ipcMain.handle('ai:classifyStub', async (_evt, receiptId: number) => {
    // Stub: no external calls. Returns null category.
    return { receiptId, category: null, message: 'AI classify is not implemented in MVP (stub only).' };
  });

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', async () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
