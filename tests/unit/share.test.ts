import { describe, expect, it } from "vitest";
import { newDay } from "../../src/core/game.ts";
import { shareRow, shareText } from "../../src/core/share.ts";
import type { DayState } from "../../src/core/types.ts";

/** Builds a finished day from per-category guess sequences (rank, or null for a strike). */
function dayFrom(...sequences: (number | null)[][]): DayState {
  const day = newDay(
    "2026-12-13",
    sequences.map((_, i) => `c${i}`),
  );
  sequences.forEach((seq, i) => {
    const c = day.categories[i]!;
    c.sequence = seq;
    c.found = seq.filter((r): r is number => r !== null);
    c.wrongGuesses = seq.filter((r) => r === null).map((_, j) => `wrong ${j}`);
  });
  return day;
}

describe("share", () => {
  it("colours top 5, ranks 6–10, ranks 11–20 and strikes", () => {
    const [row] = dayFrom([1, 5, 6, 10, 11, 20, null]).categories;
    expect(shareRow(row!)).toBe("🟨🟨🟩🟩⬜⬜❌");
  });

  it("matches the spec's format", () => {
    const day = dayFrom(
      [3, 7, 9, null, 6, null, null],
      [1, 2, 8, 15, 4, null, 12, null, null],
      [10, null, 5, 2, null, null],
    );
    expect(shareText(day, 42)).toBe(
      [
        "TippyTopTen #42 — 152 pts", // 35 + 77 + 40
        "🟨🟩🟩❌🟩❌❌",
        "🟨🟨🟩⬜🟨❌⬜❌❌",
        "🟩❌🟨🟨❌❌",
        "tippytopten.example",
      ].join("\n"),
    );
  });

  it("never contains a guess or an answer", () => {
    const day = dayFrom([8, null]);
    day.categories[0]!.wrongGuesses = ["Casablanca"];
    expect(shareText(day, 1)).not.toMatch(/Casablanca|wrong/);
  });
});
