import type { Dispatch, SetStateAction } from "react";
export type AccountDraftState = {
  confirmed: boolean; error?: string; saving: boolean;
  confirm(): Promise<void>; reopen(skipConfirm?: boolean): Promise<void>;
};
export function useAccountDraft<T>(key: string, initial: T | (() => T)): [T, Dispatch<SetStateAction<T>>, AccountDraftState];
