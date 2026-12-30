import { statisticsSchema } from "@budlearn/contracts";
import { type Http } from "../http.ts";

export const statistics = ({ request }: Http) => ({
  getStatistics: (signal?: AbortSignal) => request("/api/statistics", statisticsSchema, { signal }),
});
