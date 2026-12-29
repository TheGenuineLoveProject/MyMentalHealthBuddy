import { useRef, useState as useTransientState, type Dispatch, type SetStateAction } from "react";
import { useToolDraftState } from "./useToolDraftState";

// The explicit field-name manifest keeps keys stable when a form is reordered.
// Every call still executes one hook in the original unconditional call order.
export function usePrivateFormState(scope: string, fields: (string | null)[]) {
  const index = useRef(0);
  index.current = 0;
  return function useState<T>(initial: T | (() => T)): [T, Dispatch<SetStateAction<T>>] {
    const field = fields[index.current++];
    return field === null
      ? useTransientState(initial)
      : useToolDraftState(`${scope}/${field}`, initial);
  };
}
