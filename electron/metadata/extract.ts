import path from 'node:path';
import { spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { access } from 'node:fs/promises';
import { extractMetaFromFilename, extractMetaFromText, type ExtractedMeta } from './parse';

async function commandExists(cmd: string): Promise<boolean> {
  // simple PATH lookup by spawning `which`
  return new Promise((resolve) => {
    const p = spawn('which', [cmd]);
    p.on('close', (code) => resolve(code === 0));
    p.on('error', () => resolve(false));
  });
}

async function run(cmd: string, args: string[], timeoutMs = 20000): Promise<{ stdout: string; stderr: string; code: number | null }> {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      p.kill('SIGKILL');
      resolve({ stdout, stderr: stderr + '\n(timeout)', code: null });
    }, timeoutMs);

    p.stdout.on('data', (d) => (stdout += d.toString('utf-8')));
    p.stderr.on('data', (d) => (stderr += d.toString('utf-8')));
    p.on('error', (e) => {
      clearTimeout(timer);
      reject(e);
    });
    p.on('close', (code) => {
      clearTimeout(timer);
      resolve({ stdout, stderr, code });
    });
  });
}

async function tryOcrTesseract(filePath: string): Promise<string | null> {
  const ok = await commandExists('tesseract');
  if (!ok) return null;
  const { stdout, code } = await run('tesseract', [filePath, 'stdout', '-l', 'eng'], 25000);
  if (code !== 0) return null;
  return stdout;
}

async function tryPdfToText(filePath: string): Promise<string | null> {
  const ok = await commandExists('pdftotext');
  if (!ok) return null;
  const { stdout, code } = await run('pdftotext', ['-layout', filePath, '-'], 25000);
  if (code !== 0) return null;
  return stdout;
}

export async function extractMetadataBestEffort(filePath: string): Promise<ExtractedMeta> {
  const ext = path.extname(filePath).toLowerCase();

  // Always do filename parse first (cheap)
  const fromName = extractMetaFromFilename(path.basename(filePath));

  let text: string | null = null;
  if (['.png', '.jpg', '.jpeg'].includes(ext)) {
    text = await tryOcrTesseract(filePath);
  } else if (ext === '.pdf') {
    text = await tryPdfToText(filePath);
  }

  if (text && text.trim().length > 0) {
    const fromText = extractMetaFromText(text);
    // merge: prefer text values if present
    return {
      vendor: fromText.vendor ?? fromName.vendor,
      date: fromText.date ?? fromName.date,
      amount: fromText.amount ?? fromName.amount,
      currency: fromText.currency ?? fromName.currency,
      notes: fromText.notes ?? fromName.notes ?? null,
    };
  }

  return fromName;
}
