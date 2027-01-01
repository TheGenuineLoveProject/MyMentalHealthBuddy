export type PrivateHistoryItem = {
  id: string; user_id: string; tool_kind: string; payload: any;
  revision: number; deleted_at: string | null; updated_at: string;
};
export type PendingOperation = {
  method: string;
  body: { operationId: string; expectedRevision: number; payload?: any };
  conflict?: any;
};
export type PrivateHistoryClient = {
  owner: string; ready: boolean; error: Error | null;
  items: PrivateHistoryItem[]; pending: [string, PendingOperation][];
  unreadablePending: { key: string; raw: string | null }[];
  subscribe(listener: () => void): () => void; snapshot(): number;
  draftWarnings: [string, string][];
  draftActions: [string, {confirm(): Promise<void>; reopen(skipConfirm?: boolean): Promise<void>; replace?(value: unknown): void; current?(): unknown}][];
  draftWarning(kind: string, message: string | null): void;
  registerDraft(kind: string, actions: {confirm(): Promise<void>; reopen(skipConfirm?: boolean): Promise<void>; replace?(value: unknown): void; current?(): unknown}): () => void;
  peek(kind: string): any; revision(kind: string): number;
  initialize(): Promise<void>; refresh(): Promise<void>;
  read(kind: string): Promise<PrivateHistoryItem | null>;
  write(kind: string, payload: any, method?: string, expectedRevision?: number, options?: { background?: boolean }): Promise<PrivateHistoryItem>;
  remove(kind: string): Promise<PrivateHistoryItem>;
  retry(kind: string, operationId?: string): Promise<PrivateHistoryItem>;
  discardPending(kind: string, operationId?: string): void; dispose(): void;
  assertActive(): void;
  announce(kind: string): void;
  ownedRequest(method: string, kind: string, id?: string | null, body?: any, offset?: number): Promise<any>;
};
export class PrivateHistoryError extends Error { code: string; item: any; constructor(message: string, code: string, item?: any); }
export function privateHistoryRuntime(): PrivateHistoryClient;
export function workingPrivateHistoryRuntime(): PrivateHistoryClient;
export function setPrivateHistoryRuntime(client: PrivateHistoryClient | null): void;
export function createPrivateHistoryClient(options: {
  owner: string; generation: number; currentGeneration(): number;
  request(method: string, url: string, body?: any): Promise<any>;
  storage: {
    getItem(key: string): string | null; setItem(key: string, value: string): void;
    removeItem(key: string): void; listKeys(prefix: string): string[];
  };
  notify?(message: { owner: string; kind: string }): void;
}): PrivateHistoryClient;
