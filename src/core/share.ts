// Share text built from state alone. It shows squares, never answers.
import { tierOf } from "../config/scoring.ts";
import { scoreDay } from "./scoring.ts";
import type { CategoryState, DayState } from "./types.ts";

export const SHARE_URL = "tippytopten.example";

const SQUARES = { top: "🟨", mid: "🟩", low: "⬜" } as const;
const square = (rank: number | null): string => (rank === null ? "❌" : SQUARES[tierOf(rank)]);

export const shareRow = (category: CategoryState): string => category.sequence.map(square).join("");

export function shareText(day: DayState, puzzleNumber: number, url: string = SHARE_URL): string {
  return [
    `TippyTopTen #${puzzleNumber} — ${scoreDay(day)} pts`,
    ...day.categories.map(shareRow),
    url,
  ].join("\n");
}
