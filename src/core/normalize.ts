const LEADING_ARTICLE = /^(the|a|an) /;

/**
 * Canonical form for comparing guesses, names and aliases:
 * lowercase, accents stripped, "&" -> "and", punctuation dropped,
 * spaces collapsed, leading "the", "a" or "an" removed.
 */
export function normalize(input: string): string {
  const base = input
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
  const stripped = base.replace(LEADING_ARTICLE, "");
  // Keep the article when it is the whole name ("The", "A").
  return stripped === "" ? base : stripped;
}
