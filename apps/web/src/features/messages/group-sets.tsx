import { useQuery } from "@tanstack/react-query";
import { LoadError, Loading } from "@/components/query-state";
import { GroupQuizCard } from "./group-quiz-card";
import { groupSetsQuery } from "./queries";
import { SetCard } from "./set-card";

/** Every quiz and deck that was sent to a group, for whoever joined later or can't find it in the chat. */
export function GroupSets({ groupId }: { groupId: string }) {
  const { data: sent, isError, refetch } = useQuery({ ...groupSetsQuery(groupId), refetchOnMount: "always" });
  if (!sent) {
    if (isError) return <LoadError message="Couldn't load what was shared." onRetry={() => void refetch()} />;
    return <Loading label="Loading quizzes and decks…" />;
  }
  if (sent.length === 0) {
    return <p className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">Nothing yet. Share one with the + in the chat.</p>;
  }
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {sent.map(
        ({ id, set, groupQuiz, mine, from }) =>
          set && (
            <li key={id}>
              {groupQuiz ? (
                <GroupQuizCard messageId={id} title={set.title} quiz={groupQuiz} className="h-full" />
              ) : (
                <SetCard messageId={id} set={{ ...set, score: null }} mine={mine} sender={from.name} receiver={null} className="h-full" />
              )}
            </li>
          ),
      )}
    </ul>
  );
}
