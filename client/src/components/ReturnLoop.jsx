/**
 * ReturnLoop — V16 cross-session welcome-back banner.
 *
 * Behavior:
 *   1. After authenticated account history is ready, increment its visit count
 *      once per owner/browser session. Mark the session only after the account
 *      acknowledges the write; guest and loading states do not write.
 *   2. If the resulting count >= 2 AND the user hasn't dismissed this session,
 *      reveal the banner after an 800ms delay (gives the page a beat to settle).
 *   3. Pick one of 5 rotating messages at random; each message ships its own
 *      tone-matched accent color (sage, gold, lavender, mint, rose) drawn from
 *      the canonical brand palette.
 *   4. Dismiss stores an owner-scoped flag for the current browser tab.
 *   5. Hidden on /crisis (we never visually compete with safety routing).
 *
 * Coexistence with v5.5 WelcomeBackBanner:
 *   ReturnLoop fires across browser sessions (visit count persists in the
 *   authenticated account). WelcomeBackBanner fires within a single tab session.
 *   When ReturnLoop is showing, WelcomeBackBanner self-suppresses (see
 *   `mmhb_visit_count` guard inside WelcomeBackBanner.jsx) so the user
 *   only ever sees one banner at a time.
 *
 * A11y:
 *   - role=status + aria-live=polite
 *   - Dismiss button has explicit aria-label
 *   - prefers-reduced-motion: slide-down replaced with instant appearance
 */
import { useEffect, useState } from "react";
import { useOptionalPrivateHistoryClient } from "@/context/PrivateHistoryContext";
import { apiRequest } from "@/lib/queryClient";
import { Link, useLocation } from "wouter";
import { Heart, X, ArrowRight } from "lucide-react";
// P6 Path B (v5.8.80): first production consumer of the Phase 16 Reflective
// Memory Layer. Hardened router; writes are silently rejected when consent
// state is "unset" / "declined" / "revoked" — that's intentional. Pre-opt-in
// users keep the v5.6 random-pick behavior; opt-in users get tier-aware
// welcome based on time since their last visit.
import { readMemory, writeMemory } from "@/lumi-memory";

const VISIT_COUNT_KEY = "mmhb_visit_count";
const COUNTED_THIS_SESSION_KEY = "mmhb:visit_counted_this_session";
const DISMISS_KEY = "mmhb:returnloop_dismissed";
const VISIT_KIND = `account:${VISIT_COUNT_KEY}`;
const VISIT_COUNT_CACHE_KEY = "mmhb:visit_count_cache";

const MESSAGES = [
  // v5.6 base rotation (5 messages)
  { text: "Welcome back. How has your heart been feeling today?", accent: "sage" },
  { text: "I'm glad you came back today.", accent: "gold" },
  { text: "Let's take this one moment at a time.", accent: "lavender" },
  { text: "Lumi missed you. Ready to check in?", accent: "mint" },
  { text: "However you're feeling right now — it's okay. We're here.", accent: "rose" },
  // v5.8.9 — V20 advanced affirmations (deeper strength-based reflections,
  // sourced from miEnhancements.advancedAffirmations, accent-rotated across
  // the canonical palette so the banner always feels visually fresh).
  { text: "You have a wisdom inside you that knows exactly what you need.", accent: "lavender" },
  { text: "The fact that you're here tells me you haven't given up on yourself.", accent: "sage" },
  { text: "You've survived every hard day so far. That is not small.", accent: "gold" },
  { text: "Your willingness to feel — that IS courage.", accent: "rose" },
  { text: "You don't have to be perfect to be worthy of care.", accent: "mint" },
];

// P6 Path B (v5.8.80): tier-pool indices into MESSAGES — preserves all 10
// messages, none orphaned. Mapping reflects emotional cadence:
//   <1d  (same-day)  → light/casual rotation
//   1-7d (weekly)    → belonging + worthiness
//   7+d  (after gap) → held-through-absence, no guilt
const TIER_SHORT  = [0, 2, 3];        // sage / lavender / mint
const TIER_MEDIUM = [1, 5, 9];        // gold / lavender / mint
const TIER_LONG   = [4, 6, 7, 8];     // rose / sage / gold / rose
const DAY_MS = 24 * 60 * 60 * 1000;

function pickFromTier(tier) {
  return MESSAGES[tier[Math.floor(Math.random() * tier.length)]];
}
function pickByDays(days) {
  // Tier boundaries: <1d short, <7d medium, >=7d long.
  // Spec literal "7+ days" => day-7 routes to long (architect-flagged
  // disjoint-bucket clarity in v5.8.80 review).
  if (days < 1) return pickFromTier(TIER_SHORT);
  if (days < 7) return pickFromTier(TIER_MEDIUM);
  return pickFromTier(TIER_LONG);
}

// Canonical 8-hex brand palette (per replit.md universal contracts).
const ACCENT_TOKENS = {
  sage:     { bg: "rgba(168, 201, 160, 0.18)", border: "rgba(143, 191, 159, 0.36)", icon: "#8FBF9F", text: "#2F5443" },
  gold:     { bg: "rgba(255, 217,  61, 0.16)", border: "rgba(212, 175,  55, 0.34)", icon: "#D4AF37", text: "#5C4A1A" },
  lavender: { bg: "rgba(200, 182, 255, 0.18)", border: "rgba(200, 182, 255, 0.42)", icon: "#9B86E0", text: "#3F2F66" },
  mint:     { bg: "rgba(168, 213, 186, 0.20)", border: "rgba(168, 213, 186, 0.44)", icon: "#7FB89A", text: "#2F5443" },
  rose:     { bg: "rgba(255, 154, 139, 0.16)", border: "rgba(247, 183, 163, 0.42)", icon: "#E89685", text: "#5C2F2A" },
};

function readSession(key) {
  if (typeof window === "undefined") return null;
  try { return window.sessionStorage.getItem(key); } catch { return null; }
}
function writeSession(key, val) {
  if (typeof window === "undefined") return;
  try { window.sessionStorage.setItem(key, val); } catch { /* noop */ }
}
function visitCount(client) {
  try {
    const cached = Number(window.sessionStorage.getItem(VISIT_COUNT_CACHE_KEY) || "");
    if (Number.isSafeInteger(cached) && cached >= 0) return cached;
  } catch { /* Session cache is optional. */ }
  const raw = client?.peek?.(VISIT_KIND);
  const value = Number(raw && typeof raw === "object" ? raw.count : raw ?? 0);
  return Number.isSafeInteger(value) && value >= 0 ? value : 0;
}

export default function ReturnLoop() {
  const client = useOptionalPrivateHistoryClient();
  const ready = Boolean(client?.ready);
  const [visibleClient, setVisibleClient] = useState(null);
  const visible = Boolean(client && visibleClient === client);
  const [location] = useLocation();

  // P6 Path B (v5.8.80): message starts random; if Phase 16 memory yields a
  // prior `lastSessionAt`, the effect below replaces it with a tier-aware
  // pick. When consent is unset/declined the random fallback is what ships
  // (identical to v5.6 — no UX regression for non-opt-in users).
  const [message, setMessage] = useState(
    () => MESSAGES[Math.floor(Math.random() * MESSAGES.length)]
  );

  useEffect(() => {
    let active = true;
    let timer = null;
    setVisibleClient(null);
    if (typeof window === "undefined" || !client || !ready) return;

    const countedKey = `${COUNTED_THIS_SESSION_KEY}:${client.owner}`;
    const dismissKey = `${DISMISS_KEY}:${client.owner}`;
    if (readSession(dismissKey) === "true") return;

    async function prepareWelcome() {
      try {
        client.assertActive();
        let count = visitCount(client);
        if (readSession(countedKey) !== "true") {
          // Visit count is operational, not user writing. Save it on the
          // account visit endpoint so a failed counter never looks like a
          // journal save warning.
          const body = await apiRequest("POST", "/api/user/visit-count");
          if (!active) return;
          client.assertActive();
          if (body?.ok === false || body?.persisted === false) return;
          const next = Number(body?.count);
          if (!Number.isSafeInteger(next) || next < 0) return;
          count = next;
          writeSession(countedKey, "true");
          try { window.sessionStorage.setItem(VISIT_COUNT_CACHE_KEY, String(count)); } catch { /* optional */ }
        }
        if (!active || count < 2) return;
        client.assertActive();

        // Read prior memory before writing the timestamp. The existing consent
        // gate still owns this optional personalization; failed reads use a
        // random message and never block the page.
        let nextMessage = MESSAGES[Math.floor(Math.random() * MESSAGES.length)];
        try {
          const memory = readMemory();
          if (memory.lastSessionAt) {
            const last = Date.parse(memory.lastSessionAt);
            if (!Number.isNaN(last)) {
              const days = Math.floor((Date.now() - last) / DAY_MS);
              if (days >= 0) nextMessage = pickByDays(days);
            }
          }
          writeMemory("lastSessionAt", new Date().toISOString());
        } catch {
          /* Optional memory unavailable: keep the random message. */
        }
        if (!active) return;
        client.assertActive();
        setMessage(nextMessage);
        timer = window.setTimeout(() => {
          if (!active) return;
          try { client.assertActive(); setVisibleClient(client); } catch { /* Session ended. */ }
        }, 800);
      } catch {
        // This is optional background work, not a user save action. The history
        // client retains any unconfirmed owner-bound operation; no blocking
        // alert or sign-in demand should interrupt authentication or navigation.
      }
    }

    void prepareWelcome();
    return () => {
      active = false;
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [client, ready]);

  const onCrisis = location === "/crisis" || location.startsWith("/crisis/");
  // Phase D13: suppress on the homepage so TglpNavbar is the only top-of-page
  // navigation surface there — this sticky banner otherwise stacks beneath the
  // navbar and reads as a second nav bar. Still shows on every other route.
  const onHome = location === "/";
  if (!ready || !visible || onCrisis || onHome) return null;

  const ctaHref = client?.owner && ready ? "/chat" : "/login";
  const accent = ACCENT_TOKENS[message.accent];

  const handleDismiss = () => {
    if (client?.owner) writeSession(`${DISMISS_KEY}:${client.owner}`, "true");
    setVisibleClient(null);
  };

  return (
    <div
      className="rl-bar"
      role="status"
      aria-live="polite"
      data-testid="banner-return-loop"
      style={{
        // v5.8.38: layer translucent accent over solid paper so content
        // scrolling under the sticky bar doesn't bleed through (was 18% alpha).
        background: `linear-gradient(${accent.bg}, ${accent.bg}), #FBF8F1`,
        borderBottom: `1px solid ${accent.border}`,
        color: accent.text,
        boxShadow: '0 2px 12px rgba(20, 38, 38, 0.08)',
      }}
    >
      <div className="rl-inner">
        <span
          className="rl-icon"
          aria-hidden="true"
          style={{ background: accent.icon }}
        >
          <Heart className="w-3.5 h-3.5" />
        </span>
        <p className="rl-msg">
          <span>{message.text} </span>
          <Link
            href={ctaHref}
            className="rl-link"
            data-testid="link-return-loop-continue"
            style={{ color: accent.text }}
          >
            <span>Continue your journey</span>
            <ArrowRight className="w-3.5 h-3.5 rl-link__arrow" aria-hidden="true" />
          </Link>
        </p>
        <button
          type="button"
          onClick={handleDismiss}
          className="rl-close"
          aria-label="Dismiss welcome back banner"
          data-testid="button-return-loop-dismiss"
          style={{ color: accent.text }}
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <style>{`
        .rl-bar {
          position: sticky;
          top: 0;
          width: 100%;
          z-index: 50;
          animation: rlSlideDown 380ms cubic-bezier(0.22, 0.9, 0.32, 1) both;
        }
        .rl-inner {
          max-width: 1100px;
          margin: 0 auto;
          padding: 0.55rem 1rem;
          display: flex;
          align-items: center;
          gap: 0.75rem;
        }
        .rl-icon {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 1.6rem;
          height: 1.6rem;
          border-radius: 50%;
          color: white;
          flex-shrink: 0;
        }
        .rl-msg {
          flex: 1;
          margin: 0;
          font-size: 0.9rem;
          line-height: 1.4;
        }
        .rl-link {
          display: inline-flex;
          align-items: center;
          gap: 0.25rem;
          font-weight: 600;
          text-decoration: underline;
          text-underline-offset: 3px;
          text-decoration-thickness: 1.5px;
        }
        .rl-link:hover .rl-link__arrow { transform: translateX(2px); }
        .rl-link__arrow { transition: transform 200ms ease; }
        .rl-link:focus-visible {
          outline: 3px solid #D4AF37;
          outline-offset: 3px;
          border-radius: 4px;
        }
        .rl-close {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 1.85rem;
          height: 1.85rem;
          border-radius: 8px;
          background: transparent;
          border: none;
          cursor: pointer;
          opacity: 0.7;
          transition: opacity 180ms ease, background-color 180ms ease;
          flex-shrink: 0;
        }
        .rl-close:hover {
          opacity: 1;
          background: rgba(0, 0, 0, 0.06);
        }
        .rl-close:focus-visible {
          outline: 3px solid #D4AF37;
          outline-offset: 2px;
          opacity: 1;
        }
        @keyframes rlSlideDown {
          from { transform: translateY(-100%); opacity: 0; }
          to   { transform: translateY(0);     opacity: 1; }
        }
        @media (prefers-reduced-motion: reduce) {
          .rl-bar { animation: none !important; }
          .rl-link__arrow, .rl-close { transition: none !important; }
          .rl-link:hover .rl-link__arrow { transform: none !important; }
        }
      `}</style>
    </div>
  );
}
