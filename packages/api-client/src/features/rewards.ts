import { type BuyFreeze, rewardsSchema } from "@budlearn/contracts";
import { type Http, noContent } from "../http.ts";

export const rewards = ({ request }: Http) => ({
  /** Days follow the given time zone, such as Asia/Manila. */
  getRewards: (timeZone: string, signal?: AbortSignal) =>
    request(`/api/rewards?${new URLSearchParams({ timeZone })}`, rewardsSchema, { signal }),
  buyFreeze: (freeze: BuyFreeze) => request("/api/streak-freezes", noContent, { method: "POST", body: freeze }),
});
