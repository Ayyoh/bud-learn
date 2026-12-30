import { idSchema, timeZoneSchema } from "@budlearn/contracts";
import type { Context } from "hono";
import type { z } from "zod";
import { AppError, notFound } from "../core/errors.ts";

export async function parseBody<T extends z.ZodType>(c: Context, schema: T): Promise<z.output<T>> {
  const body: unknown = await c.req.json().catch(() => {
    throw new AppError("bad_request", "The request isn't valid JSON.");
  });
  const result = schema.safeParse(body);
  if (!result.success) throw new AppError("bad_request", result.error.issues[0]?.message ?? "Invalid request.");
  return result.data;
}

/** An id that isn't a UUID can't match anything, so it is simply not found. */
export function parseId(c: Context): string {
  const result = idSchema.safeParse(c.req.param("id"));
  if (!result.success) throw notFound();
  return result.data;
}

export function parseTimeZone(c: Context): string {
  const result = timeZoneSchema.safeParse(c.req.query("timeZone"));
  if (!result.success) throw new AppError("bad_request", "Unknown time zone.");
  return result.data;
}

export function orNotFound<T>(value: T | null | undefined | false): T {
  if (!value) throw notFound();
  return value;
}
