import { z } from "zod";

export const apiErrorSchema = z.object({
  error: z.object({
    code: z.enum(["unauthorized", "not_found", "bad_request", "payload_too_large", "internal_error"]),
    message: z.string(),
  }),
});

export type ApiErrorBody = z.infer<typeof apiErrorSchema>;
export type ApiErrorCode = ApiErrorBody["error"]["code"];
