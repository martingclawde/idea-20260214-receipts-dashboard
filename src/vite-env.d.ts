/// <reference types="vite/client" />

declare global {
  interface Window {
    api: {
      inboxSelect: () => Promise<string | null>;
      inboxGet: () => Promise<string | null>;
      receiptsList: () => Promise<any[]>;
      receiptsStats: () => Promise<any>;
      receiptsOrganize: (args: { mode: 'move' | 'copy'; baseDir?: string }) => Promise<any>;
      aiSetKey: (key: string | null) => Promise<boolean>;
      aiGetKey: () => Promise<string | null>;
      aiClassifyStub: (receiptId: number) => Promise<any>;
      onReceiptsUpdated: (cb: () => void) => () => void;
    };
  }
}

export {};
