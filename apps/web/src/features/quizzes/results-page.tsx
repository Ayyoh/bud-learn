import type { AttemptDetail } from "@budlearn/contracts";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, Check, Minus, X } from "lucide-react";
import { Markdown } from "@/components/markdown/markdown";
import { LoadError, Loading } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { Unavailable } from "@/components/unavailable";
import { PageBud } from "@/features/rewards";
import { ShareButton } from "@/features/sharing";
import { focusOn, OriginNote } from "@/features/study";
import { isNotFound } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { verdictLabels } from "./labels";
import { attemptQuery } from "./queries";

const icons = { correct: Check, partial: Minus, incorrect: X };

/** The results of one attempt. */
export function ResultsPage({ id }: { id: string }) {
  const { data: attempt, error, refetch } = useQuery(attemptQuery(id));
  if (!attempt) {
    if (isNotFound(error)) {
      return (
        <Unavailable title="These results aren't available">
          <Button asChild>
            <Link to="/quizzes">See your quizzes</Link>
          </Button>
        </Unavailable>
      );
    }
    if (error) return <LoadError message="Couldn't load your results." onRetry={() => void refetch()} />;
    return <Loading label="Loading results…" />;
  }

  const { quiz, topic, score, answers } = attempt;
  const correct = answers.filter(({ verdict }) => verdict === "correct").length;
  const missed = answers.filter(({ verdict }) => verdict !== "correct").map(({ concept }) => concept);
  // Back to the document it came from, which may say things general knowledge doesn't.
  const source = quiz.documentId ? { document: quiz.documentId } : topic && { topic: topic.id };
  return (
    <>
      <Button asChild variant="ghost" size="sm" className="-ml-3 max-w-full text-muted-foreground">
        <Link to="/quizzes/$id" params={{ id: quiz.id }}>
          <ArrowLeft aria-hidden />
          <span className="truncate">{quiz.title}</span>
        </Link>
      </Button>
      <h1 className="mt-3 text-4xl font-semibold tracking-tight tabular-nums">
        <span className="sr-only">Your score: </span>
        {score}%
        <PageBud small holding="pencil" />
      </h1>
      <p className="mt-2 text-muted-foreground">
        {correct} of {answers.length} fully correct
      </p>
      {missed.length > 0 && (
        <p className="mt-4 text-sm">
          <span className="font-medium">Go over: </span>
          {[...new Set(missed)].join(", ")}
        </p>
      )}
      <div className="mt-6 flex flex-wrap gap-2">
        {source && missed.length > 0 && (
          <Button asChild>
            <Link to="/quizzes" search={{ ...source, focus: focusOn(missed) }}>
              Practice what you missed
            </Link>
          </Button>
        )}
        {topic && missed.length > 0 && (
          <Button asChild variant="outline">
            <Link to="/tutor" search={{ topic: topic.id }}>
              Study with the tutor
            </Link>
          </Button>
        )}
        <Button asChild variant="outline">
          <Link to="/quizzes/$id" params={{ id: quiz.id }}>
            Take it again
          </Link>
        </Button>
        <ShareButton item={{ type: "result", attemptId: id }}>Challenge a friend</ShareButton>
      </div>
      <ol className="mt-10 space-y-4">
        {answers.map((answer, index) => (
          <AnswerCard key={answer.id} answer={answer} number={index + 1} />
        ))}
      </ol>
      {(!quiz.own || answers.some(({ feedback }) => feedback)) && (
        <p className="mt-8 text-xs text-muted-foreground">
          {quiz.own ? "Feedback is" : "Questions and feedback are"} written by AI. Check important facts.
        </p>
      )}
    </>
  );
}

function AnswerCard({ answer, number }: { answer: AttemptDetail["answers"][number]; number: number }) {
  const { prompt, type, response, verdict, correctAnswer, explanation, feedback, origin } = answer;
  const Icon = icons[verdict];
  return (
    <li className="rounded-xl border bg-card p-5">
      <p
        className={cn(
          "flex items-center gap-1.5 text-sm font-medium",
          verdict === "incorrect" ? "text-destructive" : verdict === "partial" && "text-muted-foreground",
        )}
      >
        <Icon aria-hidden className="size-4" />
        {number}. {verdictLabels[verdict]}
      </p>
      <div className="mt-3 font-medium">
        <Markdown text={prompt} />
      </div>
      <dl className="mt-4 space-y-3 text-sm">
        <div>
          <dt className="text-muted-foreground">Your answer</dt>
          <dd className="mt-0.5 whitespace-pre-wrap wrap-anywhere">
            {/* Choices may hold math; what the student typed is shown exactly as typed. */}
            {!response ? "No answer" : answer.options.length > 0 ? <Markdown text={response} /> : response}
          </dd>
        </div>
        {(verdict !== "correct" || type === "short_answer") && (
          <div>
            <dt className="text-muted-foreground">{type === "short_answer" ? "A full answer" : "Right answer"}</dt>
            <dd className="mt-0.5">
              <Markdown text={correctAnswer} />
            </dd>
          </div>
        )}
        {feedback && (
          <div>
            <dt className="text-muted-foreground">Feedback</dt>
            <dd className="mt-0.5">
              <Markdown text={feedback} />
            </dd>
          </div>
        )}
        {explanation && (
          <div>
            <dt className="text-muted-foreground">Why</dt>
            <dd className="mt-0.5">
              <Markdown text={explanation} />
            </dd>
          </div>
        )}
      </dl>
      {origin && (
        <div className="mt-4">
          <OriginNote origin={origin} />
        </div>
      )}
    </li>
  );
}
