interface ValidationError {
  issues: readonly { path: readonly PropertyKey[]; message: string }[];
}

/** The first problem for each field, in form order. */
export function fieldErrors(error: ValidationError): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) errors[String(issue.path[0])] ??= issue.message;
  return errors;
}
