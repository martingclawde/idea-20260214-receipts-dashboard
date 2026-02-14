import type Database from 'better-sqlite3';

export type ReceiptInsert = {
  path: string;
  filename: string;
  vendor: string | null;
  date: string | null; // YYYY-MM-DD
  amount: number | null;
  currency: string | null;
  notes: string | null;
  aiCategory: string | null;
};

export type ReceiptRow = ReceiptInsert & {
  id: number;
  createdAt: string;
  updatedAt: string;
};

export function ensureDb(db: Database.Database) {
  db.exec(`
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS receipts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      path TEXT UNIQUE NOT NULL,
      filename TEXT NOT NULL,
      vendor TEXT,
      date TEXT,
      amount REAL,
      currency TEXT,
      notes TEXT,
      aiCategory TEXT,
      createdAt TEXT NOT NULL DEFAULT (datetime('now')),
      updatedAt TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_receipts_date ON receipts(date);
    CREATE INDEX IF NOT EXISTS idx_receipts_vendor ON receipts(vendor);
  `);
}

export function insertOrUpdateReceipt(db: Database.Database, r: ReceiptInsert) {
  const stmt = db.prepare(`
    INSERT INTO receipts (path, filename, vendor, date, amount, currency, notes, aiCategory, createdAt, updatedAt)
    VALUES (@path, @filename, @vendor, @date, @amount, @currency, @notes, @aiCategory, datetime('now'), datetime('now'))
    ON CONFLICT(path) DO UPDATE SET
      filename=excluded.filename,
      vendor=COALESCE(excluded.vendor, receipts.vendor),
      date=COALESCE(excluded.date, receipts.date),
      amount=COALESCE(excluded.amount, receipts.amount),
      currency=COALESCE(excluded.currency, receipts.currency),
      notes=COALESCE(excluded.notes, receipts.notes),
      aiCategory=COALESCE(excluded.aiCategory, receipts.aiCategory),
      updatedAt=datetime('now');
  `);
  stmt.run(r);
}

export function listReceipts(db: Database.Database): ReceiptRow[] {
  return db
    .prepare(`SELECT id, path, filename, vendor, date, amount, currency, notes, aiCategory, createdAt, updatedAt FROM receipts ORDER BY COALESCE(date,'') DESC, updatedAt DESC`)
    .all() as any;
}

export function getStats(db: Database.Database) {
  const monthlyTotals = db
    .prepare(`
      SELECT substr(COALESCE(date, ''), 1, 7) as month, currency, SUM(COALESCE(amount, 0)) as total
      FROM receipts
      WHERE date IS NOT NULL
      GROUP BY month, currency
      ORDER BY month DESC
    `)
    .all() as any[];

  const topVendors = db
    .prepare(`
      SELECT COALESCE(vendor, 'Unknown') as vendor, currency, SUM(COALESCE(amount, 0)) as total
      FROM receipts
      GROUP BY vendor, currency
      ORDER BY total DESC
      LIMIT 10
    `)
    .all() as any[];

  const uncategorizedCount = db
    .prepare(`SELECT COUNT(*) as c FROM receipts WHERE (date IS NULL OR amount IS NULL OR vendor IS NULL)`)
    .get() as any;

  return {
    monthlyTotals: monthlyTotals.map((r) => ({
      month: r.month && r.month.length === 7 ? r.month : 'Unknown',
      total: Number(r.total ?? 0),
      currency: r.currency ?? null,
    })),
    topVendors: topVendors.map((r) => ({ vendor: r.vendor, total: Number(r.total ?? 0), currency: r.currency ?? null })),
    uncategorizedCount: Number(uncategorizedCount.c ?? 0),
  };
}
