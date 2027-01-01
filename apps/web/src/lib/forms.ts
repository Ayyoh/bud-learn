import { type KeyboardEvent, useEffect, useRef, useState } from "react";

/** Keeps a half-written form through a reload or a visit to another page, until the tab is closed. */
export function useSavedForm<T extends object>(key: string, initial: () => T, isValid: (saved: Partial<T>) => boolean) {
  const [value, setValue] = useState<T>(() => {
    try {
      const saved: unknown = JSON.parse(sessionStorage.getItem(key) ?? "null");
      if (saved && typeof saved === "object" && isValid(saved)) return saved as T;
    } catch {
      // Blocked or damaged storage only means starting from an empty form.
    }
    return initial();
  });

  function save(next: T) {
    setValue(next);
    try {
      sessionStorage.setItem(key, JSON.stringify(next));
    } catch {
      // The form still works; it just won't survive a reload.
    }
  }
  function clear() {
    try {
      sessionStorage.removeItem(key);
    } catch {
      // Nothing was saved.
    }
  }
  return { value, save, clear };
}

interface ValidationError {
  issues: readonly { path: readonly PropertyKey[]; message: string }[];
}

/** The first problem for each field, in form order. */
export function fieldErrors(error: ValidationError): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) errors[String(issue.path[0])] ??= issue.message;
  return errors;
}

/** Shows the first thing wrong with a form next to the field it belongs to, and moves there. */
export function useFirstIssue() {
  const form = useRef<HTMLFormElement>(null);
  const [issue, setIssue] = useState<{ path: string; message: string }>();
  useEffect(() => {
    // A group of choices is marked as a whole, so its first choice takes the focus.
    if (issue) form.current?.querySelector<HTMLElement>("[aria-invalid=true], [data-invalid] input")?.focus();
  }, [issue]);
  return {
    form,
    show(problem: ValidationError | undefined) {
      const first = problem?.issues[0];
      setIssue(first && { path: first.path.join("."), message: first.message });
    },
    /** The message for exactly this field, such as "cards.2.front". With "accepted.*", for anything in that list. */
    at(path: string) {
      const matches = path.endsWith("*") ? issue?.path.startsWith(path.slice(0, -1)) : issue?.path === path;
      return matches ? issue?.message : undefined;
    },
  };
}

/** In a long form, Enter in a one-line field shouldn't send everything. */
export function ignoreEnter(event: KeyboardEvent<HTMLFormElement>) {
  if (event.key === "Enter" && event.target instanceof HTMLInputElement) event.preventDefault();
}
