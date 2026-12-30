import "katex/dist/katex.min.css";
import type { Source } from "@budlearn/contracts";
import { memo, useMemo } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { CITATION_LINK, remarkCitations } from "./cite";
import { normalizeMath } from "./math";

const components: Components = {
  // Loading an image from an AI reply could leak data to another site.
  img: ({ alt }) => <span>{alt}</span>,
  table: ({ children }) => (
    <div className="overflow-x-auto">
      <table>{children}</table>
    </div>
  ),
};

interface MarkdownProps {
  text: string;
  /** Passages the text may cite as [1]. */
  sources?: Source[];
  onCite?: (number: number) => void;
}

const NO_SOURCES: Source[] = [];

export const Markdown = memo(function Markdown({ text, sources = NO_SOURCES, onCite }: MarkdownProps) {
  const numbers = useMemo(() => sources.map(({ number }) => number), [sources]);
  const withCitations = useMemo<Components>(
    () => ({
      ...components,
      a: ({ href, children }) => {
        const number = href?.startsWith(CITATION_LINK) ? Number(href.slice(CITATION_LINK.length)) : null;
        if (number === null) {
          return (
            <a href={href} target="_blank" rel="noreferrer noopener">
              {children}
            </a>
          );
        }
        return (
          <button
            type="button"
            aria-label={`Show source ${number}`}
            onClick={() => onCite?.(number)}
            className="mx-0.5 inline-flex h-4.5 min-w-4.5 items-center justify-center rounded bg-secondary px-1 align-text-top text-xs font-medium tabular-nums hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {number}
          </button>
        );
      },
    }),
    [onCite],
  );
  return (
    <div className="markdown">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, [remarkMath, { singleDollarTextMath: false }], [remarkCitations, { numbers }]]}
        rehypePlugins={[rehypeKatex]}
        components={withCitations}
      >
        {normalizeMath(text)}
      </ReactMarkdown>
    </div>
  );
});
