import type { ChangeTopic } from "@budlearn/contracts";
import { type InvalidateQueryFilters, useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent } from "react";
import { renewSuggestions } from "@/features/friends";
import { showTyping } from "@/features/messages";
import { useCollectRewards } from "@/features/rewards";
import { followChanges } from "@/lib/changes";

/** Changes mostly come several at a time. */
const GATHER_MS = 200;
/** Long enough for the page where something was earned to celebrate it first. */
const REWARDS_MS = 3_000;

const all = (...keys: string[]): InvalidateQueryFilters[] => keys.map((key) => ({ queryKey: [key] }));
/** Only a list, for when what is opened from it has to stay as it is. */
const list = (key: string): InvalidateQueryFilters => ({ queryKey: [key], exact: true });

/** What shows each kind of change. Rewards are left out here, because new ones are celebrated too. */
const shownIn: Record<ChangeTopic, InvalidateQueryFilters[]> = {
  account: all("current-user", "profile-card"),
  profile: all("profile"),
  look: all("wardrobe", "pictures", "profile-card", "profile-privacy"),
  friends: all("friends", "person", "shared-sets", "weekly-ranking", "profile-card", "messages", "groups"),
  notifications: all("notifications"),
  messages: all("messages"),
  groups: all("groups", "messages", "group-goals"),
  goals: all("group-goals"),
  reports: all("reports"),
  sharing: all("shared-sets"),
  challenges: all("battle-challenges"),
  battles: all("battles", "profile-card", "person"),
  rewards: all("profile-card", "statistics", "weekly-ranking"),
  study: all("quizzes", "decks", "weak-topics", "progress", "statistics", "profile-card"),
  documents: all("documents"),
  subjects: all("subjects", "progress", "weak-topics"),
  conversations: [list("conversations")],
  planner: all("calendar", "reminders"),
  drawings: all("drawings"),
};

/** Keeps every page up to date with what happens elsewhere: other students, the AI's work, and other tabs and devices. */
export function LiveUpdates() {
  const queryClient = useQueryClient();
  const collectRewards = useCollectRewards();

  const show = useEffectEvent((topics: Set<ChangeTopic>) => {
    const filters = new Map([...topics].flatMap((topic) => shownIn[topic]).map((filter) => [JSON.stringify(filter), filter]));
    for (const filter of filters.values()) void queryClient.invalidateQueries(filter);
    if (topics.has("friends")) void renewSuggestions(queryClient);
  });
  const collect = useEffectEvent(() => void collectRewards({ quiet: true }));

  useEffect(() => {
    const gathered = new Set<ChangeTopic>();
    let showing: ReturnType<typeof setTimeout> | undefined;
    let collecting: ReturnType<typeof setTimeout> | undefined;
    function showSoon() {
      clearTimeout(showing);
      showing = setTimeout(() => {
        // The student is changing something here, which already shows and would be undone by an answer from before it.
        if (queryClient.isMutating() > 0) return showSoon();
        show(new Set(gathered));
        gathered.clear();
      }, GATHER_MS);
    }
    const stop = followChanges((topics) => {
      for (const topic of topics) gathered.add(topic);
      showSoon();
      if (!topics.includes("rewards")) return;
      clearTimeout(collecting);
      collecting = setTimeout(collect, REWARDS_MS);
    }, showTyping);
    return () => {
      stop();
      clearTimeout(showing);
      clearTimeout(collecting);
    };
  }, [queryClient]);
  return null;
}
