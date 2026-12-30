import { apiErrorSchema, type ApiErrorCode } from "@budlearn/contracts";
import { z } from "zod";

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

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal | undefined;
}

/** What each feature's calls are built on. */
export interface Http {
  baseUrl: string;
  /** Sends a request and checks the reply against `schema`. Throws an `ApiError` when the server refuses. */
  request: <T>(path: string, schema: z.ZodType<T>, options?: RequestOptions) => Promise<T>;
}

/** For replies with nothing in them. */
export const noContent = z.null();

export function createHttp({ baseUrl = "", fetch = globalThis.fetch.bind(globalThis) }: ApiClientOptions = {}): Http {
  async function request<T>(path: string, schema: z.ZodType<T>, options: RequestOptions = {}): Promise<T> {
    const { method = "GET", body, signal } = options;
    const isForm = body instanceof FormData;
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      credentials: "include",
      headers: { Accept: "application/json", ...(body !== undefined && !isForm && { "Content-Type": "application/json" }) },
      body: isForm ? body : body === undefined ? null : JSON.stringify(body),
      signal: signal ?? null,
    });
    const result: unknown = await response.json().catch(() => null);

    if (!response.ok) {
      const parsed = apiErrorSchema.safeParse(result);
      throw parsed.success
        ? new ApiError(response.status, parsed.data.error.code, parsed.data.error.message)
        : new ApiError(response.status, "unknown", "The server couldn't complete the request.");
    }
    return schema.parse(result);
  }

  return { baseUrl, request };
}
