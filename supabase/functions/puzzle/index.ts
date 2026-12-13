// GET /puzzle?date=YYYY-MM-DD → the day's slots and categories, with no answers.
import { publicDay } from "../_shared/puzzle.ts";
import { HttpError, cacheHeader, getDay, json, serve } from "../_shared/http.ts";

serve("GET", async (req) => {
  const date = new URL(req.url).searchParams.get("date");
  if (!date) throw new HttpError(400, "date is required");
  const { day, hit } = await getDay(date);
  return json(publicDay(day), 200, cacheHeader(hit));
});
