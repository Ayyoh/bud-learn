import { ONLINE_SIGN_MS } from "@budlearn/contracts";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

/** Tells friends that the student is online, for as long as BudLearn is in view. */
export function Presence() {
  useQuery({
    queryKey: ["presence"],
    queryFn: ({ signal }) => api.sayOnline(signal),
    refetchInterval: ONLINE_SIGN_MS,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
  });
  return null;
}
