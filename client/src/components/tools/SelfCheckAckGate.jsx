import { useState } from "react";

export const SELF_CHECK_NOTICE =
  "Educational self-check, not a diagnosis or medical advice. Results can't tell you if you have a condition.";

export default function SelfCheckAckGate({ onStart, testidPrefix }) {
  const [acknowledged, setAcknowledged] = useState(false);

  return (
    <div className="rounded-3xl v28-card p-6" data-testid={`${testidPrefix}-ack-gate`}>
      <p className="text-slate-800 dark:text-slate-100" data-testid={`${testidPrefix}-ack-notice`}>
        {SELF_CHECK_NOTICE}
      </p>
      <label className="mt-4 flex items-start gap-2 text-sm text-slate-800 dark:text-slate-100">
        <input
          type="checkbox"
          checked={acknowledged}
          onChange={(event) => setAcknowledged(event.target.checked)}
          className="mt-1"
          data-testid={`${testidPrefix}-ack-checkbox`}
        />
        <span>I understand.</span>
      </label>
      <button
        type="button"
        disabled={!acknowledged}
        onClick={onStart}
        className="mt-4 rounded-xl px-5 py-2 text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 disabled:bg-slate-400 disabled:cursor-not-allowed"
        data-testid={`${testidPrefix}-start`}
      >
        Start
      </button>
    </div>
  );
}
