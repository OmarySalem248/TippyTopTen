// Every point value and game limit lives here, so tuning never touches game logic.
export const SCORING = {
  tiers: [
    { from: 11, to: 20, points: 1 },
    { from: 6, to: 10, points: 5 },
  ],
  top5: { 5: 10, 4: 15, 3: 20, 2: 25, 1: 30 } as Record<number, number>,
  top5Bonus: 25,
  maxStrikes: 3,
  answersPerCategory: 20,
};

// Board and share-grid tiers: ranks up to `top` are the top tier, up to `mid` the middle.
export const TIERS = { top: 5, mid: 10 };

export type Tier = "top" | "mid" | "low";
export const tierOf = (rank: number): Tier =>
  rank <= TIERS.top ? "top" : rank <= TIERS.mid ? "mid" : "low";

// A day's slots, in play order. A slot with no content yet is shown as "coming soon".
export const THEMES = [
  { id: "pop-culture", label: "Pop culture" },
  { id: "world", label: "World" },
  { id: "misc", label: "Miscellaneous" },
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];

export type ScoringConfig = typeof SCORING;

// Fuzzy matching: allowed edit distance by length of the normalised answer.
export const FUZZY = [
  { maxLength: 4, distance: 0 },
  { maxLength: 8, distance: 1 },
  { maxLength: Infinity, distance: 2 },
];

// Puzzle #1 is played on this local date.
export const LAUNCH_DATE = "2026-12-13";
