import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { Marked, type Token } from "marked";

/**
 * The race-day guides (#100). The Markdown in docs/guides is the only copy;
 * the /help pages render it when the app is built, so volunteers can read it
 * without GitHub or an internet connection. Server side only.
 */
const GUIDES_DIR = path.join(process.cwd(), "..", "docs", "guides");

/** README.md is the index, shown at /help. */
export const INDEX_SLUG = "README";

/** Every guide except the index. */
export function guideSlugs(): string[] {
  return readdirSync(GUIDES_DIR)
    .filter((f) => f.endsWith(".md"))
    .map((f) => f.slice(0, -".md".length))
    .filter((slug) => slug !== INDEX_SLUG);
}

/** Turns a link between guide files, e.g. "scorer.md", into its /help address. */
export function guideHref(href: string): string {
  const match = /^([\w-]+)\.md(#.*)?$/.exec(href);
  if (!match) return href;
  const [, slug, hash = ""] = match;
  return `${slug === INDEX_SLUG ? "/help" : `/help/${slug}`}${hash}`;
}

const marked = new Marked({
  walkTokens(token: Token) {
    if (token.type === "link") token.href = guideHref(token.href);
  },
});

/** HTML for one guide. The input is a file from this repository, never user text. */
export function renderGuide(slug: string): string {
  const markdown = readFileSync(path.join(GUIDES_DIR, `${slug}.md`), "utf8");
  return marked.parse(markdown, { async: false });
}
