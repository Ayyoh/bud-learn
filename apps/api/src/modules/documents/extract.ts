import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";
import type { DocumentFormat } from "./format.ts";
import type { ImageReader } from "./image.ts";

const MAX_PAGES = 1000;
const MAX_CHARS = 2_000_000;

/** A problem with the file itself. The message is shown to the student and retrying won't help. */
export class UnreadableDocumentError extends Error {}

export interface ExtractedDocument {
  pages: { number: number | null; text: string }[];
  pageCount: number | null;
}

/** Postgres can't store null characters, and extracted text is full of trailing spaces and gaps. */
const tidy = (text: string) =>
  text
    .replaceAll("\u0000", "")
    .replace(/\r\n?/g, "\n")
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .toWellFormed()
    .trim();

async function readPdf(content: Uint8Array): Promise<ExtractedDocument> {
  // The reader takes over the buffer it is given, so it gets a copy.
  const pdf = await getDocumentProxy(content.slice()).catch((error: unknown) => {
    throw new UnreadableDocumentError(
      error instanceof Error && error.name === "PasswordException"
        ? "This PDF is password-protected. Remove the password, then upload it again."
        : "This PDF is damaged or isn't a real PDF.",
    );
  });
  try {
    if (pdf.numPages > MAX_PAGES) {
      throw new UnreadableDocumentError(`This PDF has more than ${MAX_PAGES} pages. Split it into smaller files.`);
    }
    const { text } = await extractText(pdf, { mergePages: false });
    return { pages: text.map((page, index) => ({ number: index + 1, text: page })), pageCount: pdf.numPages };
  } finally {
    await pdf.loadingTask.destroy();
  }
}

async function readDocx(content: Uint8Array): Promise<ExtractedDocument> {
  const { value } = await mammoth.extractRawText({ buffer: Buffer.from(content) }).catch(() => {
    throw new UnreadableDocumentError("This Word file is damaged or password-protected.");
  });
  return { pages: [{ number: null, text: value }], pageCount: null };
}

function readText(content: Uint8Array): ExtractedDocument {
  const isUtf16 = content[0] === 0xff && content[1] === 0xfe;
  try {
    const text = new TextDecoder(isUtf16 ? "utf-16le" : "utf-8", { fatal: true }).decode(content);
    return { pages: [{ number: null, text }], pageCount: null };
  } catch {
    throw new UnreadableDocumentError("This file isn't plain text. Save it with UTF-8 encoding, then upload it again.");
  }
}

const isImage = (format: DocumentFormat) => format === "png" || format === "jpeg";

export async function extractDocument(
  format: DocumentFormat,
  content: Uint8Array,
  readImage: ImageReader,
): Promise<ExtractedDocument> {
  const readPicture = async () => ({ pages: [{ number: null, text: await readImage(content) }], pageCount: null });
  const read = { pdf: readPdf, docx: readDocx, text: readText, png: readPicture, jpeg: readPicture }[format];
  const { pages, pageCount } = await read(content);
  const tidied = pages.map(({ number, text }) => ({ number, text: tidy(text) })).filter(({ text }) => text);
  if (tidied.length === 0) {
    throw new UnreadableDocumentError(
      format === "pdf"
        ? "No text found. This PDF may be scanned pages or photos. Upload the pages as PNG or JPG images instead."
        : isImage(format)
          ? "Nothing to study was found in this image."
          : "This file has no text in it.",
    );
  }
  if (tidied.reduce((sum, { text }) => sum + text.length, 0) > MAX_CHARS) {
    throw new UnreadableDocumentError("This document has too much text. Split it into smaller files.");
  }
  return { pages: tidied, pageCount };
}
