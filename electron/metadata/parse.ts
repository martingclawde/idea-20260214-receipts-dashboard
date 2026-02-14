export type ExtractedMeta = {
  vendor: string | null;
  date: string | null; // YYYY-MM-DD
  amount: number | null;
  currency: string | null;
  notes: string | null;
};

const CURRENCY_SIGNS: Record<string, string> = {
  '€': 'EUR',
  '$': 'USD',
  '£': 'GBP',
  '¥': 'JPY',
  '₪': 'ILS',
  '₹': 'INR',
};

function normalizeWhitespace(s: string) {
  return s.replace(/\s+/g, ' ').trim();
}

export function guessCurrency(text: string): string | null {
  for (const [sign, code] of Object.entries(CURRENCY_SIGNS)) {
    if (text.includes(sign)) return code;
  }
  const m = text.match(/\b(USD|EUR|GBP|CHF|SEK|NOK|DKK|CAD|AUD|NZD|JPY)\b/i);
  return m ? m[1].toUpperCase() : null;
}

export function guessDate(text: string): string | null {
  // Try YYYY-MM-DD
  let m = text.match(/\b(20\d{2})[-\/\.](0?\d|1[0-2])[-\/\.](0?\d|[12]\d|3[01])\b/);
  if (m) {
    const y = m[1];
    const mo = String(m[2]).padStart(2, '0');
    const d = String(m[3]).padStart(2, '0');
    return `${y}-${mo}-${d}`;
  }
  // Try DD-MM-YYYY
  m = text.match(/\b(0?\d|[12]\d|3[01])[-\/\.](0?\d|1[0-2])[-\/\.](20\d{2})\b/);
  if (m) {
    const d = String(m[1]).padStart(2, '0');
    const mo = String(m[2]).padStart(2, '0');
    const y = m[3];
    return `${y}-${mo}-${d}`;
  }
  // Try YYYYMMDD
  m = text.match(/\b(20\d{2})(0\d|1[0-2])(0\d|[12]\d|3[01])\b/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;

  return null;
}

export function guessAmount(text: string): number | null {
  // Look for patterns like 12.34, 12,34, 1,234.56
  // Prefer totals: TOTAL, AMOUNT DUE, GRAND TOTAL
  const prioritized = [
    /(total|amount due|grand total)\s*[:\-]?\s*([€$£]?\s*\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{2}))/i,
    /\b([€$£]?\s*\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{2}))\b/,
  ];

  for (const re of prioritized) {
    const m = text.match(re);
    if (m) {
      const raw = m[m.length - 1].replace(/\s/g, '').replace(/[€$£]/g, '');
      // If both comma and dot exist, assume comma thousands, dot decimals
      let normalized = raw;
      const hasComma = normalized.includes(',');
      const hasDot = normalized.includes('.');
      if (hasComma && hasDot) {
        normalized = normalized.replace(/,/g, '');
      } else if (hasComma && !hasDot) {
        // treat comma as decimal separator
        normalized = normalized.replace(',', '.');
      }
      const val = Number.parseFloat(normalized);
      return Number.isFinite(val) ? val : null;
    }
  }

  return null;
}

export function guessVendor(text: string): string | null {
  const t = normalizeWhitespace(text);
  // Very naive: first line-ish token before date/amount keywords
  const lines = text.split(/\r?\n/).map((l) => normalizeWhitespace(l)).filter(Boolean);
  const candidates = lines.slice(0, 5).filter((l) => l.length >= 3 && l.length <= 40);
  for (const c of candidates) {
    if (/invoice|receipt|total|tax|vat/i.test(c)) continue;
    if (/\d{2,}/.test(c)) continue;
    return c;
  }
  // fallback: look for "From: Vendor"
  const m = t.match(/\b(from|vendor)\s*[:\-]\s*([A-Za-z0-9 &.'-]{3,40})/i);
  return m ? m[2].trim() : null;
}

export function extractMetaFromText(text: string): ExtractedMeta {
  const currency = guessCurrency(text);
  const date = guessDate(text);
  const amount = guessAmount(text);
  const vendor = guessVendor(text);
  const notes = null;
  return { vendor, date, amount, currency, notes };
}

export function extractMetaFromFilename(filename: string): ExtractedMeta {
  const base = filename.replace(/\.[^.]+$/, '');
  // Try with original separators first (helps for YYYY-MM-DD)
  const date = guessDate(base.replace(/_/g, ' '));
  const text = base.replace(/[_]+/g, ' '); // keep '-' (often part of ISO date)
  const currency = guessCurrency(text);
  const amount = guessAmount(text);
  let vendor: string | null = null;
  // heuristic: vendor is first non-date chunk (very naive)
  const cleaned = text.replace(/\b20\d{2}-\d{2}-\d{2}\b/g, '').trim();
  const parts = cleaned.split(/[\s-]+/).filter(Boolean);
  vendor = parts.slice(0, 4).join(' ').trim();
  if (vendor.length < 2) vendor = null;
  return { vendor, date, amount, currency, notes: 'extracted from filename' };
}
