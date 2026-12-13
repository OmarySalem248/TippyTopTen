// The game reducer. Answers stay on the server, so a GUESS action carries the result of
// checking the guess (from /guess, or matchGuess in tests). The reducer turns a hit on a
// found rank into a free duplicate and never charges a strike for a repeated wrong guess.
import { SCORING } from "../config/scoring.ts";
import { normalize } from "./normalize.ts";
import type { CategoryState, DayState, MatchResult } from "./types.ts";

export type GameAction =
  | { type: "GUESS"; guess: string; result: MatchResult }
  | { type: "GIVE_UP" }
  | { type: "NEXT_CATEGORY" }
  | { type: "RESTORE"; state: DayState };

/** What the last GUESS did, so the UI can flip a tile, shake, or show "already found". */
export type GuessOutcome = "hit" | "duplicate" | "strike" | "repeat" | "invalid" | "ignored";

export function newDay(date: string, categoryIds: readonly string[]): DayState {
  return {
    date,
    currentIndex: 0,
    categories: categoryIds.map((categoryId) => ({
      categoryId,
      found: [],
      wrongGuesses: [],
      sequence: [],
      status: "playing",
    })),
    completed: false,
  };
}

export const currentCategory = (day: DayState): CategoryState | undefined =>
  day.categories[day.currentIndex];

/** True if this guess was already a strike in the current category (no server call needed). */
export function isRepeatGuess(day: DayState, guess: string): boolean {
  const key = normalize(guess);
  return !!currentCategory(day)?.wrongGuesses.some((w) => normalize(w) === key);
}

/** Classifies a guess against the current state without changing it. */
export function guessOutcome(day: DayState, guess: string, result: MatchResult): GuessOutcome {
  const cat = currentCategory(day);
  if (day.completed || !cat || cat.status !== "playing") return "ignored";
  switch (result.kind) {
    case "invalid":
      return "invalid";
    case "duplicate":
      return "duplicate";
    case "hit":
      return cat.found.includes(result.rank) ? "duplicate" : "hit";
    case "miss":
      return isRepeatGuess(day, guess) ? "repeat" : "strike";
  }
}

function updateCurrent(day: DayState, fn: (c: CategoryState) => CategoryState): DayState {
  return {
    ...day,
    categories: day.categories.map((c, i) => (i === day.currentIndex ? fn(c) : c)),
  };
}

export function reduce(day: DayState, action: GameAction): DayState {
  switch (action.type) {
    case "GUESS": {
      const outcome = guessOutcome(day, action.guess, action.result);
      if (outcome === "hit" && action.result.kind === "hit") {
        const rank = action.result.rank;
        return updateCurrent(day, (c) => {
          const found = [...c.found, rank];
          return {
            ...c,
            found,
            sequence: [...c.sequence, rank],
            status: found.length >= SCORING.answersPerCategory ? "won" : "playing",
          };
        });
      }
      if (outcome === "strike") {
        return updateCurrent(day, (c) => {
          const wrongGuesses = [...c.wrongGuesses, action.guess];
          return {
            ...c,
            wrongGuesses,
            sequence: [...c.sequence, null],
            status: wrongGuesses.length >= SCORING.maxStrikes ? "lost" : "playing",
          };
        });
      }
      return day; // duplicate, repeat, invalid or ignored: nothing changes
    }

    case "GIVE_UP": {
      const cat = currentCategory(day);
      if (day.completed || !cat || cat.status !== "playing") return day;
      return updateCurrent(day, (c) => ({ ...c, status: "lost" }));
    }

    case "NEXT_CATEGORY": {
      const cat = currentCategory(day);
      if (day.completed || !cat || cat.status === "playing") return day;
      const isLast = day.currentIndex >= day.categories.length - 1;
      return isLast ? { ...day, completed: true } : { ...day, currentIndex: day.currentIndex + 1 };
    }

    case "RESTORE":
      return action.state;
  }
}
