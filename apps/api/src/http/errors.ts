import type { ApiErrorBody, ApiErrorCode } from "@budlearn/contracts";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { AppError } from "../core/errors.ts";

const statusOf: Record<ApiErrorCode, ContentfulStatusCode> = {
  bad_request: 400,
  unauthorized: 401,
  not_found: 404,
  conflict: 409,
  payload_too_large: 413,
  rate_limited: 429,
  // Thrown on purpose, such as when the AI service is down. Anything unforeseen is a 500.
  internal_error: 503,
};

export function errorResponse(c: Context, status: ContentfulStatusCode, code: ApiErrorCode, message: string) {
  return c.json({ error: { code, message } } satisfies ApiErrorBody, status);
}

/** The one place where errors become responses. */
export function handleError(error: Error, c: Context) {
  if (error instanceof AppError) return errorResponse(c, statusOf[error.code], error.code, error.message);
  if (error instanceof HTTPException && error.status < 500) {
    const code = error.status === 404 ? "not_found" : "bad_request";
    return errorResponse(c, error.status, code, error.message || "The request isn't valid.");
  }
  console.error(`${c.req.method} ${c.req.path} failed:`, error);
  return errorResponse(c, 500, "internal_error", "Something went wrong on our side. Try again.");
}
