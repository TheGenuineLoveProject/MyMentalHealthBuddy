import { privateHistoryRuntime } from "./privateHistoryClient";

// Only the event boundary catches failures. Internal async chains still reject,
// so no caller may continue into a success toast after a failed save.
export function accountAction<T extends (...args: any[]) => any>(action: T) {
  return (...args: Parameters<T>) => {
    try {
      const result = action(...args);
      if (result && typeof result.catch === "function") {
        result.catch((error: Error) => report(error));
      }
    } catch (error) { report(error as Error); }
  };
}
function report(error: Error) {
  try { privateHistoryRuntime().draftWarning("tool:action", error.message); }
  catch { window.alert(error.message || "Account history is unavailable. Keep your working text and retry."); }
}
