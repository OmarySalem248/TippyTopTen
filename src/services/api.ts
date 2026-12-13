// Typed calls to the game's edge functions. Every response is validated before use.
import type { z } from "zod";
import type { GuessResponse, PuzzleResponse, ResultResponse, RevealResponse } from "../core/api.ts";
import {
  ErrorResponseSchema,
  GuessResponseSchema,
  PuzzleResponseSchema,
  ResultResponseSchema,
  RevealResponseSchema,
} from "../core/schema.ts";

const BASE = `${import.meta.env.VITE_SUPABASE_URL ?? "http://localhost:54321"}/functions/v1`;

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, schema: z.ZodType<T>, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}/${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "Can't reach the game server. Check your connection and try again.");
  }
  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const parsed = ErrorResponseSchema.safeParse(json);
    throw new ApiError(res.status, parsed.success ? parsed.data.error : `HTTP ${res.status}`);
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) throw new ApiError(res.status, "Unexpected response from the game server.");
  return parsed.data;
}

export const getPuzzle = (date: string): Promise<PuzzleResponse> =>
  request(`puzzle?date=${encodeURIComponent(date)}`, PuzzleResponseSchema);

export const postGuess = (
  date: string,
  categoryId: string,
  guess: string,
): Promise<GuessResponse> => request("guess", GuessResponseSchema, { date, categoryId, guess });

export const postReveal = (date: string, categoryId: string): Promise<RevealResponse> =>
  request("reveal", RevealResponseSchema, { date, categoryId });

export const postResult = (
  date: string,
  categoryId: string,
  foundRanks: number[],
  strikes: number,
): Promise<ResultResponse> =>
  request("result", ResultResponseSchema, { date, categoryId, foundRanks, strikes });
