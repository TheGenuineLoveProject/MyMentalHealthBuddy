import { useEffect, useState } from "react";
import { isSaved, toggleSave } from "../../content/saves/savesStore";
import { usePrivateHistory } from "../../hooks/usePrivateHistory";

export function SaveButton({ routeKey }) {
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const history = usePrivateHistory("content:saves:v1", []);

  useEffect(() => {
    try {
      setSaved(isSaved(routeKey));
    } catch {
      setSaved(false);
    }
  }, [routeKey, history.value]);

  return (
    <><button
      disabled={saving}
      onClick={async () => {
        setSaving(true); setError("");
        try { await toggleSave(routeKey); setSaved(isSaved(routeKey)); }
        catch (err) { setError(err.message); }
        finally { setSaving(false); }
      }}
      className="rounded-xl border border-sage-200 dark:border-white/10 bg-sage-100 dark:bg-white/10 px-3 py-2 text-sm hover:bg-sage-200 dark:hover:bg-white/15 transition min-h-[44px]"
      data-testid="button-save"
      aria-label={saved ? "Remove from saved" : "Save this page"}
    >
      {saved ? "Saved ★" : "Save"}
    </button>{error && <span role="alert">{error}</span>}</>
  );
}

export default SaveButton;
