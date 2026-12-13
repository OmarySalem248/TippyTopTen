// Reusable questions. Freezing one on a date snapshots that day's top 20 into a new category.
// These move into the category_templates table when the admin builder lands (M5).

import type { ThemeId } from "../src/config/scoring.ts";

export interface Question {
  id: string;
  theme: ThemeId; // which daily slot it fills
  title: string;
  unit: string;
  tags: string[];
  kind: string; // entity kind; its ranking view comes from facts.entity_kinds
  metricKey: string;
  region: string;
  /** Column in the ranking view that settles equal values, ascending (earlier film wins). */
  tieBreak: string;
}

export const QUESTIONS: Record<string, Question> = {
  "box-office-all-time": {
    id: "box-office-all-time",
    theme: "pop-culture",
    title: "Highest-grossing films of all time",
    unit: "USD worldwide gross",
    tags: ["movies"],
    kind: "film",
    metricKey: "box_office_usd",
    region: "WORLD",
    tieBreak: "release_date",
  },
};
