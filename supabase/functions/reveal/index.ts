// POST /reveal { date, categoryId } → all answers, called once a round has ended.
// Accepted trade-off (see the spec): the server trusts the browser that the round is over.
import type { RevealResponse } from "../../../src/core/api.ts";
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

  const response: RevealResponse = {
    answers: category.answers.map((a) => ({
      rank: a.rank,
      name: a.name,
      value: a.value,
      display: a.display ?? null,
    })),
  };
  return json(response, 200, cacheHeader(hit));
});
