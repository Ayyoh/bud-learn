import type { PlanSettings } from "@budlearn/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { subjectsQuery } from "@/features/subjects/queries";
import { api } from "@/lib/api";
import { timeZone } from "@/lib/days";
import { planQuery } from "./queries";

export function useMakePlan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (settings: PlanSettings) => api.makePlan({ ...settings, timeZone: timeZone() }),
    onSuccess: (plan) => {
      queryClient.setQueryData(planQuery.queryKey, plan);
      // A goal can bring new topics with it.
      void queryClient.invalidateQueries({ queryKey: subjectsQuery.queryKey });
    },
  });
}
