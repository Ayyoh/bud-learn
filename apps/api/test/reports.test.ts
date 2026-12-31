import { reportAccessSchema, reportListSchema, REPORTS_PER_DAY } from "@budlearn/contracts";
import sharp from "sharp";
import { afterAll, beforeEach, expect, it } from "vitest";
import { createReportRepository } from "../src/modules/reports/repository.ts";
import { createTestApp, origin } from "./harness.ts";
import type { Student } from "./study.ts";

const { app, db, close, files, signUp, signUpWithCookie, removeUsers } = createTestApp();
const [ana, ben, mod] = ["reports-ana@example.com", "reports-ben@example.com", "reports-mod@example.com"] as const;
beforeEach(() => removeUsers(ana, ben, mod));
afterAll(close);

const status = async (response: Response | Promise<Response>) => (await response).status;
async function join(email: string, username: string) {
  const as = await signUp(email);
  await as("PUT", "/api/username", { username });
  return as;
}

it("brings a message to the moderators as it was, and to nobody else", async () => {
  const [a, b, m] = [await join(ana, "r_ana"), await join(ben, "r_ben"), await join(mod, "r_mod")];
  await a("PUT", "/api/friends/r_ben");
  await b("PUT", "/api/friends/r_ana");
  const id = crypto.randomUUID();
  await b("POST", "/api/messages/r_ana", { id, text: "Something mean" });
  const report = (as: Student, username: string, messageId: string | null = null) =>
    status(as("POST", "/api/reports", { username, messageId, reason: "bullying", note: " Again " }));
  expect(await report(m, "r_ben", id)).toBe(404);
  expect(await report(b, "r_ana", id)).toBe(404);
  expect(await report(a, "r_ana")).toBe(400);
  expect(await report(a, "r_ben", id)).toBe(201);
  await b("DELETE", `/api/sent-messages/${id}`);
  await a("PUT", "/api/blocks/r_ben");
  expect(await report(a, "r_ben")).toBe(201);

  const access = async (as: Student) => reportAccessSchema.parse(await (await as("GET", "/api/report-access")).json());
  expect(await access(m)).toEqual({ isModerator: false, open: 0 });
  expect(await status(m("GET", "/api/reports"))).toBe(404);
  expect(await createReportRepository(db).appoint("nobody@example.com")).toBe(false);
  expect(await createReportRepository(db).appoint(mod)).toBe(true);
  expect((await access(m)).isModerator).toBe(true);
  const list = async (done = false) =>
    reportListSchema.parse(await (await m("GET", `/api/reports?done=${done}`)).json()).filter(({ about }) => about.username === "r_ben");
  const [latest, first] = await list();
  expect(latest).toMatchObject({ message: null });
  expect(first).toMatchObject({ from: { username: "r_ana" }, reason: "bullying", note: "Again", message: "Something mean", done: false });
  expect(await status(a("PUT", `/api/reports/${first?.id}`, { done: true }))).toBe(404);
  expect(await status(m("PUT", `/api/reports/${first?.id}`, { done: true }))).toBe(200);
  expect(await list()).toHaveLength(1);
  expect(await list(true)).toHaveLength(1);

  const more = await Promise.all(Array.from({ length: REPORTS_PER_DAY }, () => report(a, "r_ben")));
  expect(more.filter((code) => code === 429)).toHaveLength(2);
});

it("keeps a reported picture for the moderators after its sender took it back", async () => {
  const [a, m] = [await join(ana, "r_ana"), await join(mod, "r_mod")];
  const { as: b, cookie } = await signUpWithCookie(ben);
  await b("PUT", "/api/username", { username: "r_ben" });
  await a("PUT", "/api/friends/r_ben");
  await b("PUT", "/api/friends/r_ana");
  const id = crypto.randomUUID();
  const body = new FormData();
  body.append("file", new File([await sharp({ create: { width: 20, height: 20, channels: 3, background: "#ff0000" } }).png().toBuffer()], "x.png"));
  body.append("message", JSON.stringify({ id, text: "Look" }));
  expect(await status(app.request(`${origin}/api/messages/r_ana/pictures`, { method: "POST", body, headers: { Cookie: cookie, Origin: origin } }))).toBe(201);
  // A block is often what comes first.
  await a("PUT", "/api/blocks/r_ben");
  expect(await status(a("POST", "/api/reports", { username: "r_ben", messageId: id, reason: "inappropriate", note: "" }))).toBe(201);
  await b("DELETE", `/api/sent-messages/${id}`);
  expect([...files.keys()].every((key) => key.startsWith("reports/"))).toBe(true);
  await createReportRepository(db).appoint(mod);
  const reports = reportListSchema.parse(await (await m("GET", "/api/reports")).json()).filter(({ from }) => from.username === "r_ana");
  expect(reports).toMatchObject([{ message: "Look", picture: true }]);
  expect(await status(m("GET", `/api/reports/${reports[0]?.id}/picture`))).toBe(200);
  expect(await status(a("GET", `/api/reports/${reports[0]?.id}/picture`))).toBe(404);
});
