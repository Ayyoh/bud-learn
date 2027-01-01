import { drawingDetailSchema, drawingListSchema } from "@budlearn/contracts";
import { afterAll, beforeEach, expect, it } from "vitest";
import { createTestApp } from "./harness.ts";

const { close, send, signUp, removeUsers } = createTestApp();
const [ana, ben] = ["drawings-ana@example.com", "drawings-ben@example.com"] as const;
type Client = Awaited<ReturnType<typeof signUp>>;

beforeEach(async () => {
  await removeUsers(ana, ben);
});
afterAll(close);

const stroke = (points = [[1, 2], [3.5, 4]]) => ({
  id: crypto.randomUUID() as string,
  type: "stroke",
  points,
  color: "#f5f5f5",
  width: 4,
});
const list = async (as: Client) => drawingListSchema.parse(await (await as("GET", "/api/drawings")).json());
const load = async (as: Client, id: string) =>
  drawingDetailSchema.parse(await (await as("GET", `/api/drawings/${id}`)).json());

it("requires sign-in", async () => {
  const path = `/api/drawings/${crypto.randomUUID()}`;
  expect((await send("GET", "/api/drawings")).status).toBe(401);
  for (const method of ["GET", "PUT", "PATCH", "DELETE"]) {
    expect((await send(method, path, method === "GET" ? undefined : {})).status, method).toBe(401);
  }
});

it("saves, updates, renames and deletes a drawing", async () => {
  const as = await signUp(ana);
  const id = crypto.randomUUID();
  const path = `/api/drawings/${id}`;
  const text = { id: crypto.randomUUID(), type: "text", x: 5, y: 6, text: "x = 2\ny = 3", color: "#fde047", size: 26 };
  const items = [stroke(), text];
  expect((await as("PUT", path, { name: "Drawing 1", items: [stroke()] })).status).toBe(200);
  expect((await as("PATCH", path, { name: " Triangles " })).status).toBe(200);
  expect((await as("PUT", path, { name: "Drawing 1", items })).status).toBe(200);

  expect(await load(as, id)).toMatchObject({ name: "Triangles", items });
  expect(await list(as)).toMatchObject([{ id, name: "Triangles" }]);
  expect((await as("DELETE", path)).status).toBe(200);
  expect(await list(as)).toEqual([]);
});

it("lists the most recently drawn first, and renaming doesn't reorder", async () => {
  const as = await signUp(ana);
  const [first, second] = [crypto.randomUUID(), crypto.randomUUID()];
  await as("PUT", `/api/drawings/${first}`, { name: "First", items: [stroke()] });
  await as("PUT", `/api/drawings/${second}`, { name: "Second", items: [stroke()] });
  await as("PATCH", `/api/drawings/${first}`, { name: "Renamed" });
  expect((await list(as)).map(({ name }) => name)).toEqual(["Second", "Renamed"]);
  await as("PUT", `/api/drawings/${first}`, { name: "First", items: [stroke()] });
  expect((await list(as)).map(({ name }) => name)).toEqual(["Renamed", "Second"]);
});

it("keeps one student's drawings away from another", async () => {
  const [asAna, asBen] = [await signUp(ana), await signUp(ben)];
  const id = crypto.randomUUID();
  const path = `/api/drawings/${id}`;
  await asAna("PUT", path, { name: "Private", items: [stroke()] });

  expect(await list(asBen)).toEqual([]);
  expect((await asBen("GET", path)).status).toBe(404);
  expect((await asBen("PUT", path, { name: "Mine", items: [] })).status).toBe(404);
  expect((await asBen("PATCH", path, { name: "Mine" })).status).toBe(404);
  expect((await asBen("DELETE", path)).status).toBe(404);
  expect(await load(asAna, id)).toMatchObject({ name: "Private", items: [{ type: "stroke" }] });
});

it("rejects content that isn't a drawing", async () => {
  const as = await signUp(ana);
  const path = `/api/drawings/${crypto.randomUUID()}`;
  for (const items of [[{ ...stroke(), color: "url(https://evil.example)" }], [stroke([])], [{ type: "image" }], "x"]) {
    expect((await as("PUT", path, { name: "Bad", items })).status).toBe(400);
  }
  expect((await as("PUT", path, { name: " ", items: [] })).status).toBe(400);
});

it("accepts drawings larger than an ordinary request, up to a limit", async () => {
  const as = await signUp(ana);
  const points = Array.from({ length: 50_000 }, () => [1234.5, 1234.5]);
  const path = `/api/drawings/${crypto.randomUUID()}`;
  expect((await as("PUT", path, { name: "Big", items: [stroke(points), stroke(points)] })).status).toBe(200);
  const tooBig = Array.from({ length: 8 }, () => stroke(points));
  expect((await as("PUT", path, { name: "Huge", items: tooBig })).status).toBe(413);
});
