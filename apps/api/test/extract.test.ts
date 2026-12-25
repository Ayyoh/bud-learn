import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { CHUNK_CHARS, chunkDocument } from "../src/modules/documents/chunk.ts";
import { extractDocument as extract } from "../src/modules/documents/extract.ts";
import { cleanName, detectFormat, type DocumentFormat } from "../src/modules/documents/format.ts";
import { makePdf } from "./pdf.ts";

const extractDocument = (format: DocumentFormat, content: Uint8Array) =>
  extract(format, content, () => Promise.reject(new Error("Not an image")));
const bytes = (text: string) => new TextEncoder().encode(text);

it("reads a PDF page by page, skipping blank pages but keeping their numbers", async () => {
  const pdf = makePdf("Cells are small.", "", "Plants make sugar.");
  const { pages, pageCount } = await extractDocument("pdf", pdf);
  expect(pageCount).toBe(3);
  expect(pages).toEqual([
    { number: 1, text: "Cells are small." },
    { number: 3, text: "Plants make sugar." },
  ]);
  expect(pdf.length).toBeGreaterThan(0);
});

it("reads Word and text files", async () => {
  const docx = new Uint8Array(readFileSync(new URL("fixtures/notes.docx", import.meta.url)));
  expect((await extractDocument("docx", docx)).pages[0]?.text).toBe(
    "Volcanoes release magma.\n\nEarthquakes shake the crust.",
  );
  const { pages } = await extractDocument("text", bytes("Título\r\n\r\n\r\n\r\nLínea \u0000 dos  "));
  expect(pages).toEqual([{ number: null, text: "Título\n\nLínea dos" }]);
});

it("explains what is wrong with a file it can't read", async () => {
  await expect(extractDocument("pdf", makePdf("", ""))).rejects.toThrow(/scanned/);
  await expect(extractDocument("pdf", bytes("%PDF-1.4 nonsense"))).rejects.toThrow(/damaged/);
  await expect(extractDocument("docx", bytes("PK nonsense"))).rejects.toThrow(/damaged/);
  await expect(extractDocument("text", new Uint8Array([0xc3, 0x28]))).rejects.toThrow(/UTF-8/);
  await expect(extractDocument("text", bytes(" \n "))).rejects.toThrow(/no text/);
});

it("checks that a file's content matches its name", () => {
  expect(detectFormat("Notes.PDF", makePdf("x"))).toBe("pdf");
  expect(detectFormat("notes.md", bytes("# Hi"))).toBe("text");
  expect(detectFormat("notes.pdf", bytes("<html>"))).toBeNull();
  expect(detectFormat("page.html", bytes("<html>"))).toBeNull();
  expect(detectFormat("notes", bytes("Hi"))).toBeNull();
  expect(cleanName("C:\\Users\\me\\Bio\u0007logy.pdf")).toBe("Biology.pdf");
});

it("cuts long text at sentences, overlapping, without losing any", () => {
  const sentences = Array.from({ length: 120 }, (_, index) => `Sentence number ${index} is about cells.`);
  const chunks = chunkDocument([{ number: 7, text: sentences.join(" ") }]);
  expect(chunks.length).toBeGreaterThan(3);
  for (const { page, content } of chunks) {
    expect(page).toBe(7);
    expect(content.length).toBeLessThanOrEqual(CHUNK_CHARS);
    expect(content).toMatch(/\.$/);
  }
  for (const sentence of sentences) expect(chunks.some(({ content }) => content.includes(sentence))).toBe(true);
});

it("cuts text that has nowhere to break, and never joins two pages", () => {
  const unbroken = chunkDocument([{ number: null, text: "x".repeat(CHUNK_CHARS * 2 + 5) }]);
  expect(unbroken.map(({ content }) => content.length)).toEqual([CHUNK_CHARS, CHUNK_CHARS, 5]);
  const pages = [
    { number: 1, text: "One." },
    { number: 2, text: "Two." },
  ];
  expect(chunkDocument(pages)).toEqual([
    { page: 1, content: "One." },
    { page: 2, content: "Two." },
  ]);
});
