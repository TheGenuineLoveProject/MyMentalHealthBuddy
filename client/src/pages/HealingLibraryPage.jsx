import { useState } from "react";
import { Link } from "wouter";
import { Library, Heart, Brain, Leaf, Sun, BookOpen, ArrowRight, Check, Sparkles, Shield, Activity, Eye, Waves, Flame, Mountain } from 'lucide-react';
import { BRAND } from "@shared/brand";
import Breadcrumbs from "../components/Breadcrumbs.jsx";
import StartHerePathways from "../components/StartHerePathways.jsx";
import { useSEO, createWebSiteSchema } from "../hooks/useSEO";
import SEO from "../components/SEO";
import SafetyFooter from "../components/ui/ReflectionFooter";
import { WellnessPageShell } from "@/components/wellness/WellnessPageShell";
import { pickBenefits } from "@/lib/benefits";
import expandedModalities from "../content/healingLibraryModalities.json";
import { HEALING_CONCEPTS, THERAPEUTIC_MODALITIES } from "../content/healingConcepts.js";

const EXPANDED_BY_ID = Object.fromEntries(
  expandedModalities.map((item) => [item.id, item]),
);

const HEALING_CATEGORIES = [
  { id: "all", label: "All Modalities", icon: Library },
  { id: "body", label: "Body", icon: Activity },
  { id: "mind", label: "Mind", icon: Brain },
  { id: "soul", label: "Soul", icon: Heart },
  { id: "integration", label: "Integration", icon: Sparkles }
];

const HEALING_MODALITIES = [
  {
    id: "somatic-healing",
    name: "Somatic Healing",
    category: "body",
    icon: Activity,
    description: "Stress and trauma can show up in the body. Somatic practices focus on body awareness, grounding, and calming the stress response.",
    benefits: ["May ease some body tension", "Supports body awareness", "May help some people feel calmer", "Grounding and relaxation skills"],
    practices: ["Body scanning", "Grounding exercises", "Breathwork", "Shaking/tremoring", "Progressive relaxation"],
    research: "Body-based practices like grounding, slow breathing, and relaxation can help some people feel calmer. For PTSD, the strongest evidence is for trauma-focused talk therapies with a trained clinician; research on somatic approaches is still growing.",
    sources: [{ label: "NIMH: PTSD", url: "https://www.nimh.nih.gov/health/topics/post-traumatic-stress-disorder-ptsd" }, { label: "APA PTSD treatment guideline", url: "https://www.apa.org/ptsd-guideline" }],
    toolLink: "/wellness"
  },
  {
    id: "nervous-system",
    name: "Nervous System Regulation",
    category: "body",
    icon: Waves,
    description: "Learn about fight-flight-freeze responses and calming practices. Polyvagal theory is a popular map of these states, and parts of it are debated.",
    benefits: ["May help some people feel calmer", "May support stress coping", "May support noticing emotions", "May support rest for some people"],
    practices: ["Slow breathing", "Humming or singing", "Safe social engagement", "Co-regulation", "Gentle movement"],
    research: "Polyvagal theory is a popular way to describe stress and safety responses, but parts of it are debated by scientists and it is not itself a proven treatment. Slow breathing and other relaxation practices may help some people feel calmer.",
    sources: [{ label: "NCCIH: Relaxation techniques", url: "https://www.nccih.nih.gov/health/relaxation-techniques-what-you-need-to-know" }, { label: "Grossman et al. (2026) polyvagal evaluation (PubMed)", url: "https://pubmed.ncbi.nlm.nih.gov/41768017/" }],
    toolLink: "/wellness"
  },
  {
    id: "mindfulness",
    name: "Mindfulness & Meditation",
    category: "mind",
    icon: Eye,
    description: "Train attention and awareness to reduce reactivity, increase presence, and cultivate inner peace.",
    benefits: ["May reduce rumination for some people", "May support focus", "May reduce stress for some people", "May support emotional awareness"],
    practices: ["Breath meditation", "Body scan", "Loving-kindness", "Mindful walking", "Open awareness"],
    research: "Mindfulness programs may help reduce stress and low mood for some people. Brain-imaging findings are interesting but still early and mixed.",
    sources: [{ label: "NCCIH: Meditation and mindfulness", url: "https://www.nccih.nih.gov/health/meditation-and-mindfulness-effectiveness-and-safety" }],
    toolLink: "/tools"
  },
  {
    id: "cognitive-reframing",
    name: "Cognitive Reframing",
    category: "mind",
    icon: Brain,
    description: "Practice noticing unhelpful thought patterns with cognitive behavioral skills. Self-guided exercises are not the same as therapy.",
    benefits: ["Reduces negative thinking", "Builds cognitive flexibility", "Improves problem-solving", "Increases optimism"],
    practices: ["Thought records", "Cognitive defusion", "Reattribution", "Decatastrophizing", "Evidence examination"],
    research: "Cognitive behavioral therapy (CBT), delivered by a trained therapist, is one of the most studied talk therapies for depression and anxiety. Self-guided reframing exercises borrow from CBT but are not the same as therapy.",
    sources: [{ label: "NIMH: Psychotherapies", url: "https://www.nimh.nih.gov/health/topics/psychotherapies" }],
    toolLink: "/tools"
  },
  {
    id: "narrative-healing",
    name: "Narrative Healing",
    category: "mind",
    icon: BookOpen,
    description: "Rewrite your story. How we narrate our experiences shapes meaning, identity, and possibilities for growth.",
    benefits: ["Creates meaning from difficulty", "Strengthens identity", "Processes emotions", "Builds resilience"],
    practices: ["Life story work", "Expressive writing", "Story reframing", "Hero's journey mapping", "Legacy letters"],
    research: "Research on expressive writing, led by James Pennebaker, suggests writing about emotional experiences can bring small benefits for some people. Effects vary from person to person.",
    sources: [{ label: "Pennebaker (2018), Perspectives on Psychological Science (PubMed)", url: "https://pubmed.ncbi.nlm.nih.gov/28992443/" }],
    toolLink: "/journal"
  },
  {
    id: "self-compassion",
    name: "Self-Compassion",
    category: "soul",
    icon: Heart,
    description: "Treat yourself with the same kindness you would offer a good friend. Self-compassion is the foundation of healing.",
    benefits: ["Reduces self-criticism", "Increases motivation", "Improves relationships", "Builds resilience"],
    practices: ["Self-compassion break", "Compassionate letter writing", "Common humanity reflection", "Mindful self-kindness"],
    research: "Research, including work by Kristin Neff, links higher self-compassion with lower anxiety and depression. Most of these studies show an association, not proof of cause.",
    sources: [{ label: "MacBeth & Gumley (2012) meta-analysis (PubMed)", url: "https://pubmed.ncbi.nlm.nih.gov/22796446/" }],
    toolLink: "/tools"
  },
  {
    id: "meaning-making",
    name: "Meaning & Purpose",
    category: "soul",
    icon: Sparkles,
    description: "Discover what truly matters. Finding purpose and meaning provides direction and resilience in difficult times.",
    benefits: ["Increases life satisfaction", "Provides direction", "Builds motivation", "Reduces existential anxiety"],
    practices: ["Values clarification", "Purpose exploration", "Legacy visioning", "Contribution mapping", "Ikigai work"],
    research: "Viktor Frankl's logotherapy and later research link a sense of meaning and purpose with wellbeing. Much of this research is correlational, so it shows a link rather than proof.",
    sources: [{ label: "NIMH: Caring for your mental health", url: "https://www.nimh.nih.gov/health/topics/caring-for-your-mental-health" }],
    toolLink: "/wisdom"
  },
  {
    id: "spiritual-connection",
    name: "Spiritual Connection",
    category: "soul",
    icon: Sun,
    description: "Connect with something larger than yourself, whether nature, community, art, or transcendent experience.",
    benefits: ["May ease isolation for some people", "May provide comfort", "May invite awe", "Reflective practice"],
    practices: ["Nature immersion", "Gratitude practice", "Awe walks", "Sacred rituals", "Contemplative prayer"],
    research: "Some studies find spiritual or religious practices are associated with better coping and wellbeing for some people. Results vary, and these studies show associations, not proof.",
    sources: [{ label: "Koenig (2012) religion, spirituality, and health review (PubMed)", url: "https://pubmed.ncbi.nlm.nih.gov/23762764/" }],
    toolLink: "/wisdom"
  },
  {
    id: "inner-parts",
    name: "Inner Parts Work",
    category: "integration",
    icon: Shield,
    description: "Notice different parts of yourself, such as a critic, a worrier, or a protector. This reflective practice draws on Internal Family Systems ideas.",
    benefits: ["May help notice inner conflict", "May support self-understanding", "Reflective parts mapping", "Best explored with a trained therapist"],
    practices: ["Parts mapping", "Self-dialogue", "Inner child reflection", "Protector appreciation", "Noticing a younger part"],
    research: "Internal Family Systems (IFS) is a therapy approach with early research, but the studies so far are small. Parts work is best explored with a trained therapist.",
    sources: [{ label: "Haddock et al. (2017) IFS pilot study (PubMed)", url: "https://pubmed.ncbi.nlm.nih.gov/27500908/" }, { label: "Shadick et al. (2013) IFS proof-of-concept trial (PubMed)", url: "https://pubmed.ncbi.nlm.nih.gov/23950186/" }],
    toolLink: "/advanced"
  },
  {
    id: "integration",
    name: "Holistic Integration",
    category: "integration",
    icon: Mountain,
    description: "True healing integrates body, mind, and spirit. Create coherence across all dimensions of your being.",
    benefits: ["May support a sense of wholeness", "May support ongoing self-care", "Combines small daily practices", "May support authentic choices"],
    practices: ["Daily rituals", "Mind-body practices", "Reflective journaling", "Community connection", "Nature bonding"],
    research: "Many people combine approaches, such as therapy, movement, sleep, and social support. Research comparing combinations is limited, so a licensed professional can help you choose what fits.",
    sources: [{ label: "NIMH: Caring for your mental health", url: "https://www.nimh.nih.gov/health/topics/caring-for-your-mental-health" }],
    toolLink: "/wellness"
  }
];

export default function HealingLibraryPage() {
  const [activeCategory, setActiveCategory] = useState("all");
  const [expandedModality, setExpandedModality] = useState(null);
  const [expandedConcept, setExpandedConcept] = useState(null);

  useSEO({
    title: "Healing Library",
    description: "Explore educational healing approaches for mind, body, and soul. Discover somatic practices, mindfulness, cognitive skills, and integrative wellness practices.",
    jsonLd: createWebSiteSchema(),
  });

  const modalitiesWithExpanded = HEALING_MODALITIES.map((modality) => {
    const extra = EXPANDED_BY_ID[modality.id];
    return extra
      ? { ...modality, description: extra.description || modality.description, expanded: extra.expanded }
      : modality;
  });
  const filteredModalities = activeCategory === "all"
    ? modalitiesWithExpanded
    : modalitiesWithExpanded.filter(m => m.category === activeCategory);

  return (
  <WellnessPageShell
    title="Healing Library"
    subtitle="Educational reflection tools. Choose what feels safe and supportive."
    benefits={pickBenefits(["agency","calm","clarity","selfRespect","meaning"], 5)}
    clarity={{
      what: "A self-paced reflection tool you control.",
      why: "To support clarity, values alignment, and gentle next steps.",
      who: "For adults (18+) who want educational wellness tools (not medical care).",
      when: "Anytime you want a small reset or a thoughtful pause.",
      where: "Anywhere you can breathe and write for 1–5 minutes.",
      how: "Pick one prompt, answer briefly, stop whenever you want."
    }}
    examples={[
      { label: "Beginner", examples: ["Write one honest sentence about how you feel.", "Name one value you want to protect today."] },
      { label: "Intermediate", examples: ["Describe the situation + the need underneath it.", "Write a boundary you could try in one sentence."] },
      { label: "Advanced", examples: ["Identify a pattern and the smallest experiment to change it.", "Write a compassionate reframe and one measurable step."] }
    ]}
  >
      <SEO title="Healing Library — MyMentalHealthBuddy" description="Browse our collection of healing content." />


    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white dark:from-gray-900 dark:to-gray-800">
      <div className="max-w-6xl mx-auto px-4 py-12">
        <Breadcrumbs items={[{ label: "Healing Library", path: "/healing-library" }]} />
        
        <div className="flex items-center gap-3 mb-2">
          <Library className="h-8 w-8" style={{ color: BRAND.colors.primary }} />
          <h1 className="text-3xl font-serif font-bold text-gray-900 dark:text-white">
            Healing Library
          </h1>
        </div>
        <p className="text-gray-600 dark:text-gray-300 mb-8 max-w-2xl">
          Explore well-known approaches for mind, body, and soul. Some are well studied and others are still emerging; each note below says what the research shows. These are educational tools, not therapy.
        </p>
        
        <StartHerePathways />

        <div className="bg-gradient-to-r from-emerald-50 to-teal-50 dark:from-emerald-900/20 dark:to-teal-900/20 rounded-2xl p-6 mb-8 border border-emerald-100 dark:border-emerald-800/30">
          <div className="flex items-start gap-4">
            <div className="p-3 rounded-xl bg-white dark:bg-gray-800 shadow-sm">
              <Leaf className="h-6 w-6 text-emerald-500" />
            </div>
            <div>
              <h3 className="font-semibold text-gray-900 dark:text-white mb-1">Healing is a Journey</h3>
              <p className="text-gray-700 dark:text-gray-300 text-sm">
                There is no single path to wholeness. Different modalities resonate at different times. 
                Trust your intuition about what you need right now, and remember that small, consistent 
                practices create lasting change.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 mb-8">
          {HEALING_CATEGORIES.map(cat => (
            <button
              key={cat.id}
              onClick={() => setActiveCategory(cat.id)}
              className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium transition-all ${
                activeCategory === cat.id
                  ? "bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300"
                  : "bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600"
              }`}
              data-testid={`button-category-${cat.id}`}
            >
              <cat.icon className="h-4 w-4" />
              {cat.label}
            </button>
          ))}
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {filteredModalities.map(modality => {
            const isExpanded = expandedModality === modality.id;
            return (
              <div
                key={modality.id}
                className={`bg-white dark:bg-gray-800 rounded-2xl shadow-sm border transition-all ${
                  isExpanded 
                    ? "border-emerald-300 dark:border-emerald-600 md:col-span-2" 
                    : "border-gray-100 dark:border-gray-700 hover:border-emerald-200 dark:hover:border-emerald-700"
                }`}
              >
                <div className="p-6">
                  <div className="flex items-start gap-4">
                    <div className={`p-3 rounded-xl transition-colors ${
                      isExpanded 
                        ? "bg-emerald-100 dark:bg-emerald-900/40" 
                        : "bg-gray-50 dark:bg-gray-700"
                    }`}>
                      <modality.icon className={`h-6 w-6 ${
                        isExpanded 
                          ? "text-emerald-600 dark:text-emerald-400" 
                          : "text-gray-500 dark:text-gray-400"
                      }`} />
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center justify-between mb-2">
                        <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                          {modality.name}
                        </h3>
                        <span className="text-xs px-2 py-1 rounded-full bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400 capitalize">
                          {modality.category}
                        </span>
                      </div>
                      <p className="text-gray-600 dark:text-gray-300 text-sm mb-4">
                        {modality.description}
                      </p>

                      {isExpanded && (
                        <div className="space-y-4 mt-4 pt-4 border-t border-gray-100 dark:border-gray-700">
                          <div>
                            <h4 className="text-sm font-medium text-gray-900 dark:text-white mb-2">Benefits</h4>
                            <div className="flex flex-wrap gap-2">
                              {modality.benefits.map((benefit, i) => (
                                <span key={i} className="flex items-center gap-1 text-xs px-2 py-1 rounded-full bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300">
                                  <Check className="h-3 w-3" />
                                  {benefit}
                                </span>
                              ))}
                            </div>
                          </div>

                          <div>
                            <h4 className="text-sm font-medium text-gray-900 dark:text-white mb-2">Core Practices</h4>
                            <div className="flex flex-wrap gap-2">
                              {modality.practices.map((practice, i) => (
                                <span key={i} className="text-xs px-2 py-1 rounded-full bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400">
                                  {practice}
                                </span>
                              ))}
                            </div>
                          </div>

                          {modality.expanded && (
                            <div className="space-y-3">
                              <p className="text-sm text-gray-700 dark:text-gray-300">{modality.expanded.explanation}</p>
                              <p className="text-sm italic text-gray-600 dark:text-gray-400">{modality.expanded.metaphor}</p>
                              <p className="text-sm text-gray-700 dark:text-gray-300">{modality.expanded.example}</p>
                              <ul className="list-disc pl-5 text-sm text-gray-700 dark:text-gray-300">
                                {(modality.expanded.practiceSteps || []).map((step) => (
                                  <li key={step}>{step}</li>
                                ))}
                              </ul>
                              <p className="text-sm text-gray-700 dark:text-gray-300">{modality.expanded.reflectionQuestion}</p>
                              <p className="text-sm text-gray-600 dark:text-gray-400">{modality.expanded.evidenceNote}</p>
                              <p className="text-sm text-gray-600 dark:text-gray-400">{modality.expanded.seekHelp}</p>
                            </div>
                          )}

                          <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-900/20 border border-blue-100 dark:border-blue-800/30">
                            <h4 className="text-sm font-medium text-blue-900 dark:text-blue-200 mb-1">Research Note</h4>
                            <p className="text-sm text-blue-700 dark:text-blue-300">
                              {modality.expanded?.evidenceNote || modality.research}
                            </p>
                            {modality.sources?.length > 0 && (
                              <p className="mt-2 text-xs text-blue-700 dark:text-blue-300" data-testid={`text-sources-${modality.id}`}>
                                Sources:{" "}
                                {modality.sources.map((s, i) => (
                                  <span key={s.url}>
                                    {i > 0 ? " · " : ""}
                                    <a href={s.url} target="_blank" rel="noopener noreferrer" className="underline">{s.label}</a>
                                  </span>
                                ))}
                              </p>
                            )}
                          </div>

                          <Link
                            href={modality.toolLink}
                            className="inline-flex items-center gap-2 text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300 text-sm font-medium transition-colors"
                            data-testid={`link-tool-${modality.id}`}
                          >
                            Explore related tools <ArrowRight className="h-4 w-4" />
                          </Link>
                        </div>
                      )}

                      <button
                        onClick={() => setExpandedModality(isExpanded ? null : modality.id)}
                        className="mt-3 text-sm text-gray-500 dark:text-gray-400 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
                        data-testid={`button-expand-${modality.id}`}
                      >
                        {isExpanded ? "Show less" : "Learn more"}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <section className="mt-12" data-testid="healing-concepts">
          <h2 className="text-2xl font-serif font-bold text-gray-900 dark:text-white mb-4">Healing concepts</h2>
          <p className="text-gray-600 dark:text-gray-300 mb-6">
            Open a card to read a fuller explanation, a practice, and when to seek extra support.
          </p>
          <div className="grid md:grid-cols-2 gap-4">
            {HEALING_CONCEPTS.map((concept) => {
              const open = expandedConcept === concept.id;
              return (
                <article key={concept.id} className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-5">
                  <h3 className="font-semibold text-gray-900 dark:text-white">{concept.title}</h3>
                  <p className="text-sm text-gray-600 dark:text-gray-300 mt-1">{concept.description}</p>
                  <button
                    type="button"
                    className="mt-3 text-sm text-emerald-700 dark:text-emerald-300"
                    onClick={() => setExpandedConcept(open ? null : concept.id)}
                    data-testid={`button-concept-${concept.id}`}
                  >
                    {open ? "Show less" : "Read more"}
                  </button>
                  {open && concept.expanded && (
                    <div className="mt-3 space-y-2 text-sm text-gray-700 dark:text-gray-300">
                      <p>{concept.expanded.explanation}</p>
                      <p className="italic">{concept.expanded.metaphor}</p>
                      <p>{concept.expanded.example}</p>
                      <ul className="list-disc pl-5">
                        {(concept.expanded.practiceSteps || []).map((step) => (
                          <li key={step}>{step}</li>
                        ))}
                      </ul>
                      <p>{concept.expanded.reflectionQuestion}</p>
                      <p>{concept.expanded.evidenceNote}</p>
                      <p>{concept.expanded.seekHelp}</p>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>

        <section className="mt-12" data-testid="therapeutic-modalities">
          <h2 className="text-2xl font-serif font-bold text-gray-900 dark:text-white mb-4">Therapeutic approaches</h2>
          <div className="grid md:grid-cols-2 gap-4">
            {THERAPEUTIC_MODALITIES.map((item) => (
              <article key={item.id} className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-5">
                <h3 className="font-semibold text-gray-900 dark:text-white">{item.name}</h3>
                <p className="text-sm text-gray-600 dark:text-gray-300 mt-1">{item.description}</p>
                {item.expanded && (
                  <div className="mt-3 space-y-2 text-sm text-gray-700 dark:text-gray-300">
                    <p>{item.expanded.explanation}</p>
                    <p className="italic">{item.expanded.metaphor}</p>
                    <p>{item.expanded.seekHelp}</p>
                  </div>
                )}
              </article>
            ))}
          </div>
        </section>

        <div className="mt-12 grid md:grid-cols-3 gap-6">
          <Link
            href="/resources"
            className="group bg-gradient-to-br from-rose-50 to-pink-50 dark:from-rose-900/20 dark:to-pink-900/20 rounded-2xl p-6 border border-rose-100 dark:border-rose-800/30 hover:shadow-lg transition-all"
            data-testid="link-resources-cta"
          >
            <Heart className="h-8 w-8 text-rose-500 mb-3" />
            <h3 className="font-semibold text-gray-900 dark:text-white mb-2">Professional Resources</h3>
            <p className="text-sm text-gray-600 dark:text-gray-300 mb-3">
              Find therapists, crisis support, and professional guidance.
            </p>
            <span className="flex items-center gap-1 text-rose-600 dark:text-rose-400 text-sm group-hover:gap-2 transition-all">
              Explore <ArrowRight className="h-4 w-4" />
            </span>
          </Link>

          <Link
            href="/study-vault"
            className="group bg-gradient-to-br from-purple-50 to-violet-50 dark:from-purple-900/20 dark:to-violet-900/20 rounded-2xl p-6 border border-purple-100 dark:border-purple-800/30 hover:shadow-lg transition-all"
            data-testid="link-study-vault-cta"
          >
            <BookOpen className="h-8 w-8 text-purple-500 mb-3" />
            <h3 className="font-semibold text-gray-900 dark:text-white mb-2">Study Vault</h3>
            <p className="text-sm text-gray-600 dark:text-gray-300 mb-3">
              Dive into research summaries and academic sources.
            </p>
            <span className="flex items-center gap-1 text-purple-600 dark:text-purple-400 text-sm group-hover:gap-2 transition-all">
              Explore <ArrowRight className="h-4 w-4" />
            </span>
          </Link>

          <Link
            href="/faq"
            className="group bg-gradient-to-br from-amber-50 to-orange-50 dark:from-amber-900/20 dark:to-orange-900/20 rounded-2xl p-6 border border-amber-100 dark:border-amber-800/30 hover:shadow-lg transition-all"
            data-testid="link-faq-cta"
          >
            <Flame className="h-8 w-8 text-amber-500 mb-3" />
            <h3 className="font-semibold text-gray-900 dark:text-white mb-2">FAQ</h3>
            <p className="text-sm text-gray-600 dark:text-gray-300 mb-3">
              Answers to common questions about healing and our platform.
            </p>
            <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400 text-sm group-hover:gap-2 transition-all">
              Explore <ArrowRight className="h-4 w-4" />
            </span>
          </Link>
        </div>

        <SafetyFooter variant="default" />
      </div>
    </div>
  </WellnessPageShell>
  );
}
