import { Link, useRoute } from "wouter";
import { ArrowLeft, BookOpen, Clock } from "lucide-react";
import SEO from "../components/SEO";
import SafetyFooter from "../components/ui/ReflectionFooter";
import { courseById } from "@/content/courses";

export default function CourseDetail() {
  const [, params] = useRoute("/courses/:id");
  const course = courseById(params?.id);

  if (!course) {
    return (
      <div className="min-h-screen" style={{ background: "var(--glp-paper, #F7F1E8)" }}>
        <SEO title="Course not found - MyMentalHealthBuddy" description="That course is not in the catalog." />
        <main className="container mx-auto max-w-3xl px-4 py-12">
          <h1 className="text-3xl font-bold" style={{ color: "var(--glp-sage-deep)" }}>Course not found</h1>
          <p className="mt-4">That course is not in the catalog.</p>
          <p className="mt-6">
            <Link href="/courses" className="underline">Back to courses</Link>
          </p>
        </main>
        <SafetyFooter />
      </div>
    );
  }

  return (
    <div className="min-h-screen" style={{ background: "var(--glp-paper, #F7F1E8)" }}>
      <SEO title={`${course.title} - MyMentalHealthBuddy`} description={course.description} />
      <main className="container mx-auto max-w-3xl px-4 py-12">
        <Link href="/courses" className="inline-flex items-center gap-2 text-sm underline" style={{ color: "var(--glp-sage-deep)" }}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to courses
        </Link>
        <p className="mt-6 text-sm font-medium" style={{ color: "var(--glp-sage-deep)" }}>{course.level}</p>
        <h1 className="mt-2 text-3xl font-bold" style={{ color: "var(--glp-sage-deep)" }}>{course.title}</h1>
        <p className="mt-4 text-base leading-relaxed" style={{ color: "var(--glp-ink)" }}>{course.description}</p>
        <ul className="mt-6 space-y-2 text-sm" style={{ color: "var(--glp-ink)" }}>
          <li className="flex items-center gap-2"><Clock className="h-4 w-4" aria-hidden="true" />{course.duration}</li>
          <li className="flex items-center gap-2"><BookOpen className="h-4 w-4" aria-hidden="true" />{course.lessons} lessons</li>
          <li>{course.isFree ? "Included with a free account" : "Available with a paid plan"}</li>
        </ul>
      </main>
      <SafetyFooter />
    </div>
  );
}
