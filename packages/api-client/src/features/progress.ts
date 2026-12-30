import { progressSchema } from "@budlearn/contracts";
import { type Http } from "../http.ts";

export const progress = ({ request }: Http) => ({
  /** Days follow the given time zone, such as Asia/Manila. */
  getProgress: (timeZone: string, signal?: AbortSignal) =>
    request(`/api/progress?${new URLSearchParams({ timeZone })}`, progressSchema, { signal }),
});
