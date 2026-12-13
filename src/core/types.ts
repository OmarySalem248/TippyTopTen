// Shapes shared by the browser, the edge functions and the scripts.

/** One ranked answer in a category. */
export interface Answer {
  rank: number; // 1..20, unique within a category
  name: string; // canonical display name
  aliases: string[]; // accepted alternatives
  value: number; // the raw statistic
  display?: string; // optional formatted value, e.g. "$2.80B"
}

export interface Category {
  id: string;
  title: string;
  prompt?: string;
  unit: string;
  source: { name: string; url: string; asOf: string };
  tags: string[];
  answers: Answer[]; // exactly 20, sorted by rank
}

export interface DailyPuzzle {
  date: string; // ISO date
  number: number; // puzzle #, shown in the share text
  /** One per theme slot, in play order; null while that theme has no content. */
  categoryIds: (string | null)[];
}

/** Outcome of checking one guess. */
export type MatchResult =
  | { kind: "hit"; rank: number }
  | { kind: "duplicate"; rank: number }
  | { kind: "miss" }
  | { kind: "invalid" };

export interface CategoryState {
  categoryId: string;
  found: number[]; // ranks found, in the order guessed
  wrongGuesses: string[]; // raw text of each strike
  /** Every guess that changed the board, in order: a rank for a hit, null for a strike. */
  sequence: (number | null)[];
  status: "playing" | "won" | "lost"; // won = all answers found
}

export interface DayState {
  date: string;
  currentIndex: number; // which category is active
  categories: CategoryState[];
  completed: boolean;
}

export interface SaveFile {
  version: 1;
  days: Record<string, DayState>;
  stats: {
    played: number;
    currentStreak: number;
    maxStreak: number;
    lastCompleted: string | null;
    bestScore: number;
  };
  settings: { theme: "system" | "light" | "dark" };
}
