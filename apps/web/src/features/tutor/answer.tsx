import { citedNumbers, normalizeCitations, type Source } from "@budlearn/contracts";
import { useCallback, useId, useMemo, useState } from "react";
import { Markdown } from "@/components/markdown/markdown";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

/** These formats are stored as Markdown, so their passages can hold formulas and tables. */
const isMarkdown = (name: string) => /\.(png|jpe?g|md)$/i.test(name);

const place = ({ documentName, page }: Source) => (page ? `${documentName}, page ${page}` : documentName);

/** A tutor reply with the document passages it cites. */
export function Answer({ text: raw, sources }: { text: string; sources: Source[] }) {
  const text = normalizeCitations(raw);
  const id = useId();
  const [open, setOpen] = useState<number | null>(null);
  const cited = useMemo(() => {
    const numbers = citedNumbers(text);
    return sources.filter(({ number }) => numbers.has(number));
  }, [sources, text]);

  const showSource = useCallback(
    (number: number) => {
      setOpen(number);
      // Waits for the passage to expand, so the scroll takes its height into account.
      requestAnimationFrame(() => {
        const row = document.getElementById(`${id}-${number}`);
        row?.scrollIntoView({ block: "center" });
        row?.querySelector("button")?.focus({ preventScroll: true });
      });
    },
    [id],
  );

  return (
    <>
      <Markdown text={text} sources={cited} onCite={showSource} />
      {cited.length > 0 && (
        <section aria-label="Sources" className="mt-4 rounded-xl border text-sm">
          <h3 className="px-4 pt-3 pb-1 text-xs font-medium text-muted-foreground">From your documents</h3>
          <ul className="divide-y">
            {cited.map((source) => {
              const { number, documentId, documentName, page, excerpt } = source;
              const expanded = open === number;
              return (
                <li key={number} id={`${id}-${number}`}>
                  <button
                    type="button"
                    aria-expanded={expanded}
                    onClick={() => setOpen(expanded ? null : number)}
                    className="flex w-full gap-3 rounded-xl px-4 py-2.5 text-left outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <span className="text-muted-foreground tabular-nums">{number}</span>
                    <span className="wrap-anywhere">{place(source)}</span>
                  </button>
                  {expanded && (
                    <div className="px-4 pb-4 pl-10">
                      {/* A PDF breaks every printed line, which would leave ragged lines here. */}
                      <blockquote
                        className={cn(
                          "max-h-64 overflow-y-auto text-muted-foreground wrap-anywhere",
                          !page && !isMarkdown(documentName) && "whitespace-pre-wrap",
                        )}
                      >
                        {isMarkdown(documentName) ? <Markdown text={excerpt} /> : excerpt}
                      </blockquote>
                      <a
                        href={`${api.documentFileUrl(documentId)}${page ? `#page=${page}` : ""}`}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-2 inline-block underline underline-offset-4"
                      >
                        Open original
                      </a>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}
