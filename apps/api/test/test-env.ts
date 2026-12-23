import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const envFile = fileURLToPath(new URL("../../../.env", import.meta.url));

/** The test suite empties tables, so it refuses any database not named *_test. */
export function testDatabaseUrl(): string {
  if (!process.env.TEST_DATABASE_URL && existsSync(envFile)) process.loadEnvFile(envFile);
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("TEST_DATABASE_URL is not set. Run `pnpm env:init`.");
  if (!/^\/\w+_test$/.test(new URL(url).pathname)) {
    throw new Error("TEST_DATABASE_URL must name a database ending in _test.");
  }
  return url;
}
