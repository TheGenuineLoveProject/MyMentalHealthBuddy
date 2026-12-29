// Friendly "Page not found" for unknown addresses. Tells search engines not to index it.
import { Link } from "wouter";
import { Helmet } from "react-helmet-async";
import { Home, Leaf, LifeBuoy } from "lucide-react";

const LINKS = [
  { href: "/", label: "Go to the home page", icon: Home, testId: "link-notfound-home" },
  { href: "/wellness-hub", label: "Open the Wellness Hub", icon: Leaf, testId: "link-notfound-wellness-hub" },
  { href: "/crisis", label: "Get crisis help now", icon: LifeBuoy, testId: "link-notfound-crisis" },
];

export default function PageNotFound() {
  return (
    <main className="min-h-[70vh] flex items-center justify-center px-6 py-16" data-testid="page-not-found">
      <Helmet>
        <title>Page not found - MyMentalHealthBuddy</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      <div
        className="w-full max-w-xl text-center rounded-3xl p-8 md:p-10 bg-white"
        style={{ border: "1px solid var(--glp-sage-20, #dfe8e1)" }}
      >
        <h1 className="text-2xl md:text-3xl font-bold mb-3" style={{ color: "var(--glp-sage-deep, #2d5a4a)" }} data-testid="text-not-found-title">
          Page not found
        </h1>
        <p className="mb-8 leading-relaxed" style={{ color: "var(--glp-ink, #2c3e50)" }}>
          We couldn't find that page. It may have moved, or the link may have a typo.
        </p>
        <ul className="flex flex-col gap-3">
          {LINKS.map(({ href, label, icon: Icon, testId }) => (
            <li key={href}>
              <Link
                href={href}
                className="flex items-center justify-center gap-2 rounded-full px-5 py-3 font-semibold transition-all hover:shadow-md"
                style={{ color: "var(--glp-sage-deep, #2d5a4a)", border: "1px solid var(--glp-sage-20, #dfe8e1)" }}
                data-testid={testId}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
                {label}
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-8 text-sm leading-relaxed" style={{ color: "var(--glp-ink, #2c3e50)" }}>
          If you are in crisis in the U.S., call or text <a href="tel:988" className="underline font-semibold">988</a>,
          or text HOME to <a href="sms:741741" className="underline font-semibold">741741</a>. In an emergency, call 911.
        </p>
      </div>
    </main>
  );
}
