// Game API response shapes as plain types, so the Deno edge functions can share them
// without pulling in Zod. The browser validates responses with the matching schemas in
// schema.ts, which are type-checked against these.
import type { ThemeId } from "../config/scoring.ts";

/** A category as players see it before playing: no names, aliases or values. */
export interface PublicCategory {
  id: string;
  title: string;
  prompt: string | null;
  unit: string;
  source: { name: string; url: string; asOf: string };
  slots: number;
}

export interface PuzzleResponse {
  date: string;
  number: number;
  /** One per theme, in play order. category is null while that theme is coming soon. */
  slots: { theme: ThemeId; label: string; category: PublicCategory | null }[];
}

export interface RevealedAnswer {
  rank: number;
  name: string;
  value: number;
  display: string | null;
}

export type GuessResponse =
  { kind: "hit"; answer: RevealedAnswer } | { kind: "miss" } | { kind: "invalid" };

export interface RevealResponse {
  answers: RevealedAnswer[];
}

export interface ResultResponse {
  score: number;
}
