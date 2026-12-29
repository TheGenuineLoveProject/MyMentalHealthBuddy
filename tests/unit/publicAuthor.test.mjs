import { describe, it, expect } from "vitest";
import { publicAuthorName, isFixtureAuthorName, isPublicFixturePost } from "../../server/blog/publicAuthor.mjs";

describe("public blog authors", () => {
  it("never returns fixture placeholder names", () => {
    expect(isFixtureAuthorName("Test Fixture User")).toBe(true);
    expect(isFixtureAuthorName("Test User")).toBe(true);
    expect(publicAuthorName({ slug: "why-this-exists", authorName: "Test User" })).toBe("Maria Landa");
    expect(publicAuthorName({ slug: "privacy-safety-commitments", authorName: "Test Fixture User" })).toBe("MyMentalHealthBuddy Team");
    expect(publicAuthorName({ authorName: "Test User" })).toBe("MyMentalHealthBuddy Team");
  });

  it("hides fixture posts from public listing", () => {
    expect(isPublicFixturePost({ title: "Test Fixture Post", slug: "hello" })).toBe(true);
    expect(isPublicFixturePost({ title: "Why This Exists", slug: "why-this-exists" })).toBe(false);
  });
});
