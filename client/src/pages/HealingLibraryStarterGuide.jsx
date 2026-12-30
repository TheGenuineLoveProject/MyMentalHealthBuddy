import { TOPICS } from "@/content/library";
import SEO from "@/components/SEO";

export default function HealingLibraryStarterGuide() {
  const picks = TOPICS.slice(0, 3);
  return (
    <main className="mx-auto max-w-3xl px-4 py-12">
      <SEO
        title="Healing Library Starter Guide"
        description="A short starter guide drawn from the MyMentalHealthBuddy wellness library."
      />
      <h1 className="text-3xl font-semibold">Healing Library Starter Guide</h1>
      <p className="mt-3">Three library topics to begin with. This is educational reading, not therapy.</p>
      <ul className="mt-8 space-y-6">
        {picks.map((topic) => (
          <li key={topic.slug}>
            <h2 className="text-xl font-semibold">{topic.title}</h2>
            <p className="mt-2">{topic.blurb}</p>
            <a className="mt-2 inline-block underline" href={`/learn/library/${topic.slug}`}>Open {topic.title}</a>
          </li>
        ))}
      </ul>
    </main>
  );
}
