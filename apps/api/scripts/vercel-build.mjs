import { execSync } from "node:child_process";

// Updates the tables before the new version goes live. Previews leave them alone, since they may share the database.
if (process.env.VERCEL_ENV === "production") execSync("pnpm exec tsx src/infra/db/migrate.ts", { stdio: "inherit" });
