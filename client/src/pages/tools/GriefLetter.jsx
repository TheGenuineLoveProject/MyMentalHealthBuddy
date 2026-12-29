import { usePrivateFormState } from "@/hooks/usePrivateFormState";
import { useState, useEffect, useRef } from "react";
import { usePrivateHistory, useUnsavedPrivateWarning } from "../../hooks/usePrivateHistory";
import { useOptionalPrivateHistoryClient } from "../../context/PrivateHistoryContext";
import { isCurrentToolFields } from "../../lib/fieldSnapshot";
import { Link } from "wouter";
import { useMutation } from "@tanstack/react-query";
import { Feather, ArrowLeft, Save, Trash2, AlertTriangle, Loader2, Check } from 'lucide-react';
import SEO from "../../components/SEO";
import SafetyFooter from "../../components/ui/ReflectionFooter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";

const PROMPTS = [
  "What I wish I could tell you...",
  "What I miss most about you...",
  "What I'm grateful for about our time together...",
  "What I need to say that I never said...",
  "How I'm learning to carry this grief..."
];

export default function GriefLetter() {
  const useState = usePrivateFormState("GriefLetter", ["recordId","recipient","letterContent",null,null]);
  const { toast } = useToast();
  const draft = usePrivateHistory("draft:grief-letter");
  const client = useOptionalPrivateHistoryClient();
  const restored = draft.pending?.body?.payload || draft.value;
  const [recordId, setRecordId] = useState(() => restored?.recordId || crypto.randomUUID());
  const [recipient, setRecipient] = useState(restored?.recipient || "");
  const [letterContent, setLetterContent] = useState(restored?.content || "");
  const [savedLocally, setSavedLocally] = useState(false);
  const [saveError, setSaveError] = useState("");
  const draftFailure = useRef(false);
  const recoveredDraft = Boolean(saveError && draftFailure.current && !draft.pending &&
    draft.value?.recordId === recordId && draft.value?.recipient === recipient &&
    draft.value?.content === letterContent);
  useUnsavedPrivateWarning(Boolean(letterContent || recipient) && !savedLocally);

  useEffect(() => {
    if (!(recipient || letterContent) || savedLocally) return;
    const timer = setTimeout(() => draft.save({ recordId, recipient, content: letterContent })
      .catch(err => {
        draftFailure.current = true;
        setSaveError(`Draft not confirmed: ${err.message}`);
      }), 900);
    return () => clearTimeout(timer);
  }, [recordId, recipient, letterContent, savedLocally]);

  const letterMutation = useMutation({
    mutationFn: async data => {
      if (!client) throw new Error("Sign in to save your letter.");
      draftFailure.current = false;
      try {
        await draft.save(data);
      } catch (error) {
        draftFailure.current = true;
        throw error;
      }
      return client.write(`grief-letter:${data.recordId}`, data);
    },
    onSuccess: (_receipt, submitted) => {
      if (!isCurrentToolFields("GriefLetter", {
        recordId: submitted.recordId,
        recipient: submitted.recipient,
        letterContent: submitted.content,
      })) return;
      setSavedLocally(true);
      setSaveError("");
      toast({ title: "Letter saved", description: "Your account save was confirmed." });
    },
    onError: err => {
      setSavedLocally(false);
      setSaveError(err.message);
      toast({ title: "Account save not confirmed", description: "Your editable letter is retained. Retry the unconfirmed operation before leaving.", variant: "destructive" });
    }
  });

  const handleSave = () => {
    if (!letterContent.trim() || letterContent.trim().length < 10) {
      toast({ title: "Please write a bit more", description: "Your letter should have at least 10 characters.", variant: "destructive" });
      return;
    }
    letterMutation.mutate({ recordId, recipient, content: letterContent });
  };

  const handleClear = async () => {
    if (confirm("Are you sure you want to clear this letter? This cannot be undone.")) {
      try { await draft.remove(); } catch (err) { setSaveError(err.message); return; }
      setRecipient("");
      setLetterContent("");
      setSavedLocally(false);
      setRecordId(crypto.randomUUID());
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-background dark:from-gray-900/20 dark:to-background">
      <SEO 
        title="Grief Letter — The Genuine Love Project"
        description="A gentle space to write unsent letters as part of your grief process."
      />
      
      <main className="container mx-auto px-4 py-12 max-w-2xl">
        {saveError && <p role={recoveredDraft ? "status" : "alert"}>
          {recoveredDraft ? "Draft save confirmed. Choose Save Letter to finish saving this version as a letter." : saveError}
        </p>}
        <Link href="/account/private-history" className="underline text-sm">Reopen, edit or delete full saved letters</Link>
        <Link href="/tools">
          <Button variant="ghost" size="sm" className="mb-6" data-testid="button-back">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Tools
          </Button>
        </Link>

        <header className="text-center mb-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-gray-200 dark:bg-gray-800 text-gray-700 dark:text-gray-300 text-sm mb-4">
            <Feather className="w-4 h-4" />
            <span>Grief Support</span>
          </div>
          <h1 className="text-3xl font-bold text-foreground mb-2">
            Grief Letter
          </h1>
          <p className="text-muted-foreground">
            A private space to write words you may never send, but need to express.
          </p>
        </header>

        <Card className="mb-6 border-amber-200 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-900/10">
          <CardContent className="p-4 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
            <div className="text-sm text-amber-800 dark:text-amber-200">
              <p className="font-medium mb-1">This is a gentle practice</p>
              <p>Take breaks if needed. Saving stores your letter privately in your signed-in account. It is never sent to its recipient. Unconfirmed drafts are not saved letters.</p>
            </div>
          </CardContent>
        </Card>

        <Card className="mb-8">
          <CardHeader>
            <CardTitle className="text-lg">Write Your Letter</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="text-sm text-muted-foreground mb-1 block">To (optional)</label>
              <Input
                placeholder="The person or thing you're writing to..."
                value={recipient}
                onChange={(e) => { setRecipient(e.target.value); setSavedLocally(false); }}
                data-testid="input-recipient"
              />
            </div>

            <div>
              <Textarea
                placeholder="Begin when you're ready..."
                value={letterContent}
                onChange={(e) => { setLetterContent(e.target.value); setSavedLocally(false); }}
                rows={12}
                className="resize-none"
                data-testid="textarea-letter"
              />
            </div>

            <div className="flex flex-wrap gap-2" role="group" aria-label="Writing prompts">
              {PROMPTS.map((prompt, i) => (
                <button
                  key={i}
                  onClick={() => setLetterContent(prev => prev + (prev ? "\n\n" : "") + prompt + "\n")}
                  className="text-xs px-3 py-1.5 rounded-full bg-muted hover:bg-muted/80 text-muted-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                  data-testid={`prompt-${i}`}
                  aria-label={`Add prompt: ${prompt}`}
                >
                  + {prompt.slice(0, 25)}...
                </button>
              ))}
            </div>
          </CardContent>
        </Card>

        <div className="flex items-center justify-between" role="group" aria-label="Letter actions">
          <Button
            variant="ghost"
            onClick={handleClear}
            className="text-muted-foreground hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
            data-testid="button-clear"
            aria-label="Clear letter contents"
          >
            <Trash2 className="w-4 h-4 mr-2" aria-hidden="true" />
            Clear
          </Button>

          <div className="flex gap-2 items-center">
            {savedLocally && (
              <span className="text-sm text-green-600 dark:text-green-400 flex items-center gap-1" role="status" aria-live="polite">
                <Check className="w-4 h-4" aria-hidden="true" />
                Saved
              </span>
            )}
            <Button onClick={handleSave} disabled={!letterContent.trim() || letterMutation.isPending} data-testid="button-save" aria-label="Save letter" className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2">
              {letterMutation.isPending ? (
                <><Loader2 className="w-4 h-4 mr-2 animate-spin motion-reduce:animate-none" aria-hidden="true" />Saving...</>
              ) : (
                <><Save className="w-4 h-4 mr-2" aria-hidden="true" />Save Letter</>
              )}
            </Button>
          </div>
        </div>

        <p className="text-center text-xs text-muted-foreground mt-8">
          A draft is not a saved letter. Look for account-save confirmation after choosing Save Letter.
        </p>
      </main>

      <SafetyFooter />
    </div>
  );
}
