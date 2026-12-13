import { describe, expect, it } from "vitest";
import {
  type GameAction,
  guessOutcome,
  isRepeatGuess,
  newDay,
  reduce,
} from "../../src/core/game.ts";
import { matchGuess } from "../../src/core/match.ts";
import type { DayState } from "../../src/core/types.ts";
import { FILMS } from "./fixtures.ts";

const start = () => newDay("2026-12-13", ["films", "pop", "cities"]);

/** Plays a guess the way the app will: check it, then dispatch the result. */
function guess(day: DayState, text: string): DayState {
  const found = day.categories[day.currentIndex]!.found;
  return reduce(day, { type: "GUESS", guess: text, result: matchGuess(text, FILMS, found) });
}
const play = (day: DayState, ...guesses: string[]) => guesses.reduce(guess, day);
const cur = (day: DayState) => day.categories[day.currentIndex]!;

describe("game reducer", () => {
  it("starts with every category playing", () => {
    const day = start();
    expect(day.currentIndex).toBe(0);
    expect(day.completed).toBe(false);
    expect(day.categories.map((c) => c.status)).toEqual(["playing", "playing", "playing"]);
  });

  it("records a hit", () => {
    const c = cur(play(start(), "Titanic"));
    expect(c.found).toEqual([8]);
    expect(c.sequence).toEqual([8]);
  });

  it("records a wrong guess as a strike", () => {
    const c = cur(play(start(), "Casablanca"));
    expect(c.wrongGuesses).toEqual(["Casablanca"]);
    expect(c.sequence).toEqual([null]);
  });

  it("charges nothing for a duplicate guess", () => {
    const once = play(start(), "Titanic");
    expect(play(once, "titanic", "TITANC")).toEqual(once);
  });

  it("treats a server hit on an already-found rank as a duplicate", () => {
    const once = play(start(), "Titanic");
    const action: GameAction = { type: "GUESS", guess: "x", result: { kind: "hit", rank: 8 } };
    expect(reduce(once, action)).toEqual(once);
    expect(guessOutcome(once, "x", { kind: "hit", rank: 8 })).toBe("duplicate");
  });

  it("charges nothing for repeating a wrong guess", () => {
    const once = play(start(), "Casablanca");
    expect(isRepeatGuess(once, "casablanca!")).toBe(true);
    expect(play(once, "casablanca!", "CASABLANCA")).toEqual(once);
  });

  it("charges nothing for invalid guesses", () => {
    const day = start();
    expect(play(day, "", "a")).toEqual(day);
  });

  it("ends the category on the third strike and ignores further guesses", () => {
    const lost = play(start(), "Casablanca", "Vertigo", "Psycho");
    expect(cur(lost).status).toBe("lost");
    expect(play(lost, "Titanic")).toEqual(lost);
    expect(guessOutcome(lost, "Titanic", { kind: "hit", rank: 8 })).toBe("ignored");
  });

  it("keeps playing after two strikes", () =>
    expect(cur(play(start(), "Casablanca", "Vertigo")).status).toBe("playing"));

  it("wins when all 20 are found", () => {
    const won = play(start(), ...FILMS.map((f) => f.name));
    expect(cur(won).status).toBe("won");
    expect(cur(won).found).toHaveLength(20);
  });

  it("ends the category when the player gives up", () => {
    const gaveUp = reduce(play(start(), "Titanic"), { type: "GIVE_UP" });
    expect(cur(gaveUp)).toMatchObject({ status: "lost", found: [8] });
  });

  it("will not move on while the category is still playing", () => {
    const day = play(start(), "Titanic");
    expect(reduce(day, { type: "NEXT_CATEGORY" })).toEqual(day);
  });

  it("moves through the categories and completes the day after the last", () => {
    let day = start();
    for (let i = 0; i < 3; i++) {
      day = reduce(reduce(day, { type: "GIVE_UP" }), { type: "NEXT_CATEGORY" });
    }
    expect(day.completed).toBe(true);
    expect(day.currentIndex).toBe(2);
    expect(reduce(day, { type: "NEXT_CATEGORY" })).toEqual(day);
    expect(reduce(day, { type: "GIVE_UP" })).toEqual(day);
  });

  it("restores a saved state exactly", () => {
    const saved = play(start(), "Titanic", "Casablanca");
    const restored = reduce(start(), { type: "RESTORE", state: structuredClone(saved) });
    expect(restored).toEqual(saved);
  });

  it("never mutates the previous state", () => {
    const day = start();
    const snapshot = structuredClone(day);
    play(day, "Titanic", "Casablanca");
    reduce(day, { type: "GIVE_UP" });
    expect(day).toEqual(snapshot);
  });
});
