// POST /guess { date, categoryId, guess } → hit (with that one answer), miss or invalid.
// The browser tracks found answers and strikes; this only checks the guess.
import { matchGuess } from "../../../src/core/match.ts";
import type { GuessResponse } from "../../../src/core/api.ts";
import { findCategory } from "../_shared/puzzle.ts";
import {
  HttpError,
  cacheHeader,
  getDay,
  json,
  readBody,
  requireString,
  serve,
} from "../_shared/http.ts";

serve("POST", async (req) => {
  const body = await readBody(req);
  const { day, hit } = await getDay(requireString(body, "date", 10));
  const category = findCategory(day, requireString(body, "categoryId"));
  if (!category) throw new HttpError(404, "that category is not part of this day");

  const result = matchGuess(requireString(body, "guess", 100), category.answers);
  let response: GuessResponse;
  if (result.kind === "hit" || result.kind === "duplicate") {
    const a = category.answers.find((x) => x.rank === result.rank)!;
    response = {
      kind: "hit",
      answer: { rank: a.rank, name: a.name, value: a.value, display: a.display ?? null },
    };
  } else {
    response = { kind: result.kind };
  }
  return json(response, 200, cacheHeader(hit));
});
