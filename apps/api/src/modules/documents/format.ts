import type { DOCUMENT_EXTENSIONS } from "@budlearn/contracts";

type Extension = (typeof DOCUMENT_EXTENSIONS)[number];
export type DocumentFormat = "pdf" | "docx" | "text" | "png" | "jpeg";

const formats: Record<Extension, DocumentFormat> = {
  ".pdf": "pdf",
  ".docx": "docx",
  ".txt": "text",
  ".md": "text",
  ".png": "png",
  ".jpg": "jpeg",
  ".jpeg": "jpeg",
};

/** How files of each format begin. Plain text has no such mark. */
const signatures: Partial<Record<DocumentFormat, string>> = {
  pdf: "%PDF-",
  docx: "PK",
  png: "\x89PNG\r\n\x1a\n",
  jpeg: "\xff\xd8\xff",
};

export const contentTypes: Record<DocumentFormat, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  // Never text/html, so an uploaded file can't run as a page on BudLearn's address.
  text: "text/plain; charset=utf-8",
  png: "image/png",
  jpeg: "image/jpeg",
};

/** Goes by the name, then checks that the content agrees. Null means the file isn't supported. */
export function detectFormat(name: string, content: Uint8Array): DocumentFormat | null {
  const extension = /\.[^.]+$/.exec(name.toLowerCase())?.[0] ?? "";
  const format = Object.hasOwn(formats, extension) ? formats[extension as Extension] : null;
  if (!format) return null;
  const signature = signatures[format] ?? "";
  return Buffer.from(content.subarray(0, signature.length)).toString("latin1") === signature ? format : null;
}

/** Keeps the student's file name but drops any folder, control characters and excess length. */
export function cleanName(name: string): string {
  const base = name.split(/[/\\]/).at(-1) ?? "";
  // eslint-disable-next-line no-control-regex
  return base.replace(/[\u0000-\u001f\u007f]/g, "").toWellFormed().trim().slice(-200) || "Untitled";
}
