import { loadEnv } from "../../config/env.ts";
import { runMigrations } from "./run-migrations.ts";

await runMigrations(loadEnv().DATABASE_URL);
console.log("Database is up to date.");
