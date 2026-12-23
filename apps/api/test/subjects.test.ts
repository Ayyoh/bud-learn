import { subjectListSchema } from "@budlearn/contracts";
import { afterAll, beforeEach, expect, it } from "vitest";
import { createTestApp } from "./harness.ts";

const { close, send, signUp, removeUsers } = createTestApp();
const [ana, ben] = ["subjects-ana@example.com", "subjects-ben@example.com"] as const;

beforeEach(async () => {
  await removeUsers(ana, ben);
});
afterAll(close);

type Client = Awaited<ReturnType<typeof signUp>>;
const list = async (as: Client) => subjectListSchema.parse(await (await as("GET", "/api/subjects")).json());

it("requires sign-in on every learning endpoint", async () => {
  const id = crypto.randomUUID();
  const requests: [string, string][] = [
    ["GET", "/api/subjects"],
    ["POST", "/api/subjects"],
    ["DELETE", `/api/subjects/${id}`],
    ["POST", `/api/subjects/${id}/topics`],
    ["DELETE", `/api/topics/${id}`],
    ["GET", "/api/profile"],
    ["PUT", "/api/profile"],
    ["POST", "/api/tutor/messages"],
    ["GET", "/api/conversations"],
    ["GET", `/api/conversations/${id}`],
    ["DELETE", `/api/conversations/${id}`],
  ];
  for (const [method, path] of requests) {
    expect((await send(method, path, method === "GET" ? undefined : {})).status, `${method} ${path}`).toBe(401);
  }
});

it("adds and removes subjects and topics", async () => {
  const as = await signUp(ana);
  expect((await as("POST", "/api/subjects", { name: "Biology" })).status).toBe(201);
  const [biology] = await list(as);
  expect((await as("POST", `/api/subjects/${biology?.id}/topics`, { name: "Cells" })).status).toBe(201);
  const [withTopic] = await list(as);
  expect(withTopic).toMatchObject({ name: "Biology", topics: [{ name: "Cells" }] });

  expect((await as("DELETE", `/api/topics/${withTopic?.topics[0]?.id}`)).status).toBe(200);
  expect((await list(as))[0]?.topics).toEqual([]);
  expect((await as("DELETE", `/api/subjects/${biology?.id}`)).status).toBe(200);
  expect(await list(as)).toEqual([]);
});

it("treats names that differ only in case or spacing as the same", async () => {
  const as = await signUp(ana);
  await as("POST", "/api/subjects", { name: "World History" });
  expect((await as("POST", "/api/subjects", { name: " world  history " })).status).toBe(409);
});

it("keeps one student's subjects away from another", async () => {
  const [asAna, asBen] = [await signUp(ana), await signUp(ben)];
  await asAna("POST", "/api/subjects", { name: "Biology" });
  const [biology] = await list(asAna);
  await asAna("POST", `/api/subjects/${biology?.id}/topics`, { name: "Cells" });
  const [{ topics } = { topics: [] }] = await list(asAna);

  expect(await list(asBen)).toEqual([]);
  expect((await asBen("POST", `/api/subjects/${biology?.id}/topics`, { name: "Mine" })).status).toBe(404);
  expect((await asBen("DELETE", `/api/topics/${topics[0]?.id}`)).status).toBe(404);
  expect((await asBen("DELETE", `/api/subjects/${biology?.id}`)).status).toBe(404);
  expect((await list(asAna))[0]?.topics).toHaveLength(1);
});

it("rejects blank names and malformed ids", async () => {
  const as = await signUp(ana);
  expect((await as("POST", "/api/subjects", { name: "  " })).status).toBe(400);
  expect((await as("DELETE", "/api/subjects/not-an-id")).status).toBe(404);
});

it("saves the learner profile", async () => {
  const as = await signUp(ana);
  expect(await (await as("GET", "/api/profile")).json()).toEqual({ level: null, about: "" });
  const profile = { level: "beginner", about: "I like football examples." };
  await as("PUT", "/api/profile", { level: "advanced", about: "" });
  expect((await as("PUT", "/api/profile", profile)).status).toBe(200);
  expect(await (await as("GET", "/api/profile")).json()).toEqual(profile);
  expect((await as("PUT", "/api/profile", { ...profile, level: "genius" })).status).toBe(400);
});
