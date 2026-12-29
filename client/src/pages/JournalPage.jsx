import { usePrivateFormState } from "@/hooks/usePrivateFormState";
import { isCurrentToolFields } from "@/lib/fieldSnapshot";
import { useState, useMemo, useEffect, useRef } from "react";
import { usePrivateHistory, useUnsavedPrivateWarning } from "../hooks/usePrivateHistory";
import JournalSharingOptions from "../components/JournalSharingOptions.jsx";
import { useQuery, useMutation } from "@tanstack/react-query";
import { deriveGovernance } from "@/governance/interactions/deriveGovernance";
import { buildGovernanceAttrs } from "@/governance/interactions/buildGovernanceAttrs";
import { HEALING_FLOW_PROTECTION_RULES } from "@/governance/interactions/HealingFlowProtectionRules";

// HX-OS Interaction Governance — passive crisis-language detection.
// Pure read-only regex; no fetch, no AI, no behavior modification.
import { CRISIS_LANGUAGE_PATTERN } from "@/governance/interactions/CrisisLanguagePattern";

// Per HealingFlowProtectionRules.protectedHealingFlows — "journaling" is one of
// the 8 protected healing flows. Pinned constant so any future split-route
// retains the contract without depending on prop-drilling.
const JOURNAL_IS_HEALING_FLOW =
  HEALING_FLOW_PROTECTION_RULES.isProtected("journaling");
import { Notebook, Plus, Trash2, ChevronDown, ChevronUp, PenLine, Calendar, Sparkles, X, Lightbulb, RefreshCw, Share2 } from "lucide-react";
import ReflectionCardExport from "../components/ReflectionCardExport";
import { apiRequest, queryClient } from "../lib/queryClient.js";
import SEO from "../components/SEO";
// PHASE115K_JOURNALPAGE_PALETTE_AND_BUTTON_COHESION_PATCH
import { useGamification } from "../context/GamificationContext.jsx";
import { miReflectivePrompts } from "../content/frameworks/motivationalInterviewing";
import { WellnessPageShell } from "@/components/wellness/WellnessPageShell";
import { pickBenefits } from "@/lib/benefits";
import { useAuth } from "../context/AuthContext";
import JournalAI from "../components/JournalAI";
import DataExportButton from "../components/DataExportButton";
import { OfficialLumi } from "@/lumi-registry";

const JOURNAL_PROMPTS = [
  { category: "Gratitude", prompt: "What's one small thing that brought you comfort today?" },
  { category: "Reflection", prompt: "What emotion have you been sitting with lately?" },
  { category: "Self-Compassion", prompt: "If your best friend felt how you feel right now, what would you say to them?" },
  { category: "Growth", prompt: "What's something you handled better this week than you would have before?" },
  { category: "Present Moment", prompt: "What do you notice in your body right now?" },
  { category: "Boundaries", prompt: "Is there something you need to say 'no' to that you've been avoiding?" },
  { category: "Inner Child", prompt: "What would your younger self want you to know?" },
  { category: "Release", prompt: "What are you ready to let go of?" },
  { category: "Hope", prompt: "What possibility are you allowing yourself to believe in?" },
  { category: "Safety", prompt: "Where in your life do you feel most safe and settled?" },
  ...miReflectivePrompts.journaling.map((prompt, i) => ({
    category: ["Values", "Progress", "Obstacles", "Meaning", "Connection"][i % 5],
    prompt
  }))
];

function JournalPrompts({ onSelectPrompt }) {
  const [currentPrompt, setCurrentPrompt] = useState(() => 
    JOURNAL_PROMPTS[Math.floor(Math.random() * JOURNAL_PROMPTS.length)]
  );
  
  const refreshPrompt = () => {
    const newPrompt = JOURNAL_PROMPTS[Math.floor(Math.random() * JOURNAL_PROMPTS.length)];
    setCurrentPrompt(newPrompt);
  };
  
  return (
    <div className="mb-6 p-4 rounded-xl bg-primary/5 border border-primary/20" data-testid="journal-prompts">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 flex-1">
          <div className="w-8 h-8 rounded-xl bg-[var(--glp-sage)]/20 border border-[var(--glp-sage)]/40 flex items-center justify-center flex-shrink-0 mt-0.5 shadow-sm">
            <Lightbulb className="w-4 h-4 text-[var(--glp-deep-teal)]" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <span className="text-xs font-semibold text-[var(--glp-deep-teal)] uppercase tracking-wide">{currentPrompt.category}</span>
            <p className="text-sm text-foreground mt-1 break-words">{currentPrompt.prompt}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            type="button"
            onClick={refreshPrompt}
            className="p-2 rounded-lg hover:bg-[var(--glp-sage)]/20 transition text-[var(--glp-deep-teal)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--glp-gold)]"
            aria-label="Get new prompt"
            data-testid="button-refresh-prompt"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onSelectPrompt(currentPrompt)}
            className="px-3 py-1.5 text-xs font-semibold bg-[var(--glp-deep-teal)] text-white rounded-lg hover:bg-[var(--glp-deep-teal)]/90 transition shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--glp-gold)]"
            data-testid="button-use-prompt"
          >
            Use This
          </button>
        </div>
      </div>
    </div>
  );
}

export default function JournalPage() {
  const useState = usePrivateFormState("JournalPage", ["showForm","expandedId","title","content",null,"saveId","reflectionCardOpen","selectedEntryForCard","currentMood","shareWithCommunity","shareAnonymously"]);
  const draft = usePrivateHistory("draft:journal");
  const restored = draft.pending?.body?.payload || draft.value;
  const [showForm, setShowForm] = useState(Boolean(restored && !restored.completed));
  const [expandedId, setExpandedId] = useState(null);
  const [title, setTitle] = useState(restored && !restored.completed ? restored.title || "" : "");
  const [content, setContent] = useState(restored && !restored.completed ? restored.content || "" : "");
  const [error, setError] = useState("");
  const [saveId, setSaveId] = useState(() => restored && !restored.completed ? restored.saveId || crypto.randomUUID() : crypto.randomUUID());
  const draftSaveRef = useRef(draft.save);
  draftSaveRef.current = draft.save;
  const submittingRef = useRef(false);
  useUnsavedPrivateWarning(Boolean(title || content));
  useEffect(() => {
    if (!(title || content) || submittingRef.current) return;
    const timer = setTimeout(() => {
      if (submittingRef.current) return;
      draftSaveRef.current({ title, content, saveId, completed: false }).catch(err => setError(`Draft not confirmed: ${err.message}`));
    }, 900);
    return () => clearTimeout(timer);
  }, [title, content, saveId]);
  const [reflectionCardOpen, setReflectionCardOpen] = useState(false);
  const [selectedEntryForCard, setSelectedEntryForCard] = useState(null);
  const [currentMood, setCurrentMood] = useState("neutral");
  const [shareWithCommunity, setShareWithCommunity] = useState(false);
  const [shareAnonymously, setShareAnonymously] = useState(true);
  
  const { user } = useAuth();
  const { awardXp } = useGamification();

  const handleSelectPrompt = (prompt) => {
    setTitle(prompt.category + " Reflection");
    setContent(prompt.prompt + "\n\n");
    setShowForm(true);
  };

  const { data: entries = [], isLoading, error: historyError } = useQuery({
    queryKey: ["/api/journal", user?.id],
    enabled: Boolean(user?.id),
    select: (data) => {
      if (Array.isArray(data)) return data;
      if (data?.journals && Array.isArray(data.journals)) return data.journals;
      if (data?.data && Array.isArray(data.data)) return data.data;
      throw new Error("Unexpected journal history response.");
    },
  });

  const { data: moodEntries = [] } = useQuery({
    queryKey: ["/api/mood"],
    select: (data) => {
      if (Array.isArray(data)) return data;
      if (data?.entries && Array.isArray(data.entries)) return data.entries;
      return [];
    },
  });

  const createMutation = useMutation({
    mutationFn: async (data) => {
      await draft.save({ title: data.title, content: data.content, saveId: data.id, completed: false, request: data });
      const result = await apiRequest("POST", "/api/journal", data);
      if (result?.ok !== true || result?.data?.id !== data.id ||
          result.data.title !== data.title || result.data.content !== data.content ||
          result.data.userId !== user?.id) {
        throw new Error("Save was not confirmed. Your text is still here; retry or check saved history.");
      }
      if (data.shareWithCommunity && result.communityShare?.confirmed !== true) {
        throw new Error("Journal saved, but community sharing was not confirmed. Your text is retained; retry the same save to finish sharing without duplicating the journal.");
      }
      await draft.save({ title: data.title, content: data.content, saveId: data.id, completed: true, request: data });
      return result;
    },
    onSuccess: (_result, request) => {
      queryClient.invalidateQueries({ queryKey: ["/api/journal"] });
      queryClient.invalidateQueries({ queryKey: ["/api/journals"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard"] });
      // Awards require server-side idempotency; do not award per HTTP retry.
      setSaveId(crypto.randomUUID());
      submittingRef.current = false;
      if (!isCurrentToolFields("JournalPage", {title: request.title, content: request.content})) return;
      setTitle("");
      setContent("");
      setShowForm(false);
      setError("");
      submittingRef.current = false;
    },
    onError: (err) => {
      setError(err.message || "Failed to save entry");
      submittingRef.current = false;
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => apiRequest("DELETE", `/api/journal/${id}`),
    onSuccess: () => {
      setExpandedId(null);
      setSelectedEntryForCard(null);
      setReflectionCardOpen(false);
      queryClient.invalidateQueries({ queryKey: ["/api/journal"] });
      queryClient.invalidateQueries({ queryKey: ["/api/journals"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard"] });
    },
    onError: (err) => {
      setError(err.message || "Failed to delete entry");
    },
  });

  function handleSubmit(e) {
    e.preventDefault();
    if (createMutation.isPending) return;
    if (!user?.id) { setError("Sign in before saving to your account. Your text has not been saved."); return; }
    if (!title.trim() || !content.trim()) {
      setError("Title and content are required");
      return;
    }
    setError("");
    submittingRef.current = true;
    createMutation.mutate({ 
      id: saveId,
      title, 
      content,
      shareWithCommunity,
      isAnonymous: shareAnonymously,
      mood: currentMood
    });
  }

  function handleDelete(id) {
    if (!confirm("Would you like to remove this entry? This can't be undone.")) return;
    deleteMutation.mutate(id);
  }

  // HX-OS Interaction Governance — Runtime Enforcement (v5.8.122, Journal iter 4).
  // Passive observation only. No fetch, no AI, no UI mutation, no behavior change.
  // Scans the active draft (title+content) plus the last 5 saved entries for
  // crisis language and derives suspension state via CrisisOverrideEngine +
  // MonetizationBoundaryValidator. /journal is a regulated HEALING_DOMAIN route
  // per AtlasRoutingGovernance, so monetizationGate.allowed is always false here
  // (defense-in-depth even without a crisis signal).
  const crisisDetected = useMemo(() => {
    const recent = Array.isArray(entries) ? entries.slice(0, 5) : [];
    const haystack = [
      title,
      content,
      ...recent.map((e) => `${e?.title ?? ""} ${e?.content ?? ""}`),
    ].join(" ");
    return CRISIS_LANGUAGE_PATTERN.test(haystack);
  }, [title, content, entries]);

  const governance = useMemo(
    () =>
      deriveGovernance({
        route: "/journal",
        healingFlow: JOURNAL_IS_HEALING_FLOW,
        crisisDetected,
        vulnerable: crisisDetected,
        escalation: JOURNAL_IS_HEALING_FLOW,
      }),
    [crisisDetected],
  );

  const governanceAttrs = useMemo(
    () =>
      buildGovernanceAttrs({
        surface: "journal",
        healingFlow: JOURNAL_IS_HEALING_FLOW,
        crisisDetected,
        vulnerable: crisisDetected,
        overrideState: governance.overrideState,
        monetizationGate: governance.monetizationGate,
      }),
    [crisisDetected, governance],
  );

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-8">
        <div className="space-y-4">
          <div className="h-8 w-48 rounded-lg bg-muted animate-pulse"></div>
          <div className="h-4 w-72 rounded bg-muted animate-pulse"></div>
          <div className="mt-6 space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-20 rounded-xl bg-muted animate-pulse"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="hxos-vnext mmhb-journal-page"
      data-testid="journal-page-root"
      {...governanceAttrs}
    >
    <WellnessPageShell
      title="Reflective Journal"
      subtitle="Write freely, at your own pace. There's no right way to do this."
      benefits={pickBenefits(["agency","calm","clarity","selfRespect","meaning"], 5)}
      clarity={{
        what: "A private journaling space with gentle prompts.",
        why: "To process thoughts, honor feelings, and witness growth.",
        who: "Anyone seeking a safe place to reflect.",
        when: "Daily practice or whenever you need to write it out.",
        where: "Right here, in complete privacy.",
        how: "Choose a prompt or write freely, then save."
      }}
      examples={[
        { label: "Beginner", examples: ["Write one honest sentence about today.", "Name one emotion you're feeling."] },
        { label: "Intermediate", examples: ["Explore a challenging situation.", "Write a letter to yourself."] },
        { label: "Advanced", examples: ["Track patterns over time.", "Practice deep self-reflection."] }
      ]}
    >
      <SEO 
        title="Reflective Journal — The Genuine Love Project"
        description="A safe, private space to process thoughts, honor feelings, and witness your growth."
      />

      {/* v5.8.72 — canonical Lumi (LUMI_SOFT_PRESENCE) at top of journal area */}
      <div className="flex items-center gap-3 mb-4">
        <OfficialLumi variant="LUMI_SOFT_PRESENCE" scene="page-header" position="card" pageId="journal" widthPx={100} decorative />
        <p className="text-sm text-foreground/70">A quiet space to write — Lumi is here.</p>
      </div>

      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <DataExportButton dataType="journals" />
        <button
          onClick={() => setShowForm(!showForm)}
          className="px-4 py-2.5 rounded-xl font-semibold text-white bg-[var(--glp-deep-teal)] hover:bg-[var(--glp-deep-teal)]/90 transition-colors flex items-center gap-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--glp-gold)] focus-visible:ring-offset-2"
          data-testid="button-new"
          aria-expanded={showForm}
          aria-controls="journal-form"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          New Entry
        </button>
      </div>

      {!showForm && <JournalPrompts onSelectPrompt={handleSelectPrompt} />}
          
      {(error || historyError) && (
        <div className="mb-6 p-4 rounded-2xl bg-[var(--glp-blossom)]/20 border border-[var(--glp-blossom)]/60 text-[var(--glp-deep-teal)] text-sm flex items-center justify-between shadow-sm" role="alert" data-testid="text-error">
          <span>{error || "Saved history could not be loaded. No records have been removed."}</span>
          <button 
            onClick={() => setError("")} 
            className="p-1 hover:bg-[var(--glp-blossom)]/35 rounded-lg transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--glp-gold)]"
            aria-label="Dismiss error"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {showForm && (
        <form 
          id="journal-form" 
          onSubmit={handleSubmit} 
          className="mb-6 p-5 rounded-xl border border-border bg-card" 
          data-testid="form-journal" 
          aria-label="New journal entry form"
        >
          <div className="flex items-center gap-2 mb-5">
            <PenLine className="w-5 h-5 text-primary" aria-hidden="true" />
            <h2 className="text-base font-semibold text-foreground">New Journal Entry</h2>
          </div>
          
          <div className="mb-4">
            <label htmlFor="journal-title" className="block text-sm font-medium mb-2 text-muted-foreground">Title</label>
            <input
              id="journal-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="A word or phrase to remember this by..."
              className="w-full p-3 rounded-lg border border-border bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary text-sm"
              data-testid="input-title"
              autoComplete="off"
            />
          </div>
          
          <div className="mb-5">
            <label htmlFor="journal-content" className="block text-sm font-medium mb-2 text-muted-foreground">Content</label>
            <textarea
              id="journal-content"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Whatever is on your mind — no pressure, no structure needed..."
              rows={6}
              className="w-full p-3 rounded-lg border border-border bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary resize-none text-sm"
              data-testid="input-content"
            />
          </div>

          {content.length > 20 && (
            <div className="mb-5">
              <JournalAI 
                journalText={content}
                onAnalysisComplete={(analysis) => {
                  if (analysis?.mood) {
                    setCurrentMood(analysis.mood);
                  }
                }}
                showVoice={true}
              />
            </div>
          )}

          <JournalSharingOptions
            shareWithCommunity={shareWithCommunity}
            setShareWithCommunity={setShareWithCommunity}
            shareAnonymously={shareAnonymously}
            setShareAnonymously={setShareAnonymously}
          />

          <div className="flex gap-3">
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="flex-1 px-4 py-2.5 rounded-xl font-semibold text-white bg-[var(--glp-deep-teal)] hover:bg-[var(--glp-deep-teal)]/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--glp-gold)] focus-visible:ring-offset-2"
              data-testid="button-save"
              aria-busy={createMutation.isPending}
            >
              {createMutation.isPending ? (
                <>
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  Saving...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                  Save Entry
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2.5 rounded-xl font-medium border border-[var(--glp-sage)]/50 text-[var(--glp-deep-teal)] hover:bg-[var(--glp-sage)]/15 transition-colors text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--glp-gold)]"
              data-testid="button-cancel"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {entries.length === 0 ? (
        <div className="text-center py-12 rounded-xl border border-border bg-card" role="status">
          <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-4">
            <Notebook className="w-8 h-8 text-primary" aria-hidden="true" />
          </div>
          <h2 className="text-lg font-semibold text-foreground mb-2">Your journal is waiting</h2>
          <p className="text-sm text-muted-foreground mb-5">Whenever you're ready, this space is here for you. No rush.</p>
          <button
            onClick={() => setShowForm(true)}
            className="px-5 py-2.5 rounded-xl font-semibold text-white bg-[var(--glp-deep-teal)] hover:bg-[var(--glp-deep-teal)]/90 transition-colors inline-flex items-center gap-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--glp-gold)] focus-visible:ring-offset-2"
            data-testid="button-first-entry"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Write Your First Entry
          </button>
        </div>
      ) : (
        <section className="space-y-3" aria-label="Journal entries">
          {entries.map((entry, index) => (
            <article
              key={entry.id}
              className="rounded-xl border border-border bg-card"
              data-testid={`entry-${entry.id}`}
            >
              <div className="mmhb-entry-row">
                <h3 className="mmhb-entry-heading">
                  <button type="button" className="mmhb-entry-toggle"
                    onClick={() => setExpandedId(expandedId === entry.id ? null : entry.id)}
                    aria-expanded={expandedId === entry.id}
                    aria-controls={`entry-content-${entry.id}`}
                    data-testid={`button-expand-${entry.id}`}>
                    <PenLine aria-hidden="true" />
                    <span className="mmhb-entry-copy">
                      <span className="mmhb-entry-title">{entry.title || "Untitled"}</span>
                      <span className="mmhb-entry-date">
                        <Calendar aria-hidden="true" />
                        <time dateTime={entry.createdAt}>
                          {new Date(entry.createdAt).toLocaleDateString("en-US", {
                            month: "short", day: "numeric", year: "numeric",
                          })}
                        </time>
                      </span>
                    </span>
                    {expandedId === entry.id ? <ChevronUp aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
                  </button>
                </h3>
                <button type="button" className="mmhb-entry-delete"
                  onClick={() => handleDelete(entry.id)}
                  disabled={deleteMutation.isPending}
                  data-testid={`button-delete-${entry.id}`}
                  aria-label={`Delete entry: ${entry.title || "Untitled"}`}>
                  <Trash2 aria-hidden="true" />
                </button>
              </div>
              {expandedId === entry.id && (
                <div 
                  id={`entry-content-${entry.id}`} 
                  className="px-4 pb-4 border-t border-border pt-4"
                >
                  <p className="text-sm text-foreground leading-relaxed whitespace-pre-wrap break-words" style={{ overflowWrap: 'anywhere' }}>{entry.content}</p>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedEntryForCard(entry);
                      setReflectionCardOpen(true);
                    }}
                    className="mt-3 inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[var(--glp-sage)]/20 text-[var(--glp-deep-teal)] hover:bg-[var(--glp-sage)]/30 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--glp-gold)]"
                    data-testid={`btn-reflection-card-${entry.id}`}
                  >
                    <Share2 className="w-3 h-3" />
                    Create Reflection Card
                  </button>
                </div>
              )}
            </article>
          ))}
        </section>
      )}

      <ReflectionCardExport
        isOpen={reflectionCardOpen}
        onClose={() => {
          setReflectionCardOpen(false);
          setSelectedEntryForCard(null);
        }}
        suggestedQuotes={selectedEntryForCard?.content?.split('\n').filter(line => line.trim().length > 10).slice(0, 5) || []}
        source="journal"
      />
  </WellnessPageShell>
  </div>
  );
}
