import { contextBridge, ipcRenderer } from 'electron';

export type ReceiptRow = {
  id: number;
  path: string;
  filename: string;
  vendor: string | null;
  date: string | null; // ISO YYYY-MM-DD
  amount: number | null;
  currency: string | null;
  notes: string | null;
  aiCategory: string | null;
  createdAt: string;
  updatedAt: string;
};

export type Stats = {
  monthlyTotals: Array<{ month: string; total: number; currency: string | null }>; // month=YYYY-MM
  topVendors: Array<{ vendor: string; total: number; currency: string | null }>;
  uncategorizedCount: number;
};

contextBridge.exposeInMainWorld('api', {
  inboxSelect: () => ipcRenderer.invoke('inbox:select') as Promise<string | null>,
  inboxGet: () => ipcRenderer.invoke('inbox:get') as Promise<string | null>,
  receiptsList: () => ipcRenderer.invoke('receipts:list') as Promise<ReceiptRow[]>,
  receiptsStats: () => ipcRenderer.invoke('receipts:stats') as Promise<Stats>,
  receiptsOrganize: (args: { mode: 'move' | 'copy'; baseDir?: string }) =>
    ipcRenderer.invoke('receipts:organize', args) as Promise<any>,
  aiSetKey: (key: string | null) => ipcRenderer.invoke('ai:setKey', key) as Promise<boolean>,
  aiGetKey: () => ipcRenderer.invoke('ai:getKey') as Promise<string | null>,
  aiClassifyStub: (receiptId: number) => ipcRenderer.invoke('ai:classifyStub', receiptId) as Promise<any>,
  onReceiptsUpdated: (cb: () => void) => {
    const handler = () => cb();
    ipcRenderer.on('receipts:updated', handler);
    return () => ipcRenderer.removeListener('receipts:updated', handler);
  },
});

export {}; // ensure this file is treated as a module
