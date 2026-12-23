import { afterEach, expect, it } from "vitest";
import { createS3Storage } from "../src/infra/storage/storage.ts";

// Uses the storage from docker-compose.yml, in a bucket of its own.
const settings = {
  S3_ENDPOINT: "http://localhost:8333",
  S3_BUCKET: "budlearn-test",
  S3_REGION: "us-east-1",
  S3_ACCESS_KEY: "budlearn",
  S3_SECRET_KEY: "budlearn-local",
};
const storage = createS3Storage(settings);
const key = `documents/user id+/${crypto.randomUUID()}`;
afterEach(() => storage.delete(key));

it("stores, returns and deletes a file unchanged", async () => {
  const content = new Uint8Array(300_000).map((_, index) => index % 251);
  await storage.put(key, content, "application/pdf");
  expect(Buffer.from((await storage.get(key)) ?? []).equals(content)).toBe(true);
  await storage.delete(key);
  expect(await storage.get(key)).toBeNull();
  await storage.delete(key);
});

it("refuses the wrong credentials", async () => {
  const intruder = createS3Storage({ ...settings, S3_SECRET_KEY: "wrong" });
  await expect(intruder.get(key)).rejects.toThrow(/403/);
});
