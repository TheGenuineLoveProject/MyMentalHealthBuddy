import { usePrivateHistory } from "./usePrivateHistory";

export function useProgressPersist(key, initialValue = null) {
  const history = usePrivateHistory(`progress:${key}`);
  const document = history.value;
  return {
    value: document?.value ?? initialValue,
    async saveProgress(value, expiryMs = null) {
      // Expiry is presentation metadata, not permission to delete history.
      return history.save({
        value, timestamp: new Date().toISOString(),
        expiry: expiryMs ? Date.now() + expiryMs : null,
      });
    },
    clearProgress: history.remove,
    lastUpdated: document?.timestamp ? new Date(document.timestamp) : null,
    hasProgress: document !== null,
    error: history.error,
    isSaving: history.saving,
  };
}
