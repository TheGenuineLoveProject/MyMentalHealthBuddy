import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { Pause, Play, ArrowLeft } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { useSEO } from "../hooks/useSEO";
import { WellnessPageShell } from "@/components/wellness/WellnessPageShell";
import { pickBenefits } from "@/lib/benefits";
import SafetyFooter from "../components/ui/ReflectionFooter";
import CrisisNotice from "@/components/CrisisNotice.jsx";

const scenes = [
  {
    id: "ocean",
    name: "Ocean Waves",
    description: "A quiet shore with a wide horizon. Use it when you want a slow visual pause.",
    image: "/lumi/scenes/lumi-soft-presence-scene.webp",
    alt: "Lumi sitting with eyes closed and a small sprout, against a soft sky",
    breathPrompt: "Breathe in as the wave rises. Breathe out as it recedes.",
  },
  {
    id: "forest",
    name: "Peaceful Forest",
    description: "A woodland path with filtered light. Use it when you want to feel grounded.",
    image: "/lumi/scenes/lumi-path-scene.webp",
    alt: "Lumi walking on a winding path through green hills",
    breathPrompt: "Breathe in slowly. Breathe out and let your shoulders drop.",
  },
  {
    id: "mountain",
    name: "Mountain Sunrise",
    description: "Open sky and distant peaks. Use it when you want a little more space.",
    image: "/lumi/scenes/lumi-meditation-scene.webp",
    alt: "Lumi sitting with eyes closed inside a glowing ring",
    breathPrompt: "Breathe in and look far ahead. Breathe out and soften your gaze.",
  },
  {
    id: "meadow",
    name: "Flower Meadow",
    description: "Warm light and open ground. Use it for a short daytime reset.",
    image: "/lumi/scenes/lumi-heart-scene.webp",
    alt: "Lumi standing and holding a glowing heart",
    breathPrompt: "Breathe in gently. Breathe out and notice one color around you.",
  },
  {
    id: "night",
    name: "Starlit Night",
    description: "A darker, quieter scene. Use it when you are winding down.",
    image: "/lumi/scenes/lumi-float-idle-scene.webp",
    alt: "Lumi floating with eyes closed among small stars",
    breathPrompt: "Breathe in with the stillness. Breathe out and let the day end.",
  },
  {
    id: "rain",
    name: "Gentle Rain",
    description: "A sheltered, slower scene. Use it when thoughts feel busy.",
    image: "/lumi/scenes/lumi-companion-scene.webp",
    alt: "Lumi sitting in a hooded suit beneath a glowing halo",
    breathPrompt: "Breathe in. Breathe out and let one worry wait until later.",
  },
];

export default function CalmingScenesPage() {
  const { user } = useAuth();
  const [activeId, setActiveId] = useState(null);
  const [paused, setPaused] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const activeScene = useMemo(() => scenes.find((scene) => scene.id === activeId) || null, [activeId]);

  useSEO({
    title: "Calming Scenes — MyMentalHealthBuddy",
    description: "Look at peaceful scenes, pause anytime, and take a short visual rest. Educational support, not therapy.",
  });

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduceMotion(media.matches);
    update();
    media.addEventListener?.("change", update);
    return () => media.removeEventListener?.("change", update);
  }, []);

  useEffect(() => {
    const still = Boolean(activeScene && (paused || reduceMotion));
    document.documentElement.classList.toggle("calming-scenes-paused", still);
    return () => document.documentElement.classList.remove("calming-scenes-paused");
  }, [activeScene, paused, reduceMotion]);

  const openScene = (scene) => {
    setActiveId(scene.id);
    setPaused(reduceMotion);
    window.requestAnimationFrame(() => {
      document.getElementById("scene-player")?.focus();
    });
  };

  return (
    <WellnessPageShell
      title="Calming Scenes"
      subtitle="Look at a peaceful place. Pause whenever you want."
      benefits={pickBenefits(["calm", "clarity", "agency"], 3)}
      clarity={{
        what: "A gallery of quiet nature scenes with optional breathing prompts.",
        why: "To give your eyes and attention a short rest.",
        who: "For adults who want a self-paced visual pause.",
        when: "During a break, before sleep, or whenever you want a slower moment.",
        where: "On this page. PeaceScape is a related quiet space.",
        how: "Choose See scenes, pick one image, then pause or close it.",
      }}
      examples={[]}
    >
      <div className="max-w-6xl mx-auto px-4 py-8">
        <Link href={user ? "/dashboard" : "/"} className="inline-flex items-center gap-2 mb-8" style={{ color: "var(--glp-sage)" }}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {user ? "Back to dashboard" : "Back to home"}
        </Link>

        <header className="text-center mb-10">
          <h1 className="text-4xl font-bold mb-4" style={{ color: "var(--glp-sage-deep)" }}>
            Rest your eyes on peaceful places
          </h1>
          <p className="text-lg max-w-2xl mx-auto mb-6" style={{ color: "#1a3a2a" }}>
            These scenes are visual only. No sound plays unless you start it somewhere else.
            You can pause or leave at any time. This is education, not therapy.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <a
              href="#scenes"
              className="inline-flex items-center rounded-full px-5 py-3 font-semibold text-white"
              style={{ background: "var(--glp-sage-deep)", color: "#ffffff" }}
              data-testid="button-see-scenes"
            >
              See scenes
            </a>
            <Link
              href="/breathing"
              className="inline-flex items-center rounded-full px-5 py-3 font-semibold"
              style={{ border: "1px solid var(--glp-sage-20)", color: "var(--glp-sage-deep)" }}
            >
              Find calm
            </Link>
            <Link href="/peacescape" className="inline-flex items-center rounded-full px-5 py-3 underline">
              Open PeaceScape
            </Link>
          </div>
        </header>

        {activeScene && (
          <section
            id="scene-player"
            tabIndex={-1}
            className="mb-10 rounded-3xl overflow-hidden"
            style={{ border: "1px solid var(--glp-sage-20)" }}
            data-testid="panel-active-scene"
            aria-live="polite"
          >
            <img
              src={activeScene.image}
              alt={activeScene.alt}
              className="w-full max-h-[28rem] object-cover"
              style={{
                transform: "none",
                transition: "none",
                animation: paused || reduceMotion ? "none" : undefined,
              }}
            />
            <div className="p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <h2 className="text-2xl font-semibold">{activeScene.name}</h2>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPaused((value) => !value)}
                    className="inline-flex items-center gap-2 rounded-full px-4 py-2"
                    style={{ border: "1px solid var(--glp-sage-20)" }}
                    data-testid="button-toggle-play"
                    aria-pressed={paused}
                  >
                    {paused ? <Play className="h-4 w-4" aria-hidden="true" /> : <Pause className="h-4 w-4" aria-hidden="true" />}
                    {paused ? "Play scene" : "Pause scene"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveId(null)}
                    className="rounded-full px-4 py-2"
                    style={{ border: "1px solid var(--glp-sage-20)" }}
                    data-testid="button-close-scene"
                  >
                    Close scene
                  </button>
                </div>
              </div>
              <p>{activeScene.description}</p>
              <p className="mt-3 font-medium">{paused ? "Scene paused." : activeScene.breathPrompt}</p>
            </div>
          </section>
        )}

        <section id="scenes" className="scroll-mt-24" data-testid="gallery-calming-scenes">
          <h2 className="text-2xl font-semibold mb-4" style={{ color: "var(--glp-sage-deep)" }}>Scene gallery</h2>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 mb-12">
            {scenes.map((scene) => (
              <button
                key={scene.id}
                type="button"
                onClick={() => openScene(scene)}
                className="text-left overflow-hidden focus:outline-none focus-visible:ring-2"
                style={{ border: "1px solid var(--glp-sage-20)", background: "white", borderRadius: "1rem", display: "flex", flexDirection: "column", width: "100%", minHeight: "18rem", textAlign: "left", padding: 0, overflow: "hidden" }}
                data-testid={`button-scene-${scene.id}`}
              >
                <img src={scene.image} alt={scene.alt} style={{ display: "block", width: "100%", height: "11rem", objectFit: "cover", objectPosition: "center", borderRadius: 0 }} />
                <div className="p-4">
                  <h3 className="text-lg font-semibold">{scene.name}</h3>
                  <p className="text-sm mt-1">{scene.description}</p>
                </div>
              </button>
            ))}
          </div>
        </section>

        <div className="text-sm mb-8">
          <CrisisNotice />
        </div>
        <SafetyFooter variant="default" />
      </div>
    </WellnessPageShell>
  );
}
