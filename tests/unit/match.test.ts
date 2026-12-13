import { describe, expect, it } from "vitest";
import { allowedDistance, editDistance, matchGuess } from "../../src/core/match.ts";
import { FILMS } from "./fixtures.ts";

const check = (guess: string, found: number[] = []) => matchGuess(guess, FILMS, found);

describe("editDistance", () => {
  it("is 0 for equal strings", () => expect(editDistance("titanic", "titanic")).toBe(0));
  it("counts insertions, deletions and substitutions", () => {
    expect(editDistance("titanc", "titanic")).toBe(1);
    expect(editDistance("titanicc", "titanic")).toBe(1);
    expect(editDistance("tytanic", "titanic")).toBe(1);
  });
  it("counts a swap of adjacent letters as one edit", () =>
    expect(editDistance("titnaic", "titanic")).toBe(1));
  it("stops early past the limit", () => expect(editDistance("abcdef", "uvwxyz", 1)).toBe(2));
});

describe("allowedDistance", () => {
  it("scales with length: 0 up to 4, 1 for 5–8, 2 from 9", () => {
    expect([4, 5, 8, 9, 20].map(allowedDistance)).toEqual([0, 1, 1, 2, 2]);
  });
});

describe("matchGuess", () => {
  it("hits on the exact name", () => expect(check("Titanic")).toEqual({ kind: "hit", rank: 8 }));
  it("hits on an alias", () => expect(check("endgame")).toEqual({ kind: "hit", rank: 2 }));
  it("ignores case, punctuation and spacing", () =>
    expect(check("  spider man   NO WAY home!!")).toEqual({ kind: "hit", rank: 7 }));
  it("ignores a leading 'the' on either side", () => {
    expect(check("Lion King")).toEqual({ kind: "hit", rank: 11 });
    expect(check("The Titanic")).toEqual({ kind: "hit", rank: 8 });
  });
  it("ignores accents", () => {
    expect(check("Amelie")).toEqual({ kind: "hit", rank: 20 });
    expect(check("AMÉLIE")).toEqual({ kind: "hit", rank: 20 });
  });
  it("accepts 'and' for '&'", () =>
    expect(check("Fast and Furious 7")).toEqual({ kind: "hit", rank: 13 }));

  it("hits typos within the threshold", () => {
    expect(check("Titanc")).toEqual({ kind: "hit", rank: 8 }); // 7 letters: 1 allowed
    expect(check("Titnaic")).toEqual({ kind: "hit", rank: 8 }); // swapped letters
    expect(check("Jurasic Wrold")).toEqual({ kind: "hit", rank: 10 }); // 14 letters: 2 allowed
  });
  it("misses typos beyond the threshold", () => {
    expect(check("Tiatnci")).toEqual({ kind: "miss" });
    expect(check("Jurasik Wrold")).toEqual({ kind: "miss" }); // 3 edits
  });
  it("allows no typos on answers of 4 characters or fewer", () => {
    expect(check("JW")).toEqual({ kind: "hit", rank: 10 });
    expect(check("JX")).toEqual({ kind: "miss" });
  });
  it("prefers an exact match over a closer fuzzy one", () =>
    expect(check("Avatar 2")).toEqual({ kind: "hit", rank: 4 }));
  it("treats a fuzzy tie between two answers as a miss", () =>
    // "avengers 3" is one edit from both "avengers 2" (rank 16) and "avengers 4" (rank 2)
    expect(check("Avengers 3")).toEqual({ kind: "miss" }));
  it("picks the closer answer when fuzzy distances differ", () =>
    expect(check("Frozen 3")).toEqual({ kind: "hit", rank: 14 }));

  it("returns invalid for empty or one-character guesses", () => {
    for (const g of ["", "   ", "a", "!!", "7"]) expect(check(g)).toEqual({ kind: "invalid" });
  });
  it("returns duplicate for an answer already found, exact or fuzzy", () => {
    expect(check("titanic", [8])).toEqual({ kind: "duplicate", rank: 8 });
    expect(check("titanc", [8])).toEqual({ kind: "duplicate", rank: 8 });
  });
  it("misses unrelated guesses", () => expect(check("Casablanca")).toEqual({ kind: "miss" }));
});
