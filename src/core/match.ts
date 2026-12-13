import { FUZZY } from "../config/scoring.ts";
import { normalize } from "./normalize.ts";
import type { Answer, MatchResult } from "./types.ts";

export type MatchableAnswer = Pick<Answer, "rank" | "name" | "aliases">;

/** Allowed edit distance for an answer whose normalised form has this many characters. */
export function allowedDistance(length: number): number {
  return FUZZY.find((f) => length <= f.maxLength)!.distance;
}

/**
 * Damerau–Levenshtein distance (optimal string alignment): insertions, deletions,
 * substitutions and swaps of two adjacent characters each cost 1.
 * Stops early and returns limit + 1 once the distance must exceed limit.
 */
export function editDistance(a: string, b: string, limit = Infinity): number {
  const s = Array.from(a);
  const t = Array.from(b);
  if (Math.abs(s.length - t.length) > limit) return limit + 1;
  let prev2: number[] = [];
  let prev = Array.from({ length: t.length + 1 }, (_, j) => j);
  for (let i = 1; i <= s.length; i++) {
    const row = [i];
    let rowMin = i;
    for (let j = 1; j <= t.length; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      let d = Math.min(prev[j]! + 1, row[j - 1]! + 1, prev[j - 1]! + cost);
      if (i > 1 && j > 1 && s[i - 1] === t[j - 2] && s[i - 2] === t[j - 1]) {
        d = Math.min(d, prev2[j - 2]! + 1);
      }
      row.push(d);
      rowMin = Math.min(rowMin, d);
    }
    if (rowMin > limit) return limit + 1;
    prev2 = prev;
    prev = row;
  }
  return prev[t.length]!;
}

/**
 * Checks a guess against a category's answers.
 * 1. Normalise the guess and every name and alias.
 * 2. Exact match wins.
 * 3. Otherwise the closest answer within its fuzzy allowance wins.
 * 4. A tie between two answers is a miss: never guess at what the player meant.
 * Empty or one-character guesses are invalid. A hit on a found rank is a duplicate.
 */
export function matchGuess(
  input: string,
  answers: readonly MatchableAnswer[],
  alreadyFound: readonly number[] = [],
): MatchResult {
  const guess = normalize(input);
  if (guess.replace(/ /g, "").length < 2) return { kind: "invalid" };

  const resolve = (ranks: Set<number>): MatchResult => {
    if (ranks.size !== 1) return { kind: "miss" };
    const rank = [...ranks][0]!;
    return alreadyFound.includes(rank) ? { kind: "duplicate", rank } : { kind: "hit", rank };
  };

  const keyed = answers.map((a) => ({
    rank: a.rank,
    keys: [...new Set([a.name, ...a.aliases].map(normalize))].filter(Boolean),
  }));

  const exact = new Set(keyed.filter((a) => a.keys.includes(guess)).map((a) => a.rank));
  if (exact.size > 0) return resolve(exact);

  let best = Infinity;
  let bestRanks = new Set<number>();
  for (const a of keyed) {
    for (const key of a.keys) {
      const limit = allowedDistance(Array.from(key).length);
      if (limit === 0) continue;
      const d = editDistance(guess, key, limit);
      if (d > limit) continue;
      if (d < best) {
        best = d;
        bestRanks = new Set([a.rank]);
      } else if (d === best) {
        bestRanks.add(a.rank);
      }
    }
  }
  return bestRanks.size > 0 ? resolve(bestRanks) : { kind: "miss" };
}
