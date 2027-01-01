import type { SearchBattle } from "@budlearn/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { api } from "@/lib/api";
import { battlesQuery, searchQuery } from "./queries";

/**
 * Looks for an opponent, or waits for a friend to use the code, for as long as the component that calls it is there. Opens
 * the battle as soon as there is one.
 */
export function useSearch(search: SearchBattle, onStop: () => void) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const query = searchQuery(search);
  const { data, isError } = useQuery(query);
  const seconds = useSeconds();
  const battleId = data?.battleId;
  const open = (id: string) => void navigate({ to: "/battles/$id", params: { id } });
  const openFound = useEffectEvent(open);
  useEffect(() => {
    if (battleId) openFound(battleId);
  }, [battleId]);
  // Leaving the page any other way also ends the search, or someone would be matched with nobody.
  // React mounts twice in development, and leaving in between would take back the code that was just given out.
  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    clearTimeout(leaving.current);
    return () => {
      leaving.current = setTimeout(() => {
        void api
          .leaveBattleSearch()
          // Someone may have been found just before, and then the page has to say so.
          .then(() => queryClient.invalidateQueries({ queryKey: battlesQuery.queryKey }))
          .catch(() => {});
      });
    };
  }, [queryClient]);

  const stop = useMutation({
    mutationFn: async () => {
      await queryClient.cancelQueries({ queryKey: query.queryKey });
      return api.leaveBattleSearch();
    },
    // An opponent may have been found just before.
    onSuccess: ({ battleId: found }) => (found ? open(found) : onStop()),
    onError: onStop,
  });

  return {
    code: data?.code ?? null,
    isDeclined: data?.declined ?? false,
    isOffline: isError,
    seconds,
    time: `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`,
    stop: () => stop.mutate(),
    isStopping: stop.isPending,
  };
}

function useSeconds() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const startedAt = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - startedAt) / 1000)), 1000);
    return () => clearInterval(timer);
  }, []);
  return seconds;
}
