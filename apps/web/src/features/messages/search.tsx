import { type ChatTarget, type FoundMessage, MESSAGE_SEARCH_MAX, MESSAGE_SEARCH_MIN } from "@budlearn/contracts";
import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { LoadError, Loading } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatMoment } from "@/lib/days";
import { chatSearchQuery } from "./queries";

/** How long the student has to stop typing before it searches. */
const PAUSE_MS = 300;

interface SearchProps {
  to: ChatTarget;
  onOpen: (message: FoundMessage) => void;
  onClose: () => void;
}

/** Finds words in one chat. Takes the place of the messages until one is chosen. */
export function Search({ to, onOpen, onClose }: SearchProps) {
  const [typed, setTyped] = useState("");
  const [words, setWords] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setWords(typed.trim()), PAUSE_MS);
    return () => clearTimeout(timer);
  }, [typed]);
  const isEnough = words.length >= MESSAGE_SEARCH_MIN;
  const { data: found, isError, refetch } = useQuery({ ...chatSearchQuery(to, words), enabled: isEnough, placeholderData: (before) => before });
  return (
    <div role="search" className="flex min-h-0 flex-1 flex-col" onKeyDown={({ key }) => key === "Escape" && onClose()}>
      <div className="flex shrink-0 items-center gap-2 border-b px-4 py-2">
        <Input
          type="search"
          autoFocus
          aria-label="Search this chat"
          placeholder="Search this chat"
          maxLength={MESSAGE_SEARCH_MAX}
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          className="h-8"
        />
        <Button variant="ghost" size="icon-sm" aria-label="Close the search" onClick={onClose}>
          <X aria-hidden />
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
        {!isEnough ? (
          <p className="px-4 py-12 text-center text-sm text-muted-foreground">Look for a word, a name of a quiz or part of a sentence.</p>
        ) : isError ? (
          <LoadError message="Couldn't search." onRetry={() => void refetch()} />
        ) : !found ? (
          <Loading label="Searching…" />
        ) : found.length === 0 ? (
          <p role="status" className="px-4 py-12 text-center text-sm text-muted-foreground">Nothing in this chat matches that.</p>
        ) : (
          <ul aria-label="Found messages">
            {found.map((message) => (
              <li key={message.id}>
                <button
                  type="button"
                  className="w-full rounded-lg px-3 py-2 text-left outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
                  onClick={() => onOpen(message)}
                >
                  <span className="flex items-baseline justify-between gap-3 text-xs text-muted-foreground">
                    <span className="truncate font-medium text-foreground">{message.mine ? "You" : message.from}</span>
                    <time dateTime={message.sentAt} className="shrink-0 tabular-nums">
                      {formatMoment(message.sentAt)}
                    </time>
                  </span>
                  <span className="mt-0.5 line-clamp-2 text-sm wrap-anywhere">
                    <Marked text={message.text} words={words} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/** Text with the first place where the words are standing out. */
function Marked({ text, words }: { text: string; words: string }) {
  const start = text.toLowerCase().indexOf(words.toLowerCase());
  if (start < 0) return text;
  const end = start + words.length;
  return (
    <>
      {text.slice(0, start)}
      <mark className="rounded-xs bg-yellow-200 text-black">{text.slice(start, end)}</mark>
      {text.slice(end)}
    </>
  );
}
