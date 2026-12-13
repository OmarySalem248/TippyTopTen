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
  categoriesPerDay: 3,
};

export type ScoringConfig = typeof SCORING;

// Fuzzy matching: allowed edit distance by length of the normalised answer.
export const FUZZY = [
  { maxLength: 4, distance: 0 },
  { maxLength: 8, distance: 1 },
  { maxLength: Infinity, distance: 2 },
];

// Puzzle #1 is played on this local date.
export const LAUNCH_DATE = "2026-12-13";
