import { workingPrivateHistoryRuntime } from "./privateHistoryClient";
export function isCurrentToolFields(scope: string, snapshot: Record<string, unknown>) {
  try {
    const client = workingPrivateHistoryRuntime();
    return Object.entries(snapshot).every(([field, expected]) => {
      const action = client.draftActions.find(([key]) => key === `${scope}/${field}`)?.[1];
      return JSON.stringify(action?.current?.()) === JSON.stringify(expected);
    });
  } catch { return false; }
}
