import { describe, expect, it } from 'vitest';
import { extractMetaFromFilename, guessAmount, guessCurrency, guessDate } from './parse';

describe('metadata parsing fallback', () => {
  it('extracts date amount currency from filename', () => {
    const m = extractMetaFromFilename('2026-02-01_Amazon_12.34_USD.pdf');
    expect(m.date).toBe('2026-02-01');
    expect(m.amount).toBeCloseTo(12.34);
    expect(m.currency).toBe('USD');
    expect(m.vendor?.toLowerCase()).toContain('amazon');
  });

  it('parses European decimal comma', () => {
    expect(guessAmount('Total: 19,95 €')).toBeCloseTo(19.95);
    expect(guessCurrency('Total: 19,95 €')).toBe('EUR');
  });

  it('parses dd-mm-yyyy', () => {
    expect(guessDate('Date 14/02/2026')).toBe('2026-02-14');
  });
});
