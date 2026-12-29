import { describe, expect, it } from "vitest";
import { guideHref, guideSlugs, INDEX_SLUG, renderGuide } from "@/lib/guides";

describe("race-day guides", () => {
  it("has a page for every role and the runbook", () => {
    expect(guideSlugs().sort()).toEqual([
      "announcer", "backup-scorer", "check-in", "display", "runbook", "scorer",
    ]);
  });

  it("points links between guides at /help", () => {
    expect(guideHref("scorer.md")).toBe("/help/scorer");
    expect(guideHref("README.md")).toBe("/help");
    expect(guideHref("https://example.com/a.md")).toBe("https://example.com/a.md");
  });

  // A relative link to a file that isn't a guide would be a 404 in the app.
  it("has no broken links", () => {
    const pages = new Set(["/help", ...guideSlugs().map((s) => `/help/${s}`)]);
    for (const slug of [INDEX_SLUG, ...guideSlugs()]) {
      for (const [, href] of renderGuide(slug).matchAll(/href="([^"]*)"/g)) {
        expect(pages, `${slug}.md links to ${href}`).toContain(href);
      }
    }
  });
});
