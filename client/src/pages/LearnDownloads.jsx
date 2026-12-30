import { Link } from "wouter";
import { ArrowLeft, Download, FileText } from "lucide-react";
import { SEO } from "@/components/SEO";
import EducationNotice from "@/components/learn/EducationNotice.jsx";
import { DOWNLOADS } from "@/content/library";

import { availableGuideFiles } from "@/lib/availableGuides";

export default function LearnDownloads() {
  const guides = DOWNLOADS.filter((guide) => availableGuideFiles.has(guide.file));
  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-muted/30">
      <SEO
        title="Free Downloadable Guides"
        description="Free printable PDF slide guides on stress, the window of tolerance, and unhooking from overthinking. Educational, no sign-up needed."
        canonicalUrl="/learn/downloads"
      />
      <div className="container mx-auto px-4 py-16 max-w-4xl">
        <Link href="/learn/library" className="inline-flex items-center gap-2 text-primary hover:underline cursor-pointer mb-8 no-underline" data-testid="link-back-library">
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to the Wellness Library
        </Link>
        <header className="text-center mb-12">
            <p className="text-sm uppercase tracking-widest text-primary mb-4 flex items-center justify-center gap-2">
            <Download className="w-4 h-4" aria-hidden="true" />
            Free downloads
          </p>
          <h1 className="text-4xl md:text-5xl font-serif mb-6" data-testid="text-downloads-title">Free Downloadable Guides</h1>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            Printable slide guides (PDF) that go with our Wellness Library. Free to download, no sign-up needed.
          </p>
        </header>

        <ul className="space-y-6">
          {guides.map((guide) => (
            <li key={guide.slug} className="bg-card rounded-2xl p-6 border border-border/50" data-testid={"card-download-" + guide.slug}>
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                  <FileText className="w-6 h-6 text-primary" aria-hidden="true" />
                </div>
                <div className="flex-1">
                  <h2 className="text-xl font-semibold mb-2 text-foreground">{guide.title}</h2>
                  <p className="text-sm text-muted-foreground mb-3">{guide.description}</p>
                  <p className="text-xs text-muted-foreground mb-4">{guide.pages && guide.sizeKb ? `PDF · ${guide.pages} pages · ${guide.sizeKb} KB · ` : "PDF · "}Educational only, not therapy or medical advice</p>
                  <a
                    href={guide.file}
                    download
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-primary text-primary-foreground hover:opacity-90 cursor-pointer transition-opacity no-underline"
                    data-testid={"link-download-" + guide.slug}
                  >
                    <Download className="w-4 h-4" aria-hidden="true" />
                    Download the PDF
                  </a>
                  {guide.related.length > 0 && (
                    <div className="mt-4 text-sm">
                      <p className="text-muted-foreground mb-2">Related lessons:</p>
                      <div className="flex flex-wrap gap-2">
                        {guide.related.map((r) => (
                          <Link key={r.href} href={r.href} className="inline-flex items-center px-3 py-1.5 rounded-full text-sm bg-primary/10 hover:bg-primary/20 text-primary no-underline">
                            {r.label}
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>

        <EducationNotice />
      </div>
    </div>
  );
}
