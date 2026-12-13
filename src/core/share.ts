// Share text built from state alone. It shows squares, never answers.
import { scoreDay } from "./scoring.ts";
import type { CategoryState, DayState } from "./types.ts";

export const SHARE_URL = "tippytopten.example";

const square = (rank: number | null): string => {
  if (rank === null) return "❌";
  if (rank <= 5) return "🟨";
  if (rank <= 10) return "🟩";
  return "⬜";
};

export const shareRow = (category: CategoryState): string => category.sequence.map(square).join("");

export function shareText(day: DayState, puzzleNumber: number, url: string = SHARE_URL): string {
  return [
    `TippyTopTen #${puzzleNumber} — ${scoreDay(day)} pts`,
    ...day.categories.map(shareRow),
    url,
  ].join("\n");
}
