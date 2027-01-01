import { usePrivateFormState } from "@/hooks/usePrivateFormState";
import { isCurrentToolFields } from "@/lib/fieldSnapshot";
import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "../lib/queryClient.js";
import { Flame, Sparkles, Wand2 } from "lucide-react";
import { usePrivateHistory, useUnsavedPrivateWarning } from "../hooks/usePrivateHistory";

const PROMPTS = [
  "What's on your mind today?",
  "What are you grateful for right now?",
  "What would feel like a gentle next step?",
  "What does your body need right now?",
  "What boundary would protect your peace today?",
  "What small kindness can you offer yourself?",
  "What emotion is asking for your attention?",
  "What would your wisest self say to you right now?",
];

function pickPrompt() {
  const idx = new Date().getDate() % PROMPTS.length;
  return PROMPTS[idx];
}

function todayLabel() {
  return new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

function dateToDay(dateStr) {
  const d = new Date(dateStr);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

const ONE_DAY = 86400000;

function calcStreak(entries) {
  if (!entries.length) return { current: 0, longest: 0, reflectedToday: false };

  const dayTimestamps = [...new Set(entries.map((e) => dateToDay(e.date)))].sort((a, b) => b - a);
  const todayTs = dateToDay(new Date().toISOString());
  const reflectedToday = dayTimestamps[0] === todayTs;

  let current = 0;
  let expectedTs = reflectedToday ? todayTs : todayTs - ONE_DAY;
  for (const ts of dayTimestamps) {
    if (ts === expectedTs) {
      current++;
      expectedTs -= ONE_DAY;
    } else if (ts < expectedTs) {
      break;
    }
  }

  let longest = 1;
  let run = 1;
  for (let i = 1; i < dayTimestamps.length; i++) {
    if (dayTimestamps[i - 1] - dayTimestamps[i] === ONE_DAY) {
      run++;
    } else {
      longest = Math.max(longest, run);
      run = 1;
    }
  }
  longest = Math.max(longest, run, current);

  return { current, longest, reflectedToday };
}

const XP_BASE = 25;
const XP_STREAK_BONUS = 5;

function calcXpEarned(streakDays, wordCount) {
  const streakBonus = Math.min(streakDays, 10) * XP_STREAK_BONUS;
  const lengthBonus = Math.min(Math.floor(wordCount / 20) * 3, 30);
  return XP_BASE + streakBonus + lengthBonus;
}

function getFlameColor(streak) {
  if (streak >= 30) return "from-amber-400 via-orange-500 to-red-600";
  if (streak >= 14) return "from-orange-400 to-red-500";
  if (streak >= 7) return "from-yellow-400 to-orange-500";
  if (streak >= 3) return "from-amber-300 to-yellow-500";
  return "from-gray-300 to-gray-400";
}

function getStreakMessage(streak, reflectedToday) {
  if (reflectedToday && streak >= 30) return "A beautiful practice of presence.";
  if (reflectedToday && streak >= 14) return "Consistent and gentle — well done.";
  if (reflectedToday && streak >= 7) return "A week of quiet showing up.";
  if (reflectedToday && streak >= 3) return "You keep returning. That matters.";
  if (reflectedToday && streak >= 1) return "You showed up today.";
  if (streak >= 1) return "Your space is here when you're ready.";
  return "No pressure. Begin whenever feels right.";
}

export default function Reflection() {
  const useState = usePrivateFormState("Reflection", ["text",null,"addToJournal",null,null,null,"saveId",null,"aiPrompt",null,null]);
  const draft = usePrivateHistory("draft:reflection");
  const restored = draft.pending?.body?.payload || draft.value;
  const [text, setText] = useState(restored && !restored.completed ? restored.text || "" : "");
  const [saved, setSaved] = useState(false);
  const [addToJournal, setAddToJournal] = useState(restored?.addToJournal || false);
  const [journalStatus, setJournalStatus] = useState(null);
  const [xpAwarded, setXpAwarded] = useState(null);
  const [totalXp, setTotalXp] = useState(0);
  const [saveId, setSaveId] = useState(() => restored && !restored.completed ? restored.saveId || crypto.randomUUID() : crypto.randomUUID());
  const [saveError, setSaveError] = useState("");
  const [aiPrompt, setAiPrompt] = useState(null);
  const [aiPromptLoading, setAiPromptLoading] = useState(false);
  const [aiPromptLimitMessage, setAiPromptLimitMessage] = useState("");
  const steps = useRef(restored?.completed ? {} : restored?.steps || {});
  const workflow = useRef(restored?.completed ? null : restored?.workflow || null);
  const draftSaveRef = useRef(draft.save);
  draftSaveRef.current = draft.save;
  const submitting = useRef(false);
  useUnsavedPrivateWarning(Boolean(text));
  useEffect(() => {
    if (!text || submitting.current) return;
    const timer = setTimeout(() => {
      if (submitting.current) return;
      draftSaveRef.current({ text, saveId, addToJournal, steps: steps.current, workflow: workflow.current, completed: false })
        .catch(err => setSaveError(`Draft not confirmed: ${err.message}`));
    }, 900);
    return () => clearTimeout(timer);
  }, [text, saveId, addToJournal]);
  const textareaRef = useRef(null);

  const { data: backendData, isLoading: entriesLoading } = useQuery({
    queryKey: ["/api/reflection/entries"],
    queryFn: async () => {
      const res = await apiRequest("GET", "/api/reflection/entries?limit=50");
      return res;
    },
    retry: false,
    staleTime: 30000,
  });

  const backendAvailable = backendData?.ok === true;
  const allEntries = useMemo(() => {
    if (backendAvailable && backendData.entries) {
      return backendData.entries;
    }
    return [];
  }, [backendAvailable, backendData]);

  const streak = useMemo(() => calcStreak(allEntries), [allEntries]);

  useEffect(() => {
    // Legacy unowned drafts are preserved in storage but never auto-disclosed.
    if (textareaRef.current) textareaRef.current.focus();
  }, []);


  const saveMutation = useMutation({
    mutationFn: async (reflectionText) => {
      const result = await apiRequest("POST", "/api/reflection/entries", { id: saveId, text: reflectionText });
      if (result?.ok !== true || result?.entry?.id !== saveId || result.entry.text !== reflectionText) {
        throw new Error("The account save was not confirmed.");
      }
      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/reflection/entries"] });
    },
  });

  async function handleSave() {
    if (!text.trim() || saveMutation.isPending) return;
    setSaved(false);
    setSaveError("");
    submitting.current = true;
    const snapshot = () => ({ text, saveId, addToJournal, steps: { ...steps.current }, workflow: workflow.current, completed: false });
    try {
      if (workflow.current && (workflow.current.text !== text || workflow.current.addToJournal !== addToJournal)) {
        throw new Error("This retry belongs to the original reflection text and journal-copy choice. Restore that text from account draft history and complete it before submitting a different reflection.");
      }
      workflow.current ||= { text, saveId, addToJournal, journalTitle: `Reflection \u2014 ${todayLabel()}` };
      await draft.save(snapshot());
      if (!steps.current.reflection) {
        await saveMutation.mutateAsync(text);
        steps.current.reflection = true;
        await draft.save(snapshot());
      }
      if (addToJournal && !steps.current.journal) {
        if (!(await syncToJournal(text))) {
          setSaveError("Reflection saved, but the journal copy was not confirmed. Your text is retained; retry safely.");
          return;
        }
        steps.current.journal = true;
        await draft.save(snapshot());
      }
      await draft.save({ ...snapshot(), completed: true });
      const currentSubmission = isCurrentToolFields("Reflection", { text, addToJournal, saveId });
      steps.current = {};
      workflow.current = null;
      setSaveId(crypto.randomUUID());
      if (!currentSubmission) {
        setSaved(false);
        return;
      }
      setSaved(true);
      setText("");
    } catch (err) {
      setSaved(false);
      setSaveError(err.message || "Could not confirm an account save. Your editable text is retained here. Check your connection and retry; do not close this page.");
    } finally { submitting.current = false; }
  }

  async function syncToJournal(content) {
    try {
      setJournalStatus("saving");
      const result = await apiRequest("POST", "/api/journal", {
        id: saveId,
        title: workflow.current?.journalTitle || `Reflection \u2014 ${todayLabel()}`,
        content,
        mood: "neutral",
      });
      if (result?.ok !== true || result?.data?.id !== saveId || result.data.content !== content) throw new Error("Journal save unconfirmed");
      queryClient.invalidateQueries({ queryKey: ["/api/journal"] });
      queryClient.invalidateQueries({ queryKey: ["/api/journals"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard"] });
      setJournalStatus("saved");
      setTimeout(() => setJournalStatus(null), 3000);
      return true;
    } catch {
      setJournalStatus("error");
      return false;
    }
  }

  function friendlyAiLimitMessage(err) {
    const raw = String(err?.message || "");
    const body = raw.replace(/^429:\s*/, "").trim();
    try {
      const parsed = JSON.parse(body);
      if (typeof parsed?.message === "string" && parsed.message.trim()) return parsed.message.trim();
      if (typeof parsed?.error === "string" && parsed.error.trim()) return parsed.error.trim();
    } catch {
      // Plain-text 429 bodies from the AI limiter stay as-is.
    }
    return body || "Too many requests, please try again later.";
  }

  async function fetchAiPrompt() {
    setAiPromptLoading(true);
    setAiPromptLimitMessage("");
    try {
      const recentTexts = allEntries.slice(0, 3).map((e) => e.text);
      const res = await apiRequest("POST", "/api/reflection/prompt", {
        recentEntries: recentTexts,
      });
      if (res?.isCrisis || res?.crisis) {
        setAiPrompt(res.reply || res.prompt);
        return;
      }
      if (res?.prompt) {
        setAiPrompt(res.prompt);
      }
    } catch (err) {
      if (err?.status === 429) {
        setAiPrompt(null);
        setAiPromptLimitMessage(friendlyAiLimitMessage(err));
      } else {
        setAiPrompt(pickPrompt());
      }
    } finally {
      setAiPromptLoading(false);
    }
  }

  function useAiPrompt() {
    if (aiPrompt && textareaRef.current) {
      setText(aiPrompt + "\n\n");
      setAiPrompt(null);
      textareaRef.current.focus();
    }
  }

  const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;

  return (
    <div
      className="min-h-screen"
      style={{ background: "linear-gradient(135deg, var(--glp-paper), var(--glp-teal-50))" }}
    >
      <div className="max-w-3xl mx-auto px-6 py-10">
        {saveError && <p role="alert">{saveError}</p>}
        <p role="status">Only confirmed account saves appear in history. Legacy device-only drafts are preserved but hidden because their owner cannot be verified.</p>
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-6">
          <div>
            <h1
              className="text-2xl font-semibold mb-2"
              style={{ color: "var(--glp-sage-deep)" }}
              data-testid="text-reflection-title"
            >
              Daily Reflection
            </h1>
            <p style={{ color: "var(--glp-ink)", opacity: 0.7 }}>
              A quiet moment to check in with yourself. There's no right way to do this — just honesty, at your own pace.
            </p>
          </div>

          <StreakBadge
            current={streak.current}
            longest={streak.longest}
            reflectedToday={streak.reflectedToday}
            totalXp={totalXp}
          />
        </div>

        {aiPrompt && (
          <div
            className="mb-4 p-4 rounded-xl flex items-start gap-3"
            style={{
              background: "linear-gradient(135deg, var(--glp-teal-50), var(--glp-sage-10, rgba(107,142,112,0.1)))",
              border: "1px solid var(--glp-sage-15)",
            }}
            data-testid="section-ai-prompt"
          >
            <Wand2 className="w-5 h-5 mt-0.5 shrink-0" style={{ color: "var(--glp-sage)" }} aria-hidden="true" />
            <div className="flex-1">
              <p className="text-sm font-medium mb-1" style={{ color: "var(--glp-sage-deep)" }}>
                A prompt just for you
              </p>
              <p className="text-sm" style={{ color: "var(--glp-ink)" }}>
                {aiPrompt}
              </p>
              <button
                onClick={useAiPrompt}
                className="mt-2 text-xs font-medium underline-offset-2 hover:underline transition-colors"
                style={{ color: "var(--glp-sage)" }}
                data-testid="button-use-ai-prompt"
              >
                Use this as a starting point
              </button>
            </div>
            <button
              onClick={() => setAiPrompt(null)}
              className="text-xs shrink-0"
              style={{ color: "var(--glp-sage)", opacity: 0.5 }}
              aria-label="Dismiss prompt"
              data-testid="button-dismiss-ai-prompt"
            >
              &times;
            </button>
          </div>
        )}

        <div className="flex items-center gap-2 mb-3">
          <button
            onClick={fetchAiPrompt}
            disabled={aiPromptLoading}
            className="flex items-center gap-1.5 text-sm font-medium px-3 py-1.5 rounded-lg transition-all hover:opacity-80 disabled:opacity-40"
            style={{
              background: "var(--glp-sage-10, rgba(107,142,112,0.1))",
              color: "var(--glp-sage)",
            }}
            data-testid="button-get-ai-prompt"
          >
            <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
            {aiPromptLoading ? "Thinking..." : "Suggest a prompt"}
          </button>
        </div>

        {aiPromptLimitMessage && (
          <p role="alert" className="mb-3 text-sm" style={{ color: "var(--glp-ink)" }} data-testid="text-ai-prompt-limit">
            {aiPromptLimitMessage}
          </p>
        )}

        <textarea
          ref={textareaRef}
          value={text}
          onChange={(e) => { setText(e.target.value); setSaved(false); }}
          className="w-full min-h-[200px] rounded-xl p-4 focus:outline-none focus:ring-2 resize-y"
          style={{
            background: "var(--glp-paper)",
            border: "1px solid var(--glp-sage-20)",
            color: "var(--glp-ink)",
          }}
          placeholder={pickPrompt()}
          aria-label="Write your reflection"
          data-testid="input-reflection"
        />

        <div className="mt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <span
              className="text-sm"
              style={{ color: "var(--glp-sage)", opacity: 0.8 }}
              data-testid="text-word-count"
            >
              {wordCount} {wordCount === 1 ? "word" : "words"}
            </span>

            <label
              className="flex items-center gap-2 text-sm cursor-pointer select-none"
              style={{ color: "var(--glp-sage)" }}
              data-testid="label-add-to-journal"
            >
              <input
                type="checkbox"
                checked={addToJournal}
                onChange={(e) => setAddToJournal(e.target.checked)}
                className="rounded"
                data-testid="checkbox-add-to-journal"
              />
              Also save to journal
            </label>
          </div>

          <div className="flex items-center gap-3">
            {saved && (
              <span
                className="text-sm font-medium"
                style={{ color: "var(--glp-sage)" }}
                role="status"
                data-testid="text-saved-status"
              >
                Saved. You're done whenever you feel ready.
              </span>
            )}
            {journalStatus === "saved" && (
              <span
                className="text-sm font-medium"
                style={{ color: "var(--glp-sage)" }}
                role="status"
                data-testid="text-journal-status"
              >
                Added to journal
              </span>
            )}
            {journalStatus === "error" && (
              <span
                className="text-sm font-medium"
                style={{ color: "var(--glp-blush)" }}
                role="alert"
                data-testid="text-journal-error"
              >
                Could not save to journal — try again later
              </span>
            )}
            <button
              onClick={handleSave}
              disabled={!text.trim() || journalStatus === "saving" || saveMutation.isPending}
              className="rounded-xl px-5 py-2.5 font-medium text-white transition-all disabled:opacity-40 disabled:cursor-not-allowed"
              style={{
                background: text.trim()
                  ? "linear-gradient(135deg, var(--glp-sage), var(--glp-sage-deep))"
                  : "var(--glp-sage-20)",
                boxShadow: text.trim() ? "0 4px 16px var(--glp-sage-30)" : "none",
              }}
              data-testid="button-save-reflection"
            >
              {saveMutation.isPending ? "Saving..." : journalStatus === "saving" ? "Saving..." : "Save Reflection"}
            </button>
          </div>
        </div>

        <RecentReflections entries={allEntries} isLoading={entriesLoading} onSyncToJournal={syncToJournal} />
      </div>
    </div>
  );
}

function StreakBadge({ current, longest, reflectedToday, totalXp }) {
  return (
    <div
      className="flex items-center gap-3 px-4 py-3 rounded-xl shrink-0"
      style={{
        background: "var(--glp-paper)",
        border: "1px solid var(--glp-sage-15)",
        boxShadow: "0 2px 8px rgba(0,0,0,0.04)",
      }}
      data-testid="streak-badge"
    >
      <div
        className={`w-10 h-10 rounded-xl bg-gradient-to-br ${getFlameColor(current)} flex items-center justify-center shadow-md`}
      >
        <Flame className="w-5 h-5 text-white" aria-hidden="true" />
      </div>
      <div>
        <div className="flex items-baseline gap-1.5">
          <span
            className="text-xl font-bold"
            style={{ color: "var(--glp-ink)" }}
            data-testid="text-streak-count"
          >
            {current}
          </span>
          <span className="text-xs" style={{ color: "var(--glp-sage)" }}>
            day{current !== 1 ? "s" : ""}
          </span>
          {longest > current && longest >= 3 && (
            <span className="text-xs ml-1" style={{ color: "var(--glp-sage)", opacity: 0.6 }}>
              (you've done {longest} before)
            </span>
          )}
        </div>
        <p className="text-xs" style={{ color: "var(--glp-sage)", opacity: 0.8 }} data-testid="text-streak-message">
          {getStreakMessage(current, reflectedToday)}
        </p>
      </div>
      {totalXp > 0 && (
        <div
          className="flex items-center gap-1 ml-2 px-2 py-1 rounded-lg"
          style={{ background: "var(--glp-gold-10, rgba(212,165,116,0.1))" }}
          data-testid="text-total-xp"
        >
          <Sparkles className="w-3.5 h-3.5" style={{ color: "var(--glp-gold, #d4a574)" }} aria-hidden="true" />
          <span className="text-xs font-semibold" style={{ color: "var(--glp-gold, #d4a574)" }}>
            {totalXp} XP
          </span>
        </div>
      )}
    </div>
  );
}

function RecentReflections({ entries, isLoading, onSyncToJournal }) {
  const [syncingIdx, setSyncingIdx] = useState(null);
  const [syncedSet, setSyncedSet] = useState(new Set());

  const recent = entries.slice(0, 5);

  async function handleSync(entry, idx) {
    setSyncingIdx(idx);
    try {
      await onSyncToJournal(entry.text);
      setSyncedSet((prev) => new Set([...prev, idx]));
    } finally {
      setSyncingIdx(null);
    }
  }

  if (isLoading) {
    return (
      <section className="mt-10" aria-label="Loading reflections" data-testid="section-recent-reflections-loading">
        <div className="space-y-3 animate-pulse motion-reduce:animate-none">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 rounded-xl" style={{ background: "var(--glp-sage-10)" }} />
          ))}
        </div>
      </section>
    );
  }

  if (recent.length === 0) return null;

  return (
    <section className="mt-10" aria-label="Recent reflections" data-testid="section-recent-reflections">
      <h2 className="text-lg font-semibold mb-4" style={{ color: "var(--glp-ink)" }}>
        Recent Reflections
      </h2>
      <div className="space-y-3">
        {recent.map((entry, idx) => (
          <article
            key={entry.id || idx}
            className="rounded-xl p-4"
            style={{ background: "var(--glp-paper)", border: "1px solid var(--glp-sage-15)" }}
            data-testid={`card-reflection-${idx}`}
          >
            <p className="text-sm mb-2" style={{ color: "var(--glp-ink)" }}>
              {entry.text.length > 200 ? entry.text.slice(0, 200) + "\u2026" : entry.text}
            </p>
            <div className="flex items-center justify-between">
              <time className="text-xs" style={{ color: "var(--glp-sage)", opacity: 0.7 }}>
                {new Date(entry.date).toLocaleDateString("en-US", {
                  weekday: "short",
                  month: "short",
                  day: "numeric",
                })}
              </time>
              {syncedSet.has(idx) ? (
                <span className="text-xs font-medium" style={{ color: "var(--glp-sage)" }} data-testid={`text-synced-${idx}`}>
                  In your journal
                </span>
              ) : (
                <button
                  onClick={() => handleSync(entry, idx)}
                  disabled={syncingIdx === idx}
                  className="text-xs font-medium underline-offset-2 hover:underline transition-colors disabled:opacity-50"
                  style={{ color: "var(--glp-sage)" }}
                  data-testid={`button-sync-journal-${idx}`}
                >
                  {syncingIdx === idx ? "Saving..." : "Save to journal"}
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
