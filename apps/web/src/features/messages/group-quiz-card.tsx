import type { GroupQuiz } from "@budlearn/contracts";
import { Link, useNavigate } from "@tanstack/react-router";
import { UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/features/look";
import { useAnswerShared } from "@/features/sharing";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";

interface GroupQuizCardProps {
  messageId: string;
  title: string;
  quiz: GroupQuiz;
  className?: string;
}

/** A quiz the group takes together. The scores show once the student has one too. */
export function GroupQuizCard({ messageId, title, quiz: { finished, quizId, canStart, scores }, className }: GroupQuizCardProps) {
  return (
    <div className={cn("rounded-2xl border bg-background p-3.5", className)}>
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted">
          <UsersRound aria-hidden className="size-4" />
        </span>
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">Group quiz</p>
          <p className="text-sm font-medium wrap-anywhere">{title}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{finished === 0 ? "Nobody finished it yet" : `${finished} finished`}</p>
        </div>
      </div>
      {scores ? (
        <ol aria-label={`Scores in ${title}`} className="mt-3 space-y-1.5 border-t pt-3">
          {scores.map(({ username, name, border, avatar, score, isMe }) => (
            <li key={username} className={cn("flex items-center gap-2 text-sm", isMe && "font-medium")}>
              <Avatar name={name} border={border} picture={avatar} className="size-6 text-[0.625rem]" />
              <span className="min-w-0 flex-1 truncate">{isMe ? "You" : name}</span>
              <span className="tabular-nums">{score}%</span>
            </li>
          ))}
        </ol>
      ) : (
        <>
          {quizId ? (
            <Button asChild size="sm" className="mt-3 w-full">
              <Link to="/quizzes/$id" params={{ id: quizId }} aria-label={`Take ${title}`}>
                Take the quiz
              </Link>
            </Button>
          ) : (
            canStart && <Start messageId={messageId} title={title} />
          )}
          <p className="mt-2 text-xs text-muted-foreground">
            {quizId || canStart ? "Your first try counts. You see everyone's scores once you finish." : "This quiz was deleted, so it can't be started anymore."}
          </p>
        </>
      )}
    </div>
  );
}

/** Gives the student a copy of their own, so what they get in it counts in their progress too. */
function Start({ messageId, title }: { messageId: string; title: string }) {
  const navigate = useNavigate();
  const { add, isBusy, error } = useAnswerShared({ messageId }, ({ id }) => navigate({ to: "/quizzes/$id", params: { id } }));
  return (
    <>
      <Button size="sm" className="mt-3 w-full" disabled={isBusy} aria-label={`Take ${title}`} onClick={() => add.mutate()}>
        {add.isPending ? "Starting…" : "Take the quiz"}
      </Button>
      {error && (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {errorMessage(error, "That didn't work. Try again.")}
        </p>
      )}
    </>
  );
}
