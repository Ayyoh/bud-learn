import { apiErrorSchema, currentUserSchema, type ApiErrorCode, type CurrentUser } from "@budlearn/contracts";
import type { z } from "zod";

export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode | "unknown";

  constructor(status: number, code: ApiErrorCode | "unknown", message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export interface ApiClientOptions {
  /** Origin of the API. Empty for a browser app served from the same origin. */
  baseUrl?: string;
  fetch?: typeof globalThis.fetch;
}

export function createApiClient({ baseUrl = "", fetch = globalThis.fetch.bind(globalThis) }: ApiClientOptions = {}) {
  async function get<T>(path: string, schema: z.ZodType<T>, signal?: AbortSignal): Promise<T> {
    const response = await fetch(`${baseUrl}${path}`, {
      credentials: "include",
      headers: { Accept: "application/json" },
      signal: signal ?? null,
    });
    const body: unknown = await response.json().catch(() => null);

    if (!response.ok) {
      const parsed = apiErrorSchema.safeParse(body);
      throw parsed.success
        ? new ApiError(response.status, parsed.data.error.code, parsed.data.error.message)
        : new ApiError(response.status, "unknown", "The server couldn't complete the request.");
    }
    return schema.parse(body);
  }

  return {
    /** The signed-in student, or null when nobody is signed in. */
    async getCurrentUser(signal?: AbortSignal): Promise<CurrentUser | null> {
      try {
        return await get("/api/me", currentUserSchema, signal);
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
