import { loadEnv } from "../../config/env.ts";
import { runMigrations } from "./run-migrations.ts";

const env = loadEnv();
await runMigrations(env.DATABASE_URL_UNPOOLED ?? env.DATABASE_URL);
console.log("Database is up to date.");
