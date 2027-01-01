import { idSchema } from "@budlearn/contracts";

/** What to make a quiz or deck from, carried in the address by links such as "Quiz me" on a document. */
export interface StudySearch {
  document?: string | undefined;
  topic?: string | undefined;
  focus?: string | undefined;
}

const FOCUS_MAX_LENGTH = 200;

export const validateStudySearch = (search: Record<string, unknown>): StudySearch => ({
  document: idSchema.safeParse(search.document).data,
  topic: idSchema.safeParse(search.topic).data,
  focus: typeof search.focus === "string" ? search.focus.slice(0, FOCUS_MAX_LENGTH) : undefined,
});

export const isStudySearch = ({ document, topic, focus }: StudySearch) => Boolean(document ?? topic ?? focus);

/** As many of the ideas as fit in a focus. */
export function focusOn(concepts: string[]): string {
  let focus = "";
  for (const concept of new Set(concepts)) {
    const longer = focus ? `${focus}, ${concept}` : concept;
    if (longer.length <= FOCUS_MAX_LENGTH) focus = longer;
  }
  return focus;
}
