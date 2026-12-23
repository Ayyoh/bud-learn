import { idSchema } from "@budlearn/contracts";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import type { z } from "zod";

export async function parseBody<T extends z.ZodType>(c: Context, schema: T): Promise<z.output<T>> {
  const body: unknown = await c.req.json().catch(() => {
    throw new HTTPException(400, { message: "The request isn't valid JSON." });
  });
  const result = schema.safeParse(body);
  if (!result.success) throw new HTTPException(400, { message: result.error.issues[0]?.message ?? "Invalid request." });
  return result.data;
}

/** An id that isn't a UUID can't match anything, so it is simply not found. */
export function parseId(c: Context): string {
  const result = idSchema.safeParse(c.req.param("id"));
  if (!result.success) throw new HTTPException(404, { message: "Not found." });
  return result.data;
}

export function orNotFound<T>(value: T | null | undefined | false): T {
  if (!value) throw new HTTPException(404, { message: "Not found." });
  return value;
}
