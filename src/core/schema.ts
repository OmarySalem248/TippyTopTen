// Zod schemas for the game API, used by the browser to validate every response.
// Each is checked against the plain types in api.ts, so the two cannot drift apart.
import { z } from "zod";
import type {
  GuessResponse,
  PublicCategory,
  PuzzleResponse,
  ResultResponse,
  RevealResponse,
  RevealedAnswer,
} from "./api.ts";

export const ThemeIdSchema = z.enum(["pop-culture", "world", "misc"]);

export const PublicCategorySchema = z.object({
  id: z.string(),
  title: z.string(),
  prompt: z.string().nullable(),
  unit: z.string(),
  source: z.object({ name: z.string(), url: z.string(), asOf: z.string() }),
  slots: z.number().int().positive(),
}) satisfies z.ZodType<PublicCategory>;

export const PuzzleResponseSchema = z.object({
  date: z.string(),
  number: z.number().int(),
  slots: z.array(
    z.object({
      theme: ThemeIdSchema,
      label: z.string(),
      category: PublicCategorySchema.nullable(),
    }),
  ),
}) satisfies z.ZodType<PuzzleResponse>;

export const RevealedAnswerSchema = z.object({
  rank: z.number().int().min(1),
  name: z.string(),
  value: z.number(),
  display: z.string().nullable(),
}) satisfies z.ZodType<RevealedAnswer>;

export const GuessResponseSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("hit"), answer: RevealedAnswerSchema }),
  z.object({ kind: z.literal("miss") }),
  z.object({ kind: z.literal("invalid") }),
]) satisfies z.ZodType<GuessResponse>;

export const RevealResponseSchema = z.object({
  answers: z.array(RevealedAnswerSchema),
}) satisfies z.ZodType<RevealResponse>;

export const ResultResponseSchema = z.object({
  score: z.number().int(),
}) satisfies z.ZodType<ResultResponse>;

export const ErrorResponseSchema = z.object({ error: z.string() });
