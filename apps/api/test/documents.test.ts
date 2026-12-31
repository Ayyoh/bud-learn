import {
  conversationDetailSchema,
  conversationListSchema,
  documentDetailSchema,
  documentListSchema,
  notificationListSchema,
  documentSchema,
  DOCUMENT_MAX_BYTES,
} from "@budlearn/contracts";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { afterAll, beforeEach, expect, it, vi } from "vitest";
import { documentChunk, documentJob } from "../src/infra/db/schema.ts";
import { createImageReader } from "../src/modules/documents/image.ts";
import { createNotificationsFeature } from "../src/modules/notifications/index.ts";
import { createPeopleFeature } from "../src/modules/people/index.ts";
import { createDocumentProcessor } from "../src/modules/documents/processor.ts";
import { createDocumentRepository } from "../src/modules/documents/repository.ts";
import { createTestApp, origin, streamOf, textReply, toolCall } from "./harness.ts";
import { makePdf } from "./pdf.ts";

const { app, db, close, dependencies, signUpWithCookie, removeUsers, script, tutorModel, summaryModel, files, visionModel, visionScript } =
  createTestApp();
const [ana, ben] = ["documents-ana@example.com", "documents-ben@example.com"] as const;
type Student = Awaited<ReturnType<typeof signUpWithCookie>>;

const documents = createDocumentRepository(db);
const notifications = createNotificationsFeature(dependencies, { people: createPeopleFeature(dependencies) }).service;
const readers = {
  notifications,
  summaryModel: dependencies.models.summary,
  readImage: createImageReader(dependencies.models.vision),
};
const processor = (overrides: Partial<Parameters<typeof createDocumentProcessor>[0]> = {}) =>
  createDocumentProcessor({ ...dependencies, documents, ...readers, ...overrides });
const process = async () => {
  while (await processor().runNext());
};

beforeEach(async () => {
  await removeUsers(ana, ben);
  files.clear();
  script.reply = async () => streamOf(textReply("Hello!"));
  tutorModel.doStreamCalls.length = 0;
  summaryModel.doGenerateCalls.length = 0;
  visionModel.doGenerateCalls.length = 0;
  Object.assign(visionScript, { text: "", finishReason: "stop" });
});
afterAll(close);

function upload({ cookie }: { cookie: string }, name: string, content: Uint8Array<ArrayBuffer> | string) {
  const body = new FormData();
  body.append("file", new File([content], name));
  return app.request(`${origin}/api/documents`, { method: "POST", headers: { Cookie: cookie, Origin: origin }, body });
}
const biology = makePdf("Mitochondria release energy.", "Chloroplasts capture sunlight.", "Ribosomes build proteins.");
async function uploadReady(student: Student, name = "Biology.pdf", content: Uint8Array<ArrayBuffer> | string = biology) {
  const { id } = documentSchema.parse(await (await upload(student, name, content)).json());
  await process();
  return id;
}
const detail = async ({ as }: Student, id: string) =>
  documentDetailSchema.parse(await (await as("GET", `/api/documents/${id}`)).json());
const newsOf = async ({ as }: Student) =>
  notificationListSchema.parse(await (await as("GET", "/api/notifications")).json()).map(({ kind, detail }) => [kind, detail]);
async function ask({ as }: Student, text: string, extra: object = {}) {
  const conversationId = crypto.randomUUID();
  const response = await as("POST", "/api/tutor/messages", { conversationId, messageId: crypto.randomUUID(), text, ...extra });
  const body = await response.text();
  if (response.status !== 200) return { status: response.status, body, answer: undefined, conversation: undefined };
  const conversation = conversationDetailSchema.parse(await (await as("GET", `/api/conversations/${conversationId}`)).json());
  return { status: 200, body, answer: conversation.messages.at(-1), conversation };
}
const promptOf = (call: number) => JSON.stringify(tutorModel.doStreamCalls[call]?.prompt);

it("requires sign-in", async () => {
  expect((await upload({ cookie: "" }, "a.txt", "Hi")).status).toBe(401);
  for (const [method, path] of [
    ["GET", ""],
    ["GET", `/${crypto.randomUUID()}`],
    ["GET", `/${crypto.randomUUID()}/file`],
    ["POST", `/${crypto.randomUUID()}/guide`],
    ["DELETE", `/${crypto.randomUUID()}`],
  ] as const) {
    expect((await app.request(`${origin}/api/documents${path}`, { method, headers: { Origin: origin } })).status).toBe(401);
  }
});

it("processes an upload, returns the original, and deletes everything", async () => {
  const student = await signUpWithCookie(ana);
  const response = await upload(student, "Biology – cells.pdf", biology);
  expect(response.status).toBe(201);
  const uploaded = documentSchema.parse(await response.json());
  expect(uploaded).toMatchObject({ name: "Biology – cells.pdf", status: "processing", size: biology.length });

  await process();
  expect(await detail(student, uploaded.id)).toMatchObject({ status: "ready", pageCount: 3, guide: { status: "none" } });

  const file = await student.as("GET", `/api/documents/${uploaded.id}/file`);
  expect(file.headers.get("content-type")).toBe("application/pdf");
  expect(file.headers.get("content-disposition")).toBe("inline; filename*=UTF-8''Biology%20%E2%80%93%20cells.pdf");
  expect(new Uint8Array(await file.arrayBuffer())).toEqual(biology);

  expect((await student.as("DELETE", `/api/documents/${uploaded.id}`)).status).toBe(200);
  expect(files.size).toBe(0);
  expect(await db.select().from(documentChunk).where(eq(documentChunk.documentId, uploaded.id))).toEqual([]);
  expect((await student.as("GET", `/api/documents/${uploaded.id}`)).status).toBe(404);
});

it("refuses files it can't use and stores nothing", async () => {
  const student = await signUpWithCookie(ana);
  expect((await upload(student, "page.html", "<script>")).status).toBe(400);
  expect((await upload(student, "fake.pdf", "<script>")).status).toBe(400);
  expect((await upload(student, "empty.txt", "")).status).toBe(400);
  expect((await upload(student, "big.txt", new Uint8Array(DOCUMENT_MAX_BYTES + 100_000))).status).toBe(413);
  expect(files.size).toBe(0);
  expect(documentListSchema.parse(await (await student.as("GET", "/api/documents")).json())).toEqual([]);
});

it("tells the student why a document couldn't be read", async () => {
  const student = await signUpWithCookie(ana);
  const id = await uploadReady(student, "scan.pdf", makePdf(""));
  expect(await detail(student, id)).toMatchObject({ status: "failed", error: expect.stringContaining("scanned") });
  expect(await newsOf(student)).toEqual([["document_failed", "scan.pdf"]]);
  expect((await ask(student, "What is it about?", { documentId: id })).status).toBe(404);
});

it("retries after a crash or a passing failure, then gives up", async () => {
  const student = await signUpWithCookie(ana);
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const { id } = documentSchema.parse(await (await upload(student, "a.txt", "Hello there")).json());
  const makeAvailable = () => db.update(documentJob).set({ availableAt: new Date(0) }).where(eq(documentJob.documentId, id));
  const broken = processor({ storage: { ...dependencies.storage, get: () => Promise.reject(new Error("offline")) } });

  // A worker that died holding the job: nobody else gets it until the claim runs out.
  expect(await documents.claimJob(60_000)).toMatchObject({ documentId: id, attempts: 1 });
  expect(await documents.claimJob(60_000)).toBeNull();
  await makeAvailable();
  await broken.runNext();
  expect((await detail(student, id)).status).toBe("processing");
  await makeAvailable();
  await broken.runNext();
  expect(await detail(student, id)).toMatchObject({ status: "failed", error: expect.stringContaining("went wrong") });
  expect(await db.select().from(documentJob).where(eq(documentJob.documentId, id))).toEqual([]);
  log.mockRestore();
});

it("answers about an open document with numbered passages, and saves only what was cited", async () => {
  const student = await signUpWithCookie(ana);
  const id = await uploadReady(student);
  script.reply = async () => streamOf(textReply("They capture sunlight 【1†L1】. Not a passage [9]."));
  const { answer, body, conversation } = await ask(student, "What do chloroplasts capture?", { documentId: id });

  expect(tutorModel.doStreamCalls).toHaveLength(1);
  expect(promptOf(0)).toContain("Chloroplasts capture sunlight.");
  expect(body).toContain('"sources"');
  expect(conversation?.document).toEqual({ id, name: "Biology.pdf" });
  expect(answer?.content).toBe("They capture sunlight [1]. Not a passage [9].");
  expect(answer?.sources).toEqual([
    { number: 1, documentId: id, documentName: "Biology.pdf", page: 2, excerpt: "Chloroplasts capture sunlight." },
  ]);
});

it("searches every document from an ordinary chat, even after filing the topic", async () => {
  const student = await signUpWithCookie(ana);
  await uploadReady(student);
  const replies = [
    toolCall("setConversationTopic", { subject: "Biology", topic: "Cells" }),
    toolCall("searchDocuments", { query: "ribosomes proteins" }),
    textReply("Ribosomes build proteins [1]."),
  ];
  script.reply = async () => streamOf(replies.shift() ?? textReply("Too many calls"));
  const { answer } = await ask(student, "What do my notes say about ribosomes?");

  expect(promptOf(0)).toContain("Biology.pdf");
  expect(promptOf(2)).toContain("Ribosomes build proteins.");
  expect(answer).toMatchObject({ content: "Ribosomes build proteins [1].", sources: [{ number: 1, page: 3 }] });
});

it("drops old citation numbers from what the tutor sees next", async () => {
  const student = await signUpWithCookie(ana);
  const id = await uploadReady(student);
  script.reply = async () => streamOf(textReply("They build proteins [1]."));
  const { conversation } = await ask(student, "What do ribosomes do?", { documentId: id });
  await (
    await student.as("POST", "/api/tutor/messages", {
      conversationId: conversation?.id,
      messageId: crypto.randomUUID(),
      text: "Why?",
    })
  ).text();
  expect(promptOf(1)).toContain("They build proteins .");
  // The follow-up is still searched with the question before it.
  expect(promptOf(1)).toContain("Ribosomes build proteins.");
});

it("writes a study guide once", async () => {
  const student = await signUpWithCookie(ana);
  const id = await uploadReady(student);
  const path = `/api/documents/${id}/guide`;
  expect((await student.as("POST", path)).status).toBe(202);
  expect((await student.as("POST", path)).status).toBe(202);
  expect((await detail(student, id)).guide.status).toBe("processing");
  await process();
  expect((await detail(student, id)).guide).toEqual({
    status: "ready",
    content: "Notes: covered fractions.",
    coverage: null,
    error: null,
  });
  expect(await newsOf(student)).toEqual([["guide_ready", "Biology.pdf"], ["document_ready", "Biology.pdf"]]);
  await student.as("POST", path);
  await process();
  expect(summaryModel.doGenerateCalls).toHaveLength(1);
  expect(JSON.stringify(summaryModel.doGenerateCalls[0]?.prompt)).toContain("Mitochondria release energy.");
});

it("reads a long document in parts and says how much the guide covers", async () => {
  const student = await signUpWithCookie(ana);
  const id = await uploadReady(student, "long.txt", "A sentence about history. ".repeat(8_000));
  await student.as("POST", `/api/documents/${id}/guide`);
  await process();
  expect(summaryModel.doGenerateCalls).toHaveLength(9);
  const { guide } = await detail(student, id);
  expect(guide).toMatchObject({ status: "ready", coverage: expect.stringMatching(/first \d\d%/) });
});

it("keeps one student's documents away from another", async () => {
  const [owner, other] = [await signUpWithCookie(ana), await signUpWithCookie(ben)];
  const id = await uploadReady(owner);
  expect((await other.as("GET", `/api/documents/${id}`)).status).toBe(404);
  expect((await other.as("GET", `/api/documents/${id}/file`)).status).toBe(404);
  expect((await other.as("POST", `/api/documents/${id}/guide`)).status).toBe(404);
  expect((await other.as("DELETE", `/api/documents/${id}`)).status).toBe(404);
  expect((await ask(other, "What do ribosomes build?", { documentId: id })).status).toBe(404);
  await ask(other, "What do ribosomes build?");
  expect(promptOf(0)).not.toContain("Biology.pdf");
  expect((await detail(owner, id)).status).toBe("ready");
});

it("keeps a document's conversation on its page, out of recent chats, and deletes them together", async () => {
  const [owner, other] = [await signUpWithCookie(ana), await signUpWithCookie(ben)];
  const id = await uploadReady(owner);
  const path = `/api/documents/${id}/conversation`;
  const onPage = async () => conversationDetailSchema.nullable().parse(await (await owner.as("GET", path)).json());
  expect(await onPage()).toBeNull();

  const { conversation } = await ask(owner, "What do ribosomes build?", { documentId: id });
  await ask(owner, "An ordinary question");
  expect(await onPage()).toMatchObject({ id: conversation?.id, messages: [{ role: "user" }, { role: "assistant" }] });
  const recent = conversationListSchema.parse(await (await owner.as("GET", "/api/conversations")).json());
  expect(recent.map(({ title }) => title)).toEqual(["An ordinary question"]);
  expect(await (await other.as("GET", path)).json()).toBeNull();
  expect((await app.request(`${origin}${path}`)).status).toBe(401);

  await owner.as("DELETE", `/api/documents/${id}`);
  expect((await owner.as("GET", `/api/conversations/${conversation?.id}`)).status).toBe(404);
});

const picture = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } });

it("reads images into text the tutor can cite", async () => {
  const student = await signUpWithCookie(ana);
  visionScript.text = "Hooke's law: $$F = -kx$$";
  // A transparent, oversized picture must reach the model small and on white.
  const png = new Uint8Array(await picture(3000, 1500).png().toBuffer());
  const id = await uploadReady(student, "Notes.PNG", png);
  expect(await detail(student, id)).toMatchObject({ status: "ready", pageCount: null });

  const question = visionModel.doGenerateCalls[0]?.prompt.find(({ role }) => role === "user");
  const file = question?.role === "user" ? question.content.find((part) => part.type === "file") : undefined;
  const sent = file?.data.type === "data" ? file.data.data : null;
  if (!(sent instanceof Uint8Array)) throw new Error("No image was sent.");
  const image = sharp(sent);
  expect(await image.metadata()).toMatchObject({ format: "jpeg", width: 2048, height: 1024 });
  expect((await image.stats()).channels[0]?.min).toBeGreaterThan(250);

  script.reply = async () => streamOf(textReply("It has a minus sign [1]."));
  const { answer } = await ask(student, "What is Hooke's law?", { documentId: id });
  expect(answer?.sources).toMatchObject([{ documentName: "Notes.PNG", excerpt: "Hooke's law: $$F = -kx$$" }]);
  const original = await student.as("GET", `/api/documents/${id}/file`);
  expect(original.headers.get("content-type")).toBe("image/png");
});

it("explains when an image can't be used", async () => {
  const student = await signUpWithCookie(ana);
  const jpeg = new Uint8Array(await picture(50, 50).jpeg().toBuffer());
  expect((await upload(student, "fake.png", jpeg)).status).toBe(400);

  visionScript.text = "NOTHING";
  const empty = await uploadReady(student, "sky.jpg", jpeg);
  expect((await detail(student, empty)).error).toContain("Nothing to study");
  Object.assign(visionScript, { text: "Half a page", finishReason: "length" });
  const long = await uploadReady(student, "long.jpeg", jpeg);
  expect((await detail(student, long)).error).toContain("too much text");
  const damaged = await uploadReady(student, "damaged.jpg", jpeg.slice(0, 40));
  expect((await detail(student, damaged)).error).toContain("damaged");
  expect(visionModel.doGenerateCalls).toHaveLength(2);
});
