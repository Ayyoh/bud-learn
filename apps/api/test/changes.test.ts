import { changeTopics, friendsSchema, suggestionListSchema } from "@budlearn/contracts";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, expect, it } from "vitest";
import { user } from "../src/infra/db/schema.ts";
import { createTestApp } from "./harness.ts";

const { db, dependencies, close, signUp, removeUsers } = createTestApp();
const [ana, ben] = ["changes-ana@example.com", "changes-ben@example.com"] as const;
beforeEach(() => removeUsers(ana, ben));
afterAll(close);

type Student = Awaited<ReturnType<typeof signUp>>;

/** Opens the stream like a page does. `next` waits for some text to arrive after everything read before. */
async function listen(as: Student) {
  const leaving = new AbortController();
  const response = await as("GET", "/api/changes", undefined, leaving.signal);
  expect(response.headers.get("Content-Type")).toContain("text/event-stream");
  const reader = (response.body as ReadableStream<Uint8Array>).pipeThrough(new TextDecoderStream()).getReader();
  let unread = "";
  async function next(text: string) {
    while (!unread.includes(text)) {
      const { done, value } = await reader.read();
      if (done) throw new Error(`Ended before "${text}". Unread: ${unread}`);
      unread += value;
    }
    const before = unread.slice(0, unread.indexOf(text));
    unread = unread.slice(before.length + text.length);
    return before;
  }
  await next("event: ready");
  return { next, reader, leave: () => leaving.abort() };
}

async function join(email: string, username: string) {
  const as = await signUp(email);
  await as("PUT", "/api/username", { username });
  const [row] = await db.select().from(user).where(eq(user.email, email));
  return { as, id: row?.id as string };
}

it("tells both students about a request and its answer, and nobody about someone else's things", async () => {
  const [a, b] = [await join(ana, "c_ana"), await join(ben, "c_ben")];
  const [forA, forB] = [await listen(a.as), await listen(b.as)];
  await a.as("PUT", "/api/friends/c_ben");
  await forA.next("data: friends");
  await forB.next("data: friends");
  await forB.next("data: notifications");
  await b.as("DELETE", "/api/friends/c_ana");
  await forA.next("data: friends");

  // Saying "still here" is no change.
  await b.as("PUT", "/api/presence");
  await b.as("POST", "/api/subjects", { name: "Biology" });
  await b.as("PUT", "/api/username/online", { showOnline: false });
  const before = await forB.next("data: subjects");
  expect(before).not.toContain("data: account");
  await a.as("PUT", "/api/username/online", { showOnline: false });
  expect(await forA.next("data: friends")).not.toContain("subjects");
  forA.leave();
  forB.leave();
});

it("ends when the server stops, so pages know to come back", async () => {
  const a = await join(ana, "c_ana");
  const { reader } = await listen(a.as);
  await dependencies.changes.close();
  while (!(await reader.read()).done);
  // And it can be opened again.
  const again = await listen(a.as);
  await a.as("PUT", "/api/username/listed", { listed: false });
  await again.next("data: friends");
  again.leave();
});

it("only announces topics that pages know", async () => {
  const { rows } = await db.execute<{ definition: string }>(
    sql`select pg_get_triggerdef(oid) as definition from pg_trigger where tgfoid = 'announce_change'::regproc`,
  );
  const topics = new Set(rows.map(({ definition }) => /announce_change\('(\w+)'/.exec(definition)?.[1]));
  expect([...topics].sort()).toEqual([...changeTopics].sort());
});

it("brings someone back to the suggestions after their request was declined, and keeps the others", async () => {
  const [a, b] = [await join(ana, "c_ana"), await join(ben, "c_ben")];
  const suggested = async (as: Student, keep: string[]) =>
    suggestionListSchema
      .parse(await (await as("GET", `/api/friend-suggestions?${new URLSearchParams({ keep: keep.join(",") })}`)).json())
      .map(({ username }) => username);
  await a.as("PUT", "/api/friends/c_ben");
  expect(await suggested(b.as, ["c_ana"])).not.toContain("c_ana");
  await b.as("DELETE", "/api/friends/c_ana");
  expect(friendsSchema.parse(await (await b.as("GET", "/api/friends")).json()).received).toEqual([]);
  expect(await suggested(b.as, ["nobody_here", "c_ana"])).toContain("c_ana");
  // Ana has to wait before asking again, so Ben isn't suggested to her.
  expect(await suggested(a.as, ["c_ben"])).not.toContain("c_ben");
});
