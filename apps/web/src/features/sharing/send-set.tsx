import type { ChatTarget } from "@budlearn/contracts";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Layers, ListChecks } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Modal } from "@/components/modal";
import { LoadError, Loading } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SendSetContext } from "@/features/friends";
import { api } from "@/lib/api";
import { plural } from "@/lib/text";
import { SendButton } from "./share-button";

/** A search only helps from about this many. */
const LONG = 8;

interface Receiver {
  to: ChatTarget;
  name: string;
  /** Shows only quizzes, for the group to take together. */
  isGroupQuiz?: boolean;
}

/** Lets the pages inside send a friend or a group a quiz or deck, in a window over the page the student is on. */
export function SendSetProvider({ children }: { children: ReactNode }) {
  const [receiver, setReceiver] = useState<Receiver | null>(null);
  // Still shown while the window fades out.
  const [shown, setShown] = useState(receiver);
  if (receiver && receiver !== shown) setShown(receiver);
  return (
    <SendSetContext value={setReceiver}>
      {children}
      <Modal title={shown?.isGroupQuiz ? `Group quiz for ${shown.name}` : `Share with ${shown?.name ?? "a friend"}`} open={receiver !== null} onClose={() => setReceiver(null)}>
        {shown && <Sets key={JSON.stringify(shown)} to={shown.to} isGroupQuiz={shown.isGroupQuiz ?? false} onLeave={() => setReceiver(null)} />}
      </Modal>
    </SendSetContext>
  );
}

function Sets({ to, isGroupQuiz, onLeave }: { to: ChatTarget; isGroupQuiz: boolean; onLeave: () => void }) {
  const [typed, setTyped] = useState("");
  // The same lists as on their own pages.
  const quizzes = useQuery({ queryKey: ["quizzes"], queryFn: ({ signal }) => api.listQuizzes(signal) });
  const decks = useQuery({ queryKey: ["decks"], queryFn: ({ signal }) => api.listDecks(signal) });
  if (!quizzes.data || !decks.data) {
    if (quizzes.isError || decks.isError) {
      return <LoadError message="Couldn't load your library." onRetry={() => void Promise.all([quizzes.refetch(), decks.refetch()])} />;
    }
    return <Loading label="Loading your library…" />;
  }
  const sets = [
    ...quizzes.data.map((quiz) => ({ ...quiz, kind: "quiz" as const, size: plural(quiz.questionCount, "question") })),
    ...decks.data.map((deck) => ({ ...deck, kind: "deck" as const, size: plural(deck.cardCount, "card") })),
  ].filter(({ kind, status }) => status === "ready" && (kind === "quiz" || !isGroupQuiz));
  if (sets.length === 0) {
    return (
      <div className="py-8 text-center">
        <p className="mb-4 text-sm text-muted-foreground">{isGroupQuiz ? "You have no quizzes yet." : "You have no quizzes or flashcards to share yet."}</p>
        <Button asChild variant="outline" size="sm">
          <Link to="/quizzes" onClick={onLeave}>
            Make a quiz
          </Link>
        </Button>
      </div>
    );
  }
  const found = sets.filter(({ title }) => title.toLowerCase().includes(typed.trim().toLowerCase()));
  return (
    <>
      <p className="mb-4 text-sm text-muted-foreground">
        {isGroupQuiz
          ? "Everyone takes it in their own time, you too. Whoever finishes sees the scores of all who did. Only the first try from now on counts."
          : "They get a copy of their own. Your results stay yours, and so do the documents it was made from."}
      </p>
      {sets.length > LONG && (
        <Input type="search" aria-label="Search your library" placeholder="Search your library" value={typed} onChange={(event) => setTyped(event.target.value)} className="mb-3" />
      )}
      {found.length > 0 ? (
        <ul className="divide-y rounded-xl border bg-card">
          {found.map(({ id, kind, title, size }) => {
            const Icon = kind === "quiz" ? ListChecks : Layers;
            return (
              <li key={id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
                <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                <div className="min-w-40 flex-1">
                  <p className="text-sm font-medium wrap-anywhere">{title}</p>
                  <p className="text-xs text-muted-foreground">{size}</p>
                </div>
                {isGroupQuiz ? (
                  <SendButton item={{ type: "group_quiz", id }} to={to} name={title} verbs={["Start", "Started"]} onSent={onLeave} />
                ) : (
                  <SendButton item={{ type: kind, id }} to={to} name={title} />
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="py-8 text-center text-sm text-muted-foreground">Nothing in your library matches that.</p>
      )}
    </>
  );
}
