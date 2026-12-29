import type { Dispatch, SetStateAction } from "react";
export function useToolDraftState<T>(key: string, initial: T | (() => T)): [T, Dispatch<SetStateAction<T>>];
