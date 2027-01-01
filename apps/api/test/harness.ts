import { simulateReadableStream } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { inArray } from "drizzle-orm";
import { type Embedder, EMBEDDING_DIMENSIONS } from "../src/ai/embedder.ts";
import type { Models } from "../src/ai/models.ts";
import { createApp } from "../src/app.ts";
import { createChangeFeed } from "../src/infra/db/changes.ts";
import { createDatabase } from "../src/infra/db/client.ts";
import { user } from "../src/infra/db/schema.ts";
import type { FileStorage } from "../src/infra/storage/storage.ts";
import { createAuth } from "../src/modules/auth/auth.ts";
import { createPeopleFeature } from "../src/modules/people/index.ts";
import { testDatabaseUrl } from "./test-env.ts";

export const origin = "http://localhost:5173";
export const secret = "test-secret-that-is-long-enough-123";

type StreamResult = Awaited<ReturnType<MockLanguageModelV4["doStream"]>>;
type StreamPart = StreamResult["stream"] extends ReadableStream<infer Part> ? Part : never;

const usage = {
  inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 20, text: 20, reasoning: undefined },
};

export function streamOf(chunks: StreamPart[], chunkDelayInMs: number | null = null): StreamResult {
  return { stream: simulateReadableStream({ chunks, chunkDelayInMs, initialDelayInMs: null }) };
}
export const textReply = (...deltas: string[]): StreamPart[] => [
  { type: "text-start", id: "t" },
  ...deltas.map((delta) => ({ type: "text-delta" as const, id: "t", delta })),
  { type: "text-end", id: "t" },
  { type: "finish", finishReason: { unified: "stop", raw: undefined }, usage },
];
export const toolCall = (toolName: string, input: unknown): StreamPart[] => [
  { type: "tool-call", toolCallId: "call-1", toolName, input: JSON.stringify(input) },
  { type: "finish", finishReason: { unified: "tool-calls", raw: undefined }, usage },
];

/** Places texts that share words close together, which is enough to test searching. */
const wordVector = (text: string) => {
  const vector = new Array<number>(EMBEDDING_DIMENSIONS).fill(0);
  for (const word of text.toLowerCase().match(/\p{L}{4,}/gu) ?? ["none"]) {
    const slot = [...word].reduce((hash, letter) => (hash * 31 + letter.charCodeAt(0)) % EMBEDDING_DIMENSIONS, 7);
    vector[slot] = (vector[slot] ?? 0) + 1;
  }
  return vector;
};
const embedder: Embedder = {
  embedPassages: async (texts) => texts.map(wordVector),
  embedQuery: async (text) => wordVector(text),
};

/** An app on the test database with scripted AI models. Test files run in parallel, so each uses its own emails. */
export function createTestApp({ dailyLimit = 100 } = {}) {
  const database = createDatabase(testDatabaseUrl());
  const changes = createChangeFeed(testDatabaseUrl());
  const auth = createAuth({ db: database.db, secret, webOrigin: origin, onSignUp: createPeopleFeature(database).service.own });
  const script: { reply: () => Promise<StreamResult> } = { reply: async () => streamOf(textReply("Hello!")) };
  const groupScript: { reply: () => string | Promise<string> } = { reply: () => "Hello all!" };
  const tutorModel = new MockLanguageModelV4({
    doStream: () => script.reply(),
    doGenerate: async () => ({
      content: [{ type: "text", text: await groupScript.reply() }],
      finishReason: { unified: "stop", raw: undefined },
      usage,
      warnings: [],
    }),
  });
  const summaryScript = { reply: () => "Notes: covered fractions." };
  const summaryModel = new MockLanguageModelV4({
    doGenerate: async () => ({
      content: [{ type: "text", text: summaryScript.reply() }],
      finishReason: { unified: "stop", raw: undefined },
      usage,
      warnings: [],
    }),
  });
  const files = new Map<string, Uint8Array<ArrayBuffer>>();
  const storage: FileStorage = {
    put: async (key, content) => void files.set(key, content),
    get: async (key) => files.get(key) ?? null,
    delete: async (key) => void files.delete(key),
  };
  const visionScript = { text: "", finishReason: "stop" as "stop" | "length" };
  const visionModel = new MockLanguageModelV4({
    doGenerate: async () => ({
      content: [{ type: "text", text: visionScript.text }],
      finishReason: { unified: visionScript.finishReason, raw: undefined },
      usage,
      warnings: [],
    }),
  });
  const authorScript: { reply: () => unknown } = { reply: () => ({}) };
  const authorModel = new MockLanguageModelV4({
    doGenerate: async () => ({
      content: [{ type: "text", text: JSON.stringify(authorScript.reply()) }],
      finishReason: { unified: "stop", raw: undefined },
      usage,
      warnings: [],
    }),
  });
  const models: Models = {
    tutor: { model: tutorModel },
    author: { model: authorModel },
    summary: { model: summaryModel },
    vision: { model: visionModel },
  };
  const dependencies = {
    auth,
    db: database.db,
    changes,
    models,
    embedder,
    storage,
    tutorDailyLimit: dailyLimit,
    isDatabaseReachable: database.isReachable,
  };
  const app = createApp(dependencies);

  function send(method: string, path: string, body?: unknown, headers: Record<string, string> = {}, signal?: AbortSignal) {
    return app.request(`${origin}${path}`, {
      method,
      headers: { "Content-Type": "application/json", Origin: origin, ...headers },
      ...(body !== undefined && { body: JSON.stringify(body) }),
      ...(signal && { signal }),
    });
  }

  async function signUpWithCookie(email: string) {
    const response = await send("POST", "/api/auth/sign-up/email", { name: "Test", email, password: "long-password" });
    const cookie = cookieFrom(response);
    const as = (method: string, path: string, body?: unknown, signal?: AbortSignal) =>
      send(method, path, body, { Cookie: cookie }, signal);
    return { as, cookie };
  }

  return {
    app,
    db: database.db,
    dependencies,
    /** Assign `reply` to choose what the tutor model answers next. */
    script,
    /** Choose what the tutor answers in a group. */
    groupScript,
    tutorModel,
    summaryModel,
    /** Choose what the smaller model answers. */
    summaryScript,
    authorModel,
    /** Choose what the quiz and flashcard model writes. */
    authorScript,
    visionModel,
    /** Choose what the vision model reads in the next image. */
    visionScript,
    /** Uploaded files by storage key. */
    files,
    close: async () => {
      await changes.close();
      await database.close();
    },
    send,
    removeUsers: (...emails: string[]) => database.db.delete(user).where(inArray(user.email, emails)),
    signUpWithCookie,
    /** Creates an account and returns a function that sends requests as that student. */
    signUp: async (email: string) => (await signUpWithCookie(email)).as,
  };
}

export const cookieFrom = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
