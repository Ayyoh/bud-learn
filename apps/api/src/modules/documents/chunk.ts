import type { ExtractedDocument } from "./extract.ts";

/** Fits the embedding model, and a handful fit in one tutor request on Groq's free plan. */
export const CHUNK_CHARS = 1000;
/** Repeated between neighbors so a sentence cut at a boundary is whole in one of them. */
const OVERLAP_CHARS = 150;
const BREAKS = ["\n\n", "\n", ". ", " "];

export interface Chunk {
  page: number | null;
  content: string;
}

/** The best place to cut in the second half of the window: a paragraph, line, sentence, then word. */
function cutPoint(text: string, start: number): number {
  const limit = start + CHUNK_CHARS;
  if (limit >= text.length) return text.length;
  for (const separator of BREAKS) {
    const at = text.lastIndexOf(separator, limit - separator.length);
    if (at > start + CHUNK_CHARS / 2) return at + separator.length;
  }
  return limit;
}

/** Chunks never span pages, so every citation can name its page. */
export function chunkDocument(pages: ExtractedDocument["pages"]): Chunk[] {
  return pages.flatMap(({ number, text }) => {
    const chunks: Chunk[] = [];
    let start = 0;
    while (start < text.length) {
      const end = cutPoint(text, start);
      const content = text.slice(start, end).toWellFormed().trim();
      if (content) chunks.push({ page: number, content });
      if (end >= text.length) break;
      const space = text.indexOf(" ", end - OVERLAP_CHARS);
      start = space > 0 && space < end ? space + 1 : end;
    }
    return chunks;
  });
}
