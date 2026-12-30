import { Link } from "wouter";
import { ArrowLeft, Phone, Shield } from "lucide-react";
import SEO from "../components/SEO";
import SafetyFooter from "../components/ui/ReflectionFooter";
import CrisisNotice from "@/components/CrisisNotice.jsx";
import { CRISIS_COPY } from "@shared/crisisCopy.mjs";

const CRISIS_ROWS = [
  {
    who: "Anyone in the US who is struggling or in crisis",
    how: "In crisis or thinking about suicide? Call or text 988 (Suicide & Crisis Lifeline, US). In an emergency, call 911. Chat at 988lifeline.org.",
    when: "24/7",
  },
  {
    who: "Spanish speakers",
    how: "Call 988 and press 2, or text AYUDA to 988",
    when: "24/7",
  },
  {
    who: "People who prefer texting",
    how: "Or text HOME to 741741 (Crisis Text Line).",
    when: "24/7",
  },
  {
    who: "Veterans, service members, and their loved ones",
    how: "Veterans Crisis Line: dial 988, then press 1, or text 838255",
    when: "24/7",
  },
  {
    who: "LGBTQ+ young people (and anyone worried about them)",
    how: "The Trevor Project: call 1-866-488-7386, or text START to 678-678",
    when: "24/7",
  },
  {
    who: "Immediate danger or a medical emergency",
    how: "Call 911 or go to your nearest emergency room",
    when: "24/7",
  },
];

export default function SafetyPage() {
  return (
    <div className="min-h-screen bg-[var(--glp-paper,#F7F4EE)]">
      <SEO
        title="Safety & Wellness Boundaries - MyMentalHealthBuddy"
        description="What MyMentalHealthBuddy can and can't do, where to get help right now, and how crisis messages are handled."
      />
      <div className="max-w-3xl mx-auto px-4 py-12">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm mb-6"
          style={{ color: "var(--glp-sage-deep, #1a3a2a)" }}
          data-testid="link-back-safety"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Home
        </Link>

        <header className="mb-10">
          <div className="flex items-center gap-4">
            <Shield className="w-8 h-8" style={{ color: "var(--glp-sage-deep, #1a3a2a)" }} />
            <div>
              <h1 className="text-3xl font-serif font-bold" data-testid="text-safety-title">
                Safety & Wellness Boundaries
              </h1>
              <p className="mt-2 text-base">Your wellbeing comes first.</p>
            </div>
          </div>
          <p className="mt-4 leading-relaxed">
            This page explains what MyMentalHealthBuddy can and can't do, where to get help right now,
            and how we handle messages that suggest you may be in crisis.
          </p>
          <div className="mt-4"><CrisisNotice /></div>
        </header>

        <section className="rounded-2xl p-6 mb-8 border" data-testid="section-emergency">
          <div className="flex items-start gap-3 mb-4">
            <Phone className="w-5 h-5 mt-1" />
            <h2 className="text-xl font-semibold">If you need help right now</h2>
          </div>
          <p className="mb-4 leading-relaxed">
            If you are in crisis, thinking about suicide, or thinking about hurting yourself, please
            reach out to a person trained to help. You don't have to be sure, and you don't have to be
            in danger, to reach out.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr>
                  <th className="py-2 pr-3">Who it's for</th>
                  <th className="py-2 pr-3">How to reach them</th>
                  <th className="py-2">When</th>
                </tr>
              </thead>
              <tbody>
                {CRISIS_ROWS.map((row) => (
                  <tr key={row.who} className="border-t align-top">
                    <td className="py-3 pr-3 font-medium">{row.who}</td>
                    <td className="py-3 pr-3">{row.how}</td>
                    <td className="py-3">{row.when}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4">
            If you are outside the United States, contact your local emergency number or a local crisis line.
          </p>
          <p className="mt-2">
            You can also find these and more resources on our{" "}
            <Link href="/crisis" className="underline">Crisis Resources page</Link>.
          </p>
        </section>

        <section className="mb-8">
          <h2 className="text-xl font-semibold mb-3">What MyMentalHealthBuddy is</h2>
          <p className="mb-3 leading-relaxed">
            MyMentalHealthBuddy is an educational wellness companion. It offers gentle tools for
            reflection and self-care, such as:
          </p>
          <ul className="list-disc pl-6 space-y-1">
            <li>mood check-ins and journaling</li>
            <li>breathing, grounding, and mindfulness practices</li>
            <li>reflection prompts inspired by approaches like CBT, DBT skills, ACT, and self-compassion</li>
            <li>Lumi, an AI companion you can talk with</li>
          </ul>
          <p className="mt-3 leading-relaxed">
            It is here to support small, kind steps at your own pace. You choose what to try, and you
            can pause or stop anytime.
          </p>
        </section>

        <section className="mb-8">
          <h2 className="text-xl font-semibold mb-3">What MyMentalHealthBuddy is not</h2>
          <ul className="list-disc pl-6 space-y-2">
            <li><strong>It is not therapy.</strong> Lumi is an AI, not a licensed therapist, counselor, or doctor.</li>
            <li><strong>It is not a diagnosis.</strong> It cannot tell you whether you have a mental health condition, and it cannot recommend medication.</li>
            <li><strong>It is not for emergencies.</strong> It cannot call for help for you, monitor you, or respond in real time the way a trained crisis counselor can.</li>
            <li><strong>It is not a replacement for professional care.</strong> If something feels heavy, ongoing, or hard to manage alone, a qualified mental health professional can help.</li>
          </ul>
          <p className="mt-3">MyMentalHealthBuddy is designed for adults aged 18 and older.</p>
        </section>

        <section className="mb-8">
          <h2 className="text-xl font-semibold mb-3">Crisis protocol</h2>
          <p className="mb-3 leading-relaxed">
            A crisis referral starts when a chat message matches known crisis language, or when a mood check-in answer indicates thoughts of self-harm. Lumi then stops the usual conversation, shows a supportive message, and points to referral resources. Lumi does not contact emergency services.
          </p>
          <p className="mb-3 leading-relaxed">
            In crisis or thinking about suicide? Call or text 988 (Suicide & Crisis Lifeline, US). In an emergency, call 911. Or text HOME to 741741 (Crisis Text Line). The <Link href="/crisis" className="underline">crisis resources page</Link> lists more options.
          </p>
          <h2 className="text-xl font-semibold mb-3">How the AI handles crisis messages</h2>
          <p className="mb-3">We want to be honest about how this works.</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>When you write to Lumi, your message is checked for words and phrases that may suggest a crisis, such as thoughts of suicide or self-harm.</li>
            <li>If a message matches, Lumi stops the usual conversation and shows a caring message with crisis resources. {CRISIS_COPY} It does not try to handle the crisis itself.</li>
            <li>This check is not perfect. It looks for known words and phrases, so it can miss messages that describe distress in indirect ways, with misspellings, in slang, or in another language such as Spanish. It can also sometimes show crisis resources when you didn't need them.</li>
            <li>Because of this, please don't rely on the app to notice when you're in crisis. If you are struggling, please use the resources above, even if Lumi doesn't suggest them.</li>
          </ul>
          <p className="mt-3 leading-relaxed">
            If a practice or conversation brings up difficult feelings, it's okay to stop, step away,
            and reach out to someone you trust or to a crisis line.
          </p>
        </section>

        <section className="mb-8">
          <h2 className="text-xl font-semibold mb-3">Gentle steps if things feel like too much</h2>
          <p className="mb-3">These are optional and are not a substitute for getting help.</p>
          <ol className="list-decimal pl-6 space-y-2">
            <li><strong>Pause.</strong> Put both feet on the floor and notice where you are.</li>
            <li><strong>Breathe slowly.</strong> Breathe out a little longer than you breathe in, a few times.</li>
            <li><strong>Reach out.</strong> Contact someone you trust, or one of the crisis resources above.</li>
            <li><strong>Make your space safer.</strong> If you have access to things that could harm you, consider moving away from them or asking someone to help keep them safe.</li>
          </ol>
        </section>

        <section className="mb-8">
          <h2 className="text-xl font-semibold mb-3">Privacy reminders</h2>
          <ul className="list-disc pl-6 space-y-2">
            <li>Your journal and mood entries are private to your account. We do not use them for advertising, and we do not sell them.</li>
            <li>When you use an AI feature, the relevant parts of what you write are sent to our AI provider (OpenAI) so it can generate a reply.</li>
            <li>Please avoid sharing information you wouldn't want stored, such as other people's private details.</li>
            <li>If you share a device, sign out when you're done.</li>
            <li>You can export your data or request deletion of your account from your account settings.</li>
            <li>Read more in our <Link href="/privacy" className="underline">Privacy Policy</Link>.</li>
          </ul>
        </section>

        <section className="mb-8">
          <h2 className="text-xl font-semibold mb-3">Questions</h2>
          <p>
            If you have questions about safety or privacy, visit our{" "}
            <Link href="/support" className="underline">Support page</Link>.
          </p>
          <p className="mt-4 italic">
            MyMentalHealthBuddy provides educational wellness tools. It is not medical advice, therapy, or a crisis service.
          </p>
        </section>

        <SafetyFooter variant="prominent" />
      </div>
    </div>
  );
}
