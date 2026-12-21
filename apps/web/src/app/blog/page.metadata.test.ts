// generateMetadata of /blog: the canonical index stays indexable, while the
// language-filtered views (?lang=…) duplicate its title/description and must be
// served with `noindex, follow` (SEO audit 2026-11-26).
import { describe, expect, it } from "vitest";
import { generateMetadata } from "@/app/blog/page";

function metaFor(searchParams: { lang?: string }) {
  return generateMetadata({ searchParams: Promise.resolve(searchParams) });
}

describe("blog index metadata robots", () => {
  it("keeps /blog indexable with canonical /blog", async () => {
    const metadata = await metaFor({});
    expect(metadata.robots).toBeUndefined();
    expect(metadata.alternates?.canonical).toBe("/blog");
  });

  it("emits noindex, follow on ?lang=en", async () => {
    const metadata = await metaFor({ lang: "en" });
    expect(metadata.robots).toEqual({ index: false, follow: true });
    // Canonical still points at the unfiltered index.
    expect(metadata.alternates?.canonical).toBe("/blog");
  });

  it("emits noindex, follow on ?lang=fr", async () => {
    const metadata = await metaFor({ lang: "fr" });
    expect(metadata.robots).toEqual({ index: false, follow: true });
  });

  it("emits noindex, follow on any other lang value", async () => {
    const metadata = await metaFor({ lang: "de" });
    expect(metadata.robots).toEqual({ index: false, follow: true });
  });

  it("treats an empty lang param as the unfiltered index", async () => {
    const metadata = await metaFor({ lang: "" });
    expect(metadata.robots).toBeUndefined();
  });
});
