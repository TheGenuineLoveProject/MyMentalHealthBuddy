import { usePrivateFormState } from "@/hooks/usePrivateFormState";
import { readAccountDocument } from "../lib/accountDocument";
import { usePrivateHistory, useUnsavedPrivateWarning } from "../hooks/usePrivateHistory";
import { useState, useEffect } from "react";
import { Link } from "wouter";
import { Brain, Lightbulb, BookOpen, Network, ArrowLeft, Plus, Save, Trash2, Search } from 'lucide-react';
import BenefitsBlock from "@/components/BenefitsBlock";
import { WellnessPageShell } from "@/components/wellness/WellnessPageShell";
import { pickBenefits } from "@/lib/benefits";
import { SEO } from "@/components/SEO";

interface Concept {
  id: string;
  name: string;
  definition: string;
  category: string;
  connections: string[];
  sources: string[];
  insights: string[];
  createdAt: string;
}

interface LearningEntry {
  id: string;
  topic: string;
  keyTakeaways: string[];
  questions: string[];
  applications: string[];
  date: string;
}

interface ExtractedInsight {
  id: string;
  source: string;
  insight: string;
  implications: string[];
  relatedConcepts: string[];
  date: string;
}

interface SynthesisProfile {
  concepts: Concept[];
  learningEntries: LearningEntry[];
  insights: ExtractedInsight[];
  lastUpdated: string;
}

const STORAGE_KEY = "glp_knowledge_synthesis";

const CONCEPT_CATEGORIES = [
  "Philosophy", "Psychology", "Systems Thinking", "Science", 
  "Self-Development", "Relationships", "Creativity", "Wisdom"
];

function loadProfile(): SynthesisProfile {
  try {
    return readAccountDocument(STORAGE_KEY, { concepts: [], learningEntries: [], insights: [], lastUpdated: new Date().toISOString() });
  } catch {}
  return {
    concepts: [],
    learningEntries: [],
    insights: [],
    lastUpdated: new Date().toISOString()
  };
}


export default function KnowledgeSynthesisPage() {
  const useState = usePrivateFormState("KnowledgeSynthesisPage", [null,"profile","activeTab","showForm","searchTerm","newConcept","newLearning","newInsight"]);
  const account = usePrivateHistory<SynthesisProfile>("knowledge:synthesis", loadProfile());
  const [saveError, setSaveError] = useState("");
  const [profile, setProfile] = useState<SynthesisProfile>(loadProfile);
  const [activeTab, setActiveTab] = useState<"concepts" | "learning" | "insights">("concepts");
  const [showForm, setShowForm] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  const [newConcept, setNewConcept] = useState({
    name: "",
    definition: "",
    category: CONCEPT_CATEGORIES[0],
    sources: ""
  });

  const [newLearning, setNewLearning] = useState({
    topic: "",
    takeaways: "",
    questions: "",
    applications: ""
  });

  const [newInsight, setNewInsight] = useState({
    source: "",
    insight: "",
    implications: "",
    relatedConcepts: ""
  });

  useUnsavedPrivateWarning(Boolean(newConcept.name || newConcept.definition || newLearning.topic || newInsight.insight));
  const saveConcept = async () => {
    if (!newConcept.name.trim() || !newConcept.definition.trim()) return;
    
    const concept: Concept = {
      id: crypto.randomUUID(),
      name: newConcept.name,
      definition: newConcept.definition,
      category: newConcept.category,
      connections: [],
      sources: newConcept.sources.split("\n"),
      insights: [],
      createdAt: new Date().toISOString()
    };

    const updated = { ...profile, concepts: [...profile.concepts, concept] };
    try { await account.save(updated); setProfile(updated); setSaveError(""); }
    catch (err) { setSaveError((err as Error).message); return; }
    setNewConcept({ name: "", definition: "", category: CONCEPT_CATEGORIES[0], sources: "" });
    setShowForm(false);
  };

  const saveLearning = async () => {
    if (!newLearning.topic.trim()) return;
    
    const entry: LearningEntry = {
      id: crypto.randomUUID(),
      topic: newLearning.topic,
      keyTakeaways: newLearning.takeaways.split("\n"),
      questions: newLearning.questions.split("\n"),
      applications: newLearning.applications.split("\n"),
      date: new Date().toISOString()
    };

    const updated = { ...profile, learningEntries: [...profile.learningEntries, entry] };
    try { await account.save(updated); setProfile(updated); setSaveError(""); }
    catch (err) { setSaveError((err as Error).message); return; }
    setNewLearning({ topic: "", takeaways: "", questions: "", applications: "" });
    setShowForm(false);
  };

  const saveInsight = async () => {
    if (!newInsight.insight.trim()) return;
    
    const insight: ExtractedInsight = {
      id: crypto.randomUUID(),
      source: newInsight.source,
      insight: newInsight.insight,
      implications: newInsight.implications.split("\n"),
      relatedConcepts: newInsight.relatedConcepts.split(",").map(s => s.trim()).filter(Boolean),
      date: new Date().toISOString()
    };

    const updated = { ...profile, insights: [...profile.insights, insight] };
    try { await account.save(updated); setProfile(updated); setSaveError(""); }
    catch (err) { setSaveError((err as Error).message); return; }
    setNewInsight({ source: "", insight: "", implications: "", relatedConcepts: "" });
    setShowForm(false);
  };

  const deleteItem = (type: string, id: string) => {
    let updated: SynthesisProfile;
    if (type === "concept") {
      updated = { ...profile, concepts: profile.concepts.filter(c => c.id !== id) };
    } else if (type === "learning") {
      updated = { ...profile, learningEntries: profile.learningEntries.filter(l => l.id !== id) };
    } else {
      updated = { ...profile, insights: profile.insights.filter(i => i.id !== id) };
    }
    account.save(updated).then(() => { setProfile(updated); setSaveError(""); })
      .catch(err => setSaveError(err.message));
  };

  const filteredConcepts = profile.concepts.filter(c => 
    c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    c.definition.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
  <WellnessPageShell
    title="KnowledgeSynthesisPage"
    subtitle={saveError || "Educational reflection tools. Choose what feels safe and supportive."}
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
      <SEO title="Knowledge Synthesis — The Genuine Love Project" description="Connect and integrate wellness concepts." />


    <div className="min-h-screen v28-paper-bg">
      <div className="content-wrapper py-8">
        <header className="mb-8">
          <Link href="/atlas" className="inline-flex items-center gap-2 text-body-sm text-sage-600 hover:text-teal-700 mb-4 transition-colors" data-testid="link-back">
            <ArrowLeft className="h-4 w-4" /> Back to Atlas
          </Link>
          <div className="flex items-center gap-4 mb-3">
            <div className="icon-container icon-xl icon-gradient-teal">
              <Brain className="h-7 w-7" />
            </div>
            <h1 className="text-display-lg text-teal" data-testid="text-synthesis-title">
              Knowledge Synthesis
            </h1>
          </div>
          <p className="text-lead max-w-2xl">
            Build your personal knowledge base. Connect concepts, capture learnings, extract insights.
          </p>
        </header>

        <BenefitsBlock
          benefit="Personal knowledge building through concept connection and insight extraction"
          duration="5–20 minutes per session"
          control="Your knowledge base, your way — all data stays local"
          disclaimer="Educational wellness support — not therapy. If you're in crisis, visit /crisis."
          variant="minimal"
          className="mb-6"
        />

        <div className="grid md:grid-cols-3 gap-4 mb-8">
          <div className="card-bordered text-center">
            <div className="icon-container icon-md icon-soft-teal mx-auto mb-3">
              <Network className="h-5 w-5" />
            </div>
            <div className="text-heading-lg text-teal" data-testid="text-concepts-count">{profile.concepts.length}</div>
            <p className="text-caption">Concepts Mapped</p>
          </div>
          <div className="card-bordered text-center">
            <div className="icon-container icon-md icon-soft-sage mx-auto mb-3">
              <BookOpen className="h-5 w-5" />
            </div>
            <div className="text-heading-lg text-sage-600" data-testid="text-learning-count">{profile.learningEntries.length}</div>
            <p className="text-caption">Learning Entries</p>
          </div>
          <div className="card-bordered text-center">
            <div className="icon-container icon-md icon-soft-gold mx-auto mb-3">
              <Lightbulb className="h-5 w-5" />
            </div>
            <div className="text-heading-lg text-gold-600" data-testid="text-insights-count">{profile.insights.length}</div>
            <p className="text-caption">Insights Extracted</p>
          </div>
        </div>

        <div className="flex items-center justify-between mb-6 flex-wrap gap-4">
          <div className="flex gap-2">
            {[
              { id: "concepts", label: "Concepts", icon: Network },
              { id: "learning", label: "Learning", icon: BookOpen },
              { id: "insights", label: "Insights", icon: Lightbulb }
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => { setActiveTab(tab.id as any); setShowForm(false); }}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-all ${
                  activeTab === tab.id ? "bg-sage-100 text-sage-700 border border-sage-300" : "bg-white border border-sage-200 text-teal-600 hover:bg-sage-50"
                }`}
                data-testid={`tab-${tab.id}`}
              >
                <tab.icon className="h-4 w-4" />
                {tab.label}
              </button>
            ))}
          </div>
          <button
            onClick={() => setShowForm(!showForm)}
            className="flex items-center gap-2 btn-premium px-4 py-2"
            data-testid="button-add-new"
          >
            <Plus className="h-4 w-4" />
            Add New
          </button>
        </div>

        {activeTab === "concepts" && (
          <div className="space-y-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-sage-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder="Search concepts..."
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-white border border-sage-200 text-teal-700 placeholder:text-sage-400 focus:outline-none focus:ring-2 focus:ring-sage-400/50"
                data-testid="input-search"
              />
            </div>

            {showForm && (
              <div className="card-bordered bg-gradient-to-br from-teal-50 to-sage-50 space-y-4">
                <h3 className="text-heading-sm text-teal flex items-center gap-2">
                  <Network className="h-5 w-5" /> New Concept
                </h3>
                <input
                  value={newConcept.name}
                  onChange={e => setNewConcept(c => ({ ...c, name: e.target.value }))}
                  placeholder="Concept name"
                  className="w-full px-4 py-3 rounded-xl bg-white border border-sage-200 text-teal-700 placeholder:text-sage-400"
                  data-testid="input-concept-name"
                />
                <textarea
                  value={newConcept.definition}
                  onChange={e => setNewConcept(c => ({ ...c, definition: e.target.value }))}
                  placeholder="Your understanding of this concept..."
                  className="w-full h-24 px-4 py-3 rounded-xl bg-white border border-sage-200 text-teal-700 placeholder:text-sage-400 resize-none"
                  data-testid="textarea-concept-definition"
                />
                <select
                  value={newConcept.category}
                  onChange={e => setNewConcept(c => ({ ...c, category: e.target.value }))}
                  className="w-full px-4 py-3 rounded-xl bg-white border border-sage-200 text-teal-700"
                  data-testid="select-concept-category"
                >
                  {CONCEPT_CATEGORIES.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
                <textarea
                  value={newConcept.sources}
                  onChange={e => setNewConcept(c => ({ ...c, sources: e.target.value }))}
                  placeholder="Sources (one per line)"
                  className="w-full h-16 px-4 py-3 rounded-xl bg-white border border-sage-200 text-teal-700 placeholder:text-sage-400 resize-none"
                  data-testid="textarea-concept-sources"
                />
                <button
                  onClick={saveConcept}
                  disabled={!newConcept.name.trim() || !newConcept.definition.trim()}
                  className="w-full btn-premium py-3 disabled:opacity-50 flex items-center justify-center gap-2"
                  data-testid="button-save-concept"
                >
                  <Save className="h-4 w-4" /> Save Concept
                </button>
              </div>
            )}

            {filteredConcepts.length === 0 ? (
              <div className="text-center py-12">
                <div className="icon-container icon-lg icon-soft-teal mx-auto mb-4">
                  <Network className="h-6 w-6" />
                </div>
                <p className="text-body-sm">No concepts yet. Start building your knowledge map.</p>
              </div>
            ) : (
              <div className="grid md:grid-cols-2 gap-4">
                {filteredConcepts.map(concept => (
                  <div key={concept.id} className="card-bordered" data-testid={`card-concept-${concept.id}`}>
                    <div className="flex items-start justify-between mb-2">
                      <div>
                        <h4 className="text-heading-sm text-teal">{concept.name}</h4>
                        <span className="text-caption">{concept.category}</span>
                      </div>
                      <button
                        onClick={() => deleteItem("concept", concept.id)}
                        className="p-2 text-sage-400 hover:text-blush-500 transition"
                        data-testid={`button-delete-concept-${concept.id}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <p className="text-body-sm">{concept.definition}</p>
                    {concept.sources.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1">
                        {concept.sources.map((source, i) => (
                          <span key={i} className="px-2 py-0.5 rounded-full bg-sage-100 text-sage-600 text-xs">{source}</span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === "learning" && (
          <div className="space-y-4">
            {showForm && (
              <div className="card-bordered bg-gradient-to-br from-sage-50 to-teal-50 space-y-4">
                <h3 className="text-heading-sm text-sage-700 flex items-center gap-2">
                  <BookOpen className="h-5 w-5" /> New Learning Entry
                </h3>
                <input
                  value={newLearning.topic}
                  onChange={e => setNewLearning(l => ({ ...l, topic: e.target.value }))}
                  placeholder="What did you learn about?"
                  className="w-full px-4 py-3 rounded-xl bg-white border border-sage-200 text-teal-700 placeholder:text-sage-400"
                  data-testid="input-learning-topic"
                />
                <textarea
                  value={newLearning.takeaways}
                  onChange={e => setNewLearning(l => ({ ...l, takeaways: e.target.value }))}
                  placeholder="Key takeaways (one per line)"
                  className="w-full h-20 px-4 py-3 rounded-xl bg-white border border-sage-200 text-teal-700 placeholder:text-sage-400 resize-none"
                  data-testid="textarea-learning-takeaways"
                />
                <textarea
                  value={newLearning.questions}
                  onChange={e => setNewLearning(l => ({ ...l, questions: e.target.value }))}
                  placeholder="Questions that arose (one per line)"
                  className="w-full h-16 px-4 py-3 rounded-xl bg-white border border-sage-200 text-teal-700 placeholder:text-sage-400 resize-none"
                  data-testid="textarea-learning-questions"
                />
                <textarea
                  value={newLearning.applications}
                  onChange={e => setNewLearning(l => ({ ...l, applications: e.target.value }))}
                  placeholder="How might you apply this? (one per line)"
                  className="w-full h-16 px-4 py-3 rounded-xl bg-white border border-sage-200 text-teal-700 placeholder:text-sage-400 resize-none"
                  data-testid="textarea-learning-applications"
                />
                <button
                  onClick={saveLearning}
                  disabled={!newLearning.topic.trim()}
                  className="w-full btn-premium py-3 disabled:opacity-50 flex items-center justify-center gap-2"
                  data-testid="button-save-learning"
                >
                  <Save className="h-4 w-4" /> Save Entry
                </button>
              </div>
            )}

            {profile.learningEntries.length === 0 ? (
              <div className="text-center py-12">
                <div className="icon-container icon-lg icon-soft-sage mx-auto mb-4">
                  <BookOpen className="h-6 w-6" />
                </div>
                <p className="text-body-sm">No learning entries yet. Capture what you're learning.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {profile.learningEntries.slice().reverse().map(entry => (
                  <div key={entry.id} className="card-bordered" data-testid={`card-learning-${entry.id}`}>
                    <div className="flex items-start justify-between mb-2">
                      <h4 className="text-heading-sm text-teal">{entry.topic}</h4>
                      <button
                        onClick={() => deleteItem("learning", entry.id)}
                        className="p-2 text-sage-400 hover:text-blush-500 transition"
                        data-testid={`button-delete-learning-${entry.id}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    {entry.keyTakeaways.length > 0 && (
                      <div className="mb-2">
                        <span className="text-caption font-medium">Key Takeaways:</span>
                        <ul className="text-body-sm mt-1">
                          {entry.keyTakeaways.map((t, i) => <li key={i}>• {t}</li>)}
                        </ul>
                      </div>
                    )}
                    {entry.questions.length > 0 && (
                      <div className="text-caption">
                        Questions: {entry.questions.join(" | ")}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === "insights" && (
          <div className="space-y-4">
            {showForm && (
              <div className="card-bordered bg-gradient-to-br from-gold-50 to-blush-50 space-y-4">
                <h3 className="text-heading-sm text-gold-700 flex items-center gap-2">
                  <Lightbulb className="h-5 w-5" /> Extract Insight
                </h3>
                <input
                  value={newInsight.source}
                  onChange={e => setNewInsight(i => ({ ...i, source: e.target.value }))}
                  placeholder="Source (book, article, conversation...)"
                  className="w-full px-4 py-3 rounded-xl bg-white border border-sage-200 text-teal-700 placeholder:text-sage-400"
                  data-testid="input-insight-source"
                />
                <textarea
                  value={newInsight.insight}
                  onChange={e => setNewInsight(i => ({ ...i, insight: e.target.value }))}
                  placeholder="The core insight in your own words..."
                  className="w-full h-24 px-4 py-3 rounded-xl bg-white border border-sage-200 text-teal-700 placeholder:text-sage-400 resize-none"
                  data-testid="textarea-insight-content"
                />
                <textarea
                  value={newInsight.implications}
                  onChange={e => setNewInsight(i => ({ ...i, implications: e.target.value }))}
                  placeholder="What are the implications? (one per line)"
                  className="w-full h-16 px-4 py-3 rounded-xl bg-white border border-sage-200 text-teal-700 placeholder:text-sage-400 resize-none"
                  data-testid="textarea-insight-implications"
                />
                <input
                  value={newInsight.relatedConcepts}
                  onChange={e => setNewInsight(i => ({ ...i, relatedConcepts: e.target.value }))}
                  placeholder="Related concepts (comma-separated)"
                  className="w-full px-4 py-3 rounded-xl bg-white border border-sage-200 text-teal-700 placeholder:text-sage-400"
                  data-testid="input-insight-concepts"
                />
                <button
                  onClick={saveInsight}
                  disabled={!newInsight.insight.trim()}
                  className="w-full btn-premium py-3 disabled:opacity-50 flex items-center justify-center gap-2"
                  data-testid="button-save-insight"
                >
                  <Save className="h-4 w-4" /> Save Insight
                </button>
              </div>
            )}

            {profile.insights.length === 0 ? (
              <div className="text-center py-12">
                <div className="icon-container icon-lg icon-soft-gold mx-auto mb-4">
                  <Lightbulb className="h-6 w-6" />
                </div>
                <p className="text-body-sm">No insights yet. Extract wisdom from what you read and learn.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {profile.insights.slice().reverse().map(insight => (
                  <div key={insight.id} className="card-bordered" data-testid={`card-insight-${insight.id}`}>
                    <div className="flex items-start justify-between mb-2">
                      <span className="text-caption">{insight.source}</span>
                      <button
                        onClick={() => deleteItem("insight", insight.id)}
                        className="p-2 text-sage-400 hover:text-blush-500 transition"
                        data-testid={`button-delete-insight-${insight.id}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <p className="text-body-sm font-medium text-teal-700 mb-2">{insight.insight}</p>
                    {insight.implications.length > 0 && (
                      <ul className="text-caption mb-2">
                        {insight.implications.map((imp, i) => <li key={i}>→ {imp}</li>)}
                      </ul>
                    )}
                    {insight.relatedConcepts.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {insight.relatedConcepts.map((c, i) => (
                          <span key={i} className="px-2 py-0.5 rounded-full bg-gold-100 text-gold-700 text-xs">{c}</span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="mt-12 text-center">
          <p className="text-caption max-w-md mx-auto">
            Knowledge becomes wisdom through synthesis. Take your time connecting ideas.
          </p>
        </div>
      </div>
    </div>
  </WellnessPageShell>
  );
}
