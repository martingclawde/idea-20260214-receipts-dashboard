import path from 'node:path';
import fs from 'node:fs/promises';

export type ReceiptRow = {
  id: number;
  path: string;
  filename: string;
  date: string | null;
};

function monthFromDate(date: string | null): string | null {
  if (!date) return null;
  const m = date.slice(0, 7);
  return /^\d{4}-\d{2}$/.test(m) ? m : null;
}

async function safeMove(src: string, dest: string) {
  await fs.mkdir(path.dirname(dest), { recursive: true });
  await fs.rename(src, dest);
}

async function safeCopy(src: string, dest: string) {
  await fs.mkdir(path.dirname(dest), { recursive: true });
  await fs.copyFile(src, dest);
}

export async function organizeByMonth(rows: ReceiptRow[], opts: { mode: 'move' | 'copy'; baseDir: string }) {
  const moved: Array<{ row: ReceiptRow; newPath: string }> = [];
  const skipped: Array<{ row: ReceiptRow; reason: string }> = [];

  for (const row of rows) {
    const month = monthFromDate(row.date);
    if (!month) {
      skipped.push({ row, reason: 'missing date' });
      continue;
    }

    const dest = path.join(opts.baseDir, month, path.basename(row.path));
    if (dest === row.path) {
      skipped.push({ row, reason: 'already organized' });
      continue;
    }

    try {
      if (opts.mode === 'move') await safeMove(row.path, dest);
      else await safeCopy(row.path, dest);
      moved.push({ row, newPath: dest });
    } catch (e: any) {
      skipped.push({ row, reason: e?.message ?? 'error' });
    }
  }

  return { movedCount: moved.length, skippedCount: skipped.length, moved, skipped };
}
