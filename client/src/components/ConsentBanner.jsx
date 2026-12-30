import { useState, useEffect, useRef } from "react";
import "../styles/mobile-utility-controls.css";
import { Cookie, X, Settings, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  ANALYTICS_CONSENT_KEY,
  persistAnalyticsConsent,
} from "@/lib/analyticsConsent";

export default function ConsentBanner() {
  const [visible, setVisible] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const bannerRef = useRef(null);
  const previousSettings = useRef(false);
  useEffect(() => {
    if (!visible) return;
    if (showSettings !== previousSettings.current) {
      bannerRef.current?.querySelector(showSettings
        ? '[data-testid="button-close-settings"]'
        : '[data-testid="button-cookie-settings"]')?.focus();
    } else if (document.activeElement?.closest('[data-testid="accessibility-toolbar"], [data-testid="button-open-companion"], [data-testid="button-open-feedback"]')) {
      bannerRef.current?.querySelector("button")?.focus();
    }
    previousSettings.current = showSettings;
  }, [visible, showSettings]);
  const [preferences, setPreferences] = useState({
    essential: true,
    analytics: false,
    marketing: false
  });

  useEffect(() => {
    let consent = null;
    try {
      consent = localStorage.getItem(ANALYTICS_CONSENT_KEY);
    } catch {
      // Unavailable storage must not prevent consent controls rendering.
    }
    if (!consent) {
      const timer = setTimeout(() => setVisible(true), 1000);
      return () => clearTimeout(timer);
    }
  }, []);

  useEffect(() => {
    if (!visible) {
      document.body.style.paddingBottom = "";
      document.documentElement.style.scrollPaddingBottom = "";
      return;
    }
    const height = bannerRef.current?.offsetHeight || 96;
    document.body.style.paddingBottom = `${height + 8}px`;
    document.documentElement.style.scrollPaddingBottom = `${height + 8}px`;
    return () => {
      document.body.style.paddingBottom = "";
      document.documentElement.style.scrollPaddingBottom = "";
    };
  }, [visible, showSettings]);

  const saveConsent = (type) => {
    const consentData = {
      timestamp: new Date().toISOString(),
      type,
      preferences: type === "all" 
        ? { essential: true, analytics: true, marketing: true }
        : type === "essential"
        ? { essential: true, analytics: false, marketing: false }
        : preferences
    };
    try {
      persistAnalyticsConsent(consentData);
    } catch {
      setSaveError(true);
      return;
    }
    setSaveError(false);
    if (bannerRef.current?.contains(document.activeElement)) {
      document.querySelector('main a[href], main button:not([disabled])')?.focus();
    }
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div 
      ref={bannerRef}
      data-utility-consent=""
      onKeyDown={(event) => {
        if (event.key === "Escape" && showSettings) {
          event.stopPropagation();
          setShowSettings(false);
        }
      }}
      className="fixed bottom-0 left-0 right-0 z-50 max-w-[100vw] overflow-x-hidden p-3 md:p-6 bg-background border-t shadow-lg"
      style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
      role="dialog"
      aria-label="Cookie consent"
    >
      <div className="container mx-auto max-w-4xl">
        {saveError && (
          <p role="alert" className="mb-4 text-sm text-foreground">
            We could not save your preferences. Analytics is off for this page.
            Please try again before reloading; earlier saved preferences may
            apply after a reload.
          </p>
        )}
        {!showSettings ? (
          <div className="flex flex-col md:flex-row items-start md:items-center gap-2 md:gap-4">
            <div className="flex items-start gap-2 md:gap-3 flex-1">
              <Cookie className="w-5 h-5 md:w-6 md:h-6 text-primary mt-0.5 flex-shrink-0" />
              <div>
                <p className="text-sm text-foreground leading-snug">
                  We use cookies to improve your experience and analyze site usage. 
                  Essential cookies are always active.{" "}
                  <a href="/privacy" className="underline underline-offset-2" style={{ color: "#1a3a2a" }} aria-label="Learn more about our privacy and cookie practices">Learn more about our privacy practices</a>
                </p>
              </div>
            </div>
            <div className="cookie-consent-actions w-full md:w-auto max-w-full" style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "0.5rem" }}>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowSettings(true)}
                className="min-h-[44px] px-2 md:px-4 rounded-lg text-xs md:text-sm"
                data-testid="button-cookie-settings"
              >
                <Settings className="hidden md:inline w-4 h-4 mr-2" />
                Settings
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => saveConsent("essential")}
                className="min-h-[44px] px-2 md:px-4 rounded-lg text-xs md:text-sm"
                data-testid="button-essential-only"
              >
                Essential Only
              </Button>
              <Button
                size="sm"
                onClick={() => saveConsent("all")}
                className="min-h-[44px] px-2 md:px-4 rounded-lg text-xs md:text-sm"
                data-testid="button-accept-all"
              >
                <Check className="hidden md:inline w-4 h-4 mr-2" />
                Accept All
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-lg">Cookie Preferences</h3>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowSettings(false)}
                className="min-h-[44px] min-w-[44px] p-2 rounded-lg"
                aria-label="Close cookie preferences"
                data-testid="button-close-settings"
              >
                <X className="w-5 h-5" />
              </Button>
            </div>
            
            <div className="space-y-3">
              <label className="flex items-center justify-between p-3 border rounded-lg">
                <div>
                  <span className="font-medium">Essential</span>
                  <p className="text-sm text-muted-foreground">Required for the site to function</p>
                </div>
                <input type="checkbox" checked disabled className="h-5 w-5" />
              </label>
              
              <label className="flex items-center justify-between p-3 border rounded-lg cursor-pointer hover:bg-muted/50">
                <div>
                  <span className="font-medium">Analytics</span>
                  <p className="text-sm text-muted-foreground">Help us improve with usage data</p>
                </div>
                <input 
                  type="checkbox" 
                  checked={preferences.analytics}
                  onChange={(e) => setPreferences(p => ({ ...p, analytics: e.target.checked }))}
                  className="h-5 w-5"
                  data-testid="checkbox-analytics"
                />
              </label>
              
              <label className="flex items-center justify-between p-3 border rounded-lg cursor-pointer hover:bg-muted/50">
                <div>
                  <span className="font-medium">Marketing</span>
                  <p className="text-sm text-muted-foreground">Personalized recommendations</p>
                </div>
                <input 
                  type="checkbox" 
                  checked={preferences.marketing}
                  onChange={(e) => setPreferences(p => ({ ...p, marketing: e.target.checked }))}
                  className="h-5 w-5"
                  data-testid="checkbox-marketing"
                />
              </label>
            </div>
            
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => saveConsent("essential")}
                className="min-h-[44px] px-4 rounded-lg"
                data-testid="button-reject-optional"
              >
                Essential Only
              </Button>
              <Button
                onClick={() => saveConsent("custom")}
                className="min-h-[44px] px-4 rounded-lg"
                data-testid="button-save-preferences"
              >
                Save Preferences
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
