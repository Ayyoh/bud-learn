import { conversationDetailSchema, conversationListSchema, subjectListSchema } from "@budlearn/contracts";
import { APICallError } from "ai";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, expect, it, vi } from "vitest";
import { conversation, document, tutorUsage, user } from "../src/infra/db/schema.ts";
import { createTestApp, streamOf, textReply, toolCall } from "./harness.ts";

const LIMIT = 5;
const { db, close, signUp, removeUsers, script, tutorModel, summaryModel } = createTestApp({ dailyLimit: LIMIT });
const [ana, ben] = ["tutor-ana@example.com", "tutor-ben@example.com"] as const;
type Client = Awaited<ReturnType<typeof signUp>>;

const defaultReply = async () => streamOf(textReply("Hel", "lo!"));

beforeEach(async () => {
  await removeUsers(ana, ben);
  script.reply = defaultReply;
  tutorModel.doStreamCalls.length = 0;
  summaryModel.doGenerateCalls.length = 0;
});
afterAll(close);

const question = (text: string, conversationId: string = crypto.randomUUID()) => ({
  conversationId,
  messageId: crypto.randomUUID() as string,
  text,
});
/** Sends a message and waits for the whole streamed reply. */
async function ask(as: Client, input: object) {
  const response = await as("POST", "/api/tutor/messages", input);
  return { status: response.status, body: await response.text() };
}
const load = async (as: Client, id: string) =>
  conversationDetailSchema.parse(await (await as("GET", `/api/conversations/${id}`)).json());
const usageRows = (email: string) =>
  db
    .select({ inputTokens: tutorUsage.inputTokens, outputTokens: tutorUsage.outputTokens })
    .from(tutorUsage)
    .innerJoin(user, eq(user.id, tutorUsage.userId))
    .where(eq(user.email, email));
const promptOf = (call: number) => JSON.stringify(tutorModel.doStreamCalls[call]?.prompt);

it("streams a reply and saves both sides", async () => {
  const as = await signUp(ana);
  const input = question("What is a cell?");
  const reply = await ask(as, input);
  expect(reply.status).toBe(200);
  expect(reply.body).toContain('"delta":"Hel"');

  const saved = await load(as, input.conversationId);
  expect(saved.title).toBe("What is a cell?");
  expect(saved.messages.map(({ role, content }) => [role, content])).toEqual([
    ["user", "What is a cell?"],
    ["assistant", "Hello!"],
  ]);
  expect(reply.body).toContain(saved.messages[1]?.id);
  expect(await usageRows(ana)).toEqual([{ inputTokens: 10, outputTokens: 20 }]);
});

it("remembers the conversation and the learner profile", async () => {
  const as = await signUp(ana);
  await as("PUT", "/api/profile", { level: "beginner", about: "I love football." });
  const first = question("What is gravity?");
  await ask(as, first);
  await ask(as, question("Tell me more", first.conversationId));

  const prompt = promptOf(1);
  for (const expected of ["What is gravity?", "Hello!", "Tell me more", "Level: beginner", "I love football."]) {
    expect(prompt).toContain(expected);
  }
});

it("files a conversation under a topic, reusing one that matches", async () => {
  const as = await signUp(ana);
  await as("POST", "/api/subjects", { name: "Biology" });
  let step = 0;
  script.reply = async () =>
    streamOf(
      step++ === 0
        ? toolCall("setConversationTopic", { subject: "biology", topic: "Photosynthesis" })
        : textReply("Plants make food."),
    );
  const input = question("How do plants eat?");
  await ask(as, input);

  const saved = await load(as, input.conversationId);
  expect(saved.topic).toMatchObject({ name: "Photosynthesis", subjectName: "Biology" });
  expect(saved.messages[1]?.content).toBe("Plants make food.");
  expect(subjectListSchema.parse(await (await as("GET", "/api/subjects")).json())).toHaveLength(1);

  await ask(as, question("And at night?", input.conversationId));
  expect(tutorModel.doStreamCalls.at(-1)?.tools ?? []).toEqual([]);
});

it("replaces the old answer when a message is sent again", async () => {
  const as = await signUp(ana);
  const input = question("Explain atoms");
  await ask(as, input);
  script.reply = async () => streamOf(textReply("A better answer."));
  await ask(as, input);

  const { messages } = await load(as, input.conversationId);
  expect(messages.map(({ content }) => content)).toEqual(["Explain atoms", "A better answer."]);
});

it("keeps the partial answer when the student stops it", async () => {
  const as = await signUp(ana);
  script.reply = async () => streamOf(textReply("One. ", ...Array.from({ length: 200 }, () => "more ")), 20);
  const controller = new AbortController();
  const input = question("Count for me");
  const response = await as("POST", "/api/tutor/messages", input, controller.signal);
  const reader = response.body?.pipeThrough(new TextDecoderStream()).getReader();
  for (let text = ""; !text.includes("One. "); ) text += (await reader?.read())?.value ?? "";
  controller.abort();

  await vi.waitFor(async () => {
    const { messages } = await load(as, input.conversationId);
    expect(messages[1]?.content).toMatch(/^One\./);
    expect(messages[1]?.content.length).toBeLessThan(500);
  }, 3000);
});

it("explains provider limits, keeps the question and doesn't charge for the failure", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const as = await signUp(ana);
  script.reply = async () => {
    throw new APICallError({
      message: "Rate limit reached for org_secret on tokens per minute",
      url: "https://api.groq.com",
      requestBodyValues: {},
      statusCode: 429,
    });
  };
  const input = question("Hello?");
  const reply = await ask(as, input);
  expect(reply.body).toContain("Wait a minute");
  expect(reply.body).not.toContain("org_secret");
  expect((await load(as, input.conversationId)).messages).toHaveLength(1);
  expect(await usageRows(ana)).toEqual([]);
  log.mockRestore();
});

it("enforces the daily limit, even for simultaneous messages", async () => {
  const as = await signUp(ana);
  const replies = await Promise.all(Array.from({ length: LIMIT + 3 }, (_, i) => ask(as, question(`Question ${i}`))));
  expect(replies.filter(({ status }) => status === 200)).toHaveLength(LIMIT);
  expect(replies.filter(({ status }) => status === 429)).toHaveLength(3);
});

it("summarizes older messages once a conversation gets long", async () => {
  const as = await signUp(ana);
  script.reply = async () => streamOf(textReply("y".repeat(3500)));
  const first = question(`EARLIEST ${"x".repeat(3000)}`);
  await ask(as, first);
  await ask(as, question("x".repeat(3500), first.conversationId));
  await vi.waitFor(async () => {
    const [row] = await db.select().from(conversation).where(eq(conversation.id, first.conversationId));
    expect(row?.summary).toBe("Notes: covered fractions.");
  });

  await ask(as, question("Go on", first.conversationId));
  expect(promptOf(2)).toContain("Notes: covered fractions.");
  expect(promptOf(2)).not.toContain("EARLIEST");
  expect((await load(as, first.conversationId)).messages).toHaveLength(6);
});

it("keeps one student's conversations and topics away from another", async () => {
  const [asAna, asBen] = [await signUp(ana), await signUp(ben)];
  const input = question("Private question");
  await ask(asAna, input);
  await asAna("POST", "/api/subjects", { name: "Biology" });
  const subjects = async () => subjectListSchema.parse(await (await asAna("GET", "/api/subjects")).json());
  await asAna("POST", `/api/subjects/${(await subjects())[0]?.id}/topics`, { name: "Cells" });
  const topicId = (await subjects())[0]?.topics[0]?.id;

  const path = `/api/conversations/${input.conversationId}`;
  expect((await asBen("GET", path)).status).toBe(404);
  expect((await asBen("DELETE", path)).status).toBe(404);
  expect((await ask(asBen, question("Let me in", input.conversationId))).status).toBe(404);
  expect((await ask(asBen, { ...input, conversationId: crypto.randomUUID() })).status).toBe(404);
  expect((await ask(asBen, { ...question("Hi"), topicId })).status).toBe(404);
  expect(conversationListSchema.parse(await (await asBen("GET", "/api/conversations")).json())).toEqual([]);
  expect((await load(asAna, input.conversationId)).messages).toHaveLength(2);

  const started = question("Teach me about cells");
  await ask(asAna, { ...started, topicId });
  expect((await load(asAna, started.conversationId)).topic?.name).toBe("Cells");
  expect((await asAna("DELETE", path)).status).toBe(200);
  expect((await asAna("GET", path)).status).toBe(404);
});

it("finds the latest conversation about a topic, leaving out documents' own", async () => {
  const [asAna, asBen] = [await signUp(ana), await signUp(ben)];
  await asAna("POST", "/api/subjects", { name: "Biology" });
  const subjects = async () => subjectListSchema.parse(await (await asAna("GET", "/api/subjects")).json());
  await asAna("POST", `/api/subjects/${(await subjects())[0]?.id}/topics`, { name: "Cells" });
  const topicId = (await subjects())[0]?.topics[0]?.id;
  const find = async (as: Client) => (await as("GET", `/api/topics/${topicId}/conversation`)).json();
  expect(await find(asAna)).toBeNull();

  const [older, newer] = [question("What is a cell?"), question("What is a nucleus?")];
  await ask(asAna, { ...older, topicId });
  await ask(asAna, { ...newer, topicId });
  expect(await find(asAna)).toEqual({ id: newer.conversationId });
  await ask(asAna, question("Tell me more", older.conversationId));
  expect(await find(asAna)).toEqual({ id: older.conversationId });
  expect(await find(asBen)).toBeNull();

  const [owner] = await db.select({ id: user.id }).from(user).where(eq(user.email, ana));
  const documentId = crypto.randomUUID();
  await db.insert(document).values({ id: documentId, userId: owner?.id ?? "", name: "Notes", format: "text", size: 1 });
  await db.update(conversation).set({ documentId }).where(eq(conversation.id, older.conversationId));
  expect(await find(asAna)).toEqual({ id: newer.conversationId });
});
