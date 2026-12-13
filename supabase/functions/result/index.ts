// POST /result { date, categoryId, foundRanks, strikes } → stores an anonymous result.
// The score is recomputed here; the browser's own number is never trusted.
import { SCORING } from "../../../src/config/scoring.ts";
import { scoreCategory } from "../../../src/core/scoring.ts";
import type { ResultResponse } from "../../../src/core/api.ts";
import { findCategory, sql } from "../_shared/puzzle.ts";
import { HttpError, getDay, json, readBody, requireString, serve } from "../_shared/http.ts";

const isInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v);

serve("POST", async (req) => {
  const body = await readBody(req);
  const date = requireString(body, "date", 10);
  const { day } = await getDay(date);
  const category = findCategory(day, requireString(body, "categoryId"));
  if (!category) throw new HttpError(404, "that category is not part of this day");

  const { foundRanks, strikes } = body;
  if (
    !Array.isArray(foundRanks) ||
    !foundRanks.every((r) => isInt(r) && r >= 1 && r <= category.slots) ||
    new Set(foundRanks).size !== foundRanks.length
  ) {
    throw new HttpError(400, `foundRanks must be distinct ranks from 1 to ${category.slots}`);
  }
  if (!isInt(strikes) || strikes < 0 || strikes > SCORING.maxStrikes) {
    throw new HttpError(400, `strikes must be 0 to ${SCORING.maxStrikes}`);
  }

  const score = scoreCategory(foundRanks);
  await sql`
    insert into results (puzzle_date, category_id, found_ranks, strikes, score)
    values (${date}, ${category.id}, ${foundRanks}, ${strikes}, ${score})`;
  const response: ResultResponse = { score };
  return json(response, 201);
});
