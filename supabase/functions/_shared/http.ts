// Shared request handling: CORS, JSON responses, date checks, the day cache lookup.
import { isIsoDate, isPlayable } from "../../../src/core/daily.ts";
import { dayCache, type LoadedDay } from "./puzzle.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Expose-Headers": "x-day-cache",
};

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json", ...headers },
  });
}

/** Wraps a handler: CORS preflight, method check, and errors as JSON. */
export function serve(method: "GET" | "POST", handler: (req: Request) => Promise<Response>) {
  Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    if (req.method !== method) return json({ error: "method not allowed" }, 405);
    try {
      return await handler(req);
    } catch (err) {
      if (err instanceof HttpError) return json({ error: err.message }, err.status);
      console.error(err);
      return json({ error: "internal error" }, 500);
    }
  });
}

export async function readBody(req: Request): Promise<Record<string, unknown>> {
  try {
    const body = await req.json();
    if (body && typeof body === "object" && !Array.isArray(body)) return body;
  } catch {
    // fall through
  }
  throw new HttpError(400, "body must be a JSON object");
}

export function requireString(body: Record<string, unknown>, key: string, maxLength = 200) {
  const value = body[key];
  if (typeof value !== "string" || value.length > maxLength) {
    throw new HttpError(400, `${key} must be a string of at most ${maxLength} characters`);
  }
  return value;
}

/** Checks the date and returns its puzzle from the day cache. */
export async function getDay(date: string): Promise<{ day: LoadedDay; hit: boolean }> {
  if (!isIsoDate(date)) throw new HttpError(400, "date must be an ISO date (YYYY-MM-DD)");
  if (!isPlayable(date, Date.now())) throw new HttpError(403, "that date has not started yet");
  const { value, hit } = await dayCache.get(date);
  if (!value) throw new HttpError(404, "no puzzle for that date");
  return { day: value, hit };
}

export const cacheHeader = (hit: boolean) => ({ "x-day-cache": hit ? "hit" : "miss" });
