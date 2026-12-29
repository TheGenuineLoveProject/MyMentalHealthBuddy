export function draftKey(owner: string, kind: string): string;
export function readOwnerDraft(storage: Pick<Storage, "getItem"> & Partial<Pick<Storage, "length" | "key">>, owner: string, kind: string, ownOnly?: boolean): {owner: string; kind: string; value: unknown; revision: number} | null;
export function listOwnerDrafts(storage: Storage, owner: string): Array<{key: string; kind: string; value?: unknown; revision?: number; unreadable?: boolean; raw?: string}>;
export function writeOwnerDraft(storage: Pick<Storage, "setItem">, owner: string, kind: string, value: unknown, revision: number): void;
