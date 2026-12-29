import { usePrivateFormState } from "@/hooks/usePrivateFormState";
import { useState } from "react";
import { usePrivateHistory, useUnsavedPrivateWarning } from "../../hooks/usePrivateHistory";
import { isCurrentToolFields } from "../../lib/fieldSnapshot";

interface Props {
  onSave?: (text: string) => void;
}

export default function SilenceMode({ onSave }: Props) {
  const useState = usePrivateFormState("SilenceMode", ["text",null,null]);
  const [text, setText] = useState("");
  const [saved, setSaved] = useState(false);
  const account = usePrivateHistory<any[]>("silence:entries", []);
  const [error, setError] = useState("");
  useUnsavedPrivateWarning(Boolean(text) && !saved);

  async function handleSave() {
    if (!text.trim()) return;

    const submittedText = text;
    const existing = account.value;
    const entry = {
      id: crypto.randomUUID(),
      text: submittedText,
      createdAt: new Date().toISOString(),
    };
    try { await account.save([entry, ...existing]); setError(""); }
    catch (err) { setError((err as Error).message); return; }

    if (!isCurrentToolFields("SilenceMode", { text: submittedText })) return;
    setSaved(true);
    onSave?.(submittedText);
    setTimeout(() => {
      if (!isCurrentToolFields("SilenceMode", { text: submittedText })) {
        setSaved(false);
        return;
      }
      setText("");
      setSaved(false);
    }, 2000);
  }

  return (
    <div className="min-h-[400px] flex flex-col">
      {error && <p role="alert">{error}</p>}
      <div className="text-center mb-6">
        <h2 className="text-xl font-semibold">Silence Mode</h2>
        <p className="text-sm text-muted-foreground mt-1">
          No AI. No output. Just you and your thoughts.
        </p>
      </div>

      <textarea
        value={text}
        onChange={(e) => { setText(e.target.value); setSaved(false); }}
        placeholder="Write freely. Nothing will be analyzed or reflected back. This is just for you."
        className="flex-1 w-full rounded-xl border p-4 text-lg leading-relaxed resize-none focus:outline-none focus:ring-2 focus:ring-primary/20 bg-transparent"
        data-testid="textarea-silence-mode"
      />

      <div className="flex items-center justify-between mt-4">
        <span className="text-sm text-muted-foreground">
          {text.length} characters
        </span>

        <div className="flex gap-2">
          <button
            onClick={() => setText("")}
            disabled={!text.trim()}
            className="rounded-lg border px-4 py-2 text-sm disabled:opacity-50"
          >
            Clear
          </button>
          <button
            onClick={handleSave}
            disabled={!text.trim()}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
            data-testid="button-save-silence"
          >
            {saved ? "Saved" : "Save Privately"}
          </button>
        </div>
      </div>

      <p className="text-xs text-muted-foreground text-center mt-4">
        Confirmed saves are stored in your signed-in account. Unconfirmed text remains an owner-bound working draft on this device.
      </p>
    </div>
  );
}
