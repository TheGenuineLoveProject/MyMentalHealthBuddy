import { Link } from "wouter";
import { ArrowLeft, BookMarked, ExternalLink, Info } from "lucide-react";
import { SEO } from "@/components/SEO";
import EducationNotice from "@/components/learn/EducationNotice.jsx";
import { BOOKS, TOPICS } from "@/content/library";

export default function BooksPage() {
  const groups = TOPICS.map((topic) => ({ topic, books: BOOKS.filter((b) => b.topic === topic.slug) })).filter((g) => g.books.length > 0);
  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-muted/30">
      <SEO
        title="Recommended Books"
        description="Well-regarded books on stress, CBT, DBT, ACT, trauma, self-compassion, philosophy, and meaning. Plain links, not affiliate links."
        canonicalUrl="/books"
      />
      <div className="container mx-auto px-4 py-16 max-w-4xl">
        <Link href="/learn/library" className="inline-flex items-center gap-2 text-primary hover:underline cursor-pointer mb-8 no-underline" data-testid="link-back-library">
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to the Wellness Library
        </Link>
        <header className="text-center mb-8">
          <p className="text-sm uppercase tracking-widest text-primary/70 mb-4 flex items-center justify-center gap-2">
            <BookMarked className="w-4 h-4" aria-hidden="true" />
            Reading list
          </p>
          <h1 className="text-4xl md:text-5xl font-serif mb-6" data-testid="text-books-title">Recommended Books</h1>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            {BOOKS.length} well-regarded books that go deeper into the topics in our Wellness Library.
          </p>
        </header>

        <aside className="rounded-2xl p-5 border border-primary/30 bg-card mb-12" role="note" aria-label="Disclosure" data-testid="card-books-disclosure">
          <div className="flex items-start gap-3">
            <Info className="w-5 h-5 text-primary flex-shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-sm text-foreground/90 leading-relaxed space-y-2">
              <p>
                <strong>Disclosure:</strong> these are plain links, not affiliate links. MyMentalHealthBuddy does not earn a
                commission or any other payment when you buy a book through this page, and no author or publisher paid to be
                listed. If that ever changes, we will say so clearly, right next to the links.
              </p>
              <p className="text-muted-foreground">
                Books are for learning and reflection. They are not a substitute for care from a licensed professional.
              </p>
            </div>
          </div>
        </aside>

        {groups.map(({ topic, books }) => (
          <section key={topic.slug} id={topic.slug} className="mb-12 scroll-mt-24" aria-labelledby={"books-" + topic.slug}>
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
              <h2 id={"books-" + topic.slug} className="text-2xl font-serif">{topic.title}</h2>
              <Link href={"/learn/library/" + topic.slug} className="text-sm text-primary hover:underline no-underline">See the lessons</Link>
            </div>
            <ul className="space-y-4">
              {books.map((book) => (
                <li key={book.title} className="bg-card rounded-2xl p-5 border border-border/50" data-testid="card-book">
                  <h3 className="text-lg font-semibold text-foreground">{book.title}</h3>
                  <p className="text-sm text-muted-foreground mb-2">{book.author}</p>
                  <p className="text-sm text-foreground/90 mb-3">{book.why}</p>
                  {book.note && (
                    <p className="text-sm text-amber-800 dark:text-amber-200 mb-3">
                      {book.note}
                      {book.noteHref && (
                        <>
                          {" "}
                          <Link href={book.noteHref} className="underline">Read it here.</Link>
                        </>
                      )}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-3 text-sm">
                    {book.links.map((link) => (
                      <a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-sm bg-primary/10 text-primary no-underline">
                        {link.label} <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                      </a>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}

        <EducationNotice />
      </div>
    </div>
  );
}
