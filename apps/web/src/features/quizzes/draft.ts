import { idSchema } from "@budlearn/contracts";

export interface Draft {
  /** Becomes the attempt's id, so sending it twice can't record it twice. */
  attemptId: string;
  index: number;
  /** By question id. */
  responses: Record<string, string>;
}

function isDraft(value: unknown): value is Draft {
  if (!value || typeof value !== "object") return false;
  const { attemptId, index, responses } = value as Record<string, unknown>;
  return (
    idSchema.safeParse(attemptId).success &&
    Number.isInteger(index) &&
    Number(index) >= 0 &&
    typeof responses === "object" &&
    responses !== null &&
    Object.values(responses).every((response) => typeof response === "string")
  );
}

const key = (quizId: string) => `budlearn-quiz-${quizId}`;

export const newDraft = (): Draft => ({ attemptId: crypto.randomUUID(), index: 0, responses: {} });

/** Unfinished answers survive a reload, but not closing the tab. */
export function loadDraft(quizId: string): Draft | null {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(key(quizId)) ?? "null");
    return isDraft(saved) ? saved : null;
  } catch {
    return null;
  }
}

export function saveDraft(quizId: string, draft: Draft | null) {
  try {
    if (draft) sessionStorage.setItem(key(quizId), JSON.stringify(draft));
    else sessionStorage.removeItem(key(quizId));
  } catch {
    // Blocked storage only means a reload would lose the answers.
  }
}
