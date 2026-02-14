import { useEffect, useMemo, useState } from 'react';
import './App.css';

type Receipt = {
  id: number;
  path: string;
  filename: string;
  vendor: string | null;
  date: string | null;
  amount: number | null;
  currency: string | null;
  notes: string | null;
  aiCategory: string | null;
  createdAt: string;
  updatedAt: string;
};

type Stats = {
  monthlyTotals: Array<{ month: string; total: number; currency: string | null }>;
  topVendors: Array<{ vendor: string; total: number; currency: string | null }>;
  uncategorizedCount: number;
};

function groupByMonth(receipts: Receipt[]) {
  const map = new Map<string, Receipt[]>();
  for (const r of receipts) {
    const m = r.date?.slice(0, 7);
    const key = m && /^\d{4}-\d{2}$/.test(m) ? m : 'Unknown';
    const arr = map.get(key) ?? [];
    arr.push(r);
    map.set(key, arr);
  }
  // sort keys desc, with Unknown last
  const keys = [...map.keys()].sort((a, b) => {
    if (a === 'Unknown') return 1;
    if (b === 'Unknown') return -1;
    return b.localeCompare(a);
  });
  return keys.map((k) => ({ month: k, receipts: map.get(k)! }));
}

export default function App() {
  const [tab, setTab] = useState<'dashboard' | 'settings'>('dashboard');
  const [inbox, setInbox] = useState<string | null>(null);
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [openaiKey, setOpenaiKey] = useState<string>('');
  const [aiEnabled, setAiEnabled] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [lastOrganizeResult, setLastOrganizeResult] = useState<any>(null);

  async function refresh() {
    const [r, s, p] = await Promise.all([window.api.receiptsList(), window.api.receiptsStats(), window.api.inboxGet()]);
    setReceipts(r as Receipt[]);
    setStats(s as Stats);
    setInbox(p);
  }

  useEffect(() => {
    refresh();
    const off = window.api.onReceiptsUpdated(() => refresh());
    return () => off();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    window.api.aiGetKey().then((k) => setOpenaiKey(k ?? ''));
  }, []);

  const grouped = useMemo(() => groupByMonth(receipts), [receipts]);

  return (
    <div className="app">
      <header className="header">
        <div>
          <h1>Receipts Dashboard (MVP)</h1>
          <div className="sub">
            Inbox: <code>{inbox ?? 'Not set'}</code>
          </div>
        </div>
        <div className="tabs">
          <button className={tab === 'dashboard' ? 'active' : ''} onClick={() => setTab('dashboard')}>
            Dashboard
          </button>
          <button className={tab === 'settings' ? 'active' : ''} onClick={() => setTab('settings')}>
            Settings
          </button>
        </div>
      </header>

      <main className="main">
        {tab === 'dashboard' ? (
          <>
            <section className="card">
              <div className="row">
                <button
                  onClick={async () => {
                    const p = await window.api.inboxSelect();
                    setInbox(p);
                    await refresh();
                  }}
                >
                  Select Inbox Folder
                </button>
                <button
                  disabled={!inbox || !!busy}
                  onClick={async () => {
                    try {
                      setBusy('Organizing…');
                      const res = await window.api.receiptsOrganize({ mode: 'move' });
                      setLastOrganizeResult(res);
                      await refresh();
                    } finally {
                      setBusy(null);
                    }
                  }}
                >
                  Organize (move into Inbox/Organized/YYYY-MM)
                </button>
                <button disabled={!!busy} onClick={() => refresh()}>
                  Refresh
                </button>
              </div>
              {busy && <div className="hint">{busy}</div>}
              {lastOrganizeResult && (
                <div className="hint">
                  Organized: moved {lastOrganizeResult.movedCount}, skipped {lastOrganizeResult.skippedCount}
                </div>
              )}
            </section>

            <section className="grid">
              <div className="card">
                <h2>Monthly totals</h2>
                {stats ? (
                  <table>
                    <thead>
                      <tr>
                        <th>Month</th>
                        <th>Total</th>
                        <th>Currency</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stats.monthlyTotals.map((r) => (
                        <tr key={`${r.month}-${r.currency ?? 'NA'}`}>
                          <td>{r.month}</td>
                          <td>{r.total.toFixed(2)}</td>
                          <td>{r.currency ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div className="hint">Loading…</div>
                )}
              </div>

              <div className="card">
                <h2>Top vendors</h2>
                {stats ? (
                  <table>
                    <thead>
                      <tr>
                        <th>Vendor</th>
                        <th>Total</th>
                        <th>Currency</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stats.topVendors.map((r) => (
                        <tr key={`${r.vendor}-${r.currency ?? 'NA'}`}>
                          <td>{r.vendor}</td>
                          <td>{r.total.toFixed(2)}</td>
                          <td>{r.currency ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div className="hint">Loading…</div>
                )}
              </div>

              <div className="card">
                <h2>Uncategorized / incomplete</h2>
                <div className="big">{stats ? stats.uncategorizedCount : '—'}</div>
                <div className="hint">Count of receipts missing vendor/date/amount (simple heuristic).</div>
              </div>

              <div className="card">
                <h2>Receipts grouped by month</h2>
                <div className="hint">Tip: filename parsing works well if you name files like <code>2026-02-01_Amazon_12.34_USD.pdf</code>.</div>
                {grouped.map((g) => (
                  <details key={g.month} open={g.month !== 'Unknown'}>
                    <summary>
                      <strong>{g.month}</strong> — {g.receipts.length} receipts
                    </summary>
                    <table>
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Vendor</th>
                          <th>Amount</th>
                          <th>Currency</th>
                          <th>File</th>
                        </tr>
                      </thead>
                      <tbody>
                        {g.receipts.map((r) => (
                          <tr key={r.id}>
                            <td>{r.date ?? '—'}</td>
                            <td>{r.vendor ?? '—'}</td>
                            <td>{r.amount == null ? '—' : r.amount.toFixed(2)}</td>
                            <td>{r.currency ?? '—'}</td>
                            <td className="mono">{r.filename}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </details>
                ))}
              </div>
            </section>
          </>
        ) : (
          <>
            <section className="card">
              <h2>OCR / extraction</h2>
              <p>
                This MVP uses best-effort extraction:
                <ul>
                  <li>Filename parsing fallback (always).</li>
                  <li>
                    If installed: <code>tesseract</code> for images and <code>pdftotext</code> for PDFs.
                  </li>
                </ul>
              </p>
              <p className="hint">
                macOS install:
                <code className="block">brew install tesseract poppler</code>
              </p>
            </section>

            <section className="card">
              <h2>AI classify (stub)</h2>
              <label className="row">
                <input type="checkbox" checked={aiEnabled} onChange={(e) => setAiEnabled(e.target.checked)} /> Enable AI classify hook
              </label>
              <div className="hint">The MVP does not call OpenAI; this is just a stub + config UI.</div>
              <div className="row">
                <input
                  style={{ minWidth: 420 }}
                  type="password"
                  placeholder="OpenAI API key (optional)"
                  value={openaiKey}
                  onChange={(e) => setOpenaiKey(e.target.value)}
                />
                <button
                  onClick={async () => {
                    await window.api.aiSetKey(openaiKey.trim() ? openaiKey.trim() : null);
                  }}
                >
                  Save key
                </button>
              </div>

              <div className="row">
                <button
                  disabled={!aiEnabled || receipts.length === 0}
                  onClick={async () => {
                    const r0 = receipts[0];
                    const res = await window.api.aiClassifyStub(r0.id);
                    alert(res.message);
                  }}
                >
                  Run classify stub on first receipt
                </button>
              </div>
            </section>
          </>
        )}
      </main>

      <footer className="footer">
        <span>Local-only MVP. DB stored in Electron userData (SQLite).</span>
      </footer>
    </div>
  );
}
