import type { Context } from "hono";
import { errorResponse } from "../../http/errors.ts";
import { type CreateResult, SETS_AT_ONCE, SETS_PER_STUDENT } from "./service.ts";

/** Answers a request for a new quiz or deck. `plural` names what the student already has. */
export function createdResponse(c: Context, result: CreateResult, plural: string) {
  if ("id" in result) return c.json(result, 201);
  if (result.problem === "too-many") {
    return errorResponse(c, 409, "conflict", `You can keep ${SETS_PER_STUDENT} ${plural}. Delete one first.`);
  }
  if (result.problem === "busy") {
    return errorResponse(c, 429, "rate_limited", `${SETS_AT_ONCE} are already being written. Wait for one to finish.`);
  }
  return errorResponse(c, 404, "not_found", "Not found.");
}
