import { Link, useRoute } from "wouter";
import { ArrowLeft, ArrowRight, BookOpen, Library, Download, BookMarked, TriangleAlert, FileText } from "lucide-react";
import { SEO } from "@/components/SEO";
import PageNotFound from "@/pages/PageNotFound.jsx";
import EducationNotice from "@/components/learn/EducationNotice.jsx";
import { TOPICS, EVIDENCE_LEVELS, DOWNLOADS, findTopic, findConcept } from "@/content/library";
import { availableGuideFiles } from "@/lib/availableGuides";

const BADGE_CLASS = {
  research: "bg-emerald-100 text-emerald-950 dark:bg-emerald-900/40 dark:text-emerald-50",
  model: "bg-sky-100 text-sky-900 dark:bg-sky-900/40 dark:text-sky-100",
  debated: "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100",
  reflective: "bg-violet-100 text-violet-900 dark:bg-violet-900/40 dark:text-violet-100",
  philosophy: "bg-violet-100 text-violet-900 dark:bg-violet-900/40 dark:text-violet-100",
  emerging: "bg-sky-100 text-sky-900 dark:bg-sky-900/40 dark:text-sky-100",
};

const LINK_PILL = "inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-sm bg-primary/10 hover:bg-primary/20 text-primary cursor-pointer transition-colors no-underline";

// Renders **bold** and *italic* from the content file as React elements (no raw HTML).
export function RichText({ text }) {
  const parts = String(text || "").split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/g);
  return parts.map((part, i) => {
    if (part.length > 4 && part.startsWith("**") && part.endsWith("**")) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.length > 2 && part.startsWith("*") && part.endsWith("*")) return <em key={i}>{part.slice(1, -1)}</em>;
    return part;
  });
}

const plain = (text) => String(text || "").replace(/\*+/g, "");
const clip = (text, max = 158) => { const t = plain(text); return t.length > max ? t.slice(0, max - 1).replace(/\s+\S*$/, "") + "…" : t; };

export function EvidenceBadge({ level, withText = false }) {
  const info = EVIDENCE_LEVELS[level];
  if (!info) return null;
  return (
    <div className={withText ? "flex flex-col sm:flex-row sm:items-center gap-2" : "inline-flex"}>
      <span
        className={"inline-block text-xs font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full " + (BADGE_CLASS[level] || "")}
        data-testid={"badge-evidence-" + level}
      >
        {info.label}
      </span>
      {withText && <span className="text-sm text-muted-foreground">{info.text}</span>}
    </div>
  );
}

function CautionBox({ title, children, testId }) {
  return (
    <div className="rounded-2xl p-5 border border-amber-300/60 bg-amber-50/60 dark:bg-amber-950/20 mb-8" role="note" data-testid={testId}>
      <div className="flex items-start gap-3">
        <TriangleAlert className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" aria-hidden="true" />
        <div className="text-sm text-foreground/90 leading-relaxed">
          <p className="font-semibold mb-1">{title}</p>
          <p>{children}</p>
        </div>
      </div>
    </div>
  );
}

function Shell({ children }) {
  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-muted/30">
      <div className="container mx-auto px-4 py-16 max-w-4xl">{children}</div>
    </div>
  );
}

function BackLink({ href, children, testId = "link-back" }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2 text-primary hover:underline cursor-pointer mb-8 no-underline" data-testid={testId}>
      <ArrowLeft className="w-4 h-4" aria-hidden="true" />
      {children}
    </Link>
  );
}

export default function LearnLibraryIndex() {
  const total = TOPICS.reduce((n, t) => n + t.concepts.length, 0);
  return (
    <Shell>
      <SEO
        title="Wellness Library"
        description="Free, plain-language lessons on stress, thinking patterns, emotions, self-compassion, and meaning. Every lesson shows how strong the evidence is and lists its sources."
        canonicalUrl="/learn/library"
      />
      <BackLink href="/learn" testId="link-back-learn">Back to Learn &amp; Grow</BackLink>
      <header className="text-center mb-12">
        <p className="text-sm uppercase tracking-widest text-primary mb-4 flex items-center justify-center gap-2">
          <Library className="w-4 h-4" aria-hidden="true" />
          Free Wellness Library
        </p>
        <h1 className="text-4xl md:text-5xl font-serif mb-6" data-testid="text-library-title">Wellness Library</h1>
        <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
          {total} short lessons in {TOPICS.length} topics, drawn from psychology research and reflective traditions. Each
          lesson has a plain-language explanation, an everyday example, a journaling prompt, and its sources.
        </p>
      </header>

      <section className="mb-12 rounded-2xl p-6 bg-card border border-border/50" aria-labelledby="evidence-labels">
        <h2 id="evidence-labels" className="text-xl font-semibold mb-2">How to read the evidence labels</h2>
        <p className="text-sm text-muted-foreground mb-4">
          Not every idea has the same research behind it. Every lesson carries one of these labels so you know what you are reading.
        </p>
        <ul className="space-y-3">
          {Object.keys(EVIDENCE_LEVELS).map((key) => (
            <li key={key}><EvidenceBadge level={key} withText /></li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="library-topics">
        <h2 id="library-topics" className="sr-only">Topics</h2>
        <div className="grid md:grid-cols-2 gap-6 mb-12">
          {TOPICS.map((topic) => (
            <Link
              key={topic.slug}
              href={"/learn/library/" + topic.slug}
              className="block bg-card rounded-2xl p-6 border border-border/50 hover:border-primary/30 hover:shadow-md transition-all group cursor-pointer no-underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              data-testid={"card-topic-" + topic.slug}
            >
              <h3 className="text-xl font-semibold mb-2 text-foreground group-hover:text-primary transition-colors">{topic.title}</h3>
              <p className="text-muted-foreground text-sm mb-4">{topic.blurb}</p>
              <span className="text-primary text-sm flex items-center gap-1">
                {topic.concepts.length} lessons <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      <div className="grid md:grid-cols-2 gap-6">
        <Link href="/learn/downloads" className="block bg-card rounded-2xl p-6 border border-border/50 hover:border-primary/30 transition-all no-underline" data-testid="card-downloads">
          <Download className="w-6 h-6 text-primary mb-3" aria-hidden="true" />
          <h3 className="text-lg font-semibold mb-1 text-foreground">Free downloadable guides</h3>
          <p className="text-sm text-muted-foreground">Printable PDF slide guides that go with these lessons.</p>
        </Link>
        <Link href="/books" className="block bg-card rounded-2xl p-6 border border-border/50 hover:border-primary/30 transition-all no-underline" data-testid="card-books">
          <BookMarked className="w-6 h-6 text-primary mb-3" aria-hidden="true" />
          <h3 className="text-lg font-semibold mb-1 text-foreground">Recommended books</h3>
          <p className="text-sm text-muted-foreground">Well-regarded books for each topic, with plain (non-affiliate) links.</p>
        </Link>
      </div>

      <EducationNotice />
    </Shell>
  );
}

export function LearnTopicPage() {
  const [, params] = useRoute("/learn/library/:topic");
  const topic = params?.topic ? findTopic(params.topic) : null;
  if (!topic) return <PageNotFound />;
  return (
    <Shell>
      <SEO title={topic.title + " | Wellness Library"} description={clip(topic.blurb)} canonicalUrl={"/learn/library/" + topic.slug} />
      <BackLink href="/learn/library" testId="link-back-library">Back to the Wellness Library</BackLink>
      <header className="mb-10">
        <p className="text-sm uppercase tracking-widest text-primary mb-4 flex items-center gap-2">
          <BookOpen className="w-4 h-4" aria-hidden="true" />
          Wellness Library topic
        </p>
        <h1 className="text-3xl md:text-4xl lg:text-5xl font-serif mb-4 leading-tight" data-testid="text-topic-title">{topic.title}</h1>
        <p className="text-lg text-muted-foreground leading-relaxed">{topic.blurb}</p>
      </header>
      {topic.note && <CautionBox title="Before you begin" testId="card-topic-note">{topic.note}</CautionBox>}
      <ol className="space-y-4">
        {topic.concepts.map((concept, i) => (
          <li key={concept.slug}>
            <Link
              href={"/learn/library/" + topic.slug + "/" + concept.slug}
              className="block bg-card rounded-2xl p-6 border border-border/50 hover:border-primary/30 hover:shadow-md transition-all group no-underline"
              data-testid={"card-concept-" + concept.slug}
            >
              <div className="flex flex-wrap items-center gap-3 mb-2">
                <span className="text-xs text-muted-foreground">Lesson {i + 1}</span>
                <EvidenceBadge level={concept.evidence} />
              </div>
              <h2 className="text-xl font-semibold mb-2 text-foreground group-hover:text-primary transition-colors">{concept.title}</h2>
              <p className="text-sm text-muted-foreground">{plain(concept.summary)}</p>
            </Link>
          </li>
        ))}
      </ol>
      <p className="mt-8 text-sm">
        <Link href={"/books#" + topic.slug} className={LINK_PILL} data-testid="link-topic-books">
          <BookMarked className="w-4 h-4" aria-hidden="true" /> Books for this topic
        </Link>
      </p>
      <EducationNotice />
    </Shell>
  );
}

function Section({ title, children, testId }) {
  return (
    <section className="mb-10" data-testid={testId}>
      <h2 className="text-2xl font-serif mb-3">{title}</h2>
      {children}
    </section>
  );
}

export function LearnConceptPage() {
  const [, params] = useRoute("/learn/library/:topic/:concept");
  const found = params?.topic && params?.concept ? findConcept(params.topic, params.concept) : null;
  if (!found) return <PageNotFound />;
  const { topic, concept, index } = found;
  const path = "/learn/library/" + topic.slug + "/" + concept.slug;
  const prev = topic.concepts[index - 1];
  const next = topic.concepts[index + 1];
  const guides = DOWNLOADS.filter((d) => availableGuideFiles.has(d.file) && d.related.some((r) => r.href === path));
  const para = "text-base md:text-lg leading-relaxed text-foreground/90";
  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-muted/30">
      <SEO title={concept.title + " | " + topic.title} description={clip(concept.summary)} type="article" canonicalUrl={path} />
      <article className="container mx-auto px-4 py-16 max-w-3xl">
        <BackLink href={"/learn/library/" + topic.slug} testId="link-back-topic">Back to {topic.title}</BackLink>
        <header className="mb-8">
          <p className="text-sm uppercase tracking-widest text-primary mb-4 flex items-center gap-2">
            <Library className="w-4 h-4" aria-hidden="true" />
            Wellness Library · Lesson {index + 1} of {topic.concepts.length}
          </p>
          <h1 className="text-3xl md:text-4xl lg:text-5xl font-serif mb-5 leading-tight" data-testid="text-concept-title">{concept.title}</h1>
          <EvidenceBadge level={concept.evidence} withText />
        </header>

        {topic.note && <CautionBox title="Before you begin" testId="card-topic-note">{topic.note}</CautionBox>}
        {concept.safetyNote && <CautionBox title="Safety note" testId="card-safety-note">{concept.safetyNote}</CautionBox>}

        <Section title="What it is" testId="section-explanation"><p className={para}><RichText text={concept.explanation} /></p></Section>
        <Section title="An everyday example" testId="section-example"><p className={para}><RichText text={concept.example} /></p></Section>
        <Section title="Picture it this way" testId="section-metaphor"><p className={para}><RichText text={concept.metaphor} /></p></Section>
        <Section title="The idea in 60 seconds" testId="section-sixty">
          <blockquote className={"border-l-4 border-primary/40 pl-5 italic " + para}><RichText text={concept.sixtySeconds} /></blockquote>
        </Section>
        <Section title="Try this journaling prompt" testId="section-journal">
          <div className="rounded-2xl p-6 bg-card border border-primary/20">
            <p className={para}><RichText text={concept.journalPrompt} /></p>
            <p className="text-sm text-muted-foreground mt-3">Write only what feels okay to write today. You can stop at any time.</p>
          </div>
        </Section>

        <Section title="Where this comes from" testId="section-sources">
          <p className="text-sm md:text-base text-muted-foreground mb-3 leading-relaxed">{concept.evidenceSummary}</p>
          <ul className="list-disc pl-5 space-y-1 text-sm text-muted-foreground">
            {concept.sources.map((s) => (
              <li key={s.label}>
                {s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer" className="underline">{s.label}</a> : s.label}
              </li>
            ))}
          </ul>
        </Section>

        {guides.length > 0 && (
          <div className="mb-10 flex flex-wrap gap-2" data-testid="section-related-guides">
            {guides.map((g) => (
              <Link key={g.slug} href="/learn/downloads" className={LINK_PILL}>
                <FileText className="w-4 h-4" aria-hidden="true" /> Free guide: {g.title}
              </Link>
            ))}
          </div>
        )}

        <nav className="flex flex-wrap justify-between gap-3 pt-8 border-t border-border/40" aria-label="More lessons in this topic">
          {prev ? (
            <Link href={"/learn/library/" + topic.slug + "/" + prev.slug} className={LINK_PILL} data-testid="link-prev-concept">
              <ArrowLeft className="w-4 h-4" aria-hidden="true" /> {prev.title}
            </Link>
          ) : <span />}
          {next ? (
            <Link href={"/learn/library/" + topic.slug + "/" + next.slug} className={LINK_PILL} data-testid="link-next-concept">
              {next.title} <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          ) : (
            <Link href="/learn/library" className={LINK_PILL} data-testid="link-library-home">
              All topics <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          )}
        </nav>

        <EducationNotice />
      </article>
    </div>
  );
}
