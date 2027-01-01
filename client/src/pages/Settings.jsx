import ConversationControls from "@/components/account/ConversationControls";
import HealthConsentControls from "@/components/account/HealthConsentControls";
import { getPreference } from "../lib/preferences/safePreferences";
import { usePrivateFormState } from "@/hooks/usePrivateFormState";
import ToolDraftStatus from "@/components/history/ToolDraftStatus";
import { useState, useEffect, useRef } from "react";
import { useLocation, Link } from "wouter";
import { Settings as SettingsIcon, User, Bell, Palette, LogOut, Trash2, Mail, Shield, ArrowLeft, Check, Moon, Sun, Monitor, Eye, Download, FileText, Gift, Loader2, Brain } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { resetIntentionalLeave } from "../lib/intentionalLeave";
import SEO from "../components/SEO";
import { ReferralInvite } from "../components/referral";
import { WellnessPageShell } from "@/components/wellness/WellnessPageShell";
import { pickBenefits } from "@/lib/benefits";
import { useToast } from "@/hooks/use-toast";
import { getAuthToken } from "@/lib/api";
import { apiDownload } from "@/lib/queryClient";
import { OfficialLumi } from "@/lumi-registry";
// Phase 16 Reflective Memory Layer — first /settings host (v5.8.82).
// Mounting unlocks the consent grant button which in turn activates the
// v5.8.80 P6 ReturnLoop tier-aware welcome (writes silently no-op until
// consent.state === "granted").
import { MemorySettingsPanel, MemoryTransparencyView } from "@/lumi-memory";
// PHASE115Q_SETTINGS_BUTTON_AND_BRAND_COHESION_PATCH

const VISUAL_MODES = [
  { id: "", label: "Default", icon: Sun, description: "Standard brand palette with Deep Teal primary + Gold accent" },
  { id: "low-stim", label: "Low-Stim", icon: Moon, description: "Reduced shadows, softer colors, minimal decoration" },
  { id: "reading", label: "Reading", icon: Eye, description: "Maximum legibility, white surfaces, darker text" },
];
const VISUAL_MODE_KEY = "glp-mode";
const SETTINGS_STORAGE_KEY = "glp-settings";

const AFFIRMATION_TONES = [
  { id: "gentle", label: "Gentle", description: "Soft, nurturing affirmations", icon: "🌸" },
  { id: "empowering", label: "Empowering", description: "Strong, motivating affirmations", icon: "⚡" },
  { id: "poetic", label: "Poetic", description: "Metaphorical, artistic affirmations", icon: "✨" },
];

const MOOD_BACKGROUNDS = [
  { id: "adaptive", label: "Emotion Adaptive", description: "Changes based on your mood" },
  { id: "calm", label: "Calm Sage", description: "Peaceful green gradients" },
  { id: "warm", label: "Warm Rose", description: "Gentle dusty rose tones" },
  { id: "focused", label: "Focused Teal", description: "Deep, grounding teals" },
];

export default function Settings() {
  const useState = usePrivateFormState("Settings", ["notifications",null,null,null,null,null,null,null,null,null]);
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const { user, logout } = useAuth();
  const [notifications, setNotifications] = useState(true);
  const [theme, setTheme] = useState("light");
  const [visualMode, setVisualMode] = useState("");
  const [affirmationTone, setAffirmationTone] = useState("gentle");
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [moodBackground, setMoodBackground] = useState("adaptive");
  const [isSaving, setIsSaving] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const mounted = useRef(true);

  useEffect(() => () => { mounted.current = false; }, []);

  useEffect(() => {
    const loadSettings = async () => {
      try {
        const loadSettingsToken = getAuthToken();
        const res = await fetch("/api/user-settings", {
          credentials: "include",
          headers: loadSettingsToken ? { Authorization: `Bearer ${loadSettingsToken}` } : {},
        });
        if (res.ok) {
          const data = await res.json();
          if (data.preferences?.general) {
            const p = data.preferences.general;
            if (p.theme) setTheme(p.theme);
            if (p.notifications !== undefined) setNotifications(p.notifications);
            if (p.visualMode !== undefined) setVisualMode(p.visualMode);
            if (p.affirmationTone) setAffirmationTone(p.affirmationTone);
            if (p.voiceEnabled !== undefined) setVoiceEnabled(p.voiceEnabled);
            if (p.moodBackground) setMoodBackground(p.moodBackground);
          }
        } else {
          loadFromLocalStorage();
        }
      } catch {
        loadFromLocalStorage();
      } finally {
        setLoading(false);
      }
    };
    
    const loadFromLocalStorage = () => {
      const savedTheme = getPreference("theme", "light");
      const savedNotifications = getPreference("notifications", "true") !== "false";
      const savedMode = localStorage.getItem(VISUAL_MODE_KEY) || "";
      const savedTone = localStorage.getItem("glp-affirmation-tone") || "gentle";
      const savedVoice = localStorage.getItem("glp-voice-enabled") === "true";
      const savedMoodBg = localStorage.getItem("glp-mood-background") || "adaptive";
      setTheme(savedTheme);
      setNotifications(savedNotifications);
      setVisualMode(savedMode);
      setAffirmationTone(savedTone);
      setVoiceEnabled(savedVoice);
      setMoodBackground(savedMoodBg);
    };
    
    loadSettings();
  }, []);

  function handleVisualModeChange(modeId) {
    setVisualMode(modeId);
    document.documentElement.dataset.mode = modeId;
    try { localStorage.setItem(VISUAL_MODE_KEY, modeId); } catch (err) { console.warn("[storage-safe-write]", err); }
  }

  async function handleSavePreferences() {
    setIsSaving(true);
    
    const preferences = {
      theme,
      notifications,
      visualMode,
      affirmationTone,
      voiceEnabled,
      moodBackground
    };
    
    try {
      const savePrefsToken = getAuthToken();
      const res = await fetch("/api/user-settings", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...(savePrefsToken ? { Authorization: `Bearer ${savePrefsToken}` } : {}),
        },
        credentials: "include",
        body: JSON.stringify({ preferences: { general: preferences } })
      });
      
      if (res.ok) {
        toast({ title: "Settings saved", description: "Your preferences are synced." });
        setMessage("Preferences saved successfully!");
      } else {
        throw new Error("Account preference update was not confirmed. Your working notification preference remains available.");
      }
    } catch (err) {
      toast({ title: "Account preferences unconfirmed", description: err.message, variant: "destructive" });
      setMessage("Account update failed. Keep or retry your working preference.");
    } finally {
      setIsSaving(false);
      setTimeout(() => setMessage(""), 3000);
    }
  }
  
  async function handleLogout() {
    try { await logout(); }
    catch { window.alert("Sign-out could not be confirmed. Server access may still be active. Please try again."); }
    finally { resetIntentionalLeave(); }
  }

  function handleDeleteAccount() { setLocation('/account/delete'); }

  async function handleExportData() {
    setIsExporting(true);
    try {
      // apiDownload fences both response headers and body consumption to the
      // initiating session generation. An identity switch rejects the result.
      const { blob } = await apiDownload("/api/account/export");
      if (!mounted.current) return;
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `genuine-love-project-data-${new Date().toISOString().split("T")[0]}.json`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      
      if (mounted.current) {
        setMessage("Your data has been exported successfully!");
        setTimeout(() => { if (mounted.current) setMessage(""); }, 3000);
      }
    } catch (error) {
      if (mounted.current) {
        setMessage("Export failed. Please try again.");
        setTimeout(() => { if (mounted.current) setMessage(""); }, 3000);
      }
    } finally {
      if (mounted.current) setIsExporting(false);
    }
  }

  const themeOptions = [
    { value: "light", label: "Light", icon: Sun },
    { value: "dark", label: "Dark", icon: Moon },
    { value: "system", label: "System", icon: Monitor },
  ];

  return (
  <div className="hxos-vnext">
  <WellnessPageShell
    title=""
    subtitle=""
    benefits={pickBenefits(["agency","calm","clarity","selfRespect","meaning"], 5)}
    clarity={{
      what: "A self-paced reflection tool you control.",
      why: "To support clarity, values alignment, and gentle next steps.",
      who: "For adults (18+) who want educational wellness tools (not medical care).",
      when: "Anytime you want a small reset or a thoughtful pause.",
      where: "Anywhere you can breathe and write for 1–5 minutes.",
      how: "Pick one prompt, answer briefly, stop whenever you want."
    }}
    examples={[
      { label: "Beginner", examples: ["Write one honest sentence about how you feel.", "Name one value you want to protect today."] },
      { label: "Intermediate", examples: ["Describe the situation + the need underneath it.", "Write a boundary you could try in one sentence."] },
      { label: "Advanced", examples: ["Identify a pattern and the smallest experiment to change it.", "Write a compassionate reframe and one measurable step."] }
    ]}
  >

    <>
      <SEO 
        title="Settings - MyMentalHealthBuddy"
        description="Manage your account settings, preferences, and notifications."
      />
      <div data-testid="page-settings" className="min-h-screen v28-paper-bg">
        <div className="content-wrapper py-8">
          <div className="max-w-xl mx-auto">
            <ToolDraftStatus scope="Settings" />
            {loading ? (
              <div className="flex flex-col items-center justify-center py-20">
                <Loader2 className="w-10 h-10 animate-spin text-primary mb-4" />
                <p className="text-muted-foreground">Loading your settings...</p>
              </div>
            ) : (
            <>
            <header className="flex items-center gap-4 mb-8">
              <Link 
                href="/dashboard" 
                className="p-3 rounded-xl bg-[var(--glp-ivory)] border border-[var(--glp-sage)]/40 text-[var(--glp-deep-teal)] hover:bg-[var(--glp-sage)]/15 transition shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--glp-gold)] focus-visible:ring-offset-2" 
                data-testid="link-back" 
                aria-label="Back to dashboard"
              >
                <ArrowLeft className="w-5 h-5" aria-hidden="true" />
              </Link>
              <div className="flex items-center gap-3">
                <div className="icon-container icon-lg icon-gradient-sage">
                  <SettingsIcon className="w-6 h-6" aria-hidden="true" />
                </div>
                <div>
                  <h1 data-testid="text-settings-title" className="text-heading-lg text-teal">
                    Settings
                  </h1>
                  <p className="text-body-sm">Manage your preferences</p>
                </div>
              </div>
              {/* v5.8.72 — small canonical Lumi (LUMI_COMPANION) beside title */}
              <OfficialLumi variant="LUMI_COMPANION" scene="page-header" position="inline" pageId="settings" widthPx={60} decorative />
            </header>

            {message && (
              <div
                data-testid="text-success-message"
                role="status"
                className="p-4 rounded-2xl mb-6 flex items-center gap-3 bg-[var(--glp-sage)]/15 border border-[var(--glp-sage)]/40 text-[var(--glp-deep-teal)] animate-fade-in-up shadow-sm"
              >
                <div className="icon-container icon-sm icon-gradient-sage">
                  <Check className="w-4 h-4" aria-hidden="true" />
                </div>
                {message}
              </div>
            )}

            <section data-testid="section-account" className="card-bordered mb-6" aria-labelledby="account-heading">
              <div className="flex items-center gap-3 mb-5">
                <div className="icon-container icon-md icon-soft-teal">
                  <User className="w-5 h-5" aria-hidden="true" />
                </div>
                <h2 id="account-heading" className="text-heading-md text-teal">Account Information</h2>
              </div>
              
              <div className="space-y-4">
                <div className="form-group">
                  <label htmlFor="email" className="form-label flex items-center gap-2">
                    <Mail className="w-4 h-4 text-[var(--teal-400)]" />
                    Email Address
                  </label>
                  <input
                    id="email"
                    type="email"
                    data-testid="input-email"
                    value={user?.email || ""}
                    disabled
                    aria-readonly="true"
                    className="input-premium bg-[var(--sage-50)] text-[var(--teal-600)] cursor-not-allowed"
                  />
                  <p className="form-hint">Email cannot be changed at this time</p>
                </div>
              </div>
            </section>

            <section data-testid="section-preferences" className="card-bordered mb-6" aria-labelledby="preferences-heading">
              <div className="flex items-center gap-3 mb-5">
                <div className="icon-container icon-md icon-soft-gold">
                  <Palette className="w-5 h-5" aria-hidden="true" />
                </div>
                <h2 id="preferences-heading" className="text-heading-md text-teal">Preferences</h2>
              </div>
              
              <div className="space-y-6">
                <label className="flex items-start gap-4 cursor-pointer group p-4 rounded-xl hover:bg-[var(--sage-50)] transition">
                  <div className="pt-0.5">
                    <input
                      type="checkbox"
                      data-testid="checkbox-notifications"
                      checked={notifications}
                      onChange={(e) => setNotifications(e.target.checked)}
                      className="w-5 h-5 rounded accent-[var(--glp-sage)] focus:ring-2 focus:ring-[var(--glp-gold)]"
                    />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <Bell className="w-4 h-4 text-[var(--sage-500)]" aria-hidden="true" />
                      <span className="font-semibold text-[var(--teal-700)]">Reminder notifications</span>
                    </div>
                    <p className="text-body-sm">Get gentle reminders to check in with your mood</p>
                  </div>
                </label>

                <div>
                  <label className="form-label mb-3 block">Theme</label>
                  <div className="grid grid-cols-3 gap-3">
                    {themeOptions.map((option) => {
                      const Icon = option.icon;
                      const isSelected = theme === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          onClick={() => setTheme(option.value)}
                          data-testid={`button-theme-${option.value}`}
                          className={`flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--glp-gold)] focus-visible:ring-offset-2 ${
                            isSelected
                              ? "border-[var(--sage-500)] bg-[var(--sage-100)] text-[var(--sage-700)]"
                              : "border-[var(--sage-200)] bg-white hover:border-[var(--sage-300)] text-[var(--teal-600)]"
                          }`}
                        >
                          <Icon className={`w-5 h-5 ${isSelected ? "text-[var(--sage-600)]" : "text-[var(--teal-400)]"}`} />
                          <span className="text-sm font-medium">{option.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="form-label mb-3 block">Display Mode</label>
                  <p className="text-body-sm mb-4">Adjust visual intensity for comfort and accessibility</p>
                  <div className="space-y-2">
                    {VISUAL_MODES.map((mode) => {
                      const Icon = mode.icon;
                      const isSelected = visualMode === mode.id;
                      return (
                        <button
                          key={mode.id || "default"}
                          type="button"
                          onClick={() => handleVisualModeChange(mode.id)}
                          aria-pressed={isSelected}
                          data-testid={`button-visual-mode-${mode.id || "default"}`}
                          className={`w-full flex items-center gap-4 p-4 rounded-xl border-2 transition text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--glp-gold)] focus-visible:ring-offset-2 ${
                            isSelected
                              ? "border-[var(--glp-sage)] bg-[var(--glp-sage)]/15"
                              : "border-[var(--glp-sage)]/35 bg-[var(--glp-ivory)] hover:border-[var(--glp-sage)] hover:bg-[var(--glp-sage)]/10"
                          }`}
                        >
                          <Icon className={`w-5 h-5 flex-shrink-0 ${isSelected ? "text-[var(--primary)]" : "text-[var(--text-2)]"}`} aria-hidden="true" />
                          <div className="flex-1 min-w-0">
                            <div className={`text-sm font-medium ${isSelected ? "text-[var(--primary)]" : "text-[var(--text-1)]"}`}>
                              {mode.label}
                            </div>
                            <div className="text-xs text-[var(--text-2)] truncate">
                              {mode.description}
                            </div>
                          </div>
                          {isSelected && (
                            <div className="w-2 h-2 rounded-full bg-[var(--accent)] flex-shrink-0" aria-hidden="true" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="form-label mb-3 block">Affirmation Tone</label>
                  <p className="text-body-sm mb-4">Choose how affirmations speak to you</p>
                  <div className="grid grid-cols-3 gap-3">
                    {AFFIRMATION_TONES.map((tone) => {
                      const isSelected = affirmationTone === tone.id;
                      return (
                        <button
                          key={tone.id}
                          type="button"
                          onClick={() => setAffirmationTone(tone.id)}
                          aria-pressed={isSelected}
                          data-testid={`button-tone-${tone.id}`}
                          className={`flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--glp-gold)] focus-visible:ring-offset-2 ${
                            isSelected
                              ? "border-[var(--glp-gold)] bg-[var(--glp-gold)]/12 text-[var(--glp-deep-teal)]"
                              : "border-[var(--sage-200)] bg-white hover:border-[var(--sage-300)] text-[var(--teal-600)]"
                          }`}
                        >
                          <span className="text-2xl" aria-hidden="true">{tone.icon}</span>
                          <span className="text-sm font-medium">{tone.label}</span>
                          <span className="text-xs text-[var(--text-2)] text-center">{tone.description}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label className="flex items-start gap-4 cursor-pointer group p-4 rounded-xl hover:bg-[var(--sage-50)] transition border border-[var(--sage-200)]">
                  <div className="pt-0.5">
                    <input
                      type="checkbox"
                      data-testid="checkbox-voice"
                      checked={voiceEnabled}
                      onChange={(e) => setVoiceEnabled(e.target.checked)}
                      className="w-5 h-5 rounded accent-[var(--glp-sage)] focus:ring-2 focus:ring-[var(--glp-gold)]"
                    />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-lg" aria-hidden="true">🪷</span>
                      <span className="font-semibold text-[var(--teal-700)]">Voice Affirmations (Lotus Guide)</span>
                    </div>
                    <p className="text-body-sm">Enable spoken affirmations using gentle voice synthesis</p>
                  </div>
                </label>

                <div>
                  <label className="form-label mb-3 block">Mood Background Theme</label>
                  <p className="text-body-sm mb-4">Set your default emotional atmosphere</p>
                  <div className="space-y-2">
                    {MOOD_BACKGROUNDS.map((bg) => {
                      const isSelected = moodBackground === bg.id;
                      return (
                        <button
                          key={bg.id}
                          type="button"
                          onClick={() => setMoodBackground(bg.id)}
                          aria-pressed={isSelected}
                          data-testid={`button-mood-bg-${bg.id}`}
                          className={`w-full flex items-center gap-4 p-4 rounded-xl border-2 transition text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--glp-gold)] focus-visible:ring-offset-2 ${
                            isSelected
                              ? "border-[var(--glp-sage)] bg-[var(--glp-sage)]/15"
                              : "border-[var(--glp-sage)]/35 bg-[var(--glp-ivory)] hover:border-[var(--glp-sage)] hover:bg-[var(--glp-sage)]/10"
                          }`}
                        >
                          <div className="flex-1 min-w-0">
                            <div className={`text-sm font-medium ${isSelected ? "text-[var(--primary)]" : "text-[var(--text-1)]"}`}>
                              {bg.label}
                            </div>
                            <div className="text-xs text-[var(--text-2)] truncate">
                              {bg.description}
                            </div>
                          </div>
                          {isSelected && (
                            <div className="w-2 h-2 rounded-full bg-[var(--accent)] flex-shrink-0" aria-hidden="true" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  onClick={handleSavePreferences}
                  data-testid="button-save-preferences"
                  disabled={isSaving}
                  aria-busy={isSaving}
                  className="w-full btn-premium py-3.5 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--glp-gold)] focus-visible:ring-offset-2 shadow-[0_12px_30px_rgba(212,175,55,0.22)]"
                >
                  {isSaving ? (
                    <span className="flex items-center justify-center gap-2">
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin motion-reduce:animate-none" />
                      Saving...
                    </span>
                  ) : (
                    "Save Preferences"
                  )}
                </button>
              </div>
            </section>

            <section data-testid="section-privacy" className="card-bordered mb-6" aria-labelledby="privacy-heading">
              <div className="flex items-center gap-3 mb-5">
                <div className="icon-container icon-md icon-soft-sage">
                  <Shield className="w-5 h-5" aria-hidden="true" />
                </div>
                <h2 id="privacy-heading" className="text-heading-md text-teal">Privacy & Data</h2>
              </div>
              
              <p className="text-body-sm mb-4">
                Download the reviewed account records and saved AI conversation context available through this export. Some platform records are outside its current scope.
              </p>

              <button
                onClick={handleExportData}
                data-testid="button-export-data"
                disabled={isExporting}
                aria-busy={isExporting}
                className="w-full flex items-center justify-center gap-2 p-3.5 rounded-xl border-2 border-[var(--glp-sage)]/45 bg-[var(--glp-sage)]/12 hover:bg-[var(--glp-sage)]/20 hover:border-[var(--glp-sage)] transition text-[var(--glp-deep-teal)] font-semibold disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--glp-gold)] focus-visible:ring-offset-2"
              >
                {isExporting ? (
                  <span className="flex items-center justify-center gap-2">
                    <div className="w-4 h-4 border-2 border-[var(--teal-300)] border-t-[var(--teal-600)] rounded-full animate-spin motion-reduce:animate-none" />
                    Preparing export...
                  </span>
                ) : (
                  <>
                    <Download className="w-4 h-4" aria-hidden="true" />
                    Download My Data
                  </>
                )}
              </button>

              <div className="mt-4 p-3 rounded-xl bg-[var(--glp-sage)]/12 border border-[var(--glp-sage)]/35">
                <div className="flex items-start gap-2">
                  <FileText className="w-4 h-4 text-[var(--teal-500)] mt-0.5 flex-shrink-0" aria-hidden="true" />
                  <p className="text-caption">
                    Download reviewed account records and conversation context as JSON. The file explains which data is included and which stores remain outside its scope.
                  </p>
                </div>
              </div>
            </section>

            <section data-testid="section-memory" className="card-bordered mb-6" aria-labelledby="memory-heading">
              <div className="flex items-center gap-3 mb-5">
                <div className="icon-container icon-md icon-soft-sage">
                  <Brain className="w-5 h-5" aria-hidden="true" />
                </div>
                <h2 id="memory-heading" className="text-heading-md text-teal">Memory</h2>
              </div>

              <p className="text-body-sm mb-4">
                Optional Lumi preferences cover greeting tone, pacing, and interface choices. They are separate from saved AI conversation messages, summaries, and conversation profiles.
              </p>

              <ConversationControls />
              <HealthConsentControls />
              <MemorySettingsPanel />

              <div className="mt-6">
                <MemoryTransparencyView />
              </div>
            </section>

            <section data-testid="section-referral" className="card-bordered" aria-labelledby="referral-heading">
              <h2 id="referral-heading" className="text-heading-md text-teal mb-5 flex items-center gap-2">
                <Gift className="w-5 h-5" />
                Invite Friends
              </h2>
              <ReferralInvite />
            </section>

            <section data-testid="section-actions" className="card-bordered" aria-labelledby="actions-heading">
              <h2 id="actions-heading" className="text-heading-md text-teal mb-5">Account Actions</h2>
              
              <div className="space-y-3">
                <button
                  onClick={handleLogout}
                  data-testid="button-logout"
                  className="w-full flex items-center justify-center gap-2 p-3.5 rounded-xl border-2 border-[var(--glp-sage)]/40 bg-[var(--glp-ivory)] hover:bg-[var(--glp-sage)]/15 hover:border-[var(--glp-sage)] transition text-[var(--glp-deep-teal)] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--glp-gold)] focus-visible:ring-offset-2"
                >
                  <LogOut className="w-4 h-4" aria-hidden="true" />
                  Log Out
                </button>

                <button
                  onClick={handleDeleteAccount}
                  data-testid="button-delete-account"
                  className="w-full flex items-center justify-center gap-2 p-3.5 rounded-xl border-2 border-[var(--glp-blossom)]/55 bg-[var(--glp-ivory)] hover:bg-[var(--glp-blossom)]/20 hover:border-[var(--glp-blossom)] transition text-[var(--glp-deep-teal)] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--glp-gold)] focus-visible:ring-offset-2"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                  Request Account Deletion
                </button>
              </div>

              <p className="text-caption mt-4 text-center">
                Submit, review, or cancel a saved account deletion request
              </p>
            </section>
            </>
            )}
          </div>
        </div>
      </div>
    </>
  </WellnessPageShell>
  </div>
  );
}
