// Connects the pure game reducer to the API. Answers arrive one at a time from /guess,
// and all at once from /reveal when a round ends.
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import type { PuzzleResponse, RevealedAnswer } from "../../core/api.ts";
import { guessOutcome, newDay, reduce, type GuessOutcome } from "../../core/game.ts";
import { normalize } from "../../core/normalize.ts";
import type { DayState, MatchResult } from "../../core/types.ts";
import { ApiError, getPuzzle, postGuess, postResult, postReveal } from "../../services/api.ts";

export type Revealed = Record<string, Record<number, RevealedAnswer>>; // categoryId → rank → answer

/** The last thing a guess did, for animations and announcements. `id` changes every time. */
export interface GuessEvent {
  id: number;
  outcome: GuessOutcome;
  rank?: number;
  name?: string;
  guess: string;
}

type Load =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; puzzle: PuzzleResponse };

const EMPTY_DAY: DayState = { date: "", currentIndex: 0, categories: [], completed: false };

export function useGame(date: string) {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [day, dispatch] = useReducer(reduce, EMPTY_DAY);
  const [revealed, setRevealed] = useState<Revealed>({});
  const [event, setEvent] = useState<GuessEvent | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const eventId = useRef(0);
  const finished = useRef(new Set<string>());

  useEffect(() => {
    let cancelled = false;
    getPuzzle(date)
      .then((puzzle) => {
        if (cancelled) return;
        const ids = puzzle.slots.flatMap((s) => (s.category ? [s.category.id] : []));
        dispatch({ type: "RESTORE", state: newDay(puzzle.date, ids) });
        setLoad({ status: "ready", puzzle });
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoad({
            status: "error",
            message: err instanceof ApiError ? err.message : String(err),
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [date]);

  const current = day.categories[day.currentIndex];

  // When a round ends: fetch the full list and log the anonymous result, once per category.
  useEffect(() => {
    if (!current || current.status === "playing" || finished.current.has(current.categoryId))
      return;
    const { categoryId, found, wrongGuesses } = current;
    finished.current.add(categoryId);
    postReveal(day.date, categoryId)
      .then(({ answers }) =>
        setRevealed((r) => ({
          ...r,
          [categoryId]: Object.fromEntries(answers.map((a) => [a.rank, a])),
        })),
      )
      .catch(() => setError("Couldn't load the full list. Check your connection and reload."));
    postResult(day.date, categoryId, found, wrongGuesses.length).catch(() => {
      // Results are anonymous stats; the game does not depend on them.
    });
  }, [current, day.date]);

  const announce = useCallback((e: Omit<GuessEvent, "id">) => {
    eventId.current += 1;
    setEvent({ ...e, id: eventId.current });
  }, []);

  const guess = useCallback(
    async (text: string) => {
      if (!current || pending) return;
      if (normalize(text).replace(/ /g, "").length < 2) {
        announce({ outcome: "invalid", guess: text });
        return;
      }
      // Repeats of a wrong guess never reach the server or cost a strike.
      const local = guessOutcome(day, text, { kind: "miss" });
      if (local === "repeat") {
        announce({ outcome: "repeat", guess: text });
        return;
      }
      setPending(true);
      setError(null);
      try {
        const res = await postGuess(day.date, current.categoryId, text);
        const result: MatchResult =
          res.kind === "hit" ? { kind: "hit", rank: res.answer.rank } : { kind: res.kind };
        const outcome = guessOutcome(day, text, result);
        if (res.kind === "hit") {
          const { answer } = res;
          setRevealed((r) => ({
            ...r,
            [current.categoryId]: { ...r[current.categoryId], [answer.rank]: answer },
          }));
          announce({ outcome, guess: text, rank: answer.rank, name: answer.name });
        } else {
          announce({ outcome, guess: text });
        }
        dispatch({ type: "GUESS", guess: text, result });
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Something went wrong. Try again.");
      } finally {
        setPending(false);
      }
    },
    [announce, current, day, pending],
  );

  const giveUp = useCallback(() => dispatch({ type: "GIVE_UP" }), []);
  const next = useCallback(() => dispatch({ type: "NEXT_CATEGORY" }), []);

  return useMemo(
    () => ({ load, day, current, revealed, event, pending, error, guess, giveUp, next }),
    [load, day, current, revealed, event, pending, error, guess, giveUp, next],
  );
}
