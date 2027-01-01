import { useLayoutEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { ArrowRight, Shield, Heart, Sparkles, Check, Mail, Lock, User as UserIcon, Loader2 } from "lucide-react";
import SEO from "../components/SEO";
import { apiRequest } from "../lib/queryClient";
import { useToast } from "../hooks/use-toast";
import { useAuth } from "../context/AuthContext.jsx";
import { recordFunnelEvent } from "@/lib/funnel";
import LumiMascotImage from "../components/lumi/LumiMascotImage.jsx";
import { checkoutPath, readPendingPlan } from "@/lib/pendingPlan";
import ProCheckoutContext from "@/components/ProCheckoutContext";
import { authPathWithPlan } from "@/lib/proCheckoutCopy";
import { trackProjectEvent } from "../lib/projectAnalytics.js";

export default function Register() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { login } = useAuth();
  const [form, setForm] = useState({ name: "", email: "", password: "", confirmPassword: "", birthDate: "", healthDataConsent: false, acceptedAgeAndTerms: false });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  useLayoutEffect(() => {
    const reset = () => window.scrollTo(0, 0);
    reset();
    const frame = requestAnimationFrame(reset);
    const timer = window.setTimeout(reset, 50);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, []);

  const benefits = [
    "AI-guided wellness reflection companion",
    "Private mood tracking & analytics",
    "Secure personal journaling",
    "Crisis resources when you need them"
  ];

  function validate() {
    const e = {};
    if (!form.name || form.name.trim().length < 2) e.name = "Please enter your name (2+ characters).";
    if (!form.email || !/^\S+@\S+\.\S+$/.test(form.email)) e.email = "Please enter a valid email address.";
    if (!form.password || form.password.length < 8) e.password = "Password must be at least 8 characters.";
    if (form.password !== form.confirmPassword) e.confirmPassword = "Passwords do not match.";
    if (!form.birthDate) e.birthDate = "Enter your birth date.";
    else {
      const born = new Date(`${form.birthDate}T00:00:00Z`);
      const now = new Date();
      let age = now.getUTCFullYear() - born.getUTCFullYear();
      const monthDelta = now.getUTCMonth() - born.getUTCMonth();
      if (monthDelta < 0 || (monthDelta === 0 && now.getUTCDate() < born.getUTCDate())) age -= 1;
      if (!(age >= 18)) e.birthDate = "MyMentalHealthBuddy is for adults 18 and older. We cannot create an account from this birth date. If you need support, a trusted adult or local crisis resources can help.";
    }
    if (!form.healthDataConsent) e.healthDataConsent = "Please agree to the storage of journal, mood, and chat information.";
    if (!form.acceptedAgeAndTerms) e.acceptedAgeAndTerms = "Confirm that you are 18 or older and agree to the Terms and Privacy Policy.";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function onSubmit(ev) {
    ev.preventDefault();
    if (!validate() || submitting) return;
    setSubmitting(true);
    try {
      const data = await apiRequest("POST", "/api/auth/register", {
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        password: form.password,
        confirmPassword: form.confirmPassword,
        acceptedAgeAndTerms: form.acceptedAgeAndTerms === true,
        birthDate: form.birthDate,
        healthDataConsent: form.healthDataConsent === true,
      });
      if (!data || data?.ok === false) {
        const msg = data?.error || data?.message || "Could not create account. Please try again.";
        toast({ title: "Sign up failed", description: msg, variant: "destructive" });
        setSubmitting(false);
        return;
      }
      recordFunnelEvent("signup");
      trackProjectEvent("signup_complete");
      login(data?.token, data?.user);
      toast({ title: "Welcome to MyMentalHealthBuddy", description: "Your account is ready. Let's begin." });
      try { sessionStorage.setItem("mmhb:just_signed_up", "true"); } catch { /* noop */ }
      const pending = readPendingPlan();
      setLocation(pending ? checkoutPath(pending) : "/onboarding");
    } catch (err) {
      const raw = err?.message || "";
      let msg = raw;
      const m = raw.match(/^\d+:\s*(.*)$/);
      if (m) {
        try {
          const parsed = JSON.parse(m[1]);
          msg = parsed?.error || parsed?.message || m[1];
        } catch { msg = m[1]; }
      }
      toast({
        title: "Sign up failed",
        description: msg || "Network error. Please try again in a moment.",
        variant: "destructive",
      });
      setSubmitting(false);
    }
  }

  function set(k, v) { setForm((f) => ({ ...f, [k]: v })); }

  return (
    <>
      <SEO
        title="Create Account - MyMentalHealthBuddy"
        description="Create your free account. Mood tracking, journaling, reflection prompts, and AI chat — no credit card required."
        noindex
      />
      <div className="min-h-screen overflow-x-hidden relative flex items-start sm:items-center justify-center" style={{ background: 'var(--glp-paper)', padding: '2rem 1.5rem' }}>
        <div className="absolute -top-24 -left-24 w-[500px] h-[500px] rounded-full animate-pulse" style={{ background: 'radial-gradient(circle, var(--glp-sage-30), transparent 70%)' }} aria-hidden="true" />
        <div className="absolute bottom-0 -right-24 w-[450px] h-[450px] rounded-full animate-pulse" style={{ background: 'radial-gradient(circle, var(--glp-rose-20), transparent 70%)', animationDelay: '1s' }} aria-hidden="true" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] rounded-full" style={{ background: 'radial-gradient(circle, var(--glp-gold-30), transparent 60%)' }} aria-hidden="true" />

        <div className="relative z-10 w-full max-w-md animate-fade-in-up" style={{ maxWidth: '28rem' }}>
          <div className="text-center" style={{ marginBottom: '1.25rem' }}>
            <Link href="/" className="inline-flex items-center group" style={{ gap: '0.75rem' }}>
              <span
                aria-hidden="true"
                className="w-20 h-20 flex items-center justify-center transition-all group-hover:scale-105"
                style={{ background: 'radial-gradient(circle at 50% 55%, var(--glp-sage-15) 0%, var(--glp-sage-10) 38%, transparent 72%)', overflow: 'visible' }}
                data-testid="img-register-logo"
              >
                <LumiMascotImage
                  size={72}
                  animation="float"
                  decorative
                  data-testid="lumi-register"
                />
              </span>
              <span className="text-lg font-bold tracking-tight" style={{ color: 'var(--glp-sage-deep)' }}>MyMentalHealthBuddy</span>
            </Link>
          </div>

          <ProCheckoutContext />
          <form
            onSubmit={onSubmit}
            noValidate
            className="rounded-3xl shadow-2xl"
            style={{ background: 'var(--glp-white, #FFFFFF)', border: '1px solid var(--glp-sage-15)', borderRadius: '1.5rem', padding: '1.75rem', boxShadow: '0 22px 55px rgba(31, 71, 51, 0.12)' }}
            data-testid="form-register"
          >
            <div className="text-center" style={{ marginBottom: '1rem' }}>
              <h1 className="text-2xl font-bold font-display" style={{ color: 'var(--glp-sage-deep)', marginBottom: '0.25rem' }} data-testid="text-register-title">
                Create Your Account
              </h1>
              <p className="text-sm" style={{ color: 'var(--glp-sage)' }}>Free to start. No credit card required.</p>
            </div>

            <div style={{ background: 'var(--glp-sage-10)', border: '1px solid var(--glp-sage-20)', marginBottom: '1rem', padding: '0.85rem', borderRadius: '0.75rem' }}>
              <ul style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {benefits.map((benefit, i) => (
                  <li key={i} className="flex items-center text-sm" style={{ color: 'var(--glp-sage-deep)', gap: '0.5rem' }}>
                    <div className="w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: 'var(--glp-sage-20)' }}>
                      <Check className="w-3 h-3" style={{ color: 'var(--glp-sage-deep)' }} aria-hidden="true" />
                    </div>
                    <span>{benefit}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <label className="block">
                <span className="sr-only">Your name</span>
                <div className="relative">
                  <UserIcon className="absolute w-4 h-4" style={{ color: 'var(--glp-sage)', left: '0.85rem', top: '50%', transform: 'translateY(-50%)' }} aria-hidden="true" />
                  <input
                    type="text"
                    autoComplete="name"
                    required
                    placeholder="Your name"
                    value={form.name}
                    onChange={(e) => set("name", e.target.value)}
                    className="w-full text-sm focus:outline-none focus:ring-2"
                    style={{ background: 'var(--glp-paper)', border: '1px solid var(--glp-sage-20)', color: 'var(--glp-sage-deep)', width: '100%', padding: '0.7rem 0.75rem 0.7rem 2.5rem', borderRadius: '0.75rem' }}
                    data-testid="input-name"
                    aria-invalid={!!errors.name}
                    aria-describedby={errors.name ? "err-name" : undefined}
                  />
                </div>
                {errors.name && <p id="err-name" className="text-xs" style={{ color: '#b13c3c', marginTop: '0.25rem' }} data-testid="error-name">{errors.name}</p>}
              </label>

              <label className="block">
                <span className="sr-only">Email address</span>
                <div className="relative">
                  <Mail className="absolute w-4 h-4" style={{ color: 'var(--glp-sage)', left: '0.85rem', top: '50%', transform: 'translateY(-50%)' }} aria-hidden="true" />
                  <input
                    type="email"
                    autoComplete="email"
                    required
                    placeholder="you@email.com"
                    value={form.email}
                    onChange={(e) => set("email", e.target.value)}
                    className="w-full text-sm focus:outline-none focus:ring-2"
                    style={{ background: 'var(--glp-paper)', border: '1px solid var(--glp-sage-20)', color: 'var(--glp-sage-deep)', width: '100%', padding: '0.7rem 0.75rem 0.7rem 2.5rem', borderRadius: '0.75rem' }}
                    data-testid="input-email"
                    aria-invalid={!!errors.email}
                    aria-describedby={errors.email ? "err-email" : undefined}
                  />
                </div>
                {errors.email && <p id="err-email" className="text-xs" style={{ color: '#b13c3c', marginTop: '0.25rem' }} data-testid="error-email">{errors.email}</p>}
              </label>

              <label className="block">
                <span className="sr-only">Create a password</span>
                <div className="relative">
                  <Lock className="absolute w-4 h-4" style={{ color: 'var(--glp-sage)', left: '0.85rem', top: '50%', transform: 'translateY(-50%)' }} aria-hidden="true" />
                  <input
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    placeholder="Create a password (8+ characters)"
                    value={form.password}
                    onChange={(e) => set("password", e.target.value)}
                    className="w-full text-sm focus:outline-none focus:ring-2"
                    style={{ background: 'var(--glp-paper)', border: '1px solid var(--glp-sage-20)', color: 'var(--glp-sage-deep)', width: '100%', padding: '0.7rem 0.75rem 0.7rem 2.5rem', borderRadius: '0.75rem' }}
                    data-testid="input-password"
                    aria-invalid={!!errors.password}
                    aria-describedby={errors.password ? "err-password" : undefined}
                  />
                </div>
                {errors.password && <p id="err-password" className="text-xs" style={{ color: '#b13c3c', marginTop: '0.25rem' }} data-testid="error-password">{errors.password}</p>}
              </label>

              <label className="block">
                <span className="sr-only">Confirm password</span>
                <div className="relative">
                  <Lock className="absolute w-4 h-4" style={{ color: 'var(--glp-sage)', left: '0.85rem', top: '50%', transform: 'translateY(-50%)' }} aria-hidden="true" />
                  <input
                    type="password"
                    autoComplete="new-password"
                    required
                    placeholder="Confirm password"
                    value={form.confirmPassword}
                    onChange={(e) => set("confirmPassword", e.target.value)}
                    className="w-full text-sm focus:outline-none focus:ring-2"
                    style={{ background: 'var(--glp-paper)', border: '1px solid var(--glp-sage-20)', color: 'var(--glp-sage-deep)', width: '100%', padding: '0.7rem 0.75rem 0.7rem 2.5rem', borderRadius: '0.75rem' }}
                    data-testid="input-confirm-password"
                    aria-invalid={!!errors.confirmPassword}
                    aria-describedby={errors.confirmPassword ? "err-confirm" : undefined}
                  />
                </div>
                {errors.confirmPassword && <p id="err-confirm" className="text-xs" style={{ color: '#b13c3c', marginTop: '0.25rem' }} data-testid="error-confirm-password">{errors.confirmPassword}</p>}
              </label>
            </div>

            <label className="block text-sm" style={{ color: 'var(--glp-sage-deep)', marginTop: '1rem' }}>
              Birth date
              <input
                type="date"
                value={form.birthDate}
                onChange={(e) => set("birthDate", e.target.value)}
                data-testid="input-birth-date"
                aria-invalid={!!errors.birthDate}
                style={{ display: 'block', width: '100%', marginTop: '0.35rem', padding: '0.7rem 0.75rem', borderRadius: '0.75rem', border: '1px solid var(--glp-sage-20)' }}
              />
            </label>
            {errors.birthDate && <p className="text-xs" style={{ color: '#b13c3c', marginTop: '0.25rem' }} data-testid="error-birth-date">{errors.birthDate}</p>}

            <label className="flex items-start gap-2 text-sm" style={{ color: 'var(--glp-sage-deep)', marginTop: '1rem' }}>
              <input
                type="checkbox"
                checked={form.healthDataConsent}
                onChange={(e) => set("healthDataConsent", e.target.checked)}
                data-testid="checkbox-health-data"
                style={{ marginTop: '0.2rem', width: '1.15rem', height: '1.15rem', minHeight: '1.15rem', flexShrink: 0 }}
              />
              <span>I agree that MyMentalHealthBuddy may store my journal, mood, and chat information to provide the service. This is optional health-related information, and I can delete it later.</span>
            </label>
            {errors.healthDataConsent && <p className="text-xs" style={{ color: '#b13c3c', marginTop: '0.25rem' }} data-testid="error-health-data">{errors.healthDataConsent}</p>}

            <label className="flex items-start gap-2 text-sm" style={{ color: 'var(--glp-sage-deep)', marginTop: '1rem' }}>
              <input
                type="checkbox"
                checked={form.acceptedAgeAndTerms}
                onChange={(e) => set("acceptedAgeAndTerms", e.target.checked)}
                data-testid="checkbox-age-terms"
                aria-invalid={!!errors.acceptedAgeAndTerms}
                aria-describedby={errors.acceptedAgeAndTerms ? "err-age-terms" : undefined}
                style={{ marginTop: '0.2rem', width: '1.15rem', height: '1.15rem', minHeight: '1.15rem', flexShrink: 0 }}
              />
              <span>
                I am 18 or older and agree to the{" "}
                <Link href="/terms" className="underline">Terms</Link>
                {" "}and{" "}
                <Link href="/privacy" className="underline">Privacy Policy</Link>
              </span>
            </label>
            {errors.acceptedAgeAndTerms && <p id="err-age-terms" className="text-xs" style={{ color: '#b13c3c', marginTop: '0.25rem' }} data-testid="error-age-terms">{errors.acceptedAgeAndTerms}</p>}

            <button
              type="submit"
              disabled={submitting}
              className="w-full btn-premium hover-glow-gold flex items-center justify-center text-lg font-semibold disabled:opacity-60 disabled:cursor-not-allowed"
              style={{ width: '100%', marginTop: '1.25rem', padding: '0.95rem 1.5rem', minHeight: '56px', borderRadius: '0.75rem', gap: '0.75rem' }}
              data-testid="button-register"
            >
              {submitting ? <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> : <Sparkles className="w-5 h-5" aria-hidden="true" />}
              <span>{submitting ? "Creating your account…" : "Create Account"}</span>
              {!submitting && <ArrowRight className="w-5 h-5" aria-hidden="true" />}
            </button>

            <div style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <div className="flex items-center text-sm" style={{ color: 'var(--glp-sage)', gap: '0.75rem' }}>
                <Shield className="w-4 h-4 flex-shrink-0" style={{ color: 'var(--glp-sage-deep)' }} />
                <span>Choose what you share.</span>
              </div>
              <div className="flex items-center text-sm" style={{ color: 'var(--glp-sage)', gap: '0.75rem' }}>
                <Heart className="w-4 h-4 flex-shrink-0" style={{ color: 'var(--glp-sage-deep)' }} />
                <span>Review the Privacy Policy before sharing personal information.</span>
              </div>
            </div>

            <div className="text-center" style={{ borderTop: '1px solid var(--glp-sage-20)', marginTop: '1rem', paddingTop: '1rem' }}>
              <p className="text-sm" style={{ color: 'var(--glp-sage)' }}>
                Already have an account?{" "}
                <Link href={authPathWithPlan("/login", typeof window !== "undefined" ? window.location.search : "")} className="font-semibold transition-colors" style={{ color: 'var(--glp-sage-deep)' }}
                  data-testid="link-login"
                >
                  Sign in
                </Link>
              </p>
            </div>
          </form>

          <p className="text-center text-xs" style={{ color: 'var(--glp-sage)', marginTop: '1.5rem' }}>
            By creating an account, you agree to our{" "}
            <Link href="/terms" className="underline">Terms of Service</Link>{" "}
            and{" "}
            <Link href="/privacy" className="underline">Privacy Policy</Link>
          </p>
        </div>
      </div>
    </>
  );
}
