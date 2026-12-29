import type { PrivateHistoryItem, PendingOperation } from "../lib/privateHistoryClient";
export function usePrivateHistory<T = any>(kind: string, initialValue?: T): {
  value: T; saving: boolean; error: Error | null;
  pending: PendingOperation | null;
  save(payload: T, expectedRevision?: number): Promise<PrivateHistoryItem>;
  remove(): Promise<PrivateHistoryItem>;
  reload(): Promise<PrivateHistoryItem | null>;
};
export function useUnsavedPrivateWarning(dirty: boolean): void;
