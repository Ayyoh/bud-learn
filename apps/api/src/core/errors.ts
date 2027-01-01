import type { ApiErrorCode } from "@budlearn/contracts";

/**
 * A request that can't be carried out, with a message written for the student. Features throw it without knowing who is
 * asking, and whatever carries the request turns it into an answer. For the website that is http/errors.ts.
 */
export class AppError extends Error {
  readonly code: ApiErrorCode;

  constructor(code: ApiErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

/** Also used for things that belong to someone else, so nobody can find out that they exist. */
export const notFound = (message = "Not found.") => new AppError("not_found", message);
