import { ApiError } from "@budlearn/api-client";

/** What the server said went wrong, or `fallback` when it never answered. */
export const errorMessage = (error: unknown, fallback: string) => (error instanceof ApiError ? error.message : fallback);

export const isNotFound = (error: unknown) => error instanceof ApiError && error.status === 404;
