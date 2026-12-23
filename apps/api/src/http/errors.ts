import type { ApiErrorBody, ApiErrorCode } from "@budlearn/contracts";
import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";

export function errorResponse(c: Context, status: ContentfulStatusCode, code: ApiErrorCode, message: string) {
  return c.json({ error: { code, message } } satisfies ApiErrorBody, status);
}
