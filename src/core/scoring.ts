import { SCORING, type ScoringConfig } from "../config/scoring.ts";
import type { DayState } from "./types.ts";

export function pointsForRank(rank: number, config: ScoringConfig = SCORING): number {
  const top = config.top5[rank];
  if (top !== undefined) return top;
  return config.tiers.find((t) => rank >= t.from && rank <= t.to)?.points ?? 0;
}

/** Sum of per-rank points, plus the bonus when every top-5 rank is found. */
export function scoreCategory(found: readonly number[], config: ScoringConfig = SCORING): number {
  const ranks = new Set(found);
  let score = 0;
  for (const rank of ranks) score += pointsForRank(rank, config);
  const top5 = Object.keys(config.top5).map(Number);
  if (top5.every((r) => ranks.has(r))) score += config.top5Bonus;
  return score;
}

export function scoreDay(day: DayState, config: ScoringConfig = SCORING): number {
  return day.categories.reduce((sum, c) => sum + scoreCategory(c.found, config), 0);
}

export function maxCategoryScore(config: ScoringConfig = SCORING): number {
  const all = Array.from({ length: config.answersPerCategory }, (_, i) => i + 1);
  return scoreCategory(all, config);
}
