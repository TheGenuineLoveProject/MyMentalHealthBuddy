import { Fragment, type ReactNode } from "react";
import { Link } from "wouter";
import { ArrowLeft } from "lucide-react";
import SEO from "@/components/SEO";
import { CONTACT_EMAIL, type LegalDoc } from "@/legal/legalContent";

// Renders **bold**, [label](/path or https://...), and {{CONTACT_EMAIL}} inside legal text.
function renderInline(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)]+)\)|\{\{CONTACT_EMAIL\}\}/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    if (match[1] !== undefined) {
      nodes.push(<strong key={key++}>{renderInline(match[1])}</strong>);
    } else if (match[2] !== undefined && match[3] !== undefined) {
      const href = match[3];
      nodes.push(
        href.startsWith("/")
          ? <Link key={key++} href={href} className="underline font-medium">{match[2]}</Link>
          : <a key={key++} href={href} className="underline font-medium" target="_blank" rel="noopener noreferrer">{match[2]}</a>
      );
    } else {
      nodes.push(
        CONTACT_EMAIL.includes("@")
          ? <a key={key++} href={`mailto:${CONTACT_EMAIL}`} className="underline font-medium">{CONTACT_EMAIL}</a>
          : <Fragment key={key++}>{CONTACT_EMAIL}</Fragment>
      );
    }
    last = pattern.lastIndex;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

const cardStyle = { background: "var(--glp-white, #FFFFFF)", border: "1px solid var(--glp-sage-20, #DCE6DF)" };

export default function LegalDocument({ doc }: { doc: LegalDoc }) {
  return (
    <div className="min-h-screen" style={{ background: "var(--glp-paper, #F7F4EE)" }} data-testid={`legal-${doc.key}`}>
      <SEO title={doc.seoTitle} description={doc.seoDescription} />
      <main className="max-w-3xl mx-auto px-4 py-10 md:py-14" style={{ color: "var(--glp-ink, #1F2D2A)" }}>
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm font-medium mb-8 hover:opacity-80"
          style={{ color: "var(--glp-sage-deep, #3F6B5E)" }}
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to Home</span>
        </Link>

        <header className="mb-8">
          <h1 className="text-3xl md:text-4xl font-bold mb-2" style={{ color: "var(--glp-sage-deep, #3F6B5E)" }}>{doc.title}</h1>
          <p className="text-sm" style={{ opacity: 0.8 }}>Last updated: {doc.updated}</p>
        </header>

        <section className="rounded-2xl p-6 mb-8 shadow-sm" style={cardStyle} aria-labelledby={`${doc.key}-summary`}>
          <h2 id={`${doc.key}-summary`} className="text-xl font-semibold mb-3">{doc.summaryTitle}</h2>
          <ul className="list-disc pl-5 space-y-2 text-base leading-relaxed">
            {doc.summary.map((item, i) => <li key={i}>{renderInline(item)}</li>)}
          </ul>
        </section>

        <div className="space-y-8 text-base leading-relaxed">
          {doc.sections.map((section) => (
            <section key={section.id} id={section.id} className="scroll-mt-24">
              <h2 className="text-xl font-semibold mb-3" style={{ color: "var(--glp-sage-deep, #3F6B5E)" }}>{section.heading}</h2>
              {(section.paragraphs ?? []).map((p, i) => <p key={`p${i}`} className="mb-3">{renderInline(p)}</p>)}
              {section.bullets && (
                <ul className="list-disc pl-5 space-y-2 mb-3">
                  {section.bullets.map((b, i) => <li key={`b${i}`}>{renderInline(b)}</li>)}
                </ul>
              )}
              {(section.after ?? []).map((p, i) => <p key={`a${i}`} className="mb-3">{renderInline(p)}</p>)}
            </section>
          ))}
        </div>

        <nav className="mt-12 pt-6 flex flex-wrap gap-4 text-sm" style={{ borderTop: "1px solid var(--glp-sage-20, #DCE6DF)" }} aria-label="Legal pages">
          <Link href="/terms" className="underline">Terms of Use</Link>
          <Link href="/privacy" className="underline">Privacy Policy</Link>
          <Link href="/refund" className="underline">Refund Policy</Link>
          <Link href="/crisis" className="underline">Crisis resources</Link>
        </nav>
      </main>
    </div>
  );
}
