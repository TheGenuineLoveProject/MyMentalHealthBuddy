import { Link } from "wouter";
import { Info, LifeBuoy, ArrowRight } from "lucide-react";

// Shown at the bottom of every Wellness Library, Books, and Downloads page.
export default function EducationNotice() {
  return (
    <div className="mt-12 space-y-4">
      <aside
        className="rounded-2xl p-5 border border-border/60 bg-card text-sm text-muted-foreground"
        role="note"
        aria-label="About this content"
        data-testid="card-education-disclaimer"
      >
        <div className="flex items-start gap-3">
          <Info className="w-5 h-5 text-primary flex-shrink-0 mt-0.5" aria-hidden="true" />
          <p className="leading-relaxed">
            <strong className="text-foreground/90">Educational content only, not therapy or medical advice.</strong>{" "}
            MyMentalHealthBuddy offers emotional wellness education and self-reflection tools. It does not diagnose or
            treat any condition. If you need personalized care, please connect with a licensed mental health or medical
            professional.
          </p>
        </div>
      </aside>
      <aside
        className="rounded-2xl p-5 border border-rose-300/40 bg-rose-50/40 dark:bg-rose-950/20"
        role="complementary"
        aria-label="If you need urgent support"
        data-testid="card-crisis-routing"
      >
        <div className="flex items-start gap-3">
          <LifeBuoy className="w-5 h-5 text-rose-500 flex-shrink-0 mt-0.5" aria-hidden="true" />
          <div className="flex-1 text-sm text-foreground/90 leading-relaxed">
            <p className="mb-2">
              If you are in crisis or thinking about suicide, you do not have to wait. Call or text{" "}
              <a href="tel:988" className="font-semibold underline">988</a> (Suicide &amp; Crisis Lifeline, free, 24/7).
              Veterans: dial 988, then press 1. You can also text <strong>HOME</strong> to{" "}
              <a href="sms:741741" className="font-semibold underline">741741</a>. If you are in immediate danger, call 911.
            </p>
            <Link
              href="/crisis"
              className="inline-flex items-center gap-1 font-medium text-rose-600 dark:text-rose-300 hover:underline"
              data-testid="link-crisis-resources"
            >
              See crisis resources
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </aside>
    </div>
  );
}
